import { describe, expect, it } from "vitest";

import {
  SYNCABLE_STORAGE_KEYS,
  syncIndexKeyOf,
  validateSyncChunkIndex,
} from "../src/domain/sync-storage";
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
import { ChromeStorageModeRepository } from "../src/infrastructure/storage-mode-repository";
import { SyncedStorageArea } from "../src/infrastructure/synced-storage-area";
import { ChromeStorageManualIniRepository } from "../src/infrastructure/manual-ini-repository";
import { StorageModeService } from "../src/application/storage-mode-service";

// A synced area that behaves like the real one: whole-area reads, batched
// writes, and key removal, plus a hook to simulate a browser refusal on
// demand and a hook to run code while a write is only half landed.
class MemorySyncBackend implements SyncBackend {
  readonly values: Record<string, unknown> = {};
  refuseNextSet = false;
  afterSet: (() => Promise<void>) | null = null;

  async getAll(): Promise<Record<string, unknown>> {
    return structuredClone(this.values);
  }

  async set(items: Record<string, unknown>): Promise<void> {
    if (this.refuseNextSet) {
      this.refuseNextSet = false;
      throw new Error("SYNC_WRITE_REFUSED");
    }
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

const indexKeyOf = (key: string) => syncIndexKeyOf(key as never);

// Wires up the same production stack (store + synced area + mode) that
// service-worker.ts and options.ts assemble, minus chrome.* itself.
const buildStack = (initialMode: "local" | "sync" = "local") => {
  const backend = new MemorySyncBackend();
  const local = new MemoryLocalArea();
  const store = new ChunkedSyncStore(
    syncCapableArea(backend),
    new GzipTextCodec(),
    new SelfWriteLedger(),
  );
  const modes = new ChromeStorageModeRepository(local);
  let mode: "local" | "sync" = initialMode;
  const area = new SyncedStorageArea(store, async () => mode, local);
  const manualIni = new ChromeStorageManualIniRepository(area);
  const service = new StorageModeService(local, store, modes);
  const setMode = async (next: "local" | "sync") => {
    mode = next;
    await modes.write(next);
  };
  return {
    backend,
    local,
    store,
    modes,
    area,
    manualIni,
    service,
    setMode,
  };
};

// Builds a stack whose mode repository already agrees with initialMode, so
// StorageModeService.budget()/current() (which reads modes, not the closure
// variable) see the same mode the SyncedStorageArea uses.
const buildSettledStack = async (initialMode: "local" | "sync") => {
  const stack = buildStack(initialMode);
  await stack.modes.write(initialMode);
  return stack;
};

const iniNamed = (name: string): string =>
  `[profile ${name}]\nregion = us-east-1\n`;

describe("phase22 sync-write adversarial", () => {
  it("THE CRITICAL CHECK: switching to sync leaves a changed config file in the fake synced area, and the budget calls it synced", async () => {
    const stack = buildStack("local");
    // An existing local preference before the mode switch, exactly like a
    // returning user who has already used the extension in local mode.
    await stack.local.set({ "configuration.manualIni": iniNamed("before") });

    const report = await stack.service.switchTo("sync");
    expect(report.mode).toBe("sync");
    expect(report.migrated).toContain("configuration.manualIni");
    await stack.setMode("sync");

    // Now the user changes a preference through the same repository
    // production code uses (options.ts persistUiSettings).
    const changed = iniNamed("theme-dark");
    await stack.manualIni.write(changed);

    // Assert against the fake sync backend itself, not an intermediate
    // return value: a real chunk index must actually be present there.
    const index = stack.backend.values[indexKeyOf("configuration.manualIni")];
    expect(validateSyncChunkIndex(index)).toBe(true);
    const remote = await stack.store.readItem("configuration.manualIni");
    expect(remote).toEqual(changed);

    const budget = await stack.service.budget();
    const item = budget.items.find(
      (entry) => entry.key === "configuration.manualIni",
    );
    expect(item?.state).toBe("synced");
  });

  it("keeps a config file written mid mode-switch as the value the fake synced area actually holds", async () => {
    const stack = buildStack("local");
    await stack.local.set({ "configuration.manualIni": iniNamed("before") });

    // The mode flips to sync mid-flight: the migration pass has already
    // pushed the pre-existing local snapshot, but the user edits a
    // preference through the repository right after, exactly as a toggle in
    // the options page would.
    await stack.setMode("sync");
    const edited = iniNamed("locale-ja");
    await stack.manualIni.write(edited);

    const remote = await stack.store.readItem("configuration.manualIni");
    expect(remote).toEqual(edited);
    expect(await stack.manualIni.read()).toBe(edited);
  });

  it("does not report a sync write as synced when the area refuses it, and a retry after recovery reaches the synced area", async () => {
    const stack = await buildSettledStack("sync");
    stack.backend.refuseNextSet = true;

    const edited = iniNamed("theme-dark");
    const refused = await stack.store.writeItem(
      "configuration.manualIni",
      edited,
    );
    expect(refused.ok).toBe(false);
    expect(await stack.store.isStored("configuration.manualIni")).toBe(false);

    const refusedBudget = await stack.service.budget();
    expect(
      refusedBudget.items.find((item) => item.key === "configuration.manualIni")
        ?.state,
    ).not.toBe("synced");

    const retried = await stack.store.writeItem(
      "configuration.manualIni",
      edited,
    );
    expect(retried.ok).toBe(true);
    expect(await stack.store.isStored("configuration.manualIni")).toBe(true);
    expect(await stack.store.readItem("configuration.manualIni")).toEqual(
      edited,
    );

    const recoveredBudget = await stack.service.budget();
    expect(
      recoveredBudget.items.find(
        (item) => item.key === "configuration.manualIni",
      )?.state,
    ).toBe("synced");
  });

  it("prefers the synced copy over a stale disagreeing local copy on read", async () => {
    const stack = await buildSettledStack("sync");
    const synced = iniNamed("locale-ja-theme-dark");
    const staleLocal = iniNamed("locale-en-theme-light");

    // The synced area already holds the authoritative, newer value (as if
    // written from another machine); this machine's local mirror still has
    // an older copy nobody cleaned up.
    await stack.store.writeItem("configuration.manualIni", synced);
    await stack.local.set({ "configuration.manualIni": staleLocal });

    expect(await stack.manualIni.read()).toBe(synced);
  });

  it("keeps the last writer's value when two surfaces save the config file back to back", async () => {
    const stack = await buildSettledStack("sync");
    const optionsPageEdit = iniNamed("theme-dark");
    const popupEdit = iniNamed("theme-light-locale-ja");

    // Two extension surfaces (options page, popup) each hold their own
    // in-memory repository instance pointed at the same synced backend,
    // exactly as service-worker.ts and options.ts each construct their own.
    await stack.manualIni.write(optionsPageEdit);
    await stack.manualIni.write(popupEdit);

    const remote = await stack.store.readItem("configuration.manualIni");
    expect(remote).toEqual(popupEdit);
    expect(await stack.manualIni.read()).toBe(popupEdit);
  });

  it("survives two surfaces writing the config file concurrently without a torn read", async () => {
    const stack = await buildSettledStack("sync");
    const pinned = iniNamed("theme-dark");
    const pinnedLight = iniNamed("theme-light");
    const storeB = new ChunkedSyncStore(
      syncCapableArea(stack.backend),
      new GzipTextCodec(),
      new SelfWriteLedger(),
    );
    const areaB = new SyncedStorageArea(
      storeB,
      async () => "sync",
      stack.local,
    );
    const repoB = new ChromeStorageManualIniRepository(areaB);

    // B starts writing while A's write is mid-flight: A's index write
    // triggers B to write its own full item right after.
    stack.backend.afterSet = async () => {
      stack.backend.afterSet = null;
      await repoB.write(pinnedLight);
    };
    await stack.manualIni.write(pinned);

    const finalRemote = await stack.store.readItem("configuration.manualIni");
    // readItem returns null on any torn/mismatched chunk assembly; the final
    // value must be a complete write, not a corrupted mix of both.
    expect(finalRemote).not.toBeNull();
    expect([pinned, pinnedLight]).toContainEqual(finalRemote);
  });

  it("reaches the synced area even when another context reads the key between the chunks landing and the index landing", async () => {
    const stack = await buildSettledStack("sync");
    const worker = new ChunkedSyncStore(
      syncCapableArea(stack.backend),
      new GzipTextCodec(),
      new SelfWriteLedger(),
    );
    // A second context reads the key in the exact window between the chunks
    // landing and the index that names them landing — the window in which a
    // reader that treats "no matching index yet" as debris would sweep the
    // write out from under it, which is precisely how the config file failed to
    // reach the synced area before the fix.
    stack.backend.afterSet = async () => {
      await worker.readItem("configuration.manualIni");
    };
    const edited = iniNamed("theme-dark");

    await stack.manualIni.write(edited);

    expect(await stack.store.isStored("configuration.manualIni")).toBe(true);
    expect(await stack.store.readItem("configuration.manualIni")).toEqual(
      edited,
    );
    // The next reader in that other context must also see the preference,
    // not a swept-away default.
    expect(await worker.readItem("configuration.manualIni")).toEqual(edited);
  });

  it("reports the config file absent from both areas on a fresh profile, never synced", async () => {
    const stack = await buildSettledStack("sync");

    expect(await stack.store.isStored("configuration.manualIni")).toBe(false);
    expect(
      (await stack.local.get("configuration.manualIni"))[
        "configuration.manualIni"
      ],
    ).toBeUndefined();

    expect(await stack.manualIni.read()).toBeNull();

    const budget = await stack.service.budget();
    const item = budget.items.find(
      (entry) => entry.key === "configuration.manualIni",
    );
    expect(item?.state).toBe("absent");
    expect(item?.compressedBytes).toBe(0);

    for (const key of SYNCABLE_STORAGE_KEYS) {
      expect(
        validateSyncChunkIndex(stack.backend.values[indexKeyOf(key)]),
      ).toBe(false);
    }
  });
});
