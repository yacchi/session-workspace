import { hasExactKeys, keysOf } from "../domain/exact-keys";
import {
  validateIdentityCenterBase,
  type IdentityCenterBase,
} from "../domain/console-federation";

export const IDENTITY_CENTER_BASE_MESSAGE = "GET_IDENTITY_CENTER_BASE" as const;

export interface IdentityCenterBaseRequest {
  protocolVersion: 1;
  requestId: string;
  type: typeof IDENTITY_CENTER_BASE_MESSAGE;
}

export type IdentityCenterBaseResponse =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      base: IdentityCenterBase | null;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      code: "UNSUPPORTED_SENDER" | "TEMPORARILY_UNAVAILABLE";
    };

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const REQUEST_KEYS = keysOf<IdentityCenterBaseRequest>({
  protocolVersion: "required",
  requestId: "required",
  type: "required",
});
const RESPONSE_OK_KEYS = keysOf<
  Extract<IdentityCenterBaseResponse, { ok: true }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  base: "required",
});
const RESPONSE_REFUSED_KEYS = keysOf<
  Extract<IdentityCenterBaseResponse, { ok: false }>
>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
});

export const validateIdentityCenterBaseRequest = (
  value: unknown,
): IdentityCenterBaseRequest | null =>
  plain(value) &&
  hasExactKeys(value, REQUEST_KEYS) &&
  value.protocolVersion === 1 &&
  typeof value.requestId === "string" &&
  value.requestId.length > 0 &&
  value.type === IDENTITY_CENTER_BASE_MESSAGE
    ? (value as unknown as IdentityCenterBaseRequest)
    : null;

export const validateIdentityCenterBaseResponse = (
  value: unknown,
  requestId: string,
): IdentityCenterBaseResponse | null => {
  if (!plain(value) || value.requestId !== requestId) return null;
  if (value.ok === true)
    return hasExactKeys(value, RESPONSE_OK_KEYS) &&
      value.protocolVersion === 1 &&
      (value.base === null || validateIdentityCenterBase(value.base))
      ? (value as unknown as IdentityCenterBaseResponse)
      : null;
  return hasExactKeys(value, RESPONSE_REFUSED_KEYS) &&
    value.protocolVersion === 1 &&
    value.ok === false &&
    (value.code === "UNSUPPORTED_SENDER" ||
      value.code === "TEMPORARILY_UNAVAILABLE")
    ? (value as unknown as IdentityCenterBaseResponse)
    : null;
};
