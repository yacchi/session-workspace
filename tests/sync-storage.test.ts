import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  NEVER_SYNCED_STORAGE_KEYS,
  SYNCABLE_STORAGE_KEYS,
  SYNC_QUOTA_BYTES_PER_ITEM,
  SYNC_TOTAL_BUDGET_BYTES,
  syncBaseKeyOf,
  syncChecksumOf,
  syncChunkKeyOf,
  syncIndexKeyOf,
  syncItemBytes,
  validateSyncChunkIndex,
  type SyncChunkIndex,
} from "../src/domain/sync-storage";
import {
  ChunkedSyncStore,
  SelfWriteLedger,
} from "../src/infrastructure/chunked-sync-store";
import { GzipTextCodec } from "../src/infrastructure/gzip-text-codec";
import { extensionVersionOf } from "../src/domain/extension-version";
import {
  syncCapableArea,
  type KeyValueArea,
  type SyncBackend,
} from "../src/infrastructure/storage-areas";
import { ChromeStorageModeRepository } from "../src/infrastructure/storage-mode-repository";
import {
  SyncedStorageArea,
  type SyncOverflowNote,
} from "../src/infrastructure/synced-storage-area";
import { remoteChangedKeys } from "../src/infrastructure/sync-change-watcher";
import { SplitProviderAuthRuntimeRepository } from "../src/infrastructure/provider-auth-runtime-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import { ChromeStorageManualIniRepository } from "../src/infrastructure/manual-ini-repository";
import { ChromeStorageProviderIntegrationSettingsRepository } from "../src/infrastructure/provider-integration-settings-repository";
import { ChromeStorageScriptRepository } from "../src/infrastructure/script-repository";
import { StorageModeService } from "../src/application/storage-mode-service";
import {
  importRetiredSync,
  MAX_RETIRED_SYNC_IMPORT_ATTEMPTS,
  RETIRED_SYNC_IMPORT_ATTEMPTS_KEY,
  RETIRED_SYNC_IMPORT_MARK_KEY,
} from "../src/application/retired-sync-import";
import {
  ChromeStorageLocalCount,
  ChromeStorageLocalFlag,
} from "../src/infrastructure/local-flag-repository";
import { createStorageModePanel } from "../src/application/storage-mode-panel";
import {
  formatStorageBytes,
  providerCopy,
} from "../src/application/provider-ui";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const root = resolve(import.meta.dirname, "..");

// A synced area that behaves like the real one for everything the store cares
// about: whole-area reads, batched writes, and key removal.
class MemorySyncBackend implements SyncBackend {
  readonly values: Record<string, unknown> = {};
  setCalls = 0;
  failAfterSetCalls = Number.POSITIVE_INFINITY;
  // What another context does while this write is only half stored. Chrome
  // raises a change event for the chunks before the index that names them, and
  // whoever is listening reacts right then.
  afterSet: (() => Promise<void>) | null = null;

  async getAll(): Promise<Record<string, unknown>> {
    return structuredClone(this.values);
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.setCalls += 1;
    if (this.setCalls > this.failAfterSetCalls)
      throw new Error("SYNC_WRITE_INTERRUPTED");
    Object.assign(this.values, structuredClone(items));
    await this.afterSet?.();
  }

  async remove(keys: string[]): Promise<void> {
    for (const key of keys) delete this.values[key];
  }
}

class MemoryLocalArea implements KeyValueArea {
  readonly values: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.values
      ? { [key]: structuredClone(this.values[key]) }
      : {};
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, structuredClone(items));
  }

  async remove(key: string): Promise<void> {
    delete this.values[key];
  }
}

class MemoryDiagnostics implements ProviderDiagnosticsSink {
  readonly events: ProviderDiagnosticEvent[] = [];

  async append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
  }
}

const storeOf = (backend: MemorySyncBackend, ledger = new SelfWriteLedger()) =>
  new ChunkedSyncStore(syncCapableArea(backend), new GzipTextCodec(), ledger);

// An AESR file of the shape the quota work was measured against: real profile
// vocabulary, so it compresses the way a real one does (1000 profiles land at
// roughly 8.6KB, which is two chunks).
const PROFILE_WORDS = [
  "platform",
  "payments",
  "identity",
  "logging",
  "sandbox",
  "staging",
  "prod",
  "data",
  "ml",
  "edge",
  "billing",
  "security",
];
const ROLE_NAMES = [
  "ReadOnly",
  "Admin",
  "Engineer",
  "Deployer",
  "Auditor",
  "Support",
];
const largeIni = (profiles: number): string =>
  Array.from(
    { length: profiles },
    (_unused, index) =>
      `[profile ${PROFILE_WORDS[index % PROFILE_WORDS.length]}-${index}]\nrole_arn = arn:aws:iam::${String(
        100000000000 + index * 7919,
      )}:role/${ROLE_NAMES[index % ROLE_NAMES.length]}\nregion = ap-northeast-1\ncolor = 2f7f4f\nsource_profile = base\n`,
  ).join("\n");

// Deterministic, effectively incompressible text: the realistic shape of a
// script far too large to sync.
let entropy = 0x2f6e2b1;
const incompressible = (length: number): string => {
  const alphabet =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let text = "";
  while (text.length < length) {
    entropy = (Math.imul(entropy, 1664525) + 1013904223) >>> 0;
    // High bits only: the low bits of a linear congruential generator repeat
    // early, which would make the "random" text compress like a pattern.
    text += alphabet[(entropy >>> 20) % alphabet.length];
  }
  return text;
};

const indexOf = (backend: MemorySyncBackend, key: string): SyncChunkIndex => {
  const value = backend.values[syncIndexKeyOf(key as never)];
  if (!validateSyncChunkIndex(value)) throw new Error("index missing");
  return value;
};

describe("Chunked synced storage", () => {
  it("round-trips a large INI through gzip, base64, and numbered chunks", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const ini = largeIni(1000);

    const outcome = await store.writeItem("configuration.manualIni", ini);

    expect(outcome.ok).toBe(true);
    const index = indexOf(backend, "configuration.manualIni");
    // The measured shape: 1000 profiles compress to roughly 8.6KB, which is
    // more than one item's worth of quota and therefore more than one chunk.
    expect(index.chunks).toBeGreaterThan(1);
    for (let ordinal = 0; ordinal < index.chunks; ordinal += 1) {
      const chunkKey = syncChunkKeyOf(
        "configuration.manualIni",
        index.generation,
        ordinal,
      );
      expect(typeof backend.values[chunkKey]).toBe("string");
      // Every stored piece has to fit the per-item quota on its own.
      expect(
        syncItemBytes(chunkKey, backend.values[chunkKey]),
      ).toBeLessThanOrEqual(SYNC_QUOTA_BYTES_PER_ITEM);
    }
    expect(await store.readItem("configuration.manualIni")).toBe(ini);
    // Compression is doing the work that makes the INI fit at all.
    expect(outcome.ok && outcome.bytes).toBeLessThan(ini.length / 8);
  });

  it("rejects a chunk set with a missing piece and clears the wreckage", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const ini = largeIni(1000);
    await store.writeItem("configuration.manualIni", ini);
    const index = indexOf(backend, "configuration.manualIni");

    expect(index.chunks).toBeGreaterThan(1);
    delete backend.values[
      syncChunkKeyOf("configuration.manualIni", index.generation, 1)
    ];

    expect(await store.readItem("configuration.manualIni")).toBeNull();
    // Self-healing: nothing of the torn value survives to be re-read.
    expect(
      Object.keys(backend.values).filter(
        (key) => syncBaseKeyOf(key) === "configuration.manualIni",
      ),
    ).toEqual([]);
    // And the key is writable again straight away.
    await store.writeItem("configuration.manualIni", ini);
    expect(await store.readItem("configuration.manualIni")).toBe(ini);
  });

  it("rejects a corrupted chunk instead of surfacing garbage", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    await store.writeItem("configuration.manualIni", largeIni(400));
    const index = indexOf(backend, "configuration.manualIni");
    const chunkKey = syncChunkKeyOf(
      "configuration.manualIni",
      index.generation,
      0,
    );
    const original = backend.values[chunkKey] as string;
    backend.values[chunkKey] =
      (original[0] === "A" ? "B" : "A") + original.slice(1);

    expect(await store.readItem("configuration.manualIni")).toBeNull();
    expect(backend.values[chunkKey]).toBeUndefined();
  });

  it("keeps the previous value readable when a write is interrupted", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    await store.writeItem("configuration.manualIni", largeIni(300));
    const before = await store.readItem("configuration.manualIni");

    // Fail after the chunks land but before the index that would name them.
    backend.failAfterSetCalls = backend.setCalls;
    const outcome = await store.writeItem(
      "configuration.manualIni",
      largeIni(500),
    );

    expect(outcome.ok).toBe(false);
    // The half-written generation is never reachable: the index still names
    // the old one, so the old value is what a reader assembles.
    expect(await store.readItem("configuration.manualIni")).toBe(before);
  });

  it("sweeps the chunks of a superseded generation", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    await store.writeItem("configuration.manualIni", largeIni(500));
    await store.writeItem("configuration.manualIni", "[profile solo]\n");

    const index = indexOf(backend, "configuration.manualIni");
    const survivors = Object.keys(backend.values).filter(
      (key) => syncBaseKeyOf(key) === "configuration.manualIni",
    );
    expect(survivors).toHaveLength(index.chunks + 1);
  });
});

describe("Sync quota discipline", () => {
  it("keeps an oversized script local, warns, and records a diagnostic", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    const modes = new ChromeStorageModeRepository(local);
    const diagnostics = new MemoryDiagnostics();
    const service = new StorageModeService(
      local,
      store,
      modes,
      diagnostics,
      () => 1_753_574_400_000,
    );
    const script = incompressible(120_000);
    await local.set({
      "configuration.script": { schemaVersion: 1, source: script },
      "configuration.manualIni": "[profile small]\n",
    });

    const report = await service.switchTo("sync");

    expect(report.mode).toBe("sync");
    // The save is never failed for the quota: everything that fits still went.
    expect(report.migrated).toContain("configuration.manualIni");
    expect(report.heldLocally.map((note) => note.key)).toEqual([
      "configuration.script",
    ]);
    expect(report.heldLocally[0].state).toBe("quota-exceeded");
    expect(diagnostics.events.map((event) => event.code)).toContain(
      "SYNC_QUOTA_EXCEEDED",
    );
    expect(diagnostics.events[0].area).toBe("storage");
    // The script is still readable on this machine.
    expect(
      (await local.get("configuration.script"))["configuration.script"],
    ).toBeTruthy();
    expect(await store.isStored("configuration.script")).toBe(false);

    // And the budget names it, with its compressed size, rather than only
    // reporting a total.
    const budget = await service.budget();
    const item = budget.items.find(
      (entry) => entry.key === "configuration.script",
    );
    expect(item?.state).toBe("quota-exceeded");
    expect(item?.compressedBytes).toBeGreaterThan(SYNC_TOTAL_BUDGET_BYTES);
    expect(
      budget.items.find((entry) => entry.key === "configuration.manualIni")
        ?.state,
    ).toBe("synced");
  });

  it("saves locally and reports the overflow instead of throwing", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    const overflow: string[] = [];
    const area = new SyncedStorageArea(
      store,
      async () => "sync",
      local,
      (note) => overflow.push(`${note.key}:${note.state}`),
    );

    await area.set({
      "configuration.script": { source: incompressible(120_000) },
    });

    expect(overflow).toEqual(["configuration.script:quota-exceeded"]);
    expect(local.values["configuration.script"]).toBeTruthy();
  });

  it("does not blame the quota for a small item the browser simply refused to write", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    const modes = new ChromeStorageModeRepository(local);
    const diagnostics = new MemoryDiagnostics();
    const service = new StorageModeService(
      local,
      store,
      modes,
      diagnostics,
      () => 1_753_574_400_000,
    );
    await local.set({ "configuration.manualIni": "[profile small]\n" });
    // Chrome refused the mirror write for a reason that has nothing to do with
    // the budget: its per-hour write ceiling, a paused sync, a signed-out
    // profile. The value is a few hundred bytes in an all-but-empty area.
    backend.failAfterSetCalls = 0;

    await service.switchTo("sync");
    backend.failAfterSetCalls = Number.POSITIVE_INFINITY;
    const budget = await service.budget();
    const ui = budget.items.find(
      (item) => item.key === "configuration.manualIni",
    );

    expect(await store.isStored("configuration.manualIni")).toBe(false);
    expect(budget.usedBytes).toBeLessThan(budget.totalBudgetBytes);
    // The row has to agree with those numbers: nothing here is out of space.
    expect(ui?.state).toBe("pending");
    expect(diagnostics.events.map((event) => event.code)).toContain(
      "SYNC_WRITE_FAILED",
    );
    expect(diagnostics.events.map((event) => event.code)).not.toContain(
      "SYNC_QUOTA_EXCEEDED",
    );
  });

  it("explains a quota refusal with the total that decided it", async () => {
    installFakeDocument();
    try {
      const text = providerCopy("ja");
      const panel = createStorageModePanel({
        locale: "ja",
        loadBudget: async () => ({
          mode: "sync" as const,
          items: [
            {
              key: "configuration.manualIni" as const,
              compressedBytes: 60_000,
              state: "synced" as const,
            },
            {
              key: "configuration.script" as const,
              compressedBytes: 245,
              state: "quota-exceeded" as const,
            },
          ],
          usedBytes: 90_000,
          totalBudgetBytes: SYNC_TOTAL_BUDGET_BYTES,
        }),
        onSwitch: async () => null,
      });
      await panel.refresh();

      const element = panel.element as unknown as FakeElement;
      const search = (node: FakeElement): FakeElement | null => {
        if (node.id === "storage-budget") return node;
        for (const child of node.children) {
          const found = search(child);
          if (found) return found;
        }
        return null;
      };
      const rows = search(element)?.children[1]?.children ?? [];
      const refused = rows[1];

      expect(refused.children[1].textContent).toBe(formatStorageBytes(245));
      const explanation = refused.children[2].textContent;
      expect(explanation).toContain(formatStorageBytes(90_000));
      expect(explanation).toContain(
        formatStorageBytes(SYNC_TOTAL_BUDGET_BYTES),
      );
      // And what is consuming the total, so the operator knows what to remove.
      expect(explanation).toContain(
        text.storageItemNames["configuration.manualIni"],
      );
      expect(explanation).toContain(formatStorageBytes(60_000));
    } finally {
      removeFakeDocument();
    }
  });

  it("shows every item's compressed size in local mode too", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    const service = new StorageModeService(
      local,
      storeOf(backend),
      new ChromeStorageModeRepository(local),
    );
    await local.set({ "configuration.manualIni": largeIni(200) });

    const budget = await service.budget();

    const ini = budget.items.find(
      (item) => item.key === "configuration.manualIni",
    );
    expect(budget.mode).toBe("local");
    expect(ini?.state).toBe("local-mode");
    expect(ini?.compressedBytes).toBeGreaterThan(0);
    expect(budget.items).toHaveLength(SYNCABLE_STORAGE_KEYS.length);
  });
});

describe("Secrets and the synced area", () => {
  it("refuses a secret-bearing repository pointed at the synced area", () => {
    const syncArea = syncCapableArea(new MemorySyncBackend());

    const rejected = () =>
      new SplitProviderAuthRuntimeRepository(
        // @ts-expect-error a secret-bearing repository cannot take the sync area
        syncArea,
        syncArea,
      );

    expect(typeof rejected).toBe("function");
  });

  it("cannot construct a repository for a syncable key without naming its area", () => {
    const rejected = [
      // @ts-expect-error the storage area is required, never defaulted
      () => new ChromeStorageManualIniRepository(),
      // @ts-expect-error the storage area is required, never defaulted
      () => new ChromeStorageScriptRepository(),
    ];

    expect(rejected).toHaveLength(2);
    // And no source file constructs one without saying which area it is.
    const offenders: string[] = [];
    const walk = (directory: string): void => {
      for (const entry of readdirSync(resolve(root, directory), {
        withFileTypes: true,
      })) {
        const path = `${directory}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (
          entry.name.endsWith(".ts") &&
          /new ChromeStorage(?:ManualIni|Script)Repository\(\s*\)/.test(
            readFileSync(resolve(root, path), "utf8"),
          )
        )
          offenders.push(path);
      }
    };
    walk("src");

    expect(offenders).toEqual([]);
  });

  it("keeps the syncable and never-synced key sets disjoint", () => {
    const syncable = new Set<string>(SYNCABLE_STORAGE_KEYS);
    for (const key of NEVER_SYNCED_STORAGE_KEYS)
      expect(syncable.has(key)).toBe(false);
    // Every never-synced key is also unreachable through the base-key mapping,
    // so a change event naming one can never be folded onto a syncable value.
    for (const key of NEVER_SYNCED_STORAGE_KEYS)
      expect(syncBaseKeyOf(key)).toBeNull();
  });

  it("reaches chrome.storage.sync from exactly one module", () => {
    const offenders: string[] = [];
    const walk = (directory: string): void => {
      for (const entry of readdirSync(resolve(root, directory), {
        withFileTypes: true,
      })) {
        const path = `${directory}/${entry.name}`;
        if (entry.isDirectory()) walk(path);
        else if (
          entry.name.endsWith(".ts") &&
          readFileSync(resolve(root, path), "utf8").includes(
            "chrome.storage.sync",
          )
        )
          offenders.push(path);
      }
    };
    walk("src");

    expect(offenders).toEqual(["src/infrastructure/storage-areas.ts"]);
  });

  it("writes nothing but allowlisted keys into the synced area", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    const area = new SyncedStorageArea(store, async () => "sync", local);

    await new ChromeStorageUiSettingsRepository(area).write(
      DEFAULT_UI_SETTINGS,
    );
    await new ChromeStorageManualIniRepository(area).write("[profile a]\n");
    // A key that is not syncable is stored locally and never mirrored.
    await area.set({
      "configuration.provider.auth": { refreshToken: "secret" },
    });

    expect(JSON.stringify(backend.values)).not.toContain("secret");
    for (const key of Object.keys(backend.values))
      expect(syncBaseKeyOf(key)).not.toBeNull();
  });
});

describe("Provider definitions in sync mode", () => {
  it("keep a local service Provider on this device only", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    const area = new SyncedStorageArea(
      storeOf(backend),
      async () => "sync",
      local,
    );

    await new ChromeStorageProviderIntegrationSettingsRepository(area).write({
      schemaVersion: 2,
      providers: [
        {
          id: "loopback-a1b2c3d4",
          name: "local",
          kind: "loopback",
          enabled: true,
          endpoint: "http://127.0.0.1:8123/config",
        },
      ],
    });

    expect(JSON.stringify(local.values)).toContain("127.0.0.1");
    expect(backend.values).toStrictEqual({});
  });
});

const settled = () => new Promise((done) => setTimeout(done, 0));

describe("Items an older version synced", () => {
  const staleUi = { ...DEFAULT_UI_SETTINGS, theme: "dark" as const };

  const writeAsOlderVersion = async (
    backend: MemorySyncBackend,
    key: string,
    value: unknown,
  ): Promise<void> => {
    const payload = await new GzipTextCodec().encode(JSON.stringify(value));
    await backend.set({
      [`${key}#1#0`]: payload,
      [`${key}#i`]: {
        schemaVersion: 1,
        generation: 1,
        chunks: 1,
        bytes: payload.length,
        checksum: syncChecksumOf(payload),
      },
    });
  };

  it("are not read from the synced area on another device", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    await writeAsOlderVersion(backend, "settings.ui", staleUi);
    await writeAsOlderVersion(backend, "configuration.provider.settings", {
      schemaVersion: 2,
      providers: [],
    });
    const area = new SyncedStorageArea(store, async () => "sync", local);

    expect(
      (await new ChromeStorageUiSettingsRepository(area).read()).settings,
    ).toStrictEqual(DEFAULT_UI_SETTINGS);
    expect(
      await new StorageModeService(
        local,
        store,
        new ChromeStorageModeRepository(local),
      ).pullAll(),
    ).toStrictEqual([]);
    expect(local.values).toStrictEqual({});
  });

  it("do not count as a remote change", async () => {
    const backend = new MemorySyncBackend();
    await writeAsOlderVersion(backend, "settings.ui", staleUi);
    const changes = Object.fromEntries(
      Object.entries(backend.values).map(([key, value]) => [
        key,
        { newValue: value },
      ]),
    );

    expect(remoteChangedKeys(changes, new SelfWriteLedger())).toStrictEqual([]);
  });

  const project = {
    id: "projects",
    name: "AWS projects",
    kind: "project" as const,
    enabled: true,
  };
  const deviceOf = async (mode: "local" | "sync") => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    await local.set({
      "settings.storageMode": mode,
      "settings.ui": { ...DEFAULT_UI_SETTINGS },
      "configuration.provider.settings": { schemaVersion: 2, providers: [] },
    });
    await writeAsOlderVersion(backend, "settings.ui", staleUi);
    await writeAsOlderVersion(backend, "configuration.provider.settings", {
      schemaVersion: 2,
      providers: [project],
    });
    const mark = new ChromeStorageLocalFlag(
      RETIRED_SYNC_IMPORT_MARK_KEY,
      local,
    );
    const run = () =>
      importRetiredSync({
        mode: () => new ChromeStorageModeRepository(local).read(),
        readRetired: (key) => store.readRetired(key),
        removeRetired: () => store.removeRetired(),
        providers: new ChromeStorageProviderIntegrationSettingsRepository(
          local,
        ),
        settings: new ChromeStorageUiSettingsRepository(local),
        mark,
        attempts: new ChromeStorageLocalCount(
          RETIRED_SYNC_IMPORT_ATTEMPTS_KEY,
          local,
        ),
      });
    return { backend, store, local, mark, run };
  };

  it("replace this device's copies once, in sync mode, and then leave the synced area", async () => {
    const device = await deviceOf("sync");

    expect(await device.run()).toStrictEqual({
      kind: "imported",
      keys: ["configuration.provider.settings", "settings.ui"],
    });

    expect(device.local.values["settings.ui"]).toStrictEqual(staleUi);
    expect(
      device.local.values["configuration.provider.settings"],
    ).toStrictEqual({ schemaVersion: 2, providers: [project] });
    expect(await device.mark.read()).toBe(true);
    await settled();
    expect(device.backend.values).toStrictEqual({});
  });

  it("are not brought in when this device keeps its settings locally", async () => {
    const device = await deviceOf("local");

    expect(await device.run()).toStrictEqual({ kind: "local-mode" });

    expect(device.local.values["settings.ui"]).toStrictEqual(
      DEFAULT_UI_SETTINGS,
    );
    expect(
      device.local.values["configuration.provider.settings"],
    ).toStrictEqual({ schemaVersion: 2, providers: [] });
  });

  it("are not brought in again once this device has taken them", async () => {
    const device = await deviceOf("sync");
    await device.mark.write();

    expect(await device.run()).toStrictEqual({ kind: "skipped" });

    expect(device.local.values["settings.ui"]).toStrictEqual(
      DEFAULT_UI_SETTINGS,
    );
  });

  it("stop waiting for a copy that stays damaged after the last attempt", async () => {
    const device = await deviceOf("sync");
    await device.backend.remove(["settings.ui#1#0"]);

    for (let i = 1; i < MAX_RETIRED_SYNC_IMPORT_ATTEMPTS; i++) {
      expect(await device.run()).toStrictEqual({ kind: "failed" });
    }
    expect(await device.run()).toStrictEqual({
      kind: "imported",
      keys: ["configuration.provider.settings"],
    });

    expect(device.local.values["settings.ui"]).toStrictEqual(
      DEFAULT_UI_SETTINGS,
    );
    expect(await device.mark.read()).toBe(true);
  });

  it("are not brought in again when the mark cannot be read", async () => {
    const device = await deviceOf("sync");
    const failing = {
      ...device.local,
      get: () => Promise.reject(new Error("unavailable")),
    };
    const flag = new ChromeStorageLocalFlag(
      RETIRED_SYNC_IMPORT_MARK_KEY,
      failing as unknown as typeof device.local,
    );

    expect(
      await importRetiredSync({
        mode: async () => "sync",
        readRetired: (key) => device.store.readRetired(key),
        removeRetired: () => Promise.reject(new Error("must not remove")),
        providers: { write: () => Promise.reject(new Error("must not write")) },
        settings: { write: () => Promise.reject(new Error("must not write")) },
        mark: { read: () => flag.readOrThrow(), write: () => flag.write() },
        attempts: { read: async () => 0, write: async () => undefined },
      }),
    ).toStrictEqual({ kind: "failed" });
  });

  it("are taken later, not dropped, while a synced copy is still arriving", async () => {
    const device = await deviceOf("sync");
    await device.backend.remove(["settings.ui#1#0"]);

    await expect(device.store.readRetired("settings.ui")).rejects.toThrow();
    expect(await device.run()).toStrictEqual({ kind: "failed" });

    expect(device.local.values["settings.ui"]).toStrictEqual(
      DEFAULT_UI_SETTINGS,
    );
    expect(await device.mark.read()).toBe(false);
  });

  it("are not looked for again once none were synced", async () => {
    const device = await deviceOf("sync");
    await device.backend.remove([
      "settings.ui#i",
      "settings.ui#1#0",
      "configuration.provider.settings#i",
      "configuration.provider.settings#1#0",
    ]);

    expect(await device.store.readRetired("settings.ui")).toBeNull();
    expect(await device.run()).toStrictEqual({ kind: "imported", keys: [] });

    expect(device.local.values["settings.ui"]).toStrictEqual(
      DEFAULT_UI_SETTINGS,
    );
    expect(await device.mark.read()).toBe(true);
  });

  it("are brought in again on the next start when taking them could not be recorded", async () => {
    const device = await deviceOf("sync");
    const set = device.local.set.bind(device.local);
    device.local.set = async (items) => {
      if (RETIRED_SYNC_IMPORT_MARK_KEY in items) throw new Error("quota");
      await set(items);
    };

    expect(await device.run()).toStrictEqual({ kind: "failed" });
    expect(await device.mark.read()).toBe(false);
  });
});

describe("Removing what an older version synced", () => {
  const writeRetired = async (backend: MemorySyncBackend, key: string) => {
    const payload = await new GzipTextCodec().encode(
      JSON.stringify(key === "settings.ui" ? DEFAULT_UI_SETTINGS : null),
    );
    await backend.set({
      [`${key}#1#0`]: payload,
      [`${key}#i`]: {
        schemaVersion: 1,
        generation: 1,
        chunks: 1,
        bytes: payload.length,
        checksum: syncChecksumOf(payload),
      },
    });
  };
  const deviceWith = async (mode: "local" | "sync") => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    await local.set({ "settings.storageMode": mode });
    await writeRetired(backend, "settings.ui");
    await writeRetired(backend, "configuration.provider.settings");
    await store.writeItem("configuration.manualIni", "[profile a]\n");
    const mark = new ChromeStorageLocalFlag(
      RETIRED_SYNC_IMPORT_MARK_KEY,
      local,
    );
    const retiredKeys = () =>
      Object.keys(backend.values).filter(
        (key) =>
          key.startsWith("settings.ui") ||
          key.startsWith("configuration.provider"),
      );
    const ports = (removeRetired = () => store.removeRetired()) => ({
      mode: () => new ChromeStorageModeRepository(local).read(),
      readRetired: (key: "settings.ui" | "configuration.provider.settings") =>
        store.readRetired(key),
      removeRetired,
      providers: new ChromeStorageProviderIntegrationSettingsRepository(local),
      settings: new ChromeStorageUiSettingsRepository(local),
      mark,
      attempts: new ChromeStorageLocalCount(
        RETIRED_SYNC_IMPORT_ATTEMPTS_KEY,
        local,
      ),
    });
    return { backend, store, local, mark, retiredKeys, ports };
  };

  it("keeps them while this device has not taken them yet", async () => {
    const device = await deviceWith("sync");
    await device.backend.remove(["settings.ui#1#0"]);

    expect(await importRetiredSync(device.ports())).toStrictEqual({
      kind: "failed",
    });
    await settled();

    expect(device.retiredKeys()).toHaveLength(3);
  });

  it("keeps them when taking them could not be recorded", async () => {
    const device = await deviceWith("sync");
    const set = device.local.set.bind(device.local);
    device.local.set = async (items) => {
      if (RETIRED_SYNC_IMPORT_MARK_KEY in items) throw new Error("quota");
      await set(items);
    };

    expect(await importRetiredSync(device.ports())).toStrictEqual({
      kind: "failed",
    });
    await settled();

    expect(device.retiredKeys()).toHaveLength(4);
  });

  it("asks for removal only once the mark says they were taken", async () => {
    const device = await deviceWith("sync");
    const markAtRemoval: boolean[] = [];

    await importRetiredSync(
      device.ports(async () => {
        markAtRemoval.push(await device.mark.read());
      }),
    );
    await settled();

    expect(markAtRemoval).toStrictEqual([true]);
  });

  it("removes them in local mode once marked, and leaves the synced items", async () => {
    const device = await deviceWith("local");

    expect(await importRetiredSync(device.ports())).toStrictEqual({
      kind: "local-mode",
    });
    await settled();

    expect(device.retiredKeys()).toStrictEqual([]);
    expect(await device.store.readItem("configuration.manualIni")).toBe(
      "[profile a]\n",
    );
  });

  it("does not hold up start when removal fails or never answers, and retries on the next start", async () => {
    const device = await deviceWith("sync");

    expect(
      await importRetiredSync(device.ports(() => new Promise(() => undefined))),
    ).toMatchObject({ kind: "imported" });
    expect(
      await importRetiredSync(
        device.ports(() => Promise.reject(new Error("sync unavailable"))),
      ),
    ).toStrictEqual({ kind: "skipped" });
    await settled();
    expect(device.retiredKeys()).toHaveLength(4);

    expect(await importRetiredSync(device.ports())).toStrictEqual({
      kind: "skipped",
    });
    await settled();
    expect(device.retiredKeys()).toStrictEqual([]);
  });
});

describe("Synced data written by a newer version", () => {
  const versioned = (
    backend: MemorySyncBackend,
    version: string | null,
    onUpdateRequired?: () => void,
  ) =>
    new ChunkedSyncStore(
      syncCapableArea(backend),
      new GzipTextCodec(),
      new SelfWriteLedger(),
      { version: () => extensionVersionOf(version), onUpdateRequired },
    );

  it("is left alone, not read as damaged and overwritten, when its format is newer", async () => {
    const backend = new MemorySyncBackend();
    const payload = await new GzipTextCodec().encode(JSON.stringify("[x]"));
    await backend.set({
      "configuration.manualIni#1#0": payload,
      "configuration.manualIni#i": {
        schemaVersion: 2,
        generation: 1,
        chunks: 1,
        bytes: payload.length,
        checksum: syncChecksumOf(payload),
        layout: "next",
      },
    });
    const before = structuredClone(backend.values);
    const older = versioned(backend, "0.3.0");
    const local = new MemoryLocalArea();
    const notes: SyncOverflowNote[] = [];
    const area = new SyncedStorageArea(
      older,
      async () => "sync",
      local,
      (note) => notes.push(note),
    );

    expect(await older.readItem("configuration.manualIni")).toBeNull();
    await expect(
      new ChromeStorageManualIniRepository(area).write("[profile mine]\n"),
    ).rejects.toThrow("SYNC_UPDATE_REQUIRED");
    await expect(area.remove("configuration.manualIni")).rejects.toThrow(
      "SYNC_UPDATE_REQUIRED",
    );
    await older.sweep();

    expect(backend.values).toStrictEqual(before);
    expect(local.values).toStrictEqual({});
    expect(notes).toStrictEqual([]);
    expect(await older.keysRequiringUpdate()).toStrictEqual([
      "configuration.manualIni",
    ]);
  });

  it("is read but never overwritten by an older version, which asks to be updated", async () => {
    const backend = new MemorySyncBackend();
    await versioned(backend, "0.4.0").writeItem(
      "configuration.manualIni",
      "[profile newer]\n",
    );
    const before = structuredClone(backend.values);
    let asked = 0;
    const older = versioned(backend, "0.3.0", () => {
      asked += 1;
    });

    expect(await older.readItem("configuration.manualIni")).toBe(
      "[profile newer]\n",
    );
    expect(
      await older.writeItem("configuration.manualIni", "[profile older]\n"),
    ).toMatchObject({ ok: false, state: "update-required" });
    await older.removeItem("configuration.manualIni");

    expect(backend.values).toStrictEqual(before);
    expect(asked).toBeGreaterThan(0);
  });

  it("is written over normally once this extension has caught up", async () => {
    const backend = new MemorySyncBackend();
    await versioned(backend, "0.4.0").writeItem(
      "configuration.manualIni",
      "[profile newer]\n",
    );
    const updated = versioned(backend, "0.4.0");

    expect(await updated.keysRequiringUpdate()).toStrictEqual([]);
    expect(
      await updated.writeItem("configuration.manualIni", "[profile next]\n"),
    ).toMatchObject({ ok: true });
    expect(await updated.readItem("configuration.manualIni")).toBe(
      "[profile next]\n",
    );
  });

  it("does not count data without a writer version as newer", async () => {
    const backend = new MemorySyncBackend();
    await versioned(backend, null).writeItem(
      "configuration.manualIni",
      "[profile earlier]\n",
    );
    const current = versioned(backend, "0.3.0");

    expect(await current.keysRequiringUpdate()).toStrictEqual([]);
    expect(
      await current.writeItem("configuration.manualIni", "[profile now]\n"),
    ).toMatchObject({ ok: true });
  });

  it("is shown as needing an update by the storage section in sync mode", async () => {
    const backend = new MemorySyncBackend();
    await versioned(backend, "0.4.0").writeItem(
      "configuration.manualIni",
      "[profile newer]\n",
    );
    const local = new MemoryLocalArea();
    await local.set({ "configuration.manualIni": "[profile mine]\n" });
    const service = (mode: "local" | "sync") =>
      new StorageModeService(
        local,
        versioned(backend, "0.3.0"),
        new ChromeStorageModeRepository({
          ...local,
          get: async () => ({ "settings.storageMode": mode }),
        } as unknown as MemoryLocalArea),
      );

    const synced = await service("sync").budget();
    const kept = await service("local").budget();

    expect(
      synced.items.find((item) => item.key === "configuration.manualIni")
        ?.state,
    ).toBe("update-required");
    expect(
      kept.items.find((item) => item.key === "configuration.manualIni")?.state,
    ).toBe("local-mode");
  });
});

describe("Switching storage mode", () => {
  it("uploads the current values when switching to sync and copies them down when switching back", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    const modes = new ChromeStorageModeRepository(local);
    const service = new StorageModeService(local, store, modes);
    await local.set({
      "configuration.manualIni": "[profile from-this-machine]\n",
    });

    const up = await service.switchTo("sync");

    expect(up.migrated).toContain("configuration.manualIni");
    expect(await modes.read()).toBe("sync");
    expect(await store.readItem("configuration.manualIni")).toBe(
      "[profile from-this-machine]\n",
    );

    // Another machine edits the INI, then this one goes back to local.
    await store.writeItem(
      "configuration.manualIni",
      "[profile from-elsewhere]\n",
    );
    const down = await service.switchTo("local");

    expect(await modes.read()).toBe("local");
    expect(down.migrated).toContain("configuration.manualIni");
    expect(local.values["configuration.manualIni"]).toBe(
      "[profile from-elsewhere]\n",
    );
    // The synced copy is deliberately left behind: other machines are still
    // using it, and the UI says so rather than deleting it silently.
    expect(down.remoteCopyRetained).toBe(true);
    expect(await store.isStored("configuration.manualIni")).toBe(true);
  });

  it("stops writing to sync once the mode is local", async () => {
    const backend = new MemorySyncBackend();
    const store = storeOf(backend);
    const local = new MemoryLocalArea();
    let mode: "local" | "sync" = "sync";
    const area = new SyncedStorageArea(store, async () => mode, local);

    await area.set({ "configuration.manualIni": "[profile one]\n" });
    mode = "local";
    await area.set({ "configuration.manualIni": "[profile two]\n" });

    expect(local.values["configuration.manualIni"]).toBe("[profile two]\n");
    expect(await store.readItem("configuration.manualIni")).toBe(
      "[profile one]\n",
    );
  });
});

describe("Changes arriving from another machine", () => {
  it("ignores the echo of its own write and reports a genuine remote edit", async () => {
    const backend = new MemorySyncBackend();
    const ledger = new SelfWriteLedger();
    const store = storeOf(backend, ledger);

    await store.writeItem("configuration.manualIni", "[profile local]\n");
    const ownChanges = Object.fromEntries(
      Object.entries(backend.values).map(([key, value]) => [
        key,
        { newValue: value },
      ]),
    );

    // Every key the store just wrote is our own echo, so nothing is reloaded
    // and the write cannot trigger the reload that would rewrite it.
    expect(remoteChangedKeys(ownChanges, ledger)).toEqual([]);

    const remote = {
      [syncIndexKeyOf("configuration.script")]: {
        newValue: {
          schemaVersion: 1,
          generation: 3,
          chunks: 1,
          bytes: 8,
          checksum: "0".repeat(16),
        },
      },
      "some.other.extension.key": { newValue: 1 },
    };
    expect(remoteChangedKeys(remote, ledger)).toEqual(["configuration.script"]);

    // The echo is consumed exactly once, so a later remote edit of the same key
    // is still seen instead of being swallowed by a stale ledger entry.
    expect(remoteChangedKeys(ownChanges, ledger)).toEqual([
      "configuration.manualIni",
    ]);
  });

  it("refreshes the budget view on a remote change without writing back", async () => {
    installFakeDocument();
    try {
      const backend = new MemorySyncBackend();
      const store = storeOf(backend);
      const local = new MemoryLocalArea();
      const modes = new ChromeStorageModeRepository(local);
      const service = new StorageModeService(local, store, modes);
      await local.set({ "configuration.manualIni": largeIni(20) });
      await service.switchTo("sync");
      const writesBefore = backend.setCalls;

      const panel = createStorageModePanel({
        locale: "ja",
        loadBudget: () => service.budget(),
        onSwitch: (mode) => service.switchTo(mode),
      });
      await panel.notifyRemoteChange();

      const element = panel.element as unknown as FakeElement;
      const find = (id: string): FakeElement | null => {
        if (element.id === id) return element;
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
      expect(find("storage-mode-status")?.textContent).toBe(
        providerCopy("ja").storageRemoteChanged,
      );
      const rows = find("storage-budget")?.children[1]?.children ?? [];
      expect(rows).toHaveLength(SYNCABLE_STORAGE_KEYS.length);
      expect(rows[0].children[0].textContent).toBe(
        providerCopy("ja").storageItemNames["configuration.manualIni"],
      );
      expect(find("storage-budget-total")?.textContent).toContain("KB");
      // Reading the view must not write: a refresh that wrote back would be the
      // feedback loop this guards against.
      expect(backend.setCalls).toBe(writesBefore);
    } finally {
      removeFakeDocument();
    }
  });
});

describe("A config file saved while sync is on", () => {
  const pinned = "[profile pinned]\nregion = us-east-1\n";

  it("reaches the synced area even though another context reads the key mid-write", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    // Two contexts over one synced area, each with its own ledger: the options
    // page, which saves the preference, and the service worker, which copies a
    // change down as soon as it hears about one.
    const page = storeOf(backend);
    const worker = storeOf(backend);
    const area = new SyncedStorageArea(page, async () => "sync", local);
    // The worker's read lands between the chunks and the index that names
    // them. It must take nothing away: this is a save in progress, not debris.
    backend.afterSet = async () => {
      await worker.readItem("configuration.manualIni");
    };

    await area.set({ "configuration.manualIni": pinned });

    expect(local.values["configuration.manualIni"]).toEqual(pinned);
    expect(await page.isStored("configuration.manualIni")).toBe(true);
    expect(await page.readItem("configuration.manualIni")).toEqual(pinned);
    // And the machine that reads it next gets the config file, not nothing.
    expect(await worker.readItem("configuration.manualIni")).toEqual(pinned);
  });

  it("survives a sweep running in another context while the write is half stored", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    const page = storeOf(backend);
    const worker = storeOf(backend);
    const area = new SyncedStorageArea(page, async () => "sync", local);
    // The worker is saving something of its own, and every write ends in a
    // sweep. A sweep may only take away a generation the live index has left
    // behind — never the pieces of a save that is still landing.
    backend.afterSet = async () => {
      await worker.sweep();
    };

    await area.set({ "configuration.manualIni": pinned });

    expect(await page.isStored("configuration.manualIni")).toBe(true);
    expect(await page.readItem("configuration.manualIni")).toEqual(pinned);
  });

  it("is reported as synced by the storage section", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    const store = storeOf(backend);
    const modes = new ChromeStorageModeRepository(local);
    await modes.write("sync");
    const service = new StorageModeService(local, store, modes);
    const area = new SyncedStorageArea(store, () => modes.read(), local);

    await area.set({ "configuration.manualIni": pinned });
    const budget = await service.budget();

    expect(
      budget.items.find((item) => item.key === "configuration.manualIni")
        ?.state,
    ).toBe("synced");
  });

  it("is reported as pending, never as synced, when the browser refuses the write", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    const store = storeOf(backend);
    const modes = new ChromeStorageModeRepository(local);
    await modes.write("sync");
    const service = new StorageModeService(local, store, modes);
    const notes: SyncOverflowNote[] = [];
    const area = new SyncedStorageArea(
      store,
      () => modes.read(),
      local,
      (note) => notes.push(note),
    );
    // A refusal that is not about space: the per-hour write ceiling, a paused
    // sync, a signed-out profile.
    backend.failAfterSetCalls = 0;

    await area.set({ "configuration.manualIni": pinned });
    const budget = await service.budget();
    const ui = budget.items.find(
      (item) => item.key === "configuration.manualIni",
    );

    // The edit is never lost to the refusal.
    expect(local.values["configuration.manualIni"]).toEqual(pinned);
    expect(notes.map((note) => note.state)).toEqual(["pending"]);
    expect(ui?.state).toBe("pending");
    expect(ui?.compressedBytes).toBeLessThan(budget.totalBudgetBytes);
  });

  it("uploads a config file that was already stored locally when the mode switches to sync", async () => {
    const backend = new MemorySyncBackend();
    const local = new MemoryLocalArea();
    const store = storeOf(backend);
    const service = new StorageModeService(
      local,
      store,
      new ChromeStorageModeRepository(local),
    );
    await local.set({ "configuration.manualIni": pinned });

    const report = await service.switchTo("sync");

    expect(report.migrated).toContain("configuration.manualIni");
    expect(report.heldLocally).toEqual([]);
    expect(await store.readItem("configuration.manualIni")).toEqual(pinned);
    expect(
      (await service.budget()).items.find(
        (item) => item.key === "configuration.manualIni",
      )?.state,
    ).toBe("synced");
  });
});

// A RING THAT CANNOT BE WRITTEN DOES NOT UNDO THE SWITCH IT DESCRIBES.
//
// The mode is persisted first and reported afterwards, and the report was
// awaited: a sink that threw synchronously came out of `switchTo`, so the
// settings page said the switch had failed while storage already held the new
// mode — and the page it then drew was of a state nothing was in. Both endings
// of the sink are the sink's; neither is an answer about the write.
class RefusingDiagnostics implements ProviderDiagnosticsSink {
  readonly events: ProviderDiagnosticEvent[] = [];

  constructor(private readonly how: "throws" | "rejects") {}

  append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
    if (this.how === "throws") throw new Error("RING_UNWRITABLE");
    return Promise.reject(new Error("RING_UNWRITABLE"));
  }
}

describe("A storage mode switch whose diagnostic cannot be written", () => {
  for (const how of ["throws", "rejects"] as const) {
    it(`is still a switch when the sink ${how}`, async () => {
      const backend = new MemorySyncBackend();
      const local = new MemoryLocalArea();
      const store = storeOf(backend);
      const diagnostics = new RefusingDiagnostics(how);
      const service = new StorageModeService(
        local,
        store,
        new ChromeStorageModeRepository(local),
        diagnostics,
        () => 1_753_574_400_000,
      );

      const enabled = await service.switchTo("sync");

      expect(enabled.mode).toBe("sync");
      expect(local.values["settings.storageMode"]).toBe("sync");
      expect(await service.current()).toBe("sync");
      expect(diagnostics.events.map((event) => event.code)).toEqual([
        "SYNC_MODE_ENABLED",
      ]);

      const disabled = await service.switchTo("local");

      expect(disabled.mode).toBe("local");
      expect(local.values["settings.storageMode"]).toBe("local");
      expect(await service.current()).toBe("local");
      expect(diagnostics.events.map((event) => event.code)).toEqual([
        "SYNC_MODE_ENABLED",
        "SYNC_MODE_DISABLED",
      ]);
    });
  }
});
