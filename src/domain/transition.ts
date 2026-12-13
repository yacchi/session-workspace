import { hasExactKeys, keysOf } from "./exact-keys";
import {
  isIdentitySlotKey,
  isSessionInstanceRef,
  isSingleSessionKey,
  isSlotOccupancy,
  type IdentitySlotKey,
  type SessionInstanceRef,
  type SlotOccupancy,
} from "./session";

const CARRIED_TAB_KEYS = keysOf<{ id: number; url: string }>({
  id: "required",
  url: "required",
});
export const PENDING_TRANSITION_TTL_MS = 15 * 60 * 1000;

export type PendingTransitionState =
  | "requested"
  | "console_tab_selected"
  | "switch_submitted"
  | "console_observed"
  | "confirmed"
  | "manual_fallback"
  | "expired"
  | "cancelled";

export type PendingTransitionFailureCode =
  | "CONFIGURATION_UNAVAILABLE"
  | "SOURCE_PROFILE_UNUSABLE"
  | "TARGET_PROFILE_UNUSABLE"
  | "TARGET_NOT_CONFIGURED"
  | "SOURCE_IDENTITY_UNAVAILABLE"
  | "SESSION_ISSUE_NO_CONNECTION"
  | "PROJECT_ENTRY_UNAVAILABLE"
  | "SOURCE_IDENTITY_AMBIGUOUS"
  | "MULTI_SESSION_DISABLED"
  | "SESSION_CAPACITY_FULL"
  | "SESSION_CAPACITY_UNKNOWN"
  | "SWITCH_ROLE_FORM_UNSUPPORTED"
  | "SWITCH_ROLE_SOURCE_MISMATCH"
  | "SWITCH_ROLE_SOURCE_AMBIGUOUS"
  | "TARGET_FIELDS_MISMATCH"
  | "TARGET_IDENTITY_MISMATCH"
  | "PENDING_TRANSITION_AMBIGUOUS"
  | "CONSOLE_TAB_UNAVAILABLE"
  | "CONSOLE_SOURCE_SESSION_UNAVAILABLE"
  | "CONSOLE_SWITCH_NOT_DELIVERED"
  | "CONSOLE_SWITCH_TOKEN_UNAVAILABLE"
  | "CONSOLE_SWITCH_DESTINATION_UNAVAILABLE"
  | "CONSOLE_SWITCH_DESTINATION_REFUSED"
  | "CONSOLE_SWITCH_ENDPOINT_UNANSWERED"
  | "CONSOLE_SWITCH_SESSION_LIMIT_REACHED"
  | "CONSOLE_SWITCH_UNAUTHORIZED"
  | "CONSOLE_SWITCH_ENDPOINT_UNSUPPORTED"
  | "CONSOLE_SWITCH_TARGET_INVALID"
  | "CONSOLE_SWITCH_SUBMIT_FAILED"
  | "IDENTITY_CENTER_AUTHORIZATION_REQUIRED"
  | "IDENTITY_CENTER_AUTHORIZATION_STARTED"
  | "TRANSITION_EXPIRED"
  | "TRANSITION_CANCELLED";

export const PENDING_TRANSITION_SCHEMA_VERSION = 3 as const;

export interface PendingTransition {
  schemaVersion: typeof PENDING_TRANSITION_SCHEMA_VERSION;
  transitionId: string;
  configurationRevision: number;
  sourceProfileName: string | null;
  targetProfileName: string;
  accountRef: string;
  roleName: string;
  sourceIdentitySlotKey: IdentitySlotKey | null;
  expectedSource: SessionInstanceRef | null;
  origin: "switch" | "issue";
  consoleTabId: number | null;
  requestedAt: number;
  expiresAt: number;
  state: PendingTransitionState;
  failureCode: PendingTransitionFailureCode | null;
  submitVerifiedAt: number | null;
  verifiedSourceIdentitySlotKey: IdentitySlotKey | null;
  postedFromIdentitySlotKey: IdentitySlotKey | null;
  resultingIdentitySlotKey: IdentitySlotKey | null;
  carryTabs?: { id: number; url: string }[];
  occupancyBefore: SlotOccupancy | null;
  confirmedAssumedAt: number | null;
  issuedExpiresAt?: number;
}

const terminalStates = new Set<PendingTransitionState>([
  "confirmed",
  "manual_fallback",
  "expired",
  "cancelled",
]);

const nextState: Partial<
  Record<PendingTransitionState, PendingTransitionState>
> = {
  requested: "console_tab_selected",
  console_tab_selected: "switch_submitted",
  switch_submitted: "console_observed",
  console_observed: "confirmed",
};

export const isTerminalTransitionState = (
  state: PendingTransitionState,
): boolean => terminalStates.has(state);

export const MAX_TRANSITION_ACCOUNT_REF_LENGTH = 120;
export const MAX_TRANSITION_ROLE_NAME_LENGTH = 200;

const MAX_CARRIED_TABS = 40;

export const createPendingTransition = (input: {
  transitionId: string;
  configurationRevision: number;
  sourceProfileName: string | null;
  targetProfileName: string;
  accountRef: string;
  roleName: string;
  sourceIdentitySlotKey: IdentitySlotKey | null;
  expectedSource?: SessionInstanceRef | null;
  origin: PendingTransition["origin"];
  requestedAt?: number;
  ttlMs?: number;
  carryTabs?: readonly { id: number; url: string }[];
  occupancyBefore?: SlotOccupancy | null;
  issuedExpiresAt?: number | null;
}): PendingTransition => {
  if (
    (input.sourceProfileName === null) !==
    (input.sourceIdentitySlotKey === null)
  )
    throw new Error("TRANSITION_SOURCE_INCONSISTENT");
  if (
    input.accountRef.length === 0 ||
    input.accountRef.length > MAX_TRANSITION_ACCOUNT_REF_LENGTH ||
    input.roleName.length === 0 ||
    input.roleName.length > MAX_TRANSITION_ROLE_NAME_LENGTH
  )
    throw new Error("TRANSITION_TARGET_INVALID");
  if (
    input.expectedSource &&
    input.expectedSource.identitySlotKey !== input.sourceIdentitySlotKey
  )
    throw new Error("TRANSITION_SOURCE_INCONSISTENT");
  const requestedAt = input.requestedAt ?? Date.now();
  return {
    ...(input.carryTabs && input.carryTabs.length > 0
      ? {
          carryTabs: input.carryTabs
            .slice(0, MAX_CARRIED_TABS)
            .map((tab) => ({ ...tab })),
        }
      : {}),
    occupancyBefore: input.occupancyBefore
      ? {
          observedAt: input.occupancyBefore.observedAt,
          live: input.occupancyBefore.live.map((row) => ({ ...row })),
        }
      : null,
    schemaVersion: PENDING_TRANSITION_SCHEMA_VERSION,
    transitionId: input.transitionId,
    configurationRevision: input.configurationRevision,
    sourceProfileName: input.sourceProfileName,
    targetProfileName: input.targetProfileName,
    accountRef: input.accountRef,
    roleName: input.roleName,
    sourceIdentitySlotKey: input.sourceIdentitySlotKey,
    expectedSource: input.expectedSource ?? null,
    origin: input.origin,
    consoleTabId: null,
    requestedAt,
    expiresAt: requestedAt + (input.ttlMs ?? PENDING_TRANSITION_TTL_MS),
    state: "requested",
    failureCode: null,
    submitVerifiedAt: null,
    verifiedSourceIdentitySlotKey: null,
    postedFromIdentitySlotKey: null,
    resultingIdentitySlotKey: null,
    confirmedAssumedAt: null,
    ...(input.origin === "issue" && typeof input.issuedExpiresAt === "number"
      ? { issuedExpiresAt: input.issuedExpiresAt }
      : {}),
  };
};

export type TransitionPatch = Partial<
  Pick<
    PendingTransition,
    | "consoleTabId"
    | "failureCode"
    | "submitVerifiedAt"
    | "verifiedSourceIdentitySlotKey"
    | "postedFromIdentitySlotKey"
    | "resultingIdentitySlotKey"
    | "confirmedAssumedAt"
  >
>;

export const advancePendingTransition = (
  transition: PendingTransition,
  state: PendingTransitionState,
  patch: TransitionPatch = {},
): PendingTransition => {
  if (isTerminalTransitionState(transition.state))
    throw new Error("TRANSITION_TERMINAL");

  const isFailureTerminal =
    state === "manual_fallback" || state === "expired" || state === "cancelled";
  if (!isFailureTerminal && nextState[transition.state] !== state)
    throw new Error("TRANSITION_STATE_INVALID");
  if (
    state === "console_observed" &&
    (!patch.resultingIdentitySlotKey ||
      transition.submitVerifiedAt === null ||
      transition.verifiedSourceIdentitySlotKey !==
        transition.sourceIdentitySlotKey)
  )
    throw new Error("TRANSITION_CONFIRMATION_EVIDENCE_REQUIRED");
  if (
    state === "confirmed" &&
    (!patch.resultingIdentitySlotKey ||
      !patch.confirmedAssumedAt ||
      transition.submitVerifiedAt === null)
  )
    throw new Error("TRANSITION_CONFIRMATION_EVIDENCE_REQUIRED");
  if (
    isFailureTerminal &&
    state !== "cancelled" &&
    state !== "expired" &&
    !patch.failureCode
  )
    throw new Error("TRANSITION_FAILURE_CODE_REQUIRED");

  return {
    ...transition,
    ...patch,
    state,
    failureCode:
      state === "confirmed"
        ? null
        : (patch.failureCode ?? transition.failureCode),
  };
};

export const expirePendingTransition = (
  transition: PendingTransition,
  now = Date.now(),
): PendingTransition =>
  !isTerminalTransitionState(transition.state) && now >= transition.expiresAt
    ? advancePendingTransition(transition, "expired", {
        failureCode: "TRANSITION_EXPIRED",
      })
    : transition;

export const recordSubmitVerification = (
  transition: PendingTransition,
  sourceIdentitySlotKey: IdentitySlotKey | null,
  verifiedAt: number,
): PendingTransition => {
  if (
    transition.state !== "switch_submitted" ||
    sourceIdentitySlotKey !== transition.sourceIdentitySlotKey ||
    verifiedAt < transition.requestedAt ||
    verifiedAt >= transition.expiresAt
  )
    throw new Error("TRANSITION_SUBMIT_EVIDENCE_INVALID");
  return {
    ...transition,
    submitVerifiedAt: verifiedAt,
    verifiedSourceIdentitySlotKey: sourceIdentitySlotKey,
  };
};

export const observedTheUnchangedSource = (
  observed: IdentitySlotKey,
  source: IdentitySlotKey | null,
): boolean => !isSingleSessionKey(observed) && observed === source;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const states = new Set<PendingTransitionState>([
  "requested",
  "console_tab_selected",
  "switch_submitted",
  "console_observed",
  "confirmed",
  "manual_fallback",
  "expired",
  "cancelled",
]);

export const PENDING_TRANSITION_FAILURE_CODES: readonly PendingTransitionFailureCode[] =
  [
    "CONFIGURATION_UNAVAILABLE",
    "SOURCE_PROFILE_UNUSABLE",
    "TARGET_PROFILE_UNUSABLE",
    "TARGET_NOT_CONFIGURED",
    "SOURCE_IDENTITY_UNAVAILABLE",
    "SESSION_ISSUE_NO_CONNECTION",
    "PROJECT_ENTRY_UNAVAILABLE",
    "SOURCE_IDENTITY_AMBIGUOUS",
    "MULTI_SESSION_DISABLED",
    "SESSION_CAPACITY_FULL",
    "SESSION_CAPACITY_UNKNOWN",
    "SWITCH_ROLE_FORM_UNSUPPORTED",
    "SWITCH_ROLE_SOURCE_MISMATCH",
    "SWITCH_ROLE_SOURCE_AMBIGUOUS",
    "TARGET_FIELDS_MISMATCH",
    "TARGET_IDENTITY_MISMATCH",
    "PENDING_TRANSITION_AMBIGUOUS",
    "CONSOLE_TAB_UNAVAILABLE",
    "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    "CONSOLE_SWITCH_NOT_DELIVERED",
    "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
    "CONSOLE_SWITCH_DESTINATION_UNAVAILABLE",
    "CONSOLE_SWITCH_DESTINATION_REFUSED",
    "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    "CONSOLE_SWITCH_UNAUTHORIZED",
    "CONSOLE_SWITCH_ENDPOINT_UNSUPPORTED",
    "CONSOLE_SWITCH_TARGET_INVALID",
    "CONSOLE_SWITCH_SUBMIT_FAILED",
    "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
    "IDENTITY_CENTER_AUTHORIZATION_STARTED",
    "TRANSITION_EXPIRED",
    "TRANSITION_CANCELLED",
  ];
const failureCodes = new Set<PendingTransitionFailureCode>(
  PENDING_TRANSITION_FAILURE_CODES,
);

const TRANSITION_KEYS = keysOf<PendingTransition>({
  schemaVersion: "required",
  transitionId: "required",
  configurationRevision: "required",
  sourceProfileName: "required",
  targetProfileName: "required",
  accountRef: "required",
  roleName: "required",
  sourceIdentitySlotKey: "required",
  expectedSource: "required",
  origin: "required",
  consoleTabId: "required",
  requestedAt: "required",
  expiresAt: "required",
  state: "required",
  failureCode: "required",
  submitVerifiedAt: "required",
  verifiedSourceIdentitySlotKey: "required",
  postedFromIdentitySlotKey: "required",
  resultingIdentitySlotKey: "required",
  confirmedAssumedAt: "required",
  occupancyBefore: "required",
  carryTabs: "optional",
  issuedExpiresAt: "optional",
});

export const validatePendingTransition = (
  value: unknown,
): value is PendingTransition => {
  if (!plain(value) || !hasExactKeys(value, TRANSITION_KEYS)) return false;
  if (value.occupancyBefore !== null && !isSlotOccupancy(value.occupancyBefore))
    return false;
  if (
    value.carryTabs !== undefined &&
    !(
      Array.isArray(value.carryTabs) &&
      value.carryTabs.length <= MAX_CARRIED_TABS &&
      value.carryTabs.every(
        (tab: unknown) =>
          plain(tab) &&
          hasExactKeys(tab, CARRIED_TAB_KEYS) &&
          Number.isSafeInteger(tab.id) &&
          typeof tab.url === "string" &&
          tab.url.length > 0 &&
          tab.url.length <= 2048,
      )
    )
  )
    return false;
  if (
    value.issuedExpiresAt !== undefined &&
    !(value.origin === "issue" && Number.isSafeInteger(value.issuedExpiresAt))
  )
    return false;
  const valid =
    value.schemaVersion === PENDING_TRANSITION_SCHEMA_VERSION &&
    typeof value.transitionId === "string" &&
    /^[\w-]{1,100}$/.test(value.transitionId) &&
    Number.isSafeInteger(value.configurationRevision) &&
    (value.configurationRevision as number) > 0 &&
    (value.sourceProfileName === null ||
      (typeof value.sourceProfileName === "string" &&
        value.sourceProfileName.length > 0 &&
        value.sourceProfileName.length <= 120)) &&
    typeof value.targetProfileName === "string" &&
    value.targetProfileName.length > 0 &&
    value.targetProfileName.length <= 120 &&
    typeof value.accountRef === "string" &&
    value.accountRef.length > 0 &&
    value.accountRef.length <= MAX_TRANSITION_ACCOUNT_REF_LENGTH &&
    typeof value.roleName === "string" &&
    value.roleName.length > 0 &&
    value.roleName.length <= MAX_TRANSITION_ROLE_NAME_LENGTH &&
    (value.sourceIdentitySlotKey === null ||
      isIdentitySlotKey(value.sourceIdentitySlotKey)) &&
    (value.sourceProfileName === null) ===
      (value.sourceIdentitySlotKey === null) &&
    (value.expectedSource === null ||
      (isSessionInstanceRef(value.expectedSource) &&
        value.expectedSource.identitySlotKey ===
          value.sourceIdentitySlotKey)) &&
    (value.origin === "switch" || value.origin === "issue") &&
    (value.consoleTabId === null ||
      (Number.isSafeInteger(value.consoleTabId) &&
        (value.consoleTabId as number) >= 0)) &&
    Number.isSafeInteger(value.requestedAt) &&
    Number.isSafeInteger(value.expiresAt) &&
    (value.expiresAt as number) > (value.requestedAt as number) &&
    states.has(value.state as PendingTransitionState) &&
    (value.failureCode === null ||
      failureCodes.has(value.failureCode as PendingTransitionFailureCode)) &&
    (value.submitVerifiedAt === null ||
      Number.isSafeInteger(value.submitVerifiedAt)) &&
    (value.verifiedSourceIdentitySlotKey === null ||
      isIdentitySlotKey(value.verifiedSourceIdentitySlotKey)) &&
    ((value.submitVerifiedAt === null &&
      value.verifiedSourceIdentitySlotKey === null) ||
      (Number.isSafeInteger(value.submitVerifiedAt) &&
        value.verifiedSourceIdentitySlotKey === value.sourceIdentitySlotKey)) &&
    (value.postedFromIdentitySlotKey === null ||
      isIdentitySlotKey(value.postedFromIdentitySlotKey)) &&
    (value.resultingIdentitySlotKey === null ||
      isIdentitySlotKey(value.resultingIdentitySlotKey)) &&
    (value.confirmedAssumedAt === null ||
      Number.isSafeInteger(value.confirmedAssumedAt));
  if (!valid) return false;
  const state = value.state as PendingTransitionState;
  if (
    value.submitVerifiedAt !== null &&
    ((value.submitVerifiedAt as number) < (value.requestedAt as number) ||
      (value.submitVerifiedAt as number) >= (value.expiresAt as number))
  )
    return false;
  if (state === "requested" && value.consoleTabId !== null) return false;
  if (
    value.origin === "switch" &&
    [
      "console_tab_selected",
      "switch_submitted",
      "console_observed",
      "confirmed",
    ].includes(state) &&
    value.consoleTabId === null
  )
    return false;
  if (
    value.submitVerifiedAt !== null &&
    !["switch_submitted", "console_observed", "confirmed"].includes(state)
  )
    return false;
  if (
    state === "console_observed" &&
    (value.resultingIdentitySlotKey === null ||
      value.confirmedAssumedAt !== null)
  )
    return false;
  if (
    state === "confirmed" &&
    (value.resultingIdentitySlotKey === null ||
      value.confirmedAssumedAt === null ||
      value.submitVerifiedAt === null)
  )
    return false;
  if (
    state !== "console_observed" &&
    state !== "confirmed" &&
    (value.resultingIdentitySlotKey !== null ||
      value.confirmedAssumedAt !== null)
  )
    return false;
  if (state === "confirmed" && value.failureCode !== null) return false;
  if (state === "manual_fallback" && value.failureCode === null) return false;
  return true;
};

export const migratedPendingTransition = (
  value: unknown,
): PendingTransition | null => {
  if (validatePendingTransition(value)) return value;
  if (!plain(value)) return null;
  if (value.schemaVersion !== 1 && value.schemaVersion !== 2) return null;
  const candidate = {
    ...value,
    ...(value.schemaVersion === 1 ? { expectedSource: null } : {}),
    occupancyBefore: value.occupancyBefore ?? null,
    schemaVersion: PENDING_TRANSITION_SCHEMA_VERSION,
  };
  return validatePendingTransition(candidate) ? candidate : null;
};
