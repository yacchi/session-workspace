import { MAX_READY_INI_BYTES } from "../domain/configuration-provider";
import {
  MAX_SCRIPT_SOURCE_BYTES,
  isBoundedUtf8,
  isExpectationFailures,
  validateScriptSources,
  type ScriptSource,
} from "../domain/script";

export interface ProviderScriptBridgeRequest {
  protocolVersion: 1;
  nonce: string;
  type: "SCRIPT_PROVIDER_SOURCE";
  payload: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  };
}

export type ProviderScriptBridgeResponse =
  | {
      protocolVersion: 1;
      nonce: string;
      type: "PROVIDER_SCRIPT_RESULT";
      ok: true;
      output: string;
      expectationFailures?: string[];
    }
  | {
      protocolVersion: 1;
      nonce: string;
      type: "PROVIDER_SCRIPT_RESULT";
      ok: false;
      code:
        | "SCRIPT_CONTRACT_MISMATCH"
        | "SCRIPT_MESSAGE_INVALID"
        | "SCRIPT_NONDETERMINISTIC"
        | "SCRIPT_RESULT_INVALID"
        | "SCRIPT_SANDBOX_UNAVAILABLE"
        | "SCRIPT_TIMEOUT";
    };

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const bounded = (value: string, maximum: number): boolean =>
  new TextEncoder().encode(value).byteLength <= maximum;

export const validateProviderScriptBridgeRequest = (
  value: unknown,
): ProviderScriptBridgeRequest | null => {
  if (
    !plain(value) ||
    Object.keys(value).length !== 4 ||
    value.protocolVersion !== 1 ||
    typeof value.nonce !== "string" ||
    !/^[a-f0-9]{32}$/.test(value.nonce) ||
    value.type !== "SCRIPT_PROVIDER_SOURCE" ||
    !plain(value.payload) ||
    Object.keys(value.payload).length !== 3 ||
    !isBoundedUtf8(value.payload.functionSource, MAX_SCRIPT_SOURCE_BYTES) ||
    value.payload.functionSource.length === 0 ||
    !isBoundedUtf8(value.payload.previousIni, MAX_READY_INI_BYTES) ||
    !validateScriptSources(value.payload.sources)
  )
    return null;
  return value as unknown as ProviderScriptBridgeRequest;
};

export const validateProviderScriptBridgeResponse = (
  value: unknown,
  nonce: string,
): ProviderScriptBridgeResponse | null => {
  if (
    !plain(value) ||
    value.protocolVersion !== 1 ||
    value.nonce !== nonce ||
    value.type !== "PROVIDER_SCRIPT_RESULT" ||
    typeof value.ok !== "boolean"
  )
    return null;
  if (value.ok === true)
    return Object.keys(value).length ===
      (value.expectationFailures === undefined ? 5 : 6) &&
      typeof value.output === "string" &&
      bounded(value.output, MAX_READY_INI_BYTES) &&
      (value.expectationFailures === undefined ||
        isExpectationFailures(value.expectationFailures))
      ? (value as unknown as ProviderScriptBridgeResponse)
      : null;
  return Object.keys(value).length === 5 &&
    (value.code === "SCRIPT_CONTRACT_MISMATCH" ||
      value.code === "SCRIPT_MESSAGE_INVALID" ||
      value.code === "SCRIPT_NONDETERMINISTIC" ||
      value.code === "SCRIPT_RESULT_INVALID" ||
      value.code === "SCRIPT_SANDBOX_UNAVAILABLE" ||
      value.code === "SCRIPT_TIMEOUT")
    ? (value as unknown as ProviderScriptBridgeResponse)
    : null;
};
