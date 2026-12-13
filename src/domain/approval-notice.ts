import type { ResolvedRoleProfile } from "./configuration";
import type { ProviderAuthState } from "./configuration-provider";
import { membersOf } from "./exact-keys";

export interface PressedTarget {
  profileName: string;
  roleName: string | null;
  account: string | null;
}

export const PRESSED_TARGET_MAX_CHARS = 256;

const cut = (text: string): string => {
  const points = [...text];
  return points.length > PRESSED_TARGET_MAX_CHARS
    ? points.slice(0, PRESSED_TARGET_MAX_CHARS - 1).join("") + "…"
    : text;
};

export const pressedTargetOf = (
  profileName: string,
  profile:
    | Pick<ResolvedRoleProfile, "roleName" | "accountName" | "accountRef">
    | undefined,
): PressedTarget => {
  const roleName = profile?.roleName ? cut(profile.roleName) : null;
  const accountText = profile?.accountName || profile?.accountRef;
  return {
    profileName: cut(profileName),
    roleName,
    account: accountText ? cut(accountText) : null,
  };
};

export type SignInReason = "first-sign-in" | "not-kept" | "required";

const SIGN_IN_REASONS: readonly SignInReason[] = membersOf<SignInReason>({
  "first-sign-in": true,
  "not-kept": true,
  required: true,
});

const isSignInReason = (value: string): value is SignInReason =>
  (SIGN_IN_REASONS as readonly string[]).includes(value);

export const signInReasonOf = (input: {
  authState: ProviderAuthState;
  signedInBefore: boolean;
}): SignInReason | null => {
  if (input.authState === "not-connected" && !input.signedInBefore)
    return "first-sign-in";
  if (input.authState === "expired") return null;
  if (input.authState === "not-connected") return "not-kept";
  return "required";
};

export interface ApprovalNotice {
  target: PressedTarget;
  reason: SignInReason;
  authorizeUrl: string;
}

export const APPROVAL_NOTICE_PAGE = "approval-notice.html";

const FRAGMENT_KEYS: ReadonlySet<string> = new Set([
  "v",
  "profile",
  "role",
  "account",
  "reason",
  "next",
]);

const REQUIRED_KEYS = ["v", "profile", "reason", "next"] as const;

const NEXT_MAX_LENGTH = 4096;

const isTargetText = (text: string): boolean => {
  const length = [...text].length;
  return length >= 1 && length <= PRESSED_TARGET_MAX_CHARS;
};

const isHttpsUrl = (text: string): boolean => {
  if (text.length > NEXT_MAX_LENGTH) return false;
  try {
    return new URL(text).protocol === "https:";
  } catch {
    return false;
  }
};

export const encodeApprovalNotice = (notice: ApprovalNotice): string | null => {
  const { target } = notice;
  const params = new URLSearchParams();
  params.append("v", "2");
  params.append("profile", target.profileName);
  if (target.roleName !== null) params.append("role", target.roleName);
  if (target.account !== null) params.append("account", target.account);
  params.append("reason", notice.reason);
  params.append("next", notice.authorizeUrl);
  const fragment = params.toString();

  const decoded = decodeApprovalNotice(fragment);
  return decoded !== null &&
    decoded.target.profileName === target.profileName &&
    decoded.target.roleName === target.roleName &&
    decoded.target.account === target.account &&
    decoded.reason === notice.reason &&
    decoded.authorizeUrl === notice.authorizeUrl
    ? fragment
    : null;
};

export const decodeApprovalNotice = (
  fragment: string,
): ApprovalNotice | null => {
  const params = new URLSearchParams(
    fragment.startsWith("#") ? fragment.slice(1) : fragment,
  );

  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!FRAGMENT_KEYS.has(key) || seen.has(key)) return null;
    seen.add(key);
  }
  for (const key of REQUIRED_KEYS) if (params.get(key) === null) return null;

  if (params.get("v") !== "2") return null;

  const profile = params.get("profile") as string;
  const reason = params.get("reason") as string;
  const next = params.get("next") as string;
  const role = params.get("role");
  const account = params.get("account");

  if (!isTargetText(profile)) return null;
  if (role !== null && !isTargetText(role)) return null;
  if (account !== null && !isTargetText(account)) return null;
  if (!isSignInReason(reason)) return null;
  if (!isHttpsUrl(next)) return null;

  return {
    target: { profileName: profile, roleName: role, account },
    reason,
    authorizeUrl: next,
  };
};
