import {
  isSyncableStorageKey,
  type StorageMode,
  type SyncItemState,
  type SyncableStorageKey,
} from "../domain/sync-storage";
import type { ChunkedSyncStore } from "./chunked-sync-store";
import {
  localOnlyArea,
  type KeyValueArea,
  type LocalOnlyArea,
} from "./storage-areas";

export interface SyncOverflowNote {
  key: SyncableStorageKey;
  state: Exclude<SyncItemState, "synced" | "absent">;
  bytes: number;
}

export class SyncedStorageArea implements KeyValueArea {
  constructor(
    private readonly store: ChunkedSyncStore,
    private readonly mode: () => Promise<StorageMode>,
    private readonly local: LocalOnlyArea = localOnlyArea(),
    private readonly onOverflow?: (note: SyncOverflowNote) => void,
  ) {}

  async get(key: string): Promise<Record<string, unknown>> {
    if (isSyncableStorageKey(key) && (await this.mode()) === "sync") {
      const remote = await this.store.readItem(key);
      if (remote !== null && remote !== undefined) return { [key]: remote };
    }
    return this.local.get(key);
  }

  async set(items: Record<string, unknown>): Promise<void> {
    await this.local.set(items);
    if ((await this.mode()) !== "sync") return;
    for (const [key, value] of Object.entries(items)) {
      if (!isSyncableStorageKey(key)) continue;
      const outcome = await this.store.writeItem(key, value);
      if (!outcome.ok)
        this.onOverflow?.({
          key,
          state: outcome.state as SyncOverflowNote["state"],
          bytes: outcome.bytes,
        });
    }
  }

  async remove(key: string): Promise<void> {
    await this.local.remove(key);
    if (isSyncableStorageKey(key) && (await this.mode()) === "sync")
      await this.store.removeItem(key);
  }
}
