import type {
  LifecycleActionRecord,
  PendingRecovery,
} from "../domain/lifecycle";
import {
  isRolePrincipal,
  normalizedPrincipal,
  sessionInstanceRef,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../domain/session";
import type {
  EntryPlan,
  SessionAttributionView,
} from "../domain/session-projection";
import type {
  LifecycleActionViewRow,
  RecoveryCommandKind,
  RecoveryViewRow,
  SessionRowCommandKind,
  SessionViewCommand,
  SessionViewRow,
} from "../shared/session-view-messages";

export const publishedExpiryOf = (
  record: Pick<AwsSessionRecord, "expirationSource" | "expiresAt">,
): number | null =>
  record.expirationSource === "exact" || record.expirationSource === "issued"
    ? record.expiresAt
    : null;

const ROWED: ReadonlyArray<AwsSessionRecord["status"]> = [
  "active",
  "expired",
  "inactive",
];
export const isRowedStatus = (
  status: AwsSessionRecord["status"],
): status is SessionViewRow["status"] => ROWED.includes(status);

export const sessionViewCommandKindsOf = (
  record: Pick<AwsSessionRecord, "status" | "identity">,
  plan: Pick<EntryPlan, "route">,
): SessionRowCommandKind[] => {
  const kinds: SessionRowCommandKind[] = [];
  if (record.status === "active" && isRolePrincipal(record.identity.principal))
    kinds.push("START_SIGN_OUT");
  if (record.status === "inactive" && plan.route === "from-session")
    kinds.push("START_HARD_REACTIVATION");
  return kinds;
};

export const recoveryViewCommandKindsOf = (
  recovery: Pick<PendingRecovery, "state" | "failureCode">,
): RecoveryCommandKind[] => {
  if (recovery.state === "completed" || recovery.state === "failed") return [];
  if (recovery.state !== "manual_fallback") return ["RETURN_TO_WORKING_ROLE"];
  return recovery.failureCode === "RESULT_SLOT_CHANGED"
    ? ["CONFIRM_DIFFERENT_SLOT_RECOVERY"]
    : ["SHOW_MANUAL_RECOVERY"];
};

export const sessionViewRowOf = (
  record: AwsSessionRecord,
  plan: EntryPlan,
  attribution: SessionAttributionView,
  commands: SessionViewCommand[],
): SessionViewRow => {
  const attributed = attribution.of(record);
  return {
    rowId: record.identitySlotKey,
    instance: sessionInstanceRef(record),
    parent: plan.source,
    depth: plan.depth,
    route: plan.route,
    status: record.status as SessionViewRow["status"],
    attribution: attributed.resolution,
    profileName: attributed.profileName,
    entryProfileName: plan.resolution.entryProfileName,
    resolution: plan.resolution.basis,
    accountId: record.identity.accountId,
    principalLabel: normalizedPrincipal(record.identity.principal),
    expiresAt: publishedExpiryOf(record),
    commands,
  };
};

export const sessionViewRowsOf = (
  records: ReadonlyArray<AwsSessionRecord>,
  plans: ReadonlyMap<IdentitySlotKey, EntryPlan>,
  attribution: SessionAttributionView,
  commandsFor: (
    record: AwsSessionRecord,
    plan: EntryPlan,
  ) => SessionViewCommand[],
): SessionViewRow[] => {
  const bySlot = new Map(
    records.map((record) => [record.identitySlotKey, record]),
  );
  const rows: SessionViewRow[] = [];
  for (const [key, plan] of plans) {
    const record = bySlot.get(key);
    if (!record || !isRowedStatus(record.status)) continue;
    rows.push(
      sessionViewRowOf(record, plan, attribution, commandsFor(record, plan)),
    );
  }
  return rows;
};

export const recoveryViewRowsOf = (
  recoveries: ReadonlyArray<PendingRecovery>,
  rows: ReadonlyArray<SessionViewRow>,
  commandsFor: (recovery: PendingRecovery) => SessionViewCommand[],
): RecoveryViewRow[] => {
  const drawn = new Map(rows.map((row) => [row.rowId, row]));
  const out: RecoveryViewRow[] = [];
  for (const recovery of recoveries) {
    const row = drawn.get(recovery.targetIdentitySlotKey);
    if (!row) continue;
    out.push({
      targetRowId: recovery.targetIdentitySlotKey,
      target: {
        identitySlotKey: recovery.targetIdentitySlotKey,
        activationEpoch: recovery.activationEpochBefore,
      },
      state: recovery.state,
      expiresAt: recovery.expiresAt,
      commands: commandsFor(recovery),
    });
  }
  return out;
};

export const lifecycleActionViewRowsOf = (
  actions: ReadonlyArray<LifecycleActionRecord>,
  rows: ReadonlyArray<SessionViewRow>,
  recoveries: ReadonlyArray<RecoveryViewRow>,
): LifecycleActionViewRow[] => {
  const drawn = new Map(rows.map((row) => [row.rowId, row]));
  const offered = new Map<IdentitySlotKey, Set<string>>();
  const note = (
    slot: IdentitySlotKey,
    commands: ReadonlyArray<SessionViewCommand>,
  ) => {
    const kinds = offered.get(slot) ?? new Set<string>();
    for (const command of commands) kinds.add(command.kind);
    offered.set(slot, kinds);
  };
  for (const row of rows) note(row.rowId, row.commands);
  for (const recovery of recoveries)
    note(recovery.targetRowId, recovery.commands);
  const out: LifecycleActionViewRow[] = [];
  for (const action of actions) {
    if (!drawn.has(action.targetIdentitySlotKey)) continue;
    out.push({
      targetRowId: action.targetIdentitySlotKey,
      target: {
        identitySlotKey: action.targetIdentitySlotKey,
        activationEpoch: action.activationEpoch,
      },
      kind: action.kind,
      state: action.state,
      failureCode: action.failureCode,
      retry:
        offered.get(action.targetIdentitySlotKey)?.has(action.kind) ?? false,
    });
  }
  return out;
};
