import { describe, expect, it, vi } from "vitest";

import {
  SYNC_QUOTA_TOTAL_BYTES,
  SYNC_TOTAL_BUDGET_BYTES,
  syncItemBytes,
} from "../src/domain/sync-storage";
import { extensionVersionOf } from "../src/domain/extension-version";
import {
  ChunkedSyncStore,
  SelfWriteLedger,
} from "../src/infrastructure/chunked-sync-store";
import { GzipTextCodec } from "../src/infrastructure/gzip-text-codec";
import {
  syncCapableArea,
  type KeyValueArea,
  type SyncBackend,
} from "../src/infrastructure/storage-areas";
import { SyncedStorageArea } from "../src/infrastructure/synced-storage-area";
import { ChromeStorageManualIniRepository } from "../src/infrastructure/manual-ini-repository";
import { ChromeStorageScriptRepository } from "../src/infrastructure/script-repository";
import { ChromeStorageModeRepository } from "../src/infrastructure/storage-mode-repository";
import { StorageModeService } from "../src/application/storage-mode-service";
import { ScriptService } from "../src/application/script-service";
import { createStorageModePanel } from "../src/application/storage-mode-panel";
import {
  heldLocallyDetail,
  providerCopy,
} from "../src/application/provider-ui";
import type { ScriptExecutor } from "../src/infrastructure/sandbox-script-adapter";
import { sha256Hex, type InstalledScript } from "../src/domain/script";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

class QuotaEnforcingSyncBackend implements SyncBackend {
  readonly values: Record<string, unknown> = {};
  rejectWith: string | null = null;
  setCalls = 0;

  async getAll(): Promise<Record<string, unknown>> {
    return structuredClone(this.values);
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.setCalls += 1;
    if (this.rejectWith !== null) throw new Error(this.rejectWith);
    const next = { ...this.values, ...structuredClone(items) };
    const total = Object.entries(next).reduce(
      (sum, [key, value]) => sum + syncItemBytes(key, value),
      0,
    );
    if (total > SYNC_QUOTA_TOTAL_BYTES)
      throw new Error("QUOTA_BYTES quota exceeded");
    Object.assign(this.values, structuredClone(items));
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

const storeOf = (backend: SyncBackend, version: string | null = "0.3.0") =>
  new ChunkedSyncStore(
    syncCapableArea(backend),
    new GzipTextCodec(),
    new SelfWriteLedger(),
    { version: () => extensionVersionOf(version) },
  );

const incompressible = (bytes: number): string => {
  const raw = new Uint8Array(bytes);
  for (let start = 0; start < bytes; start += 65_536)
    crypto.getRandomValues(raw.subarray(start, start + 65_536));
  return btoa(String.fromCharCode(...raw));
};

const fillerFor = (key: string, bytes: number): string =>
  "x".repeat(bytes - syncItemBytes(key, ""));

describe("the sync total counts what Chrome counts", () => {
  it("counts retired and foreign keys, so a write Chrome would reject is refused up front", async () => {
    const backend = new QuotaEnforcingSyncBackend();
    const store = storeOf(backend);
    const value = "[profile mine]\n";
    const { bytes } = await store.measure("configuration.manualIni", value);
    const room = SYNC_TOTAL_BUDGET_BYTES - bytes + 1;
    const retiredIndex = {
      schemaVersion: 1,
      generation: 1,
      chunks: 1,
      bytes: 10,
      checksum: "0".repeat(16),
    };
    backend.values["settings.ui#i"] = retiredIndex;
    const retiredChunkBytes = Math.floor(room / 2);
    backend.values["settings.ui#1#0"] = fillerFor(
      "settings.ui#1#0",
      retiredChunkBytes,
    );
    const foreignBytes =
      room - retiredChunkBytes - syncItemBytes("settings.ui#i", retiredIndex);
    backend.values["another.extension.data"] = fillerFor(
      "another.extension.data",
      foreignBytes,
    );
    const before = structuredClone(backend.values);
    const attempts = backend.setCalls;

    expect((await store.usage()).usedBytes).toBe(room);
    expect(
      await store.writeItem("configuration.manualIni", value),
    ).toMatchObject({ ok: false, state: "quota-exceeded" });
    expect(backend.values).toStrictEqual(before);
    expect(backend.setCalls).toBe(attempts);
  });

  it("refuses a rewrite that fits once the old copy is swept but not while both copies are stored", async () => {
    const backend = new QuotaEnforcingSyncBackend();
    const store = storeOf(backend);
    expect(
      await store.writeItem("configuration.manualIni", incompressible(30_000)),
    ).toMatchObject({ ok: true });
    backend.values["another.extension.data"] = fillerFor(
      "another.extension.data",
      30_000,
    );
    const before = structuredClone(backend.values);
    const attempts = backend.setCalls;
    const rewrite = incompressible(30_000);
    const used = (await store.usage()).usedBytes;
    const current = await store.storedBytes("configuration.manualIni");
    const { bytes } = await store.measure("configuration.manualIni", rewrite);
    expect(used - current + bytes).toBeLessThanOrEqual(SYNC_TOTAL_BUDGET_BYTES);
    expect(used + bytes).toBeGreaterThan(SYNC_QUOTA_TOTAL_BYTES);

    expect(
      await store.writeItem("configuration.manualIni", rewrite),
    ).toMatchObject({ ok: false, state: "quota-exceeded" });
    expect(backend.values).toStrictEqual(before);
    expect(backend.setCalls).toBe(attempts);
  });

  it("reports Chrome's quota rejection as quota-exceeded and a write-rate limit as pending", async () => {
    const backend = new QuotaEnforcingSyncBackend();
    const store = storeOf(backend);

    backend.rejectWith = "QUOTA_BYTES quota exceeded";
    expect(
      await store.writeItem("configuration.manualIni", "[profile a]\n"),
    ).toMatchObject({ ok: false, state: "quota-exceeded" });

    backend.rejectWith = "MAX_WRITE_OPERATIONS_PER_MINUTE quota exceeded";
    expect(
      await store.writeItem("configuration.manualIni", "[profile a]\n"),
    ).toMatchObject({ ok: false, state: "pending" });
  });
});

const NEWER_INI = "[profile newer]\n";
const MINE_INI = "[profile mine]\n";

const newerDataSetup = async (mode: "local" | "sync") => {
  const backend = new QuotaEnforcingSyncBackend();
  await storeOf(backend, "0.4.0").writeItem(
    "configuration.manualIni",
    NEWER_INI,
  );
  await storeOf(backend, "0.4.0").writeItem("configuration.script", {
    newer: true,
  });
  const store = storeOf(backend, "0.3.0");
  const local = new MemoryLocalArea();
  const area = new SyncedStorageArea(store, async () => mode, local);
  return { backend, store, local, area };
};

const installedScriptOf = async (source: string): Promise<InstalledScript> => ({
  schemaVersion: 1,
  source,
  sha256: await sha256Hex(source),
  installedAt: 1,
  validationRevision: 1,
});

describe("saving while Chrome sync holds data from a newer version", () => {
  it("refuses the save and writes nothing, neither to sync nor to this browser", async () => {
    const { backend, local, area } = await newerDataSetup("sync");
    const before = structuredClone(backend.values);
    const manualIni = new ChromeStorageManualIniRepository(area);
    const script = new ChromeStorageScriptRepository(area);

    expect(await manualIni.writable()).toBe(false);
    expect(await script.writable()).toBe(false);
    await expect(manualIni.write(MINE_INI)).rejects.toThrow(
      "SYNC_UPDATE_REQUIRED",
    );
    await expect(
      script.write(await installedScriptOf("export default () => '';")),
    ).rejects.toThrow("SYNC_UPDATE_REQUIRED");
    await expect(script.clear()).rejects.toThrow("SYNC_UPDATE_REQUIRED");

    expect(local.values).toStrictEqual({});
    expect(backend.values).toStrictEqual(before);
    expect(await manualIni.read()).toBe(NEWER_INI);
  });

  it("refuses a script save before running the script", async () => {
    const { area } = await newerDataSetup("sync");
    const executor = {
      validateSyntax: vi.fn(),
      run: vi.fn(),
    } as unknown as ScriptExecutor;
    const service = new ScriptService(
      { getActive: async () => null },
      new ChromeStorageScriptRepository(area),
      executor,
    );

    expect(
      await service.save({
        functionSource: "export default () => '';",
        sources: [],
        explicitUserAction: true,
        confirmation: null,
      }),
    ).toMatchObject({ ok: false, code: "SYNC_UPDATE_REQUIRED" });
    expect(executor.validateSyntax).not.toHaveBeenCalled();
  });

  it("is not reported as held in this browser, and the storage section asks for the update instead", async () => {
    const { store, local } = await newerDataSetup("sync");
    const modes = new ChromeStorageModeRepository({
      ...local,
      get: async () => ({ "settings.storageMode": "sync" }),
    } as unknown as MemoryLocalArea);
    const report = await new StorageModeService(local, store, modes).budget();
    const text = providerCopy("en");

    expect(report.items.map((item) => item.state)).toStrictEqual([
      "update-required",
      "update-required",
    ]);
    expect(heldLocallyDetail(text, report.items)).toBe("");

    installFakeDocument();
    try {
      const panel = createStorageModePanel({
        locale: "en",
        loadBudget: async () => report,
        onSwitch: async () => null,
      });
      await panel.refresh();
      const search = (node: FakeElement): FakeElement | null => {
        if (node.id === "storage-mode-warning") return node;
        for (const child of node.children) {
          const found = search(child);
          if (found) return found;
        }
        return null;
      };
      const warning = search(panel.element as unknown as FakeElement);
      expect(warning?.textContent).toBe(
        text.storageStateNames["update-required"],
      );
    } finally {
      removeFakeDocument();
    }
  });

  it("saves normally in local mode, leaving the newer synced copy alone", async () => {
    const { backend, local, area } = await newerDataSetup("local");
    const before = structuredClone(backend.values);
    const manualIni = new ChromeStorageManualIniRepository(area);

    expect(await manualIni.writable()).toBe(true);
    await manualIni.write(MINE_INI);

    expect(local.values["configuration.manualIni"]).toBe(MINE_INI);
    expect(await manualIni.read()).toBe(MINE_INI);
    expect(backend.values).toStrictEqual(before);
  });
});
