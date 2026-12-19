import { hasExactKeys } from "../domain/exact-keys";
import { RESERVED_PROPERTY_NAMES } from "./ini";
import { validateRolePatterns } from "./fetch-identity-pattern";
import {
  validateProviderAuthRuntime,
  type ProviderAuthRuntime,
} from "./configuration-provider";

export const IDENTITY_CENTER_RESPONSE_MAX_BYTES = 64 * 1024;
export const IDENTITY_CENTER_TIMEOUT_MS = 15_000;
export const IC_ACCESS_TOKEN_MARGIN_MS = 5 * 60 * 1_000;
export const IDENTITY_CENTER_CLIENT_NAME = "session-workspace";
export const IDENTITY_CENTER_SCOPES = ["sso:account:access"] as const;
export const IDENTITY_CENTER_REFRESH_TOKEN_GRANT_TYPE =
  "refresh_token" as const;
export const IDENTITY_CENTER_AUTHORIZATION_CODE_GRANT_TYPE =
  "authorization_code" as const;
export const IDENTITY_CENTER_GRANT_TYPES = [
  IDENTITY_CENTER_AUTHORIZATION_CODE_GRANT_TYPE,
  IDENTITY_CENTER_REFRESH_TOKEN_GRANT_TYPE,
] as const;
export const IDENTITY_CENTER_REDIRECT_URI =
  "http://127.0.0.1:53682/oauth/callback";
export const IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN = "http://127.0.0.1/*";
export const IDENTITY_CENTER_CALLBACK_PAGE = "identity-center-callback.html";
export const IDENTITY_CENTER_AUTHORIZATION_TTL_MS = 10 * 60 * 1_000;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const MAX_RESPONSE_KEYS = 32;
const requiredKeys = (
  value: Record<string, unknown>,
  required: readonly string[],
): boolean =>
  Object.keys(value).length <= MAX_RESPONSE_KEYS &&
  required.every((key) => key in value);
const boundedToken = (value: unknown, maximum = 16_384): value is string =>
  typeof value === "string" &&
  value.length > 0 &&
  value.length <= maximum &&
  value.trim() === value &&
  [...value].every((character) => {
    const code = character.charCodeAt(0);
    return code >= 32 && code !== 127;
  });
const optionalToken = (value: unknown, maximum = 16_384): boolean =>
  value === undefined || value === null || boundedToken(value, maximum);
const safeEpoch = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
const safeDuration = (value: unknown, maximum: number): value is number =>
  Number.isSafeInteger(value) &&
  (value as number) > 0 &&
  (value as number) <= maximum;

export const validateIdentityCenterRegion = (value: unknown): value is string =>
  typeof value === "string" &&
  value.length <= 32 &&
  /^[a-z]{2}(-[a-z0-9]+)+$/.test(value);

export const validateIdentityCenterStartUrl = (
  value: unknown,
): value is string => {
  if (typeof value !== "string" || value.length === 0 || value.length > 512)
    return false;
  if (value.trim() !== value) return false;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  return (
    parsed.protocol === "https:" &&
    parsed.username === "" &&
    parsed.password === "" &&
    parsed.hash === "" &&
    parsed.href.length <= 512
  );
};

export type IdentityCenterMethod = "portal-session" | "oidc";

export interface PortalStartUrl {
  origin: string;
  instanceId: string;
  region: string;
}

const PORTAL_HOST_PATTERN =
  /^(ssoins-[a-z0-9]{16})\.portal\.([a-z0-9-]+)\.app\.aws$/;

export const parsePortalStartUrl = (value: unknown): PortalStartUrl | null => {
  if (!validateIdentityCenterStartUrl(value)) return null;
  const parsed = new URL(value);
  if (parsed.port !== "") return null;
  const match = PORTAL_HOST_PATTERN.exec(parsed.hostname);
  if (match === null) return null;
  const [, instanceId, region] = match;
  if (instanceId === undefined || !validateIdentityCenterRegion(region))
    return null;
  return { origin: `https://${parsed.hostname}`, instanceId, region };
};

export const isAwsappsStartUrl = (value: unknown): boolean =>
  validateIdentityCenterStartUrl(value) &&
  new URL(value).hostname.endsWith(".awsapps.com");

export const validateIdentityCenterAccountId = (
  value: unknown,
): value is string => typeof value === "string" && /^\d{12}$/.test(value);

export const validateIdentityCenterRoleName = (
  value: unknown,
): value is string =>
  typeof value === "string" && /^[\w+=,.@-]{1,64}$/.test(value);

export interface AwsCredentialDeployment {
  kind: "identity-center";
  startUrl: string;
  oidcRegion: string;
  method?: "portal-session";
}

export const validateAwsCredentialDeployment = (
  value: unknown,
): value is AwsCredentialDeployment =>
  plain(value) &&
  hasExactKeys(value, {
    required: ["kind", "startUrl", "oidcRegion"],
    optional: ["method"],
  }) &&
  value.kind === "identity-center" &&
  validateIdentityCenterStartUrl(value.startUrl) &&
  validateIdentityCenterRegion(value.oidcRegion) &&
  (!("method" in value) ||
    (value.method === "portal-session" &&
      parsePortalStartUrl(value.startUrl) !== null));

export const identityCenterMethodOf = (
  deployment: AwsCredentialDeployment,
): IdentityCenterMethod =>
  deployment.method === "portal-session" ? "portal-session" : "oidc";

export const defaultIdentityCenterMethod = (
  startUrl: string,
): IdentityCenterMethod =>
  parsePortalStartUrl(startUrl) !== null ? "portal-session" : "oidc";

export const withIdentityCenterMethod = (
  deployment: AwsCredentialDeployment,
  method: IdentityCenterMethod,
): AwsCredentialDeployment => {
  const result: AwsCredentialDeployment = {
    kind: deployment.kind,
    startUrl: deployment.startUrl,
    oidcRegion: deployment.oidcRegion,
  };
  if (
    method === "portal-session" &&
    parsePortalStartUrl(deployment.startUrl) !== null
  ) {
    result.method = "portal-session";
  }
  return result;
};

export type ProviderFetchIdentity =
  | { kind: "assignment"; accountId: string; roleName: string }
  | { kind: "profile"; profileName: string }
  | { kind: "pattern"; accountId: string; rolePatterns: string[] };

export const validateProviderFetchIdentity = (
  value: unknown,
): value is ProviderFetchIdentity => {
  if (!plain(value)) {
    return false;
  }
  if (value.kind === "assignment") {
    return (
      hasExactKeys(value, {
        required: ["kind", "accountId", "roleName"],
        optional: [],
      }) &&
      validateIdentityCenterAccountId(value.accountId) &&
      validateIdentityCenterRoleName(value.roleName)
    );
  }
  if (value.kind === "pattern") {
    return (
      hasExactKeys(value, {
        required: ["kind", "accountId", "rolePatterns"],
        optional: [],
      }) &&
      validateIdentityCenterAccountId(value.accountId) &&
      validateRolePatterns(value.rolePatterns)
    );
  }
  return (
    value.kind === "profile" &&
    hasExactKeys(value, { required: ["kind", "profileName"], optional: [] }) &&
    typeof value.profileName === "string" &&
    value.profileName.length > 0 &&
    value.profileName.length <= 255 &&
    value.profileName.trim() === value.profileName
  );
};

export const sameAwsCredentialDeployment = (
  a: AwsCredentialDeployment | null | undefined,
  b: AwsCredentialDeployment | null | undefined,
): boolean => {
  if (!a || !b) return !a && !b;
  return (
    a.kind === b.kind &&
    a.startUrl === b.startUrl &&
    a.oidcRegion === b.oidcRegion &&
    identityCenterMethodOf(a) === identityCenterMethodOf(b)
  );
};

export const oidcEndpoint = (region: string): string => {
  if (!validateIdentityCenterRegion(region))
    throw new Error("Invalid Identity Center region");
  return `https://oidc.${region}.amazonaws.com`;
};

export const ssoPortalEndpoint = (region: string): string => {
  if (!validateIdentityCenterRegion(region))
    throw new Error("Invalid Identity Center region");
  return `https://portal.sso.${region}.amazonaws.com`;
};

export interface RegisterClientRequest {
  region: string;
  clientName: string;
  issuerUrl: string;
  redirectUri: string;
}

export interface RegisterClientResponse {
  clientId: string;
  clientSecret: string;
  clientIdIssuedAt: number;
  clientSecretExpiresAt: number;
  authorizationEndpoint?: string | null;
  tokenEndpoint?: string | null;
}

export interface AuthorizationCodeTokenRequest {
  region: string;
  clientId: string;
  clientSecret: string;
  code: string;
  redirectUri: string;
  codeVerifier: string;
}

export type IdentityCenterCallback =
  | { state: string; code: string }
  | { state: string; error: string };

export interface CreateTokenResponse {
  accessToken: string;
  tokenType: string;
  expiresIn: number;
  refreshToken?: string | null;
  idToken?: string | null;
}

export interface GetRoleCredentialsRequest {
  region: string;
  accessToken: string;
  accountId: string;
  roleName: string;
  signal?: AbortSignal;
}

export interface IdentityCenterRoleCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
  expiration: number;
}

export interface GetRoleCredentialsResponse {
  roleCredentials: IdentityCenterRoleCredentials;
}

export interface ListAccountsRequest {
  region: string;
  accessToken: string;
  maxResults: number;
  nextToken?: string | null;
}

export interface ListAccountRolesRequest extends ListAccountsRequest {
  accountId: string;
}

export interface IdentityCenterAccountSummary {
  accountId: string;
  accountName?: string | null;
  emailAddress?: string | null;
}

export interface ListAccountsResponse {
  accountList: IdentityCenterAccountSummary[];
  nextToken?: string | null;
}

export interface IdentityCenterRoleSummary {
  accountId: string;
  roleName: string;
}

export interface ListAccountRolesResponse {
  roleList: IdentityCenterRoleSummary[];
  nextToken?: string | null;
}

const MAX_ACCOUNT_TEXT_LENGTH = 256;
const accountText = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.length <= MAX_ACCOUNT_TEXT_LENGTH);
const MAX_PAGE_TOKEN_LENGTH = 4_096;
const pageToken = (value: unknown): boolean =>
  value === undefined ||
  value === null ||
  (typeof value === "string" && value.length <= MAX_PAGE_TOKEN_LENGTH);
const MAX_LISTED_PER_PAGE = 1_000;

export type IdentityCenterTransportCode =
  | "PROVIDER_UNAVAILABLE"
  | "TIMEOUT"
  | "STATUS_REJECTED"
  | "CONTENT_TYPE_REJECTED"
  | "CONTENT_LENGTH_REJECTED"
  | "UTF8_REJECTED"
  | "RESPONSE_INVALID"
  | "REDIRECT_REJECTED"
  | "AUTHORIZATION_EXPIRED"
  | "ACCESS_DENIED"
  | "CLIENT_REJECTED"
  | "PORTAL_API_BROKEN";

export type OidcClientRejection =
  | "invalid_grant"
  | "invalid_client"
  | "invalid_request"
  | "unauthorized_client";

export type IdentityCenterTransportResult<T> =
  | { ok: true; value: T }
  | {
      ok: false;
      code: IdentityCenterTransportCode;
      oidcError?: OidcClientRejection;
    };

export interface SignedInUser {
  email: string | null;
  name: string | null;
  identityStoreUserId: string | null;
  subject?: string;
  awsAccessAttributes?: Readonly<Record<string, string>>;
}

export interface GetSignedInUserRequest {
  region: string;
  accessToken: string;
}

const SIGNED_IN_TEXT_MAX = 256;
const displayText = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 &&
    trimmed.length <= SIGNED_IN_TEXT_MAX &&
    [...trimmed].every((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    ? trimmed
    : null;
};
const emailText = (value: unknown): string | null => {
  const text = displayText(value);
  return text !== null && /^[^\s@]+@[^\s@]+$/.test(text) ? text : null;
};

export const MAX_ACCESS_ATTRIBUTES = 32;
const ACCESS_ATTRIBUTE_KEY_PATTERN = /^[A-Za-z0-9_.:+=@-]{1,128}$/;
export const isAccessAttributeKey = (value: string): boolean =>
  ACCESS_ATTRIBUTE_KEY_PATTERN.test(value) &&
  !RESERVED_PROPERTY_NAMES.has(value);

export const validateSignedInUserResponse = (
  value: unknown,
): value is Record<string, unknown> => plain(value);

const accessAttributesOf = (value: unknown): Record<string, string> | null => {
  if (!plain(value)) return null;
  const kept = Object.entries(value)
    .flatMap(([key, attribute]) => {
      const text = displayText(attribute);
      return isAccessAttributeKey(key) && text !== null
        ? [[key, text] as const]
        : [];
    })
    .slice(0, MAX_ACCESS_ATTRIBUTES);
  return kept.length > 0 ? Object.fromEntries(kept) : null;
};

const validAccessAttributes = (value: unknown): boolean => {
  if (!plain(value)) return false;
  const entries = Object.entries(value);
  return (
    entries.length >= 1 &&
    entries.length <= MAX_ACCESS_ATTRIBUTES &&
    entries.every(
      ([key, attribute]) =>
        isAccessAttributeKey(key) &&
        typeof attribute === "string" &&
        displayText(attribute) === attribute,
    )
  );
};

export const parseSignedInUser = (value: unknown): SignedInUser | null => {
  if (!plain(value)) return null;
  const email = displayText(value.email) ?? emailText(value.subject);
  const name = displayText(value.name) ?? displayText(value.preferredUsername);
  if (email === null && name === null) return null;
  const subject = displayText(value.subject);
  const awsAccessAttributes = accessAttributesOf(value.awsAccessAttributes);
  return {
    email,
    name,
    identityStoreUserId: displayText(value.identityStoreUserId),
    ...(subject !== null ? { subject } : {}),
    ...(awsAccessAttributes !== null ? { awsAccessAttributes } : {}),
  };
};

export const validateSignedInUser = (value: unknown): value is SignedInUser =>
  plain(value) &&
  hasExactKeys(value, {
    required: ["email", "name", "identityStoreUserId"],
    optional: ["subject", "awsAccessAttributes"],
  }) &&
  [value.email, value.name, value.identityStoreUserId].every(
    (field) => field === null || displayText(field) === field,
  ) &&
  (value.email !== null || value.name !== null) &&
  (value.subject === undefined ||
    (typeof value.subject === "string" &&
      displayText(value.subject) === value.subject)) &&
  (value.awsAccessAttributes === undefined ||
    validAccessAttributes(value.awsAccessAttributes));

export interface IdentityCenterProtocolTransport {
  registerClient(
    request: RegisterClientRequest,
  ): Promise<IdentityCenterTransportResult<RegisterClientResponse>>;
  createToken(
    request: AuthorizationCodeTokenRequest,
  ): Promise<IdentityCenterTransportResult<CreateTokenResponse>>;
  getRoleCredentials(
    request: GetRoleCredentialsRequest,
  ): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>>;
  listAccounts(
    request: ListAccountsRequest,
  ): Promise<IdentityCenterTransportResult<ListAccountsResponse>>;
  listAccountRoles(
    request: ListAccountRolesRequest,
  ): Promise<IdentityCenterTransportResult<ListAccountRolesResponse>>;
  getSignedInUser?(
    request: GetSignedInUserRequest,
  ): Promise<SignedInUser | null>;
}

export const validateListAccountsResponse = (
  value: unknown,
): value is ListAccountsResponse =>
  plain(value) &&
  requiredKeys(value, ["accountList"]) &&
  Array.isArray(value.accountList) &&
  value.accountList.length <= MAX_LISTED_PER_PAGE &&
  value.accountList.every(
    (account: unknown) =>
      plain(account) &&
      validateIdentityCenterAccountId(account.accountId) &&
      accountText(account.accountName) &&
      accountText(account.emailAddress),
  ) &&
  pageToken(value.nextToken);

export const validateListAccountRolesResponse = (
  value: unknown,
): value is ListAccountRolesResponse =>
  plain(value) &&
  requiredKeys(value, ["roleList"]) &&
  Array.isArray(value.roleList) &&
  value.roleList.length <= MAX_LISTED_PER_PAGE &&
  value.roleList.every(
    (role: unknown) =>
      plain(role) &&
      validateIdentityCenterAccountId(role.accountId) &&
      validateIdentityCenterRoleName(role.roleName),
  ) &&
  pageToken(value.nextToken);

export const validateRegisterClientResponse = (
  value: unknown,
): value is RegisterClientResponse =>
  plain(value) &&
  requiredKeys(value, [
    "clientId",
    "clientSecret",
    "clientIdIssuedAt",
    "clientSecretExpiresAt",
  ]) &&
  boundedToken(value.clientId, 2_048) &&
  boundedToken(value.clientSecret, 8_192) &&
  safeEpoch(value.clientIdIssuedAt) &&
  safeEpoch(value.clientSecretExpiresAt) &&
  (value.clientSecretExpiresAt as number) >
    (value.clientIdIssuedAt as number) &&
  (value.authorizationEndpoint === undefined ||
    value.authorizationEndpoint === null ||
    boundedToken(value.authorizationEndpoint, 512)) &&
  (value.tokenEndpoint === undefined ||
    value.tokenEndpoint === null ||
    boundedToken(value.tokenEndpoint, 512));

export const validateCreateTokenResponse = (
  value: unknown,
): value is CreateTokenResponse =>
  plain(value) &&
  requiredKeys(value, ["accessToken", "tokenType", "expiresIn"]) &&
  boundedToken(value.accessToken) &&
  boundedToken(value.tokenType, 32) &&
  safeDuration(value.expiresIn, 24 * 60 * 60) &&
  optionalToken(value.refreshToken) &&
  optionalToken(value.idToken);

export const validateGetRoleCredentialsResponse = (
  value: unknown,
): value is GetRoleCredentialsResponse => {
  if (!plain(value) || !requiredKeys(value, ["roleCredentials"])) return false;
  const credentials = value.roleCredentials;
  return (
    plain(credentials) &&
    requiredKeys(credentials, [
      "accessKeyId",
      "secretAccessKey",
      "sessionToken",
      "expiration",
    ]) &&
    boundedToken(credentials.accessKeyId, 256) &&
    boundedToken(credentials.secretAccessKey, 512) &&
    boundedToken(credentials.sessionToken, 8_192) &&
    safeEpoch(credentials.expiration)
  );
};

export const createIdentityCenterAuthRuntime = (
  providerId: string,
  tokens: CreateTokenResponse,
  issuedAt: number,
): ProviderAuthRuntime | null => {
  if (
    !/^[a-z][a-z0-9-]{0,79}$/.test(providerId) ||
    !validateCreateTokenResponse(tokens) ||
    !safeEpoch(issuedAt)
  )
    return null;
  const expiresAt =
    issuedAt + tokens.expiresIn * 1_000 - IC_ACCESS_TOKEN_MARGIN_MS;
  if (expiresAt <= issuedAt) return null;
  const runtime: ProviderAuthRuntime = {
    schemaVersion: 1,
    providerId,
    authorizationState: null,
    opaqueToken: null,
    proofKey: null,
    issuedAt,
    expiresAt,
  };
  return validateProviderAuthRuntime(runtime) ? runtime : null;
};
