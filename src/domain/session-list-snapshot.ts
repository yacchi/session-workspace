import { MAX_AWS_SESSIONS, type ListedSession } from "./console-federation";
import {
  identitySlotKeyOfLabel,
  normalizedPrincipal,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedSessionRow,
} from "./session";

export type ConsoleSessionListing =
  | { kind: "listed"; sessions: ReadonlyArray<ListedSession> }
  | { kind: "absent" }
  | { kind: "unavailable" };

export const slotKeyOfDifferentiator = (
  differentiator: string,
): IdentitySlotKey | null => identitySlotKeyOfLabel(differentiator);

const accountIdOf = (principalArn: string): string | null =>
  /^arn:[a-z0-9-]+:[a-z0-9-]+::(\d{12}):/i.exec(principalArn)?.[1] ?? null;

export const listedSessionForTarget = (
  sessions: ReadonlyArray<ListedSession>,
  accountRef: string,
  roleName: string,
): ListedSession | null => {
  const wanted = normalizedPrincipal(roleName);
  if (!wanted || !/^\d{12}$/.test(accountRef)) return null;
  const matches = sessions.filter(
    (session) =>
      accountIdOf(session.principalArn) === accountRef &&
      normalizedPrincipal(session.principalArn) === wanted,
  );
  return matches.length === 1 ? matches[0] : null;
};

const rowOf = (session: ListedSession): ObservedSessionRow | null => {
  const slotKey = slotKeyOfDifferentiator(session.differentiator);
  if (!slotKey) return null;
  return {
    slotKey,
    identity: {
      accountId: accountIdOf(session.principalArn),
      accountName: session.accountAlias,
      principal: session.principalArn,
    },
    isCurrent: false,
    expiresAt: session.expiresAt,
    sessionId: session.sessionId,
    authenticatedAt: session.authenticatedAt,
  };
};

export const snapshotFromSessionListing = (
  listing: ConsoleSessionListing,
  current: ObservedSessionRow | null,
  observedAt: number,
): AwsSessionSnapshot | null => {
  if (listing.kind === "unavailable") return null;
  if (listing.kind === "absent")
    return current === null
      ? null
      : {
          adapterVersion: 1,
          observedAt,
          current,
          otherSessions: [],
          awsReportedSessionCount: 1,
          canAddIdentity: false,
          multiSessionState: "disabled",
          enumerated: true,
          diagnostics: [],
        };
  const rows = listing.sessions
    .map(rowOf)
    .filter((row): row is ObservedSessionRow => row !== null);
  const listedCurrent = rows.find((row) => row.slotKey === current?.slotKey);
  return {
    adapterVersion: 1,
    observedAt,
    current:
      current && listedCurrent
        ? {
            ...current,
            expiresAt: listedCurrent.expiresAt,
            sessionId: listedCurrent.sessionId,
            authenticatedAt: listedCurrent.authenticatedAt,
          }
        : current,
    otherSessions: rows.filter((row) => row.slotKey !== current?.slotKey),
    awsReportedSessionCount: listing.sessions.length,
    canAddIdentity: listing.sessions.length < MAX_AWS_SESSIONS,
    multiSessionState: "enabled",
    enumerated: true,
    diagnostics: [],
  };
};
