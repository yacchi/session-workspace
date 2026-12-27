import { hasExactKeys, keysOf } from "./exact-keys";
import { parseIamName } from "./iam-names";

export const FEDERATION_ENDPOINT = "https://signin.aws.amazon.com/federation";

export const MIN_FEDERATION_SESSION_SECONDS = 900;
export const MAX_FEDERATION_SESSION_SECONDS = 43200;
export const DEFAULT_FEDERATION_SESSION_SECONDS = 3600;

export const boundedFederationSeconds = (value: number): number =>
  !Number.isFinite(value)
    ? DEFAULT_FEDERATION_SESSION_SECONDS
    : Math.min(
        MAX_FEDERATION_SESSION_SECONDS,
        Math.max(MIN_FEDERATION_SESSION_SECONDS, Math.trunc(value)),
      );

export interface FederationCredentials {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken: string;
}

export const buildSigninTokenUrl = (
  credentials: FederationCredentials,
  sessionSeconds: number | null = DEFAULT_FEDERATION_SESSION_SECONDS,
): string => {
  const session = JSON.stringify({
    sessionId: credentials.accessKeyId,
    sessionKey: credentials.secretAccessKey,
    sessionToken: credentials.sessionToken,
  });
  return (
    `${FEDERATION_ENDPOINT}?Action=getSigninToken` +
    (sessionSeconds === null
      ? ""
      : `&SessionDuration=${boundedFederationSeconds(sessionSeconds)}`) +
    `&Session=${encodeURIComponent(session)}`
  );
};

export const readSigninToken = (value: unknown): string | null => {
  if (!value || typeof value !== "object") return null;
  const token = (value as Record<string, unknown>).SigninToken;
  return typeof token === "string" && token.length > 0 && token.length <= 8192
    ? token
    : null;
};

export const resolveFederationDestination = (value: unknown): string | null => {
  if (typeof value !== "string" || value.length === 0 || value.length > 4096)
    return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return null;
  const host = url.hostname.toLowerCase();
  return host === "console.aws.amazon.com" ||
    host.endsWith(".console.aws.amazon.com")
    ? url.href
    : null;
};

export interface FederationLoginInput {
  signinToken: string;
  destination: string;
  issuer: string;
}

export const buildFederationLoginUrl = (
  input: FederationLoginInput,
): string | null => {
  const destination = resolveFederationDestination(input.destination);
  if (destination === null || input.signinToken.length === 0) return null;
  return (
    `${FEDERATION_ENDPOINT}?Action=login` +
    `&Issuer=${encodeURIComponent(input.issuer)}` +
    `&Destination=${encodeURIComponent(destination)}` +
    `&SigninToken=${encodeURIComponent(input.signinToken)}`
  );
};

export const MAX_AWS_SESSIONS = 5;

export const CONSOLE_HOME_URL = "https://console.aws.amazon.com/console/home";

export const consoleHomeUrlForRegion = (region: string | null): string =>
  region !== null && /^[a-z0-9-]{1,32}$/.test(region)
    ? `${CONSOLE_HOME_URL}?region=${region}`
    : CONSOLE_HOME_URL;

export const SESSIONS_LIST_URL =
  "https://signin.aws.amazon.com/sessions/v1/list";
export const SESSIONS_CHOOSER_URL = "https://signin.aws.amazon.com/sessions";
export const SESSIONS_LIST_HEADERS: Readonly<Record<string, string>> = {
  "X-CSRF-PROTECTION": "1",
};
export const MULTI_SESSION_OPT_IN_URL =
  "https://us-east-1.signin.aws.amazon.com/sessions/v1/opt-in?redirect_uri=" +
  encodeURIComponent(
    "https://us-east-1.console.aws.amazon.com/console/home?region=us-east-1",
  );

export interface ListedSession {
  differentiator: string;
  principalArn: string;
  accountAlias: string | null;
  expiresAt: number;
  sessionId: string | null;
  authenticatedAt: number | null;
}

export const readSessionList = (value: unknown): ListedSession[] | null => {
  if (!value || typeof value !== "object") return null;
  const sessions = (value as Record<string, unknown>).sessions;
  if (!Array.isArray(sessions) || sessions.length > 32) return null;
  const read: ListedSession[] = [];
  for (const entry of sessions) {
    if (!entry || typeof entry !== "object") return null;
    const row = entry as Record<string, unknown>;
    if (
      typeof row.differentiator !== "string" ||
      typeof row.principal_arn !== "string" ||
      !Number.isFinite(row.expiry)
    )
      return null;
    read.push({
      differentiator: row.differentiator.slice(0, 253),
      principalArn: row.principal_arn.slice(0, 2048),
      accountAlias:
        typeof row.account_alias === "string" && row.account_alias.length > 0
          ? row.account_alias.slice(0, 200)
          : null,
      expiresAt: (row.expiry as number) * 1000,
      sessionId:
        typeof row.session_id === "string"
          ? row.session_id.slice(0, 200)
          : null,
      authenticatedAt: Number.isFinite(row.auth_time)
        ? (row.auth_time as number) * 1000
        : null,
    });
  }
  return read;
};

export interface IdentityCenterBase {
  accountId: string;
  roleName: string;
  sessionName: string;
}

const IDENTITY_CENTER_BASE_KEYS = keysOf<IdentityCenterBase>({
  accountId: "required",
  roleName: "required",
  sessionName: "required",
});
export const validateIdentityCenterBase = (
  value: unknown,
): value is IdentityCenterBase =>
  Boolean(value) &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  hasExactKeys(value as Record<string, unknown>, IDENTITY_CENTER_BASE_KEYS) &&
  /^\d{12}$/.test(String((value as IdentityCenterBase).accountId)) &&
  typeof (value as IdentityCenterBase).roleName === "string" &&
  (value as IdentityCenterBase).roleName.length > 0 &&
  (value as IdentityCenterBase).roleName.length <= 128 &&
  typeof (value as IdentityCenterBase).sessionName === "string" &&
  (value as IdentityCenterBase).sessionName.length <= 128;

export const identityCenterBaseOf = (
  sessions: readonly ListedSession[],
): IdentityCenterBase | null => {
  for (const session of sessions) {
    const parsed =
      session.principalArn === session.principalArn.trim()
        ? parseIamName(session.principalArn)
        : null;
    if (
      parsed?.kind === "assumed-role-arn" &&
      parsed.partition === "aws" &&
      parsed.permissionSet !== null
    )
      return {
        accountId: parsed.accountId,
        roleName: parsed.permissionSet,
        sessionName: parsed.sessionName,
      };
  }
  return null;
};

export const canIssueSession = (input: {
  sessionCount: number | null;
  capacity: number;
}): boolean =>
  input.sessionCount !== null && input.sessionCount < input.capacity;
