import type { ActiveConfiguration } from "../application/configuration-service";
import {
  identifiedProfileName,
  instanceSourceRef,
  isIdentitySlotKey,
  isSessionInstanceRef,
  isSessionSourceRef,
  legacySlotSourceRef,
  sameSessionInstance,
  sessionBindingMismatch,
  sessionInstanceRef,
  sourceInstanceOf,
  sourceInstanceRefOf,
  sourceSlotKeyOf,
  type AwsSessionRecord,
  type IdentitySlotKey,
  type InstanceSourceRef,
  type SessionInstanceRef,
  type SessionSourceRef,
} from "./session";
import { transitionEvidenceOf } from "./session-projection";
import { isSupportedOfficialRoleLinkUrl } from "./aws-url";
import { hasExactKeys, keysOf, membersOf } from "./exact-keys";

export const RENEWAL_SCHEMA_VERSION = 3 as const;
export const RENEWAL_ALARM_PREFIX = "arw-renewal:";
export const ASSUMED_CHAINED_SESSION_MS = 60 * 60 * 1000;

export type RenewalScheduleSource =
  | "exact-expiry"
  | "chained-timer"
  | "reissue";
export interface RenewalScheduleDecision {
  kind: "schedule";
  source: RenewalScheduleSource;
  fireAt: number;
  expiresAt: number | null;
}
export const NO_SCHEDULE_REASONS = membersOf<
  | "not-enabled"
  | "not-active"
  | "unknown-expiry"
  | "past-expiry"
  | "profile-mismatch"
  | "source-unavailable"
>({
  "not-enabled": true,
  "not-active": true,
  "unknown-expiry": true,
  "past-expiry": true,
  "profile-mismatch": true,
  "source-unavailable": true,
});
export interface RenewalScheduleNone {
  kind: "none";
  reason: (typeof NO_SCHEDULE_REASONS)[number];
}

export interface RenewalRuntimeEntry {
  schemaVersion: typeof RENEWAL_SCHEMA_VERSION;
  alarmName: string;
  configurationRevision: number;
  profileName: string;
  generation: number;
  target: SessionInstanceRef;
  sourceInstance: SessionSourceRef | null;
  targetTabIds: number[];
  scheduledAt: number;
  expiresAt: number | null;
  source: RenewalScheduleSource;
}
export interface RenewalRuntimeState {
  schemaVersion: typeof RENEWAL_SCHEMA_VERSION;
  paused: boolean;
  entries: RenewalRuntimeEntry[];
  refusals: RenewalRefusal[];
  unscheduled: RenewalUnscheduled[];
  lastFiredAt: RenewalLastFired[];
  lastUsedAt?: RenewalLastUsed[];
}
export interface RenewalLastFired {
  targetIdentitySlotKey: IdentitySlotKey;
  at: number;
}
export interface RenewalLastUsed {
  target: SessionInstanceRef;
  at: number;
}
export const usedSinceLastRenewal = (
  lastUsedAt: number | null,
  lastFiredAt: number | null,
  confirmedAssumedAt: number | null,
): boolean => {
  const used = lastUsedAt ?? confirmedAssumedAt;
  if (used === null || lastFiredAt === null) return true;
  return used > lastFiredAt;
};

export interface RenewalUnscheduled {
  target: SessionInstanceRef;
  profileName: string;
  reason: RenewalScheduleNone["reason"];
}
export const alreadyReportedUnscheduled = (
  previous: ReadonlyArray<RenewalUnscheduled>,
  current: RenewalUnscheduled,
): boolean =>
  previous.some(
    (item) =>
      sameSessionInstance(item.target, current.target) &&
      item.profileName === current.profileName &&
      item.reason === current.reason,
  );

export const LATCHING_REFUSAL_REASONS = [
  "source-unavailable",
  "signin-incompatible",
  "renewal-ineffective",
] as const;
export interface RenewalRefusal {
  target: SessionInstanceRef;
  generation: number;
  configurationRevision: number;
  reason: (typeof LATCHING_REFUSAL_REASONS)[number];
}
export const isLatchingRefusal = (
  reason: string,
): reason is RenewalRefusal["reason"] =>
  (LATCHING_REFUSAL_REASONS as readonly string[]).includes(reason);
export const refusesRenewal = (
  refusals: ReadonlyArray<RenewalRefusal>,
  entry: Pick<
    RenewalRuntimeEntry,
    "target" | "generation" | "configurationRevision"
  >,
): boolean =>
  refusals.some((refusal) => sessionBindingMismatch(refusal, entry) === null);

export const RENEWAL_OPERATION_SCHEMA_VERSION = 4 as const;
export const MAX_RENEWAL_ATTENTION_RECORDS = 20;
export const MAX_RENEWAL_OPERATIONS = 100;
export const MAX_RENEWAL_REFUSALS = 200;
export type RenewalAttentionReason =
  | "capacity-full"
  | "capacity-unknown"
  | "source-unavailable"
  | "context-changed"
  | "signin-incompatible"
  | "reauth-required"
  | "authorization-rejected"
  | "confirmation-timeout"
  | "target-unconfirmed";
export interface RenewalOperation {
  schemaVersion: typeof RENEWAL_OPERATION_SCHEMA_VERSION;
  operationId: string;
  runtimeEntry: RenewalRuntimeEntry;
  temporaryTabId: number;
  signinUrl: string;
  issuedAt: number;
  expiresAt: number;
  submittedAt: number | null;
}
export type RenewalAttentionSubject =
  | { kind: "instance"; ref: SessionInstanceRef }
  | { kind: "legacy-slot"; identitySlotKey: IdentitySlotKey };
export const attentionInstanceRefOf = (
  subject: RenewalAttentionSubject,
): SessionInstanceRef | null =>
  subject.kind === "instance" ? subject.ref : null;
export interface RenewalAttentionRecord {
  schemaVersion: typeof RENEWAL_OPERATION_SCHEMA_VERSION;
  profileName: string;
  subject: RenewalAttentionSubject;
  reason: RenewalAttentionReason;
  recordedAt: number;
}
export const renewalAttentionRecord = (input: {
  profileName: string;
  target: SessionInstanceRef;
  reason: RenewalAttentionReason;
  recordedAt: number;
}): RenewalAttentionRecord => ({
  schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
  profileName: input.profileName,
  subject: { kind: "instance", ref: input.target },
  reason: input.reason,
  recordedAt: input.recordedAt,
});
export interface RenewalOperationState {
  schemaVersion: typeof RENEWAL_OPERATION_SCHEMA_VERSION;
  operations: RenewalOperation[];
  attention: RenewalAttentionRecord[];
}

const operationId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,100}$/.test(value);
const validateRenewalOperation = (v: unknown): v is RenewalOperation =>
  plain(v) &&
  hasExactKeys(v, OPERATION_KEYS) &&
  v.schemaVersion === RENEWAL_OPERATION_SCHEMA_VERSION &&
  operationId(v.operationId) &&
  validateRenewalRuntimeEntry(v.runtimeEntry) &&
  integer(v.temporaryTabId, true) &&
  typeof v.signinUrl === "string" &&
  isSupportedOfficialRoleLinkUrl(v.signinUrl) &&
  integer(v.issuedAt, true) &&
  integer(v.expiresAt, true) &&
  (v.expiresAt as number) > (v.issuedAt as number) &&
  (v.expiresAt as number) - (v.issuedAt as number) <= 60_000 &&
  (v.submittedAt === null ||
    (integer(v.submittedAt, true) &&
      (v.submittedAt as number) >= (v.issuedAt as number) &&
      (v.submittedAt as number) <= (v.expiresAt as number)));
const attentionReasons = new Set<RenewalAttentionReason>([
  "capacity-full",
  "capacity-unknown",
  "source-unavailable",
  "context-changed",
  "signin-incompatible",
  "reauth-required",
  "authorization-rejected",
  "confirmation-timeout",
  "target-unconfirmed",
]);
export const validateRenewalOperationState = (
  value: unknown,
): value is RenewalOperationState => {
  if (
    !plain(value) ||
    !hasExactKeys(value, OPERATION_STATE_KEYS) ||
    value.schemaVersion !== RENEWAL_OPERATION_SCHEMA_VERSION ||
    !Array.isArray(value.operations) ||
    value.operations.length > MAX_RENEWAL_OPERATIONS ||
    !Array.isArray(value.attention) ||
    value.attention.length > MAX_RENEWAL_ATTENTION_RECORDS
  )
    return false;
  const operationsValid = value.operations.every(validateRenewalOperation);
  const attentionValid = value.attention.every(validateRenewalAttentionRecord);
  return (
    operationsValid &&
    attentionValid &&
    new Set(
      value.operations.map((item) => (item as RenewalOperation).operationId),
    ).size === value.operations.length &&
    new Set(
      value.operations.map((item) => (item as RenewalOperation).temporaryTabId),
    ).size === value.operations.length &&
    new Set(
      value.operations.map(
        (item) =>
          (item as RenewalOperation).runtimeEntry.target.identitySlotKey,
      ),
    ).size === value.operations.length
  );
};
export const emptyRenewalOperationState = (): RenewalOperationState =>
  renewalOperationStateOf([], []);

export const renewalOperationStateOf = (
  operations: ReadonlyArray<RenewalOperation>,
  attention: ReadonlyArray<RenewalAttentionRecord>,
): RenewalOperationState => {
  const kept: RenewalOperation[] = [];
  const ids = new Set<string>();
  const tabs = new Set<number>();
  const slots = new Set<IdentitySlotKey>();
  for (const operation of operations) {
    if (kept.length >= MAX_RENEWAL_OPERATIONS) break;
    const slot = operation.runtimeEntry.target.identitySlotKey;
    if (
      ids.has(operation.operationId) ||
      tabs.has(operation.temporaryTabId) ||
      slots.has(slot)
    )
      continue;
    ids.add(operation.operationId);
    tabs.add(operation.temporaryTabId);
    slots.add(slot);
    kept.push(operation);
  }
  return {
    schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
    operations: kept,
    attention: attention.slice(-MAX_RENEWAL_ATTENTION_RECORDS),
  };
};

const forwardedAttentionRecord = (
  v: unknown,
): RenewalAttentionRecord | null => {
  if (!plain(v)) return null;
  const { target, targetIdentitySlotKey, ...rest } = v;
  const subject =
    v.schemaVersion === 1 || v.schemaVersion === 2
      ? isIdentitySlotKey(targetIdentitySlotKey)
        ? {
            kind: "legacy-slot" as const,
            identitySlotKey: targetIdentitySlotKey,
          }
        : null
      : v.schemaVersion === 3
        ? isSessionInstanceRef(target)
          ? { kind: "instance" as const, ref: target }
          : null
        : v.schemaVersion === RENEWAL_OPERATION_SCHEMA_VERSION
          ? v.subject
          : null;
  if (subject === null || subject === undefined) return null;
  const record = {
    ...rest,
    subject,
    schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
  };
  return validateRenewalAttentionRecord(record) ? record : null;
};

export const migrateRenewalOperationState = (
  v: unknown,
  dropped: RenewalRowDropped = noRowDrops,
): RenewalOperationState | null => {
  if (validateRenewalOperationState(v)) return v;
  if (!plain(v)) return null;
  if (
    v.schemaVersion !== 1 &&
    v.schemaVersion !== 2 &&
    v.schemaVersion !== 3 &&
    v.schemaVersion !== RENEWAL_OPERATION_SCHEMA_VERSION
  )
    return null;
  const state = renewalOperationStateOf(
    v.schemaVersion === RENEWAL_OPERATION_SCHEMA_VERSION
      ? salvaged(
          v.operations,
          (item) => (validateRenewalOperation(item) ? item : null),
          "operation",
          dropped,
        )
      : [],
    salvaged(v.attention, forwardedAttentionRecord, "attention", dropped),
  );
  return validateRenewalOperationState(state) ? state : null;
};

const plain = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);
const integer = (v: unknown, positive = false): v is number =>
  Number.isSafeInteger(v) &&
  (positive ? (v as number) > 0 : (v as number) >= 0);
const RUNTIME_ENTRY_KEYS = keysOf<RenewalRuntimeEntry>({
  schemaVersion: "required",
  alarmName: "required",
  configurationRevision: "required",
  profileName: "required",
  generation: "required",
  target: "required",
  sourceInstance: "required",
  targetTabIds: "required",
  scheduledAt: "required",
  expiresAt: "required",
  source: "required",
});
const RUNTIME_STATE_KEYS = keysOf<RenewalRuntimeState>({
  schemaVersion: "required",
  paused: "required",
  entries: "required",
  refusals: "required",
  unscheduled: "required",
  lastFiredAt: "required",
  lastUsedAt: "optional",
});
const LAST_FIRED_KEYS = keysOf<RenewalLastFired>({
  targetIdentitySlotKey: "required",
  at: "required",
});
const LAST_USED_KEYS = keysOf<RenewalLastUsed>({
  target: "required",
  at: "required",
});
const UNSCHEDULED_KEYS = keysOf<RenewalUnscheduled>({
  target: "required",
  profileName: "required",
  reason: "required",
});
const REFUSAL_KEYS = keysOf<RenewalRefusal>({
  target: "required",
  generation: "required",
  configurationRevision: "required",
  reason: "required",
});
const OPERATION_STATE_KEYS = keysOf<RenewalOperationState>({
  schemaVersion: "required",
  operations: "required",
  attention: "required",
});
const OPERATION_KEYS = keysOf<RenewalOperation>({
  schemaVersion: "required",
  operationId: "required",
  runtimeEntry: "required",
  temporaryTabId: "required",
  signinUrl: "required",
  issuedAt: "required",
  expiresAt: "required",
  submittedAt: "required",
});
const ATTENTION_KEYS = keysOf<RenewalAttentionRecord>({
  schemaVersion: "required",
  profileName: "required",
  subject: "required",
  reason: "required",
  recordedAt: "required",
});
const INSTANCE_SUBJECT_KEYS = keysOf<
  Extract<RenewalAttentionSubject, { kind: "instance" }>
>({ kind: "required", ref: "required" });
const LEGACY_SLOT_SUBJECT_KEYS = keysOf<
  Extract<RenewalAttentionSubject, { kind: "legacy-slot" }>
>({ kind: "required", identitySlotKey: "required" });
const isRenewalAttentionSubject = (
  v: unknown,
): v is RenewalAttentionSubject => {
  if (!plain(v)) return false;
  if (v.kind === "instance")
    return (
      hasExactKeys(v, INSTANCE_SUBJECT_KEYS) && isSessionInstanceRef(v.ref)
    );
  if (v.kind === "legacy-slot")
    return (
      hasExactKeys(v, LEGACY_SLOT_SUBJECT_KEYS) &&
      isIdentitySlotKey(v.identitySlotKey)
    );
  return false;
};
const validateRenewalAttentionRecord = (
  v: unknown,
): v is RenewalAttentionRecord =>
  plain(v) &&
  hasExactKeys(v, ATTENTION_KEYS) &&
  v.schemaVersion === RENEWAL_OPERATION_SCHEMA_VERSION &&
  typeof v.profileName === "string" &&
  v.profileName.length > 0 &&
  v.profileName.length <= 120 &&
  isRenewalAttentionSubject(v.subject) &&
  attentionReasons.has(v.reason as RenewalAttentionReason) &&
  integer(v.recordedAt, true);

export const renewalAlarmName = (target: IdentitySlotKey): string =>
  `${RENEWAL_ALARM_PREFIX}${target}`;

export const validateRenewalRuntimeEntry = (
  v: unknown,
): v is RenewalRuntimeEntry => {
  if (!plain(v) || !hasExactKeys(v, RUNTIME_ENTRY_KEYS)) return false;
  return (
    v.schemaVersion === RENEWAL_SCHEMA_VERSION &&
    isSessionInstanceRef(v.target) &&
    typeof v.alarmName === "string" &&
    v.alarmName === renewalAlarmName(v.target.identitySlotKey) &&
    integer(v.configurationRevision, true) &&
    typeof v.profileName === "string" &&
    v.profileName.length > 0 &&
    v.profileName.length <= 120 &&
    integer(v.generation, true) &&
    (v.sourceInstance === null || isSessionSourceRef(v.sourceInstance)) &&
    Array.isArray(v.targetTabIds) &&
    (v.targetTabIds.length > 0 || v.source === "reissue") &&
    v.targetTabIds.length <= 1000 &&
    v.targetTabIds.every((id) => integer(id)) &&
    new Set(v.targetTabIds).size === v.targetTabIds.length &&
    integer(v.scheduledAt) &&
    (v.expiresAt === null || integer(v.expiresAt)) &&
    (v.source === "exact-expiry" ||
      v.source === "chained-timer" ||
      v.source === "reissue")
  );
};

export const validateRenewalRuntimeState = (
  v: unknown,
): v is RenewalRuntimeState =>
  plain(v) &&
  hasExactKeys(v, RUNTIME_STATE_KEYS) &&
  v.schemaVersion === RENEWAL_SCHEMA_VERSION &&
  typeof v.paused === "boolean" &&
  Array.isArray(v.entries) &&
  v.entries.length <= 1000 &&
  v.entries.every(validateRenewalRuntimeEntry) &&
  new Set(v.entries.map((entry) => entry.alarmName)).size ===
    v.entries.length &&
  Array.isArray(v.refusals) &&
  v.refusals.length <= 1000 &&
  v.refusals.every(validateRenewalRefusal) &&
  Array.isArray(v.unscheduled) &&
  v.unscheduled.length <= 1000 &&
  v.unscheduled.every(validateRenewalUnscheduled) &&
  Array.isArray(v.lastFiredAt) &&
  v.lastFiredAt.length <= 1000 &&
  v.lastFiredAt.every(validateRenewalLastFired) &&
  (v.lastUsedAt === undefined ||
    (Array.isArray(v.lastUsedAt) &&
      v.lastUsedAt.length <= 1000 &&
      v.lastUsedAt.every(validateRenewalLastUsed)));

const validateRenewalLastFired = (v: unknown): v is RenewalLastFired =>
  plain(v) &&
  hasExactKeys(v, LAST_FIRED_KEYS) &&
  isIdentitySlotKey(v.targetIdentitySlotKey) &&
  Number.isSafeInteger(v.at) &&
  (v.at as number) > 0;

const validateRenewalLastUsed = (v: unknown): v is RenewalLastUsed =>
  plain(v) &&
  hasExactKeys(v, LAST_USED_KEYS) &&
  isSessionInstanceRef(v.target) &&
  Number.isSafeInteger(v.at) &&
  (v.at as number) > 0;

const validateRenewalUnscheduled = (v: unknown): v is RenewalUnscheduled =>
  plain(v) &&
  hasExactKeys(v, UNSCHEDULED_KEYS) &&
  isSessionInstanceRef(v.target) &&
  typeof v.profileName === "string" &&
  v.profileName.length > 0 &&
  typeof v.reason === "string" &&
  (NO_SCHEDULE_REASONS as readonly string[]).includes(v.reason);

const validateRenewalRefusal = (v: unknown): v is RenewalRefusal =>
  plain(v) &&
  hasExactKeys(v, REFUSAL_KEYS) &&
  isSessionInstanceRef(v.target) &&
  Number.isSafeInteger(v.generation) &&
  (v.generation as number) > 0 &&
  Number.isSafeInteger(v.configurationRevision) &&
  (v.configurationRevision as number) > 0 &&
  typeof v.reason === "string" &&
  isLatchingRefusal(v.reason);

const migratedRenewalRuntimeEntry = (
  v: unknown,
): RenewalRuntimeEntry | null => {
  if (!plain(v) || v.schemaVersion !== 1) return null;
  const {
    activationEpoch,
    sourceIdentitySlotKey,
    targetIdentitySlotKey,
    ...rest
  } = v;
  if (
    !isIdentitySlotKey(targetIdentitySlotKey) ||
    !integer(activationEpoch, true) ||
    (sourceIdentitySlotKey !== null &&
      !isIdentitySlotKey(sourceIdentitySlotKey))
  )
    return null;
  const entry = {
    ...rest,
    schemaVersion: RENEWAL_SCHEMA_VERSION,
    target: { identitySlotKey: targetIdentitySlotKey, activationEpoch },
    sourceInstance:
      sourceIdentitySlotKey === null
        ? null
        : legacySlotSourceRef(sourceIdentitySlotKey),
  };
  return validateRenewalRuntimeEntry(entry) ? entry : null;
};

const migratedRenewalRefusal = (v: unknown): RenewalRefusal | null => {
  if (!plain(v)) return null;
  const { activationEpoch, targetIdentitySlotKey, ...rest } = v;
  if (
    !isIdentitySlotKey(targetIdentitySlotKey) ||
    !integer(activationEpoch, true)
  )
    return null;
  const refusal = {
    ...rest,
    target: { identitySlotKey: targetIdentitySlotKey, activationEpoch },
  };
  return validateRenewalRefusal(refusal) ? refusal : null;
};

export type RenewalRowKind =
  | "entry"
  | "refusal"
  | "last-fired"
  | "last-used"
  | "operation"
  | "attention";
type RenewalRowDropped = (kind: RenewalRowKind) => void;
const noRowDrops: RenewalRowDropped = () => {};

const salvaged = <T>(
  items: unknown,
  one: (v: unknown) => T | null,
  kind: RenewalRowKind,
  dropped: RenewalRowDropped,
): T[] =>
  (Array.isArray(items) ? items : []).flatMap((item) => {
    const value = one(item);
    if (value === null) {
      dropped(kind);
      return [];
    }
    return [value];
  });

const forwardedRuntimeEntry = (v: unknown): RenewalRuntimeEntry | null => {
  if (!plain(v)) return null;
  if (v.schemaVersion === 1) return migratedRenewalRuntimeEntry(v);
  if (v.schemaVersion !== 2 && v.schemaVersion !== RENEWAL_SCHEMA_VERSION)
    return null;
  const entry = { ...v, schemaVersion: RENEWAL_SCHEMA_VERSION };
  return validateRenewalRuntimeEntry(entry) ? entry : null;
};

const forwardedRefusal = (v: unknown): RenewalRefusal | null =>
  validateRenewalRefusal(v) ? v : migratedRenewalRefusal(v);

export const migrateRenewalRuntimeState = (
  v: unknown,
  dropped: RenewalRowDropped = noRowDrops,
): RenewalRuntimeState | null => {
  if (validateRenewalRuntimeState(v)) return v;
  if (!plain(v)) return null;
  if (
    v.schemaVersion !== 1 &&
    v.schemaVersion !== 2 &&
    v.schemaVersion !== RENEWAL_SCHEMA_VERSION
  )
    return null;
  const entries: RenewalRuntimeEntry[] = [];
  const armed = new Set<string>();
  for (const entry of salvaged(
    v.entries,
    forwardedRuntimeEntry,
    "entry",
    dropped,
  )) {
    if (armed.has(entry.alarmName) || entries.length >= 1000) {
      dropped("entry");
      continue;
    }
    armed.add(entry.alarmName);
    entries.push(entry);
  }
  const migrated: RenewalRuntimeState = {
    schemaVersion: RENEWAL_SCHEMA_VERSION,
    paused: v.paused === true,
    entries,
    refusals: salvaged(v.refusals, forwardedRefusal, "refusal", dropped).slice(
      0,
      1000,
    ),
    unscheduled: [],
    lastFiredAt: salvaged(
      v.lastFiredAt,
      (item) => (validateRenewalLastFired(item) ? item : null),
      "last-fired",
      dropped,
    ).slice(0, 1000),
    lastUsedAt:
      v.schemaVersion === RENEWAL_SCHEMA_VERSION
        ? salvaged(
            v.lastUsedAt,
            (item) => (validateRenewalLastUsed(item) ? item : null),
            "last-used",
            dropped,
          ).slice(0, 1000)
        : [],
  };
  return validateRenewalRuntimeState(migrated) ? migrated : null;
};

export type RenewalLedgers = Pick<
  RenewalRuntimeState,
  "refusals" | "lastFiredAt" | "lastUsedAt"
>;
export const prunedRenewalLedgers = (
  ledgers: RenewalLedgers,
  live: ReadonlyArray<SessionInstanceRef>,
): RenewalLedgers => {
  const slots = new Set(live.map((ref) => ref.identitySlotKey));
  return {
    refusals: ledgers.refusals.filter((refusal) =>
      slots.has(refusal.target.identitySlotKey),
    ),
    lastFiredAt: ledgers.lastFiredAt.filter((item) =>
      slots.has(item.targetIdentitySlotKey),
    ),
    lastUsedAt: (ledgers.lastUsedAt ?? []).filter((item) =>
      live.some((ref) => sameSessionInstance(ref, item.target)),
    ),
  };
};

export const emptyRenewalRuntime = (): RenewalRuntimeState => ({
  schemaVersion: RENEWAL_SCHEMA_VERSION,
  paused: false,
  entries: [],
  refusals: [],
  unscheduled: [],
  lastFiredAt: [],
  lastUsedAt: [],
});

export const MAX_RENEWAL_CHAIN = 10;
export const renewalPathTo = (
  target: AwsSessionRecord,
  records: ReadonlyArray<AwsSessionRecord>,
): AwsSessionRecord[] => {
  const path: AwsSessionRecord[] = [];
  const seen = new Set<IdentitySlotKey>();
  let cursor: AwsSessionRecord | undefined = target;
  while (cursor && path.length < MAX_RENEWAL_CHAIN) {
    if (seen.has(cursor.identitySlotKey)) break;
    seen.add(cursor.identitySlotKey);
    path.unshift(cursor);
    const source: SessionSourceRef | null = transitionEvidenceOf(cursor).source;
    const below: IdentitySlotKey | null =
      source === null ? null : sourceSlotKeyOf(source);
    cursor = below
      ? records.find(
          (record) =>
            record.identitySlotKey === below && record.status === "active",
        )
      : undefined;
  }
  return path;
};

const marginWithin = (lengthMs: number | null, renewBefore: number): number =>
  lengthMs === null || lengthMs <= 0
    ? renewBefore
    : Math.min(renewBefore, Math.floor(lengthMs / 2));

export const chooseRenewalSchedule = (
  active: ActiveConfiguration,
  profileName: string,
  record: AwsSessionRecord,
  now: number,
  renewBefore: number,
): RenewalScheduleDecision | RenewalScheduleNone => {
  const profile = active.graph.profilesByName[profileName];
  if (!profile?.arwAutoRenew) return { kind: "none", reason: "not-enabled" };
  if (identifiedProfileName(record) !== profileName)
    return { kind: "none", reason: "profile-mismatch" };
  const evidence = transitionEvidenceOf(record);
  if (record.status !== "active") return { kind: "none", reason: "not-active" };
  if (evidence.method === "issue") {
    if (record.expiresAt === null)
      return { kind: "none", reason: "unknown-expiry" };
    if (record.expiresAt <= now) return { kind: "none", reason: "past-expiry" };
    return {
      kind: "schedule",
      source: "reissue",
      fireAt: Math.max(
        record.expiresAt -
          marginWithin(
            evidence.confirmedAssumedAt === null
              ? null
              : record.expiresAt - evidence.confirmedAssumedAt,
            renewBefore,
          ),
        now,
      ),
      expiresAt: record.expiresAt,
    };
  }
  if (evidence.source === null)
    return { kind: "none", reason: "source-unavailable" };
  if (record.expirationSource === "exact" && record.expiresAt !== null) {
    if (record.expiresAt <= now) return { kind: "none", reason: "past-expiry" };
    return {
      kind: "schedule",
      source: "exact-expiry",
      fireAt: Math.max(
        record.expiresAt -
          marginWithin(
            evidence.confirmedAssumedAt === null
              ? null
              : record.expiresAt - evidence.confirmedAssumedAt,
            renewBefore,
          ),
        now,
      ),
      expiresAt: record.expiresAt,
    };
  }
  if (
    record.expirationSource === "chained-timer" &&
    evidence.confirmedAssumedAt !== null
  ) {
    const fireAt =
      evidence.confirmedAssumedAt + ASSUMED_CHAINED_SESSION_MS - renewBefore;
    if (fireAt <= now) return { kind: "none", reason: "past-expiry" };
    return {
      kind: "schedule",
      source: "chained-timer",
      fireAt,
      expiresAt: null,
    };
  }
  return { kind: "none", reason: "unknown-expiry" };
};

export type RenewalSourcePlan =
  | { origin: "recorded"; source: InstanceSourceRef }
  | { origin: "current"; source: InstanceSourceRef; derivedAt: number };

export const renewalSourcePlan = (
  entry: Pick<RenewalRuntimeEntry, "sourceInstance">,
  records: ReadonlyArray<AwsSessionRecord>,
  now: number,
): RenewalSourcePlan | null => {
  if (entry.sourceInstance === null) return null;
  const slot = sourceSlotKeyOf(entry.sourceInstance);
  const live = records.find(
    (record) => record.identitySlotKey === slot && record.status === "active",
  );
  if (!live) return null;
  const recorded = sourceInstanceRefOf(entry.sourceInstance);
  if (recorded === null)
    return {
      origin: "current",
      source: instanceSourceRef(sessionInstanceRef(live)),
      derivedAt: now,
    };
  return recorded.activationEpoch === live.activationEpoch
    ? { origin: "recorded", source: instanceSourceRef(recorded) }
    : null;
};

export type RenewalAlarmRejection =
  | "missing-runtime"
  | "paused"
  | "stale-revision"
  | "stale-profile"
  | "stale-generation"
  | "stale-activation-epoch"
  | "stale-source"
  | "stale-target"
  | "no-target-tab"
  | "not-eligible";
export const validateRenewalExecution = (
  entry: RenewalRuntimeEntry,
  active: ActiveConfiguration | null,
  record: AwsSessionRecord | null,
  paused: boolean,
): { ok: true } | { ok: false; reason: RenewalAlarmRejection } => {
  if (paused) return { ok: false, reason: "paused" };
  if (!active || !record) return { ok: false, reason: "missing-runtime" };
  const mismatch = sessionBindingMismatch(entry, {
    target: sessionInstanceRef(record),
    sourceInstance: sourceInstanceOf(record),
    generation: record.generation,
    profileName: identifiedProfileName(record),
    configurationRevision: active.revision,
  });
  if (mismatch === "stale-revision") return { ok: false, reason: mismatch };
  if (
    mismatch === "stale-profile" ||
    !active.graph.profilesByName[entry.profileName]?.arwAutoRenew
  )
    return { ok: false, reason: "stale-profile" };
  if (mismatch) return { ok: false, reason: mismatch };
  if (
    entry.source !== "reissue" &&
    !entry.targetTabIds.some((id) => record.tabIds.includes(id))
  )
    return { ok: false, reason: "no-target-tab" };
  return { ok: true };
};
