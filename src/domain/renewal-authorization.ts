import { hasExactKeys } from "./exact-keys";
import { isSupportedOfficialRoleLinkUrl } from "./aws-url";
import {
  isSessionInstanceRef,
  isSessionSourceRef,
  sessionBindingMismatch,
  type SessionInstanceRef,
  type SessionSourceRef,
} from "./session";
import type { RenewalRuntimeEntry } from "./renewal";

export const RENEWAL_AUTHORIZATION_PROTOCOL_VERSION = 2 as const;
export const RENEWAL_AUTHORIZATION_TTL_MS = 60_000;
const MAX_ENTRIES = 256;

export interface RenewalSubmissionAuthorization {
  protocolVersion: typeof RENEWAL_AUTHORIZATION_PROTOCOL_VERSION;
  operationId: string;
  requestId: string;
  issuedAt: number;
  expiresAt: number;
  configurationRevision: number;
  profileName: string;
  sourceInstance: SessionSourceRef;
  target: SessionInstanceRef;
  generation: number;
  formTabId: number;
  signinUrl: string;
  expectedAccountRef: string;
  roleName: string;
}

export interface TrustedRenewalSenderContext {
  tabId: number;
  url: string;
}

export interface RenewalAuthorizationContext {
  runtimeEntry: RenewalRuntimeEntry;
  sourceBinding: SessionSourceRef;
  formTabId: number;
  signinUrl: string;
  expectedAccountRef: string;
  roleName: string;
}

export type RenewalAuthorizationRejection =
  | "invalid-request"
  | "untrusted-sender"
  | "expired"
  | "stale-context";

export type RenewalAuthorizationResult =
  | { ok: true; authorization: RenewalSubmissionAuthorization }
  | { ok: false; reason: RenewalAuthorizationRejection };

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const boundedString = (value: unknown, max: number): value is string =>
  typeof value === "string" && value.length > 0 && value.length <= max;
const id = (value: unknown): value is string =>
  typeof value === "string" && /^[\w-]{1,100}$/.test(value);
const positiveInteger = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;
const exactSigninUrl = (value: unknown): value is string => {
  return typeof value === "string" && isSupportedOfficialRoleLinkUrl(value);
};
const signinUrlMatchesTarget = (
  value: string,
  expectedAccountRef: string,
  roleName: string,
): boolean => {
  const url = new URL(value);
  return (
    url.searchParams.get("account") === expectedAccountRef &&
    url.searchParams.get("roleName") === roleName
  );
};

const AUTHORIZATION_KEYS = [
  "protocolVersion",
  "operationId",
  "requestId",
  "issuedAt",
  "expiresAt",
  "configurationRevision",
  "profileName",
  "sourceInstance",
  "target",
  "generation",
  "formTabId",
  "signinUrl",
  "expectedAccountRef",
  "roleName",
] as const;

export const validateRenewalSubmissionAuthorization = (
  value: unknown,
): value is RenewalSubmissionAuthorization => {
  if (
    !plain(value) ||
    !hasExactKeys(value, { required: AUTHORIZATION_KEYS, optional: [] })
  )
    return false;
  return (
    value.protocolVersion === RENEWAL_AUTHORIZATION_PROTOCOL_VERSION &&
    id(value.operationId) &&
    id(value.requestId) &&
    positiveInteger(value.issuedAt) &&
    positiveInteger(value.expiresAt) &&
    value.expiresAt > value.issuedAt &&
    value.expiresAt - value.issuedAt <= RENEWAL_AUTHORIZATION_TTL_MS &&
    positiveInteger(value.configurationRevision) &&
    boundedString(value.profileName, 120) &&
    isSessionSourceRef(value.sourceInstance) &&
    isSessionInstanceRef(value.target) &&
    positiveInteger(value.generation) &&
    positiveInteger(value.formTabId) &&
    exactSigninUrl(value.signinUrl) &&
    typeof value.expectedAccountRef === "string" &&
    /^\d{12}$/.test(value.expectedAccountRef) &&
    boundedString(value.roleName, 200) &&
    signinUrlMatchesTarget(
      value.signinUrl as string,
      value.expectedAccountRef as string,
      value.roleName as string,
    )
  );
};

export const authorizeRenewalSubmission = (
  authorization: unknown,
  sender: unknown,
  context: RenewalAuthorizationContext,
  now = Date.now(),
): RenewalAuthorizationResult => {
  if (!validateRenewalSubmissionAuthorization(authorization))
    return { ok: false, reason: "invalid-request" };
  if (
    !plain(sender) ||
    !positiveInteger(sender.tabId) ||
    !exactSigninUrl(sender.url)
  )
    return { ok: false, reason: "untrusted-sender" };
  if (now < authorization.issuedAt || now > authorization.expiresAt)
    return { ok: false, reason: "expired" };
  const entry = context.runtimeEntry;
  if (
    authorization.formTabId !== sender.tabId ||
    authorization.signinUrl !== sender.url ||
    authorization.formTabId !== context.formTabId ||
    authorization.signinUrl !== context.signinUrl ||
    sessionBindingMismatch(authorization, {
      ...entry,
      sourceInstance: context.sourceBinding,
    }) !== null ||
    authorization.expectedAccountRef !== context.expectedAccountRef ||
    authorization.roleName !== context.roleName
  )
    return { ok: false, reason: "stale-context" };
  return { ok: true, authorization };
};

const stable = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (plain(value))
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stable(value[key])}`)
      .join(",")}}`;
  return JSON.stringify(value);
};

type ReplayEntry<T> = {
  signature: string;
  expiresAt: number;
  result: Promise<T>;
};

export class OneShotRenewalAuthorization {
  private readonly entries = new Map<string, ReplayEntry<unknown>>();

  run<T>(
    authorization: RenewalSubmissionAuthorization,
    execute: () => T | Promise<T>,
    collision: () => T,
    now = Date.now(),
  ): Promise<T> {
    for (const [key, entry] of this.entries)
      if (entry.expiresAt < now) this.entries.delete(key);
    const signature = stable(authorization);
    const existing = this.entries.get(authorization.requestId);
    if (existing)
      return existing.signature === signature
        ? (existing.result as Promise<T>)
        : Promise.resolve(collision());
    const result = Promise.resolve().then(execute);
    this.entries.set(authorization.requestId, {
      signature,
      expiresAt: authorization.expiresAt,
      result,
    });
    while (this.entries.size > MAX_ENTRIES) {
      const oldest = this.entries.keys().next().value as string | undefined;
      if (!oldest) break;
      this.entries.delete(oldest);
    }
    return result;
  }
}
