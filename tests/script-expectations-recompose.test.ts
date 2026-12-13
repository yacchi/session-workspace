import { describe, expect, it } from "vitest";

import {
  CachedSourceScript,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import { profileNamesOfSource } from "../src/domain/effective-configuration";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import type { ProviderSourceRef } from "../src/domain/provider-integration";
import {
  SCRIPT_CACHE_SCHEMA_VERSION,
  type CachedScriptResult,
  type StoredScriptSource,
} from "../src/domain/script-cache";
import { DEFAULT_SCRIPT_SOURCE } from "../src/domain/default-script";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import { executeScriptRequest } from "../src/sandbox/script-runtime";

const ini = [
  "[profile first]",
  "role_arn = arn:aws:iam::111122223333:role/ExampleFirst",
  "",
].join("\n");

const strictScript = `const pipeline = [arw.nameAccounts];
const expectations = [arw.expectProfile("first"), arw.expectCount(5)];`;

const passingScript = `const pipeline = [arw.nameAccounts];
const expectations = [arw.expectProfile("first")];`;

const scriptEvents = (events: ProviderDiagnosticEvent[]) =>
  events.filter((event) => event.area === "script");

class MemoryCache implements ScriptCacheRepository {
  sources: StoredScriptSource[] = [];
  cache: CachedScriptResult | null = null;
  async readSource(): Promise<StoredScriptSource | null> {
    return this.sources[0] ?? null;
  }
  async readSources(): Promise<StoredScriptSource[]> {
    return this.sources;
  }
  async writeSource(value: StoredScriptSource): Promise<void> {
    this.sources = [value];
  }
  async removeSource(): Promise<void> {}
  async retainSources(): Promise<void> {}
  async readCache(): Promise<CachedScriptResult | null> {
    return this.cache;
  }
  async writeCache(value: CachedScriptResult): Promise<void> {
    this.cache = value;
  }
  async clearCache(): Promise<void> {
    this.cache = null;
  }
  async clear(): Promise<void> {
    this.sources = [];
    this.cache = null;
  }
}

class MemoryConfiguration implements ConfigurationRepository {
  value: ActiveConfiguration | null = null;
  async read(): Promise<ActiveConfiguration | null> {
    return this.value;
  }
  async write(value: ActiveConfiguration): Promise<void> {
    this.value = value;
  }
}

const sourceRef: ProviderSourceRef = {
  providerId: "example-provider",
  providerName: "example-provider",
  sourceKind: "s3",
};

const build = (functionSource: string) => {
  const cache = new MemoryCache();
  const configuration = new ConfigurationService(new MemoryConfiguration());
  const events: ProviderDiagnosticEvent[] = [];
  let runs = 0;
  const runner: ScriptRunner = {
    run: async (input) => {
      runs += 1;
      const result = await executeScriptRequest({
        protocolVersion: 1,
        nonce: "expectation-recompose-nonce-0001",
        type: "RUN_SCRIPT",
        payload: { functionSource, sources: input.sources, previousIni: "" },
      });
      const payload = result.payload as {
        kind: string;
        output?: string;
        expectationFailures?: string[];
      };
      return payload.kind === "output" && payload.output !== undefined
        ? {
            ok: true,
            rawIni: payload.output,
            ...(payload.expectationFailures === undefined
              ? {}
              : { expectationFailures: payload.expectationFailures }),
          }
        : { ok: false, code: "SCRIPT_RESULT_INVALID" };
    },
  };
  const gateway = new CachedSourceScript(
    runner,
    cache,
    {
      scriptSha256: async () => "example-script-digest",
      providerSources: async () => [sourceRef],
      manualIni: async () => null,
    },
    { append: async (event) => void events.push(event) },
    () => 1_700_000_000_000,
  );
  const controller = new ProviderRuntimeController(
    configuration,
    undefined as never,
    undefined as never,
    undefined as never,
    gateway,
    undefined,
    undefined,
    {} as never,
    {} as never,
  );
  return {
    cache,
    configuration,
    controller,
    events,
    runs: () => runs,
    seed: () =>
      cache.writeSource({
        schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
        providerId: "example-provider",
        providerName: "example-provider",
        identity: {
          kind: "s3",
          region: "us-east-1",
          bucket: "example-bucket",
          key: "example.ini",
        },
        sourceRevision: "revision-1",
        sourceText: ini,
        fetchedAt: 1_700_000_000_000,
      }),
  };
};

describe("expectations on recompose are warnings, and never stop the configuration from taking effect", () => {
  it("activates the configuration and records the failures", async () => {
    const { configuration, controller, events, seed } = build(strictScript);
    await seed();

    expect(await controller.recompose()).toBe(true);

    const active = await configuration.getActive();
    expect(
      profileNamesOfSource(active?.graph ?? null, "example-provider"),
    ).toEqual(["first"]);
    expect(scriptEvents(events)).toEqual([
      expect.objectContaining({
        providerId: "example-provider",
        area: "script",
        level: "warn",
        code: "SCRIPT_EXPECTATION_FAILED",
        detail: "expected at least 5 profiles, found 1",
      }),
    ]);
  });

  it("records an info event when every expectation holds", async () => {
    const { events, controller, seed } = build(passingScript);
    await seed();

    expect(await controller.recompose()).toBe(true);
    expect(scriptEvents(events)).toEqual([
      expect.objectContaining({
        area: "script",
        level: "info",
        code: "SCRIPT_EXPECTATIONS_MET",
      }),
    ]);
  });

  it("keeps the failures on a cache hit without running the script again", async () => {
    const { controller, events, runs, seed } = build(strictScript);
    await seed();

    expect(await controller.recompose()).toBe(true);
    expect(await controller.recompose()).toBe(true);

    expect(runs()).toBe(1);
    expect(scriptEvents(events).map((event) => event.code)).toEqual([
      "SCRIPT_EXPECTATION_FAILED",
      "SCRIPT_EXPECTATION_FAILED",
    ]);
  });

  it("records no expectation event for a script that declares none", async () => {
    const { events, controller, seed } = build(DEFAULT_SCRIPT_SOURCE);
    await seed();

    expect(await controller.recompose()).toBe(true);
    expect(scriptEvents(events)).toEqual([]);
  });
});
