import {
  inferSessionLabel,
  type SessionDisplayLabel,
} from "./session-label-service";
import type { ResolvedRoleProfile } from "../domain/configuration";
import {
  AwsSessionRegistry,
  isSingleSessionKey,
  reconcileTabs,
  type AwsSessionSnapshot,
  type AwsSessionRecord,
  type ContinuityBoundary,
  type IdentitySlotKey,
} from "../domain/session";
import {
  findMovedSessions,
  findSessionDrift,
  presenceOf,
  type SessionDrift,
  type SessionPresence,
} from "../domain/session-drift";
import { transitionEvidenceOf } from "../domain/session-projection";

export interface SessionWorkspaceSnapshot {
  canReturnToBasis: boolean;
  awsReportedSessionCount: number | null;
  observedTabCount: number;
  trackedSessionCount: number;
  multiSessionState: AwsSessionSnapshot["multiSessionState"];
  canAddIdentity: boolean | null;
  capacity: "available" | "full" | "unknown";
  sessions: Array<{
    identitySlotKey: IdentitySlotKey;
    label: SessionDisplayLabel | null;
    accountId: string | null;
    principal: string | null;
    tabCount: number;
    here: boolean;
    presence: SessionPresence;
  }>;
}
export interface ContinuityFence {
  identitySlotKey: IdentitySlotKey;
  boundary: ContinuityBoundary;
  observedAt: number;
}
export class SessionReconciler {
  constructor(
    public readonly registry = new AwsSessionRegistry(),
    private readonly onDrift: (
      drift: ReadonlyArray<SessionDrift>,
    ) => void = () => {},
    private readonly onContinuityFence: (
      fences: ReadonlyArray<ContinuityFence>,
    ) => void = () => {},
  ) {}
  reconcile(
    tabs: ReadonlyArray<{ id: number; url?: string }>,
    snapshot: AwsSessionSnapshot | null,
    profiles: ReadonlyArray<ResolvedRoleProfile>,
    configurationRevision = 1,
    frontSlotKey: IdentitySlotKey | null = null,
  ): SessionWorkspaceSnapshot {
    const groups = reconcileTabs(this.registry, tabs);
    const drift = findSessionDrift(this.registry.values(), snapshot);
    if (drift.length > 0) this.onDrift(drift);
    const moved = findMovedSessions(this.registry.values(), snapshot);
    const fenced: ContinuityFence[] = [];
    if (snapshot)
      for (const row of [snapshot.current, ...snapshot.otherSessions])
        if (row) {
          const outcome = this.registry.observation.observe({
            key: row.slotKey,
            identity: row.identity,
            observedAt: snapshot.observedAt,
            sessionId: row.sessionId ?? null,
            expiresAt: row.expiresAt,
            requireLiveListing: true,
          });
          if (
            outcome.continuity.kind === "continuity-unknown" &&
            outcome.continuity.consumed
          )
            fenced.push({
              identitySlotKey: row.slotKey,
              boundary: outcome.continuity.consumed,
              observedAt: snapshot.observedAt,
            });
        }
    if (fenced.length > 0) this.onContinuityFence(fenced);
    for (const step of moved)
      this.registry.evidence.adoptEvidenceOfMovedSession(step.from, step.to);
    if (snapshot?.enumerated)
      for (const record of this.registry.values())
        if (
          record.status === "active" &&
          presenceOf(record.identitySlotKey, snapshot) === "unlisted"
        )
          this.registry.observation.markEnded(
            record.identitySlotKey,
            snapshot.observedAt,
          );
    for (const record of this.registry.values())
      record.tabIds = [...(groups.get(record.identitySlotKey) ?? [])];
    const records = this.registry.values().filter((r) => r.status !== "stale");
    const count = snapshot?.awsReportedSessionCount ?? null;
    const here = frontSlotKey;
    const provenanceOf = (key: IdentitySlotKey) => {
      const record = records.find((item) => item.identitySlotKey === key);
      return record ? transitionEvidenceOf(record).provenance : "unknown";
    };
    const canReturnToBasis =
      here === null
        ? false
        : isSingleSessionKey(here)
          ? provenanceOf(here) === "managed_role" ||
            provenanceOf(here) === "unknown"
          : records.some(
              (record) =>
                transitionEvidenceOf(record).provenance === "original" &&
                record.status === "active" &&
                record.identitySlotKey !== here,
            );
    return {
      canReturnToBasis,
      awsReportedSessionCount: count,
      observedTabCount: [...groups.values()].reduce(
        (total, ids) => total + ids.length,
        0,
      ),
      trackedSessionCount: records.length,
      multiSessionState: snapshot?.multiSessionState ?? "unknown",
      canAddIdentity: snapshot?.canAddIdentity ?? null,
      capacity: count === null ? "unknown" : count >= 5 ? "full" : "available",
      sessions: records.map((r) => ({
        identitySlotKey: r.identitySlotKey,
        label: inferSessionLabel(
          r.identity,
          r,
          profiles,
          configurationRevision,
        ),
        accountId: r.identity.accountId,
        principal: r.identity.principal,
        tabCount: r.tabIds.length,
        here: r.identitySlotKey === frontSlotKey,
        presence: presenceOf(r.identitySlotKey, snapshot),
      })),
    };
  }
  records(): AwsSessionRecord[] {
    return this.registry.values();
  }
}
