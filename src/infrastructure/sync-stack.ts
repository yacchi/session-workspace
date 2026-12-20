import { extensionVersionOf } from "../domain/extension-version";
import type { StorageMode } from "../domain/sync-storage";
import { ChunkedSyncStore, SelfWriteLedger } from "./chunked-sync-store";
import { GzipTextCodec } from "./gzip-text-codec";
import { ChromeStorageModeRepository } from "./storage-mode-repository";
import {
  chromeSyncArea,
  localOnlyArea,
  type LocalOnlyArea,
} from "./storage-areas";
import {
  SyncedStorageArea,
  type SyncOverflowNote,
} from "./synced-storage-area";

export interface SyncStack {
  ledger: SelfWriteLedger;
  store: ChunkedSyncStore;
  modes: ChromeStorageModeRepository;
  local: LocalOnlyArea;
  area: SyncedStorageArea;
  mode(): Promise<StorageMode>;
  updateRequired(): Promise<boolean>;
}

export const createSyncStack = (options?: {
  onOverflow?: (note: SyncOverflowNote) => void;
  onUpdateRequired?: () => void;
}): SyncStack => {
  const ledger = new SelfWriteLedger();
  const store = new ChunkedSyncStore(
    chromeSyncArea(),
    new GzipTextCodec(),
    ledger,
    {
      version: () => extensionVersionOf(chrome.runtime.getManifest().version),
      onUpdateRequired: options?.onUpdateRequired,
    },
  );
  const modes = new ChromeStorageModeRepository();
  const local = localOnlyArea();

  let cached: StorageMode | null = null;
  let inFlight: Promise<StorageMode> | null = null;
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === "local" && "settings.storageMode" in changes)
      cached = null;
  });
  const mode = async (): Promise<StorageMode> => {
    if (cached !== null) return cached;
    inFlight ??= modes.read().then((value) => {
      cached = value;
      inFlight = null;
      return value;
    });
    return inFlight;
  };

  return {
    ledger,
    store,
    modes,
    local,
    area: new SyncedStorageArea(store, mode, local, options?.onOverflow),
    mode,
    updateRequired: async () => {
      try {
        return (
          (await mode()) === "sync" &&
          (await store.keysRequiringUpdate()).length > 0
        );
      } catch {
        return false;
      }
    },
  };
};
