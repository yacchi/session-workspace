import { hasExactKeys, keysOf, membersOf } from "../domain/exact-keys";
import { isLocale, type Locale } from "../domain/locale";
import {
  isDiagnosticErrorCategory,
  type DiagnosticErrorCategory,
} from "../domain/diagnostic-error-category";
import {
  validateConsoleEnhancements,
  type ConsoleEnhancements,
} from "../domain/console-enhancements";
import type {
  ActiveConfiguration,
  ConfigurationService,
} from "../application/configuration-service";
import {
  CHAIN_BREAK_REASONS,
  MAX_MANUAL_INI_CHARS,
  type WorkflowGraph,
} from "../domain/configuration";
import { diagnostic, type Diagnostic } from "../domain/diagnostics";
import type { SessionWorkspaceSnapshot } from "../application/session-reconciler";
import {
  isIdentitySlotKey,
  consoleSessionKey,
  type AwsSessionSnapshot,
  type CompatibilityCode,
  type IdentitySlotKey,
  type ObservedIdentity,
  type ObservedSessionRow,
} from "../domain/session";
import { isSupportedSwitchRoleUrl } from "../domain/aws-url";
import { extensionPageOf } from "./organization-messages";
import { isSessionChooserUrl } from "../domain/session-chooser";
import {
  PENDING_TRANSITION_FAILURE_CODES,
  type PendingTransitionFailureCode,
  type PendingTransitionState,
} from "../domain/transition";
import {
  isSwitchRoleContentDiagnosticCode,
  isSwitchRoleLookupField,
  type SwitchRoleContentDiagnosticCode,
  type SwitchRoleLookupField,
} from "../domain/switch-role-form";
import {} from "../domain/console-switch";
export const PROTOCOL_VERSION = 1 as const;

export const SESSION_WORKSPACE_PROTOCOL_VERSION = 2 as const;
export type SessionWorkspaceRequest = {
  protocolVersion: typeof SESSION_WORKSPACE_PROTOCOL_VERSION;
  requestId: string;
  windowId: number;
  type:
    | "GET_SESSION_WORKSPACE"
    | "REFRESH_SESSION_WORKSPACE"
    | "READ_MULTI_SESSION"
    | "ENABLE_MULTI_SESSION";
  payload: Record<string, never>;
};
export type SessionRequest =
  | {
      protocolVersion: 1;
      requestId: string;
      type: "CONSOLE_OBSERVATION_REQUEST";
      payload: Record<string, never>;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "APPLY_SESSION_LABELS";
      payload: {
        labels: SessionDisplayLabelProjection[];
        configurationRevision: number;
        enhancements: ConsoleEnhancements;
      };
    };
export type ConsoleObservationResult =
  | { kind: "supported"; value: AwsSessionSnapshot }
  | { kind: "unsupported"; code: CompatibilityCode }
  | { kind: "temporarilyUnavailable" };
export interface SessionDisplayLabelProjection {
  identitySlotKey: string;
  profileName: string;
  color: string | null;
  matchKind: "confirmed" | "unique-inferred";
  emphasis: "none" | "current" | "expected-source";
  configurationRevision: number;
}
export type ContentRequest = Extract<
  SessionRequest,
  {
    type: "CONSOLE_OBSERVATION_REQUEST" | "APPLY_SESSION_LABELS";
  }
>;
export type ContentResponse =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      result: ConsoleObservationResult;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      appliedRevision: number;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      code: "MESSAGE_INVALID";
    };
export interface SwitchRolePreparationPayload {
  transitionId: string;
  sourceProfileName: string | null;
  sourceIdentitySlotKey: string | null;
  sourceAccountRef: string | null;
  sourceRoleName: string | null;
  accountRef: string;
  roleName: string;
  displayName: string | null;
  color: string | null;
  locale: Locale;
}
export interface SwitchRoleSubmitEvidenceRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SWITCH_ROLE_SUBMIT_EVIDENCE";
  payload:
    | {
        transitionId: string;
        valid: true;
        sourceIdentitySlotKey: string | null;
        failureCode: null;
      }
    | {
        transitionId: string;
        valid: false;
        sourceIdentitySlotKey: null;
        failureCode:
          | "SWITCH_ROLE_FORM_UNSUPPORTED"
          | "SWITCH_ROLE_SOURCE_MISMATCH"
          | "SWITCH_ROLE_SOURCE_AMBIGUOUS"
          | "TARGET_FIELDS_MISMATCH";
      };
}
export interface SwitchRoleSubmitEvidenceResponse {
  protocolVersion: 1;
  requestId: string;
  ok: boolean;
}
export interface SwitchRoleContentRequest {
  protocolVersion: 1;
  requestId: string;
  type: "PREPARE_SWITCH_ROLE_FORM";
  payload: SwitchRolePreparationPayload;
}
export interface ConsoleSwitchPayload {
  transitionId: string;
  targetProfileName: string;
  accountRef: string;
  roleName: string;
  displayName: string | null;
  color: string | null;
  region: string | null;
}
export interface ConsoleResumePromptRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SHOW_CONSOLE_RESUME_PROMPT";
  payload: { profileName: string; locale: Locale };
}
export interface ConsoleSourceLapsedRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SHOW_CONSOLE_SOURCE_LAPSED";
  payload: { sourceProfileName: string | null; locale: Locale };
}
export interface ConsoleResumedRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SHOW_CONSOLE_RESUMED";
  payload: { locale: Locale };
}
export interface ConsoleReloadingRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SHOW_CONSOLE_RELOADING";
  payload: { locale: Locale };
}
export interface ConsoleResumeRequest {
  protocolVersion: 1;
  requestId: string;
  type: "START_CONSOLE_RESUME";
  payload: { identitySlotKey: string };
}
export type ConsoleResumeResponse =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      state: "resumed" | "under-way" | "awaiting-sign-in";
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      retryable: boolean;
    };
export interface ContentFailureRequest {
  protocolVersion: 1;
  requestId: string;
  type: "CONTENT_SCRIPT_FAILED";
  payload: { where: string; category: DiagnosticErrorCategory };
}
export interface SessionChooserNamesRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SESSION_CHOOSER_NAMES";
  payload: { slots: ReadonlyArray<string> };
}
export interface SessionChooserNamesResponse {
  protocolVersion: 1;
  requestId: string;
  ok: true;
  names: ReadonlyArray<{ slot: string; name: string }>;
}
export interface SessionChooserDeadEndRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SESSION_CHOOSER_DEAD_END";
  payload: { accountId: string | null };
}
export interface SessionChooserDeadEndResponse {
  protocolVersion: 1;
  requestId: string;
  ok: true;
  available: boolean;
  locale: Locale;
}
export interface SessionChooserOpenPopupRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SESSION_CHOOSER_OPEN_POPUP";
  payload: Record<string, never>;
}
export interface SessionChooserOpenPopupResponse {
  protocolVersion: 1;
  requestId: string;
  ok: boolean;
}
export interface SwitchRoleContentDiagnosticRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SWITCH_ROLE_CONTENT_DIAGNOSTIC";
  payload: {
    transitionId: string;
    code: SwitchRoleContentDiagnosticCode;
    failureCode: string | null;
    field: SwitchRoleLookupField | null;
    formFound: boolean;
  };
}
export interface SwitchRoleContentDiagnosticResponse {
  protocolVersion: 1;
  requestId: string;
  ok: boolean;
}
export type SwitchRoleContentResponse =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      result: {
        kind: "prepared";
        sourceIdentitySlotKey: string | null;
        displayFilled: boolean;
        colorFilled: boolean;
      };
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      result: {
        kind: "manual_fallback";
        code:
          | "SWITCH_ROLE_FORM_UNSUPPORTED"
          | "SWITCH_ROLE_SOURCE_MISMATCH"
          | "SWITCH_ROLE_SOURCE_AMBIGUOUS"
          | "TARGET_FIELDS_MISMATCH";
      };
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      code: "FORM_STALE";
    };
export const ELEVATION_PROTOCOL_VERSION = 3 as const;
export type ElevationRequest =
  | {
      protocolVersion: typeof ELEVATION_PROTOCOL_VERSION;
      requestId: string;
      windowId: number;
      type: "START_DIRECT_SWITCH";
      payload: {
        targetProfileName: string;
        replaceSlotKey?: IdentitySlotKey;
        deadEndTabId?: number;
      };
    }
  | {
      protocolVersion: typeof ELEVATION_PROTOCOL_VERSION;
      requestId: string;
      windowId: number;
      type: "START_RETURN_TO_BASIS";
      payload: Record<string, never>;
    };
export type ElevationResponse =
  | {
      protocolVersion: typeof ELEVATION_PROTOCOL_VERSION;
      requestId: string;
      ok: true;
      transition: {
        transitionId: string;
        state: PendingTransitionState;
        targetProfileName: string;
        openedConsoleTab: boolean;
      } | null;
    }
  | {
      protocolVersion: typeof ELEVATION_PROTOCOL_VERSION;
      requestId: string;
      ok: false;
      code:
        | PendingTransitionFailureCode
        | "MESSAGE_INVALID"
        | "UNSUPPORTED_SENDER"
        | "TEMPORARILY_UNAVAILABLE";
      transition: null;
    };
export type SessionWorkspaceSummary = Omit<
  SessionWorkspaceSnapshot,
  "sessions"
> & {
  sessions: Array<
    Omit<
      SessionWorkspaceSnapshot["sessions"][number],
      "identitySlotKey" | "label"
    > & {
      label: Omit<
        NonNullable<SessionWorkspaceSnapshot["sessions"][number]["label"]>,
        "identitySlotKey"
      > | null;
    }
  >;
};
export type SessionResponse =
  | {
      protocolVersion: typeof SESSION_WORKSPACE_PROTOCOL_VERSION;
      requestId: string;
      ok: true;
      workspace: SessionWorkspaceSummary | null;
      multiSessionOff?: boolean;
    }
  | {
      protocolVersion: typeof SESSION_WORKSPACE_PROTOCOL_VERSION;
      requestId: string;
      ok: false;
      code:
        | "MESSAGE_INVALID"
        | "UNSUPPORTED_SENDER"
        | "UNSUPPORTED_ADAPTER"
        | "TEMPORARILY_UNAVAILABLE";
      workspace: null;
    };
export type Request =
  | {
      protocolVersion: 1;
      requestId: string;
      type: "GET_ACTIVE_CONFIGURATION";
      payload: Record<string, never>;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "ACTIVATE_MANUAL_CONFIGURATION";
      payload: { rawIni: string };
    };
export type Response =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      active: ActiveConfiguration | null;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      diagnostics: Diagnostic[];
      active: ActiveConfiguration | null;
    };
const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const validDiagnostic = (value: unknown): value is Diagnostic =>
  plain(value) &&
  (value.severity === "error" ||
    value.severity === "warning" ||
    value.severity === "info") &&
  typeof value.code === "string" &&
  typeof value.message === "string" &&
  value.message.length <= 500 &&
  (value.profile === undefined || typeof value.profile === "string") &&
  (value.key === undefined || typeof value.key === "string");
const validProfile = (value: unknown): boolean =>
  plain(value) &&
  typeof value.profileName === "string" &&
  typeof value.accountRef === "string" &&
  typeof value.roleName === "string" &&
  (value.displayName === null || typeof value.displayName === "string") &&
  (value.sourceProfileName === null ||
    typeof value.sourceProfileName === "string") &&
  (value.sourceIdentityMatcher === null ||
    (plain(value.sourceIdentityMatcher) &&
      typeof value.sourceIdentityMatcher.accountRef === "string" &&
      (value.sourceIdentityMatcher.roleName === null ||
        typeof value.sourceIdentityMatcher.roleName === "string"))) &&
  (value.targetRoleName === null || typeof value.targetRoleName === "string") &&
  (value.region === null || typeof value.region === "string") &&
  (value.color === null || typeof value.color === "string") &&
  (value.image === null || typeof value.image === "string") &&
  typeof value.usable === "boolean" &&
  Array.isArray(value.diagnostics) &&
  value.diagnostics.length <= 100 &&
  value.diagnostics.every(validDiagnostic);
const stringList = (value: unknown): boolean =>
  Array.isArray(value) && value.every((v) => typeof v === "string");
const validChain = (value: unknown): boolean =>
  plain(value) &&
  typeof value.profileName === "string" &&
  stringList(value.chain) &&
  (value.chain as string[]).length > 0 &&
  value.hopCount === (value.chain as string[]).length - 1 &&
  typeof value.rootProfileName === "string" &&
  typeof value.reachable === "boolean" &&
  typeof value.cyclic === "boolean" &&
  (value.brokenLinkProfileName === null ||
    typeof value.brokenLinkProfileName === "string") &&
  (value.brokenLinkReason === null ||
    (typeof value.brokenLinkReason === "string" &&
      (CHAIN_BREAK_REASONS as readonly string[]).includes(
        value.brokenLinkReason,
      ))) &&
  value.reachable === (value.brokenLinkProfileName === null);
const validDependencyGraph = (value: unknown): boolean =>
  plain(value) &&
  stringList(value.nodeNames) &&
  Array.isArray(value.edges) &&
  value.edges.every(
    (edge) =>
      plain(edge) &&
      typeof edge.profileName === "string" &&
      typeof edge.sourceProfileName === "string",
  ) &&
  plain(value.chainsByProfile) &&
  Object.values(value.chainsByProfile).every(validChain) &&
  plain(value.descendantsByProfile) &&
  Object.values(value.descendantsByProfile).every(stringList) &&
  stringList(value.cyclicProfileNames);
const validGraph = (value: unknown): value is WorkflowGraph =>
  plain(value) &&
  plain(value.profilesByName) &&
  Object.values(value.profilesByName).every(validProfile) &&
  Array.isArray(value.entryProfileNames) &&
  value.entryProfileNames.every((v) => typeof v === "string") &&
  validDependencyGraph(value.dependencyGraph) &&
  Array.isArray(value.diagnostics) &&
  value.diagnostics.every(validDiagnostic);
export const validateActiveConfiguration = (
  value: unknown,
): value is ActiveConfiguration =>
  plain(value) &&
  value.schemaVersion === 1 &&
  typeof value.rawIni === "string" &&
  value.rawIni.length <= MAX_MANUAL_INI_CHARS &&
  Number.isSafeInteger(value.revision) &&
  (value.revision as number) > 0 &&
  validGraph(value.graph) &&
  Array.isArray(value.diagnostics) &&
  value.diagnostics.every(validDiagnostic);
const REQUEST_ENVELOPE_KEYS = keysOf<{
  protocolVersion: 1;
  requestId: string;
  type: string;
  payload: object;
}>({
  protocolVersion: "required",
  requestId: "required",
  type: "required",
  payload: "required",
});
const NO_PAYLOAD_KEYS = keysOf<
  Extract<Request, { type: "GET_ACTIVE_CONFIGURATION" }>["payload"]
>({});
const MANUAL_INI_PAYLOAD_KEYS = keysOf<
  Extract<Request, { type: "ACTIVATE_MANUAL_CONFIGURATION" }>["payload"]
>({ rawIni: "required" });
const SESSION_LABELS_PAYLOAD_KEYS = keysOf<
  Extract<SessionRequest, { type: "APPLY_SESSION_LABELS" }>["payload"]
>({
  enhancements: "required",
  labels: "required",
  configurationRevision: "required",
});
const SWITCH_ROLE_PREPARATION_KEYS = keysOf<SwitchRolePreparationPayload>({
  transitionId: "required",
  sourceProfileName: "required",
  sourceIdentitySlotKey: "required",
  sourceAccountRef: "required",
  sourceRoleName: "required",
  accountRef: "required",
  roleName: "required",
  displayName: "required",
  color: "required",
  locale: "required",
});
const RESUME_PROMPT_PAYLOAD_KEYS = keysOf<
  ConsoleResumePromptRequest["payload"]
>({ profileName: "required", locale: "required" });
const SOURCE_LAPSED_PAYLOAD_KEYS = keysOf<
  ConsoleSourceLapsedRequest["payload"]
>({ sourceProfileName: "required", locale: "required" });
const RESUMED_PAYLOAD_KEYS = keysOf<ConsoleResumedRequest["payload"]>({
  locale: "required",
});
const RELOADING_PAYLOAD_KEYS = keysOf<ConsoleReloadingRequest["payload"]>({
  locale: "required",
});
const RESUME_PAYLOAD_KEYS = keysOf<ConsoleResumeRequest["payload"]>({
  identitySlotKey: "required",
});
const RESUME_RESPONSE_OK_KEYS = keysOf<
  Extract<ConsoleResumeResponse, { ok: true }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  state: "required",
});
const RESUME_RESPONSE_REFUSED_KEYS = keysOf<
  Extract<ConsoleResumeResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  retryable: "required",
});
const CONTENT_FAILURE_PAYLOAD_KEYS = keysOf<ContentFailureRequest["payload"]>({
  where: "required",
  category: "required",
});
const CHOOSER_NAMES_PAYLOAD_KEYS = keysOf<
  SessionChooserNamesRequest["payload"]
>({ slots: "required" });
const DEAD_END_PAYLOAD_KEYS = keysOf<SessionChooserDeadEndRequest["payload"]>({
  accountId: "required",
});
const MAX_CHOOSER_SLOTS = 32;
const ELEVATION_RESPONSE_OK_KEYS = keysOf<
  Extract<ElevationResponse, { ok: true }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  transition: "required",
});
const ELEVATION_RESPONSE_REFUSED_KEYS = keysOf<
  Extract<ElevationResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
  transition: "required",
});
const ELEVATION_TRANSITION_KEYS = keysOf<
  NonNullable<Extract<ElevationResponse, { ok: true }>["transition"]>
>({
  transitionId: "required",
  state: "required",
  targetProfileName: "required",
  openedConsoleTab: "required",
});
const SESSION_LABEL_KEYS = keysOf<
  NonNullable<SessionWorkspaceSummary["sessions"][number]["label"]>
>({
  profileName: "required",
  matchKind: "required",
  color: "required",
  emphasis: "required",
  configurationRevision: "required",
});
const CONTENT_RESPONSE_OBSERVED_KEYS = keysOf<
  Extract<ContentResponse, { result: unknown }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  result: "required",
});
const CONTENT_RESPONSE_APPLIED_KEYS = keysOf<
  Extract<ContentResponse, { appliedRevision: unknown }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  appliedRevision: "required",
});
const CONTENT_RESPONSE_REFUSED_KEYS = keysOf<
  Extract<ContentResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
});
const PAGE_SESSION_ROW_KEYS = keysOf<
  Pick<ObservedSessionRow, "slotKey" | "identity" | "isCurrent" | "expiresAt">
>({
  slotKey: "required",
  identity: "required",
  isCurrent: "required",
  expiresAt: "required",
});
const OBSERVED_IDENTITY_KEYS = keysOf<ObservedIdentity>({
  accountId: "required",
  accountName: "required",
  principal: "required",
});
const CONTENT_DIAGNOSTIC_PAYLOAD_KEYS = keysOf<
  SwitchRoleContentDiagnosticRequest["payload"]
>({
  transitionId: "required",
  code: "required",
  failureCode: "required",
  field: "required",
  formFound: "required",
});
const SUBMIT_EVIDENCE_PAYLOAD_KEYS = keysOf<
  Extract<SwitchRoleSubmitEvidenceRequest["payload"], { valid: true }>
>({
  transitionId: "required",
  valid: "required",
  sourceIdentitySlotKey: "required",
  failureCode: "required",
});
const LABEL_PROJECTION_KEYS = keysOf<SessionDisplayLabelProjection>({
  identitySlotKey: "required",
  profileName: "required",
  color: "required",
  matchKind: "required",
  emphasis: "required",
  configurationRevision: "required",
});
type SwitchRoleContentOk = Extract<SwitchRoleContentResponse, { ok: true }>;
const SWITCH_CONTENT_OK_KEYS = keysOf<SwitchRoleContentOk>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  result: "required",
});
const SWITCH_CONTENT_REFUSED_KEYS = keysOf<
  Extract<SwitchRoleContentResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
});
const PREPARED_RESULT_KEYS = keysOf<
  Extract<SwitchRoleContentOk["result"], { kind: "prepared" }>
>({
  kind: "required",
  sourceIdentitySlotKey: "required",
  displayFilled: "required",
  colorFilled: "required",
});
const MANUAL_FALLBACK_RESULT_KEYS = keysOf<
  Extract<SwitchRoleContentOk["result"], { kind: "manual_fallback" }>
>({ kind: "required", code: "required" });
const OBSERVATION_SUPPORTED_KEYS = keysOf<
  Extract<ConsoleObservationResult, { kind: "supported" }>
>({ kind: "required", value: "required" });
const OBSERVATION_UNSUPPORTED_KEYS = keysOf<
  Extract<ConsoleObservationResult, { kind: "unsupported" }>
>({ kind: "required", code: "required" });
const OBSERVATION_UNAVAILABLE_KEYS = keysOf<
  Extract<ConsoleObservationResult, { kind: "temporarilyUnavailable" }>
>({ kind: "required" });
const SESSION_RESPONSE_OK_KEYS = keysOf<Extract<SessionResponse, { ok: true }>>(
  {
    protocolVersion: "required",
    requestId: "required",
    ok: "required",
    workspace: "required",
    multiSessionOff: "optional",
  },
);
const SESSION_RESPONSE_REFUSED_KEYS = keysOf<
  Extract<SessionResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
  workspace: "required",
});
export const validateRequest = (value: unknown): Request | null => {
  if (
    !plain(value) ||
    !Object.keys(value).every((key) =>
      ["protocolVersion", "requestId", "type", "payload"].includes(key),
    ) ||
    value.protocolVersion !== 1 ||
    typeof value.requestId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.requestId) ||
    typeof value.type !== "string" ||
    !plain(value.payload)
  )
    return null;
  if (
    value.type === "GET_ACTIVE_CONFIGURATION" &&
    hasExactKeys(value.payload, NO_PAYLOAD_KEYS)
  )
    return value as Request;
  if (
    value.type === "ACTIVATE_MANUAL_CONFIGURATION" &&
    typeof value.payload.rawIni === "string" &&
    value.payload.rawIni.length <= MAX_MANUAL_INI_CHARS &&
    hasExactKeys(value.payload, MANUAL_INI_PAYLOAD_KEYS)
  )
    return value as Request;
  return null;
};
const sessionTypes = new Set(["CONSOLE_OBSERVATION_REQUEST"]);
const SESSION_WORKSPACE_ENVELOPE_KEYS = keysOf<{
  protocolVersion: unknown;
  requestId: string;
  windowId: number;
  type: string;
  payload: object;
}>({
  protocolVersion: "required",
  requestId: "required",
  windowId: "required",
  type: "required",
  payload: "required",
});
const SESSION_WORKSPACE_TYPES = membersOf<SessionWorkspaceRequest["type"]>({
  GET_SESSION_WORKSPACE: true,
  REFRESH_SESSION_WORKSPACE: true,
  READ_MULTI_SESSION: true,
  ENABLE_MULTI_SESSION: true,
});
export const validateSessionWorkspaceRequest = (
  value: unknown,
): SessionWorkspaceRequest | null =>
  plain(value) &&
  hasExactKeys(value, SESSION_WORKSPACE_ENVELOPE_KEYS) &&
  value.protocolVersion === SESSION_WORKSPACE_PROTOCOL_VERSION &&
  typeof value.requestId === "string" &&
  /^[\w-]{1,100}$/.test(value.requestId) &&
  Number.isSafeInteger(value.windowId) &&
  (value.windowId as number) > 0 &&
  typeof value.type === "string" &&
  SESSION_WORKSPACE_TYPES.includes(
    value.type as SessionWorkspaceRequest["type"],
  ) &&
  plain(value.payload) &&
  hasExactKeys(value.payload, NO_PAYLOAD_KEYS)
    ? (value as unknown as SessionWorkspaceRequest)
    : null;
export const validateSessionRequest = (
  value: unknown,
): SessionRequest | null => {
  if (
    !plain(value) ||
    !Object.keys(value).every((key) =>
      ["protocolVersion", "requestId", "type", "payload"].includes(key),
    ) ||
    value.protocolVersion !== 1 ||
    typeof value.requestId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.requestId) ||
    typeof value.type !== "string" ||
    !plain(value.payload)
  )
    return null;
  if (
    sessionTypes.has(value.type) &&
    hasExactKeys(value.payload, NO_PAYLOAD_KEYS)
  )
    return value as SessionRequest;
  if (
    value.type === "APPLY_SESSION_LABELS" &&
    hasExactKeys(value.payload, SESSION_LABELS_PAYLOAD_KEYS) &&
    validateConsoleEnhancements(value.payload.enhancements) &&
    Array.isArray(value.payload.labels) &&
    Number.isSafeInteger(value.payload.configurationRevision) &&
    value.payload.labels.every(validLabelProjection)
  )
    return value as SessionRequest;
  return null;
};
const validRequestEnvelope = (
  value: unknown,
): value is Record<string, unknown> & {
  protocolVersion: 1;
  requestId: string;
  type: string;
  payload: Record<string, unknown>;
} =>
  plain(value) &&
  hasExactKeys(value, REQUEST_ENVELOPE_KEYS) &&
  value.protocolVersion === 1 &&
  typeof value.requestId === "string" &&
  /^[\w-]{1,100}$/.test(value.requestId) &&
  typeof value.type === "string" &&
  plain(value.payload);
export const validProfileName = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 120;
const validIdentitySlotKey = (value: unknown): value is string =>
  isIdentitySlotKey(value);
const DIRECT_SWITCH_PAYLOAD_KEYS = keysOf<
  Extract<ElevationRequest, { type: "START_DIRECT_SWITCH" }>["payload"]
>({
  targetProfileName: "required",
  replaceSlotKey: "optional",
  deadEndTabId: "optional",
});
const validDeadEndTabId = (value: unknown): boolean =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0;
const ELEVATION_ENVELOPE_KEYS = keysOf<{
  protocolVersion: typeof ELEVATION_PROTOCOL_VERSION;
  requestId: string;
  windowId: number;
  type: string;
  payload: object;
}>({
  protocolVersion: "required",
  requestId: "required",
  windowId: "required",
  type: "required",
  payload: "required",
});
const validElevationEnvelope = (
  value: unknown,
): value is Record<string, unknown> & {
  protocolVersion: typeof ELEVATION_PROTOCOL_VERSION;
  requestId: string;
  windowId: number;
  type: string;
  payload: Record<string, unknown>;
} =>
  plain(value) &&
  hasExactKeys(value, ELEVATION_ENVELOPE_KEYS) &&
  value.protocolVersion === ELEVATION_PROTOCOL_VERSION &&
  typeof value.requestId === "string" &&
  /^[\w-]{1,100}$/.test(value.requestId) &&
  Number.isSafeInteger(value.windowId) &&
  (value.windowId as number) > 0 &&
  typeof value.type === "string" &&
  plain(value.payload);
export const validateElevationRequest = (
  value: unknown,
): ElevationRequest | null => {
  if (!validElevationEnvelope(value)) return null;
  if (
    value.type === "START_DIRECT_SWITCH" &&
    hasExactKeys(value.payload, DIRECT_SWITCH_PAYLOAD_KEYS) &&
    validProfileName(value.payload.targetProfileName) &&
    (value.payload.replaceSlotKey === undefined ||
      isIdentitySlotKey(value.payload.replaceSlotKey)) &&
    (value.payload.deadEndTabId === undefined ||
      (validDeadEndTabId(value.payload.deadEndTabId) &&
        value.payload.replaceSlotKey === undefined))
  )
    return value as ElevationRequest;
  if (
    value.type === "START_RETURN_TO_BASIS" &&
    hasExactKeys(value.payload, NO_PAYLOAD_KEYS)
  )
    return value as ElevationRequest;
  return null;
};
const validSwitchRoleSource = (payload: Record<string, unknown>): boolean => {
  if (
    payload.sourceProfileName === null &&
    payload.sourceIdentitySlotKey === null &&
    payload.sourceAccountRef === null &&
    payload.sourceRoleName === null
  )
    return true;
  return (
    validProfileName(payload.sourceProfileName) &&
    validIdentitySlotKey(payload.sourceIdentitySlotKey) &&
    typeof payload.sourceAccountRef === "string" &&
    /^\d{12}$/.test(payload.sourceAccountRef) &&
    typeof payload.sourceRoleName === "string" &&
    payload.sourceRoleName.length > 0 &&
    payload.sourceRoleName.length <= 200
  );
};
export const validateSwitchRoleContentRequest = (
  value: unknown,
): SwitchRoleContentRequest | null => {
  if (
    !validRequestEnvelope(value) ||
    value.type !== "PREPARE_SWITCH_ROLE_FORM" ||
    !hasExactKeys(value.payload, SWITCH_ROLE_PREPARATION_KEYS) ||
    typeof value.payload.transitionId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.payload.transitionId) ||
    !validSwitchRoleSource(value.payload) ||
    typeof value.payload.accountRef !== "string" ||
    value.payload.accountRef.length === 0 ||
    value.payload.accountRef.length > 120 ||
    typeof value.payload.roleName !== "string" ||
    value.payload.roleName.length === 0 ||
    value.payload.roleName.length > 200 ||
    (value.payload.displayName !== null &&
      (typeof value.payload.displayName !== "string" ||
        value.payload.displayName.length > 120)) ||
    (value.payload.color !== null &&
      (typeof value.payload.color !== "string" ||
        !/^#[0-9a-f]{6}$/i.test(value.payload.color))) ||
    !isLocale(value.payload.locale)
  )
    return null;
  return value as unknown as SwitchRoleContentRequest;
};
export const validateConsoleResumePromptRequest = (
  value: unknown,
): ConsoleResumePromptRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "SHOW_CONSOLE_RESUME_PROMPT" &&
  hasExactKeys(value.payload, RESUME_PROMPT_PAYLOAD_KEYS) &&
  validProfileName(value.payload.profileName) &&
  isLocale(value.payload.locale)
    ? (value as unknown as ConsoleResumePromptRequest)
    : null;
export const validateConsoleSourceLapsedRequest = (
  value: unknown,
): ConsoleSourceLapsedRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "SHOW_CONSOLE_SOURCE_LAPSED" &&
  hasExactKeys(value.payload, SOURCE_LAPSED_PAYLOAD_KEYS) &&
  (value.payload.sourceProfileName === null ||
    validProfileName(value.payload.sourceProfileName)) &&
  isLocale(value.payload.locale)
    ? (value as unknown as ConsoleSourceLapsedRequest)
    : null;
export const validateConsoleResumedRequest = (
  value: unknown,
): ConsoleResumedRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "SHOW_CONSOLE_RESUMED" &&
  hasExactKeys(value.payload, RESUMED_PAYLOAD_KEYS) &&
  isLocale(value.payload.locale)
    ? (value as unknown as ConsoleResumedRequest)
    : null;
export const validateConsoleReloadingRequest = (
  value: unknown,
): ConsoleReloadingRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "SHOW_CONSOLE_RELOADING" &&
  hasExactKeys(value.payload, RELOADING_PAYLOAD_KEYS) &&
  isLocale(value.payload.locale)
    ? (value as unknown as ConsoleReloadingRequest)
    : null;
export const validateConsoleResumeRequest = (
  value: unknown,
): ConsoleResumeRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "START_CONSOLE_RESUME" &&
  hasExactKeys(value.payload, RESUME_PAYLOAD_KEYS) &&
  isIdentitySlotKey(value.payload.identitySlotKey)
    ? (value as unknown as ConsoleResumeRequest)
    : null;

const RESUME_OK_STATES: ReadonlySet<string> = new Set<
  Extract<ConsoleResumeResponse, { ok: true }>["state"]
>(["resumed", "under-way", "awaiting-sign-in"]);

export const validateConsoleResumeResponse = (
  value: unknown,
  requestId: string,
): ConsoleResumeResponse | null => {
  if (
    !plain(value) ||
    value.protocolVersion !== 1 ||
    value.requestId !== requestId
  )
    return null;
  if (
    value.ok === true &&
    hasExactKeys(value, RESUME_RESPONSE_OK_KEYS) &&
    RESUME_OK_STATES.has(value.state as string)
  )
    return value as unknown as ConsoleResumeResponse;
  if (
    value.ok === false &&
    hasExactKeys(value, RESUME_RESPONSE_REFUSED_KEYS) &&
    typeof value.retryable === "boolean"
  )
    return value as unknown as ConsoleResumeResponse;
  return null;
};

export const validateContentFailureRequest = (
  value: unknown,
): ContentFailureRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "CONTENT_SCRIPT_FAILED" &&
  hasExactKeys(value.payload, CONTENT_FAILURE_PAYLOAD_KEYS) &&
  typeof value.payload.where === "string" &&
  /^[a-z][a-z-]{0,39}$/.test(value.payload.where) &&
  isDiagnosticErrorCategory(value.payload.category)
    ? (value as unknown as ContentFailureRequest)
    : null;

export const validateSessionChooserNamesRequest = (
  value: unknown,
): SessionChooserNamesRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "SESSION_CHOOSER_NAMES" &&
  hasExactKeys(value.payload, CHOOSER_NAMES_PAYLOAD_KEYS) &&
  Array.isArray(value.payload.slots) &&
  value.payload.slots.length <= MAX_CHOOSER_SLOTS &&
  value.payload.slots.every(
    (slot: unknown) =>
      typeof slot === "string" && /^\d{12}-[a-z0-9]{1,32}$/.test(slot),
  )
    ? (value as unknown as SessionChooserNamesRequest)
    : null;

export const validateSessionChooserDeadEndRequest = (
  value: unknown,
): SessionChooserDeadEndRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "SESSION_CHOOSER_DEAD_END" &&
  hasExactKeys(value.payload, DEAD_END_PAYLOAD_KEYS) &&
  (value.payload.accountId === null ||
    (typeof value.payload.accountId === "string" &&
      /^\d{12}$/.test(value.payload.accountId)))
    ? (value as unknown as SessionChooserDeadEndRequest)
    : null;

export const validateSessionChooserOpenPopupRequest = (
  value: unknown,
): SessionChooserOpenPopupRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "SESSION_CHOOSER_OPEN_POPUP" &&
  hasExactKeys(value.payload, NO_PAYLOAD_KEYS)
    ? (value as unknown as SessionChooserOpenPopupRequest)
    : null;

export const validateSwitchRoleContentDiagnosticRequest = (
  value: unknown,
): SwitchRoleContentDiagnosticRequest | null => {
  if (
    !validRequestEnvelope(value) ||
    value.type !== "SWITCH_ROLE_CONTENT_DIAGNOSTIC" ||
    !hasExactKeys(value.payload, CONTENT_DIAGNOSTIC_PAYLOAD_KEYS) ||
    typeof value.payload.transitionId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.payload.transitionId) ||
    !isSwitchRoleContentDiagnosticCode(value.payload.code) ||
    (value.payload.failureCode !== null &&
      (typeof value.payload.failureCode !== "string" ||
        !/^[A-Z][A-Z0-9_]{0,63}$/.test(value.payload.failureCode))) ||
    (value.payload.field !== null &&
      !isSwitchRoleLookupField(value.payload.field)) ||
    typeof value.payload.formFound !== "boolean"
  )
    return null;
  return value as unknown as SwitchRoleContentDiagnosticRequest;
};
export const validateSwitchRoleSubmitEvidenceRequest = (
  value: unknown,
): SwitchRoleSubmitEvidenceRequest | null => {
  if (
    !validRequestEnvelope(value) ||
    value.type !== "SWITCH_ROLE_SUBMIT_EVIDENCE" ||
    !hasExactKeys(value.payload, SUBMIT_EVIDENCE_PAYLOAD_KEYS) ||
    typeof value.payload.transitionId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.payload.transitionId) ||
    typeof value.payload.valid !== "boolean"
  )
    return null;
  if (
    value.payload.valid === true &&
    (value.payload.sourceIdentitySlotKey === null ||
      validIdentitySlotKey(value.payload.sourceIdentitySlotKey)) &&
    value.payload.failureCode === null
  )
    return value as unknown as SwitchRoleSubmitEvidenceRequest;
  if (
    value.payload.valid === false &&
    value.payload.sourceIdentitySlotKey === null &&
    [
      "SWITCH_ROLE_FORM_UNSUPPORTED",
      "SWITCH_ROLE_SOURCE_MISMATCH",
      "SWITCH_ROLE_SOURCE_AMBIGUOUS",
      "TARGET_FIELDS_MISMATCH",
    ].includes(String(value.payload.failureCode))
  )
    return value as unknown as SwitchRoleSubmitEvidenceRequest;
  return null;
};
const validLabelProjection = (value: unknown): boolean =>
  plain(value) &&
  hasExactKeys(value, LABEL_PROJECTION_KEYS) &&
  typeof value.identitySlotKey === "string" &&
  isIdentitySlotKey(value.identitySlotKey) &&
  typeof value.profileName === "string" &&
  value.profileName.length <= 120 &&
  (value.color === null ||
    (typeof value.color === "string" && /^#[0-9a-f]{6}$/i.test(value.color))) &&
  (value.matchKind === "confirmed" || value.matchKind === "unique-inferred") &&
  ["none", "current", "expected-source"].includes(String(value.emphasis)) &&
  typeof value.configurationRevision === "number" &&
  Number.isSafeInteger(value.configurationRevision) &&
  value.configurationRevision > 0;
const validSessionSnapshot = (value: unknown): boolean => {
  const count =
    value && typeof value === "object" && "awsReportedSessionCount" in value
      ? (value as { awsReportedSessionCount?: unknown }).awsReportedSessionCount
      : undefined;
  if (
    !plain(value) ||
    !Object.keys(value).every((key) =>
      [
        "adapterVersion",
        "observedAt",
        "current",
        "otherSessions",
        "awsReportedSessionCount",
        "canAddIdentity",
        "multiSessionState",
        "enumerated",
        "diagnostics",
      ].includes(key),
    ) ||
    ![
      "adapterVersion",
      "observedAt",
      "current",
      "otherSessions",
      "awsReportedSessionCount",
      "canAddIdentity",
      "multiSessionState",
      "enumerated",
      "diagnostics",
    ].every((key) => key in value) ||
    value.enumerated !== false ||
    value.adapterVersion !== 1 ||
    !Number.isSafeInteger(value.observedAt) ||
    !Array.isArray(value.otherSessions) ||
    value.otherSessions.length > 10 ||
    (value.current !== null && !plain(value.current)) ||
    (count !== null &&
      (!Number.isSafeInteger(count) ||
        (count as number) < 0 ||
        (count as number) > 5)) ||
    !Array.isArray(value.diagnostics) ||
    !["enabled", "disabled", "unknown"].includes(
      String(value.multiSessionState),
    ) ||
    (value.canAddIdentity !== null && typeof value.canAddIdentity !== "boolean")
  )
    return false;
  const rows = [value.current, ...value.otherSessions].filter(
    (row): row is Record<string, unknown> => plain(row),
  );
  return rows.every(
    (row) =>
      typeof row.slotKey === "string" &&
      isIdentitySlotKey(row.slotKey) &&
      hasExactKeys(row, PAGE_SESSION_ROW_KEYS) &&
      typeof row.isCurrent === "boolean" &&
      row.expiresAt === null &&
      plain(row.identity) &&
      hasExactKeys(row.identity, OBSERVED_IDENTITY_KEYS) &&
      Object.values(row.identity as Record<string, unknown>).every(
        (field) =>
          field === null || (typeof field === "string" && field.length <= 200),
      ),
  );
};
export const validateConsoleObservationResult = (
  value: unknown,
): value is ConsoleObservationResult => {
  if (!plain(value)) return false;
  if (value.kind === "supported")
    return (
      hasExactKeys(value, OBSERVATION_SUPPORTED_KEYS) &&
      validSessionSnapshot(value.value)
    );
  if (value.kind === "unsupported")
    return (
      hasExactKeys(value, OBSERVATION_UNSUPPORTED_KEYS) &&
      typeof value.code === "string" &&
      [
        "UNSUPPORTED_HOST",
        "SESSION_NOT_IDENTIFIED",
        "INCOMPATIBLE_STRUCTURE",
        "AMBIGUOUS_SESSION",
        "NATIVE_CONTROL_UNAVAILABLE",
      ].includes(value.code)
    );
  return (
    value.kind === "temporarilyUnavailable" &&
    hasExactKeys(value, OBSERVATION_UNAVAILABLE_KEYS)
  );
};
export const validateContentRequest = (
  value: unknown,
): ContentRequest | null => {
  const request = validateSessionRequest(value);
  return request &&
    (request.type === "CONSOLE_OBSERVATION_REQUEST" ||
      request.type === "APPLY_SESSION_LABELS")
    ? request
    : null;
};
export const validateContentResponse = (
  value: unknown,
  requestId: string,
): ContentResponse | null => {
  if (
    !plain(value) ||
    value.protocolVersion !== 1 ||
    value.requestId !== requestId ||
    typeof value.ok !== "boolean"
  )
    return null;
  if (
    value.ok === false &&
    hasExactKeys(value, CONTENT_RESPONSE_REFUSED_KEYS) &&
    value.code === "MESSAGE_INVALID"
  )
    return value as ContentResponse;
  if (
    value.ok === true &&
    hasExactKeys(value, CONTENT_RESPONSE_OBSERVED_KEYS) &&
    validateConsoleObservationResult(value.result)
  )
    return value as ContentResponse;
  if (
    value.ok === true &&
    hasExactKeys(value, CONTENT_RESPONSE_APPLIED_KEYS) &&
    Number.isSafeInteger(value.appliedRevision) &&
    (value.appliedRevision as number) > 0
  )
    return value as ContentResponse;
  return null;
};
export const validateSwitchRoleContentResponse = (
  value: unknown,
  requestId: string,
): SwitchRoleContentResponse | null => {
  if (
    !plain(value) ||
    !(
      hasExactKeys(value, SWITCH_CONTENT_OK_KEYS) ||
      hasExactKeys(value, SWITCH_CONTENT_REFUSED_KEYS)
    ) ||
    value.protocolVersion !== 1 ||
    value.requestId !== requestId ||
    typeof value.ok !== "boolean"
  )
    return null;
  if (value.ok === false)
    return hasExactKeys(value, SWITCH_CONTENT_REFUSED_KEYS) &&
      value.code === "FORM_STALE"
      ? (value as SwitchRoleContentResponse)
      : null;
  if (!plain(value.result)) return null;
  if (
    value.result.kind === "prepared" &&
    hasExactKeys(value.result, PREPARED_RESULT_KEYS) &&
    (value.result.sourceIdentitySlotKey === null ||
      validIdentitySlotKey(value.result.sourceIdentitySlotKey)) &&
    typeof value.result.displayFilled === "boolean" &&
    typeof value.result.colorFilled === "boolean"
  )
    return value as SwitchRoleContentResponse;
  if (
    value.result.kind === "manual_fallback" &&
    hasExactKeys(value.result, MANUAL_FALLBACK_RESULT_KEYS) &&
    [
      "SWITCH_ROLE_FORM_UNSUPPORTED",
      "SWITCH_ROLE_SOURCE_MISMATCH",
      "SWITCH_ROLE_SOURCE_AMBIGUOUS",
      "TARGET_FIELDS_MISMATCH",
    ].includes(String(value.result.code))
  )
    return value as SwitchRoleContentResponse;
  return null;
};
export type WorkerPingRequest = {
  protocolVersion: 1;
  requestId: string;
  type: "WORKER_PING";
  payload: Record<string, never>;
};
export type WorkerPingResponse =
  | { protocolVersion: 1; requestId: string; ok: true }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      code: "UNSUPPORTED_SENDER";
    };
const WORKER_PING_RESPONSE_KEYS = keysOf<{
  protocolVersion: unknown;
  requestId: unknown;
  ok: unknown;
}>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
});
export const validateWorkerPingRequest = (
  value: unknown,
): WorkerPingRequest | null =>
  validRequestEnvelope(value) &&
  value.type === "WORKER_PING" &&
  hasExactKeys(value.payload, NO_PAYLOAD_KEYS)
    ? (value as unknown as WorkerPingRequest)
    : null;
export const validateWorkerPingResponse = (
  value: unknown,
  requestId: string,
): boolean =>
  plain(value) &&
  hasExactKeys(value, WORKER_PING_RESPONSE_KEYS) &&
  value.protocolVersion === 1 &&
  value.requestId === requestId &&
  value.ok === true;
export const validateWorkerSender = (
  sender: chrome.runtime.MessageSender,
): boolean => {
  const id = chrome.runtime.id;
  return Boolean(
    id &&
      sender.id === id &&
      !sender.tab &&
      (sender.url === undefined ||
        sender.url === `chrome-extension://${id}/service-worker.js`),
  );
};
export const validateConfigurationSender = (
  sender: chrome.runtime.MessageSender,
): "popup" | "options" | "setup" | null => {
  const id = chrome.runtime.id;
  if (!id || sender.id !== id) return null;
  if (!sender.tab && sender.url === `chrome-extension://${id}/popup.html`)
    return "popup";
  const page = extensionPageOf(sender);
  return page === "options" || page === "setup" ? page : null;
};
export const SESSION_DETAILS_PAGE = "session-details.html";
export const validateSessionSender = (
  sender: chrome.runtime.MessageSender,
): "popup" | "details" | "console" | "signin" | "chooser" | null => {
  const id = chrome.runtime.id;
  if (!id || sender.id !== id) return null;
  if (!sender.tab && sender.url === `chrome-extension://${id}/popup.html`)
    return "popup";
  if (sender.url === `chrome-extension://${id}/${SESSION_DETAILS_PAGE}`)
    return "details";
  if (sender.tab?.incognito !== false) return null;
  if (
    sender.tab?.url &&
    sender.url &&
    consoleSessionKey(sender.tab.url) &&
    consoleSessionKey(sender.url)
  )
    return "console";
  if (
    sender.tab?.url &&
    sender.url &&
    isSupportedSwitchRoleUrl(sender.tab.url) &&
    isSupportedSwitchRoleUrl(sender.url)
  )
    return "signin";
  if (
    sender.tab?.url &&
    sender.url &&
    isSessionChooserUrl(sender.tab.url) &&
    isSessionChooserUrl(sender.url)
  )
    return "chooser";
  return null;
};
export const validateSessionResponse = (
  value: unknown,
): SessionResponse | null => {
  if (
    !plain(value) ||
    value.protocolVersion !== SESSION_WORKSPACE_PROTOCOL_VERSION ||
    typeof value.requestId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.requestId) ||
    typeof value.ok !== "boolean" ||
    !(value.workspace === null || validWorkspace(value.workspace))
  )
    return null;
  if (
    value.ok &&
    hasExactKeys(value, SESSION_RESPONSE_OK_KEYS) &&
    (value.multiSessionOff === undefined ||
      typeof value.multiSessionOff === "boolean")
  )
    return value as SessionResponse;
  if (
    !value.ok &&
    hasExactKeys(value, SESSION_RESPONSE_REFUSED_KEYS) &&
    (value.code === "MESSAGE_INVALID" ||
      value.code === "UNSUPPORTED_SENDER" ||
      value.code === "UNSUPPORTED_ADAPTER" ||
      value.code === "TEMPORARILY_UNAVAILABLE") &&
    value.workspace === null
  )
    return value as SessionResponse;
  return null;
};
const transitionFailureCodes = new Set<string>(
  PENDING_TRANSITION_FAILURE_CODES,
);
export const validateElevationResponse = (
  value: unknown,
): ElevationResponse | null => {
  if (
    !plain(value) ||
    value.protocolVersion !== ELEVATION_PROTOCOL_VERSION ||
    typeof value.requestId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.requestId) ||
    typeof value.ok !== "boolean" ||
    !("transition" in value)
  )
    return null;
  if (
    value.ok === true &&
    hasExactKeys(value, ELEVATION_RESPONSE_OK_KEYS) &&
    (value.transition === null ||
      (plain(value.transition) &&
        hasExactKeys(value.transition, ELEVATION_TRANSITION_KEYS) &&
        typeof value.transition.transitionId === "string" &&
        /^[\w-]{1,100}$/.test(value.transition.transitionId) &&
        validProfileName(value.transition.targetProfileName) &&
        typeof value.transition.openedConsoleTab === "boolean" &&
        [
          "requested",
          "console_tab_selected",
          "switch_submitted",
          "console_observed",
          "confirmed",
          "manual_fallback",
          "expired",
          "cancelled",
        ].includes(String(value.transition.state))))
  )
    return value as ElevationResponse;
  if (
    value.ok === false &&
    hasExactKeys(value, ELEVATION_RESPONSE_REFUSED_KEYS) &&
    value.transition === null &&
    (transitionFailureCodes.has(String(value.code)) ||
      [
        "MESSAGE_INVALID",
        "UNSUPPORTED_SENDER",
        "TEMPORARILY_UNAVAILABLE",
      ].includes(String(value.code)))
  )
    return value as ElevationResponse;
  return null;
};
const WORKSPACE_KEYS = keysOf<SessionWorkspaceSummary>({
  canReturnToBasis: "required",
  awsReportedSessionCount: "required",
  observedTabCount: "required",
  trackedSessionCount: "required",
  multiSessionState: "required",
  canAddIdentity: "required",
  capacity: "required",
  sessions: "required",
});
const WORKSPACE_SESSION_KEYS = keysOf<
  SessionWorkspaceSummary["sessions"][number]
>({
  accountId: "required",
  principal: "required",
  tabCount: "required",
  here: "required",
  presence: "required",
  label: "required",
});
const validWorkspace = (value: unknown): boolean => {
  if (!plain(value)) return false;
  if (!hasExactKeys(value, WORKSPACE_KEYS)) return false;
  if (
    typeof value.observedTabCount !== "number" ||
    !Number.isSafeInteger(value.observedTabCount) ||
    value.observedTabCount < 0
  )
    return false;
  if (
    typeof value.trackedSessionCount !== "number" ||
    !Number.isSafeInteger(value.trackedSessionCount) ||
    value.trackedSessionCount < 0
  )
    return false;
  if (
    value.awsReportedSessionCount !== null &&
    (typeof value.awsReportedSessionCount !== "number" ||
      !Number.isSafeInteger(value.awsReportedSessionCount) ||
      value.awsReportedSessionCount < 0 ||
      value.awsReportedSessionCount > 5)
  )
    return false;
  const observedTabCount = value.observedTabCount as number;
  const trackedSessionCount = value.trackedSessionCount as number;
  const awsReportedSessionCount = value.awsReportedSessionCount as
    | number
    | null;
  const sessions = value.sessions;
  return (
    Number.isSafeInteger(observedTabCount) &&
    observedTabCount >= 0 &&
    Number.isSafeInteger(trackedSessionCount) &&
    trackedSessionCount >= 0 &&
    (awsReportedSessionCount === null ||
      (Number.isSafeInteger(awsReportedSessionCount) &&
        awsReportedSessionCount >= 0 &&
        awsReportedSessionCount <= 5)) &&
    ["enabled", "disabled", "unknown"].includes(
      String(value.multiSessionState),
    ) &&
    (value.canAddIdentity === null ||
      typeof value.canAddIdentity === "boolean") &&
    ["available", "full", "unknown"].includes(String(value.capacity)) &&
    Array.isArray(sessions) &&
    sessions.every(
      (session) =>
        plain(session) &&
        hasExactKeys(session, WORKSPACE_SESSION_KEYS) &&
        typeof session.here === "boolean" &&
        ["listed", "unlisted", "unknown"].includes(String(session.presence)) &&
        (session.label === null || plain(session.label)) &&
        (session.label === null ||
          (typeof session.label.profileName === "string" &&
            hasExactKeys(session.label, SESSION_LABEL_KEYS) &&
            (session.label.matchKind === "confirmed" ||
              session.label.matchKind === "unique-inferred") &&
            (session.label.color === null ||
              typeof session.label.color === "string") &&
            ["none", "current", "expected-source"].includes(
              String(session.label.emphasis),
            ) &&
            typeof session.label.configurationRevision === "number" &&
            Number.isSafeInteger(session.label.configurationRevision) &&
            session.label.configurationRevision > 0 &&
            [
              "profileName",
              "matchKind",
              "color",
              "emphasis",
              "configurationRevision",
            ].every(
              (key) => key in (session.label as Record<string, unknown>),
            ))) &&
        typeof session.tabCount === "number",
    )
  );
};
export const validateResponse = (value: unknown): Response | null => {
  if (
    !plain(value) ||
    value.protocolVersion !== 1 ||
    typeof value.requestId !== "string" ||
    !/^[\w-]{1,100}$/.test(value.requestId) ||
    typeof value.ok !== "boolean" ||
    !(value.active === null || validateActiveConfiguration(value.active))
  )
    return null;
  if (
    value.ok === true &&
    Object.keys(value).every((key) =>
      ["protocolVersion", "requestId", "ok", "active"].includes(key),
    )
  )
    return value as Response;
  if (
    value.ok === false &&
    Array.isArray(value.diagnostics) &&
    value.diagnostics.length <= 100 &&
    value.diagnostics.every(validDiagnostic) &&
    Object.keys(value).every((key) =>
      ["protocolVersion", "requestId", "ok", "diagnostics", "active"].includes(
        key,
      ),
    )
  )
    return value as Response;
  return null;
};
const failure = (requestId: string): Response => ({
  protocolVersion: 1,
  requestId,
  ok: false,
  diagnostics: [
    diagnostic("MESSAGE_INVALID", "Request could not be processed."),
  ],
  active: null,
});
export const routeRequest = async (
  service: ConfigurationService,
  value: unknown,
  sender: chrome.runtime.MessageSender,
  onActivated?: () => void,
): Promise<Response> => {
  const request = validateRequest(value);
  const id =
    request?.requestId ??
    (plain(value) &&
    typeof value.requestId === "string" &&
    /^[\w-]{1,100}$/.test(value.requestId)
      ? value.requestId
      : "invalid");
  if (!request || validateConfigurationSender(sender) === null)
    return failure(id);
  try {
    if (request.type === "GET_ACTIVE_CONFIGURATION")
      return {
        protocolVersion: 1,
        requestId: id,
        ok: true,
        active: await service.getActive(),
      };
    const result = await service.activateManual(request.payload.rawIni);
    if (result.ok) onActivated?.();
    return result.ok
      ? { protocolVersion: 1, requestId: id, ok: true, active: result.active }
      : {
          protocolVersion: 1,
          requestId: id,
          ok: false,
          diagnostics: result.diagnostics.slice(0, 100),
          active: result.active,
        };
  } catch {
    return failure(id);
  }
};
