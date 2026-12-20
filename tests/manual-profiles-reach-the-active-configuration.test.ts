import { afterEach, describe, expect, it } from "vitest";

import {
  CachedSourceScript,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import { activateManualThroughComposition } from "../src/application/manual-activation";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { ProviderBootstrapSettings } from "../src/domain/configuration-provider";
import { DEFAULT_SCRIPT_SOURCE } from "../src/domain/default-script";
import { parseIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  enabledProviderSources,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  SCRIPT_CACHE_SCHEMA_VERSION,
  type CachedScriptResult,
  type StoredScriptSource,
} from "../src/domain/script-cache";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import { executeScriptRequest } from "../src/sandbox/script-runtime";

const now = 1_753_574_400_000;

const MANUAL = [
  "[profile hand-written]",
  "role_arn = arn:aws:iam::111122223333:role/ExampleHand",
  "",
].join("\n");

const MANUAL_WITH_SETTINGS = `[sws-settings]\neffective_columns = profile,account\n\n${MANUAL}`;

const PROVIDED = [
  "[profile from-provider]",
  "role_arn = arn:aws:iam::210987654321:role/ExampleProvided",
  "",
].join("\n");

const provider = (
  overrides: Partial<Extract<ProviderEntry, { kind: "s3" }>> = {},
): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "us-east-1",
  bucket: "example-config-bucket",
  key: "workspace/config.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: { accountId: "210987654321", rolePatterns: ["ReadOnly"] },
  derivedFrom: null,
  ...overrides,
});

const settingsWith = (entry: ProviderEntry): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [entry],
});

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

const defaultScript: ScriptRunner = {
  run: async (input) => {
    const result = await executeScriptRequest({
      protocolVersion: 1,
      nonce: "manual-profiles-reach-active-0001",
      type: "RUN_SCRIPT",
      payload: {
        functionSource: DEFAULT_SCRIPT_SOURCE,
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

const chromeStub = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: { contains: async () => true, request: async () => true },
      tabs: { create: async () => ({ id: 1 }), remove: async () => undefined },
    },
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () => {
      throw new Error("network disabled in tests");
    },
  });
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

const setUp = async (manualText: string | null = null) => {
  chromeStub();
  let active: ActiveConfiguration | null = null;
  const published: ActiveConfiguration[] = [];
  const configuration = new ConfigurationService({
    read: async () => active,
    write: async (value) => {
      active = value;
      published.push(value);
    },
  });
  let manual = manualText;
  const manualIni = {
    read: async () => manual,
    write: async (rawIni: string) => {
      manual = rawIni;
    },
    writable: async () => true,
  };
  let settings = settingsWith(provider());
  const cache = new MemoryCache();
  await cache.writeSource({
    schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
    providerId: "s3-alpha000",
    providerName: "Alpha",
    identity: {
      kind: "s3",
      region: "us-east-1",
      bucket: "example-config-bucket",
      key: "workspace/config.ini",
    },
    sourceRevision: "revision-1",
    sourceText: PROVIDED,
    fetchedAt: now,
  });
  const gateway = new CachedSourceScript(defaultScript, cache, {
    scriptSha256: async () => null,
    providerSources: async () => enabledProviderSources(settings),
    manualIni: () => manualIni.read(),
  });
  let bootstrap: ProviderBootstrapSettings = {
    schemaVersion: 1,
    selectedProviderId: null,
  };
  const runtimes = new Map<string, ProviderAuthRuntime>();
  let activations = 0;
  const controller = new ProviderRuntimeController(
    configuration,
    {
      read: async () => structuredClone(settings),
      write: async (value) => {
        settings = structuredClone(value);
      },
    },
    {
      read: async () => bootstrap,
      write: async (value) => {
        bootstrap = value;
      },
    },
    {
      for: (providerId: string) => ({
        read: async () => runtimes.get(providerId) ?? null,
        write: async (value: ProviderAuthRuntime) => {
          runtimes.set(providerId, value);
        },
        clear: async () => {
          runtimes.delete(providerId);
        },
        readLastFailure: async () => null,
        writeLastFailure: async () => undefined,
      }),
      clear: async (providerId: string) => {
        runtimes.delete(providerId);
      },
    },
    gateway,
    manualIni,
    () => {
      activations += 1;
    },
    {
      read: async () => [],
      append: async () => undefined,
      clear: async () => undefined,
    },
    {
      read: async () => [],
      write: async () => undefined,
      clear: async () => undefined,
    },
    () => now,
  );
  await controller.initialize();
  const activate = (rawIni: string) =>
    activateManualThroughComposition(
      {
        readManualIni: () => manualIni.read(),
        writeManualIni: (text) => manualIni.write(text).then(() => true),
        readActive: () => configuration.getActive(),
        applyTagRules: (graph) => configuration.applyTagRules(graph),
        recompose: () => controller.recompose(),
      },
      rawIni,
    );
  const activeProfiles = async (): Promise<string[]> => {
    const current = await configuration.getActive();
    return current === null
      ? []
      : parseIni(current.rawIni, "tolerant").profiles.map(
          (profile) => profile.name,
        );
  };
  const breakActive = async (): Promise<void> => {
    await configuration.activateProvided(PROVIDED);
  };
  return {
    configuration,
    controller,
    activate,
    activeProfiles,
    breakActive,
    published,
    activations: () => activations,
  };
};

describe("profiles written by hand reach the active configuration", () => {
  it("keeps them beside a provider's profiles on activation, also once the provider definitions are saved", async () => {
    const { controller, activate, activeProfiles } = await setUp();

    expect((await activate(MANUAL)).kind).toBe("recomposed");
    expect(await activeProfiles()).toEqual(
      expect.arrayContaining(["hand-written", "from-provider"]),
    );

    await controller.saveSettings(settingsWith(provider({ name: "Renamed" })));

    expect(await activeProfiles()).toEqual(
      expect.arrayContaining(["hand-written", "from-provider"]),
    );
  });

  it("keeps them when a provider change recomposes the stored sources", async () => {
    const { controller, activeProfiles } = await setUp(MANUAL);
    await controller.recompose();

    await controller.saveSettings(
      settingsWith(provider({ derivedFrom: "corp", sessionTags: ["prod"] })),
    );

    expect(await activeProfiles()).toEqual(
      expect.arrayContaining(["hand-written", "from-provider"]),
    );
  });

  it("restores them on start when the active configuration lost them, and changes nothing when it did not", async () => {
    const { controller, activeProfiles, breakActive, published, activations } =
      await setUp(MANUAL);
    await breakActive();
    expect(await activeProfiles()).toEqual(["from-provider"]);

    expect(await controller.recomposeIfChanged()).toBe(true);
    expect(await activeProfiles()).toEqual(
      expect.arrayContaining(["hand-written", "from-provider"]),
    );
    const settled = published.length;
    const notified = activations();

    expect(await controller.recomposeIfChanged()).toBe(true);
    expect(published).toHaveLength(settled);
    expect(activations()).toBe(notified);
  });

  it("recomposes a settings-only write-back when the active configuration lacks them", async () => {
    const { activate, activeProfiles, breakActive } = await setUp(MANUAL);
    await breakActive();

    expect((await activate(MANUAL_WITH_SETTINGS)).kind).toBe("recomposed");
    expect(await activeProfiles()).toEqual(
      expect.arrayContaining(["hand-written", "from-provider"]),
    );
  });

  it("still skips recomposition for a settings-only write-back when they are already there", async () => {
    const { controller, activate, published } = await setUp(MANUAL);
    await controller.recompose();
    const settled = published.length;

    expect((await activate(MANUAL_WITH_SETTINGS)).kind).toBe("settings-only");
    expect(published).toHaveLength(settled);
  });
});
