import {
  absentSessionStoreSurfaces,
  type LegacyRegistryReport,
  type SessionStoreSurfaces,
  type SnapshotHeadReport,
  type SnapshotSurfaceReport,
} from "../domain/session-store-report";
import {
  decodeSessionSnapshot,
  isCanonicalJson,
  snapshotChecksum,
} from "./session-snapshot-codec";
import {
  headNamesFrame,
  readSnapshotFrame,
  readSnapshotHead,
  SNAPSHOT_HEAD_KEY,
  SNAPSHOT_SLOT_KEYS,
  type SessionSnapshotHead,
  type SnapshotSlot,
} from "./session-snapshot-plane";
import type { LocalOnlyArea } from "./storage-areas";

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const number = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const string = (value: unknown): string | null =>
  typeof value === "string" ? value : null;

const describeSurface = (
  raw: unknown,
  head: SessionSnapshotHead | null,
  slot: SnapshotSlot,
): SnapshotSurfaceReport => {
  if (raw === undefined) return absentSessionStoreSurfaces()[slot];
  const snapshot = plain(raw) && plain(raw.snapshot) ? raw.snapshot : null;
  const frame = readSnapshotFrame(raw);
  const decoded = frame ? decodeSessionSnapshot(frame.snapshot) : null;
  return {
    present: true,
    formatVersion: plain(raw) ? number(raw.formatVersion) : null,
    snapshotVersion: snapshot ? number(snapshot.snapshotVersion) : null,
    generation: plain(raw) ? number(raw.generation) : null,
    commitNonce: plain(raw) ? string(raw.commitNonce) : null,
    checksumValid:
      decoded === null
        ? null
        : decoded.readable
          ? true
          : decoded.reason === "unknown-version"
            ? null
            : decoded.reason === "checksum-mismatch"
              ? false
              : null,
    entryCount:
      snapshot && Array.isArray(snapshot.entries)
        ? snapshot.entries.length
        : null,
    namedByHead:
      head !== null && head.slot === slot && frame !== null
        ? headNamesFrame(head, frame)
        : false,
  };
};

const describeHead = (raw: unknown): SnapshotHeadReport => {
  if (raw === undefined) return absentSessionStoreSurfaces().head;
  const head = readSnapshotHead(raw);
  return {
    present: true,
    slot: head?.slot ?? null,
    generation: plain(raw) ? number(raw.generation) : null,
    commitNonce: plain(raw) ? string(raw.commitNonce) : null,
    checksum: plain(raw) ? string(raw.checksum) : null,
  };
};

const describeLegacy = (
  raw: unknown,
  frozen: boolean,
): LegacyRegistryReport => ({
  present: raw !== undefined,
  schemaVersion: plain(raw) ? number(raw.schemaVersion) : null,
  digest:
    raw !== undefined && isCanonicalJson(raw) ? snapshotChecksum(raw) : null,
  frozen,
});

export const LEGACY_SESSION_REGISTRY_KEY = "sessions.registry";

export const describeSessionStore = async (
  area: LocalOnlyArea,
): Promise<SessionStoreSurfaces> => {
  const rawHead = (await area.get(SNAPSHOT_HEAD_KEY))[SNAPSHOT_HEAD_KEY];
  const head = readSnapshotHead(rawHead);
  const rawA = (await area.get(SNAPSHOT_SLOT_KEYS.a))[SNAPSHOT_SLOT_KEYS.a];
  const rawB = (await area.get(SNAPSHOT_SLOT_KEYS.b))[SNAPSHOT_SLOT_KEYS.b];
  const rawLegacy = (await area.get(LEGACY_SESSION_REGISTRY_KEY))[
    LEGACY_SESSION_REGISTRY_KEY
  ];
  return {
    head: describeHead(rawHead),
    a: describeSurface(rawA, head, "a"),
    b: describeSurface(rawB, head, "b"),
    legacy: describeLegacy(rawLegacy, rawHead !== undefined),
  };
};
