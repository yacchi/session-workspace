import {
  readPeerProviderIntegrationSettings,
  validateProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import {
  validateProviderDiagnosticEvents,
  type ProviderDiagnosticEvent,
} from "../domain/provider-diagnostics";
import { validateDiagnostics, type Diagnostic } from "../domain/diagnostics";
import {
  validateIdentityCenterAccountId,
  validateSignedInUser,
  type SignedInUser,
} from "../domain/identity-center-authorization";
import {
  validateFetchIdentityResolution,
  type FetchIdentityResolution,
} from "../domain/fetch-identity-pattern";
import { hasExactKeys, keysOf } from "../domain/exact-keys";
import type { ProviderAuthState } from "../domain/configuration-provider";
import {
  validateProviderCoordinatorStatus,
  type ProviderCoordinatorStatus,
} from "../application/configuration-provider-coordinator";

export type ProviderAuthMethod = "identity-center";
export type ProviderAuthPhase =
  | "idle"
  | "preparing"
  | "awaiting-approval"
  | "success"
  | "failure"
  | "cancelled";

export interface ProviderApprovalSummary {
  deadline: number;
}

export interface ProviderAuthSummary {
  schemaVersion: 1;
  providerId: string | null;
  method: ProviderAuthMethod | null;
  phase: ProviderAuthPhase | null;
  approval: ProviderApprovalSummary | null;
  authState: ProviderAuthState;
  expiresAt: number | null;
  failureCode: string | null;
  originsGranted?: boolean;
  signedIn?: SignedInUser | null;
  fetchIdentity?: FetchIdentityResolution | null;
}

export interface ProviderRefreshSummary {
  schemaVersion: 1;
  providerId: string;
  lastAttemptAt: number | null;
  lastOutcome: "ok" | "failed" | null;
  lastSuccessAt: number | null;
  lastFailureCode: string | null;
}

export type ProviderIntegrationRequest =
  | {
      protocolVersion: 1;
      requestId: string;
      type: "GET_PROVIDER_STATUS";
      payload: Record<string, never>;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "GET_PROVIDER_DIAGNOSTICS";
      payload: Record<string, never>;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "CLEAR_PROVIDER_DIAGNOSTICS";
      payload: Record<string, never>;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "RECOMPOSE_CONFIGURATION";
      payload: Record<string, never>;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "SAVE_PROVIDER_SETTINGS";
      payload: { settings: ProviderIntegrationSettings };
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "LIST_ASSIGNED_ROLES";
      payload: { providerId: string; accountId: string };
    }
  | {
      protocolVersion: 1;
      requestId: string;
      type: "LIST_ASSIGNED_ACCOUNTS";
      payload: { providerId: string };
    };

export type ProviderIntegrationResponse = {
  protocolVersion: 1;
  requestId: string;
  ok: boolean;
  code: string | null;
  status: ProviderCoordinatorStatus | null;
  settings: ProviderIntegrationSettings | null;
  auth?: ProviderAuthSummary | null;
  auths?: ProviderAuthSummary[] | null;
  refreshes?: ProviderRefreshSummary[] | null;
  diagnostics?: ProviderDiagnosticEvent[] | null;
  configurationDiagnostics?: Diagnostic[] | null;
  assignedRoles?: string[] | null;
  assignedAccounts?: { accountId: string; accountName: string }[] | null;
};

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const APPROVAL_SUMMARY_KEYS = keysOf<ProviderApprovalSummary>({
  deadline: "required",
});
const AUTH_SUMMARY_KEYS = keysOf<ProviderAuthSummary>({
  schemaVersion: "required",
  providerId: "required",
  method: "required",
  phase: "required",
  approval: "required",
  authState: "required",
  expiresAt: "required",
  failureCode: "required",
  originsGranted: "optional",
  signedIn: "optional",
  fetchIdentity: "optional",
});
const REFRESH_SUMMARY_KEYS = keysOf<ProviderRefreshSummary>({
  schemaVersion: "required",
  providerId: "required",
  lastAttemptAt: "required",
  lastOutcome: "required",
  lastSuccessAt: "required",
  lastFailureCode: "required",
});
const RESPONSE_KEYS = keysOf<ProviderIntegrationResponse>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
  status: "required",
  settings: "required",
  auth: "optional",
  auths: "optional",
  refreshes: "optional",
  diagnostics: "optional",
  configurationDiagnostics: "optional",
  assignedRoles: "optional",
  assignedAccounts: "optional",
});
const requestId = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,100}$/.test(value);
const failureCode = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Z][A-Z0-9_]{0,99}$/.test(value);
const safeEpoch = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
const authMethods = new Set<string>(["identity-center"]);
const authPhases = new Set<string>([
  "idle",
  "preparing",
  "awaiting-approval",
  "success",
  "failure",
  "cancelled",
]);
const authStates = new Set<string>(["not-connected", "connected", "expired"]);
const emptyPayload = (value: Record<string, unknown>): boolean =>
  plain(value.payload) && Object.keys(value.payload).length === 0;

const validateProviderApprovalSummary = (
  value: unknown,
): value is ProviderApprovalSummary => {
  return (
    plain(value) &&
    hasExactKeys(value, APPROVAL_SUMMARY_KEYS) &&
    safeEpoch(value.deadline)
  );
};

export const validateProviderAuthSummary = (
  value: unknown,
): value is ProviderAuthSummary =>
  plain(value) &&
  hasExactKeys(value, AUTH_SUMMARY_KEYS) &&
  value.schemaVersion === 1 &&
  (value.providerId === null ||
    (typeof value.providerId === "string" &&
      /^[a-z][a-z0-9-]{0,79}$/.test(value.providerId))) &&
  (value.method === null ||
    (typeof value.method === "string" && authMethods.has(value.method))) &&
  (value.phase === null ||
    (typeof value.phase === "string" && authPhases.has(value.phase))) &&
  (value.approval === null ||
    validateProviderApprovalSummary(value.approval)) &&
  typeof value.authState === "string" &&
  authStates.has(value.authState) &&
  (value.expiresAt === null || safeEpoch(value.expiresAt)) &&
  (value.failureCode === null || failureCode(value.failureCode)) &&
  (!("originsGranted" in value) || typeof value.originsGranted === "boolean") &&
  (!("signedIn" in value) ||
    value.signedIn === null ||
    validateSignedInUser(value.signedIn)) &&
  (!("fetchIdentity" in value) ||
    value.fetchIdentity === null ||
    validateFetchIdentityResolution(value.fetchIdentity)) &&
  (value.phase !== "awaiting-approval" || value.approval !== null);

export const validateProviderRefreshSummary = (
  value: unknown,
): value is ProviderRefreshSummary =>
  plain(value) &&
  hasExactKeys(value, REFRESH_SUMMARY_KEYS) &&
  value.schemaVersion === 1 &&
  typeof value.providerId === "string" &&
  /^[a-z][a-z0-9-]{0,79}$/.test(value.providerId) &&
  (value.lastAttemptAt === null || safeEpoch(value.lastAttemptAt)) &&
  (value.lastOutcome === null ||
    value.lastOutcome === "ok" ||
    value.lastOutcome === "failed") &&
  (value.lastSuccessAt === null || safeEpoch(value.lastSuccessAt)) &&
  (value.lastFailureCode === null || failureCode(value.lastFailureCode)) &&
  (value.lastAttemptAt === null) === (value.lastOutcome === null);

export const validateProviderIntegrationRequest = (
  value: unknown,
): ProviderIntegrationRequest | null => {
  if (
    !plain(value) ||
    Object.keys(value).length !== 4 ||
    value.protocolVersion !== 1 ||
    !requestId(value.requestId) ||
    typeof value.type !== "string" ||
    !plain(value.payload)
  )
    return null;
  if (
    value.type === "GET_PROVIDER_STATUS" ||
    value.type === "GET_PROVIDER_DIAGNOSTICS" ||
    value.type === "CLEAR_PROVIDER_DIAGNOSTICS" ||
    value.type === "RECOMPOSE_CONFIGURATION"
  )
    return emptyPayload(value)
      ? (value as unknown as ProviderIntegrationRequest)
      : null;
  if (value.type === "SAVE_PROVIDER_SETTINGS")
    return Object.keys(value.payload).length === 1 &&
      validateProviderIntegrationSettings(value.payload.settings)
      ? (value as unknown as ProviderIntegrationRequest)
      : null;
  if (value.type === "LIST_ASSIGNED_ROLES")
    return Object.keys(value.payload).length === 2 &&
      typeof value.payload.providerId === "string" &&
      /^[a-z][a-z0-9-]{0,79}$/.test(value.payload.providerId) &&
      validateIdentityCenterAccountId(value.payload.accountId)
      ? (value as unknown as ProviderIntegrationRequest)
      : null;
  if (value.type === "LIST_ASSIGNED_ACCOUNTS")
    return Object.keys(value.payload).length === 1 &&
      typeof value.payload.providerId === "string" &&
      /^[a-z][a-z0-9-]{0,79}$/.test(value.payload.providerId)
      ? (value as unknown as ProviderIntegrationRequest)
      : null;
  return null;
};

export const validateProviderIntegrationResponse = (
  value: unknown,
  expectedRequestId: string,
): ProviderIntegrationResponse | null => {
  const settings =
    plain(value) && value.settings !== null && value.settings !== undefined
      ? readPeerProviderIntegrationSettings(value.settings)
      : null;
  return validResponseEnvelope(value, expectedRequestId, settings)
    ? ({ ...value, settings } as unknown as ProviderIntegrationResponse)
    : null;
};

const validResponseEnvelope = (
  value: unknown,
  expectedRequestId: string,
  settings: ProviderIntegrationSettings | null,
): value is Record<string, unknown> =>
  plain(value) &&
  hasExactKeys(value, RESPONSE_KEYS) &&
  value.protocolVersion === 1 &&
  value.requestId === expectedRequestId &&
  typeof value.ok === "boolean" &&
  (value.ok ? value.code === null : failureCode(value.code)) &&
  (value.status === null || validateProviderCoordinatorStatus(value.status)) &&
  (value.settings === null) === (settings === null) &&
  (value.auth === undefined ||
    value.auth === null ||
    validateProviderAuthSummary(value.auth)) &&
  (value.auths === undefined ||
    value.auths === null ||
    (Array.isArray(value.auths) &&
      value.auths.length <= 16 &&
      value.auths.every((entry) => validateProviderAuthSummary(entry)))) &&
  (value.refreshes === undefined ||
    value.refreshes === null ||
    (Array.isArray(value.refreshes) &&
      value.refreshes.length <= 16 &&
      value.refreshes.every((entry) =>
        validateProviderRefreshSummary(entry),
      ))) &&
  (value.diagnostics === undefined ||
    value.diagnostics === null ||
    validateProviderDiagnosticEvents(value.diagnostics)) &&
  (value.configurationDiagnostics === undefined ||
    value.configurationDiagnostics === null ||
    validateDiagnostics(value.configurationDiagnostics)) &&
  (value.assignedRoles === undefined ||
    value.assignedRoles === null ||
    (Array.isArray(value.assignedRoles) &&
      value.assignedRoles.length <= 100 &&
      value.assignedRoles.every(
        (role) => typeof role === "string" && role.length <= 64,
      ))) &&
  (value.assignedAccounts === undefined ||
    value.assignedAccounts === null ||
    (Array.isArray(value.assignedAccounts) &&
      value.assignedAccounts.length <= 400 &&
      value.assignedAccounts.every(
        (account) =>
          plain(account) &&
          Object.keys(account).length === 2 &&
          validateIdentityCenterAccountId(account.accountId) &&
          typeof account.accountName === "string" &&
          account.accountName.length <= 128,
      )));
