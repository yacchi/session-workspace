import { hasExactKeys, keysOf } from "./exact-keys";
import { isLaterRelease } from "./extension-version";

export type StorageMode = "local" | "sync";

export const DEFAULT_STORAGE_MODE: StorageMode = "local";

const CHUNK_INDEX_KEYS = keysOf<SyncChunkIndex>({
  schemaVersion: "required",
  generation: "required",
  chunks: "required",
  bytes: "required",
  checksum: "required",
  writerVersion: "optional",
});
export const validateStorageMode = (value: unknown): value is StorageMode =>
  value === "local" || value === "sync";

export const SYNC_QUOTA_BYTES_PER_ITEM = 8192;
export const SYNC_QUOTA_TOTAL_BYTES = 102400;
export const SYNC_QUOTA_MAX_ITEMS = 512;

export const SYNC_CHUNK_KEY_RESERVE_BYTES = 292;
export const SYNC_CHUNK_PAYLOAD_BYTES =
  SYNC_QUOTA_BYTES_PER_ITEM - SYNC_CHUNK_KEY_RESERVE_BYTES;

export const SYNCABLE_STORAGE_KEYS = [
  "configuration.manualIni",
  "configuration.script",
] as const;

export const RETIRED_SYNC_STORAGE_KEYS = [
  "configuration.provider.settings",
  "settings.ui",
] as const;

export type SyncableStorageKey = (typeof SYNCABLE_STORAGE_KEYS)[number];

export type RetiredSyncStorageKey = (typeof RETIRED_SYNC_STORAGE_KEYS)[number];

export type ChunkedStorageKey = SyncableStorageKey | RetiredSyncStorageKey;

export const NEVER_SYNCED_STORAGE_KEYS = [
  "configuration.active",
  "configuration.provider.settings",
  "settings.ui",
  "configuration.script.source",
  "configuration.script.cache",
  "configuration.provider.auth",
  "configuration.provider.signedIn",
  "configuration.provider.identityCenter.clients",
  "configuration.provider.identityCenter.pending",
  "configuration.provider.identityCenter.approvalWindow",
  "configuration.provider.signInHistory",
  "configuration.provider.bootstrap",
  "configuration.provider.diagnostics",
  "configuration.provider.activation-diagnostics",
  "sessions.registry",
  "session.recovery",
  "session.renewalRuntime",
  "renewal.operations",
  "transitions.pending",
  "lifecycle.pending",
  "settings.approvalWindow",
  "organization.state",
  "settings.dismissedPortals",
  "settings.consoleDefaultsMigrated",
  "settings.configFileMigrated",
  "settings.configFileMigrationNeeded",
  "settings.retiredSyncImported",
] as const;

export const isSyncableStorageKey = (
  value: string,
): value is SyncableStorageKey =>
  (SYNCABLE_STORAGE_KEYS as readonly string[]).includes(value);

export interface TextCodec {
  encode(text: string): Promise<string>;
  decode(payload: string): Promise<string>;
}

export const SUPPORTED_SYNC_SCHEMA_VERSION = 1;

export const SYNC_MAX_CHUNKS_PER_ITEM = 64;

const LONGEST_WRITER_VERSION = "65535.65535.65535.65535";

export interface SyncChunkIndex {
  schemaVersion: typeof SUPPORTED_SYNC_SCHEMA_VERSION;
  generation: number;
  chunks: number;
  bytes: number;
  checksum: string;
  writerVersion?: string;
}

export const syncIndexKeyOf = (key: ChunkedStorageKey): string => `${key}#i`;

export const syncChunkKeyOf = (
  key: ChunkedStorageKey,
  generation: number,
  ordinal: number,
): string => `${key}#${generation}#${ordinal}`;

export const syncChunkKeysOf = (
  key: ChunkedStorageKey,
  index: SyncChunkIndex,
): string[] =>
  Array.from({ length: index.chunks }, (_unused, ordinal) =>
    syncChunkKeyOf(key, index.generation, ordinal),
  );

export const syncBaseKeyOf = (storedKey: string): SyncableStorageKey | null => {
  const base = storedKey.split("#")[0];
  return isSyncableStorageKey(base) ? base : null;
};

export const isRetiredSyncStoredKey = (storedKey: string): boolean => {
  const [base, ...rest] = storedKey.split("#");
  return (
    (RETIRED_SYNC_STORAGE_KEYS as readonly string[]).includes(base) &&
    ((rest.length === 1 && rest[0] === "i") || rest.length === 2)
  );
};

export const syncChunkGenerationOf = (storedKey: string): number | null => {
  const parts = storedKey.split("#");
  if (parts.length !== 3 || !isSyncableStorageKey(parts[0])) return null;
  const generation = Number(parts[1]);
  return Number.isSafeInteger(generation) && generation > 0 ? generation : null;
};

const validWriterVersion = (value: unknown): boolean =>
  value === undefined ||
  (typeof value === "string" &&
    value.length > 0 &&
    value.length <= LONGEST_WRITER_VERSION.length);

export const isNewerSyncChunkIndex = (value: unknown): boolean =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Number.isSafeInteger((value as { schemaVersion?: unknown }).schemaVersion) &&
  (value as { schemaVersion: number }).schemaVersion >
    SUPPORTED_SYNC_SCHEMA_VERSION;

export const validateSyncChunkIndex = (
  value: unknown,
): value is SyncChunkIndex =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  hasExactKeys(value as Record<string, unknown>, CHUNK_INDEX_KEYS) &&
  (value as SyncChunkIndex).schemaVersion === SUPPORTED_SYNC_SCHEMA_VERSION &&
  Number.isSafeInteger((value as SyncChunkIndex).generation) &&
  (value as SyncChunkIndex).generation > 0 &&
  Number.isSafeInteger((value as SyncChunkIndex).chunks) &&
  (value as SyncChunkIndex).chunks > 0 &&
  (value as SyncChunkIndex).chunks <= SYNC_MAX_CHUNKS_PER_ITEM &&
  validWriterVersion((value as SyncChunkIndex).writerVersion) &&
  Number.isSafeInteger((value as SyncChunkIndex).bytes) &&
  (value as SyncChunkIndex).bytes > 0 &&
  typeof (value as SyncChunkIndex).checksum === "string" &&
  /^[0-9a-f]{16}$/.test((value as SyncChunkIndex).checksum);

export const writtenByNewerVersion = (
  index: SyncChunkIndex,
  running: string | null,
): boolean =>
  index.writerVersion !== undefined &&
  isLaterRelease(index.writerVersion, running);

export const syncChecksumOf = (payload: string): string => {
  let low = 0x811c9dc5;
  let high = 0x01000193;
  for (let position = 0; position < payload.length; position += 1) {
    const code = payload.charCodeAt(position);
    low = Math.imul(low ^ code, 0x01000193) >>> 0;
    high = Math.imul(high ^ (code + position), 0x85ebca6b) >>> 0;
  }
  return low.toString(16).padStart(8, "0") + high.toString(16).padStart(8, "0");
};

export const splitSyncChunks = (
  payload: string,
  size: number = SYNC_CHUNK_PAYLOAD_BYTES,
): string[] => {
  if (size <= 0) throw new Error("SYNC_CHUNK_SIZE_INVALID");
  const chunks: string[] = [];
  for (let start = 0; start < payload.length; start += size)
    chunks.push(payload.slice(start, start + size));
  return chunks.length > 0 ? chunks : [""];
};

const utf8 = new TextEncoder();

export const syncItemBytes = (key: string, value: unknown): number =>
  utf8.encode(key).byteLength +
  utf8.encode(JSON.stringify(value ?? null)).byteLength;

const SYNC_INDEX_ITEM_RESERVE_BYTES = Math.max(
  ...SYNCABLE_STORAGE_KEYS.map((key) =>
    syncItemBytes(syncIndexKeyOf(key), {
      schemaVersion: SUPPORTED_SYNC_SCHEMA_VERSION,
      generation: Number.MAX_SAFE_INTEGER,
      chunks: SYNC_MAX_CHUNKS_PER_ITEM,
      bytes: SYNC_QUOTA_TOTAL_BYTES,
      checksum: "0".repeat(16),
      writerVersion: LONGEST_WRITER_VERSION,
    } satisfies SyncChunkIndex),
  ),
);

export const SYNC_TOTAL_BUDGET_BYTES =
  SYNC_QUOTA_TOTAL_BYTES -
  Math.ceil(SYNC_QUOTA_TOTAL_BYTES / SYNC_CHUNK_PAYLOAD_BYTES) *
    SYNC_CHUNK_KEY_RESERVE_BYTES -
  SYNCABLE_STORAGE_KEYS.length * SYNC_INDEX_ITEM_RESERVE_BYTES;

export type SyncItemState =
  | "synced"
  | "local-mode"
  | "pending"
  | "quota-exceeded"
  | "update-required"
  | "absent";

export const isHeldLocally = (state: SyncItemState): boolean =>
  state === "quota-exceeded" || state === "pending";

export const syncRefusalDiagnosticCode = (state: SyncItemState): string =>
  state === "quota-exceeded"
    ? "SYNC_QUOTA_EXCEEDED"
    : state === "update-required"
      ? "SYNC_UPDATE_REQUIRED"
      : "SYNC_WRITE_FAILED";

export interface SyncBudgetItem {
  key: SyncableStorageKey;
  compressedBytes: number;
  state: SyncItemState;
}

export interface SyncBudgetReport {
  mode: StorageMode;
  items: SyncBudgetItem[];
  usedBytes: number;
  totalBudgetBytes: number;
}

export const syncItemFits = (input: {
  compressedBytes: number;
  usedBytes: number;
  currentBytes: number;
}): { fits: boolean; state: SyncItemState } => {
  const settled = input.usedBytes - input.currentBytes + input.compressedBytes;
  const peak = input.usedBytes + input.compressedBytes;
  return settled > SYNC_TOTAL_BUDGET_BYTES || peak > SYNC_QUOTA_TOTAL_BYTES
    ? { fits: false, state: "quota-exceeded" }
    : { fits: true, state: "synced" };
};

export const isSyncQuotaRejection = (error: unknown): boolean => {
  const message = error instanceof Error ? error.message : String(error);
  return /quota/i.test(message) && !/MAX_WRITE_OPERATIONS/.test(message);
};
