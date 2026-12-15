import type {
  AssignmentAccountPage,
  AssignmentRolePage,
} from "./identity-center-access";
import {
  validateGetRoleCredentialsResponse,
  validateIdentityCenterAccountId,
  validateIdentityCenterRoleName,
  type GetRoleCredentialsResponse,
  type IdentityCenterTransportCode,
  type IdentityCenterTransportResult,
} from "./identity-center-authorization";

export const PORTAL_WHO_AM_I_PATH = "/api/portal/token/whoAmI";
export const PORTAL_CREDENTIALS_PATH = "/api/portal/federation/credentials";
export const PORTAL_USER_PATH = "/api/portal/user";
export const PORTAL_SIGN_IN_POLL_MS = 3_000;
export const PORTAL_LIST_PAGE_SIZE = 20;
export const PORTAL_RESPONSE_MAX_BYTES = 256 * 1024;
export const PORTAL_BROKEN_AFTER_REJECTIONS = 3;

const PORTAL_API_PATH_PATTERN =
  /^\/api\/portal\/[A-Za-z0-9_-]+(\/[A-Za-z0-9_-]+)*$/;

export const isPortalApiPath = (path: string): boolean =>
  PORTAL_API_PATH_PATTERN.test(path);

export const portalCredentialsQuery = (
  accountId: string,
  roleName: string,
): URLSearchParams | null =>
  validateIdentityCenterAccountId(accountId) &&
  validateIdentityCenterRoleName(roleName)
    ? new URLSearchParams({ account_id: accountId, role_name: roleName })
    : null;

export const portalStatusFailure = (
  status: number,
): IdentityCenterTransportCode | null => {
  switch (status) {
    case 200:
      return null;
    case 401:
      return "AUTHORIZATION_EXPIRED";
    case 403:
    case 404:
      return "ACCESS_DENIED";
    case 429:
      return "PROVIDER_UNAVAILABLE";
    default:
      return status >= 500 ? "PROVIDER_UNAVAILABLE" : "STATUS_REJECTED";
  }
};

export type PortalFailureClass = "no-session" | "broken" | "rejected" | "other";

export const portalFailureClass = (code: string): PortalFailureClass => {
  switch (code) {
    case "AUTHORIZATION_EXPIRED":
      return "no-session";
    case "ACCESS_DENIED":
    case "REDIRECT_REJECTED":
    case "CONTENT_TYPE_REJECTED":
    case "CONTENT_LENGTH_REJECTED":
    case "UTF8_REJECTED":
    case "RESPONSE_INVALID":
    case "PORTAL_API_BROKEN":
      return "broken";
    case "STATUS_REJECTED":
      return "rejected";
    default:
      return "other";
  }
};

export interface PortalWhoAmI {
  expiresAt: number;
}

export interface PortalGetRequest {
  origin: string;
  path: string;
  query: URLSearchParams;
  signal?: AbortSignal;
}

export interface IdentityCenterPortalTransport {
  whoAmI(request: {
    origin: string;
    signal?: AbortSignal;
  }): Promise<IdentityCenterTransportResult<PortalWhoAmI>>;
  roleCredentials(request: {
    origin: string;
    accountId: string;
    roleName: string;
    signal?: AbortSignal;
  }): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>>;
  getJson<T>(
    request: PortalGetRequest,
    parse: (value: unknown) => T | null,
  ): Promise<IdentityCenterTransportResult<T>>;
}

export interface PortalAssignmentsListing {
  accounts(request: {
    origin: string;
    maxResults: number;
    nextToken: string | null;
  }): Promise<IdentityCenterTransportResult<AssignmentAccountPage>>;
  roles(request: {
    origin: string;
    rolesRef: string;
    maxResults: number;
    nextToken: string | null;
  }): Promise<IdentityCenterTransportResult<AssignmentRolePage>>;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const readNumberEpoch = (value: unknown): number | null => {
  if (!Number.isSafeInteger(value) || (value as number) <= 0) {
    return null;
  }
  const number = value as number;
  return number < 1e11 ? number * 1000 : number;
};

const readEpoch = (value: unknown): number | null => {
  if (typeof value === "number") {
    return readNumberEpoch(value);
  }
  if (typeof value === "string") {
    if (/^\d+$/.test(value)) {
      return readNumberEpoch(Number(value));
    }
    const parsed = Date.parse(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
};

export const parsePortalWhoAmI = (value: unknown): PortalWhoAmI | null => {
  if (!plain(value)) {
    return null;
  }
  const expiresAt = readEpoch(value.expireDate);
  return expiresAt === null ? null : { expiresAt };
};

export const parsePortalRoleCredentials = (
  value: unknown,
): GetRoleCredentialsResponse | null => {
  if (!plain(value)) {
    return null;
  }
  const credentials = value.roleCredentials;
  if (!plain(credentials)) {
    return null;
  }
  const expiration = readEpoch(credentials.expiration);
  if (expiration === null) {
    return null;
  }
  const candidate = {
    roleCredentials: {
      accessKeyId: credentials.accessKeyId,
      secretAccessKey: credentials.secretAccessKey,
      sessionToken: credentials.sessionToken,
      expiration,
    },
  };
  return validateGetRoleCredentialsResponse(candidate) ? candidate : null;
};
