import { isSessionInstanceRef, type SessionInstanceRef } from "./session";
import type {
  EntryDeclineReason,
  EntryPlan,
  IssuerCapability,
} from "./session-projection";

export const ENTRY_DECISION_LOG_SCHEMA_VERSION = 2 as const;

export interface EntryDecisionRecord {
  target: SessionInstanceRef;
  source: SessionInstanceRef | null;
  route: EntryPlan["route"];
  declineReason: EntryDeclineReason | null;
  depth: number;
  sourceCandidates: SessionInstanceRef[];
  observedAt: number;
  configurationRevision: number;
  issuer: IssuerCapability;
  issuerObservedAt: number | null;
  issuerExpiresAt: number | null;
}

export interface EntryDecisionLog {
  schemaVersion: typeof ENTRY_DECISION_LOG_SCHEMA_VERSION;
  decisions: EntryDecisionRecord[];
}

export const entryDecisionsOf = (
  plans: Iterable<EntryPlan>,
): EntryDecisionRecord[] =>
  [...plans].map((plan) => ({
    target: plan.decision.target,
    source: plan.source,
    route: plan.route,
    declineReason: plan.declineReason,
    depth: plan.depth,
    sourceCandidates: plan.decision.sourceCandidates,
    observedAt: plan.decision.observedAt,
    configurationRevision: plan.decision.configurationRevision,
    issuer: plan.decision.issuer.capability,
    issuerObservedAt: plan.decision.issuer.observedAt,
    issuerExpiresAt: plan.decision.issuer.expiresAt,
  }));

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const wholeNumber = (value: unknown): boolean =>
  typeof value === "number" && Number.isSafeInteger(value);
const nullableMoment = (value: unknown): boolean =>
  value === null || wholeNumber(value);

const ROUTES = new Set(["from-session", "reissue", "detached"]);
const ISSUERS = new Set(["available", "unavailable", "unknown"]);

const validRecord = (value: unknown): value is EntryDecisionRecord =>
  plain(value) &&
  isSessionInstanceRef(value.target) &&
  (value.source === null || isSessionInstanceRef(value.source)) &&
  ROUTES.has(String(value.route)) &&
  (value.declineReason === null || typeof value.declineReason === "string") &&
  wholeNumber(value.depth) &&
  Array.isArray(value.sourceCandidates) &&
  value.sourceCandidates.every(isSessionInstanceRef) &&
  wholeNumber(value.observedAt) &&
  wholeNumber(value.configurationRevision) &&
  ISSUERS.has(String(value.issuer)) &&
  nullableMoment(value.issuerObservedAt) &&
  nullableMoment(value.issuerExpiresAt);

export const validateEntryDecisionLog = (
  value: unknown,
): value is EntryDecisionLog =>
  plain(value) &&
  value.schemaVersion === ENTRY_DECISION_LOG_SCHEMA_VERSION &&
  Array.isArray(value.decisions) &&
  value.decisions.every(validRecord);

export type EntryDecisionStaleReason =
  | "target-not-held"
  | "slot-reused"
  | "configuration-changed"
  | "issuer-observation-expired";
export type EntryDecisionFreshness =
  | { kind: "current" }
  | { kind: "stale"; reason: EntryDecisionStaleReason };

export interface EntryDecisionWorld {
  heldInstances: ReadonlyArray<SessionInstanceRef>;
  configurationRevision: number | null;
  now: number;
}

export const entryDecisionFreshnessOf = (
  decision: EntryDecisionRecord,
  world: EntryDecisionWorld,
): EntryDecisionFreshness => {
  const held = world.heldInstances.find(
    (instance) => instance.identitySlotKey === decision.target.identitySlotKey,
  );
  if (!held) return { kind: "stale", reason: "target-not-held" };
  if (held.activationEpoch !== decision.target.activationEpoch)
    return { kind: "stale", reason: "slot-reused" };
  if (world.configurationRevision !== decision.configurationRevision)
    return { kind: "stale", reason: "configuration-changed" };
  if (
    decision.issuerExpiresAt !== null &&
    decision.issuerExpiresAt <= world.now
  )
    return { kind: "stale", reason: "issuer-observation-expired" };
  return { kind: "current" };
};
