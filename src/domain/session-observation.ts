import {
  consoleSessionKey,
  isConsoleUrl,
  type IdentitySlotKey,
} from "./session";

const SIGNIN_DOMAIN = "signin.aws.amazon.com";

export const isAwsTabUrl = (url: string): boolean => {
  if (isConsoleUrl(url)) return true;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (
    parsed.protocol !== "https:" ||
    parsed.username ||
    parsed.password ||
    parsed.port
  )
    return false;
  const host = parsed.hostname.toLowerCase();
  return host === SIGNIN_DOMAIN || host.endsWith(`.${SIGNIN_DOMAIN}`);
};

export type TabSessionAddress =
  | { readonly kind: "unknown" }
  | { readonly kind: "none" }
  | { readonly kind: "session"; readonly key: IdentitySlotKey };

export const tabSessionAddress = (
  url: string | undefined,
): TabSessionAddress => {
  if (typeof url !== "string") return { kind: "unknown" };
  const key = consoleSessionKey(url);
  return key === null ? { kind: "none" } : { kind: "session", key };
};

export type TabSessionBinding = {
  readonly was: TabSessionAddress;
  readonly claimed: boolean;
};

export type SessionObservationEvent =
  | { readonly kind: "navigated"; readonly url: string | undefined }
  | { readonly kind: "activated"; readonly url: string | undefined }
  | { readonly kind: "focusReturned"; readonly url: string | undefined }
  | { readonly kind: "evidence" };

export type SessionObservationReason =
  | "entered-a-session"
  | "address-changed"
  | "left-the-console"
  | "switch-evidence"
  | "reader-arrived"
  | "address-not-known";

export type SessionObservationVerdict =
  | { readonly observe: true; readonly reason: SessionObservationReason }
  | { readonly observe: false };

const because = (reason: SessionObservationReason): SessionObservationVerdict =>
  ({ observe: true, reason }) as const;
const nothingChanged: SessionObservationVerdict = { observe: false } as const;

export const needsSessionObservation = (
  binding: TabSessionBinding,
  event: SessionObservationEvent,
): SessionObservationVerdict => {
  if (event.kind === "evidence") return because("switch-evidence");
  const now = tabSessionAddress(event.url);
  if (now.kind === "unknown") return because("address-not-known");
  if (event.kind === "activated" || event.kind === "focusReturned")
    return now.kind === "session" ? because("reader-arrived") : nothingChanged;
  if (now.kind === "none")
    return binding.claimed || binding.was.kind === "session"
      ? because("left-the-console")
      : nothingChanged;
  if (binding.was.kind !== "session") return because("entered-a-session");
  return binding.was.key === now.key
    ? nothingChanged
    : because("address-changed");
};
