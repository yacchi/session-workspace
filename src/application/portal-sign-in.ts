import type { ResolvedFetchIdentity } from "../domain/identity-center-from-config";
import type { IdentityCenterTransportCode } from "../domain/identity-center-authorization";
import { IDENTITY_CENTER_AUTHORIZATION_TTL_MS } from "../domain/identity-center-authorization";
import type {
  IdentityCenterPortalTransport,
  PortalAssignmentsListing,
} from "../domain/identity-center-portal";
import { PORTAL_SIGN_IN_POLL_MS } from "../domain/identity-center-portal";
import type { IdentityCenterApprovalBrowser } from "./identity-center-authorization-provider";

export type PortalSessionCheck =
  | { kind: "present"; expiresAt: number | null }
  | { kind: "absent" }
  | { kind: "failed"; code: IdentityCenterTransportCode; endpoint: string };

export interface PortalSessionCheckInput {
  origin: string;
  whoAmI: IdentityCenterPortalTransport["whoAmI"];
  roleCredentials: IdentityCenterPortalTransport["roleCredentials"];
  accounts: PortalAssignmentsListing["accounts"] | null;
  fetchIdentity: () => Promise<ResolvedFetchIdentity | null>;
  now: () => number;
}

const fallbackCheck = (
  result:
    | { ok: true; value: unknown }
    | { ok: false; code: IdentityCenterTransportCode },
  endpoint: string,
): PortalSessionCheck => {
  if (result.ok) {
    return { kind: "present", expiresAt: null };
  }
  return result.code === "AUTHORIZATION_EXPIRED"
    ? { kind: "absent" }
    : { kind: "failed", code: result.code, endpoint };
};

export const checkPortalSession = async (
  input: PortalSessionCheckInput,
): Promise<PortalSessionCheck> => {
  const whoAmI = await input.whoAmI({ origin: input.origin });
  if (whoAmI.ok) {
    return whoAmI.value.expiresAt > input.now()
      ? { kind: "present", expiresAt: whoAmI.value.expiresAt }
      : { kind: "absent" };
  }
  if (whoAmI.code === "AUTHORIZATION_EXPIRED") {
    return { kind: "absent" };
  }
  const identity = await input
    .fetchIdentity()
    .catch((): ResolvedFetchIdentity | null => null);
  if (identity) {
    const credentials = await input.roleCredentials({
      origin: input.origin,
      accountId: identity.accountId,
      roleName: identity.roleName,
    });
    return fallbackCheck(credentials, "portal:federationCredentials");
  }
  const accounts = input.accounts;
  if (accounts) {
    const page = await accounts({
      origin: input.origin,
      maxResults: 1,
      nextToken: null,
    });
    return fallbackCheck(page, "portal:appInstances");
  }
  return { kind: "failed", code: whoAmI.code, endpoint: "portal:whoAmI" };
};

export type PortalSignInOutcome =
  | { kind: "signed-in"; expiresAt: number | null }
  | { kind: "cancelled" }
  | {
      kind: "failed";
      code:
        | IdentityCenterTransportCode
        | "PORTAL_SIGN_IN_TIMEOUT"
        | "PORTAL_WINDOW_REFUSED";
      endpoint: string;
    };

export interface PortalSignInInput {
  origin: string;
  check: () => Promise<PortalSessionCheck>;
  browser: Pick<IdentityCenterApprovalBrowser, "openApproval">;
  now: () => number;
  wait: (ms: number) => Promise<void>;
  cancelled: () => boolean;
  onAwaiting: (approval: { authorizeUrl: string; deadline: number }) => void;
}

export const signInThroughPortal = async (
  input: PortalSignInInput,
): Promise<PortalSignInOutcome> => {
  const authorizeUrl = input.origin + "/";
  if (input.cancelled()) {
    return { kind: "cancelled" };
  }
  const first = await input.check();
  if (input.cancelled()) {
    return { kind: "cancelled" };
  }
  if (first.kind === "present") {
    return { kind: "signed-in", expiresAt: first.expiresAt };
  }
  if (first.kind === "failed") {
    return { kind: "failed", code: first.code, endpoint: first.endpoint };
  }
  if (input.cancelled()) {
    return { kind: "cancelled" };
  }
  const opened = await input.browser.openApproval(authorizeUrl);
  if (input.cancelled()) {
    return { kind: "cancelled" };
  }
  if (!opened) {
    return {
      kind: "failed",
      code: "PORTAL_WINDOW_REFUSED",
      endpoint: "browser:openApproval",
    };
  }
  const deadline = input.now() + IDENTITY_CENTER_AUTHORIZATION_TTL_MS;
  input.onAwaiting({ authorizeUrl, deadline });
  for (;;) {
    if (input.cancelled()) {
      return { kind: "cancelled" };
    }
    await input.wait(PORTAL_SIGN_IN_POLL_MS);
    if (input.cancelled()) {
      return { kind: "cancelled" };
    }
    if (input.now() >= deadline) {
      return {
        kind: "failed",
        code: "PORTAL_SIGN_IN_TIMEOUT",
        endpoint: "portal:signIn",
      };
    }
    if (input.cancelled()) {
      return { kind: "cancelled" };
    }
    const polled = await input.check();
    if (input.cancelled()) {
      return { kind: "cancelled" };
    }
    if (polled.kind === "present") {
      return { kind: "signed-in", expiresAt: polled.expiresAt };
    }
  }
};
