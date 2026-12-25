import { hasExactKeys } from "../domain/exact-keys";
import { PROJECT_SIGNED_OUT_CODE } from "./project-entry";
export const PROVIDER_SCHEMA_VERSION = 1 as const;
export const MAX_PROVIDER_ID_LENGTH = 80;
export const MAX_PROVIDER_CANDIDATE_ID_LENGTH = 100;
export const MAX_PROVIDER_REVISION_LENGTH = 200;
export const MAX_READY_INI_BYTES = 2_000_000;
export const MAX_SOURCE_DATA_BYTES = 4 * 1024 * 1024;
export const MAX_CANDIDATE_PROVIDER_NAME_LENGTH = 64;
export const MAX_IDENTITY_FIELD_LENGTH = 1024;

export interface ProviderBootstrapSettings {
  schemaVersion: typeof PROVIDER_SCHEMA_VERSION;
  selectedProviderId: string | null;
}

export interface ProviderTemporaryCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expiresAt: number;
}

export interface ProviderAuthRuntime {
  schemaVersion: typeof PROVIDER_SCHEMA_VERSION;
  providerId: string;
  authorizationState: string | null;
  opaqueToken: null;
  proofKey: null;
  issuedAt: number;
  expiresAt: number;
}

export interface ProviderAuthEnvelope {
  providerId: string;
  issuedAt: number;
  expiresAt: number;
}

export type ProviderSourceIdentity = { providerName?: string } & (
  | { kind: "manual" }
  | { kind: "identity-center"; startUrl: string; region: string }
  | { kind: "s3"; region: string; bucket: string; key: string }
  | { kind: "loopback"; endpoint: string }
  | { kind: "project" }
);

export interface ProviderSourceFailure {
  sourceKind: string;
  code: string;
}

export interface ConfigCandidate {
  schemaVersion: typeof PROVIDER_SCHEMA_VERSION;
  providerId: string;
  candidateId: string;
  sourceText: string;
  digestSha256: string;
  providerRevision: string | null;
  fetchedAt: number;
  sourceIdentity?: ProviderSourceIdentity;
}

export type ProviderConnectResult =
  | { kind: "connected"; authRuntime: ProviderAuthRuntime | null }
  | { kind: "cancelled" }
  | { kind: "auth-failed" }
  | { kind: "failed"; code: string };

export type ProviderCredentialsResult =
  | {
      kind: "credentials";
      credentials: ProviderTemporaryCredentials;
      patternIndex: number;
    }
  | { kind: "none" }
  | { kind: "expired" }
  | { kind: "denied"; code: string }
  | { kind: "retryable"; code: string }
  | { kind: "cancelled" };

export type ProviderFetchResult =
  | { kind: "candidate"; candidate: ConfigCandidate }
  | {
      kind: "candidates";
      candidates: ConfigCandidate[];
      failures: ProviderSourceFailure[];
    }
  | { kind: "empty" }
  | { kind: "cancelled" }
  | { kind: "auth-failed" }
  | { kind: "failed"; code: string };

export interface ConfigurationProvider {
  readonly providerId: string;
  connect(): Promise<ProviderConnectResult>;
  fetchCandidate(
    authRuntime: ProviderAuthEnvelope | null,
  ): Promise<ProviderFetchResult>;
  disconnect(authRuntime: ProviderAuthEnvelope | null): Promise<void>;
  cancel?(): Promise<void>;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const bounded = (value: unknown, maximum: number): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= maximum &&
  [...value].every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });
const providerId = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[a-z][a-z0-9-]{0,79}$/.test(value) &&
  value.length <= MAX_PROVIDER_ID_LENGTH;
const safeTime = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
const nullableSecret = (value: unknown, maximum: number): boolean =>
  value === null || bounded(value, maximum);

export const validateProviderBootstrapSettings = (
  value: unknown,
): value is ProviderBootstrapSettings =>
  plain(value) &&
  hasExactKeys(value, {
    required: ["schemaVersion", "selectedProviderId"],
    optional: [],
  }) &&
  value.schemaVersion === PROVIDER_SCHEMA_VERSION &&
  (value.selectedProviderId === null || providerId(value.selectedProviderId));

export const MAX_PROVIDER_AUTH_LIFETIME_MS = 90 * 24 * 60 * 60 * 1_000;

const validLifetime = (issuedAt: number, expiresAt: number): boolean =>
  expiresAt > issuedAt && expiresAt - issuedAt <= MAX_PROVIDER_AUTH_LIFETIME_MS;

export const validateProviderAuthRuntime = (
  value: unknown,
): value is ProviderAuthRuntime => {
  if (
    !plain(value) ||
    !hasExactKeys(value, {
      required: [
        "schemaVersion",
        "providerId",
        "authorizationState",
        "opaqueToken",
        "proofKey",
        "issuedAt",
        "expiresAt",
      ],
      optional: [],
    }) ||
    value.schemaVersion !== PROVIDER_SCHEMA_VERSION ||
    !providerId(value.providerId) ||
    !nullableSecret(value.authorizationState, 512) ||
    value.opaqueToken !== null ||
    value.proofKey !== null ||
    !safeTime(value.issuedAt) ||
    !safeTime(value.expiresAt) ||
    !validLifetime(value.issuedAt as number, value.expiresAt as number)
  )
    return false;
  return true;
};

export type ProviderAuthState = "not-connected" | "connected" | "expired";

export const deriveProviderAuthState = (
  runtime: unknown,
  now: number,
  ownerProviderId: string | null = null,
): ProviderAuthState => {
  if (
    !Number.isSafeInteger(now) ||
    now <= 0 ||
    !validateProviderAuthRuntime(runtime) ||
    (ownerProviderId !== null && runtime.providerId !== ownerProviderId)
  )
    return "not-connected";
  return runtime.expiresAt > now ? "connected" : "expired";
};

export const providerAuthStateAfterSessionEnd = (
  state: ProviderAuthState,
  lastFailureCode: string | null,
): ProviderAuthState =>
  state === "not-connected" && lastFailureCode === "AUTHORIZATION_EXPIRED"
    ? "expired"
    : state;

const IDENTITY_FIELDS = {
  manual: [],
  "identity-center": ["startUrl", "region"],
  s3: ["region", "bucket", "key"],
  loopback: ["endpoint"],
  project: [],
} as const;

export const validateProviderSourceIdentity = (
  value: unknown,
): value is ProviderSourceIdentity => {
  if (!plain(value) || typeof value.kind !== "string") {
    return false;
  }
  const fields = IDENTITY_FIELDS[value.kind as keyof typeof IDENTITY_FIELDS];
  if (fields === undefined) {
    return false;
  }
  if (
    value.providerName !== undefined &&
    !bounded(value.providerName, MAX_CANDIDATE_PROVIDER_NAME_LENGTH)
  ) {
    return false;
  }
  const allowed = ["kind", "providerName", ...fields];
  if (!Object.keys(value).every((key) => allowed.includes(key))) {
    return false;
  }
  return fields.every(
    (field) =>
      typeof value[field] === "string" &&
      bounded(value[field], MAX_IDENTITY_FIELD_LENGTH),
  );
};

export const validateConfigCandidate = (
  value: unknown,
): value is ConfigCandidate => {
  const optional = plain(value) && "sourceIdentity" in value ? 1 : 0;
  if (
    !plain(value) ||
    (optional === 1 && !validateProviderSourceIdentity(value.sourceIdentity)) ||
    value.schemaVersion !== PROVIDER_SCHEMA_VERSION ||
    !providerId(value.providerId) ||
    typeof value.candidateId !== "string" ||
    value.candidateId.length > MAX_PROVIDER_CANDIDATE_ID_LENGTH ||
    !/^[A-Za-z0-9][A-Za-z0-9._:-]*$/.test(value.candidateId) ||
    typeof value.digestSha256 !== "string" ||
    !/^[a-f0-9]{64}$/.test(value.digestSha256) ||
    (value.providerRevision !== null &&
      !bounded(value.providerRevision, MAX_PROVIDER_REVISION_LENGTH)) ||
    !safeTime(value.fetchedAt)
  )
    return false;
  const candidateKeys = (keys: readonly string[]): string[] =>
    optional === 1 ? [...keys, "sourceIdentity"] : [...keys];
  return (
    hasExactKeys(value, {
      required: candidateKeys([
        "schemaVersion",
        "providerId",
        "candidateId",
        "sourceText",
        "digestSha256",
        "providerRevision",
        "fetchedAt",
      ]),
      optional: [],
    }) &&
    typeof value.sourceText === "string" &&
    new TextEncoder().encode(value.sourceText).byteLength <=
      MAX_SOURCE_DATA_BYTES
  );
};

export const sha256Hex = async (value: string): Promise<string> => {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
};

export const candidateDigestMatches = async (
  candidate: ConfigCandidate,
): Promise<boolean> =>
  candidate.digestSha256 === (await sha256Hex(candidate.sourceText));

const publicFailureCodes = new Set([
  "ACCESS_DENIED",
  "AUTH_UNREADABLE",
  "AUTHORIZATION_EXPIRED",
  "CLIENT_REJECTED",
  "RESPONSE_INVALID",
  "AUTH_PROTOCOL_REJECTED",
  "CANDIDATE_INVALID",
  "CONTENT_LENGTH_REJECTED",
  "CONTENT_TYPE_REJECTED",
  "CORS_REJECTED",
  "ENDPOINT_MISMATCH",
  "ETAG_REJECTED",
  "PERMISSION_DENIED",
  "PORTAL_API_BROKEN",
  "PORTAL_SIGN_IN_TIMEOUT",
  "PORTAL_WINDOW_REFUSED",
  PROJECT_SIGNED_OUT_CODE,
  "PROVIDER_UNAVAILABLE",
  "REDIRECT_REJECTED",
  "S3_SETTINGS_INVALID",
  "S3_KEY_VARIABLE_UNKNOWN",
  "S3_KEY_VARIABLE_MISSING",
  "S3_KEY_VARIABLE_INVALID",
  "SCHEMA_REJECTED",
  "SIGNING_FAILED",
  "INVALID_REQUEST",
  "INVALID_TARGET",
  "TOKEN_RESPONSE_INVALID",
  "CREDENTIALS_INVALID",
  "FETCH_IDENTITY_UNRESOLVED",
  "FETCH_IDENTITY_UNAUTHORIZED",
  "RUNTIME_INVALID",
  "STATUS_REJECTED",
  "TEMPORARILY_UNAVAILABLE",
  "TIMEOUT",
  "SCRIPT_REQUIRED",
  "SCRIPT_SOURCE_MISSING",
  "SCRIPT_HOST_UNAVAILABLE",
  "SCRIPT_MESSAGE_INVALID",
  "SCRIPT_NONDETERMINISTIC",
  "SCRIPT_RESULT_INVALID",
  "SCRIPT_SANDBOX_UNAVAILABLE",
  "SCRIPT_TIMEOUT",
  "UTF8_REJECTED",
  "VERSION_REJECTED",
]);
const publicFailureCode = (value: unknown): string =>
  typeof value === "string" && publicFailureCodes.has(value)
    ? value
    : "PROVIDER_FAILED";

export const sanitizeProviderFailureCode = publicFailureCode;

export const emptyProviderBootstrapSettings =
  (): ProviderBootstrapSettings => ({
    schemaVersion: PROVIDER_SCHEMA_VERSION,
    selectedProviderId: null,
  });
