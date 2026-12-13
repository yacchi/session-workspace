import {
  MAX_INSPECT_RESULT_BYTES,
  MAX_SCRIPT_DETAIL_LENGTH,
  MAX_SCRIPT_INPUT_BYTES,
  MAX_SCRIPT_OUTPUT_BYTES,
  MAX_SCRIPT_PROFILES,
  MAX_SCRIPT_SOURCE_BYTES,
  boundedScriptDetail,
  isBoundedUtf8,
  isExpectationFailures,
  validateScriptSources,
  type ScriptFailureCode,
  type ScriptSource,
} from "../domain/script";
import {
  isListedName,
  isListedProfiles,
  isPopupViewContextWire,
  normalizeControls,
  type ControlsRequestPayload,
  type DeclaredControl,
  type VisibleProfilesRequestPayload,
} from "../domain/view-hooks";

export type EffectiveProfileFields = Record<
  string,
  string | number | boolean | null
>;

export interface ValidateScriptRequest {
  protocolVersion: 1;
  nonce: string;
  type: "VALIDATE_SCRIPT";
  payload: { functionSource: string };
}

export interface RunScriptRequest {
  protocolVersion: 1;
  nonce: string;
  type: "RUN_SCRIPT";
  payload: {
    functionSource: string;
    sources: ScriptSource[];
    previousIni: string;
  };
}

export interface InspectScriptRequest {
  protocolVersion: 1;
  nonce: string;
  type: "INSPECT_SCRIPT";
  payload: {
    functionSource: string;
    sources: ScriptSource[];
    effective: EffectiveProfileFields[];
  };
}

export interface DescribeViewHooksRequest {
  protocolVersion: 1;
  nonce: string;
  type: "DESCRIBE_VIEW_HOOKS";
  payload: { functionSource: string };
}

export interface RunVisibleProfilesRequest {
  protocolVersion: 1;
  nonce: string;
  type: "RUN_VISIBLE_PROFILES";
  payload: VisibleProfilesRequestPayload;
}

export interface RunControlsRequest {
  protocolVersion: 1;
  nonce: string;
  type: "RUN_CONTROLS";
  payload: ControlsRequestPayload;
}

export type ScriptRequest =
  | ValidateScriptRequest
  | RunScriptRequest
  | InspectScriptRequest
  | DescribeViewHooksRequest
  | RunVisibleProfilesRequest
  | RunControlsRequest;

export type ScriptResponse =
  | {
      protocolVersion: 1;
      nonce: string;
      type: "SCRIPT_RESULT";
      payload: { kind: "syntax-valid" };
    }
  | {
      protocolVersion: 1;
      nonce: string;
      type: "SCRIPT_RESULT";
      payload: {
        kind: "output";
        output: string;
        expectationFailures?: string[];
      };
    }
  | {
      protocolVersion: 1;
      nonce: string;
      type: "SCRIPT_RESULT";
      payload: { kind: "inspection"; result: string; truncated: boolean };
    }
  | {
      protocolVersion: 1;
      nonce: string;
      type: "SCRIPT_RESULT";
      payload: {
        kind: "view-hooks";
        controls: boolean;
        visibleProfiles: boolean;
      };
    }
  | {
      protocolVersion: 1;
      nonce: string;
      type: "SCRIPT_RESULT";
      payload: { kind: "controls"; controls: DeclaredControl[] };
    }
  | {
      protocolVersion: 1;
      nonce: string;
      type: "SCRIPT_RESULT";
      payload: { kind: "visible-profiles"; names: string[] };
    }
  | {
      protocolVersion: 1;
      nonce: string;
      type: "SCRIPT_RESULT";
      payload: {
        kind: "failure";
        code: ScriptFailureCode;
        detail?: string;
      };
    };

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const exact = (value: Record<string, unknown>, keys: readonly string[]) =>
  Object.keys(value).length === keys.length &&
  keys.every((key) => key in value);
const validNonce = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{16,128}$/.test(value);
const shaped = (
  value: Record<string, unknown>,
  required: readonly string[],
  optional: readonly string[] = [],
) =>
  required.every((key) => key in value) &&
  Object.keys(value).every(
    (key) => required.includes(key) || optional.includes(key),
  );
const effectiveFieldValue = (value: unknown): boolean =>
  value === null ||
  typeof value === "string" ||
  typeof value === "number" ||
  typeof value === "boolean";
const validEffective = (value: unknown): value is EffectiveProfileFields[] =>
  Array.isArray(value) &&
  value.every(
    (entry) => plain(entry) && Object.values(entry).every(effectiveFieldValue),
  ) &&
  isBoundedUtf8(JSON.stringify(value), MAX_SCRIPT_INPUT_BYTES);

export const validateScriptRequest = (value: unknown): ScriptRequest | null => {
  if (
    !plain(value) ||
    !exact(value, ["protocolVersion", "nonce", "type", "payload"]) ||
    value.protocolVersion !== 1 ||
    !validNonce(value.nonce) ||
    !plain(value.payload)
  )
    return null;
  if (
    value.type === "VALIDATE_SCRIPT" &&
    exact(value.payload, ["functionSource"]) &&
    isBoundedUtf8(value.payload.functionSource, MAX_SCRIPT_SOURCE_BYTES) &&
    value.payload.functionSource.length > 0
  )
    return value as unknown as ValidateScriptRequest;
  if (
    value.type === "RUN_SCRIPT" &&
    exact(value.payload, ["functionSource", "sources", "previousIni"]) &&
    isBoundedUtf8(value.payload.functionSource, MAX_SCRIPT_SOURCE_BYTES) &&
    value.payload.functionSource.length > 0 &&
    validateScriptSources(value.payload.sources) &&
    isBoundedUtf8(value.payload.previousIni, MAX_SCRIPT_OUTPUT_BYTES)
  )
    return value as unknown as RunScriptRequest;
  if (
    value.type === "INSPECT_SCRIPT" &&
    exact(value.payload, ["functionSource", "sources", "effective"]) &&
    isBoundedUtf8(value.payload.functionSource, MAX_SCRIPT_SOURCE_BYTES) &&
    value.payload.functionSource.length > 0 &&
    validateScriptSources(value.payload.sources) &&
    validEffective(value.payload.effective)
  )
    return value as unknown as InspectScriptRequest;
  if (
    value.type === "DESCRIBE_VIEW_HOOKS" &&
    exact(value.payload, ["functionSource"]) &&
    isBoundedUtf8(value.payload.functionSource, MAX_SCRIPT_SOURCE_BYTES) &&
    value.payload.functionSource.length > 0
  ) {
    return value as unknown as DescribeViewHooksRequest;
  }
  if (
    value.type === "RUN_VISIBLE_PROFILES" &&
    exact(value.payload, ["functionSource", "profiles", "context"]) &&
    isBoundedUtf8(value.payload.functionSource, MAX_SCRIPT_SOURCE_BYTES) &&
    value.payload.functionSource.length > 0 &&
    isListedProfiles(value.payload.profiles) &&
    isPopupViewContextWire(value.payload.context) &&
    isBoundedUtf8(
      JSON.stringify({
        profiles: value.payload.profiles,
        context: value.payload.context,
      }),
      MAX_SCRIPT_INPUT_BYTES,
    )
  ) {
    return value as unknown as RunVisibleProfilesRequest;
  }
  if (
    value.type === "RUN_CONTROLS" &&
    exact(value.payload, ["functionSource", "context"]) &&
    isBoundedUtf8(value.payload.functionSource, MAX_SCRIPT_SOURCE_BYTES) &&
    value.payload.functionSource.length > 0 &&
    isPopupViewContextWire(value.payload.context) &&
    isBoundedUtf8(
      JSON.stringify({ context: value.payload.context }),
      MAX_SCRIPT_INPUT_BYTES,
    )
  ) {
    return value as unknown as RunControlsRequest;
  }
  return null;
};

const failureCodes = new Set<ScriptFailureCode>([
  "EXPLICIT_ACTION_REQUIRED",
  "SCRIPT_SYNTAX_INVALID",
  "SCRIPT_IMPORT_UNSUPPORTED",
  "SCRIPT_INPUT_OVERSIZED",
  "SCRIPT_OUTPUT_INVALID",
  "SCRIPT_OUTPUT_OVERSIZED",
  "SCRIPT_NONDETERMINISTIC",
  "SCRIPT_TIMEOUT",
  "SCRIPT_SANDBOX_UNAVAILABLE",
  "SCRIPT_MESSAGE_INVALID",
  "SCRIPT_CONTRACT_MISMATCH",
  "SCRIPT_SAMPLE_FAILED",
  "SCRIPT_RESULT_INVALID",
  "CONFIGURATION_CHANGED",
  "CONFIRMATION_REQUIRED",
]);

export const validateScriptResponse = (
  value: unknown,
  nonce: string,
): ScriptResponse | null => {
  if (
    !plain(value) ||
    !exact(value, ["protocolVersion", "nonce", "type", "payload"]) ||
    value.protocolVersion !== 1 ||
    value.nonce !== nonce ||
    value.type !== "SCRIPT_RESULT" ||
    !plain(value.payload)
  )
    return null;
  if (value.payload.kind === "syntax-valid" && exact(value.payload, ["kind"]))
    return value as unknown as ScriptResponse;
  if (
    value.payload.kind === "output" &&
    shaped(value.payload, ["kind", "output"], ["expectationFailures"]) &&
    isBoundedUtf8(value.payload.output, MAX_SCRIPT_OUTPUT_BYTES) &&
    (value.payload.expectationFailures === undefined ||
      isExpectationFailures(value.payload.expectationFailures))
  )
    return value as unknown as ScriptResponse;
  if (
    value.payload.kind === "inspection" &&
    exact(value.payload, ["kind", "result", "truncated"]) &&
    isBoundedUtf8(value.payload.result, MAX_INSPECT_RESULT_BYTES) &&
    typeof value.payload.truncated === "boolean"
  )
    return value as unknown as ScriptResponse;
  if (
    value.payload.kind === "view-hooks" &&
    exact(value.payload, ["kind", "controls", "visibleProfiles"]) &&
    typeof value.payload.controls === "boolean" &&
    typeof value.payload.visibleProfiles === "boolean"
  )
    return value as unknown as ScriptResponse;
  if (
    value.payload.kind === "controls" &&
    exact(value.payload, ["kind", "controls"])
  ) {
    const normalized = normalizeControls(value.payload.controls);
    if (!normalized.ok) return null;
    return {
      protocolVersion: 1,
      nonce,
      type: "SCRIPT_RESULT",
      payload: { kind: "controls", controls: normalized.controls },
    };
  }
  if (
    value.payload.kind === "visible-profiles" &&
    exact(value.payload, ["kind", "names"]) &&
    Array.isArray(value.payload.names) &&
    value.payload.names.length <= MAX_SCRIPT_PROFILES &&
    value.payload.names.every(isListedName)
  ) {
    return value as unknown as ScriptResponse;
  }
  if (
    value.payload.kind === "failure" &&
    (exact(value.payload, ["kind", "code"]) ||
      (exact(value.payload, ["kind", "code", "detail"]) &&
        typeof value.payload.detail === "string" &&
        value.payload.detail.length <= MAX_SCRIPT_DETAIL_LENGTH &&
        boundedScriptDetail(value.payload.detail) === value.payload.detail)) &&
    failureCodes.has(value.payload.code as ScriptFailureCode)
  )
    return value as unknown as ScriptResponse;
  return null;
};

export const scriptFailure = (
  nonce: string,
  code: ScriptFailureCode,
  detail: string | null = null,
): ScriptResponse => {
  const bounded = boundedScriptDetail(detail);
  return {
    protocolVersion: 1,
    nonce,
    type: "SCRIPT_RESULT",
    payload:
      bounded === null
        ? { kind: "failure", code }
        : { kind: "failure", code, detail: bounded },
  };
};
