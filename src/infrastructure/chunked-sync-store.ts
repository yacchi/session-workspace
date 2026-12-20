import type { ExtensionVersion } from "../domain/extension-version";
import {
  SUPPORTED_SYNC_SCHEMA_VERSION,
  SYNCABLE_STORAGE_KEYS,
  SYNC_CHUNK_PAYLOAD_BYTES,
  SYNC_QUOTA_MAX_ITEMS,
  splitSyncChunks,
  syncBaseKeyOf,
  syncChecksumOf,
  syncChunkKeyOf,
  syncChunkKeysOf,
  syncChunkGenerationOf,
  syncIndexKeyOf,
  syncItemBytes,
  syncItemFits,
  isNewerSyncChunkIndex,
  isRetiredSyncStoredKey,
  isSyncQuotaRejection,
  validateSyncChunkIndex,
  writtenByNewerVersion,
  type ChunkedStorageKey,
  type RetiredSyncStorageKey,
  type SyncChunkIndex,
  type SyncItemState,
  type SyncableStorageKey,
  type TextCodec,
} from "../domain/sync-storage";
import { attemptCall, type SyncCapableArea } from "./storage-areas";

const SYNC_WRITE_ATTEMPTS = 3;

export type SyncWriteOutcome =
  | { ok: true; bytes: number }
  | { ok: false; state: Exclude<SyncItemState, "synced">; bytes: number };

export class SelfWriteLedger {
  private readonly entries = new Map<string, string>();

  record(key: string, value: unknown): void {
    this.entries.set(key, JSON.stringify(value ?? null));
  }

  consume(key: string, value: unknown): boolean {
    const remembered = this.entries.get(key);
    if (remembered === undefined) return false;
    if (remembered !== JSON.stringify(value ?? null)) return false;
    this.entries.delete(key);
    return true;
  }

  forget(key: string): void {
    this.entries.delete(key);
  }
}

export interface ChunkedSyncStoreOptions {
  version?: () => ExtensionVersion | null;
  onUpdateRequired?: () => void;
}

export class ChunkedSyncStore {
  constructor(
    private readonly area: SyncCapableArea,
    private readonly codec: TextCodec,
    private readonly ledger: SelfWriteLedger = new SelfWriteLedger(),
    private readonly options: ChunkedSyncStoreOptions = {},
  ) {}

  private runningVersion(): ExtensionVersion | null {
    const running = attemptCall(() => this.options.version?.() ?? null);
    return running.ok ? running.value : null;
  }

  private newerThanThis(
    snapshot: Record<string, unknown>,
    key: SyncableStorageKey,
  ): boolean {
    const candidate = snapshot[syncIndexKeyOf(key)];
    const newer = validateSyncChunkIndex(candidate)
      ? writtenByNewerVersion(candidate, this.runningVersion())
      : isNewerSyncChunkIndex(candidate);
    if (newer) attemptCall(() => this.options.onUpdateRequired?.());
    return newer;
  }

  private async snapshot(): Promise<Record<string, unknown>> {
    try {
      return await this.area.getAll();
    } catch {
      return {};
    }
  }

  private static indexOf(
    snapshot: Record<string, unknown>,
    key: ChunkedStorageKey,
  ): SyncChunkIndex | null {
    const candidate = snapshot[syncIndexKeyOf(key)];
    return validateSyncChunkIndex(candidate) ? candidate : null;
  }

  private static payloadOf(
    snapshot: Record<string, unknown>,
    key: ChunkedStorageKey,
    index: SyncChunkIndex,
  ): string | null {
    const parts: string[] = [];
    for (const chunkKey of syncChunkKeysOf(key, index)) {
      const part = snapshot[chunkKey];
      if (typeof part !== "string") return null;
      parts.push(part);
    }
    const payload = parts.join("");
    if (payload.length !== index.bytes) return null;
    return syncChecksumOf(payload) === index.checksum ? payload : null;
  }

  private static staleKeysOf(snapshot: Record<string, unknown>): string[] {
    const live = new Set<string>();
    for (const storedKey of Object.keys(snapshot)) {
      const base = syncBaseKeyOf(storedKey);
      if (!base) continue;
      const index = ChunkedSyncStore.indexOf(snapshot, base);
      if (!index) continue;
      live.add(syncIndexKeyOf(base));
      for (const chunkKey of syncChunkKeysOf(base, index)) live.add(chunkKey);
    }
    return Object.keys(snapshot).filter((storedKey) => {
      const base = syncBaseKeyOf(storedKey);
      if (base === null || live.has(storedKey)) return false;
      const index = ChunkedSyncStore.indexOf(snapshot, base);
      if (!index) return false;
      const generation = syncChunkGenerationOf(storedKey);
      return generation === null || generation < index.generation;
    });
  }

  private async discard(
    key: SyncableStorageKey,
    snapshot: Record<string, unknown>,
  ): Promise<void> {
    const doomed = Object.keys(snapshot).filter(
      (storedKey) => syncBaseKeyOf(storedKey) === key,
    );
    if (doomed.length === 0) return;
    for (const storedKey of doomed) this.ledger.forget(storedKey);
    try {
      await this.area.remove(doomed);
    } catch {
      return;
    }
  }

  private async decoded(
    snapshot: Record<string, unknown>,
    key: ChunkedStorageKey,
  ): Promise<
    { kind: "absent" | "corrupt" } | { kind: "value"; value: unknown }
  > {
    const index = ChunkedSyncStore.indexOf(snapshot, key);
    if (!index) return { kind: "absent" };
    const payload = ChunkedSyncStore.payloadOf(snapshot, key, index);
    if (payload === null) return { kind: "corrupt" };
    try {
      return {
        kind: "value",
        value: JSON.parse(await this.codec.decode(payload)) as unknown,
      };
    } catch {
      return { kind: "corrupt" };
    }
  }

  async readItem(key: SyncableStorageKey): Promise<unknown | null> {
    const snapshot = await this.snapshot();
    const newer = this.newerThanThis(snapshot, key);
    const read = await this.decoded(snapshot, key);
    if (read.kind === "value") return read.value;
    if (read.kind === "corrupt" && !newer) await this.discard(key, snapshot);
    return null;
  }

  async readRetired(key: RetiredSyncStorageKey): Promise<unknown | null> {
    const read = await this.decoded(await this.area.getAll(), key);
    if (read.kind === "corrupt")
      throw new Error(`Synced ${key} is incomplete.`);
    return read.kind === "value" ? read.value : null;
  }

  private async planOf(
    key: SyncableStorageKey,
    value: unknown,
    generation: number,
  ): Promise<{
    entries: Record<string, unknown>;
    indexKey: string;
    nextIndex: SyncChunkIndex;
    bytes: number;
  }> {
    const payload = await this.codec.encode(JSON.stringify(value ?? null));
    const chunks = splitSyncChunks(payload, SYNC_CHUNK_PAYLOAD_BYTES);
    const writerVersion = this.runningVersion();
    const nextIndex: SyncChunkIndex = {
      schemaVersion: SUPPORTED_SYNC_SCHEMA_VERSION,
      generation,
      chunks: chunks.length,
      bytes: payload.length,
      checksum: syncChecksumOf(payload),
      ...(writerVersion === null ? {} : { writerVersion }),
    };
    const entries: Record<string, unknown> = {};
    chunks.forEach((chunk, ordinal) => {
      entries[syncChunkKeyOf(key, generation, ordinal)] = chunk;
    });
    const indexKey = syncIndexKeyOf(key);
    const bytes =
      syncItemBytes(indexKey, nextIndex) +
      Object.entries(entries).reduce(
        (sum, [entryKey, entryValue]) =>
          sum + syncItemBytes(entryKey, entryValue),
        0,
      );
    return { entries, indexKey, nextIndex, bytes };
  }

  private static nextGenerationOf(
    snapshot: Record<string, unknown>,
    key: SyncableStorageKey,
    index: SyncChunkIndex | null,
  ): number {
    let highest = index?.generation ?? 0;
    for (const storedKey of Object.keys(snapshot)) {
      if (syncBaseKeyOf(storedKey) !== key) continue;
      const generation = syncChunkGenerationOf(storedKey);
      if (generation !== null && generation > highest) highest = generation;
    }
    return highest + 1;
  }

  private async landed(
    key: SyncableStorageKey,
    expected: SyncChunkIndex,
  ): Promise<boolean> {
    const snapshot = await this.snapshot();
    const index = ChunkedSyncStore.indexOf(snapshot, key);
    if (
      !index ||
      index.generation !== expected.generation ||
      index.checksum !== expected.checksum
    )
      return false;
    return ChunkedSyncStore.payloadOf(snapshot, key, index) !== null;
  }

  async writeItem(
    key: SyncableStorageKey,
    value: unknown,
  ): Promise<SyncWriteOutcome> {
    let bytes = 0;
    for (let attempt = 0; attempt < SYNC_WRITE_ATTEMPTS; attempt += 1) {
      const snapshot = await this.snapshot();
      const index = ChunkedSyncStore.indexOf(snapshot, key);
      const plan = await this.planOf(
        key,
        value,
        ChunkedSyncStore.nextGenerationOf(snapshot, key, index),
      );
      bytes = plan.bytes;
      if (this.newerThanThis(snapshot, key))
        return { ok: false, state: "update-required", bytes };
      const verdict = syncItemFits({
        compressedBytes: bytes,
        usedBytes: this.usedBytesOf(snapshot),
        currentBytes: this.storedBytesOf(snapshot, key),
      });
      if (!verdict.fits)
        return {
          ok: false,
          state: verdict.state as Exclude<SyncItemState, "synced">,
          bytes,
        };
      const peakItems =
        Object.keys(snapshot).length + Object.keys(plan.entries).length + 1;
      if (peakItems > SYNC_QUOTA_MAX_ITEMS)
        return { ok: false, state: "quota-exceeded", bytes };
      try {
        await this.area.set(plan.entries);
        for (const [entryKey, entryValue] of Object.entries(plan.entries))
          this.ledger.record(entryKey, entryValue);
        await this.area.set({ [plan.indexKey]: plan.nextIndex });
        this.ledger.record(plan.indexKey, plan.nextIndex);
      } catch (error: unknown) {
        return {
          ok: false,
          state: isSyncQuotaRejection(error) ? "quota-exceeded" : "pending",
          bytes,
        };
      }
      if (await this.landed(key, plan.nextIndex)) {
        await this.sweep();
        return { ok: true, bytes };
      }
    }
    return { ok: false, state: "pending", bytes };
  }

  async removeItem(key: SyncableStorageKey): Promise<void> {
    const snapshot = await this.snapshot();
    if (this.newerThanThis(snapshot, key)) return;
    await this.discard(key, snapshot);
  }

  async requiresUpdate(key: SyncableStorageKey): Promise<boolean> {
    return this.newerThanThis(await this.snapshot(), key);
  }

  async keysRequiringUpdate(): Promise<SyncableStorageKey[]> {
    const snapshot = await this.snapshot();
    return SYNCABLE_STORAGE_KEYS.filter((key) =>
      this.newerThanThis(snapshot, key),
    );
  }

  async removeRetired(): Promise<void> {
    const retired = Object.keys(await this.area.getAll()).filter(
      isRetiredSyncStoredKey,
    );
    if (retired.length > 0) await this.area.remove(retired);
  }

  async sweep(): Promise<void> {
    const snapshot = await this.snapshot();
    const stale = ChunkedSyncStore.staleKeysOf(snapshot);
    if (stale.length === 0) return;
    for (const storedKey of stale) this.ledger.forget(storedKey);
    try {
      await this.area.remove(stale);
    } catch {
      return;
    }
  }

  private usedBytesOf(snapshot: Record<string, unknown>): number {
    return Object.entries(snapshot).reduce(
      (sum, [storedKey, value]) => sum + syncItemBytes(storedKey, value),
      0,
    );
  }

  private storedBytesOf(
    snapshot: Record<string, unknown>,
    key: SyncableStorageKey,
  ): number {
    return Object.entries(snapshot)
      .filter(([storedKey]) => syncBaseKeyOf(storedKey) === key)
      .reduce(
        (sum, [storedKey, value]) => sum + syncItemBytes(storedKey, value),
        0,
      );
  }

  async usage(): Promise<{ usedBytes: number; storedKeys: string[] }> {
    const snapshot = await this.snapshot();
    return {
      usedBytes: this.usedBytesOf(snapshot),
      storedKeys: Object.keys(snapshot).filter(
        (storedKey) => syncBaseKeyOf(storedKey) !== null,
      ),
    };
  }

  async storedBytes(key: SyncableStorageKey): Promise<number> {
    return this.storedBytesOf(await this.snapshot(), key);
  }

  async measure(
    key: SyncableStorageKey,
    value: unknown,
  ): Promise<{ bytes: number; fits: boolean; state: SyncItemState }> {
    const snapshot = await this.snapshot();
    const { bytes } = await this.planOf(key, value, 1);
    const verdict = syncItemFits({
      compressedBytes: bytes,
      usedBytes: this.usedBytesOf(snapshot),
      currentBytes: this.storedBytesOf(snapshot, key),
    });
    return { bytes, ...verdict };
  }

  async isStored(key: SyncableStorageKey): Promise<boolean> {
    return ChunkedSyncStore.indexOf(await this.snapshot(), key) !== null;
  }
}
