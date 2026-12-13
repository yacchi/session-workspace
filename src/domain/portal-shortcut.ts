import {
  validateIdentityCenterAccountId,
  validateIdentityCenterRoleName,
  validateIdentityCenterStartUrl,
} from "./identity-center-authorization";

export type PortalShortcutSession =
  | { kind: "signed-in" }
  | { kind: "signed-out" }
  | { kind: "unready" }
  | { kind: "failed"; code: string };

export interface PortalShortcutAccess {
  startUrl: string;
  session(): Promise<PortalShortcutSession>;
}

const isHttpsDestination = (destination: string): boolean => {
  try {
    return new URL(destination).protocol === "https:";
  } catch {
    return false;
  }
};

export const portalShortcutUrl = (input: {
  startUrl: string;
  accountId: string;
  roleName: string;
  destination: string;
}): string | null => {
  if (
    !validateIdentityCenterStartUrl(input.startUrl) ||
    !validateIdentityCenterAccountId(input.accountId) ||
    !validateIdentityCenterRoleName(input.roleName) ||
    !isHttpsDestination(input.destination)
  )
    return null;
  const start = new URL(input.startUrl);
  const path = start.pathname.endsWith("/")
    ? start.pathname
    : `${start.pathname}/`;
  return `${start.origin}${path}${start.search}#/console?account_id=${encodeURIComponent(input.accountId)}&role_name=${encodeURIComponent(input.roleName)}&destination=${encodeURIComponent(input.destination)}`;
};
