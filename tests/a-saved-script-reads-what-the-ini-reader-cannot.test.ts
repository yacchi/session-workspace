import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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
import {
  profileNamesOfIni,
  profileNamesOfSource,
} from "../src/domain/effective-configuration";
import type { ProviderSourceRef } from "../src/domain/provider-integration";
import {
  SCRIPT_CACHE_SCHEMA_VERSION,
  type CachedScriptResult,
  type StoredScriptSource,
} from "../src/domain/script-cache";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import { validateProviderIntegrationRequest } from "../src/shared/provider-integration-messages";
import { executeScriptRequest } from "../src/sandbox/script-runtime";

const read = (path: string): string =>
  readFileSync(resolve(import.meta.dirname, "..", path), "utf8");

const jsonSource = JSON.stringify({
  roles: [
    { name: "first", arn: "arn:aws:iam::111122223333:role/ExampleFirst" },
    { name: "second", arn: "arn:aws:iam::111122223333:role/ExampleSecond" },
  ],
});

const script = `function parseSource(source) {
  if (source.providerId !== "example-provider") return null;
  return JSON.parse(source.text).roles.map((role) => ({
    name: role.name,
    values: { role_arn: role.arn },
  }));
}
const pipeline = [(profiles) => profiles];`;

class MemoryCache implements ScriptCacheRepository {
  sources: StoredScriptSource[] = [];
  cache: CachedScriptResult | null = null;
  async readSource(): Promise<StoredScriptSource | null> {
    return this.sources[0] ?? null;
  }
  async readSources(
    refs: readonly ProviderSourceRef[],
  ): Promise<StoredScriptSource[]> {
    const keys = new Set(
      refs.map((ref) => `${ref.providerId}:${ref.sourceKind}`),
    );
    return this.sources.filter((entry) =>
      keys.has(`${entry.providerId}:${entry.identity.kind}`),
    );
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

const installed = { source: script };

const runner: ScriptRunner = {
  run: async (input) => {
    const result = await executeScriptRequest({
      protocolVersion: 1,
      nonce: "recompose-test-nonce-0001",
      type: "RUN_SCRIPT",
      payload: {
        functionSource: installed.source,
        sources: input.sources,
        previousIni: "",
      },
    });
    const payload = result.payload as { kind: string; output?: string };
    return payload.kind === "output" && payload.output !== undefined
      ? { ok: true, rawIni: payload.output }
      : { ok: false, code: "SCRIPT_RESULT_INVALID" };
  },
};

const sourceRef: ProviderSourceRef = {
  providerId: "example-provider",
  providerName: "example-provider",
  sourceKind: "s3",
};

const build = () => {
  const cache = new MemoryCache();
  const repository = new MemoryConfiguration();
  const configuration = new ConfigurationService(repository);
  const gateway = new CachedSourceScript(
    runner,
    cache,
    {
      scriptSha256: async () => "example-script-digest",
      providerSources: async () => [sourceRef],
      manualIni: async () => null,
    },
    undefined,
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
  return { cache, configuration, controller };
};

describe("A saved Script takes effect without a fetch", () => {
  it("recomposes a cached source the INI reader cannot read through parseSource", async () => {
    const { cache, configuration, controller } = build();
    await cache.writeSource({
      schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
      providerId: "example-provider",
      providerName: "example-provider",
      identity: {
        kind: "s3",
        region: "us-east-1",
        bucket: "example-bucket",
        key: "example.json",
      },
      sourceRevision: "revision-1",
      sourceText: jsonSource,
      fetchedAt: 1_700_000_000_000,
    });
    expect(profileNamesOfIni(jsonSource)).toEqual([]);

    expect(await controller.recompose()).toBe(true);

    const active = await configuration.getActive();
    expect(active).not.toBeNull();
    expect(
      profileNamesOfSource(active?.graph ?? null, "example-provider").sort(),
    ).toEqual(["first", "second"]);
  });

  it("reports failure when nothing can be composed", async () => {
    const { controller } = build();

    expect(await controller.recompose()).toBe(false);
  });

  it("counts a provider's profiles from the composed result, not from its source text", () => {
    expect(profileNamesOfSource(null, "example-provider")).toEqual([]);
  });

  it("accepts the recompose request only with an empty payload", () => {
    const request = {
      protocolVersion: 1,
      requestId: "recompose-1",
      type: "RECOMPOSE_CONFIGURATION",
      payload: {},
    };

    expect(validateProviderIntegrationRequest(request)).toEqual(request);
    expect(
      validateProviderIntegrationRequest({
        ...request,
        payload: { providerId: "example-provider" },
      }),
    ).toBeNull();
  });

  it("is asked for by the options page after every save, and answered by the worker", () => {
    const options = read("src/options.ts");
    const install = options.indexOf("const installed = async");
    const recompose = options.indexOf(
      "await recomposeConfiguration()",
      install,
    );
    expect(install).toBeGreaterThan(-1);
    expect(recompose).toBeGreaterThan(install);
    expect(recompose - install).toBeLessThan(120);
    expect(options).toContain('type: "RECOMPOSE_CONFIGURATION"');
    expect(read("src/background/message-router.ts")).toContain(
      "await providerRuntime.recompose()",
    );
  });

  it("counts a provider's profiles from the active configuration in both reports", () => {
    const options = read("src/options.ts");
    expect(options).toContain(
      "profileNamesOfSource(active.graph, providerId).length",
    );
    expect(options).not.toContain(
      "profileNamesOfIni(source.sourceText).length",
    );
  });
});
