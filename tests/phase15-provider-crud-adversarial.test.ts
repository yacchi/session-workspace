import { afterEach, describe, expect, it } from "vitest";

import {
  CachedSourceScript,
  type ScriptInputs,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  enabledProviderSources,
  migrateProviderIntegrationSettings,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
  type ProviderSourceRef,
} from "../src/domain/provider-integration";
import { SYNCABLE_ITEM_BUDGET_BYTES } from "../src/domain/sync-storage";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import type { ProviderBootstrapSettings } from "../src/domain/configuration-provider";

// One contribution of one provider, in the terms the source collection is
// keyed by. Every payload these tests write is an S3 source of its provider.
const sourceRefOf = (providerId: string): ProviderSourceRef => ({
  providerId,
  providerName: "Test provider",
  sourceKind: "s3",
});

const now = 1_753_574_400_000;

const deployment = (
  overrides: Partial<AwsCredentialDeployment> = {},
): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: "https://alpha.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
  ...overrides,
});

const alpha = (): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment(),
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000000",
    roleName: "AlphaRole",
  },
  derivedFrom: null,
});

const beta = (): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-beta0000",
  name: "Beta",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "us-east-1",
  bucket: "beta-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment({
    startUrl: "https://beta.awsapps.com/start",
    oidcRegion: "us-east-1",
  }),
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000001",
    roleName: "BetaRole",
  },
  derivedFrom: null,
});

const runtimeFor = (providerId: string): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId,
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now,
  expiresAt: now + 3_600_000,
});

const chromeStub = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: { contains: async () => true, request: async () => true },
      tabs: { create: async () => ({ id: 1 }), remove: async () => undefined },
    },
  });
};

const offlineFetch = (): void => {
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () => {
      throw new Error("network disabled in tests");
    },
  });
};

class MemoryArea {
  value: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(items));
  }
  async remove(key: string): Promise<void> {
    delete this.value[key];
  }
}

const storedSource = (providerId: string, text: string) => ({
  schemaVersion: 1 as const,
  providerId,
  providerName: "Test provider",
  identity: { kind: "s3" as const, region: "us-east-1", bucket: "b", key: "k" },
  sourceRevision: `rev-${providerId}`,
  sourceText: text,
  fetchedAt: now,
});

const controllerWith = (
  settings: ProviderIntegrationSettings,
  cacheArea: MemoryArea,
) => {
  const events: ProviderDiagnosticEvent[] = [];
  let active: ActiveConfiguration | null = null;
  const configuration: ConfigurationRepository = {
    async read() {
      return active;
    },
    async write(value) {
      active = value;
    },
  };
  let stored = structuredClone(settings);
  let bootstrap: ProviderBootstrapSettings = {
    schemaVersion: 1,
    selectedProviderId: null,
  };
  const runtimes = new Map<string, ProviderAuthRuntime>();
  const repository = new ChromeStorageScriptCacheRepository(cacheArea);
  const runner: ScriptRunner = {
    async run(input) {
      return {
        ok: true,
        rawIni: input.sources
          .map((source) => `[profile ${source.providerId}]`)
          .join("\n"),
      };
    },
  };
  const inputs: ScriptInputs = {
    scriptSha256: async () => "a".repeat(64),
    providerSources: async () => enabledProviderSources(stored),
  };
  const script = new CachedSourceScript(
    runner,
    repository,
    inputs,
    undefined,
    () => now,
  );
  const controller = new ProviderRuntimeController(
    new ConfigurationService(configuration),
    {
      async read() {
        return structuredClone(stored);
      },
      async write(value) {
        stored = structuredClone(value);
      },
    },
    {
      async read() {
        return bootstrap;
      },
      async write(value) {
        bootstrap = value;
      },
    },
    {
      for: (providerId: string) => ({
        async read() {
          return runtimes.get(providerId) ?? null;
        },
        async write(value: ProviderAuthRuntime) {
          runtimes.set(providerId, value);
        },
        async clear() {
          runtimes.delete(providerId);
        },
        async readLastFailure() {
          return null;
        },
        async writeLastFailure() {},
      }),
      async clear(providerId: string) {
        runtimes.delete(providerId);
      },
    },
    script,
    undefined,
    undefined,
    {
      async read() {
        return [...events];
      },
      async append(event) {
        events.push(event);
      },
      async clear() {
        events.length = 0;
      },
    },
    {
      async read() {
        return [];
      },
      async write() {},
      async clear() {},
    },
    () => now,
  );
  return {
    controller,
    script,
    repository,
    runtimes,
    events,
    getStored: () => stored,
  };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("Phase 15 provider CRUD adversarial", () => {
  it("allows two providers to share a display name, because identity is the id and never the name", async () => {
    chromeStub();
    offlineFetch();
    const area = new MemoryArea();
    const twins: ProviderIntegrationSettings = {
      ...defaultProviderIntegrationSettings(),
      providers: [
        { ...alpha(), name: "Same Name" },
        { ...beta(), name: "Same Name" },
      ],
    };
    // The renamed-twin case is legal at the domain layer: names are display
    // text, not identity, so a duplicate must not be rejected by the
    // validator...
    expect(validateProviderIntegrationSettings(twins)).toBe(true);

    const fixture = controllerWith(twins, area);
    await fixture.controller.initialize();
    fixture.runtimes.set("s3-alpha000", runtimeFor("s3-alpha000"));
    fixture.runtimes.set("s3-beta0000", runtimeFor("s3-beta0000"));
    const summaries = await fixture.controller.authSummaries();
    // ...and each same-named row must still resolve to its OWN auth runtime:
    // two rows named identically are not the same row.
    expect(summaries.map((summary) => summary.providerId).sort()).toEqual([
      "s3-alpha000",
      "s3-beta0000",
    ]);
    expect(
      summaries.every((summary) => summary.authState === "connected"),
    ).toBe(true);
  });

  it("tears down the auth runtime, stored source and cache of the provider that is currently connected when it is removed", async () => {
    chromeStub();
    offlineFetch();
    const area = new MemoryArea();
    const fixture = controllerWith(
      { ...defaultProviderIntegrationSettings(), providers: [alpha(), beta()] },
      area,
    );
    await fixture.controller.initialize();
    // Alpha is the CONNECTED one: it has a live auth runtime, a fetched
    // payload, and a cached script result computed while it was in
    // the collection.
    fixture.runtimes.set("s3-alpha000", runtimeFor("s3-alpha000"));
    fixture.runtimes.set("s3-beta0000", runtimeFor("s3-beta0000"));
    await fixture.repository.writeSource(storedSource("s3-alpha000", "alpha"));
    await fixture.repository.writeSource(storedSource("s3-beta0000", "beta"));
    await fixture.script.resolveStored();
    expect(await fixture.repository.readCache()).not.toBeNull();

    const before = await fixture.controller.authSummaries();
    expect(
      before.find((summary) => summary.providerId === "s3-alpha000")?.authState,
    ).toBe("connected");

    // Remove exactly the connected one, leaving the other in place.
    await fixture.controller.saveSettings({
      ...defaultProviderIntegrationSettings(),
      providers: [beta()],
    });

    // Nothing keyed by the removed, still-connected provider id may survive:
    // not the runtime, not its payload, not the shared cache entry that was
    // partly derived from it.
    expect(fixture.runtimes.has("s3-alpha000")).toBe(false);
    expect(
      await fixture.repository.readSource(sourceRefOf("s3-alpha000")),
    ).toBeNull();
    expect(fixture.runtimes.get("s3-beta0000")).toBeDefined();
    expect(
      await fixture.repository.readSource(sourceRefOf("s3-beta0000")),
    ).not.toBeNull();
  });

  it("keeps every well-formed entry when the stored list also carries one of an unknown kind", () => {
    // What a NEWER version of the extension (running on another machine, via
    // sync) might have written: a provider kind this build does not know.
    // This is the forward-compatibility half of the migration guarantee — a
    // single unrecognised entry must not cost the user every OTHER provider
    // they configured.
    const stored = {
      schemaVersion: 2,
      // The options field an older build wrote, now gone from the schema: it
      // must be read past, not treated as a reason to discard the list.
      scriptOptions: {},
      providers: [
        alpha(),
        {
          id: "future-abc12345",
          name: "From the future",
          kind: "future-kind",
          enabled: true,
        },
      ],
    };
    expect(validateProviderIntegrationSettings(stored)).toBe(false);

    const migrated = migrateProviderIntegrationSettings(stored);
    // The repository's read() path runs stored values through exactly this
    // function. If it falls back to the empty default here, then loading a
    // list that contains one entry this build cannot parse silently deletes
    // every provider the user configured, including the perfectly valid
    // "alpha" entry sitting right next to it.
    expect(migrated.providers.some((entry) => entry.id === "s3-alpha000")).toBe(
      true,
    );
  });

  it("does not invalidate the auth runtime of a provider renamed while its connection is live", async () => {
    chromeStub();
    offlineFetch();
    const area = new MemoryArea();
    const fixture = controllerWith(
      { ...defaultProviderIntegrationSettings(), providers: [alpha()] },
      area,
    );
    await fixture.controller.initialize();
    fixture.runtimes.set("s3-alpha000", runtimeFor("s3-alpha000"));

    // A pure rename: same id, same kind, same deployment, only the display
    // text changes — exactly what happens if the user edits the name field
    // while a connect (or a background refresh) for this id is in flight.
    await fixture.controller.saveSettings({
      ...defaultProviderIntegrationSettings(),
      providers: [{ ...alpha(), name: "Renamed Mid-Connect" }],
    });

    expect(fixture.runtimes.get("s3-alpha000")).toBeDefined();
    const summaries = await fixture.controller.authSummaries();
    expect(
      summaries.find((summary) => summary.providerId === "s3-alpha000")
        ?.authState,
    ).toBe("connected");
  });

  it("threatens the synced item budget once a full-size list uses the field lengths the validator itself allows", () => {
    // MAX_PROVIDER_ENTRIES=8 is justified in provider-integration.ts by "eight
    // entries at roughly 200 bytes each leave the 8KB item budget
    // comfortable" — a claim about typical entries, not about the field
    // lengths validateProviderEntry actually permits (64-char name, 63-char
    // bucket, a ~1KB key, a 512-char start URL, a 64-char role name). This
    // list is valid by every field-level rule the schema enforces, is at the
    // declared ceiling of 8 entries, and still blows well past the one
    // synced item this key is budgeted for — so a small number of providers
    // with long-but-legal names/keys/URLs is enough to silently fall out of
    // sync (StorageModeService.budget() reports it and the switch-to-sync
    // path holds it locally instead — see storage-mode-service.ts — but nothing
    // stops a user from filling the list to a state that never fits).
    const providers: ProviderEntry[] = Array.from(
      { length: 8 },
      (_, index) => ({
        id: `s3-bulk${String(index).padStart(4, "0")}`,
        name: "N".repeat(64),
        kind: "s3",
        sources: ["s3"],
        enabled: true,
        region: "ap-northeast-1",
        bucket: "b".repeat(63),
        key: "k/".repeat(500) + "config.json",
        awsDeployment: {
          kind: "identity-center",
          startUrl: `https://${"s".repeat(50)}.awsapps.com/start`,
          oidcRegion: "ap-northeast-1",
        },
        fetchIdentity: {
          kind: "assignment",
          accountId: "000000000000",
          roleName: "R".repeat(64),
        },
        derivedFrom: null,
      }),
    );
    const settings: ProviderIntegrationSettings = {
      schemaVersion: 2,
      providers,
    };
    // Every entry individually passes validateProviderEntry: nothing here is
    // out of bounds by the schema's own rules.
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
    const bytes = new TextEncoder().encode(JSON.stringify(settings)).length;
    const budget =
      SYNCABLE_ITEM_BUDGET_BYTES["configuration.provider.settings"];
    // This is the adversarial finding, made explicit rather than silently
    // passing: a schema-legal, at-the-declared-ceiling list overshoots the
    // budget the design comment claims it comfortably fits inside.
    expect(bytes).toBeGreaterThan(budget);
  });
});
