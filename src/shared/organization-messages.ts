import { hasExactKeys, keysOf } from "../domain/exact-keys";
import {
  type OrganizationLocation,
  validateOrganizationLocation,
} from "../domain/organization-location";
import type { OrganizationDocument } from "../domain/organization-document";
import type { OrganizationReadOutcome } from "../application/organization-reader";

export const SETUP_PAGE = "setup.html";

export type ExtensionPage = "popup" | "options" | "setup";

const PAGE_PATHS = new Map<string, ExtensionPage>([
  ["/popup.html", "popup"],
  ["/options.html", "options"],
  [`/${SETUP_PAGE}`, "setup"],
]);

export const extensionPageOf = (
  sender: chrome.runtime.MessageSender,
): ExtensionPage | null => {
  const extensionId = chrome.runtime.id;
  if (
    !extensionId ||
    sender.id !== extensionId ||
    typeof sender.url !== "string"
  )
    return null;
  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    return null;
  }
  if (url.protocol !== "chrome-extension:" || url.host !== extensionId)
    return null;
  return PAGE_PATHS.get(url.pathname) ?? null;
};

export type OrganizationRequest = { protocolVersion: 1; requestId: string } & (
  | {
      type: "ORGANIZATION_SET_SETUP";
      payload: { providerId: string; location: OrganizationLocation };
    }
  | { type: "ORGANIZATION_APPROVE"; payload: { checkedAt: number } }
  | { type: "ORGANIZATION_REFRESH"; payload: Record<string, never> }
  | { type: "ORGANIZATION_FORGET"; payload: Record<string, never> }
  | {
      type: "ORGANIZATION_DECLINE";
      payload: { location: OrganizationLocation };
    }
  | {
      type: "CHECK_ORGANIZATION";
      payload: { location: OrganizationLocation; providerId: string };
    }
);

export type OrganizationCheckRequest = Extract<
  OrganizationRequest,
  { type: "CHECK_ORGANIZATION" }
>;

export type OrganizationActionRequest = Exclude<
  OrganizationRequest,
  OrganizationCheckRequest
>;

export type OrganizationResponseCode =
  | "UNSUPPORTED_SENDER"
  | "PROVIDER_MISSING"
  | "STALE"
  | "MANAGED_BY_POLICY"
  | "FAILED";

export interface OrganizationResponse {
  protocolVersion: 1;
  requestId: string;
  ok: boolean;
  code: OrganizationResponseCode | null;
}

export const MAX_CHECKED_ROLES = 10;

export type OrganizationCheckStatus = OrganizationReadOutcome["status"];

export interface OrganizationCheck {
  patterns: { pattern: string; matches: string[] }[];
  selected: "resolved" | "no-match" | "ambiguous";
  selectedRole: string | null;
  reads: { roleName: string; status: OrganizationCheckStatus }[];
  truncated: boolean;
  document: OrganizationDocument | null;
}

export type OrganizationCheckCode =
  | "PROVIDER_MISSING"
  | "NOT_SIGNED_IN"
  | "ASSIGNMENTS_UNREADABLE"
  | "FAILED";

export type OrganizationCheckResponse =
  | {
      protocolVersion: 1;
      requestId: string;
      ok: true;
      code: null;
      check: OrganizationCheck;
    }
  | {
      protocolVersion: 1;
      requestId: string;
      ok: false;
      code: OrganizationCheckCode;
    };

export interface OrganizationRequestHandler {
  handle(request: OrganizationActionRequest): Promise<OrganizationResponse>;
  check(request: OrganizationCheckRequest): Promise<OrganizationCheckResponse>;
}

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

interface RequestEnvelopeFields {
  protocolVersion: unknown;
  requestId: unknown;
  type: unknown;
  payload: unknown;
}
const ENVELOPE_KEYS = keysOf<RequestEnvelopeFields>({
  protocolVersion: "required",
  requestId: "required",
  type: "required",
  payload: "required",
});
const SET_SETUP_PAYLOAD_KEYS = keysOf<{
  providerId: unknown;
  location: unknown;
}>({
  providerId: "required",
  location: "required",
});
const APPROVE_PAYLOAD_KEYS = keysOf<{ checkedAt: unknown }>({
  checkedAt: "required",
});
const DECLINE_PAYLOAD_KEYS = keysOf<{ location: unknown }>({
  location: "required",
});
const CHECK_PAYLOAD_KEYS = keysOf<{ location: unknown; providerId: unknown }>({
  location: "required",
  providerId: "required",
});
const REQUEST_ID_PATTERN = /^[\w-]{1,100}$/;
const PROVIDER_ID_PATTERN = /^[a-z][a-z0-9-]{0,79}$/;

const validPayload = (
  type: unknown,
  payload: Record<string, unknown>,
): boolean => {
  switch (type) {
    case "ORGANIZATION_SET_SETUP":
      return (
        hasExactKeys(payload, SET_SETUP_PAYLOAD_KEYS) &&
        typeof payload.providerId === "string" &&
        PROVIDER_ID_PATTERN.test(payload.providerId) &&
        validateOrganizationLocation(payload.location)
      );
    case "ORGANIZATION_APPROVE":
      return (
        hasExactKeys(payload, APPROVE_PAYLOAD_KEYS) &&
        typeof payload.checkedAt === "number" &&
        Number.isFinite(payload.checkedAt) &&
        payload.checkedAt >= 0
      );
    case "ORGANIZATION_DECLINE":
      return (
        hasExactKeys(payload, DECLINE_PAYLOAD_KEYS) &&
        validateOrganizationLocation(payload.location)
      );
    case "CHECK_ORGANIZATION":
      return (
        hasExactKeys(payload, CHECK_PAYLOAD_KEYS) &&
        typeof payload.providerId === "string" &&
        PROVIDER_ID_PATTERN.test(payload.providerId) &&
        validateOrganizationLocation(payload.location)
      );
    case "ORGANIZATION_REFRESH":
    case "ORGANIZATION_FORGET":
      return Object.keys(payload).length === 0;
    default:
      return false;
  }
};

export const validateOrganizationRequest = (
  value: unknown,
): OrganizationRequest | null => {
  if (
    !plain(value) ||
    !hasExactKeys(value, ENVELOPE_KEYS) ||
    value.protocolVersion !== 1 ||
    typeof value.requestId !== "string" ||
    !REQUEST_ID_PATTERN.test(value.requestId) ||
    !plain(value.payload) ||
    !validPayload(value.type, value.payload)
  )
    return null;
  return value as unknown as OrganizationRequest;
};

const ALLOWED_PAGES: Record<
  OrganizationRequest["type"],
  readonly ExtensionPage[]
> = {
  ORGANIZATION_SET_SETUP: ["setup"],
  ORGANIZATION_APPROVE: ["setup", "options"],
  ORGANIZATION_REFRESH: ["setup", "options"],
  ORGANIZATION_FORGET: ["options"],
  ORGANIZATION_DECLINE: ["setup"],
  CHECK_ORGANIZATION: ["setup"],
};

export const organizationSenderAllowed = (
  type: OrganizationRequest["type"],
  page: ExtensionPage | null,
): boolean => page !== null && ALLOWED_PAGES[type].includes(page);

const RESPONSE_CODES = new Set<string>([
  "UNSUPPORTED_SENDER",
  "PROVIDER_MISSING",
  "STALE",
  "MANAGED_BY_POLICY",
  "FAILED",
]);
const RESPONSE_KEYS = keysOf<{
  protocolVersion: unknown;
  requestId: unknown;
  ok: unknown;
  code: unknown;
}>({
  protocolVersion: "required",
  requestId: "required",
  ok: "required",
  code: "required",
});

const validResponse = (
  value: unknown,
  requestId: string,
): value is OrganizationResponse =>
  plain(value) &&
  hasExactKeys(value, RESPONSE_KEYS) &&
  value.protocolVersion === 1 &&
  value.requestId === requestId &&
  typeof value.ok === "boolean" &&
  (value.ok
    ? value.code === null
    : typeof value.code === "string" && RESPONSE_CODES.has(value.code));

const CHECK_CODES = new Set<string>([
  "PROVIDER_MISSING",
  "NOT_SIGNED_IN",
  "ASSIGNMENTS_UNREADABLE",
  "FAILED",
]);

const validCheckResponse = (
  value: unknown,
  requestId: string,
): value is OrganizationCheckResponse =>
  plain(value) &&
  value.protocolVersion === 1 &&
  value.requestId === requestId &&
  typeof value.ok === "boolean" &&
  (value.ok
    ? plain(value.check) &&
      Array.isArray(value.check.patterns) &&
      Array.isArray(value.check.reads) &&
      typeof value.check.truncated === "boolean"
    : typeof value.code === "string" && CHECK_CODES.has(value.code));

export const sendOrganizationCheckRequest = (
  request: OrganizationCheckRequest,
): Promise<OrganizationCheckResponse | null> =>
  new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(request, (raw: unknown) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(validCheckResponse(raw, request.requestId) ? raw : null);
      });
    } catch {
      resolve(null);
    }
  });

export const sendOrganizationRequest = (
  request: OrganizationRequest,
): Promise<OrganizationResponse | null> =>
  new Promise((resolve) => {
    try {
      chrome.runtime.sendMessage(request, (raw: unknown) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(validResponse(raw, request.requestId) ? raw : null);
      });
    } catch {
      resolve(null);
    }
  });
