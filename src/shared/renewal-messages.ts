import {
  validateRenewalSubmissionAuthorization,
  type RenewalSubmissionAuthorization,
} from "../domain/renewal-authorization";
import type {
  RenewalAttentionRecord,
  RenewalOperation,
} from "../domain/renewal";
import {
  validateSwitchRoleContentRequest,
  type SwitchRolePreparationPayload,
} from "./messages";
import { hasExactKeys, keysOf } from "../domain/exact-keys";

export interface PrepareAutomaticRenewalRequest {
  protocolVersion: 1;
  requestId: string;
  type: "PREPARE_AUTOMATIC_RENEWAL";
  payload: {
    authorization: RenewalSubmissionAuthorization;
    preparation: SwitchRolePreparationPayload;
  };
}
export type PrepareAutomaticRenewalResponse =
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
      code: "FORM_INCOMPATIBLE" | "AUTHORIZATION_REJECTED";
    };
export interface AuthorizeAutomaticRenewalRequest {
  protocolVersion: 1;
  requestId: string;
  type: "AUTHORIZE_AUTOMATIC_RENEWAL";
  payload: { authorization: RenewalSubmissionAuthorization };
}
export type AuthorizeAutomaticRenewalResponse =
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
      submittedAt: null;
    };
export interface RenewalStatusRequest {
  protocolVersion: 1;
  requestId: string;
  type: "GET_RENEWAL_STATUS";
  payload: Record<string, never>;
}
export type RenewalStatusResponse = {
  protocolVersion: 1;
  requestId: string;
  ok: boolean;
  operations: RenewalOperation[] | null;
  attention: RenewalAttentionRecord[] | null;
};

const REQUEST_KEYS = keysOf<{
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
const PREPARE_PAYLOAD_KEYS = keysOf<PrepareAutomaticRenewalRequest["payload"]>({
  authorization: "required",
  preparation: "required",
});
const AUTHORIZE_PAYLOAD_KEYS = keysOf<
  AuthorizeAutomaticRenewalRequest["payload"]
>({ authorization: "required" });
const STATUS_PAYLOAD_KEYS = keysOf<RenewalStatusRequest["payload"]>({});
const SUBMITTED_RESPONSE_KEYS = keysOf<
  Extract<AuthorizeAutomaticRenewalResponse, { ok: true }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  submittedAt: "required",
});
const REFUSED_PREPARE_KEYS = keysOf<
  Extract<PrepareAutomaticRenewalResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
});

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
type Envelope = Record<string, unknown> & {
  protocolVersion: 1;
  requestId: string;
  payload: Record<string, unknown>;
};
const envelope = (value: unknown): value is Envelope =>
  plain(value) &&
  value.protocolVersion === 1 &&
  typeof value.requestId === "string" &&
  /^[\w-]{1,100}$/.test(value.requestId) &&
  plain(value.payload);

export const validatePrepareAutomaticRenewalRequest = (
  value: unknown,
): PrepareAutomaticRenewalRequest | null => {
  if (
    !envelope(value) ||
    value.type !== "PREPARE_AUTOMATIC_RENEWAL" ||
    !hasExactKeys(value, REQUEST_KEYS) ||
    !hasExactKeys(value.payload, PREPARE_PAYLOAD_KEYS) ||
    !validateRenewalSubmissionAuthorization(value.payload.authorization)
  )
    return null;
  return validateSwitchRoleContentRequest({
    protocolVersion: 1,
    requestId: value.requestId,
    type: "PREPARE_SWITCH_ROLE_FORM",
    payload: value.payload.preparation,
  })
    ? (value as unknown as PrepareAutomaticRenewalRequest)
    : null;
};
export const validateAuthorizeAutomaticRenewalRequest = (
  value: unknown,
): AuthorizeAutomaticRenewalRequest | null =>
  envelope(value) &&
  value.type === "AUTHORIZE_AUTOMATIC_RENEWAL" &&
  hasExactKeys(value, REQUEST_KEYS) &&
  hasExactKeys(value.payload, AUTHORIZE_PAYLOAD_KEYS) &&
  validateRenewalSubmissionAuthorization(value.payload.authorization)
    ? (value as unknown as AuthorizeAutomaticRenewalRequest)
    : null;
export const validateRenewalStatusRequest = (
  value: unknown,
): RenewalStatusRequest | null =>
  envelope(value) &&
  value.type === "GET_RENEWAL_STATUS" &&
  hasExactKeys(value, REQUEST_KEYS) &&
  hasExactKeys(value.payload, STATUS_PAYLOAD_KEYS)
    ? (value as unknown as RenewalStatusRequest)
    : null;
export const validateAuthorizeAutomaticRenewalResponse = (
  value: unknown,
  requestId: string,
): AuthorizeAutomaticRenewalResponse | null =>
  plain(value) &&
  hasExactKeys(value, SUBMITTED_RESPONSE_KEYS) &&
  value.protocolVersion === 1 &&
  value.requestId === requestId &&
  ((value.ok === true &&
    Number.isSafeInteger(value.submittedAt) &&
    (value.submittedAt as number) > 0) ||
    (value.ok === false && value.submittedAt === null))
    ? (value as unknown as AuthorizeAutomaticRenewalResponse)
    : null;
export const validatePrepareAutomaticRenewalResponse = (
  value: unknown,
  requestId: string,
): PrepareAutomaticRenewalResponse | null => {
  if (
    !plain(value) ||
    !(
      hasExactKeys(value, SUBMITTED_RESPONSE_KEYS) ||
      hasExactKeys(value, REFUSED_PREPARE_KEYS)
    ) ||
    value.protocolVersion !== 1 ||
    value.requestId !== requestId ||
    typeof value.ok !== "boolean"
  )
    return null;
  if (
    value.ok === true &&
    Number.isSafeInteger(value.submittedAt) &&
    (value.submittedAt as number) > 0
  )
    return value as unknown as PrepareAutomaticRenewalResponse;
  return value.ok === false &&
    (value.code === "FORM_INCOMPATIBLE" ||
      value.code === "AUTHORIZATION_REJECTED")
    ? (value as unknown as PrepareAutomaticRenewalResponse)
    : null;
};
