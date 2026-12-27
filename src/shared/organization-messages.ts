import { hasExactKeys, keysOf } from "../domain/exact-keys";
import {
  type OrganizationLocation,
  validateOrganizationLocation,
} from "../domain/organization-location";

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
);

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

export interface OrganizationRequestHandler {
  handle(request: OrganizationRequest): Promise<OrganizationResponse>;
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
