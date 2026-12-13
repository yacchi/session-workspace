import {
  IDENTITY_CENTER_CALLBACK_PAGE,
  type IdentityCenterCallback,
} from "../domain/identity-center-authorization";
import { hasExactKeys, keysOf } from "../domain/exact-keys";

export const IDENTITY_CENTER_CALLBACK_MESSAGE =
  "IDENTITY_CENTER_AUTHORIZATION_CALLBACK" as const;

export interface IdentityCenterCallbackRequest {
  protocolVersion: 1;
  type: typeof IDENTITY_CENTER_CALLBACK_MESSAGE;
  payload: IdentityCenterCallback;
}

export type IdentityCenterCallbackResponse =
  | { ok: true }
  | { ok: false; code: string };

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const REQUEST_KEYS = keysOf<IdentityCenterCallbackRequest>({
  protocolVersion: "required",
  type: "required",
  payload: "required",
});
const CODE_PAYLOAD_KEYS = keysOf<{ state: string; code: string }>({
  state: "required",
  code: "required",
});
const ERROR_PAYLOAD_KEYS = keysOf<{ state: string; error: string }>({
  state: "required",
  error: "required",
});
const STATE_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const CODE_PATTERN = /^[\x21-\x7E]{1,4096}$/;
const ERROR_PATTERN = /^[a-z_]{1,128}$/;

export const validateIdentityCenterCallbackRequest = (
  value: unknown,
): IdentityCenterCallbackRequest | null => {
  if (
    !plain(value) ||
    !hasExactKeys(value, REQUEST_KEYS) ||
    value.protocolVersion !== 1 ||
    value.type !== IDENTITY_CENTER_CALLBACK_MESSAGE ||
    !plain(value.payload)
  ) {
    return null;
  }
  const codePayload = hasExactKeys(value.payload, CODE_PAYLOAD_KEYS);
  const errorPayload = hasExactKeys(value.payload, ERROR_PAYLOAD_KEYS);
  if (codePayload === errorPayload || typeof value.payload.state !== "string") {
    return null;
  }
  if (codePayload) {
    return STATE_PATTERN.test(value.payload.state) &&
      typeof value.payload.code === "string" &&
      CODE_PATTERN.test(value.payload.code)
      ? (value as unknown as IdentityCenterCallbackRequest)
      : null;
  }
  return STATE_PATTERN.test(value.payload.state) &&
    typeof value.payload.error === "string" &&
    ERROR_PATTERN.test(value.payload.error)
    ? (value as unknown as IdentityCenterCallbackRequest)
    : null;
};

export const callbackRequestFromSearch = (
  search: string,
): IdentityCenterCallbackRequest | null => {
  const params = new URLSearchParams(search);
  const codeValues = params.getAll("code");
  const stateValues = params.getAll("state");
  const errorValues = params.getAll("error");
  if (
    codeValues.length > 1 ||
    stateValues.length !== 1 ||
    errorValues.length > 1 ||
    (codeValues.length === 0 && errorValues.length === 0) ||
    (codeValues.length > 0 && errorValues.length > 0)
  ) {
    return null;
  }
  const payload =
    codeValues.length === 1
      ? { state: stateValues[0], code: codeValues[0] }
      : { state: stateValues[0], error: errorValues[0] };
  return validateIdentityCenterCallbackRequest({
    protocolVersion: 1,
    type: IDENTITY_CENTER_CALLBACK_MESSAGE,
    payload,
  });
};

export const validateIdentityCenterCallbackSender = (
  sender: chrome.runtime.MessageSender,
): boolean => {
  const extensionId = chrome.runtime.id;
  if (
    !extensionId ||
    sender.id !== extensionId ||
    typeof sender.url !== "string"
  ) {
    return false;
  }
  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    return false;
  }
  return (
    url.protocol === "chrome-extension:" &&
    url.host === extensionId &&
    url.pathname === `/${IDENTITY_CENTER_CALLBACK_PAGE}`
  );
};
