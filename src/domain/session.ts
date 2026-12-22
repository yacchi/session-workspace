import { hasExactKeys, keysOf, membersOf } from "./exact-keys";
import { parseIamName, stripReservedRoleName } from "./iam-names";

export const SUPPORTED_CONSOLE_DOMAIN = "console.aws.amazon.com" as const;
export type IdentitySlotKey = `${typeof SUPPORTED_CONSOLE_DOMAIN}|${string}`;

export const SINGLE_CONSOLE_SESSION_KEY =
  `${SUPPORTED_CONSOLE_DOMAIN}|~single` as IdentitySlotKey;

export const isSingleSessionKey = (key: IdentitySlotKey): boolean =>
  key === SINGLE_CONSOLE_SESSION_KEY;

const SLOT_KEY_PREFIX = `${SUPPORTED_CONSOLE_DOMAIN}|`;

export const isIdentitySlotKey = (value: unknown): value is IdentitySlotKey =>
  typeof value === "string" &&
  (value === SINGLE_CONSOLE_SESSION_KEY ||
    (value.slice(0, SLOT_KEY_PREFIX.length).toLowerCase() === SLOT_KEY_PREFIX &&
      /^[a-z0-9-]{1,253}$/i.test(value.slice(SLOT_KEY_PREFIX.length))));

export const isConsoleUrl = (value: string | URL): boolean => {
  let url: URL;
  try {
    url = typeof value === "string" ? new URL(value) : value;
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return false;
  const host = url.hostname.toLowerCase();
  return (
    host === SUPPORTED_CONSOLE_DOMAIN ||
    host.endsWith(`.${SUPPORTED_CONSOLE_DOMAIN}`)
  );
};

export const consoleSessionKey = (
  value: string | URL,
): IdentitySlotKey | null =>
  extractIdentitySlotKey(value) ??
  (isConsoleUrl(value) ? SINGLE_CONSOLE_SESSION_KEY : null);

export type AdapterResult<T> =
  | { kind: "supported"; value: T }
  | { kind: "unsupported"; code: CompatibilityCode }
  | { kind: "temporarilyUnavailable" };
export type CompatibilityCode =
  | "UNSUPPORTED_HOST"
  | "SESSION_NOT_IDENTIFIED"
  | "INCOMPATIBLE_STRUCTURE"
  | "AMBIGUOUS_SESSION"
  | "NATIVE_CONTROL_UNAVAILABLE";

export const normalizedPrincipal = (value: string | null): string | null => {
  if (!value) return null;
  const trimmed = value.trim();
  const parsed = parseIamName(trimmed);
  if (parsed) return stripReservedRoleName(parsed.roleName);
  const assumed = /(?:^|:)assumed-role\/([^/]+)\//.exec(trimmed);
  const normalized = assumed
    ? assumed[1]
    : trimmed.replace(/^arn:aws:iam::\d{12}:/, "").replace(/^role\//, "");
  const last = normalized.split("/").pop()?.trim();
  return last ? stripReservedRoleName(last) : null;
};

export const roleSessionNameOf = (value: string | null): string | null => {
  const trimmed = value?.trim() ?? "";
  const parsed = parseIamName(trimmed);
  if (parsed?.kind === "assumed-role-arn") return parsed.sessionName;
  const match = /(?:^|:)assumed-role\/[^/]+\/(.+)$/.exec(trimmed);
  return match ? match[1] : null;
};

export const isRolePrincipal = (value: string | null): boolean =>
  Boolean(value) && /(?:^|:)(?:assumed-)?role\//i.test(value as string);
export const isUserPrincipal = (value: string | null): boolean =>
  Boolean(value) && /(?:^|:)user\//i.test(value as string);

export interface ObservedIdentity {
  accountId: string | null;
  accountName: string | null;
  principal: string | null;
}
export interface ObservedSessionRow {
  slotKey: IdentitySlotKey;
  identity: ObservedIdentity;
  isCurrent: boolean;
  expiresAt: number | null;
  sessionId?: string | null;
  authenticatedAt?: number | null;
}
export interface AwsSessionSnapshot {
  adapterVersion: 1;
  observedAt: number;
  current: ObservedSessionRow | null;
  otherSessions: ObservedSessionRow[];
  awsReportedSessionCount: number | null;
  canAddIdentity: boolean | null;
  multiSessionState: "enabled" | "disabled" | "unknown";
  enumerated: boolean;
  diagnostics: CompatibilityCode[];
}
export type SessionMatchConfidence =
  | "confirmed"
  | "unique-inferred"
  | "ambiguous"
  | "unknown";
export type ContinuityBoundaryReason =
  | "authoritative-unlisted"
  | "exact-expiry"
  | "confirmed-deactivation";
export interface ContinuityBoundary {
  observedAt: number;
  reason: ContinuityBoundaryReason;
}
export interface AwsSessionRecord {
  identitySlotKey: IdentitySlotKey;
  originalProvenance: "original" | "managed_role" | "unknown";
  generation: number;
  activationEpoch: number;
  identity: ObservedIdentity;
  sessionId: string | null;
  identityObservedAt: number;
  incarnationAt: number;
  pendingContinuityBoundary: ContinuityBoundary | null;
  matchedProfileName: string | null;
  matchConfidence: Extract<SessionMatchConfidence, "confirmed" | "unknown">;
  credentialSourceProfileName: string | null;
  credentialSourceSlotKey: IdentitySlotKey | null;
  credentialSourceActivationEpoch: number | null;
  credentialOrigin: "switch" | "issue";
  transitionId: string | null;
  tabIds: number[];
  arrivalOrdinal: number;
  firstObservedAt: number;
  lastObservedAt: number;
  lastRefreshedAt: number | null;
  lastDeactivatedAt: number | null;
  confirmedAssumedAt: number | null;
  expiresAt: number | null;
  expirationSource:
    | "exact"
    | "chained-timer"
    | "visible-expired"
    | "issued"
    | "unknown";
  status: "active" | "ended" | "expired" | "inactive" | "stale";
}

export interface SessionInstanceRef {
  identitySlotKey: IdentitySlotKey;
  activationEpoch: number;
}
const SESSION_INSTANCE_REF_KEYS = keysOf<SessionInstanceRef>({
  identitySlotKey: "required",
  activationEpoch: "required",
});
export const sessionInstanceRef = (
  record: Pick<AwsSessionRecord, "identitySlotKey" | "activationEpoch">,
): SessionInstanceRef => ({
  identitySlotKey: record.identitySlotKey,
  activationEpoch: record.activationEpoch,
});
export const isSessionInstanceRef = (
  value: unknown,
): value is SessionInstanceRef => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const ref = value as Record<string, unknown>;
  return (
    hasExactKeys(ref, SESSION_INSTANCE_REF_KEYS) &&
    isIdentitySlotKey(ref.identitySlotKey) &&
    Number.isSafeInteger(ref.activationEpoch) &&
    (ref.activationEpoch as number) > 0
  );
};

export const sameSessionInstance = (
  a: SessionInstanceRef,
  b: SessionInstanceRef,
): boolean =>
  a.identitySlotKey === b.identitySlotKey &&
  a.activationEpoch === b.activationEpoch;

export interface SessionBinding {
  target: SessionInstanceRef;
  sourceInstance?: SessionSourceRef | null;
  generation?: number;
  profileName?: string | null;
  configurationRevision?: number;
}

export type SessionSourceRef =
  | { kind: "legacy-slot"; identitySlotKey: IdentitySlotKey }
  | { kind: "instance-ref"; ref: SessionInstanceRef };
type LegacySlotSourceRef = Extract<SessionSourceRef, { kind: "legacy-slot" }>;
export type InstanceSourceRef = Extract<
  SessionSourceRef,
  { kind: "instance-ref" }
>;
const LEGACY_SLOT_SOURCE_REF_KEYS = keysOf<LegacySlotSourceRef>({
  kind: "required",
  identitySlotKey: "required",
});
const INSTANCE_SOURCE_REF_KEYS = keysOf<InstanceSourceRef>({
  kind: "required",
  ref: "required",
});
export const legacySlotSourceRef = (
  identitySlotKey: IdentitySlotKey,
): SessionSourceRef => ({ kind: "legacy-slot", identitySlotKey });
export const instanceSourceRef = (
  ref: SessionInstanceRef,
): InstanceSourceRef => ({ kind: "instance-ref", ref });
export const sourceSlotKeyOf = (source: SessionSourceRef): IdentitySlotKey =>
  source.kind === "legacy-slot"
    ? source.identitySlotKey
    : source.ref.identitySlotKey;
export const sourceInstanceRefOf = (
  source: SessionSourceRef,
): SessionInstanceRef | null =>
  source.kind === "instance-ref" ? source.ref : null;
export const isSessionSourceRef = (
  value: unknown,
): value is SessionSourceRef => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const ref = value as Record<string, unknown>;
  if (ref.kind === "legacy-slot")
    return (
      hasExactKeys(ref, LEGACY_SLOT_SOURCE_REF_KEYS) &&
      isIdentitySlotKey(ref.identitySlotKey)
    );
  if (ref.kind === "instance-ref")
    return (
      hasExactKeys(ref, INSTANCE_SOURCE_REF_KEYS) &&
      isSessionInstanceRef(ref.ref)
    );
  return false;
};
export const sourceInstanceOf = (
  record: Pick<
    AwsSessionRecord,
    "credentialSourceSlotKey" | "credentialSourceActivationEpoch"
  >,
): SessionSourceRef | null =>
  record.credentialSourceSlotKey === null
    ? null
    : record.credentialSourceActivationEpoch === null
      ? legacySlotSourceRef(record.credentialSourceSlotKey)
      : instanceSourceRef({
          identitySlotKey: record.credentialSourceSlotKey,
          activationEpoch: record.credentialSourceActivationEpoch,
        });
export type SessionBindingMismatch =
  | "stale-revision"
  | "stale-profile"
  | "stale-generation"
  | "stale-activation-epoch"
  | "stale-source"
  | "stale-target";

const sameSource = (
  expected: SessionSourceRef | null,
  observed: SessionSourceRef | null,
): boolean => {
  if (expected === null || observed === null) return expected === observed;
  if (sourceSlotKeyOf(expected) !== sourceSlotKeyOf(observed)) return false;
  const wanted = sourceInstanceRefOf(expected);
  if (wanted === null) return true;
  const held = sourceInstanceRefOf(observed);
  return held !== null && wanted.activationEpoch === held.activationEpoch;
};

export const sessionBindingMismatch = (
  expected: SessionBinding,
  observed: SessionBinding,
): SessionBindingMismatch | null => {
  if (
    expected.configurationRevision !== undefined &&
    expected.configurationRevision !== observed.configurationRevision
  )
    return "stale-revision";
  if (
    expected.profileName !== undefined &&
    expected.profileName !== observed.profileName
  )
    return "stale-profile";
  if (
    expected.generation !== undefined &&
    expected.generation !== observed.generation
  )
    return "stale-generation";
  if (expected.target.activationEpoch !== observed.target.activationEpoch)
    return "stale-activation-epoch";
  if (
    expected.sourceInstance !== undefined &&
    !sameSource(expected.sourceInstance, observed.sourceInstance ?? null)
  )
    return "stale-source";
  if (expected.target.identitySlotKey !== observed.target.identitySlotKey)
    return "stale-target";
  return null;
};

export const sessionBindingOf = (
  record: Pick<
    AwsSessionRecord,
    "identitySlotKey" | "activationEpoch" | "generation"
  >,
): SessionBinding => ({
  target: sessionInstanceRef(record),
  generation: record.generation,
});

export const identifiedProfileName = (
  record: Pick<AwsSessionRecord, "matchConfidence" | "matchedProfileName">,
): string | null =>
  record.matchConfidence === "confirmed" && record.matchedProfileName
    ? record.matchedProfileName
    : null;

export const lapsedByOwnExpiry = (
  record: Pick<AwsSessionRecord, "status" | "expiresAt" | "expirationSource">,
  now: number,
): boolean =>
  (record.status === "active" || record.status === "ended") &&
  (record.expirationSource === "exact" ||
    record.expirationSource === "issued") &&
  record.expiresAt !== null &&
  record.expiresAt < now;

export const SESSION_EXPIRY_ALARM = "arw-session-expiry";
const EXPIRY_WAKE_MARGIN_MS = 2000;

export const nextExpiryWake = (
  records: readonly Pick<
    AwsSessionRecord,
    "status" | "expiresAt" | "expirationSource" | "tabIds"
  >[],
): number | null => {
  let earliest: number | null = null;
  for (const record of records) {
    if (
      record.status !== "active" ||
      (record.expirationSource !== "exact" &&
        record.expirationSource !== "issued") ||
      record.expiresAt === null ||
      record.tabIds.length === 0
    )
      continue;
    if (earliest === null || record.expiresAt < earliest)
      earliest = record.expiresAt;
  }
  return earliest === null ? null : earliest + EXPIRY_WAKE_MARGIN_MS;
};

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const nullableBounded = (value: unknown, limit = 500): boolean =>
  value === null || (typeof value === "string" && value.length <= limit);
const safeTime = (value: unknown): boolean =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const RECORD_CONFIDENCES = membersOf<AwsSessionRecord["matchConfidence"]>({
  confirmed: true,
  unknown: true,
});
const CONTINUITY_BOUNDARY_KEYS = keysOf<ContinuityBoundary>({
  observedAt: "required",
  reason: "required",
});
const CONTINUITY_BOUNDARY_REASONS = membersOf<ContinuityBoundaryReason>({
  "authoritative-unlisted": true,
  "exact-expiry": true,
  "confirmed-deactivation": true,
});
export const isContinuityBoundary = (
  value: unknown,
): value is ContinuityBoundary =>
  plain(value) &&
  hasExactKeys(value, CONTINUITY_BOUNDARY_KEYS) &&
  safeTime(value.observedAt) &&
  CONTINUITY_BOUNDARY_REASONS.includes(
    value.reason as ContinuityBoundaryReason,
  );
const AWS_SESSION_RECORD_KEYS = keysOf<AwsSessionRecord>({
  identitySlotKey: "required",
  originalProvenance: "required",
  generation: "required",
  activationEpoch: "required",
  identity: "required",
  sessionId: "required",
  identityObservedAt: "required",
  incarnationAt: "required",
  pendingContinuityBoundary: "required",
  matchedProfileName: "required",
  matchConfidence: "required",
  credentialSourceProfileName: "required",
  credentialSourceSlotKey: "required",
  credentialSourceActivationEpoch: "required",
  credentialOrigin: "required",
  transitionId: "required",
  tabIds: "required",
  arrivalOrdinal: "required",
  firstObservedAt: "required",
  lastObservedAt: "required",
  lastRefreshedAt: "required",
  lastDeactivatedAt: "required",
  confirmedAssumedAt: "required",
  expiresAt: "required",
  expirationSource: "required",
  status: "required",
});
const provenanceFromIdentity = (
  identity: ObservedIdentity,
): AwsSessionRecord["originalProvenance"] =>
  isUserPrincipal(identity.principal) ? "original" : "unknown";
const OBSERVED_IDENTITY_KEYS = keysOf<ObservedIdentity>({
  accountId: "required",
  accountName: "required",
  principal: "required",
});
export const validateAwsSessionRecord = (
  value: unknown,
): value is AwsSessionRecord => {
  if (
    !plain(value) ||
    !hasExactKeys(value, AWS_SESSION_RECORD_KEYS) ||
    !plain(value.identity)
  )
    return false;
  return (
    isIdentitySlotKey(value.identitySlotKey) &&
    ["original", "managed_role", "unknown"].includes(
      String(value.originalProvenance),
    ) &&
    Number.isSafeInteger(value.generation) &&
    (value.generation as number) > 0 &&
    Number.isSafeInteger(value.activationEpoch) &&
    (value.activationEpoch as number) > 0 &&
    hasExactKeys(value.identity, OBSERVED_IDENTITY_KEYS) &&
    ["accountId", "accountName", "principal"].every(
      (key) => key in (value.identity as Record<string, unknown>),
    ) &&
    Object.values(value.identity).every((field) => nullableBounded(field)) &&
    nullableBounded(value.matchedProfileName, 120) &&
    RECORD_CONFIDENCES.includes(
      value.matchConfidence as AwsSessionRecord["matchConfidence"],
    ) &&
    nullableBounded(value.credentialSourceProfileName, 120) &&
    (value.credentialSourceSlotKey === null ||
      isIdentitySlotKey(value.credentialSourceSlotKey)) &&
    (value.credentialSourceActivationEpoch === null ||
      (Number.isSafeInteger(value.credentialSourceActivationEpoch) &&
        (value.credentialSourceActivationEpoch as number) > 0 &&
        value.credentialSourceSlotKey !== null)) &&
    ["switch", "issue"].includes(String(value.credentialOrigin)) &&
    nullableBounded(value.transitionId, 100) &&
    Array.isArray(value.tabIds) &&
    value.tabIds.length <= 1000 &&
    value.tabIds.every(
      (id) => Number.isSafeInteger(id) && (id as number) >= 0,
    ) &&
    new Set(value.tabIds).size === value.tabIds.length &&
    Number.isSafeInteger(value.arrivalOrdinal) &&
    (value.arrivalOrdinal as number) > 0 &&
    nullableBounded(value.sessionId, 200) &&
    safeTime(value.identityObservedAt) &&
    safeTime(value.incarnationAt) &&
    (value.pendingContinuityBoundary === null ||
      isContinuityBoundary(value.pendingContinuityBoundary)) &&
    safeTime(value.firstObservedAt) &&
    safeTime(value.lastObservedAt) &&
    (value.lastObservedAt as number) >= (value.firstObservedAt as number) &&
    (value.lastRefreshedAt === null || safeTime(value.lastRefreshedAt)) &&
    (value.lastDeactivatedAt === null || safeTime(value.lastDeactivatedAt)) &&
    (value.confirmedAssumedAt === null || safeTime(value.confirmedAssumedAt)) &&
    (value.expiresAt === null || safeTime(value.expiresAt)) &&
    ["exact", "chained-timer", "visible-expired", "issued", "unknown"].includes(
      String(value.expirationSource),
    ) &&
    ["active", "ended", "expired", "inactive", "stale"].includes(
      String(value.status),
    ) &&
    (value.originalProvenance !== "managed_role" ||
      (typeof value.transitionId === "string" &&
        value.transitionId.length > 0 &&
        typeof value.credentialSourceProfileName === "string" &&
        value.credentialSourceProfileName.length > 0 &&
        value.credentialSourceSlotKey !== null)) &&
    (value.originalProvenance !== "original" ||
      isUserPrincipal(
        typeof value.identity.principal === "string"
          ? value.identity.principal
          : null,
      )) &&
    (value.status !== "inactive" || value.lastDeactivatedAt !== null)
  );
};

export function extractIdentitySlotKey(
  value: string | URL,
): IdentitySlotKey | null {
  let url: URL;
  try {
    if (
      typeof value === "string" &&
      /^https:\/\/[^/]*:\d+(?:\/|$)/i.test(value)
    )
      return null;
    url = typeof value === "string" ? new URL(value) : value;
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return null;
  const host = url.hostname.toLowerCase();
  const suffix = `.${SUPPORTED_CONSOLE_DOMAIN}`;
  if (!host.endsWith(suffix)) return null;
  const prefix = host.slice(0, -suffix.length);
  const labels = prefix.split(".");
  if (labels.length < 2 || labels.some((label) => !label)) return null;
  const opaque = labels[0];
  if (!opaque || opaque.length > 253) return null;
  return `${SUPPORTED_CONSOLE_DOMAIN}|${opaque}` as IdentitySlotKey;
}

export const identitySlotKeyOfLabel = (
  label: string,
): IdentitySlotKey | null =>
  /^[a-z0-9-]{1,253}$/i.test(label)
    ? (`${SUPPORTED_CONSOLE_DOMAIN}|${label.toLowerCase()}` as IdentitySlotKey)
    : null;

export const differentiatorOf = (value: string): string | null => {
  const key = value.startsWith(`${SUPPORTED_CONSOLE_DOMAIN}|`)
    ? (value as IdentitySlotKey)
    : extractIdentitySlotKey(value);
  return key ? key.slice(SUPPORTED_CONSOLE_DOMAIN.length + 1) : null;
};

export const consoleUrlWithoutSlot = (value: string): string | null => {
  const key = extractIdentitySlotKey(value);
  if (key === null) return null;
  const url = new URL(value);
  const [first] = url.hostname.split(".");
  if (!/^\d{12}-[a-z0-9]+$/.test(first)) return null;
  const rest = url.hostname.slice(url.hostname.indexOf(".") + 1);
  const label = key.slice(SUPPORTED_CONSOLE_DOMAIN.length + 1);
  const account = label.split("-")[0];
  url.hostname = label.includes("-") ? `${account}.${rest}` : rest;
  return url.href;
};

export const addressedBy = (url: string | URL, key: IdentitySlotKey): boolean =>
  extractIdentitySlotKey(url) === key;

export interface IdentityObservation {
  identity: ObservedIdentity;
  sessionId: string | null;
  observedAt: number;
}
export interface MergedIdentity extends IdentityObservation {
  replaced: boolean;
}
export const mergedIdentity = (
  held: IdentityObservation,
  incoming: IdentityObservation,
): MergedIdentity => {
  if (incoming.observedAt < held.observedAt)
    return { ...held, replaced: false };
  const replaced =
    differs(held.identity.accountId, incoming.identity.accountId) ||
    differs(
      normalizedPrincipal(held.identity.principal),
      normalizedPrincipal(incoming.identity.principal),
    ) ||
    differs(held.sessionId, incoming.sessionId);
  if (replaced) return { ...incoming, replaced };
  return {
    replaced,
    observedAt: incoming.observedAt,
    sessionId: incoming.sessionId ?? held.sessionId,
    identity: {
      accountId: incoming.identity.accountId ?? held.identity.accountId,
      accountName: incoming.identity.accountName ?? held.identity.accountName,
      principal: incoming.identity.principal ?? held.identity.principal,
    },
  };
};
const differs = (left: string | null, right: string | null): boolean =>
  Boolean(left) && Boolean(right) && left !== right;

export type IncarnationAdvance = "in-place" | "replaced";
export const advancedIncarnation = (
  record: Pick<AwsSessionRecord, "generation" | "activationEpoch">,
  at: number,
  kind: IncarnationAdvance,
): Pick<
  AwsSessionRecord,
  "generation" | "activationEpoch" | "incarnationAt"
> => ({
  generation: kind === "replaced" ? record.generation + 1 : record.generation,
  activationEpoch: record.activationEpoch + 1,
  incarnationAt: at,
});

export type SessionContinuity =
  | "known-same"
  | "known-new"
  | "continuity-unknown";
export interface ContinuityJudgement {
  kind: SessionContinuity;
  consumed: ContinuityBoundary | null;
}
export const judgeContinuity = (
  held: Pick<AwsSessionRecord, "sessionId" | "pendingContinuityBoundary">,
  observed: { sessionId: string | null; replaced: boolean; observedAt: number },
): ContinuityJudgement => {
  const boundary = held.pendingContinuityBoundary;
  const crossed =
    boundary !== null && observed.observedAt >= boundary.observedAt
      ? boundary
      : null;
  if (observed.replaced) return { kind: "known-new", consumed: crossed };
  if (crossed === null) return { kind: "known-same", consumed: null };
  return observed.sessionId !== null
    ? { kind: "known-same", consumed: crossed }
    : { kind: "continuity-unknown", consumed: crossed };
};

export type ConfirmedTransitionTarget =
  | { kind: "activation"; expected: SessionInstanceRef }
  | {
      kind: "landing";
      identitySlotKey: IdentitySlotKey;
      witness: LandingWitness;
    };

export interface SlotOccupant {
  identitySlotKey: IdentitySlotKey;
  activationEpoch: number;
  incarnationAt: number;
}
export interface SlotOccupancy {
  observedAt: number;
  live: readonly SlotOccupant[];
}
const SLOT_OCCUPANCY_KEYS = keysOf<SlotOccupancy>({
  observedAt: "required",
  live: "required",
});
const SLOT_OCCUPANT_KEYS = keysOf<SlotOccupant>({
  identitySlotKey: "required",
  activationEpoch: "required",
  incarnationAt: "required",
});
export const isSlotOccupancy = (value: unknown): value is SlotOccupancy => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const occupancy = value as Record<string, unknown>;
  return (
    hasExactKeys(occupancy, SLOT_OCCUPANCY_KEYS) &&
    Number.isSafeInteger(occupancy.observedAt) &&
    Array.isArray(occupancy.live) &&
    occupancy.live.every((row: unknown) => {
      if (!row || typeof row !== "object" || Array.isArray(row)) return false;
      const occupant = row as Record<string, unknown>;
      return (
        hasExactKeys(occupant, SLOT_OCCUPANT_KEYS) &&
        isIdentitySlotKey(occupant.identitySlotKey) &&
        Number.isSafeInteger(occupant.activationEpoch) &&
        (occupant.activationEpoch as number) > 0 &&
        Number.isSafeInteger(occupant.incarnationAt)
      );
    })
  );
};

type OccupiableRecord = Pick<
  AwsSessionRecord,
  "identitySlotKey" | "status" | "activationEpoch" | "incarnationAt"
>;

const liveOccupants = (records: readonly OccupiableRecord[]): SlotOccupant[] =>
  records
    .filter((record) => record.status === "active")
    .map((record) => ({
      identitySlotKey: record.identitySlotKey,
      activationEpoch: record.activationEpoch,
      incarnationAt: record.incarnationAt,
    }));

export const listedSlotOccupancy = (
  listing: AwsSessionSnapshot | null,
  records: readonly OccupiableRecord[],
): SlotOccupancy | null =>
  listing === null || !listing.enumerated
    ? null
    : { observedAt: listing.observedAt, live: liveOccupants(records) };

export const reportedSlotOccupancy = (
  report: { identitySlotKey: IdentitySlotKey; observedAt: number },
  records: readonly OccupiableRecord[],
): SlotOccupancy => ({
  observedAt: report.observedAt,
  live: liveOccupants(
    records.filter(
      (record) => record.identitySlotKey === report.identitySlotKey,
    ),
  ),
});
export const occupantOf = (
  occupancy: SlotOccupancy,
  key: IdentitySlotKey,
): SlotOccupant | null =>
  occupancy.live.find((row) => row.identitySlotKey === key) ?? null;

class DerivedLandingWitness {
  private readonly derived = true;
  constructor(
    readonly beforeObservedAt: number,
    readonly targetAbsent: boolean,
    readonly appearedAt: number,
    readonly afterObservedAt: number,
  ) {}
}
export type LandingWitness = DerivedLandingWitness;

export const landingWitnessFrom = (
  before: SlotOccupancy | null,
  after: SlotOccupancy | null,
  target: IdentitySlotKey,
): LandingWitness | null => {
  const arrived = after && occupantOf(after, target);
  if (!before || !after || !arrived) return null;
  return new DerivedLandingWitness(
    before.observedAt,
    occupantOf(before, target) === null,
    arrived.incarnationAt,
    after.observedAt,
  );
};
const isLandingWitness = (value: unknown): value is LandingWitness =>
  value instanceof DerivedLandingWitness;

export interface TransitionWitness {
  requestedAt: number;
  observedAt: number;
  sessionId?: string | null;
  identity?: ObservedIdentity | null;
}
export type TransitionStaleReason =
  | "no-record"
  | "stale-target"
  | "stale-activation-epoch"
  | "uncorrelated";
export type TransitionResolution =
  | { kind: "advance" }
  | { kind: "attach" }
  | { kind: "already" }
  | { kind: "stale"; reason: TransitionStaleReason };

type ResolvableRecord = Pick<
  AwsSessionRecord,
  | "identitySlotKey"
  | "activationEpoch"
  | "incarnationAt"
  | "transitionId"
  | "sessionId"
  | "identity"
>;

export const resolveTransition = (
  record: ResolvableRecord | null,
  target: ConfirmedTransitionTarget,
  operationId: string | null,
  witness: TransitionWitness,
): TransitionResolution => {
  const slot =
    target.kind === "activation"
      ? target.expected.identitySlotKey
      : target.identitySlotKey;
  if (!record) return { kind: "stale", reason: "no-record" };
  if (record.identitySlotKey !== slot)
    return { kind: "stale", reason: "stale-target" };
  if (operationId !== null && record.transitionId === operationId)
    return { kind: "already" };
  const contradicted =
    differs(witness.sessionId ?? null, record.sessionId) ||
    differs(witness.identity?.accountId ?? null, record.identity.accountId) ||
    differs(
      normalizedPrincipal(witness.identity?.principal ?? null),
      normalizedPrincipal(record.identity.principal),
    );
  if (target.kind === "landing") {
    const landing = target.witness;
    const recordPredatesTheEmptySlot =
      isLandingWitness(landing) &&
      landing.targetAbsent &&
      landing.appearedAt < landing.beforeObservedAt &&
      landing.beforeObservedAt <= landing.afterObservedAt &&
      witness.requestedAt <= witness.observedAt;
    if (recordPredatesTheEmptySlot && !contradicted) return { kind: "advance" };
    return !isLandingWitness(landing) ||
      !landing.targetAbsent ||
      landing.beforeObservedAt > landing.appearedAt ||
      landing.appearedAt > landing.afterObservedAt ||
      landing.appearedAt < witness.requestedAt ||
      landing.appearedAt > witness.observedAt ||
      (operationId !== null && record.transitionId !== null) ||
      contradicted
      ? { kind: "stale", reason: "uncorrelated" }
      : { kind: "attach" };
  }
  if (witness.observedAt < witness.requestedAt)
    return { kind: "stale", reason: "uncorrelated" };
  if (record.activationEpoch === target.expected.activationEpoch)
    return record.incarnationAt > witness.requestedAt
      ? { kind: "stale", reason: "uncorrelated" }
      : { kind: "advance" };
  if (record.activationEpoch !== target.expected.activationEpoch + 1)
    return { kind: "stale", reason: "stale-activation-epoch" };
  if (operationId !== null && record.transitionId !== null)
    return { kind: "stale", reason: "uncorrelated" };
  if (
    record.incarnationAt < witness.requestedAt ||
    record.incarnationAt > witness.observedAt
  )
    return { kind: "stale", reason: "uncorrelated" };
  return contradicted
    ? { kind: "stale", reason: "uncorrelated" }
    : { kind: "attach" };
};

type EvidenceField =
  | "originalProvenance"
  | "credentialOrigin"
  | "credentialSourceProfileName"
  | "credentialSourceSlotKey"
  | "credentialSourceActivationEpoch"
  | "transitionId"
  | "confirmedAssumedAt"
  | "lastRefreshedAt"
  | "matchedProfileName"
  | "matchConfidence";
export type ObservationPatch = Partial<
  Omit<AwsSessionRecord, EvidenceField | "identitySlotKey" | "arrivalOrdinal">
>;
export type EvidencePatch = Partial<Pick<AwsSessionRecord, EvidenceField>>;

const evidenceOfNothing = (
  identity: ObservedIdentity,
): Required<EvidencePatch> => ({
  originalProvenance: provenanceFromIdentity(identity),
  matchedProfileName: null,
  matchConfidence: "unknown",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "switch",
  transitionId: null,
  confirmedAssumedAt: null,
  lastRefreshedAt: null,
});

export interface TransitionEvidenceInput {
  targetProfileName: string;
  credentialSourceProfileName: string | null;
  credentialSourceSlotKey: IdentitySlotKey | null;
  credentialSourceActivationEpoch?: number | null;
  credentialOrigin?: AwsSessionRecord["credentialOrigin"];
  issuedExpiresAt?: number | null;
  transitionId: string;
  confirmedAssumedAt: number;
}

export interface SessionObservation {
  key: IdentitySlotKey;
  identity: ObservedIdentity;
  observedAt: number;
  sessionId?: string | null;
  expiresAt?: number | null;
  tabId?: number;
  allowConfirmedReactivation?: boolean;
  requireLiveListing?: boolean;
}
export interface SessionObservationOutcome {
  record: AwsSessionRecord;
  ref: SessionInstanceRef;
  change: "created" | "same-incarnation" | "new-incarnation";
  continuity: ContinuityJudgement;
}
export interface SessionObservationPort {
  observe(observation: SessionObservation): SessionObservationOutcome;
  markExpired(key: IdentitySlotKey, at?: number): AwsSessionRecord | null;
  lapseExpired(now?: number): AwsSessionRecord[];
  markEnded(key: IdentitySlotKey, at?: number): AwsSessionRecord | null;
}

export type TransitionConfirmation =
  | {
      kind: Exclude<TransitionResolution["kind"], "stale">;
      record: AwsSessionRecord;
    }
  | { kind: "stale"; reason: TransitionStaleReason };
export interface SessionEvidencePort {
  confirmTransition(
    target: ConfirmedTransitionTarget,
    evidence: TransitionEvidenceInput,
    witness: TransitionWitness,
  ): TransitionConfirmation;
  confirmReactivation(
    expected: SessionInstanceRef,
    expectedGeneration: number,
    witness: TransitionWitness,
  ): AwsSessionRecord | null;
  confirmInPlaceReentry(
    expected: SessionInstanceRef,
    expectedGeneration: number,
    witness: TransitionWitness,
  ): AwsSessionRecord | null;
  confirmDeactivate(key: IdentitySlotKey, at?: number): AwsSessionRecord | null;
  invalidateForNewIdentity(
    key: IdentitySlotKey,
    identity: ObservedIdentity,
  ): void;
  adoptProvenanceFromIdentity(
    key: IdentitySlotKey,
    identity: ObservedIdentity,
  ): void;
  adoptEvidenceOfMovedSession(
    from: IdentitySlotKey,
    to: IdentitySlotKey,
  ): boolean;
}

export class AwsSessionRegistry
  implements SessionObservationPort, SessionEvidencePort
{
  private readonly records = new Map<IdentitySlotKey, AwsSessionRecord>();
  private readonly absent = new Set<IdentitySlotKey>();
  constructor(records: ReadonlyArray<AwsSessionRecord> = []) {
    for (const record of records) {
      const clone = structuredClone(record);
      this.records.set(clone.identitySlotKey, clone);
      if (clone.status === "inactive") this.absent.add(clone.identitySlotKey);
    }
  }
  get observation(): SessionObservationPort {
    return this;
  }
  get evidence(): SessionEvidencePort {
    return this;
  }
  private nextArrivalOrdinal(): number {
    let highest = 0;
    for (const record of this.records.values())
      highest = Math.max(highest, record.arrivalOrdinal);
    return highest + 1;
  }
  private writeObservation(
    record: AwsSessionRecord,
    patch: ObservationPatch,
  ): void {
    Object.assign(record, patch);
  }
  private writeEvidence(record: AwsSessionRecord, patch: EvidencePatch): void {
    Object.assign(record, patch);
  }
  private noteContinuityBoundary(
    record: AwsSessionRecord,
    boundary: ContinuityBoundary,
  ): void {
    if (
      boundary.observedAt < record.incarnationAt ||
      record.pendingContinuityBoundary !== null
    )
      return;
    this.writeObservation(record, { pendingContinuityBoundary: boundary });
  }
  get(key: IdentitySlotKey): AwsSessionRecord | null {
    return this.records.get(key) ?? null;
  }
  values(): AwsSessionRecord[] {
    return [...this.records.values()];
  }
  observe(observation: SessionObservation): SessionObservationOutcome {
    const {
      key,
      identity,
      observedAt,
      sessionId = null,
      expiresAt = null,
      tabId,
      allowConfirmedReactivation = true,
      requireLiveListing = false,
    } = observation;
    const previous = this.records.get(key);
    const merged = previous
      ? mergedIdentity(
          {
            identity: previous.identity,
            sessionId: previous.sessionId,
            observedAt: previous.identityObservedAt,
          },
          { identity, sessionId, observedAt },
        )
      : { identity, sessionId, observedAt, replaced: false };
    const reactivated = Boolean(
      allowConfirmedReactivation &&
        previous &&
        previous.status === "inactive" &&
        this.absent.has(key) &&
        (!requireLiveListing ||
          (expiresAt !== null &&
            expiresAt > observedAt &&
            (previous.lastDeactivatedAt === null ||
              observedAt > previous.lastDeactivatedAt))),
    );
    const status: AwsSessionRecord["status"] = !previous
      ? "active"
      : previous.status === "inactive" && !reactivated
        ? "inactive"
        : previous.status === "expired" &&
            !(expiresAt !== null && expiresAt > observedAt)
          ? "expired"
          : "active";
    const heldAgain = Boolean(
      previous && previous.status !== "active" && status === "active",
    );
    const continuity: ContinuityJudgement =
      previous && heldAgain
        ? judgeContinuity(previous, {
            sessionId,
            replaced: merged.replaced || reactivated,
            observedAt,
          })
        : {
            kind: merged.replaced ? "known-new" : "known-same",
            consumed: null,
          };
    const record: AwsSessionRecord = previous
      ? { ...previous }
      : {
          identitySlotKey: key,
          generation: 1,
          activationEpoch: 1,
          incarnationAt: observedAt,
          pendingContinuityBoundary: null,
          identity: merged.identity,
          sessionId: merged.sessionId,
          identityObservedAt: merged.observedAt,
          tabIds: tabId === undefined ? [] : [tabId],
          arrivalOrdinal: this.nextArrivalOrdinal(),
          firstObservedAt: observedAt,
          lastObservedAt: observedAt,
          lastDeactivatedAt: null,
          expiresAt: null,
          expirationSource: "unknown",
          status: "active",
          ...evidenceOfNothing(identity),
        };
    if (previous)
      this.writeObservation(record, {
        identity: merged.identity,
        sessionId: merged.sessionId,
        identityObservedAt: merged.observedAt,
        status,
        lastObservedAt: Math.max(previous.lastObservedAt, observedAt),
        tabIds:
          tabId === undefined
            ? previous.tabIds
            : [...new Set([...previous.tabIds, tabId])],
        ...(merged.replaced
          ? { expiresAt: null, expirationSource: "unknown" }
          : {}),
      });
    if (expiresAt !== null)
      this.writeObservation(record, { expiresAt, expirationSource: "exact" });
    const newIncarnation = Boolean(
      previous &&
        (continuity.kind === "known-new" ||
          continuity.kind === "continuity-unknown"),
    );
    if (newIncarnation)
      this.writeObservation(record, {
        ...advancedIncarnation(record, observedAt, "replaced"),
        status: "active",
        ...(continuity.kind === "continuity-unknown" ? { sessionId } : {}),
      });
    if (continuity.consumed !== null)
      this.writeObservation(record, { pendingContinuityBoundary: null });
    if (record.status !== "inactive") this.absent.delete(key);
    this.records.set(key, record);
    if (merged.replaced || continuity.kind === "continuity-unknown")
      this.invalidateForNewIdentity(key, merged.identity);
    this.adoptProvenanceFromIdentity(key, merged.identity);
    return {
      record,
      ref: sessionInstanceRef(record),
      change: !previous
        ? "created"
        : newIncarnation
          ? "new-incarnation"
          : "same-incarnation",
      continuity,
    };
  }
  invalidateForNewIdentity(
    key: IdentitySlotKey,
    identity: ObservedIdentity,
  ): void {
    const record = this.records.get(key);
    if (!record) return;
    this.writeEvidence(record, evidenceOfNothing(identity));
  }
  adoptProvenanceFromIdentity(
    key: IdentitySlotKey,
    identity: ObservedIdentity,
  ): void {
    const record = this.records.get(key);
    if (
      !record ||
      record.originalProvenance !== "unknown" ||
      provenanceFromIdentity(identity) !== "original"
    )
      return;
    this.writeEvidence(record, { originalProvenance: "original" });
  }
  adoptEvidenceOfMovedSession(
    from: IdentitySlotKey,
    to: IdentitySlotKey,
  ): boolean {
    const left = this.records.get(from);
    const arrived = this.records.get(to);
    if (!left || !arrived) return false;
    this.writeEvidence(arrived, {
      originalProvenance: left.originalProvenance,
      matchedProfileName: left.matchedProfileName,
      matchConfidence: left.matchConfidence,
      credentialSourceProfileName: left.credentialSourceProfileName,
      credentialSourceSlotKey: left.credentialSourceSlotKey,
      credentialSourceActivationEpoch: left.credentialSourceActivationEpoch,
      credentialOrigin: left.credentialOrigin,
      transitionId: left.transitionId,
      confirmedAssumedAt: left.confirmedAssumedAt,
      lastRefreshedAt: left.lastRefreshedAt,
    });
    this.writeObservation(arrived, { firstObservedAt: left.firstObservedAt });
    return true;
  }
  confirmReactivation(
    expected: SessionInstanceRef,
    expectedGeneration: number,
    witness: TransitionWitness,
  ): AwsSessionRecord | null {
    return this.confirmActivation(
      expected,
      expectedGeneration,
      witness,
      "replaced",
    );
  }
  confirmInPlaceReentry(
    expected: SessionInstanceRef,
    expectedGeneration: number,
    witness: TransitionWitness,
  ): AwsSessionRecord | null {
    return this.confirmActivation(
      expected,
      expectedGeneration,
      witness,
      "in-place",
    );
  }
  private advanceOnConfirmation(
    record: AwsSessionRecord,
    witness: TransitionWitness,
    kind: IncarnationAdvance,
  ): void {
    this.writeObservation(record, {
      ...advancedIncarnation(record, witness.observedAt, kind),
      ...(kind === "replaced" ? { sessionId: witness.sessionId ?? null } : {}),
      status: "active",
    });
  }
  private confirmActivation(
    expected: SessionInstanceRef,
    expectedGeneration: number,
    witness: TransitionWitness,
    kind: IncarnationAdvance,
  ): AwsSessionRecord | null {
    const record = this.records.get(expected.identitySlotKey);
    const resolution = resolveTransition(
      record ?? null,
      { kind: "activation", expected },
      null,
      witness,
    );
    if (!record || resolution.kind === "stale") return null;
    if (resolution.kind === "advance") {
      if (record.generation !== expectedGeneration) return null;
      this.advanceOnConfirmation(record, witness, kind);
    } else this.writeObservation(record, { status: "active" });
    this.writeObservation(record, { pendingContinuityBoundary: null });
    this.writeEvidence(record, {
      lastRefreshedAt: witness.observedAt,
      confirmedAssumedAt: witness.observedAt,
    });
    this.absent.delete(expected.identitySlotKey);
    return structuredClone(record);
  }
  confirmTransition(
    target: ConfirmedTransitionTarget,
    evidence: TransitionEvidenceInput,
    witness: TransitionWitness,
  ): TransitionConfirmation {
    const key =
      target.kind === "activation"
        ? target.expected.identitySlotKey
        : target.identitySlotKey;
    const record = this.records.get(key);
    const resolution = resolveTransition(
      record ?? null,
      target,
      evidence.transitionId,
      witness,
    );
    if (!record || resolution.kind === "stale")
      return {
        kind: "stale",
        reason: resolution.kind === "stale" ? resolution.reason : "no-record",
      };
    if (resolution.kind === "already")
      return { kind: "already", record: structuredClone(record) };
    if (resolution.kind === "advance")
      this.advanceOnConfirmation(record, witness, "replaced");
    this.writeObservation(record, { pendingContinuityBoundary: null });
    this.absent.delete(key);
    this.writeEvidence(record, {
      matchedProfileName: evidence.targetProfileName,
      matchConfidence: "confirmed",
      credentialSourceProfileName: evidence.credentialSourceProfileName,
      credentialSourceSlotKey: evidence.credentialSourceSlotKey,
      credentialSourceActivationEpoch:
        evidence.credentialSourceActivationEpoch ?? null,
      credentialOrigin: evidence.credentialOrigin ?? "switch",
      transitionId: evidence.transitionId,
      confirmedAssumedAt: evidence.confirmedAssumedAt,
      ...(evidence.credentialSourceSlotKey !== null &&
      evidence.credentialSourceProfileName !== null
        ? { originalProvenance: "managed_role" as const }
        : {}),
    });
    const observationHoldsExact =
      resolution.kind !== "advance" && record.expirationSource === "exact";
    if (
      evidence.credentialOrigin === "issue" &&
      typeof evidence.issuedExpiresAt === "number" &&
      !observationHoldsExact
    )
      this.writeObservation(record, {
        expiresAt: evidence.issuedExpiresAt,
        expirationSource: "issued",
      });
    else if (record.expirationSource === "unknown" && record.expiresAt === null)
      this.writeObservation(record, { expirationSource: "chained-timer" });
    return {
      kind: resolution.kind,
      record: structuredClone(record),
    };
  }
  confirmDeactivate(
    key: IdentitySlotKey,
    at = Date.now(),
  ): AwsSessionRecord | null {
    const record = this.records.get(key);
    if (!record || record.status === "inactive") return null;
    this.writeObservation(record, {
      status: "inactive",
      lastDeactivatedAt: at,
    });
    this.noteContinuityBoundary(record, {
      observedAt: at,
      reason: "confirmed-deactivation",
    });
    this.absent.add(key);
    return { ...record };
  }
  markExpired(key: IdentitySlotKey, at = Date.now()): AwsSessionRecord | null {
    const record = this.records.get(key);
    if (!record || record.status === "inactive" || record.status === "stale")
      return null;
    if (
      record.status === "expired" &&
      record.expiresAt !== null &&
      record.expiresAt <= at
    ) {
      this.writeObservation(record, {
        lastObservedAt: Math.max(record.lastObservedAt, at),
      });
      return structuredClone(record);
    }
    this.writeObservation(record, {
      status: "expired",
      expirationSource: "visible-expired",
      expiresAt: at,
      lastObservedAt: Math.max(record.lastObservedAt, at),
    });
    return structuredClone(record);
  }
  lapseExpired(now = Date.now()): AwsSessionRecord[] {
    const lapsed: AwsSessionRecord[] = [];
    for (const record of this.records.values()) {
      if (!lapsedByOwnExpiry(record, now)) continue;
      this.writeObservation(record, {
        status: "expired",
        lastObservedAt: Math.max(
          record.lastObservedAt,
          record.expiresAt ?? record.lastObservedAt,
        ),
      });
      this.noteContinuityBoundary(record, {
        observedAt: record.expiresAt ?? now,
        reason: "exact-expiry",
      });
      lapsed.push(structuredClone(record));
    }
    return lapsed;
  }
  markEnded(key: IdentitySlotKey, at = Date.now()): AwsSessionRecord | null {
    const record = this.records.get(key);
    if (!record || record.status !== "active") return null;
    this.writeObservation(record, {
      status: "ended",
      lastObservedAt: Math.max(record.lastObservedAt, at),
    });
    this.noteContinuityBoundary(record, {
      observedAt: at,
      reason: "authoritative-unlisted",
    });
    return structuredClone(record);
  }
  replace(records: ReadonlyArray<AwsSessionRecord>): void {
    this.records.clear();
    this.absent.clear();
    for (const record of records) {
      const clone = structuredClone(record);
      this.records.set(clone.identitySlotKey, clone);
      if (clone.status === "inactive") this.absent.add(clone.identitySlotKey);
    }
  }
}
export function reconcileTabs(
  registry: AwsSessionRegistry,
  tabs: ReadonlyArray<{ id: number; url?: string }>,
): Map<IdentitySlotKey, number[]> {
  const groups = new Map<IdentitySlotKey, number[]>();
  for (const tab of tabs) {
    const key = tab.url ? consoleSessionKey(tab.url) : null;
    if (key) groups.set(key, [...(groups.get(key) ?? []), tab.id]);
  }
  for (const record of registry.values())
    record.tabIds = [...(groups.get(record.identitySlotKey) ?? [])];
  return groups;
}
