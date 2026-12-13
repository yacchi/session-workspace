import { isIdentitySlotKey } from "../domain/lifecycle";
import { hasExactKeys, keysOf } from "../domain/exact-keys";
import { isLocale, type Locale } from "../domain/locale";

export type ConsoleLifecycleRequest =
  | {
      protocolVersion: 1;
      requestId: string;
      type: "OBSERVE_EXPIRED_STATE";
      payload: Record<string, never>;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "OPEN_EXACT_SIGN_OUT_DIALOG";
      payload: {
        operationId: string;
        identitySlotKey: string;
        accountId: string;
        roleName: string;
      };
    };

export type ConsoleLifecycleResponse =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      result:
        | {
            kind: "expired";
            observedAt: number;
            identitySlotKey: string;
            cause: "expired" | "signed-out";
          }
        | { kind: "not_expired" }
        | {
            kind: "dialog_verified";
            observedAt: number;
            identitySlotKey: string;
          };
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      code:
        | "UNSUPPORTED_HOST"
        | "SESSION_NOT_IDENTIFIED"
        | "INCOMPATIBLE_STRUCTURE"
        | "AMBIGUOUS_SESSION"
        | "NATIVE_CONTROL_UNAVAILABLE"
        | "TEMPORARILY_UNAVAILABLE";
    };

export interface ExactRecoverySubmissionPayload {
  operationId: string;
  sourceIdentitySlotKey: string;
  sourceAccountRef: string;
  sourceRoleName: string;
  accountRef: string;
  roleName: string;
  displayName: string | null;
  color: string | null;
  evidenceObservedAt: number;
  locale: Locale;
}

export interface ExactRecoverySubmitRequest {
  protocolVersion: 1;
  requestId: string;
  type: "SUBMIT_EXACT_RECOVERY";
  payload: ExactRecoverySubmissionPayload;
}
export type ExactRecoverySubmitResponse =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      submittedAt: number;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      code:
        | "SWITCH_ROLE_FORM_UNSUPPORTED"
        | "SWITCH_ROLE_SOURCE_MISMATCH"
        | "SWITCH_ROLE_SOURCE_AMBIGUOUS"
        | "TARGET_FIELDS_MISMATCH"
        | "FORM_STALE";
    };

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const ENVELOPE_KEYS = keysOf<{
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
const OBSERVE_PAYLOAD_KEYS = keysOf<
  Extract<ConsoleLifecycleRequest, { type: "OBSERVE_EXPIRED_STATE" }>["payload"]
>({});
const SIGN_OUT_DIALOG_PAYLOAD_KEYS = keysOf<
  Extract<
    ConsoleLifecycleRequest,
    { type: "OPEN_EXACT_SIGN_OUT_DIALOG" }
  >["payload"]
>({
  operationId: "required",
  identitySlotKey: "required",
  accountId: "required",
  roleName: "required",
});
const RECOVERY_OK_KEYS = keysOf<
  Extract<ExactRecoverySubmitResponse, { ok: true }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  submittedAt: "required",
});
const RECOVERY_REFUSED_KEYS = keysOf<
  Extract<ExactRecoverySubmitResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
});
const CONSOLE_OK_KEYS = keysOf<Extract<ConsoleLifecycleResponse, { ok: true }>>(
  {
    protocolVersion: "required",
    requestId: "required",
    ok: "required",
    result: "required",
  },
);
const CONSOLE_REFUSED_KEYS = keysOf<
  Extract<ConsoleLifecycleResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
});
type ConsoleResult = Extract<ConsoleLifecycleResponse, { ok: true }>["result"];
const NOT_EXPIRED_KEYS = keysOf<
  Extract<ConsoleResult, { kind: "not_expired" }>
>({ kind: "required" });
const EXPIRED_RESULT_KEYS = keysOf<Extract<ConsoleResult, { kind: "expired" }>>(
  {
    kind: "required",
    observedAt: "required",
    identitySlotKey: "required",
    cause: "required",
  },
);
const VERIFIED_RESULT_KEYS = keysOf<
  Extract<ConsoleResult, { kind: "dialog_verified" }>
>({ kind: "required", observedAt: "required", identitySlotKey: "required" });
const RECOVERY_PAYLOAD_KEYS = keysOf<ExactRecoverySubmissionPayload>({
  operationId: "required",
  sourceIdentitySlotKey: "required",
  sourceAccountRef: "required",
  sourceRoleName: "required",
  accountRef: "required",
  roleName: "required",
  displayName: "required",
  color: "required",
  evidenceObservedAt: "required",
  locale: "required",
});
const envelope = (
  value: unknown,
): value is Record<string, unknown> & {
  protocolVersion: 1;
  requestId: string;
  type: string;
  payload: Record<string, unknown>;
} =>
  plain(value) &&
  hasExactKeys(value, ENVELOPE_KEYS) &&
  value.protocolVersion === 1 &&
  typeof value.requestId === "string" &&
  /^[\w-]{1,100}$/.test(value.requestId) &&
  typeof value.type === "string" &&
  plain(value.payload);
const id = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,100}$/.test(value);
const safeTime = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) >= 0;

export const validateConsoleLifecycleRequest = (
  value: unknown,
): ConsoleLifecycleRequest | null => {
  if (!envelope(value)) return null;
  if (
    value.type === "OBSERVE_EXPIRED_STATE" &&
    hasExactKeys(value.payload, OBSERVE_PAYLOAD_KEYS)
  )
    return value as ConsoleLifecycleRequest;
  if (
    value.type === "OPEN_EXACT_SIGN_OUT_DIALOG" &&
    hasExactKeys(value.payload, SIGN_OUT_DIALOG_PAYLOAD_KEYS) &&
    id(value.payload.operationId) &&
    isIdentitySlotKey(value.payload.identitySlotKey) &&
    typeof value.payload.accountId === "string" &&
    /^\d{12}$/.test(value.payload.accountId) &&
    typeof value.payload.roleName === "string" &&
    value.payload.roleName.length > 0 &&
    value.payload.roleName.length <= 200
  )
    return value as ConsoleLifecycleRequest;
  return null;
};

export const validateExactRecoverySubmitRequest = (
  value: unknown,
): ExactRecoverySubmitRequest | null => {
  if (
    !envelope(value) ||
    value.type !== "SUBMIT_EXACT_RECOVERY" ||
    !hasExactKeys(value.payload, RECOVERY_PAYLOAD_KEYS)
  )
    return null;
  const payload = value.payload;
  return id(payload.operationId) &&
    isIdentitySlotKey(payload.sourceIdentitySlotKey) &&
    typeof payload.sourceAccountRef === "string" &&
    /^\d{12}$/.test(payload.sourceAccountRef) &&
    typeof payload.sourceRoleName === "string" &&
    payload.sourceRoleName.length > 0 &&
    payload.sourceRoleName.length <= 200 &&
    typeof payload.accountRef === "string" &&
    payload.accountRef.length > 0 &&
    payload.accountRef.length <= 120 &&
    typeof payload.roleName === "string" &&
    payload.roleName.length > 0 &&
    payload.roleName.length <= 200 &&
    (payload.displayName === null ||
      (typeof payload.displayName === "string" &&
        payload.displayName.length <= 120)) &&
    (payload.color === null ||
      (typeof payload.color === "string" &&
        /^#[0-9a-f]{6}$/i.test(payload.color))) &&
    safeTime(payload.evidenceObservedAt) &&
    isLocale(payload.locale)
    ? (value as unknown as ExactRecoverySubmitRequest)
    : null;
};

export const validateExactRecoverySubmitResponse = (
  value: unknown,
  requestId: string,
): ExactRecoverySubmitResponse | null => {
  if (
    !plain(value) ||
    value.protocolVersion !== 1 ||
    value.requestId !== requestId ||
    typeof value.ok !== "boolean"
  )
    return null;
  if (
    value.ok === true &&
    hasExactKeys(value, RECOVERY_OK_KEYS) &&
    safeTime(value.submittedAt)
  )
    return value as unknown as ExactRecoverySubmitResponse;
  if (
    value.ok === false &&
    hasExactKeys(value, RECOVERY_REFUSED_KEYS) &&
    [
      "SWITCH_ROLE_FORM_UNSUPPORTED",
      "SWITCH_ROLE_SOURCE_MISMATCH",
      "SWITCH_ROLE_SOURCE_AMBIGUOUS",
      "TARGET_FIELDS_MISMATCH",
      "FORM_STALE",
    ].includes(String(value.code))
  )
    return value as unknown as ExactRecoverySubmitResponse;
  return null;
};

export const validateConsoleLifecycleResponse = (
  value: unknown,
  requestId: string,
): ConsoleLifecycleResponse | null => {
  if (
    !plain(value) ||
    !(
      hasExactKeys(value, CONSOLE_OK_KEYS) ||
      hasExactKeys(value, CONSOLE_REFUSED_KEYS)
    ) ||
    value.protocolVersion !== 1 ||
    value.requestId !== requestId ||
    typeof value.ok !== "boolean"
  )
    return null;
  if (value.ok === false)
    return [
      "UNSUPPORTED_HOST",
      "SESSION_NOT_IDENTIFIED",
      "INCOMPATIBLE_STRUCTURE",
      "AMBIGUOUS_SESSION",
      "NATIVE_CONTROL_UNAVAILABLE",
      "TEMPORARILY_UNAVAILABLE",
    ].includes(String(value.code))
      ? (value as unknown as ConsoleLifecycleResponse)
      : null;
  if (!plain(value.result) || typeof value.result.kind !== "string")
    return null;
  if (value.result.kind === "not_expired")
    return hasExactKeys(value.result, NOT_EXPIRED_KEYS)
      ? (value as unknown as ConsoleLifecycleResponse)
      : null;
  if (
    value.result.kind === "expired" &&
    hasExactKeys(value.result, EXPIRED_RESULT_KEYS) &&
    safeTime(value.result.observedAt) &&
    isIdentitySlotKey(value.result.identitySlotKey) &&
    (value.result.cause === "expired" || value.result.cause === "signed-out")
  )
    return value as unknown as ConsoleLifecycleResponse;
  if (
    value.result.kind === "dialog_verified" &&
    hasExactKeys(value.result, VERIFIED_RESULT_KEYS) &&
    safeTime(value.result.observedAt) &&
    isIdentitySlotKey(value.result.identitySlotKey)
  )
    return value as unknown as ConsoleLifecycleResponse;
  return null;
};
