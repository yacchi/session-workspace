import { hasExactKeys, keysOf, membersOf } from "./exact-keys";
import { IDENTITY_CENTER_AUTHORIZATION_TTL_MS } from "./identity-center-authorization";
import {
  addressedBy,
  isIdentitySlotKey,
  isSingleSessionKey,
  isSlotOccupancy,
  type IdentitySlotKey,
  type SessionBinding,
  type SlotOccupancy,
} from "./session";

export const LIFECYCLE_TTL_MS = 15 * 60 * 1000;
export const RECOVERY_TTL_MS = 15 * 60 * 1000;

export type LifecycleKind =
  | "sign_out"
  | "automatic_reentry"
  | "expired_recovery"
  | "hard_renewal"
  | "multi_session_enable";
export type LifecycleState =
  | "requested"
  | "native_control_opened"
  | "awaiting_user_action"
  | "aws_state_observed"
  | "confirmed"
  | "manual_fallback"
  | "expired"
  | "cancelled";
export type LifecycleFailureCode =
  | "CONFIGURATION_CHANGED"
  | "TARGET_UNSAFE"
  | "TARGET_AMBIGUOUS"
  | "SOURCE_UNAVAILABLE"
  | "SOURCE_AMBIGUOUS"
  | "CAPACITY_UNAVAILABLE"
  | "NATIVE_CONTROL_UNAVAILABLE"
  | "NATIVE_DIALOG_MISMATCH"
  | "AWS_STATE_UNCONFIRMED"
  | "FORM_STALE"
  | "RESULT_SLOT_CHANGED"
  | "RETURN_URL_CHANGED"
  | "ADAPTER_UNSUPPORTED"
  | "OPERATION_EXPIRED"
  | "ISSUE_DECLINED"
  | "ISSUE_SIGN_IN_REQUIRED"
  | "ISSUE_NOT_ISSUABLE"
  | "ISSUE_SESSION_LIMIT"
  | "ISSUE_UNREACHABLE";

export interface LifecycleEvidence {
  snapshotObservedAt: number | null;
  awsReportedCountBefore: number | null;
  awsReportedCountAfter: number | null;
  targetPresentBefore: boolean | null;
  targetPresentAfter: boolean | null;
  dialogTargetVerifiedAt: number | null;
  nativeControlVerifiedAt: number | null;
  formVerifiedAt: number | null;
  consumedAt: number | null;
  resultObservedAt: number | null;
  resultIdentitySlotKey: IdentitySlotKey | null;
}

export interface PendingLifecycleOperation {
  schemaVersion: 1;
  operationId: string;
  kind: LifecycleKind;
  configurationRevision: number;
  targetProfileName: string | null;
  targetIdentitySlotKey: IdentitySlotKey | null;
  generationBefore: number | null;
  activationEpochBefore: number | null;
  userRequestedAt: number;
  expiresAt: number;
  nativeTabId: number | null;
  state: LifecycleState;
  failureCode: LifecycleFailureCode | null;
  evidence: LifecycleEvidence;
}

export const lifecycleTargetBinding = (
  operation: Pick<
    PendingLifecycleOperation,
    "targetIdentitySlotKey" | "generationBefore" | "activationEpochBefore"
  >,
): SessionBinding | null =>
  operation.targetIdentitySlotKey === null ||
  operation.generationBefore === null ||
  operation.activationEpochBefore === null
    ? null
    : {
        target: {
          identitySlotKey: operation.targetIdentitySlotKey,
          activationEpoch: operation.activationEpochBefore,
        },
        generation: operation.generationBefore,
      };

export type RecoveryState =
  | "detected"
  | "authorized"
  | "switching"
  | "target-confirmed"
  | "reloading"
  | "manual_fallback"
  | "completed"
  | "failed";

export type SessionRowCommandKind =
  | "START_SIGN_OUT"
  | "START_HARD_REACTIVATION";
export type RecoveryCommandKind =
  | "RETURN_TO_WORKING_ROLE"
  | "SHOW_MANUAL_RECOVERY"
  | "CONFIRM_DIFFERENT_SLOT_RECOVERY";
export type SessionViewCommandKind =
  | SessionRowCommandKind
  | RecoveryCommandKind;

export const PENDING_RECOVERY_SCHEMA_VERSION = 2 as const;

export interface PendingRecovery {
  schemaVersion: typeof PENDING_RECOVERY_SCHEMA_VERSION;
  operationId: string;
  initiatingTabId: number;
  targetProfileName: string;
  targetIdentitySlotKey: IdentitySlotKey;
  generationBefore: number;
  activationEpochBefore: number;
  sourceProfileName: string | null;
  sourceIdentitySlotKey: IdentitySlotKey | null;
  returnUrl: string;
  capturedAt: number;
  expiresAt: number;
  reentryTabId: number | null;
  configurationRevision: number | null;
  state: RecoveryState;
  authorizedAt: number | null;
  formVerifiedAt: number | null;
  consumedAt: number | null;
  submittedAt: number | null;
  targetConfirmedAt: number | null;
  resultingIdentitySlotKey: IdentitySlotKey | null;
  differentSlotConfirmedAt: number | null;
  failureCode: LifecycleFailureCode | null;
  occupancyBefore: SlotOccupancy | null;
}

export const TAB_RECOVERY_SCHEMA_VERSION = 2 as const;

export interface TabRecoveryState {
  schemaVersion: typeof TAB_RECOVERY_SCHEMA_VERSION;
  tabId: number;
  identitySlotKey: IdentitySlotKey;
  capturedUrl: string;
  capturedAt: number;
  expiresAt: number;
  expiredAtActivationEpoch: number;
  restorePending: boolean;
  lastReloadedActivationEpoch: number | null;
  lastReloadedAt: number | null;
  lastExpiredObservationAt: number;
}

const tabRecoveryParent = (
  identitySlotKey: IdentitySlotKey,
  expiresAt: number,
): string => `${identitySlotKey}\u0000${expiresAt}`;

export const recoveryParentsOf = (
  recoveries: ReadonlyArray<
    Pick<PendingRecovery, "targetIdentitySlotKey" | "expiresAt">
  >,
): ReadonlySet<string> =>
  new Set(
    recoveries.map((item) =>
      tabRecoveryParent(item.targetIdentitySlotKey, item.expiresAt),
    ),
  );

export const retainTabRecovery = (
  tab: Pick<
    TabRecoveryState,
    "identitySlotKey" | "expiresAt" | "restorePending"
  >,
  recoveryParents: ReadonlySet<string>,
  now: number | null,
): boolean =>
  (now === null || tab.expiresAt > now) &&
  (tab.restorePending ||
    recoveryParents.has(tabRecoveryParent(tab.identitySlotKey, tab.expiresAt)));

const lifecycleKinds = new Set<LifecycleKind>([
  "sign_out",
  "automatic_reentry",
  "expired_recovery",
  "hard_renewal",
  "multi_session_enable",
]);
const lifecycleStates = new Set<LifecycleState>([
  "requested",
  "native_control_opened",
  "awaiting_user_action",
  "aws_state_observed",
  "confirmed",
  "manual_fallback",
  "expired",
  "cancelled",
]);
export const LIFECYCLE_FAILURE_CODES = membersOf<LifecycleFailureCode>({
  CONFIGURATION_CHANGED: true,
  TARGET_UNSAFE: true,
  TARGET_AMBIGUOUS: true,
  SOURCE_UNAVAILABLE: true,
  SOURCE_AMBIGUOUS: true,
  CAPACITY_UNAVAILABLE: true,
  NATIVE_CONTROL_UNAVAILABLE: true,
  NATIVE_DIALOG_MISMATCH: true,
  AWS_STATE_UNCONFIRMED: true,
  FORM_STALE: true,
  RESULT_SLOT_CHANGED: true,
  RETURN_URL_CHANGED: true,
  ADAPTER_UNSUPPORTED: true,
  OPERATION_EXPIRED: true,
  ISSUE_DECLINED: true,
  ISSUE_SIGN_IN_REQUIRED: true,
  ISSUE_NOT_ISSUABLE: true,
  ISSUE_SESSION_LIMIT: true,
  ISSUE_UNREACHABLE: true,
});
const lifecycleFailures = new Set<LifecycleFailureCode>(
  LIFECYCLE_FAILURE_CODES,
);
export type IssueDeclineCode =
  | "ISSUE_DECLINED"
  | "ISSUE_SIGN_IN_REQUIRED"
  | "ISSUE_NOT_ISSUABLE"
  | "ISSUE_SESSION_LIMIT"
  | "ISSUE_UNREACHABLE";
const issueDeclineCodes = new Set<LifecycleFailureCode>(
  membersOf<IssueDeclineCode>({
    ISSUE_DECLINED: true,
    ISSUE_SIGN_IN_REQUIRED: true,
    ISSUE_NOT_ISSUABLE: true,
    ISSUE_SESSION_LIMIT: true,
    ISSUE_UNREACHABLE: true,
  }),
);
export const isIssueDeclineCode = (
  code: LifecycleFailureCode | null,
): code is IssueDeclineCode => code !== null && issueDeclineCodes.has(code);
export const issueDeclineCode = (refusal: {
  code: LifecycleFailureCode;
  because?: string;
}): LifecycleFailureCode => {
  if (refusal.code !== "ISSUE_DECLINED") {
    return refusal.code;
  }
  switch (refusal.because) {
    case "IDENTITY_CENTER_AUTHORIZATION_REQUIRED":
      return "ISSUE_SIGN_IN_REQUIRED";
    case "TARGET_NOT_CONFIGURED":
      return "ISSUE_NOT_ISSUABLE";
    case "CONSOLE_SWITCH_SESSION_LIMIT_REACHED":
      return "ISSUE_SESSION_LIMIT";
    case "SOURCE_IDENTITY_UNAVAILABLE":
    case "CONSOLE_SWITCH_ENDPOINT_UNANSWERED":
      return "ISSUE_UNREACHABLE";
    default:
      return "ISSUE_DECLINED";
  }
};
const recoveryStates = new Set<RecoveryState>([
  "detected",
  "authorized",
  "switching",
  "target-confirmed",
  "reloading",
  "manual_fallback",
  "completed",
  "failed",
]);
export const signOutIsWitnessed = (
  targetIdentitySlotKey: IdentitySlotKey | null,
  evidence: LifecycleEvidence,
): boolean => {
  if (
    evidence.targetPresentBefore !== true ||
    evidence.targetPresentAfter !== false ||
    evidence.snapshotObservedAt === null
  )
    return false;
  if (
    targetIdentitySlotKey !== null &&
    isSingleSessionKey(targetIdentitySlotKey)
  )
    return true;
  return (
    evidence.awsReportedCountBefore !== null &&
    evidence.awsReportedCountAfter !== null &&
    evidence.awsReportedCountAfter < evidence.awsReportedCountBefore
  );
};

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const safePositive = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
const safeNonNegative = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;
const nullableTime = (value: unknown): boolean =>
  value === null || safeNonNegative(value);
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,100}$/.test(value);
const validProfile = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 120;
export { isIdentitySlotKey };
const LIFECYCLE_OPERATION_KEYS = keysOf<PendingLifecycleOperation>({
  schemaVersion: "required",
  operationId: "required",
  kind: "required",
  configurationRevision: "required",
  targetProfileName: "required",
  targetIdentitySlotKey: "required",
  generationBefore: "required",
  activationEpochBefore: "required",
  userRequestedAt: "required",
  expiresAt: "required",
  nativeTabId: "required",
  state: "required",
  failureCode: "required",
  evidence: "required",
});
const LIFECYCLE_EVIDENCE_KEYS = keysOf<LifecycleEvidence>({
  snapshotObservedAt: "required",
  awsReportedCountBefore: "required",
  awsReportedCountAfter: "required",
  targetPresentBefore: "required",
  targetPresentAfter: "required",
  dialogTargetVerifiedAt: "required",
  nativeControlVerifiedAt: "required",
  formVerifiedAt: "required",
  consumedAt: "required",
  resultObservedAt: "required",
  resultIdentitySlotKey: "required",
});
const RECOVERY_KEYS = keysOf<PendingRecovery>({
  schemaVersion: "required",
  operationId: "required",
  initiatingTabId: "required",
  targetProfileName: "required",
  targetIdentitySlotKey: "required",
  generationBefore: "required",
  activationEpochBefore: "required",
  sourceProfileName: "required",
  sourceIdentitySlotKey: "required",
  returnUrl: "required",
  capturedAt: "required",
  expiresAt: "required",
  reentryTabId: "required",
  configurationRevision: "required",
  state: "required",
  authorizedAt: "required",
  formVerifiedAt: "required",
  consumedAt: "required",
  submittedAt: "required",
  targetConfirmedAt: "required",
  resultingIdentitySlotKey: "required",
  differentSlotConfirmedAt: "required",
  failureCode: "required",
  occupancyBefore: "required",
});
const TAB_RECOVERY_KEYS = keysOf<TabRecoveryState>({
  schemaVersion: "required",
  tabId: "required",
  identitySlotKey: "required",
  capturedUrl: "required",
  capturedAt: "required",
  expiresAt: "required",
  expiredAtActivationEpoch: "required",
  restorePending: "required",
  lastReloadedActivationEpoch: "required",
  lastReloadedAt: "required",
  lastExpiredObservationAt: "required",
});

const emptyEvidence = (): LifecycleEvidence => ({
  snapshotObservedAt: null,
  awsReportedCountBefore: null,
  awsReportedCountAfter: null,
  targetPresentBefore: null,
  targetPresentAfter: null,
  dialogTargetVerifiedAt: null,
  nativeControlVerifiedAt: null,
  formVerifiedAt: null,
  consumedAt: null,
  resultObservedAt: null,
  resultIdentitySlotKey: null,
});

export const createLifecycleOperation = (input: {
  operationId: string;
  kind: LifecycleKind;
  configurationRevision: number;
  targetProfileName?: string;
  targetIdentitySlotKey?: IdentitySlotKey;
  generationBefore?: number;
  activationEpochBefore?: number;
  nativeTabId?: number;
  requestedAt?: number;
}): PendingLifecycleOperation => {
  const userRequestedAt = input.requestedAt ?? Date.now();
  return {
    schemaVersion: 1,
    operationId: input.operationId,
    kind: input.kind,
    configurationRevision: input.configurationRevision,
    targetProfileName: input.targetProfileName ?? null,
    targetIdentitySlotKey: input.targetIdentitySlotKey ?? null,
    generationBefore: input.generationBefore ?? null,
    activationEpochBefore: input.activationEpochBefore ?? null,
    userRequestedAt,
    expiresAt: userRequestedAt + LIFECYCLE_TTL_MS,
    nativeTabId: input.nativeTabId ?? null,
    state: "requested",
    failureCode: null,
    evidence: emptyEvidence(),
  };
};

const nextLifecycleState: Record<
  Exclude<
    LifecycleState,
    "confirmed" | "manual_fallback" | "expired" | "cancelled"
  >,
  LifecycleState
> = {
  requested: "native_control_opened",
  native_control_opened: "awaiting_user_action",
  awaiting_user_action: "aws_state_observed",
  aws_state_observed: "confirmed",
};

export const isFinalLifecycleState = (state: LifecycleState): boolean =>
  ["confirmed", "manual_fallback", "expired", "cancelled"].includes(state);

export const advanceLifecycleOperation = (
  operation: PendingLifecycleOperation,
  state: LifecycleState,
  patch: Partial<
    Pick<PendingLifecycleOperation, "nativeTabId" | "failureCode" | "evidence">
  > = {},
): PendingLifecycleOperation => {
  if (isFinalLifecycleState(operation.state))
    throw new Error("LIFECYCLE_TERMINAL");
  const failure = ["manual_fallback", "expired", "cancelled"].includes(state);
  if (
    !failure &&
    nextLifecycleState[operation.state as keyof typeof nextLifecycleState] !==
      state
  )
    throw new Error("LIFECYCLE_STATE_INVALID");
  const evidence = patch.evidence ?? operation.evidence;
  if (
    operation.kind === "sign_out" &&
    state === "awaiting_user_action" &&
    evidence.dialogTargetVerifiedAt === null
  )
    throw new Error("LIFECYCLE_DIALOG_EVIDENCE_REQUIRED");
  if (state === "confirmed") {
    if (
      operation.kind === "sign_out" &&
      !signOutIsWitnessed(operation.targetIdentitySlotKey, evidence)
    )
      throw new Error("LIFECYCLE_SIGN_OUT_EVIDENCE_REQUIRED");
    if (
      operation.kind === "multi_session_enable" &&
      (evidence.snapshotObservedAt === null ||
        evidence.nativeControlVerifiedAt === null ||
        evidence.snapshotObservedAt <= evidence.nativeControlVerifiedAt)
    )
      throw new Error("LIFECYCLE_ENABLE_EVIDENCE_REQUIRED");
    if (
      ["expired_recovery", "hard_renewal"].includes(operation.kind) &&
      (!evidence.resultIdentitySlotKey || evidence.resultObservedAt === null)
    )
      throw new Error("LIFECYCLE_REENTRY_EVIDENCE_REQUIRED");
  }
  if (failure && state !== "cancelled" && !patch.failureCode)
    throw new Error("LIFECYCLE_FAILURE_CODE_REQUIRED");
  return {
    ...operation,
    ...patch,
    state,
    evidence,
    failureCode: state === "confirmed" ? null : (patch.failureCode ?? null),
  };
};

export const validateLifecycleOperation = (
  value: unknown,
): value is PendingLifecycleOperation => {
  if (
    !plain(value) ||
    !hasExactKeys(value, LIFECYCLE_OPERATION_KEYS) ||
    !plain(value.evidence)
  )
    return false;
  const evidence = value.evidence;
  const typedEvidence = evidence as unknown as LifecycleEvidence;
  const kind = value.kind as LifecycleKind;
  const state = value.state as LifecycleState;
  const targetRequired = [
    "sign_out",
    "expired_recovery",
    "hard_renewal",
  ].includes(kind);
  const profileRequired = targetRequired && kind !== "sign_out";
  const targetForbidden = kind === "multi_session_enable";
  const failureState = ["manual_fallback", "expired", "cancelled"].includes(
    state,
  );
  const signOutEvidenceValid =
    kind !== "sign_out" ||
    (state === "requested" &&
      typedEvidence.dialogTargetVerifiedAt === null &&
      typedEvidence.targetPresentAfter === null) ||
    (state === "native_control_opened" &&
      typedEvidence.dialogTargetVerifiedAt === null) ||
    (state === "awaiting_user_action" &&
      typedEvidence.dialogTargetVerifiedAt !== null) ||
    ((state === "aws_state_observed" || state === "confirmed") &&
      typedEvidence.dialogTargetVerifiedAt !== null &&
      signOutIsWitnessed(
        (value.targetIdentitySlotKey ?? null) as IdentitySlotKey | null,
        typedEvidence,
      )) ||
    failureState;
  const confirmedEvidenceValid =
    state !== "confirmed" ||
    (kind === "sign_out"
      ? signOutEvidenceValid
      : kind === "multi_session_enable"
        ? typedEvidence.snapshotObservedAt !== null &&
          typedEvidence.nativeControlVerifiedAt !== null &&
          typedEvidence.snapshotObservedAt >
            typedEvidence.nativeControlVerifiedAt
        : ["expired_recovery", "hard_renewal"].includes(kind)
          ? typedEvidence.resultObservedAt !== null &&
            typedEvidence.resultIdentitySlotKey !== null
          : false);
  return (
    value.schemaVersion === 1 &&
    validId(value.operationId) &&
    lifecycleKinds.has(value.kind as LifecycleKind) &&
    safePositive(value.configurationRevision) &&
    (value.targetProfileName === null ||
      validProfile(value.targetProfileName)) &&
    (value.targetIdentitySlotKey === null ||
      isIdentitySlotKey(value.targetIdentitySlotKey)) &&
    (value.generationBefore === null || safePositive(value.generationBefore)) &&
    (value.activationEpochBefore === null ||
      safePositive(value.activationEpochBefore)) &&
    safeNonNegative(value.userRequestedAt) &&
    safePositive(value.expiresAt) &&
    value.expiresAt > value.userRequestedAt &&
    (value.nativeTabId === null || safeNonNegative(value.nativeTabId)) &&
    lifecycleStates.has(value.state as LifecycleState) &&
    (value.failureCode === null ||
      lifecycleFailures.has(value.failureCode as LifecycleFailureCode)) &&
    hasExactKeys(evidence, LIFECYCLE_EVIDENCE_KEYS) &&
    nullableTime(evidence.snapshotObservedAt) &&
    (evidence.awsReportedCountBefore === null ||
      (safeNonNegative(evidence.awsReportedCountBefore) &&
        evidence.awsReportedCountBefore <= 5)) &&
    (evidence.awsReportedCountAfter === null ||
      (safeNonNegative(evidence.awsReportedCountAfter) &&
        evidence.awsReportedCountAfter <= 5)) &&
    (evidence.targetPresentBefore === null ||
      typeof evidence.targetPresentBefore === "boolean") &&
    (evidence.targetPresentAfter === null ||
      typeof evidence.targetPresentAfter === "boolean") &&
    nullableTime(evidence.dialogTargetVerifiedAt) &&
    nullableTime(evidence.nativeControlVerifiedAt) &&
    nullableTime(evidence.formVerifiedAt) &&
    nullableTime(evidence.consumedAt) &&
    nullableTime(evidence.resultObservedAt) &&
    (evidence.resultIdentitySlotKey === null ||
      isIdentitySlotKey(evidence.resultIdentitySlotKey)) &&
    (!profileRequired || value.targetProfileName !== null) &&
    (!targetRequired ||
      (value.targetIdentitySlotKey !== null &&
        value.generationBefore !== null &&
        value.activationEpochBefore !== null)) &&
    (!targetForbidden ||
      (value.targetProfileName === null &&
        value.targetIdentitySlotKey === null &&
        value.generationBefore === null &&
        value.activationEpochBefore === null)) &&
    (failureState ? value.failureCode !== null : value.failureCode === null) &&
    (state !== "confirmed" || value.failureCode === null) &&
    signOutEvidenceValid &&
    confirmedEvidenceValid &&
    (state === "requested"
      ? value.nativeTabId === null
      : state === "native_control_opened" || state === "awaiting_user_action"
        ? value.nativeTabId !== null || value.kind === "sign_out"
        : true) &&
    (typedEvidence.formVerifiedAt === null ||
      typedEvidence.formVerifiedAt >= value.userRequestedAt) &&
    (typedEvidence.consumedAt === null ||
      (typedEvidence.formVerifiedAt !== null &&
        typedEvidence.consumedAt >= typedEvidence.formVerifiedAt)) &&
    (typedEvidence.resultObservedAt === null ||
      (typedEvidence.formVerifiedAt !== null &&
        typedEvidence.resultObservedAt >= typedEvidence.formVerifiedAt))
  );
};

export const validateRecovery = (value: unknown): value is PendingRecovery => {
  if (!plain(value) || !hasExactKeys(value, RECOVERY_KEYS)) return false;
  if (value.schemaVersion !== PENDING_RECOVERY_SCHEMA_VERSION) return false;
  if (value.occupancyBefore !== null && !isSlotOccupancy(value.occupancyBefore))
    return false;
  const recovery = value as unknown as PendingRecovery;
  const state = value.state as RecoveryState;
  const sourceResolved =
    value.sourceProfileName !== null &&
    value.sourceIdentitySlotKey !== null &&
    value.configurationRevision !== null;
  const authorized = value.authorizedAt !== null && sourceResolved;
  const formConsumed =
    value.formVerifiedAt !== null && value.consumedAt !== null;
  const formPair =
    (value.formVerifiedAt === null) === (value.consumedAt === null);
  const resultConfirmed =
    value.targetConfirmedAt !== null && value.resultingIdentitySlotKey !== null;
  const stateValid =
    state === "detected"
      ? value.authorizedAt === null &&
        value.reentryTabId === null &&
        !formConsumed &&
        !resultConfirmed &&
        value.failureCode === null
      : state === "authorized"
        ? authorized &&
          value.reentryTabId === null &&
          !formConsumed &&
          !resultConfirmed &&
          value.failureCode === null
        : state === "switching"
          ? authorized &&
            value.reentryTabId !== null &&
            formPair &&
            !resultConfirmed &&
            value.failureCode === null
          : state === "target-confirmed" || state === "reloading"
            ? authorized &&
              value.reentryTabId !== null &&
              formConsumed &&
              resultConfirmed &&
              value.failureCode === null &&
              value.resultingIdentitySlotKey === value.targetIdentitySlotKey
            : state === "manual_fallback"
              ? value.failureCode !== null &&
                (value.failureCode !== "RESULT_SLOT_CHANGED" ||
                  (authorized &&
                    value.reentryTabId !== null &&
                    formConsumed &&
                    value.submittedAt !== null &&
                    resultConfirmed &&
                    value.resultingIdentitySlotKey !==
                      value.targetIdentitySlotKey))
              : state === "completed"
                ? authorized &&
                  value.reentryTabId !== null &&
                  formConsumed &&
                  value.submittedAt !== null &&
                  resultConfirmed &&
                  value.failureCode === null &&
                  (value.resultingIdentitySlotKey ===
                    value.targetIdentitySlotKey ||
                    value.differentSlotConfirmedAt !== null)
                : value.failureCode !== null;
  return (
    validId(value.operationId) &&
    safeNonNegative(value.initiatingTabId) &&
    validProfile(value.targetProfileName) &&
    isIdentitySlotKey(value.targetIdentitySlotKey) &&
    safePositive(value.generationBefore) &&
    safePositive(value.activationEpochBefore) &&
    (value.sourceProfileName === null ||
      validProfile(value.sourceProfileName)) &&
    (value.sourceIdentitySlotKey === null ||
      isIdentitySlotKey(value.sourceIdentitySlotKey)) &&
    typeof value.returnUrl === "string" &&
    value.returnUrl.length <= 8192 &&
    addressedBy(value.returnUrl, value.targetIdentitySlotKey) &&
    safeNonNegative(value.capturedAt) &&
    safePositive(value.expiresAt) &&
    value.expiresAt > value.capturedAt &&
    (value.reentryTabId === null || safeNonNegative(value.reentryTabId)) &&
    (value.configurationRevision === null ||
      safePositive(value.configurationRevision)) &&
    recoveryStates.has(value.state as RecoveryState) &&
    nullableTime(value.authorizedAt) &&
    nullableTime(value.formVerifiedAt) &&
    nullableTime(value.consumedAt) &&
    nullableTime(value.submittedAt) &&
    nullableTime(value.targetConfirmedAt) &&
    (value.resultingIdentitySlotKey === null ||
      isIdentitySlotKey(value.resultingIdentitySlotKey)) &&
    nullableTime(value.differentSlotConfirmedAt) &&
    (value.failureCode === null ||
      lifecycleFailures.has(value.failureCode as LifecycleFailureCode)) &&
    (recovery.authorizedAt === null ||
      (recovery.authorizedAt >= recovery.capturedAt &&
        recovery.authorizedAt < recovery.expiresAt)) &&
    (recovery.formVerifiedAt === null ||
      (recovery.authorizedAt !== null &&
        recovery.formVerifiedAt >= recovery.authorizedAt &&
        recovery.formVerifiedAt < recovery.expiresAt)) &&
    (recovery.consumedAt === null ||
      (recovery.formVerifiedAt !== null &&
        recovery.consumedAt >= recovery.formVerifiedAt &&
        recovery.consumedAt < recovery.expiresAt)) &&
    (recovery.submittedAt === null ||
      (recovery.consumedAt !== null &&
        recovery.submittedAt >= recovery.consumedAt &&
        recovery.submittedAt < recovery.expiresAt)) &&
    (recovery.submittedAt === null || recovery.formVerifiedAt !== null) &&
    (recovery.targetConfirmedAt === null ||
      (recovery.consumedAt !== null &&
        recovery.targetConfirmedAt >= recovery.consumedAt &&
        recovery.targetConfirmedAt < recovery.expiresAt)) &&
    (recovery.differentSlotConfirmedAt === null ||
      (recovery.targetConfirmedAt !== null &&
        recovery.resultingIdentitySlotKey !== recovery.targetIdentitySlotKey &&
        recovery.differentSlotConfirmedAt >= recovery.targetConfirmedAt &&
        recovery.differentSlotConfirmedAt < recovery.expiresAt)) &&
    stateValid
  );
};

export const validateTabRecoveryState = (
  value: unknown,
): value is TabRecoveryState => {
  if (!plain(value) || !hasExactKeys(value, TAB_RECOVERY_KEYS)) return false;
  const tab = value as unknown as TabRecoveryState;
  return (
    value.schemaVersion === TAB_RECOVERY_SCHEMA_VERSION &&
    safeNonNegative(value.tabId) &&
    isIdentitySlotKey(value.identitySlotKey) &&
    typeof value.capturedUrl === "string" &&
    value.capturedUrl.length <= 8192 &&
    addressedBy(value.capturedUrl, value.identitySlotKey) &&
    safeNonNegative(value.capturedAt) &&
    safePositive(value.expiresAt) &&
    value.expiresAt > value.capturedAt &&
    safePositive(value.expiredAtActivationEpoch) &&
    typeof value.restorePending === "boolean" &&
    (value.lastReloadedActivationEpoch === null ||
      safePositive(value.lastReloadedActivationEpoch)) &&
    nullableTime(value.lastReloadedAt) &&
    safeNonNegative(value.lastExpiredObservationAt) &&
    value.lastExpiredObservationAt >= value.capturedAt &&
    value.lastExpiredObservationAt < value.expiresAt &&
    ((value.lastReloadedActivationEpoch === null &&
      value.lastReloadedAt === null) ||
      (value.lastReloadedActivationEpoch !== null &&
        value.lastReloadedAt !== null &&
        value.lastReloadedActivationEpoch > value.expiredAtActivationEpoch &&
        tab.lastReloadedAt !== null &&
        tab.lastReloadedAt >= tab.lastExpiredObservationAt &&
        tab.lastReloadedAt < tab.expiresAt))
  );
};

export const migratedTabRecoveryState = (
  value: unknown,
): TabRecoveryState | null => {
  if (validateTabRecoveryState(value)) {
    return value;
  }
  if (!plain(value) || value.schemaVersion !== 1) {
    return null;
  }
  const { reloadPending, ...rest } = value;
  const candidate = {
    ...rest,
    restorePending: reloadPending,
    lastReloadedAt: value.lastReloadedAt ?? null,
    schemaVersion: TAB_RECOVERY_SCHEMA_VERSION,
  };
  return validateTabRecoveryState(candidate) ? candidate : null;
};

export const createRecovery = (input: {
  operationId: string;
  tabId: number;
  targetProfileName: string;
  targetIdentitySlotKey: IdentitySlotKey;
  generationBefore: number;
  activationEpochBefore: number;
  returnUrl: string;
  capturedAt?: number;
}): PendingRecovery => {
  const capturedAt = input.capturedAt ?? Date.now();
  return {
    schemaVersion: PENDING_RECOVERY_SCHEMA_VERSION,
    operationId: input.operationId,
    initiatingTabId: input.tabId,
    targetProfileName: input.targetProfileName,
    targetIdentitySlotKey: input.targetIdentitySlotKey,
    generationBefore: input.generationBefore,
    activationEpochBefore: input.activationEpochBefore,
    sourceProfileName: null,
    sourceIdentitySlotKey: null,
    returnUrl: input.returnUrl,
    capturedAt,
    expiresAt: capturedAt + RECOVERY_TTL_MS,
    reentryTabId: null,
    configurationRevision: null,
    state: "detected",
    authorizedAt: null,
    formVerifiedAt: null,
    consumedAt: null,
    submittedAt: null,
    targetConfirmedAt: null,
    resultingIdentitySlotKey: null,
    differentSlotConfirmedAt: null,
    failureCode: null,
    occupancyBefore: null,
  };
};

export const migratedPendingRecovery = (
  value: unknown,
): PendingRecovery | null => {
  if (validateRecovery(value)) return value;
  if (!plain(value) || value.schemaVersion !== 1) return null;
  const candidate = {
    ...value,
    submittedAt: value.submittedAt ?? null,
    differentSlotConfirmedAt: value.differentSlotConfirmedAt ?? null,
    occupancyBefore: value.occupancyBefore ?? null,
    schemaVersion: PENDING_RECOVERY_SCHEMA_VERSION,
  };
  return validateRecovery(candidate) ? candidate : null;
};

export type LifecycleActionState =
  | "pending"
  | "awaiting-sign-in"
  | "completed"
  | "handed-off"
  | "failed";
export const LIFECYCLE_ACTION_STATES = membersOf<LifecycleActionState>({
  pending: true,
  "awaiting-sign-in": true,
  completed: true,
  "handed-off": true,
  failed: true,
});

export type LifecycleActionCompletionMode =
  | "operation-settled"
  | "page-handoff";

export const LIFECYCLE_ACTION_COMPLETION: Record<
  SessionViewCommandKind,
  LifecycleActionCompletionMode
> = {
  START_SIGN_OUT: "page-handoff",
  START_HARD_REACTIVATION: "page-handoff",
  RETURN_TO_WORKING_ROLE: "page-handoff",
  SHOW_MANUAL_RECOVERY: "operation-settled",
  CONFIRM_DIFFERENT_SLOT_RECOVERY: "operation-settled",
};

export const LIFECYCLE_ACTION_TTL_MS = 10 * 60 * 1000;

export const LIFECYCLE_AWAITING_SIGN_IN_TTL_MS =
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS + LIFECYCLE_ACTION_TTL_MS;

export interface LifecycleActionRecord {
  schemaVersion: 1;
  operationId: string;
  kind: SessionViewCommandKind;
  targetIdentitySlotKey: IdentitySlotKey;
  activationEpoch: number;
  acceptedAt: number;
  expiresAt: number;
  state: LifecycleActionState;
  settledAt: number | null;
  failureCode: LifecycleFailureCode | null;
}

export const acceptedLifecycleAction = (input: {
  operationId: string;
  kind: SessionViewCommandKind;
  targetIdentitySlotKey: IdentitySlotKey;
  activationEpoch: number;
  acceptedAt: number;
}): LifecycleActionRecord => ({
  schemaVersion: 1,
  operationId: input.operationId,
  kind: input.kind,
  targetIdentitySlotKey: input.targetIdentitySlotKey,
  activationEpoch: input.activationEpoch,
  acceptedAt: input.acceptedAt,
  expiresAt: input.acceptedAt + LIFECYCLE_ACTION_TTL_MS,
  state: "pending",
  settledAt: null,
  failureCode: null,
});

export type LifecycleActionSettlement =
  | { state: "completed" }
  | { state: "handed-off" }
  | { state: "failed"; failureCode: LifecycleFailureCode };

export const awaitingSignInLifecycleAction = (
  action: LifecycleActionRecord,
  at: number,
): LifecycleActionRecord =>
  action.state !== "pending"
    ? action
    : {
        ...action,
        state: "awaiting-sign-in",
        settledAt: null,
        failureCode: null,
        expiresAt: at + LIFECYCLE_AWAITING_SIGN_IN_TTL_MS,
      };

export const settledLifecycleAction = (
  action: LifecycleActionRecord,
  settlement: LifecycleActionSettlement,
  at: number,
): LifecycleActionRecord =>
  action.state !== "pending" && action.state !== "awaiting-sign-in"
    ? action
    : {
        ...action,
        state: settlement.state,
        settledAt: at,
        failureCode:
          settlement.state === "failed" ? settlement.failureCode : null,
        expiresAt: at + LIFECYCLE_ACTION_TTL_MS,
      };

const sessionViewCommandKinds = new Set<SessionViewCommandKind>(
  membersOf<SessionViewCommandKind>({
    START_SIGN_OUT: true,
    START_HARD_REACTIVATION: true,
    RETURN_TO_WORKING_ROLE: true,
    SHOW_MANUAL_RECOVERY: true,
    CONFIRM_DIFFERENT_SLOT_RECOVERY: true,
  }),
);
const lifecycleActionStates = new Set<LifecycleActionState>(
  LIFECYCLE_ACTION_STATES,
);
const LIFECYCLE_ACTION_KEYS = keysOf<LifecycleActionRecord>({
  schemaVersion: "required",
  operationId: "required",
  kind: "required",
  targetIdentitySlotKey: "required",
  activationEpoch: "required",
  acceptedAt: "required",
  expiresAt: "required",
  state: "required",
  settledAt: "required",
  failureCode: "required",
});

export const validateLifecycleAction = (
  value: unknown,
): value is LifecycleActionRecord => {
  if (!plain(value) || !hasExactKeys(value, LIFECYCLE_ACTION_KEYS))
    return false;
  const state = value.state as LifecycleActionState;
  const settlementValid =
    state === "pending" || state === "awaiting-sign-in"
      ? value.settledAt === null && value.failureCode === null
      : safeNonNegative(value.settledAt) &&
        (state === "failed"
          ? lifecycleFailures.has(value.failureCode as LifecycleFailureCode)
          : value.failureCode === null);
  return (
    value.schemaVersion === 1 &&
    validId(value.operationId) &&
    sessionViewCommandKinds.has(value.kind as SessionViewCommandKind) &&
    isIdentitySlotKey(value.targetIdentitySlotKey) &&
    safePositive(value.activationEpoch) &&
    safeNonNegative(value.acceptedAt) &&
    safePositive(value.expiresAt) &&
    value.expiresAt > value.acceptedAt &&
    lifecycleActionStates.has(state) &&
    settlementValid
  );
};
