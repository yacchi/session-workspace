import type { ProviderDiagnosticEvent } from "./provider-diagnostics";
import type { AwsSessionRecord } from "./session";

export type SessionStoreUnreadableReason =
  | "future-format"
  | "corrupt-snapshot"
  | "unknown-legacy";

export type SessionStoreMode =
  | "legacy"
  | "snapshot"
  | "last-good-fallback"
  | "unreadable";

export interface SnapshotHeadReport {
  present: boolean;
  slot: "a" | "b" | null;
  generation: number | null;
  commitNonce: string | null;
  checksum: string | null;
}

export interface SnapshotSurfaceReport {
  present: boolean;
  formatVersion: number | null;
  snapshotVersion: number | null;
  generation: number | null;
  commitNonce: string | null;
  checksumValid: boolean | null;
  entryCount: number | null;
  namedByHead: boolean;
}

export interface LegacyRegistryReport {
  present: boolean;
  schemaVersion: number | null;
  digest: string | null;
  frozen: boolean;
}

export interface SessionStoreSurfaces {
  head: SnapshotHeadReport;
  a: SnapshotSurfaceReport;
  b: SnapshotSurfaceReport;
  legacy: LegacyRegistryReport;
}

export interface SessionStoreInspection {
  mode: SessionStoreMode;
  unreadable: SessionStoreUnreadableReason | null;
  surfaces: SessionStoreSurfaces;
  records: ReadonlyArray<AwsSessionRecord>;
}

export interface SessionStoreInspectionPort {
  inspect(now?: number): Promise<SessionStoreInspection>;
}

export type ObservedMigrationDeferral =
  | { kind: "not-observed" }
  | { kind: "observed"; reason: string; at: number };

export const MIGRATION_DEFERRED_CODE = "SESSION_SNAPSHOT_MIGRATION_DEFERRED";

export type ObservedLegacyCleanup =
  | { kind: "not-observed" }
  | { kind: "retained-from-version"; version: string | null }
  | { kind: "eligible" }
  | { kind: "succeeded" }
  | { kind: "failed" };

export const LEGACY_CLEANUP_CODE = "SESSION_LEGACY_CLEANUP";

export type LegacyCleanupVerdict = Exclude<
  ObservedLegacyCleanup["kind"],
  "not-observed"
>;

const CLEANUP_KINDS: ReadonlyArray<LegacyCleanupVerdict> = [
  "retained-from-version",
  "eligible",
  "succeeded",
  "failed",
];

export const observedLegacyCleanup = (
  events: ReadonlyArray<ProviderDiagnosticEvent>,
): ObservedLegacyCleanup => {
  const found = [...events]
    .reverse()
    .find((event) => event.code === LEGACY_CLEANUP_CODE);
  if (!found) return { kind: "not-observed" };
  const detail = found.detail ?? "";
  const code = /(?:^|\s)code=(\S+)/.exec(detail)?.[1];
  const kind = CLEANUP_KINDS.find((name) => name === code);
  if (kind === undefined) return { kind: "not-observed" };
  if (kind !== "retained-from-version") return { kind };
  const version = /(?:^|\s)version=(\S+)/.exec(detail)?.[1] ?? null;
  return { kind, version };
};

export const observedMigrationDeferral = (
  events: ReadonlyArray<ProviderDiagnosticEvent>,
): ObservedMigrationDeferral => {
  const found = [...events]
    .reverse()
    .find((event) => event.code === MIGRATION_DEFERRED_CODE);
  if (!found) return { kind: "not-observed" };
  const reason = /(?:^|\s)code=(\S+)/.exec(found.detail ?? "");
  return { kind: "observed", reason: reason?.[1] ?? "unstated", at: found.at };
};

const ABSENT_SURFACE: SnapshotSurfaceReport = {
  present: false,
  formatVersion: null,
  snapshotVersion: null,
  generation: null,
  commitNonce: null,
  checksumValid: null,
  entryCount: null,
  namedByHead: false,
};

export const absentSessionStoreSurfaces = (): SessionStoreSurfaces => ({
  head: {
    present: false,
    slot: null,
    generation: null,
    commitNonce: null,
    checksum: null,
  },
  a: { ...ABSENT_SURFACE },
  b: { ...ABSENT_SURFACE },
  legacy: { present: false, schemaVersion: null, digest: null, frozen: false },
});
