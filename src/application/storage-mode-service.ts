import {
  SYNCABLE_STORAGE_KEYS,
  SYNC_QUOTA_TOTAL_BYTES,
  SYNC_TOTAL_BUDGET_BYTES,
  SYNCABLE_ITEM_BUDGET_BYTES,
  syncRefusalDiagnosticCode,
  type StorageMode,
  type SyncBudgetItem,
  type SyncBudgetReport,
  type SyncItemState,
  type SyncableStorageKey,
} from "../domain/sync-storage";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import type { ChunkedSyncStore } from "../infrastructure/chunked-sync-store";
import type { ChromeStorageModeRepository } from "../infrastructure/storage-mode-repository";
import {
  attemptReport,
  type LocalOnlyArea,
} from "../infrastructure/storage-areas";

export interface StorageModeMigrationNote {
  key: SyncableStorageKey;
  state: SyncItemState;
  bytes: number;
}

export interface StorageModeSwitchReport {
  mode: StorageMode;
  migrated: SyncableStorageKey[];
  heldLocally: StorageModeMigrationNote[];
  remoteCopyRetained: boolean;
}

export class StorageModeService {
  constructor(
    private readonly local: LocalOnlyArea,
    private readonly store: ChunkedSyncStore,
    private readonly modes: ChromeStorageModeRepository,
    private readonly diagnostics?: ProviderDiagnosticsSink,
    private readonly now: () => number = Date.now,
  ) {}

  current(): Promise<StorageMode> {
    return this.modes.read();
  }

  private async localValueOf(key: SyncableStorageKey): Promise<unknown> {
    try {
      return (await this.local.get(key))[key];
    } catch {
      return undefined;
    }
  }

  private record(
    code: string,
    level: "info" | "error",
    detail?: { key: SyncableStorageKey; bytes: number },
  ): void {
    const event = createProviderDiagnosticEvent({
      at: this.now(),
      providerId: "storage-sync",
      area: "storage",
      level,
      code,
      detail,
    });
    attemptReport(() => this.diagnostics?.append(event));
  }

  async push(key: SyncableStorageKey): Promise<StorageModeMigrationNote> {
    const value = await this.localValueOf(key);
    if (value === undefined) return { key, state: "absent", bytes: 0 };
    const outcome = await this.store.writeItem(key, value);
    if (outcome.ok) return { key, state: "synced", bytes: outcome.bytes };
    this.record(syncRefusalDiagnosticCode(outcome.state), "error", {
      key,
      bytes: outcome.bytes,
    });
    return { key, state: outcome.state, bytes: outcome.bytes };
  }

  async pull(key: SyncableStorageKey): Promise<boolean> {
    const value = await this.store.readItem(key);
    if (value === null || value === undefined) return false;
    try {
      await this.local.set({ [key]: value });
      return true;
    } catch {
      return false;
    }
  }

  async pullAll(
    keys: readonly SyncableStorageKey[] = SYNCABLE_STORAGE_KEYS,
  ): Promise<SyncableStorageKey[]> {
    const pulled: SyncableStorageKey[] = [];
    for (const key of keys) if (await this.pull(key)) pulled.push(key);
    return pulled;
  }

  async switchTo(mode: StorageMode): Promise<StorageModeSwitchReport> {
    if (mode === "sync") {
      const notes: StorageModeMigrationNote[] = [];
      for (const key of SYNCABLE_STORAGE_KEYS) notes.push(await this.push(key));
      await this.modes.write("sync");
      this.record("SYNC_MODE_ENABLED", "info");
      return {
        mode,
        migrated: notes
          .filter((note) => note.state === "synced")
          .map((note) => note.key),
        heldLocally: notes.filter(
          (note) =>
            note.state === "too-large" ||
            note.state === "quota-exceeded" ||
            note.state === "pending",
        ),
        remoteCopyRetained: false,
      };
    }
    const migrated = await this.pullAll();
    await this.modes.write("local");
    this.record("SYNC_MODE_DISABLED", "info");
    return {
      mode,
      migrated,
      heldLocally: [],
      remoteCopyRetained: true,
    };
  }

  async budget(): Promise<SyncBudgetReport> {
    const mode = await this.current();
    const usage = await this.store.usage();
    const items: SyncBudgetItem[] = [];
    for (const key of SYNCABLE_STORAGE_KEYS) {
      const value = await this.localValueOf(key);
      const stored = await this.store.isStored(key);
      if (value === undefined && !stored) {
        items.push({
          key,
          compressedBytes: 0,
          itemBudgetBytes: SYNCABLE_ITEM_BUDGET_BYTES[key],
          state: "absent",
        });
        continue;
      }
      const measured =
        value === undefined
          ? {
              bytes: await this.store.storedBytes(key),
              state: "synced" as const,
            }
          : await this.store.measure(key, value);
      const state: SyncItemState =
        mode === "local"
          ? "local-mode"
          : stored
            ? "synced"
            : measured.state === "synced"
              ? "pending"
              : measured.state;
      items.push({
        key,
        compressedBytes: measured.bytes,
        itemBudgetBytes: SYNCABLE_ITEM_BUDGET_BYTES[key],
        state,
      });
    }
    return {
      mode,
      items,
      usedBytes: usage.usedBytes,
      totalBudgetBytes: SYNC_TOTAL_BUDGET_BYTES,
      quotaBytes: SYNC_QUOTA_TOTAL_BYTES,
    };
  }
}
