import {
  identifiedProfileName,
  lapsedByOwnExpiry,
  sourceSlotKeyOf,
} from "./session";
import { transitionEvidenceOf } from "./session-projection";
import type {
  ObservedIdentity,
  ObservedSessionRow,
  AwsSessionRecord,
  AwsSessionSnapshot,
  IdentitySlotKey,
} from "./session";

export type SessionPresence = "listed" | "unlisted" | "unknown";

export const presenceOf = (
  key: IdentitySlotKey,
  snapshot: AwsSessionSnapshot | null,
): SessionPresence => {
  if (!snapshot?.enumerated) return "unknown";
  return [snapshot.current, ...snapshot.otherSessions].some(
    (row) => row?.slotKey === key,
  )
    ? "listed"
    : "unlisted";
};

export const BASIS_EXPIRY_MARGIN_MS = 60 * 1000;

export type SessionDriftKind =
  | "believed-active-but-unlisted"
  | "believed-ended-but-listed"
  | "listed-without-record"
  | "outlives-its-basis"
  | "renewal-left-session-unchanged"
  | "renewal-moved-the-slot"
  | "console-kind-disagreement";

export const SESSION_DRIFT_DIAGNOSTIC_CODE: Record<SessionDriftKind, string> = {
  "believed-active-but-unlisted": "SESSION_BELIEVED_ACTIVE_BUT_UNLISTED",
  "believed-ended-but-listed": "SESSION_BELIEVED_ENDED_BUT_LISTED",
  "outlives-its-basis": "SESSION_OUTLIVES_ITS_BASIS",
  "renewal-left-session-unchanged": "RENEWAL_LEFT_SESSION_UNCHANGED",
  "renewal-moved-the-slot": "RENEWAL_MOVED_THE_SLOT",
  "console-kind-disagreement": "CONSOLE_KIND_DISAGREEMENT",
  "listed-without-record": "SESSION_LISTED_WITHOUT_RECORD",
};

export interface MovedSession {
  from: IdentitySlotKey;
  to: IdentitySlotKey;
}
const sameKnownIdentity = (
  left: ObservedIdentity,
  right: ObservedIdentity,
): boolean =>
  Boolean(
    left.accountId &&
      left.accountId === right.accountId &&
      left.principal &&
      left.principal === right.principal,
  );
export const findMovedSessions = (
  records: ReadonlyArray<AwsSessionRecord>,
  snapshot: AwsSessionSnapshot | null,
): MovedSession[] => {
  if (!snapshot?.enumerated) return [];
  const listed = [snapshot.current, ...snapshot.otherSessions].filter(
    (row): row is ObservedSessionRow => row !== null,
  );
  const held = new Set(records.map((record) => record.identitySlotKey));
  const departed = records.filter(
    (record) =>
      record.status === "active" &&
      identifiedProfileName(record) !== null &&
      presenceOf(record.identitySlotKey, snapshot) === "unlisted",
  );

  const moved: MovedSession[] = [];
  for (const row of listed) {
    if (held.has(row.slotKey)) continue;
    const candidates = departed.filter(
      (record) =>
        sameKnownIdentity(record.identity, row.identity) &&
        !moved.some((item) => item.from === record.identitySlotKey),
    );
    if (candidates.length === 1)
      moved.push({ from: candidates[0].identitySlotKey, to: row.slotKey });
  }
  return moved;
};

export interface SessionDrift {
  kind: SessionDriftKind;
  identitySlotKey: IdentitySlotKey | null;
  status: AwsSessionRecord["status"] | null;
}

export const findSessionDrift = (
  records: ReadonlyArray<AwsSessionRecord>,
  snapshot: AwsSessionSnapshot | null,
  now = Date.now(),
): SessionDrift[] => {
  if (!snapshot?.enumerated) return [];
  const listed = new Set<IdentitySlotKey>(
    [snapshot.current, ...snapshot.otherSessions]
      .filter((row) => row !== null)
      .map((row) => row.slotKey),
  );
  const found: SessionDrift[] = [];
  const known = new Set<IdentitySlotKey>();
  for (const record of records) {
    known.add(record.identitySlotKey);
    if (record.status === "stale") continue;
    const present = listed.has(record.identitySlotKey);
    if (record.status === "active" && !present)
      found.push({
        kind: "believed-active-but-unlisted",
        identitySlotKey: record.identitySlotKey,
        status: record.status,
      });
    else if (
      (record.status === "expired" || record.status === "inactive") &&
      present &&
      !lapsedByOwnExpiry({ ...record, status: "active" }, now)
    )
      found.push({
        kind: "believed-ended-but-listed",
        identitySlotKey: record.identitySlotKey,
        status: record.status,
      });
  }
  const rowBySlot = new Map(
    [snapshot.current, ...snapshot.otherSessions]
      .filter((row) => row !== null)
      .map((row) => [row.slotKey, row] as const),
  );
  for (const record of records) {
    if (record.status !== "active") continue;
    const mine = rowBySlot.get(record.identitySlotKey);
    const source = transitionEvidenceOf(record).source;
    const basis = source && rowBySlot.get(sourceSlotKeyOf(source));
    if (
      mine &&
      basis &&
      typeof mine.expiresAt === "number" &&
      typeof basis.expiresAt === "number" &&
      mine.expiresAt > basis.expiresAt + BASIS_EXPIRY_MARGIN_MS
    )
      found.push({
        kind: "outlives-its-basis",
        identitySlotKey: mine.slotKey,
        status: record.status,
      });
  }
  for (const key of listed)
    if (!known.has(key))
      found.push({
        kind: "listed-without-record",
        identitySlotKey: key,
        status: null,
      });
  return found;
};

export const witnessRenewal = (
  slotKey: IdentitySlotKey,
  before: ObservedSessionRow | null,
  after: ObservedSessionRow | null,
): SessionDrift[] => {
  if (before && !after)
    return [
      {
        kind: "renewal-moved-the-slot",
        identitySlotKey: slotKey,
        status: null,
      },
    ];
  if (!before || !after || !before.sessionId || !after.sessionId) return [];
  return before.sessionId === after.sessionId
    ? [
        {
          kind: "renewal-left-session-unchanged",
          identitySlotKey: slotKey,
          status: null,
        },
      ]
    : [];
};

export const witnessConsoleKind = (
  decided: "multi" | "single" | "unknown",
  tabsCarrySlotLabels: boolean | null,
): SessionDrift[] => {
  if (decided === "unknown") return [];
  const expected = decided === "multi";
  const disagrees =
    tabsCarrySlotLabels !== null && tabsCarrySlotLabels !== expected;
  return disagrees
    ? [
        {
          kind: "console-kind-disagreement",
          identitySlotKey: null,
          status: null,
        },
      ]
    : [];
};
