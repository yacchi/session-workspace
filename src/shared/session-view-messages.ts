import { hasExactKeys, keysOf, membersOf } from "../domain/exact-keys";
import {
  isIdentitySlotKey,
  LIFECYCLE_ACTION_STATES,
  LIFECYCLE_FAILURE_CODES,
  type LifecycleActionState,
  type LifecycleFailureCode,
  type LifecycleKind,
  type LifecycleState,
  type RecoveryCommandKind,
  type RecoveryState,
  type SessionRowCommandKind,
  type SessionViewCommandKind,
} from "../domain/lifecycle";
import { isLocale, type Locale } from "../domain/locale";
import {
  isSessionInstanceRef,
  type IdentitySlotKey,
  type SessionInstanceRef,
} from "../domain/session";
import type { EntryRouteKind } from "../domain/session-projection";
import type { SessionResolutionBasis } from "../domain/session-resolution";

export type {
  RecoveryCommandKind,
  SessionRowCommandKind,
  SessionViewCommandKind,
};

export interface SessionViewCommand {
  kind: SessionViewCommandKind;
  actionId: string;
}

export type SessionViewAttribution =
  | "unconfirmed"
  | "resolved"
  | "outside-configuration";

export interface SessionViewRow {
  rowId: IdentitySlotKey;
  instance: SessionInstanceRef;
  parent: SessionInstanceRef | null;
  depth: number;
  route: EntryRouteKind;
  status: "active" | "expired" | "inactive";
  attribution: SessionViewAttribution;
  profileName: string | null;
  entryProfileName: string | null;
  resolution: SessionResolutionBasis;
  accountId: string | null;
  principalLabel: string | null;
  expiresAt: number | null;
  commands: SessionViewCommand[];
}

export interface RecoveryViewRow {
  targetRowId: IdentitySlotKey;
  target: SessionInstanceRef;
  state: RecoveryState;
  expiresAt: number;
  commands: SessionViewCommand[];
}

export interface LifecycleActionViewRow {
  targetRowId: IdentitySlotKey;
  target: SessionInstanceRef;
  kind: SessionViewCommandKind;
  state: LifecycleActionState;
  failureCode: LifecycleFailureCode | null;
  retry: boolean;
}

export interface SessionViewOperation {
  kind: LifecycleKind;
  state: LifecycleState;
  target: SessionInstanceRef | null;
}

export type SessionViewRefusalCode =
  | "MESSAGE_INVALID"
  | "UNSUPPORTED_SENDER"
  | "UNSUPPORTED_VERSION"
  | "TEMPORARILY_UNAVAILABLE"
  | "CAPABILITY_REJECTED"
  | "OPERATION_REFUSED";

export const SESSION_VIEW_PROTOCOL_VERSION = 2 as const;

export interface SessionViewQuery {
  step?: "held";
}

export type SessionViewRequest =
  | {
      protocolVersion: typeof SESSION_VIEW_PROTOCOL_VERSION;
      requestId: string;
      windowId: number;
      type: "GET_SESSION_VIEW";
      payload: SessionViewQuery;
    }
  | {
      protocolVersion: typeof SESSION_VIEW_PROTOCOL_VERSION;
      requestId: string;
      windowId: number;
      type: "RUN_SESSION_VIEW_COMMAND";
      payload: {
        actionId: string;
        kind: SessionViewCommandKind;
        target: SessionInstanceRef;
        source: SessionInstanceRef | null;
      };
    }
  | {
      protocolVersion: typeof SESSION_VIEW_PROTOCOL_VERSION;
      requestId: string;
      windowId: number;
      type: "START_MULTI_SESSION_ENABLE";
      payload: Record<string, never>;
    };

export type SessionViewSection =
  | { kind: "locale"; locale: Locale }
  | { kind: "refusal"; code: SessionViewRefusalCode }
  | { kind: "operation"; operation: SessionViewOperation }
  | { kind: "sessions"; rows: SessionViewRow[] }
  | { kind: "recoveries"; rows: RecoveryViewRow[] }
  | { kind: "actions"; rows: LifecycleActionViewRow[] };

export interface SessionViewResponse {
  protocolVersion: typeof SESSION_VIEW_PROTOCOL_VERSION;
  requestId: string;
  ok: boolean;
  sections: SessionViewSection[];
}

export interface SessionViewDiagnostic {
  scope: "section" | "duplicate-section" | "row" | "command";
  at: string;
}

export interface SessionViewPayload {
  requestId: string;
  locale: Locale | null;
  refusal: SessionViewRefusalCode | null;
  operation: SessionViewOperation | null;
  rows: SessionViewRow[];
  recoveries: RecoveryViewRow[];
  actions: LifecycleActionViewRow[];
}

export type SessionViewParse =
  | { accepted: false }
  | {
      accepted: true;
      value: SessionViewPayload;
      diagnostics: readonly SessionViewDiagnostic[];
    };

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const id = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,100}$/.test(value);
const bounded = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= 120;

const REQUEST_KEYS = keysOf<{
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
const EMPTY_PAYLOAD_KEYS = keysOf<Record<string, never>>({});
const QUERY_PAYLOAD_KEYS = keysOf<SessionViewQuery>({ step: "optional" });
const COMMAND_PAYLOAD_KEYS = keysOf<
  Extract<SessionViewRequest, { type: "RUN_SESSION_VIEW_COMMAND" }>["payload"]
>({
  actionId: "required",
  kind: "required",
  target: "required",
  source: "required",
});
const RESPONSE_KEYS = keysOf<SessionViewResponse>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  sections: "required",
});
const ROW_KEYS = keysOf<SessionViewRow>({
  rowId: "required",
  instance: "required",
  parent: "required",
  depth: "required",
  route: "required",
  status: "required",
  attribution: "required",
  profileName: "required",
  entryProfileName: "required",
  resolution: "required",
  accountId: "required",
  principalLabel: "required",
  expiresAt: "required",
  commands: "required",
});
const RECOVERY_ROW_KEYS = keysOf<RecoveryViewRow>({
  targetRowId: "required",
  target: "required",
  state: "required",
  expiresAt: "required",
  commands: "required",
});
const ACTION_ROW_KEYS = keysOf<LifecycleActionViewRow>({
  targetRowId: "required",
  target: "required",
  kind: "required",
  state: "required",
  failureCode: "required",
  retry: "required",
});
const COMMAND_KEYS = keysOf<SessionViewCommand>({
  kind: "required",
  actionId: "required",
});
const OPERATION_KEYS = keysOf<SessionViewOperation>({
  kind: "required",
  state: "required",
  target: "required",
});
const LOCALE_SECTION_KEYS = keysOf<
  Extract<SessionViewSection, { kind: "locale" }>
>({ kind: "required", locale: "required" });
const REFUSAL_SECTION_KEYS = keysOf<
  Extract<SessionViewSection, { kind: "refusal" }>
>({ kind: "required", code: "required" });
const OPERATION_SECTION_KEYS = keysOf<
  Extract<SessionViewSection, { kind: "operation" }>
>({ kind: "required", operation: "required" });
const ROWS_SECTION_KEYS = keysOf<
  Extract<SessionViewSection, { kind: "sessions" }>
>({ kind: "required", rows: "required" });
const ROUTES = membersOf<EntryRouteKind>({
  "from-session": true,
  reissue: true,
  detached: true,
});
const STATUSES = membersOf<SessionViewRow["status"]>({
  active: true,
  expired: true,
  inactive: true,
});
const ATTRIBUTIONS = membersOf<SessionViewAttribution>({
  unconfirmed: true,
  resolved: true,
  "outside-configuration": true,
});
const RESOLUTIONS = membersOf<SessionResolutionBasis>({
  "confirmed-current": true,
  "unique-identity-match": true,
  ambiguous: true,
  none: true,
});
export const ROW_COMMAND_KINDS = membersOf<SessionRowCommandKind>({
  START_SIGN_OUT: true,
  START_HARD_REACTIVATION: true,
});
export const RECOVERY_COMMAND_KINDS = membersOf<RecoveryCommandKind>({
  RETURN_TO_WORKING_ROLE: true,
  SHOW_MANUAL_RECOVERY: true,
  CONFIRM_DIFFERENT_SLOT_RECOVERY: true,
});
const COMMAND_KINDS: readonly SessionViewCommandKind[] = [
  ...ROW_COMMAND_KINDS,
  ...RECOVERY_COMMAND_KINDS,
];
const REFUSAL_CODES = membersOf<SessionViewRefusalCode>({
  MESSAGE_INVALID: true,
  UNSUPPORTED_SENDER: true,
  UNSUPPORTED_VERSION: true,
  TEMPORARILY_UNAVAILABLE: true,
  CAPABILITY_REJECTED: true,
  OPERATION_REFUSED: true,
});
const OPERATION_KINDS = membersOf<LifecycleKind>({
  sign_out: true,
  automatic_reentry: true,
  expired_recovery: true,
  hard_renewal: true,
  multi_session_enable: true,
});
const OPERATION_STATES = membersOf<LifecycleState>({
  requested: true,
  native_control_opened: true,
  awaiting_user_action: true,
  aws_state_observed: true,
  confirmed: true,
  manual_fallback: true,
  expired: true,
  cancelled: true,
});
const RECOVERY_STATES = membersOf<RecoveryState>({
  detected: true,
  authorized: true,
  switching: true,
  "target-confirmed": true,
  reloading: true,
  manual_fallback: true,
  completed: true,
  failed: true,
});
const ACTION_STATES: readonly LifecycleActionState[] = LIFECYCLE_ACTION_STATES;
const FAILURE_CODES: readonly LifecycleFailureCode[] = LIFECYCLE_FAILURE_CODES;
const REQUEST_TYPES = membersOf<SessionViewRequest["type"]>({
  GET_SESSION_VIEW: true,
  RUN_SESSION_VIEW_COMMAND: true,
  START_MULTI_SESSION_ENABLE: true,
});

export type SessionViewRequestParse =
  | { kind: "request"; request: SessionViewRequest }
  | { kind: "unsupported-version"; requestId: string }
  | null;

export const parseSessionViewRequest = (
  value: unknown,
): SessionViewRequestParse => {
  if (
    !plain(value) ||
    !hasExactKeys(value, REQUEST_KEYS) ||
    !id(value.requestId) ||
    !Number.isSafeInteger(value.windowId) ||
    (value.windowId as number) <= 0 ||
    typeof value.type !== "string" ||
    !REQUEST_TYPES.includes(value.type as SessionViewRequest["type"]) ||
    !plain(value.payload)
  ) {
    return null;
  }
  if (value.protocolVersion !== SESSION_VIEW_PROTOCOL_VERSION) {
    return { kind: "unsupported-version", requestId: value.requestId };
  }
  if (value.type === "RUN_SESSION_VIEW_COMMAND") {
    return hasExactKeys(value.payload, COMMAND_PAYLOAD_KEYS) &&
      id(value.payload.actionId) &&
      COMMAND_KINDS.includes(value.payload.kind as SessionViewCommandKind) &&
      isSessionInstanceRef(value.payload.target) &&
      (value.payload.source === null ||
        isSessionInstanceRef(value.payload.source))
      ? { kind: "request", request: value as unknown as SessionViewRequest }
      : null;
  }
  if (value.type === "GET_SESSION_VIEW") {
    return hasExactKeys(value.payload, QUERY_PAYLOAD_KEYS) &&
      (value.payload.step === undefined || value.payload.step === "held")
      ? { kind: "request", request: value as unknown as SessionViewRequest }
      : null;
  }
  return hasExactKeys(value.payload, EMPTY_PAYLOAD_KEYS)
    ? { kind: "request", request: value as unknown as SessionViewRequest }
    : null;
};

const parseCommand = (
  value: unknown,
  allowed: readonly SessionViewCommandKind[],
): SessionViewCommand | null =>
  plain(value) &&
  hasExactKeys(value, COMMAND_KEYS) &&
  allowed.includes(value.kind as SessionViewCommandKind) &&
  id(value.actionId)
    ? { kind: value.kind as SessionViewCommandKind, actionId: value.actionId }
    : null;

const parseCommands = (
  value: readonly unknown[],
  allowed: readonly SessionViewCommandKind[],
  at: string,
  diagnostics: SessionViewDiagnostic[],
): SessionViewCommand[] => {
  const commands: SessionViewCommand[] = [];
  value.forEach((candidate, position) => {
    const command = parseCommand(candidate, allowed);
    if (command === null) {
      diagnostics.push({ scope: "command", at: `${at}/${position}` });
      return;
    }
    commands.push(command);
  });
  return commands;
};

const parseRow = (
  value: unknown,
  at: string,
  diagnostics: SessionViewDiagnostic[],
): SessionViewRow | null => {
  if (
    !plain(value) ||
    !hasExactKeys(value, ROW_KEYS) ||
    !isIdentitySlotKey(value.rowId) ||
    !isSessionInstanceRef(value.instance) ||
    (value.parent !== null && !isSessionInstanceRef(value.parent)) ||
    !Number.isSafeInteger(value.depth) ||
    (value.depth as number) < 0 ||
    (value.depth as number) > 32 ||
    !ROUTES.includes(value.route as EntryRouteKind) ||
    !STATUSES.includes(value.status as SessionViewRow["status"]) ||
    !ATTRIBUTIONS.includes(value.attribution as SessionViewAttribution) ||
    (value.profileName !== null && !bounded(value.profileName)) ||
    (value.entryProfileName !== null && !bounded(value.entryProfileName)) ||
    !RESOLUTIONS.includes(value.resolution as SessionResolutionBasis) ||
    (value.accountId !== null && !/^\d{12}$/.test(String(value.accountId))) ||
    (value.principalLabel !== null && !bounded(value.principalLabel)) ||
    (value.expiresAt !== null &&
      !(
        typeof value.expiresAt === "number" && Number.isFinite(value.expiresAt)
      )) ||
    !Array.isArray(value.commands)
  ) {
    diagnostics.push({ scope: "row", at });
    return null;
  }
  return {
    rowId: value.rowId,
    instance: value.instance,
    parent: value.parent as SessionInstanceRef | null,
    depth: value.depth as number,
    route: value.route as EntryRouteKind,
    status: value.status as SessionViewRow["status"],
    attribution: value.attribution as SessionViewAttribution,
    profileName: value.profileName as string | null,
    entryProfileName: value.entryProfileName as string | null,
    resolution: value.resolution as SessionResolutionBasis,
    accountId: value.accountId as string | null,
    principalLabel: value.principalLabel as string | null,
    expiresAt: value.expiresAt as number | null,
    commands: parseCommands(value.commands, ROW_COMMAND_KINDS, at, diagnostics),
  };
};

const parseRecoveryRow = (
  value: unknown,
  at: string,
  diagnostics: SessionViewDiagnostic[],
): RecoveryViewRow | null => {
  if (
    !plain(value) ||
    !hasExactKeys(value, RECOVERY_ROW_KEYS) ||
    !isIdentitySlotKey(value.targetRowId) ||
    !isSessionInstanceRef(value.target) ||
    !RECOVERY_STATES.includes(value.state as RecoveryState) ||
    !Number.isSafeInteger(value.expiresAt) ||
    !Array.isArray(value.commands)
  ) {
    diagnostics.push({ scope: "row", at });
    return null;
  }
  return {
    targetRowId: value.targetRowId,
    target: value.target,
    state: value.state as RecoveryState,
    expiresAt: value.expiresAt as number,
    commands: parseCommands(
      value.commands,
      RECOVERY_COMMAND_KINDS,
      at,
      diagnostics,
    ),
  };
};

const parseActionRow = (
  value: unknown,
  at: string,
  diagnostics: SessionViewDiagnostic[],
): LifecycleActionViewRow | null => {
  if (
    !plain(value) ||
    !hasExactKeys(value, ACTION_ROW_KEYS) ||
    !isIdentitySlotKey(value.targetRowId) ||
    !isSessionInstanceRef(value.target) ||
    !COMMAND_KINDS.includes(value.kind as SessionViewCommandKind) ||
    !ACTION_STATES.includes(value.state as LifecycleActionState) ||
    (value.failureCode !== null &&
      !FAILURE_CODES.includes(value.failureCode as LifecycleFailureCode)) ||
    typeof value.retry !== "boolean"
  ) {
    diagnostics.push({ scope: "row", at });
    return null;
  }
  return {
    targetRowId: value.targetRowId,
    target: value.target,
    kind: value.kind as SessionViewCommandKind,
    state: value.state as LifecycleActionState,
    failureCode: value.failureCode as LifecycleFailureCode | null,
    retry: value.retry,
  };
};

const parseOperation = (value: unknown): SessionViewOperation | null =>
  plain(value) &&
  hasExactKeys(value, OPERATION_KEYS) &&
  OPERATION_KINDS.includes(value.kind as LifecycleKind) &&
  OPERATION_STATES.includes(value.state as LifecycleState) &&
  (value.target === null || isSessionInstanceRef(value.target))
    ? {
        kind: value.kind as LifecycleKind,
        state: value.state as LifecycleState,
        target: (value.target as SessionInstanceRef | null) ?? null,
      }
    : null;

export const parseSessionViewResponse = (
  value: unknown,
  requestId: string,
): SessionViewParse => {
  if (
    !plain(value) ||
    !hasExactKeys(value, RESPONSE_KEYS) ||
    value.protocolVersion !== SESSION_VIEW_PROTOCOL_VERSION ||
    !id(value.requestId) ||
    value.requestId !== requestId ||
    typeof value.ok !== "boolean" ||
    !Array.isArray(value.sections)
  ) {
    return { accepted: false };
  }
  const diagnostics: SessionViewDiagnostic[] = [];
  const payload: SessionViewPayload = {
    requestId: value.requestId,
    locale: null,
    refusal: null,
    operation: null,
    rows: [],
    recoveries: [],
    actions: [],
  };
  const seen = new Map<string, number>();
  for (const section of value.sections) {
    const kind = plain(section) ? section.kind : undefined;
    if (typeof kind !== "string") continue;
    seen.set(kind, (seen.get(kind) ?? 0) + 1);
  }
  value.sections.forEach((section, index) => {
    const kind = plain(section) ? section.kind : undefined;
    const at = `${index}:${typeof kind === "string" ? kind : "?"}`;
    const drop = (): void => {
      diagnostics.push({ scope: "section", at });
    };
    if (!plain(section) || typeof kind !== "string") {
      drop();
      return;
    }
    if ((seen.get(kind) ?? 0) > 1) {
      diagnostics.push({ scope: "duplicate-section", at });
      return;
    }
    if (kind === "locale") {
      if (
        !hasExactKeys(section, LOCALE_SECTION_KEYS) ||
        !isLocale(section.locale)
      ) {
        drop();
        return;
      }
      payload.locale = section.locale;
      return;
    }
    if (kind === "refusal") {
      if (
        !hasExactKeys(section, REFUSAL_SECTION_KEYS) ||
        !REFUSAL_CODES.includes(section.code as SessionViewRefusalCode)
      ) {
        drop();
        return;
      }
      payload.refusal = section.code as SessionViewRefusalCode;
      return;
    }
    if (kind === "operation") {
      const operation = hasExactKeys(section, OPERATION_SECTION_KEYS)
        ? parseOperation(section.operation)
        : null;
      if (operation === null) {
        drop();
        return;
      }
      payload.operation = operation;
      return;
    }
    if (kind === "sessions" || kind === "recoveries" || kind === "actions") {
      if (
        !hasExactKeys(section, ROWS_SECTION_KEYS) ||
        !Array.isArray(section.rows)
      ) {
        drop();
        return;
      }
      section.rows.forEach((candidate, position) => {
        const rowAt = `${kind}/${position}`;
        if (kind === "sessions") {
          const row = parseRow(candidate, rowAt, diagnostics);
          if (row !== null) {
            payload.rows.push(row);
          }
          return;
        }
        if (kind === "actions") {
          const row = parseActionRow(candidate, rowAt, diagnostics);
          if (row !== null) {
            payload.actions.push(row);
          }
          return;
        }
        const row = parseRecoveryRow(candidate, rowAt, diagnostics);
        if (row !== null) {
          payload.recoveries.push(row);
        }
      });
      return;
    }
    drop();
  });
  return { accepted: true, value: payload, diagnostics };
};

export const sessionViewLabelOf = (
  row: Pick<
    SessionViewRow,
    | "profileName"
    | "entryProfileName"
    | "accountId"
    | "principalLabel"
    | "rowId"
  >,
): string =>
  row.profileName ??
  row.entryProfileName ??
  ([row.accountId, row.principalLabel].filter(Boolean).join(" / ") ||
    row.rowId);
