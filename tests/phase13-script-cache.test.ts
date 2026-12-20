import { describe, expect, it } from "vitest";

import {
  CachedSourceScript,
  readScriptCacheStatus,
  type ScriptInputs,
  type ScriptRunner,
  sourceFor,
} from "../src/application/cached-source-script";
import {
  ConfigurationProviderCoordinator,
  type ProviderSourceScriptResult,
} from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
  type ProviderSourceRef,
} from "../src/domain/provider-integration";
import { createStorageModePanel } from "../src/application/storage-mode-panel";
import {
  sha256Hex,
  type ConfigCandidate,
  type ConfigurationProvider,
  type ProviderBootstrapSettings,
} from "../src/domain/configuration-provider";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import {
  NEVER_SYNCED_STORAGE_KEYS,
  SYNCABLE_STORAGE_KEYS,
  syncBaseKeyOf,
} from "../src/domain/sync-storage";
import {
  scriptCacheHit,
  scriptSourceRevisionOf,
  scriptInputsRevision,
  validateCachedScriptResult,
  validateStoredScriptSource,
} from "../src/domain/script-cache";
import { ChunkedSyncStore } from "../src/infrastructure/chunked-sync-store";
import { GzipTextCodec } from "../src/infrastructure/gzip-text-codec";
import { ChromeStorageProviderBootstrapRepository } from "../src/infrastructure/provider-bootstrap-repository";
import {
  SplitProviderAuthRuntimeRepository,
  singleProviderAuthRuntimeStore,
} from "../src/infrastructure/provider-auth-runtime-repository";
import {
  syncCapableArea,
  type SyncBackend,
} from "../src/infrastructure/storage-areas";
import { SyncedStorageArea } from "../src/infrastructure/synced-storage-area";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import { validateProviderExtensionAction } from "../src/shared/provider-messages";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

// One contribution of one provider, in the terms the source collection is
// keyed by. Every payload these tests write is an S3 source of its provider.
const sourceRefOf = (providerId: string): ProviderSourceRef => ({
  providerId,
  providerName: "Test provider",
  sourceKind: "s3",
});

const SOURCE_KEY = "configuration.script.source";
const CACHE_KEY = "configuration.script.cache";

const sourceText = '{"roles":[{"name":"admin"}]}';
const iniFor = (roleName: string): string =>
  `[safe]\naws_account_id=000000000000\nrole_name=${roleName}\n`;

class MemoryArea {
  readonly value: Record<string, unknown> = {};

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

class MemorySyncBackend implements SyncBackend {
  readonly values: Record<string, unknown> = {};

  async getAll(): Promise<Record<string, unknown>> {
    return structuredClone(this.values);
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, structuredClone(items));
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) delete this.values[key];
  }
}

const activeRepository = (): ConfigurationRepository & {
  value: ActiveConfiguration | null;
} => {
  const state = {
    value: null as ActiveConfiguration | null,
    read: async () => (state.value ? structuredClone(state.value) : null),
    write: async (value: ActiveConfiguration) => {
      state.value = structuredClone(value);
    },
  };
  return state;
};

const recordingDiagnostics = (): ProviderDiagnosticsSink & {
  events: ProviderDiagnosticEvent[];
} => {
  const events: ProviderDiagnosticEvent[] = [];
  return {
    events,
    append: async (event) => {
      events.push(event);
    },
  };
};

const candidateFor = async (revision: string | null, text = sourceText) =>
  ({
    schemaVersion: 1,
    providerId: "s3-config",
    candidateId: "candidate-1",
    sourceText: text,
    digestSha256: await sha256Hex(text),
    providerRevision: revision,
    fetchedAt: 1_753_574_400_000,
    // What a connection stamps on every candidate it hands back: which kind of
    // provider, which of its sources, and what the user called it.
    sourceIdentity: {
      kind: "s3",
      providerName: "Test provider",
      region: "us-east-1",
      bucket: "b",
      key: "k",
    },
  }) satisfies ConfigCandidate;

// The digest the cache is keyed on, for the single-source collections these
// tests work with.
// The whole source goes into the tag now, payload included, so a helper that
// leaves the text blank computes a tag the extension never would.
const sourcesRevisionFor = (
  sourceRevision: string,
  providerId = "s3-config",
  text = sourceText,
): Promise<string> =>
  scriptInputsRevision({
    product: __ARW_PRODUCT_REVISION__,
    sources: [
      sourceFor({
        providerId,
        sourceIdentity: {
          kind: "s3",
          providerName: "Test provider",
          region: "us-east-1",
          bucket: "b",
          key: "k",
        },
        revision: sourceRevision,
        text,
      }),
    ],
  });

const providerFor = (
  candidate: ConfigCandidate,
): ConfigurationProvider & { fetches: number } => {
  const provider = {
    fetches: 0,
    providerId: "s3-config",
    connect: async () => ({ kind: "connected" as const, authRuntime: null }),
    fetchCandidate: async () => {
      provider.fetches += 1;
      return { kind: "candidate" as const, candidate };
    },
    disconnect: async () => undefined,
  };
  return provider;
};

const fetchAction = () => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "test-extension" } },
  });
  const validated = validateProviderExtensionAction(
    {
      protocolVersion: 1 as const,
      requestId: "fetch-1",
      type: "FETCH_CONFIGURATION_PROVIDER",
      payload: { providerId: "s3-config" },
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/popup.html",
    },
  );
  if (!validated) throw new Error("Expected trusted provider action");
  return validated;
};

// A runner whose script identity is controllable, so the tests can
// change one input at a time and watch what that does to the cache.
const runnerFor = (
  outputs: () => ProviderSourceScriptResult,
): ScriptRunner & {
  calls: Array<{ sourceRevision: string | null }>;
} => {
  const calls: Array<{ sourceRevision: string | null }> = [];
  return {
    calls,
    run: async (input) => {
      calls.push({ sourceRevision: input.sources[0]?.revision ?? null });
      return outputs();
    },
  };
};

const inputsFor = (state: { sha256: string | null }): ScriptInputs => ({
  scriptSha256: async () => state.sha256,
  providerSources: async () => [
    {
      providerId: "s3-config",
      providerName: "Test provider",
      sourceKind: "s3" as const,
    },
  ],
});

interface Harness {
  coordinator: ConfigurationProviderCoordinator;
  active: ReturnType<typeof activeRepository>;
  local: MemoryArea;
  diagnostics: ReturnType<typeof recordingDiagnostics>;
  cacheRepository: ChromeStorageScriptCacheRepository;
}

const harnessFor = (
  provider: ConfigurationProvider,
  runner: ScriptRunner,
  inputs: ScriptInputs,
  now: () => number = () => 1_753_574_500_000,
  localArea = new MemoryArea(),
): Harness => {
  const diagnostics = recordingDiagnostics();
  const cacheRepository = new ChromeStorageScriptCacheRepository(localArea);
  const script = new CachedSourceScript(
    runner,
    cacheRepository,
    inputs,
    diagnostics,
    now,
  );
  const active = activeRepository();
  const stateArea = new MemoryArea();
  const coordinator = new ConfigurationProviderCoordinator(
    [provider],
    new ConfigurationService(active),
    new ChromeStorageProviderBootstrapRepository(
      stateArea as unknown as chrome.storage.StorageArea,
    ),
    singleProviderAuthRuntimeStore(
      new SplitProviderAuthRuntimeRepository(
        new MemoryArea(),
        new MemoryArea(),
      ),
    ),
    now,
    undefined,
    script,
  );
  return {
    coordinator,
    active,
    local: localArea,
    diagnostics,
    cacheRepository,
  };
};

describe("Phase 13 local raw payload and on-demand script", () => {
  it("stores the fetched payload locally and transforms it, keyed by the provider revision", async () => {
    const candidate = await candidateFor("etag-1");
    const runner = runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") }));
    const harness = harnessFor(
      providerFor(candidate),
      runner,
      inputsFor({ sha256: "a".repeat(64) }),
    );

    await expect(
      harness.coordinator.fetchAndActivate(fetchAction()),
    ).resolves.toMatchObject({ ok: true, status: { phase: "success" } });

    // The payloads are stored as a map keyed by provider AND source: every
    // contribution keeps its own, so removing one cannot take another's with
    // it — and a provider that reads two things keeps two.
    const stored = (harness.local.value[SOURCE_KEY] as Record<string, unknown>)[
      "s3-config:s3"
    ];
    expect(validateStoredScriptSource(stored)).toBe(true);
    expect(stored).toMatchObject({
      providerId: "s3-config",
      sourceRevision: "etag-1",
      sourceText,
    });
    const cached = harness.local.value[CACHE_KEY];
    expect(validateCachedScriptResult(cached)).toBe(true);
    expect(cached).toMatchObject({
      sourcesRevision: await sourcesRevisionFor("etag-1"),
      rawIni: iniFor("Admin"),
      staleSince: null,
      lastFailureCode: null,
    });
    expect(harness.active.value?.rawIni).toBe(iniFor("Admin"));
    expect(runner.calls).toEqual([{ sourceRevision: "etag-1" }]);
  });

  it("falls back to the payload digest when the provider reports no revision", async () => {
    const candidate = await candidateFor(null);
    expect(scriptSourceRevisionOf(candidate)).toBe(candidate.digestSha256);
    const runner = runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") }));
    const harness = harnessFor(
      providerFor(candidate),
      runner,
      inputsFor({ sha256: "a".repeat(64) }),
    );
    await harness.coordinator.fetchAndActivate(fetchAction());
    expect(
      (harness.local.value[SOURCE_KEY] as Record<string, unknown>)[
        "s3-config:s3"
      ],
    ).toMatchObject({
      sourceRevision: candidate.digestSha256,
    });
  });

  it("serves an unchanged revision and script from the cache without re-running the script", async () => {
    const candidate = await candidateFor("etag-1");
    const runner = runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") }));
    const inputs = { sha256: "a".repeat(64) };
    const harness = harnessFor(
      providerFor(candidate),
      runner,
      inputsFor(inputs),
    );

    await harness.coordinator.fetchAndActivate(fetchAction());
    expect(runner.calls).toHaveLength(1);

    // Same revision, same script: a re-fetch that changes nothing must not pay
    // the execution budget again.
    await harness.coordinator.fetchAndActivate(fetchAction());
    await harness.coordinator.fetchAndActivate(fetchAction());
    expect(runner.calls).toHaveLength(1);
    expect(harness.active.value?.rawIni).toBe(iniFor("Admin"));
    expect(
      harness.diagnostics.events.filter(
        (event) => event.code === "SCRIPT_CACHE_HIT",
      ),
    ).toHaveLength(2);
  });

  it("re-transforms when the source revision or the script changes", async () => {
    let ini = iniFor("Admin");
    const runner = runnerFor(() => ({ ok: true, rawIni: ini }));
    const inputs = { sha256: "a".repeat(64) };
    const first = await candidateFor("etag-1");
    const local = new MemoryArea();
    const build = (candidate: ConfigCandidate) =>
      harnessFor(
        providerFor(candidate),
        runner,
        inputsFor(inputs),
        () => 1_753_574_500_000,
        local,
      );

    await build(first).coordinator.fetchAndActivate(fetchAction());
    expect(runner.calls).toHaveLength(1);

    // An edited script invalidates the cache exactly as a changed payload
    // would: the output is a function of both, and the script is now the only
    // one of the two the user edits directly.
    inputs.sha256 = "b".repeat(64);
    ini = iniFor("Reader");
    const afterScript = build(first);
    await afterScript.coordinator.fetchAndActivate(fetchAction());
    expect(runner.calls).toHaveLength(2);
    expect(afterScript.active.value?.rawIni).toBe(iniFor("Reader"));

    // And so does a new revision of the payload.
    ini = iniFor("Next");
    const second = await candidateFor("etag-2", '{"roles":[]}');
    const afterRevision = build(second);
    await afterRevision.coordinator.fetchAndActivate(fetchAction());
    expect(runner.calls).toHaveLength(3);
    expect(
      (local.value[SOURCE_KEY] as Record<string, unknown>)["s3-config:s3"],
    ).toMatchObject({
      sourceRevision: "etag-2",
    });
    expect(local.value[CACHE_KEY]).toMatchObject({
      // The payload is part of the tag now, so the tag for this revision is
      // the tag for THIS text.
      sourcesRevision: await sourcesRevisionFor(
        "etag-2",
        "s3-config",
        '{"roles":[]}',
      ),
      rawIni: iniFor("Next"),
    });
  });

  it("keeps serving the last good configuration when a script fails, and reports the staleness", async () => {
    const candidate = await candidateFor("etag-1");
    let outcome: ProviderSourceScriptResult = {
      ok: true,
      rawIni: iniFor("Admin"),
    };
    const runner = runnerFor(() => outcome);
    const inputs = { sha256: "a".repeat(64) };
    const local = new MemoryArea();
    const build = () =>
      harnessFor(
        providerFor(candidate),
        runner,
        inputsFor(inputs),
        () => 1_753_574_500_000,
        local,
      );

    await build().coordinator.fetchAndActivate(fetchAction());
    expect(local.value[CACHE_KEY]).toMatchObject({ rawIni: iniFor("Admin") });

    // A new script that throws must not cost the user the configuration they
    // are running on.
    inputs.sha256 = "c".repeat(64);
    outcome = { ok: false, code: "SCRIPT_TIMEOUT" };
    const failed = build();
    await expect(
      failed.coordinator.fetchAndActivate(fetchAction()),
    ).resolves.toMatchObject({ ok: true, status: { phase: "success" } });
    expect(failed.active.value?.rawIni).toBe(iniFor("Admin"));
    expect(local.value[CACHE_KEY]).toMatchObject({
      rawIni: iniFor("Admin"),
      staleSince: 1_753_574_500_000,
      lastFailureCode: "SCRIPT_TIMEOUT",
    });
    expect(
      failed.diagnostics.events.map((event) => [event.code, event.detail]),
    ).toContainEqual(["SCRIPT_CACHE_STALE", "code=SCRIPT_TIMEOUT"]);

    // A stale entry is never served as if it were fresh: the next request runs
    // the script again, and a working script clears the staleness.
    const before = runner.calls.length;
    outcome = { ok: true, rawIni: iniFor("Recovered") };
    const recovered = build();
    await recovered.coordinator.fetchAndActivate(fetchAction());
    expect(runner.calls.length).toBe(before + 1);
    expect(local.value[CACHE_KEY]).toMatchObject({
      rawIni: iniFor("Recovered"),
      staleSince: null,
      lastFailureCode: null,
    });
  });

  it("reports a failure that has no previous result to fall back on", async () => {
    const candidate = await candidateFor("etag-1");
    const runner = runnerFor(() => ({ ok: false, code: "SCRIPT_TIMEOUT" }));
    const harness = harnessFor(
      providerFor(candidate),
      runner,
      inputsFor({ sha256: "a".repeat(64) }),
    );
    await expect(
      harness.coordinator.fetchAndActivate(fetchAction()),
    ).resolves.toMatchObject({
      ok: false,
      status: { phase: "failure", failureCode: "SCRIPT_TIMEOUT" },
    });
    expect(harness.active.value).toBeNull();
    expect(harness.local.value[CACHE_KEY]).toBeUndefined();
  });

  it("re-transforms on demand from the stored payload, without fetching again", async () => {
    const candidate = await candidateFor("etag-1");
    let ini = iniFor("Admin");
    const runner = runnerFor(() => ({ ok: true, rawIni: ini }));
    const inputs = { sha256: "a".repeat(64) };
    const local = new MemoryArea();
    const provider = providerFor(candidate);
    const cacheRepository = new ChromeStorageScriptCacheRepository(local);
    const script = new CachedSourceScript(
      runner,
      cacheRepository,
      inputsFor(inputs),
      undefined,
      () => 1_753_574_500_000,
    );
    await script.run([candidate]);
    expect(provider.fetches).toBe(0);

    // Nothing changed: answered from the cache.
    await expect(script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: iniFor("Admin"),
    });
    expect(runner.calls).toHaveLength(1);

    // The script was edited on another machine and arrived through sync: the
    // same stored payload is transformed again, with no network involved.
    inputs.sha256 = "b".repeat(64);
    ini = iniFor("Bob");
    await expect(script.resolveStored()).resolves.toEqual({
      ok: true,
      rawIni: iniFor("Bob"),
    });
    expect(runner.calls).toHaveLength(2);
    expect(provider.fetches).toBe(0);
  });

  it("answers an on-demand request with no stored payload instead of guessing", async () => {
    const script = new CachedSourceScript(
      runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") })),
      new ChromeStorageScriptCacheRepository(new MemoryArea()),
      inputsFor({ sha256: "a".repeat(64) }),
    );
    await expect(script.resolveStored()).resolves.toEqual({
      ok: false,
      code: "SCRIPT_SOURCE_MISSING",
    });
  });
});

describe("Phase 13 script cache keys and identity", () => {
  // The script digest IS the second half of the key: there is no options set
  // left to fold in, so a re-save of the same script is a hit and an edited
  // script is a miss, with nothing in between to get canonicalisation wrong.
  it("treats any disagreeing tag as a miss", async () => {
    const cached = {
      schemaVersion: 1 as const,
      providerId: "s3-config",
      sourcesRevision: "c".repeat(64),
      scriptSha256: "d".repeat(64),
      rawIni: iniFor("Admin"),
      expectationFailures: null,
      runAt: 1_753_574_500_000,
      staleSince: null,
      lastFailureCode: null,
    };
    const key = {
      providerId: "s3-config",
      sourcesRevision: "c".repeat(64),
      scriptSha256: "d".repeat(64),
    };
    expect(scriptCacheHit(cached, key)).toBe(true);
    expect(scriptCacheHit(null, key)).toBe(false);
    for (const override of [
      { providerId: "loopback-config" },
      { sourcesRevision: "e".repeat(64) },
      { scriptSha256: "e".repeat(64) },
    ])
      expect(scriptCacheHit(cached, { ...key, ...override })).toBe(false);
  });

  it("refuses a stored payload or cache entry that does not validate", async () => {
    const local = new MemoryArea();
    const repository = new ChromeStorageScriptCacheRepository(local);
    await local.set({
      [SOURCE_KEY]: {
        "s3-config": { schemaVersion: 1, providerId: "s3-config" },
      },
      [CACHE_KEY]: { schemaVersion: 2 },
    });
    expect(await repository.readSource(sourceRefOf("s3-config"))).toBeNull();
    expect(await repository.readCache()).toBeNull();
    await expect(
      repository.writeSource({
        schemaVersion: 1,
        providerId: "s3-config",
        providerName: "Test provider",
        identity: { kind: "s3", region: "us-east-1", bucket: "b", key: "k" },
        sourceRevision: "",
        sourceText,
        fetchedAt: 1,
      }),
    ).rejects.toThrow("SCRIPT_SOURCE_INVALID");
  });
});

describe("Phase 13 a changed definition re-derives without a fetch", () => {
  it("re-transforms the stored payload when a save changes which providers contribute", async () => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: { runtime: { id: "test-extension" } },
    });
    let active: ActiveConfiguration | null = null;
    const entry = {
      id: "loopback-config",
      name: "Local service",
      kind: "loopback" as const,
      enabled: false,
      endpoint: "http://127.0.0.1:8765/config",
    };
    let settings: ProviderIntegrationSettings =
      defaultProviderIntegrationSettings();
    const resolved: ProviderSourceScriptResult[] = [];
    const script: ProviderSourceScriptGateway = {
      compose: async () => ({ ok: false, code: "SCRIPT_TIMEOUT" }),
      resolveStored: async () => {
        const result = { ok: true as const, rawIni: iniFor("Bob") };
        resolved.push(result);
        return result;
      },
    };
    let bootstrap: ProviderBootstrapSettings = {
      schemaVersion: 1,
      selectedProviderId: null,
    };
    const controller = new ProviderRuntimeController(
      new ConfigurationService({
        read: async () => active,
        write: async (value) => {
          active = value;
        },
      }),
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
        for: () => ({
          read: async () => null,
          write: async () => undefined,
          clear: async () => undefined,
          readLastFailure: async () => null,
          writeLastFailure: async () => undefined,
        }),
        clear: async () => undefined,
      },
      script,
      undefined,
      undefined,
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
    );
    await controller.initialize();

    // Adding a DISABLED provider changes the stored list but not the
    // collection the script is run against, so nothing is re-derived.
    await controller.saveSettings({ ...settings, providers: [entry] });
    expect(resolved).toHaveLength(0);

    // Enabling it changes that collection, and the payload is already here:
    // re-deriving costs one run, not a round trip.
    await controller.saveSettings({
      ...settings,
      providers: [{ ...entry, enabled: true }],
    });
    expect(resolved).toHaveLength(1);
    expect((active as ActiveConfiguration | null)?.rawIni).toBe(iniFor("Bob"));
  });
});

describe("Phase 13 the payload and its cache never sync", () => {
  it("declares both keys as never-synced and unreachable from a sync change event", () => {
    const syncable = new Set<string>(SYNCABLE_STORAGE_KEYS);
    for (const key of [SOURCE_KEY, CACHE_KEY]) {
      expect(NEVER_SYNCED_STORAGE_KEYS as readonly string[]).toContain(key);
      expect(syncable.has(key)).toBe(false);
      expect(syncBaseKeyOf(key)).toBeNull();
    }
  });

  it("writes nothing to the synced area on a fetch, even in sync mode", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryArea();
    const store = new ChunkedSyncStore(
      syncCapableArea(backend),
      new GzipTextCodec(),
    );
    // The mirrored area every syncable repository is built with, in sync mode.
    const syncedArea = new SyncedStorageArea(store, async () => "sync", local);
    // Something syncable is written through it so the test cannot pass merely
    // because nothing ever reached the synced area at all.
    await syncedArea.set({ "configuration.manualIni": "[profile a]\n" });
    expect(Object.keys(backend.values).length).toBeGreaterThan(0);

    const candidate = await candidateFor("etag-1");
    const harness = harnessFor(
      providerFor(candidate),
      runnerFor(() => ({ ok: true, rawIni: iniFor("Admin") })),
      inputsFor({ sha256: "a".repeat(64) }),
      () => 1_753_574_500_000,
      local,
    );
    await harness.coordinator.fetchAndActivate(fetchAction());

    expect(local.value[SOURCE_KEY]).toBeDefined();
    expect(local.value[CACHE_KEY]).toBeDefined();
    for (const key of Object.keys(backend.values)) {
      expect(key.startsWith(SOURCE_KEY)).toBe(false);
      expect(key.startsWith(CACHE_KEY)).toBe(false);
    }
    expect(JSON.stringify(backend.values)).not.toContain(sourceText);
    expect(JSON.stringify(backend.values)).not.toContain("SanitizedRole");
  });
});

describe("Phase 13 options page visibility", () => {
  it("shows the cached payload size, when it was last transformed, and why it is stale", async () => {
    installFakeDocument();
    try {
      const local = new MemoryArea();
      const repository = new ChromeStorageScriptCacheRepository(local);
      await repository.writeSource({
        schemaVersion: 1,
        providerId: "s3-config",
        providerName: "Test provider",
        identity: { kind: "s3", region: "us-east-1", bucket: "b", key: "k" },
        sourceRevision: "etag-1",
        sourceText: "x".repeat(4_096),
        fetchedAt: 1_753_574_400_000,
      });
      await repository.writeCache({
        schemaVersion: 1,
        providerId: "s3-config",
        sourcesRevision: "c".repeat(64),
        scriptSha256: "d".repeat(64),
        rawIni: iniFor("Admin"),
        expectationFailures: null,
        runAt: 1_753_574_500_000,
        staleSince: 1_753_574_600_000,
        lastFailureCode: "SCRIPT_TIMEOUT",
      });

      const panel = createStorageModePanel({
        locale: "en",
        loadBudget: async () => ({
          mode: "sync",
          items: [],
          usedBytes: 0,
          totalBudgetBytes: 90_112,
          quotaBytes: 102_400,
        }),
        onSwitch: async () => null,
        // The payload figures are the sum over the providers the definition
        // lists, so the ids have to be handed in.
        loadScriptCache: () =>
          readScriptCacheStatus(repository, [sourceRefOf("s3-config")]),
      });
      await panel.refresh();

      const element = panel.element as unknown as FakeElement;
      const find = (id: string): FakeElement | null => {
        const search = (node: FakeElement): FakeElement | null => {
          if (node.id === id) return node;
          for (const child of node.children) {
            const found = search(child);
            if (found) return found;
          }
          return null;
        };
        return search(element);
      };
      const rows = find("storage-local")?.children[1]?.children ?? [];
      expect(rows).toHaveLength(2);
      expect(rows[0].children[0].textContent).toBe("Fetched source data");
      expect(rows[0].children[1].textContent).toBe("4.0 KB / 4.0 MB");
      expect(rows[0].children[2].textContent).toBe("This browser only");
      expect(rows[1].children[0].textContent).toBe(
        "Configuration from the script (cache)",
      );
      expect(find("storage-last-run")?.textContent).toContain(
        "Script last run:",
      );
      expect(find("storage-cache-stale")?.textContent).toContain(
        "SCRIPT_TIMEOUT",
      );
    } finally {
      removeFakeDocument();
    }
  });
});
