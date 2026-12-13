import { SUPPORTED_CONSOLE_DOMAIN } from "./session";

export const CONSOLE_SWITCH_ACTION_PATH = "/switchrole";

const SIGNIN_ENDPOINT_SUFFIXES = [
  "signin.aws.amazon.com",
  "signin.amazonaws-us-gov.com",
  "signin.amazonaws.cn",
  "signin.amazonaws-eusc.eu",
] as const;

export type ConsoleSwitchFailureCode =
  | "CONSOLE_SWITCH_TOKEN_UNAVAILABLE"
  | "CONSOLE_SWITCH_DESTINATION_UNAVAILABLE"
  | "CONSOLE_SWITCH_DESTINATION_REFUSED"
  | "CONSOLE_SWITCH_ENDPOINT_UNANSWERED"
  | "CONSOLE_SWITCH_SESSION_LIMIT_REACHED"
  | "CONSOLE_SWITCH_UNAUTHORIZED"
  | "CONSOLE_SWITCH_ENDPOINT_UNSUPPORTED"
  | "CONSOLE_SWITCH_TARGET_INVALID"
  | "CONSOLE_SWITCH_SUBMIT_FAILED";

export const CONSOLE_SWITCH_FAILURE_CODES = [
  "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
  "CONSOLE_SWITCH_DESTINATION_UNAVAILABLE",
  "CONSOLE_SWITCH_DESTINATION_REFUSED",
  "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
  "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
  "CONSOLE_SWITCH_UNAUTHORIZED",
  "CONSOLE_SWITCH_ENDPOINT_UNSUPPORTED",
  "CONSOLE_SWITCH_TARGET_INVALID",
  "CONSOLE_SWITCH_SUBMIT_FAILED",
] as const;

export const CONSOLE_SWITCH_TOKEN_SOURCES = ["prism"] as const;

export type ConsoleSwitchTokenSource =
  (typeof CONSOLE_SWITCH_TOKEN_SOURCES)[number];

export const MAX_CONSOLE_DISPLAY_NAME_LENGTH = 64;
export const MAX_CONSOLE_ACCOUNT_REF_LENGTH = 120;
export const MAX_CONSOLE_ROLE_NAME_LENGTH = 200;
export const DEFAULT_CONSOLE_SWITCH_COLOR = "aaaaaa";

const printable = (value: string): string =>
  [...value]
    .map((character) => {
      const code = character.charCodeAt(0);
      return code < 32 || code === 127 ? " " : character;
    })
    .join("")
    .trim();

export const buildConsoleDisplayName = (
  displayName: string | null,
  fallbackProfileName: string,
): string => {
  const chosen = printable(displayName ?? "") || printable(fallbackProfileName);
  const characters = [...chosen];
  return characters.length <= MAX_CONSOLE_DISPLAY_NAME_LENGTH
    ? chosen
    : `${characters.slice(0, MAX_CONSOLE_DISPLAY_NAME_LENGTH - 1).join("")}…`;
};

export const buildConsoleSwitchColor = (color: string | null): string => {
  const value = (color ?? "").replace(/^#/, "").toLowerCase();
  return /^[0-9a-f]{6}$/.test(value) ? value : DEFAULT_CONSOLE_SWITCH_COLOR;
};

export const isSessionDifferentiator = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9-]{1,63}$/i.test(value);

export const PRISM_SIGN_IN_HOST = "signin.aws.amazon.com";

export const prismSwitchUrl = (sessionDifferentiator: string): string | null =>
  isSessionDifferentiator(sessionDifferentiator)
    ? `https://${PRISM_SIGN_IN_HOST}/sessions/${sessionDifferentiator}/v1${CONSOLE_SWITCH_ACTION_PATH}`
    : null;

export interface PrismSwitchRequest {
  accountRef: string;
  roleName: string;
  displayName: string | null;
  color: string | null;
  redirectUri: string;
}

export const prismSwitchBody = (request: PrismSwitchRequest): string =>
  JSON.stringify({
    account: request.accountRef,
    color: request.color ?? "",
    displayName: request.displayName ?? request.roleName,
    redirectUri: request.redirectUri,
    roleName: request.roleName,
  });

export const PRISM_SWITCH_HEADERS: Readonly<Record<string, string>> = {
  "content-type": "application/json",
  "X-CSRF-PROTECTION": "1",
};

export type PrismSwitchAnswer =
  | { ok: true; destination: string }
  | { ok: false; code: ConsoleSwitchFailureCode };

export const readPrismSwitchAnswer = (
  status: number,
  body: unknown,
): PrismSwitchAnswer => {
  const named =
    body && typeof body === "object"
      ? (body as Record<string, unknown>)
      : ({} as Record<string, unknown>);
  if (status < 200 || status >= 300)
    return {
      ok: false,
      code:
        named.errorCode === "SESSION_LIMIT_EXCEEDED"
          ? "CONSOLE_SWITCH_SESSION_LIMIT_REACHED"
          : named.errorCode === "UNAUTHORIZED" || status === 401
            ? "CONSOLE_SWITCH_UNAUTHORIZED"
            : "CONSOLE_SWITCH_DESTINATION_REFUSED",
    };
  const destination = resolvePrismDestination(named.destination);
  return destination === null
    ? { ok: false, code: "CONSOLE_SWITCH_DESTINATION_REFUSED" }
    : { ok: true, destination };
};

export interface ConsoleSessionData {
  identified: boolean;
  sessionArn: string | null;
  accountId: string | null;
  accountAlias: string | null;
}

export const parseConsoleSessionData = (
  rawContent: string | null,
): ConsoleSessionData => {
  const empty: ConsoleSessionData = {
    identified: false,
    sessionArn: null,
    accountId: null,
    accountAlias: null,
  };
  if (!rawContent) return empty;
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawContent);
  } catch {
    return empty;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    return empty;
  const record = parsed as Record<string, unknown>;
  return {
    identified: true,
    sessionArn:
      typeof record.sessionARN === "string" && record.sessionARN.length > 0
        ? record.sessionARN.slice(0, 2048)
        : null,
    accountId:
      typeof record.accountId === "string" && /^\d{12}$/.test(record.accountId)
        ? record.accountId
        : null,
    accountAlias:
      typeof record.accountAlias === "string" && record.accountAlias.length > 0
        ? record.accountAlias.slice(0, 200)
        : null,
  };
};

export const resolvePrismDestination = (value: unknown): string | null => {
  if (typeof value !== "string" || value.length === 0 || value.length > 4096)
    return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.toLowerCase();
  const allowed =
    /(^|\.)console\.aws\.amazon\.com$/.test(host) ||
    SIGNIN_ENDPOINT_SUFFIXES.some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
  return allowed ? url.href : null;
};

export const withSessionDifferentiator = (
  url: string,
  sessionDifferentiator: string,
): string | null => {
  if (!/^[a-z0-9-]{1,253}$/i.test(sessionDifferentiator)) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  const host = parsed.hostname.toLowerCase();
  const suffix = `.${SUPPORTED_CONSOLE_DOMAIN}`;
  if (!host.endsWith(suffix)) return null;
  const labels = host.slice(0, -suffix.length).split(".");
  if (labels.length < 2 || labels.some((label) => !label)) return null;
  labels[0] = sessionDifferentiator.toLowerCase();
  parsed.hostname = `${labels.join(".")}${suffix}`;
  return parsed.href;
};
