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
import { connectPermissionOrigins } from "../src/application/provider-connect-permissions";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  MANUAL_PROVIDER_ID,
  PROVIDER_SETTINGS_BUDGET_BYTES,
  defaultProviderIntegrationSettings,
  enabledProviderSources,
  generateProviderEntryId,
  migrateProviderIntegrationSettings,
  providerEntryOf,
  providerSettingsBytes,
  providerSettingsFitSyncBudget,
  validateProviderEntry,
  validateProviderEntryId,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
  type ProviderSourceRef,
} from "../src/domain/provider-integration";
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

const twoProviders = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alpha(), beta()],
});

const oneProvider = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alpha()],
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

// A local-only area, standing in for chrome.storage.local: the real
// repositories are exercised against it so that "no orphan remains" is a claim
// about stored keys, not about a mock's bookkeeping.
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
  // One slot per provider id, exactly like the split store the service worker
  // builds: the point of this harness is that the slots cannot collide.
  const runtimes = new Map<string, ProviderAuthRuntime>();
  const failures = new Map<string, string>();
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
          const code = failures.get(providerId);
          return code
            ? {
                schemaVersion: 1 as const,
                providerId,
                code,
                at: now,
              }
            : null;
        },
        async writeLastFailure(value) {
          failures.set(providerId, value.code);
        },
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
    failures,
    events,
    getStored: () => stored,
  };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("Phase 15 providers as a managed list", () => {
  it("configures two S3 providers with different Identity Centers, each holding its own auth", async () => {
    chromeStub();
    offlineFetch();
    const area = new MemoryArea();
    const fixture = controllerWith(twoProviders(), area);
    await fixture.controller.initialize();

    const settings = fixture.getStored();
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
    expect(settings.providers).toHaveLength(2);
    // Two deployments, two Identity Centers: the whole reason the single
    // awsDeployment slot had to go.
    expect(
      settings.providers.map((entry) =>
        entry.kind === "s3" ? entry.awsDeployment.startUrl : null,
      ),
    ).toEqual([
      "https://alpha.awsapps.com/start",
      "https://beta.awsapps.com/start",
    ]);

    fixture.runtimes.set("s3-alpha000", runtimeFor("s3-alpha000"));
    fixture.runtimes.set("s3-beta0000", runtimeFor("s3-beta0000"));
    const summaries = await fixture.controller.authSummaries();
    expect(summaries.map((summary) => summary.providerId)).toEqual([
      "s3-alpha000",
      "s3-beta0000",
    ]);
    expect(
      summaries.every((summary) => summary.authState === "connected"),
    ).toBe(true);
    expect(
      summaries.every((summary) => summary.method === "identity-center"),
    ).toBe(true);

    // The connect permissions of one entry never include the other's bucket or
    // Identity Center hosts, but include the loopback redirect-capture origin.
    expect(connectPermissionOrigins(settings, "s3-alpha000")).toEqual([
      "https://alpha-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
      "https://oidc.ap-northeast-1.amazonaws.com/*",
      "https://portal.sso.ap-northeast-1.amazonaws.com/*",
      "https://sts.ap-northeast-1.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
      "http://127.0.0.1/*",
    ]);
    expect(connectPermissionOrigins(settings, "s3-beta0000")).toEqual([
      "https://beta-config-bucket.s3.us-east-1.amazonaws.com/*",
      "https://oidc.us-east-1.amazonaws.com/*",
      "https://portal.sso.us-east-1.amazonaws.com/*",
      "https://sts.us-east-1.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
      "http://127.0.0.1/*",
    ]);
  });

  it("reports a local service as connected exactly when its endpoint permission is held", async () => {
    let granted = true;
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: { id: "test-extension" },
        permissions: {
          contains: async () => granted,
          request: async () => true,
        },
        tabs: {
          create: async () => ({ id: 1 }),
          remove: async () => undefined,
        },
      },
    });
    offlineFetch();
    const fixture = controllerWith(
      {
        ...defaultProviderIntegrationSettings(),
        providers: [
          {
            id: "loopback-local",
            name: "Local",
            kind: "loopback",
            enabled: true,
            endpoint: "http://127.0.0.1:8080/config.txt",
          },
        ],
      },
      new MemoryArea(),
    );
    await fixture.controller.initialize();

    const [connected] = await fixture.controller.authSummaries();
    expect(connected?.authState).toBe("connected");
    expect(connected?.originsGranted).toBe(true);

    granted = false;
    const [revoked] = await fixture.controller.authSummaries();
    expect(revoked?.authState).toBe("not-connected");
  });

  it("shows a durable terminal failure after the worker forgets its status", async () => {
    chromeStub();
    offlineFetch();
    const fixture = controllerWith(oneProvider(), new MemoryArea());
    await fixture.controller.initialize();
    fixture.failures.set("s3-alpha000", "AUTHORIZATION_EXPIRED");
    const summary = await fixture.controller.authSummary("s3-alpha000");
    expect(summary?.authState).toBe("expired");
    expect(summary?.failureCode).toBe("AUTHORIZATION_EXPIRED");
    fixture.failures.clear();
    const fresh = await fixture.controller.authSummary("s3-alpha000");
    expect(fresh?.authState).toBe("not-connected");
  });

  it("removing one provider leaves the other untouched and orphans nothing", async () => {
    chromeStub();
    offlineFetch();
    const area = new MemoryArea();
    const fixture = controllerWith(twoProviders(), area);
    await fixture.controller.initialize();
    fixture.runtimes.set("s3-alpha000", runtimeFor("s3-alpha000"));
    fixture.runtimes.set("s3-beta0000", runtimeFor("s3-beta0000"));
    await fixture.repository.writeSource(storedSource("s3-alpha000", "alpha"));
    await fixture.repository.writeSource(storedSource("s3-beta0000", "beta"));
    await fixture.repository.writeCache({
      schemaVersion: 1,
      providerId: "s3-alpha000",
      sourcesRevision: "b".repeat(64),
      scriptSha256: "c".repeat(64),
      rawIni: "[profile old]",
      expectationFailures: null,
      runAt: now,
      staleSince: null,
      lastFailureCode: null,
    });

    await fixture.controller.saveSettings({
      ...defaultProviderIntegrationSettings(),
      providers: [beta()],
    });

    // The three things keyed by a provider id, all gone for the removed one and
    // all intact for the survivor.
    expect(fixture.runtimes.has("s3-alpha000")).toBe(false);
    expect(fixture.runtimes.get("s3-beta0000")).toBeDefined();
    expect(
      await fixture.repository.readSource(sourceRefOf("s3-alpha000")),
    ).toBeNull();
    expect(
      await fixture.repository.readSource(sourceRefOf("s3-beta0000")),
    ).toMatchObject({
      sourceText: "beta",
    });
    // The cached INI was derived from a collection that no longer exists, so
    // the stale entry is dropped; the save then re-derives from what is left.
    expect(await fixture.repository.readCache()).toMatchObject({
      providerId: "s3-beta0000",
      rawIni: "[profile s3-beta0000]",
    });
    // And nothing is left in storage under the removed id at all.
    expect(
      Object.keys(
        (area.value["configuration.script.source"] ?? {}) as Record<
          string,
          unknown
        >,
      ),
      // Keyed by provider AND source: a provider that reads two things keeps
      // two payloads, so the id alone can no longer name a stored record.
    ).toEqual(["s3-beta0000:s3"]);
    expect(
      fixture.events.some(
        (event) =>
          event.providerId === "s3-alpha000" &&
          event.detail === "status=provider-removed",
      ),
    ).toBe(true);
  });

  it("sweeps a payload whose provider vanished from the definition elsewhere", async () => {
    chromeStub();
    offlineFetch();
    const area = new MemoryArea();
    // A list edited on another machine: only beta survives, but this machine
    // still holds alpha's payload from before the change.
    const fixture = controllerWith(
      { ...defaultProviderIntegrationSettings(), providers: [beta()] },
      area,
    );
    await fixture.repository.writeSource(storedSource("s3-alpha000", "alpha"));
    await fixture.repository.writeSource(storedSource("s3-beta0000", "beta"));

    await fixture.controller.initialize();

    expect(
      await fixture.repository.readSource(sourceRefOf("s3-alpha000")),
    ).toBeNull();
    expect(
      await fixture.repository.readSource(sourceRefOf("s3-beta0000")),
    ).not.toBeNull();
  });

  it("hands the script one source entry per enabled provider and nothing for a disabled one", async () => {
    chromeStub();
    offlineFetch();
    const area = new MemoryArea();
    const fixture = controllerWith(twoProviders(), area);
    await fixture.controller.initialize();
    await fixture.repository.writeSource(storedSource("s3-alpha000", "alpha"));
    await fixture.repository.writeSource(storedSource("s3-beta0000", "beta"));

    // The runner writes one section per contributing source, so the INI names
    // exactly which providers reached the script.
    await expect(fixture.script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: "[profile s3-alpha000]\n[profile s3-beta0000]",
    });

    await fixture.controller.saveSettings({
      ...defaultProviderIntegrationSettings(),
      providers: [{ ...alpha(), enabled: false }, beta()],
    });

    // A disabled provider keeps its stored payload — its definition is intact —
    // but contributes nothing to the configuration.
    expect(
      await fixture.repository.readSource(sourceRefOf("s3-alpha000")),
    ).not.toBeNull();
    await expect(fixture.script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: "[profile s3-beta0000]",
    });
  });

  it("migrates the single-slot stored shape without losing the provider or its deployment, and drops the options it used to carry", () => {
    const legacy = {
      schemaVersion: 1,
      selectedProviderId: "s3-config",
      scriptOptions: { user: "alice" },
      // The single-slot shape kept the account and the role inside the
      // deployment, so a migration has to split them out.
      awsDeployment: {
        ...deployment(),
        accountId: "000000000000",
        roleName: "AlphaRole",
      },
      s3: {
        schemaVersion: 1,
        providerId: "s3-config",
        region: "ap-northeast-1",
        bucket: "legacy-config-bucket",
        key: "workspace/config.ini",
        expectedETag: null,
        expectedVersionId: null,
        expectedSchema: null,
        authOrigins: ["https://auth.example.test"],
      },
      loopback: {
        schemaVersion: 1,
        providerId: "loopback-config",
        enabled: true,
        endpoint: "http://127.0.0.1:8765/config",
      },
    };

    const migrated = migrateProviderIntegrationSettings(legacy);
    expect(validateProviderIntegrationSettings(migrated)).toBe(true);
    expect(JSON.stringify(migrated)).not.toContain("authOrigins");
    // The options field is gone from the schema, so a stored value that still
    // carries one is read for its providers and nothing else: a script holds
    // its own constants now.
    expect(Object.keys(migrated)).toEqual(["schemaVersion", "providers"]);
    expect(migrated.providers).toHaveLength(2);

    const s3 = providerEntryOf(migrated, "s3-config");
    expect(s3?.kind).toBe("s3");
    // The id is preserved verbatim: it keys the auth runtime, the stored
    // payload and the script cache, so a new one would have cost the user
    // their session and forced a reconnect.
    expect(s3?.id).toBe("s3-config");
    expect(s3?.enabled).toBe(true);
    expect(s3?.kind === "s3" ? s3.bucket : null).toBe("legacy-config-bucket");
    expect(s3?.kind === "s3" ? s3.key : null).toBe("workspace/config.ini");
    expect(s3?.kind === "s3" ? s3.awsDeployment : null).toEqual(deployment());
    expect(s3?.kind === "s3" ? s3.fetchIdentity : null).toEqual({
      kind: "assignment",
      accountId: "000000000000",
      roleName: "AlphaRole",
    });

    const loopback = providerEntryOf(migrated, "loopback-config");
    expect(loopback?.kind === "loopback" ? loopback.endpoint : null).toBe(
      "http://127.0.0.1:8765/config",
    );
    // Only the selected provider contributed before, so only it is enabled now.
    expect(loopback?.enabled).toBe(false);

    // Already-migrated settings pass through unchanged, and an unreadable value
    // falls back to the empty list rather than throwing.
    expect(migrateProviderIntegrationSettings(migrated)).toEqual(migrated);
    expect(migrateProviderIntegrationSettings({ nonsense: true })).toEqual(
      defaultProviderIntegrationSettings(),
    );
  });

  it("keeps a migrated manual-only configuration and never turns manual into an entry", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 1,
      selectedProviderId: "manual",
      scriptOptions: {},
      awsDeployment: null,
      s3: null,
      loopback: null,
    });
    expect(migrated.providers).toEqual([]);
  });

  it("cannot express manual as a list entry, so it can be neither added nor removed", () => {
    // Structural, not a UI convention: the id is refused by the validator that
    // every entry passes through, so no save, no message and no migration can
    // ever put manual in the list.
    expect(validateProviderEntryId(MANUAL_PROVIDER_ID)).toBe(false);
    expect(
      validateProviderEntry({
        id: MANUAL_PROVIDER_ID,
        name: "Manual",
        kind: "loopback",
        enabled: true,
        endpoint: "http://127.0.0.1:8765/config",
      }),
    ).toBe(false);
    expect(
      validateProviderIntegrationSettings({
        ...defaultProviderIntegrationSettings(),
        providers: [
          {
            id: MANUAL_PROVIDER_ID,
            name: "Manual",
            kind: "loopback",
            enabled: true,
            endpoint: "http://127.0.0.1:8765/config",
          },
        ],
      }),
    ).toBe(false);
    // Removing it is equally impossible: it is never in the list to begin with,
    // and the default configuration is an empty one.
    expect(
      providerEntryOf(defaultProviderIntegrationSettings(), MANUAL_PROVIDER_ID),
    ).toBeNull();
  });

  it("generates ids that survive a rename and never collide", () => {
    const ids = new Set<string>();
    for (let index = 0; index < 200; index += 1) {
      const id = generateProviderEntryId("s3", [...ids]);
      expect(validateProviderEntryId(id)).toBe(true);
      expect(ids.has(id)).toBe(false);
      ids.add(id);
    }
    const entry = { ...alpha(), name: "Renamed twice over" };
    expect(entry.id).toBe(alpha().id);
    expect(validateProviderEntry(entry)).toBe(true);
  });

  it("rejects a list that exceeds the bound the synced item budget is sized for", () => {
    const providers = Array.from({ length: 9 }, (_unused, index) => ({
      ...alpha(),
      id: `s3-bulk000${index}`,
      name: `Bulk ${index}`,
    }));
    expect(
      validateProviderIntegrationSettings({
        ...defaultProviderIntegrationSettings(),
        providers,
      }),
    ).toBe(false);
    // The definition of one provider stays small: it holds what the operator
    // typed and nothing derived, so eight of them fit the 8KB item budget with
    // room to spare.
    expect(JSON.stringify(alpha()).length).toBeLessThan(400);
  });

  it("rejects two entries sharing an id, because the id is what keys the runtime", () => {
    expect(
      validateProviderIntegrationSettings({
        ...defaultProviderIntegrationSettings(),
        providers: [alpha(), { ...beta(), id: alpha().id }],
      }),
    ).toBe(false);
  });

  it("keeps a normal list inside the synced item budget and rejects a schema-legal one that overshoots it", () => {
    expect(
      providerSettingsFitSyncBudget({
        ...defaultProviderIntegrationSettings(),
        providers: [alpha(), beta()],
      }),
    ).toBe(true);
    // Every field below is within the rules validateProviderEntry enforces,
    // and the list is at MAX_PROVIDER_ENTRIES — the count alone does not keep
    // the value syncable, so the size is what the editor checks.
    const bulky: ProviderIntegrationSettings = {
      ...defaultProviderIntegrationSettings(),
      providers: Array.from({ length: 8 }, (_, index) => ({
        ...alpha(),
        id: `s3-bulk${String(index).padStart(4, "0")}`,
        name: "N".repeat(64),
        key: `${"k/".repeat(500)}config.json`,
      })),
    };
    expect(validateProviderIntegrationSettings(bulky)).toBe(true);
    expect(providerSettingsFitSyncBudget(bulky)).toBe(false);
    expect(providerSettingsBytes(bulky)).toBeGreaterThan(
      PROVIDER_SETTINGS_BUDGET_BYTES,
    );
  });

  it("keeps the other providers when a stored list carries an entry this build cannot parse", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 2,
      // Still carrying the options field an older build wrote. It is not part
      // of the schema any more, and reading it must cost nothing.
      scriptOptions: {},
      providers: [
        alpha(),
        { ...beta(), kind: "from-the-future" },
        { ...beta(), id: "s3-gamma000" },
      ],
    });
    expect(migrated.providers.map((entry) => entry.id)).toEqual([
      "s3-alpha000",
      "s3-gamma000",
    ]);
  });
});
