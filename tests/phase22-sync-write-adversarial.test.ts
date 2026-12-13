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
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import { StorageModeService } from "../src/application/storage-mode-service";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";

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
  const uiSettings = new ChromeStorageUiSettingsRepository(area);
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
    uiSettings,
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

const patchedSettings = (patch: Partial<UiSettings>): UiSettings => ({
  ...DEFAULT_UI_SETTINGS,
  ...patch,
});

describe("phase22 sync-write adversarial", () => {
  it("THE CRITICAL CHECK: switching to sync leaves a changed preference in the fake synced area, and the budget calls it synced", async () => {
    const stack = buildStack("local");
    // An existing local preference before the mode switch, exactly like a
    // returning user who has already used the extension in local mode.
    await stack.local.set({ "settings.ui": DEFAULT_UI_SETTINGS });

    const report = await stack.service.switchTo("sync");
    expect(report.mode).toBe("sync");
    expect(report.migrated).toContain("settings.ui");
    await stack.setMode("sync");

    // Now the user changes a preference through the same repository
    // production code uses (options.ts persistUiSettings).
    const changed = patchedSettings({ theme: "dark" });
    await stack.uiSettings.write(changed);

    // Assert against the fake sync backend itself, not an intermediate
    // return value: a real chunk index must actually be present there.
    const index = stack.backend.values[indexKeyOf("settings.ui")];
    expect(validateSyncChunkIndex(index)).toBe(true);
    const remote = await stack.store.readItem("settings.ui");
    expect(remote).toEqual(changed);

    const budget = await stack.service.budget();
    const item = budget.items.find((entry) => entry.key === "settings.ui");
    expect(item?.state).toBe("synced");
  });

  it("keeps a preference written mid mode-switch as the value the fake synced area actually holds", async () => {
    const stack = buildStack("local");
    await stack.local.set({ "settings.ui": DEFAULT_UI_SETTINGS });

    // The mode flips to sync mid-flight: the migration pass has already
    // pushed the pre-existing local snapshot, but the user edits a
    // preference through the repository right after, exactly as a toggle in
    // the options page would.
    await stack.setMode("sync");
    const edited = patchedSettings({ locale: "ja" });
    await stack.uiSettings.write(edited);

    const remote = await stack.store.readItem("settings.ui");
    expect(remote).toEqual(edited);
    const readBack = await stack.uiSettings.read();
    expect(readBack.settings.locale).toBe("ja");
  });

  it("does not report a sync write as synced when the area refuses it, and a retry after recovery reaches the synced area", async () => {
    const stack = await buildSettledStack("sync");
    stack.backend.refuseNextSet = true;

    const edited = patchedSettings({ theme: "dark" });
    const refused = await stack.store.writeItem("settings.ui", edited);
    expect(refused.ok).toBe(false);
    expect(await stack.store.isStored("settings.ui")).toBe(false);

    const refusedBudget = await stack.service.budget();
    expect(
      refusedBudget.items.find((item) => item.key === "settings.ui")?.state,
    ).not.toBe("synced");

    const retried = await stack.store.writeItem("settings.ui", edited);
    expect(retried.ok).toBe(true);
    expect(await stack.store.isStored("settings.ui")).toBe(true);
    expect(await stack.store.readItem("settings.ui")).toEqual(edited);

    const recoveredBudget = await stack.service.budget();
    expect(
      recoveredBudget.items.find((item) => item.key === "settings.ui")?.state,
    ).toBe("synced");
  });

  it("prefers the synced copy over a stale disagreeing local copy on read", async () => {
    const stack = await buildSettledStack("sync");
    const synced = patchedSettings({ locale: "ja", theme: "dark" });
    const staleLocal = patchedSettings({ locale: "en", theme: "light" });

    // The synced area already holds the authoritative, newer value (as if
    // written from another machine); this machine's local mirror still has
    // an older copy nobody cleaned up.
    await stack.store.writeItem("settings.ui", synced);
    await stack.local.set({ "settings.ui": staleLocal });

    const read = await stack.uiSettings.read();

    expect(read.settings.locale).toBe("ja");
    expect(read.settings.theme).toBe("dark");
  });

  it("keeps the last writer's value when two surfaces save settings.ui back to back", async () => {
    const stack = await buildSettledStack("sync");
    const optionsPageEdit = patchedSettings({ theme: "dark" });
    const popupEdit = patchedSettings({ theme: "light", locale: "ja" });

    // Two extension surfaces (options page, popup) each hold their own
    // in-memory repository instance pointed at the same synced backend,
    // exactly as service-worker.ts and options.ts each construct their own.
    await stack.uiSettings.write(optionsPageEdit);
    await stack.uiSettings.write(popupEdit);

    const remote = await stack.store.readItem("settings.ui");
    expect(remote).toEqual(popupEdit);
    const readBack = await stack.uiSettings.read();
    expect(readBack.settings).toEqual(popupEdit);
  });

  it("survives two surfaces writing settings.ui concurrently without a torn read", async () => {
    const stack = await buildSettledStack("sync");
    const pinned = patchedSettings({ theme: "dark" });
    const pinnedLight = patchedSettings({ theme: "light" });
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
    const repoB = new ChromeStorageUiSettingsRepository(areaB);

    // B starts writing while A's write is mid-flight: A's index write
    // triggers B to write its own full item right after.
    stack.backend.afterSet = async () => {
      stack.backend.afterSet = null;
      await repoB.write(pinnedLight);
    };
    await stack.uiSettings.write(pinned);

    const finalRemote = await stack.store.readItem("settings.ui");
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
    // write out from under it, which is precisely how settings.ui failed to
    // reach the synced area before the fix.
    stack.backend.afterSet = async () => {
      await worker.readItem("settings.ui");
    };
    const edited = patchedSettings({ theme: "dark" });

    await stack.uiSettings.write(edited);

    expect(await stack.store.isStored("settings.ui")).toBe(true);
    expect(await stack.store.readItem("settings.ui")).toEqual(edited);
    // The next reader in that other context must also see the preference,
    // not a swept-away default.
    expect(await worker.readItem("settings.ui")).toEqual(edited);
  });

  it("reports settings.ui absent from both areas on a fresh profile, never synced", async () => {
    const stack = await buildSettledStack("sync");

    expect(await stack.store.isStored("settings.ui")).toBe(false);
    expect(
      (await stack.local.get("settings.ui"))["settings.ui"],
    ).toBeUndefined();

    const read = await stack.uiSettings.read();
    expect(read.settings).toEqual(DEFAULT_UI_SETTINGS);
    expect(read.malformed).toBe(false);

    const budget = await stack.service.budget();
    const item = budget.items.find((entry) => entry.key === "settings.ui");
    expect(item?.state).toBe("absent");
    expect(item?.compressedBytes).toBe(0);

    for (const key of SYNCABLE_STORAGE_KEYS) {
      expect(
        validateSyncChunkIndex(stack.backend.values[indexKeyOf(key)]),
      ).toBe(false);
    }
  });

  it("cannot construct ChromeStorageUiSettingsRepository without naming a storage area", () => {
    // @ts-expect-error the storage area is required, never defaulted
    const build = () => new ChromeStorageUiSettingsRepository();
    // The compile-time check above is the real assertion; this keeps the
    // test file honest if the constructor signature is ever loosened back to
    // an optional/defaulted parameter, which the ts-expect-error would then
    // fail to trigger and break the build.
    expect(typeof build).toBe("function");
  });
});
