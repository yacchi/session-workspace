import { syncBaseKeyOf, type SyncableStorageKey } from "../domain/sync-storage";
import type { SelfWriteLedger } from "./chunked-sync-store";

export interface SyncStorageChange {
  oldValue?: unknown;
  newValue?: unknown;
}

export const remoteChangedKeys = (
  changes: Record<string, SyncStorageChange>,
  ledger: SelfWriteLedger,
): SyncableStorageKey[] => {
  const affected = new Set<SyncableStorageKey>();
  for (const [key, change] of Object.entries(changes)) {
    const base = syncBaseKeyOf(key);
    if (!base) continue;
    if (ledger.consume(key, change.newValue)) continue;
    affected.add(base);
  }
  return [...affected];
};

export const observeSyncChanges = (
  ledger: SelfWriteLedger,
  onRemoteChange: (keys: SyncableStorageKey[]) => void,
): void => {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    const keys = remoteChangedKeys(
      changes as Record<string, SyncStorageChange>,
      ledger,
    );
    if (keys.length > 0) onRemoteChange(keys);
  });
};
