import { hasExactKeys, keysOf } from "../domain/exact-keys";
import {
  createDiagnosticStateGate,
  type DiagnosticStateGate,
} from "../domain/diagnostic-state-gate";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import {
  isUserPrincipal,
  validateAwsSessionRecord,
  type AwsSessionRecord,
} from "../domain/session";
import {
  LEGACY_CLEANUP_CODE,
  type LegacyCleanupVerdict,
  type SessionStoreInspection,
  type SessionStoreMode,
  type SessionStoreUnreadableReason,
} from "../domain/session-store-report";
import {
  isLaterRelease,
  type ExtensionVersion,
} from "../domain/extension-version";
import {
  canonicalSnapshotJson,
  semanticSnapshotJson,
} from "./session-snapshot-codec";
import {
  describeSessionStore,
  LEGACY_SESSION_REGISTRY_KEY,
} from "./session-store-inspection";
import {
  isQuotaError,
  SessionSnapshotPlane,
  SNAPSHOT_COMMIT_FENCED,
  type SessionSnapshotHead,
  type SessionSnapshotPlaneOptions,
  type SnapshotPlaneRead,
  type SnapshotSlot,
} from "./session-snapshot-plane";
import type {
  SnapshotCommitAuthority,
  SnapshotMutation,
} from "./snapshot-commit-owner";
import {
  attemptArea,
  attemptCall,
  attemptReport,
  readArea,
  removeFromArea,
  type LocalOnlyArea,
} from "./storage-areas";

const STORAGE_KEY = LEGACY_SESSION_REGISTRY_KEY;
export const STALE_RETENTION_MS = 24 * 60 * 60 * 1000;
export const INACTIVE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
export const OVER_RETENTION_MS = STALE_RETENTION_MS;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

interface StoredRegistry {
  schemaVersion: 9;
  records: AwsSessionRecord[];
}

const STORED_REGISTRY_KEYS = keysOf<StoredRegistry>({
  schemaVersion: "required",
  records: "required",
});
const MAX_STORED_SESSION_RECORDS = 1000;
const validateRoot = (value: unknown): value is StoredRegistry =>
  plain(value) &&
  hasExactKeys(value, STORED_REGISTRY_KEYS) &&
  value.schemaVersion === 9 &&
  Array.isArray(value.records) &&
  value.records.length <= MAX_STORED_SESSION_RECORDS &&
  value.records.every(validateAwsSessionRecord) &&
  new Set(value.records.map((record) => record.identitySlotKey)).size ===
    value.records.length;

const withoutIdentityAge = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) => {
    if (!plain(item) || !plain(item.identity) || !("age" in item.identity))
      return item;
    const identity = { ...item.identity };
    delete identity.age;
    return { ...item, identity };
  });

const asSwitchOrigin = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) =>
    plain(item) && !("credentialOrigin" in item)
      ? { ...item, credentialOrigin: "switch" }
      : item,
  );

const withRecordConfidence = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) => {
    if (!plain(item)) return item;
    const named =
      typeof item.matchedProfileName === "string" &&
      item.matchedProfileName.length > 0;
    if (
      item.matchConfidence === "unknown" ||
      (item.matchConfidence === "confirmed" && named)
    )
      return item;
    const principal =
      plain(item.identity) && typeof item.identity.principal === "string"
        ? item.identity.principal
        : null;
    return {
      ...item,
      matchConfidence: "unknown",
      matchedProfileName: null,
      transitionId: null,
      confirmedAssumedAt: null,
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialOrigin: "switch",
      originalProvenance: isUserPrincipal(principal) ? "original" : "unknown",
    };
  });

const withoutOpenedFrom = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) => {
    if (!plain(item) || !("openedFromProfileName" in item)) return item;
    const next = { ...item };
    delete next.openedFromProfileName;
    return next;
  });

const withProvenance = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) => {
    if (!plain(item) || "originalProvenance" in item) return item;
    const principal =
      plain(item.identity) && typeof item.identity.principal === "string"
        ? item.identity.principal
        : null;
    return {
      ...item,
      originalProvenance:
        item.transitionId && item.matchConfidence === "confirmed"
          ? "managed_role"
          : isUserPrincipal(principal)
            ? "original"
            : "unknown",
    };
  });

const withActivationEpoch = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) =>
    plain(item) && !("activationEpoch" in item)
      ? { ...item, activationEpoch: 1 }
      : item,
  );

type SessionRecordDropReason =
  | "not-a-record"
  | "record-invalid"
  | "duplicate-slot"
  | "over-capacity";

interface DroppedSessionRecord {
  slot: string | null;
  reason: SessionRecordDropReason;
}

interface MigratedRegistry {
  root: StoredRegistry;
  dropped: DroppedSessionRecord[];
}

const salvage = (items: ReadonlyArray<unknown>): MigratedRegistry => {
  const records: AwsSessionRecord[] = [];
  const dropped: DroppedSessionRecord[] = [];
  const kept = new Set<string>();
  for (const item of items) {
    const slot =
      plain(item) && typeof item.identitySlotKey === "string"
        ? item.identitySlotKey
        : null;
    const drop = (reason: SessionRecordDropReason): void => {
      dropped.push({ slot, reason });
    };
    if (!plain(item)) drop("not-a-record");
    else if (!validateAwsSessionRecord(item)) drop("record-invalid");
    else if (kept.has(item.identitySlotKey)) drop("duplicate-slot");
    else if (records.length >= MAX_STORED_SESSION_RECORDS)
      drop("over-capacity");
    else {
      kept.add(item.identitySlotKey);
      records.push(item);
    }
  }
  return { root: { schemaVersion: 9, records }, dropped };
};

const withIncarnationClock = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) => {
    if (!plain(item)) return item;
    const time = (value: unknown): number | null =>
      Number.isSafeInteger(value) && (value as number) >= 0
        ? (value as number)
        : null;
    const first = time(item.firstObservedAt) ?? 0;
    return {
      sessionId: null,
      identityObservedAt: time(item.lastObservedAt) ?? first,
      incarnationAt:
        time(item.lastRefreshedAt) ?? time(item.confirmedAssumedAt) ?? first,
      credentialSourceActivationEpoch: null,
      ...item,
    };
  });

const withContinuityBoundary = (records: ReadonlyArray<unknown>): unknown[] =>
  records.map((item) =>
    plain(item) ? { pendingContinuityBoundary: null, ...item } : item,
  );

const withArrivalOrdinal = (records: ReadonlyArray<unknown>): unknown[] => {
  const observedAt = (item: unknown): number =>
    plain(item) &&
    Number.isSafeInteger(item.firstObservedAt) &&
    (item.firstObservedAt as number) >= 0
      ? (item.firstObservedAt as number)
      : 0;
  const slot = (item: unknown): string =>
    plain(item) && typeof item.identitySlotKey === "string"
      ? item.identitySlotKey
      : "";
  const ranked = new Map<number, number>();
  records
    .map((_item, index) => index)
    .sort(
      (left, right) =>
        observedAt(records[left]) - observedAt(records[right]) ||
        slot(records[left]).localeCompare(slot(records[right])) ||
        left - right,
    )
    .forEach((index, rank) => ranked.set(index, rank + 1));
  return records.map((item, index) =>
    plain(item) && !("arrivalOrdinal" in item)
      ? { ...item, arrivalOrdinal: ranked.get(index) as number }
      : item,
  );
};

const migrate = (value: unknown): MigratedRegistry | null => {
  if (!plain(value)) return null;
  const forward = (
    records: ReadonlyArray<unknown>,
    ...steps: Array<(items: ReadonlyArray<unknown>) => unknown[]>
  ): MigratedRegistry =>
    salvage(
      withArrivalOrdinal(
        withContinuityBoundary(
          steps.reduceRight<unknown[]>(
            (items, step) => step(items),
            [...records],
          ),
        ),
      ),
    );
  if (value.schemaVersion === 9 && Array.isArray(value.records))
    return salvage(value.records);
  if (
    (value.schemaVersion === 8 || value.schemaVersion === 7) &&
    Array.isArray(value.records)
  )
    return forward(value.records);
  if (value.schemaVersion === 6 && Array.isArray(value.records))
    return forward(value.records, withIncarnationClock);
  if (value.schemaVersion === 5 && Array.isArray(value.records))
    return forward(value.records, withIncarnationClock, withoutOpenedFrom);
  if (value.schemaVersion === 4 && Array.isArray(value.records))
    return forward(
      value.records,
      withIncarnationClock,
      withoutOpenedFrom,
      withRecordConfidence,
    );
  if (value.schemaVersion === 3 && Array.isArray(value.records))
    return forward(
      value.records,
      withIncarnationClock,
      withoutOpenedFrom,
      withRecordConfidence,
      asSwitchOrigin,
    );
  if (value.schemaVersion === 2 && Array.isArray(value.records))
    return forward(
      value.records,
      withIncarnationClock,
      withoutOpenedFrom,
      withRecordConfidence,
      asSwitchOrigin,
      withoutIdentityAge,
    );
  if (value.schemaVersion === 1 && Array.isArray(value.records))
    return forward(
      value.records,
      withIncarnationClock,
      withoutOpenedFrom,
      withRecordConfidence,
      asSwitchOrigin,
      withoutIdentityAge,
      withProvenance,
    );
  if (value.schemaVersion === 0 && Array.isArray(value.items))
    return forward(
      value.items,
      withIncarnationClock,
      withoutOpenedFrom,
      withRecordConfidence,
      asSwitchOrigin,
      withoutIdentityAge,
      withProvenance,
      withActivationEpoch,
    );
  return null;
};

const prune = (
  records: ReadonlyArray<AwsSessionRecord>,
  now: number,
): AwsSessionRecord[] =>
  records.flatMap((record) => {
    if (
      record.status === "inactive" &&
      record.lastDeactivatedAt !== null &&
      now - record.lastDeactivatedAt >= INACTIVE_RETENTION_MS
    ) {
      const staleAt = record.lastDeactivatedAt + INACTIVE_RETENTION_MS;
      if (now - staleAt >= STALE_RETENTION_MS) return [];
      return [{ ...record, status: "stale" as const, lastObservedAt: staleAt }];
    }
    if (
      record.status === "stale" &&
      now - record.lastObservedAt >= STALE_RETENTION_MS
    )
      return [];
    const overSince =
      record.status === "expired" && record.expiresAt !== null
        ? Math.max(record.expiresAt, record.firstObservedAt)
        : record.lastObservedAt;
    if (
      (record.status === "ended" || record.status === "expired") &&
      now - overSince >= OVER_RETENTION_MS
    )
      return [];
    return [record];
  });

interface LoadedRegistry {
  records: AwsSessionRecord[];
  outdated: boolean;
  head: SessionSnapshotHead | null;
  from: SnapshotSlot | null;
}

export const SESSION_SNAPSHOT_COMMIT_CODE = "SESSION_SNAPSHOT_COMMIT";

type SnapshotCommitCause = "cutover" | "records" | "repair";

const snapshotCommitCause = (
  taken: LoadedRegistry,
  records: ReadonlyArray<AwsSessionRecord>,
): SnapshotCommitCause | null =>
  taken.head === null
    ? "cutover"
    : semanticSnapshotJson(records) !== semanticSnapshotJson(taken.records)
      ? "records"
      : taken.outdated
        ? "repair"
        : null;

export const SESSION_REGISTRY_UNREADABLE = "SESSION_REGISTRY_UNREADABLE";

export class SessionRegistryUnreadable extends Error {
  readonly code = SESSION_REGISTRY_UNREADABLE;
  constructor(readonly reason: SessionStoreUnreadableReason) {
    super(SESSION_REGISTRY_UNREADABLE);
    this.name = "SessionRegistryUnreadable";
  }
}

export interface SessionRegistryReadPort {
  read(now?: number): Promise<AwsSessionRecord[]>;
}

export type SessionRegistryMutation = SnapshotMutation<AwsSessionRecord[]>;

export interface SessionRegistryRepository extends SessionRegistryReadPort {
  commit(
    mutate: SessionRegistryMutation,
    now?: number,
  ): Promise<AwsSessionRecord[]>;
}

export interface SessionRegistryReaderOptions
  extends SessionSnapshotPlaneOptions {
  readonly diagnostics?: ProviderDiagnosticsSink;
  readonly diagnosticStates?: DiagnosticStateGate;
}

type LegacyCleanupOperation =
  | "read"
  | "inspect"
  | "judge"
  | "version"
  | "remove"
  | "fault";

const legacyCleanupEvent = (
  code: LegacyCleanupVerdict,
  detail: {
    readonly version?: string | null;
    readonly operation?: LegacyCleanupOperation;
  } = {},
): ProviderDiagnosticEvent =>
  createProviderDiagnosticEvent({
    at: Date.now(),
    providerId: "session-registry",
    area: "storage",
    level: code === "failed" ? "error" : "info",
    code: LEGACY_CLEANUP_CODE,
    detail: {
      code,
      ...(detail.operation === undefined
        ? {}
        : { operation: detail.operation }),
      ...(detail.version === undefined || detail.version === null
        ? {}
        : { version: detail.version }),
    },
  });

export class ChromeStorageSessionRegistryReader
  implements SessionRegistryReadPort
{
  protected readonly plane: SessionSnapshotPlane;
  protected readonly diagnostics?: ProviderDiagnosticsSink;
  protected readonly diagnosticStates: DiagnosticStateGate;
  protected readonly currentExtensionVersion: () => ExtensionVersion | null;

  constructor(
    protected readonly area: LocalOnlyArea = chrome.storage.local,
    options: SessionRegistryReaderOptions = {},
  ) {
    this.diagnostics = options.diagnostics;
    this.diagnosticStates =
      options.diagnosticStates ?? createDiagnosticStateGate();
    this.currentExtensionVersion =
      options.currentExtensionVersion ?? (() => null);
    this.plane = new SessionSnapshotPlane(area, {
      ...options,
      currentExtensionVersion: () => this.versionForHead(),
    });
  }

  private versionForHead(): ExtensionVersion | null {
    const running = attemptCall(() => this.currentExtensionVersion());
    if (running.ok) return running.value;
    const event = legacyCleanupEvent("failed", { operation: "version" });
    if (this.cleanupChanged(event)) {
      this.report(event);
    }
    return null;
  }

  protected cleanupChanged(event: ProviderDiagnosticEvent): boolean {
    return this.diagnosticStates.changed(
      LEGACY_CLEANUP_CODE,
      event.detail ?? "",
    );
  }

  protected report(event: ProviderDiagnosticEvent): void {
    attemptReport(() => this.diagnostics?.append(event));
  }

  async read(now = Date.now()): Promise<AwsSessionRecord[]> {
    return clone((await this.load(now)).records);
  }

  async inspect(now = Date.now()): Promise<SessionStoreInspection> {
    const loaded = await this.load(now, false)
      .then((value) => ({ value, unreadable: null }))
      .catch((error: unknown) => {
        if (error instanceof SessionRegistryUnreadable)
          return { value: null, unreadable: error.reason };
        throw error;
      });
    const surfaces = await describeSessionStore(this.area);
    const mode: SessionStoreMode =
      loaded.value === null
        ? "unreadable"
        : loaded.value.head === null
          ? "legacy"
          : loaded.value.from === loaded.value.head.slot
            ? "snapshot"
            : "last-good-fallback";
    return {
      mode,
      unreadable: loaded.unreadable,
      surfaces,
      records: loaded.value === null ? [] : clone(loaded.value.records),
    };
  }

  protected async load(now: number, report = true): Promise<LoadedRegistry> {
    const surface = await this.plane.read();
    if (surface.kind === "future")
      throw new SessionRegistryUnreadable("future-format");
    if (surface.kind === "unreadable")
      throw new SessionRegistryUnreadable("corrupt-snapshot");
    if (surface.kind === "records") {
      const records = prune(surface.records, now);
      return {
        records,
        outdated:
          JSON.stringify(records) !== JSON.stringify(surface.records) ||
          surface.from !== surface.head.slot,
        head: surface.head,
        from: surface.from,
      };
    }

    const raw = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
    if (raw === undefined)
      return {
        records: [],
        outdated: false,
        head: null,
        from: null,
      };
    const migrated = migrate(clone(raw));
    if (!migrated) throw new SessionRegistryUnreadable("unknown-legacy");
    const { root, dropped } = migrated;
    if (report) this.reportDropped(dropped);
    const records = prune(root.records, now);
    return {
      records,
      outdated: true,
      head: null,
      from: null,
    };
  }

  protected reportDropped(dropped: ReadonlyArray<DroppedSessionRecord>): void {
    for (const item of dropped)
      this.report(
        createProviderDiagnosticEvent({
          at: Date.now(),
          providerId: "session-registry",
          area: "storage",
          level: "error",
          code: "SESSION_REGISTRY_RECORD_DROPPED",
          detail: {
            code: item.reason,
            ...(item.slot === null ? {} : { slot: item.slot }),
          },
        }),
      );
  }
}

export type LegacyCleanupEligibility =
  | { readonly eligible: true }
  | { readonly eligible: false; readonly migratedAtVersion: string | null };

export const legacyCleanupEligibility = (
  surface: SnapshotPlaneRead,
  running: ExtensionVersion | null,
): LegacyCleanupEligibility => {
  const confirmed =
    surface.kind === "records" && surface.from === surface.head.slot
      ? surface.head
      : null;
  const migratedAtVersion = confirmed?.migratedAtVersion ?? null;
  return confirmed !== null && isLaterRelease(running, migratedAtVersion)
    ? { eligible: true }
    : { eligible: false, migratedAtVersion };
};

export const SESSION_REGISTRY_NOT_EXTENSIBLE =
  "SESSION_REGISTRY_NOT_EXTENSIBLE";

export class ChromeStorageSessionRegistryRepository
  extends ChromeStorageSessionRegistryReader
  implements SessionRegistryRepository
{
  constructor(
    private readonly commits: SnapshotCommitAuthority,
    area: LocalOnlyArea = chrome.storage.local,
    options: SessionRegistryReaderOptions = {},
  ) {
    super(area, options);
    if (new.target !== ChromeStorageSessionRegistryRepository)
      throw new Error(SESSION_REGISTRY_NOT_EXTENSIBLE);
  }

  async read(now = Date.now()): Promise<AwsSessionRecord[]> {
    const loaded = await this.load(now);
    if (!loaded.outdated) return clone(loaded.records);
    try {
      return clone(await this.commit((current) => current, now));
    } catch (error) {
      if (error instanceof SessionRegistryUnreadable) throw error;
      return [];
    }
  }

  commit(
    mutate: SessionRegistryMutation,
    now = Date.now(),
  ): Promise<AwsSessionRecord[]> {
    let taken: LoadedRegistry;
    return this.commits.commit<AwsSessionRecord[]>({
      key: STORAGE_KEY,
      load: async () => {
        taken = await this.load(now, false);
        return taken.records;
      },
      apply: mutate,
      store: async (records) => {
        const cause = snapshotCommitCause(taken, records);
        if (cause === null)
          return this.sweepLegacy().catch(() => this.reportCleanupFault());
        const root = clone({
          schemaVersion: 9 as const,
          records: [...records],
        });
        if (!validateRoot(root)) throw new Error("SESSION_REGISTRY_INVALID");
        this.reportCommit(cause, canonicalSnapshotJson(records).length);
        if (taken.head !== null) {
          await this.plane.commit({
            records,
            head: taken.head,
            from: taken.from,
          });
          await this.sweepLegacy().catch(() => this.reportCleanupFault());
          return;
        }
        await this.area.set({ [STORAGE_KEY]: root });
        await this.cutOver(taken, root, records);
      },
    });
  }

  private reportCommit(cause: SnapshotCommitCause, bytes: number): void {
    this.report(
      createProviderDiagnosticEvent({
        at: Date.now(),
        providerId: "session-registry",
        area: "storage",
        level: "info",
        code: SESSION_SNAPSHOT_COMMIT_CODE,
        detail: { code: cause, bytes },
      }),
    );
  }

  private async cutOver(
    taken: LoadedRegistry,
    root: StoredRegistry,
    records: ReadonlyArray<AwsSessionRecord>,
  ): Promise<void> {
    try {
      await this.plane.commit({
        records,
        head: taken.head,
        from: taken.from,
        fence: async () =>
          canonicalSnapshotJson(
            (await this.area.get(STORAGE_KEY))[STORAGE_KEY],
          ) === canonicalSnapshotJson(root),
      });
    } catch (error) {
      this.reportDeferred(error);
    }
  }

  private async sweepLegacy(): Promise<void> {
    const legacy = await readArea(this.area, STORAGE_KEY);
    if (!legacy.ok) return this.reportCleanup("failed", { operation: "read" });
    if (legacy.value === undefined) return;

    const surface = await attemptArea(this.plane.read());
    if (!surface.ok)
      return this.reportCleanup("failed", { operation: "inspect" });

    const running = attemptCall(() => this.currentExtensionVersion());
    if (!running.ok)
      return this.reportCleanup("failed", { operation: "judge" });

    const verdict = legacyCleanupEligibility(surface.value, running.value);
    if (!verdict.eligible)
      return this.reportCleanup("retained-from-version", {
        version: verdict.migratedAtVersion,
      });

    this.reportCleanup("eligible");
    const removal = await removeFromArea(this.area, STORAGE_KEY);
    if (!removal.ok)
      return this.reportCleanup("failed", { operation: "remove" });
    this.reportCleanup("succeeded");
  }

  private reportCleanup(
    code: LegacyCleanupVerdict,
    detail: {
      readonly version?: string | null;
      readonly operation?: LegacyCleanupOperation;
    } = {},
  ): void {
    const event = legacyCleanupEvent(code, detail);
    if (!this.cleanupChanged(event)) {
      return;
    }
    void this.diagnostics?.append(event).catch(() => undefined);
  }

  private reportCleanupFault(): void {
    try {
      this.reportCleanup("failed", { operation: "fault" });
    } catch (error) {
      void error;
    }
  }

  private reportDeferred(error: unknown): void {
    this.report(
      createProviderDiagnosticEvent({
        at: Date.now(),
        providerId: "session-registry",
        area: "storage",
        level: "info",
        code: "SESSION_SNAPSHOT_MIGRATION_DEFERRED",
        detail: {
          code: isQuotaError(error)
            ? "quota"
            : error instanceof Error && error.message === SNAPSHOT_COMMIT_FENCED
              ? "legacy-changed"
              : "write-failed",
        },
      }),
    );
  }
}
