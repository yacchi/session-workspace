import { CONSOLE_HOME_URL } from "./console-federation";

export const CHOOSER_PLACEHOLDER_HINT = "000000000000";

export interface DeadEnd {
  readonly accountId: string | null;
  readonly destination: string;
}

const ACCOUNT_ID = /^\d{12}$/;
const SLOT_LABEL = /^\d{12}-[a-z0-9]+$/;
const TRANSIENT_PARAMS = new Set([
  "ca-oauth-flow-id",
  "hashArgs",
  "isauthcode",
  "oauthStart",
  "state",
  "code",
]);

const isHostOf = (hostname: string, domain: string): boolean =>
  hostname === domain || hostname.endsWith(`.${domain}`);

const parseHttps = (raw: string, domain: string): URL | null => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (
    url.protocol !== "https:" ||
    url.username !== "" ||
    url.password !== "" ||
    url.port !== "" ||
    !isHostOf(url.hostname, domain)
  ) {
    return null;
  }
  return url;
};

const roleLinkOf = (link: URL): DeadEnd | null => {
  const account = link.searchParams.get("account");
  if (!account || !link.searchParams.get("roleName")) return null;
  return {
    accountId: ACCOUNT_ID.test(account) ? account : null,
    destination: CONSOLE_HOME_URL,
  };
};

export const deadEndOf = (url: string): DeadEnd | null => {
  const signin = parseHttps(url, "signin.aws.amazon.com");
  if (signin === null) return null;

  const path = signin.pathname;
  if (path === "/switchrole") return roleLinkOf(signin);
  const hint = signin.searchParams.get("login_hint");
  const isOauth = path === "/oauth";
  const isSelector =
    path.startsWith("/sessions/selector") &&
    hint !== null &&
    ACCOUNT_ID.test(hint);
  if (!isOauth && !isSelector) return null;

  const redirectRaw = signin.searchParams.get("redirect_uri");
  if (redirectRaw === null) return null;
  const redirect = parseHttps(redirectRaw, "console.aws.amazon.com");
  if (redirect === null) return null;

  const [firstLabel, ...restLabels] = redirect.hostname.split(".");
  if (SLOT_LABEL.test(firstLabel)) return null;
  const droppedAccount = ACCOUNT_ID.test(firstLabel) ? firstLabel : null;
  const host =
    droppedAccount === null ? redirect.hostname : restLabels.join(".");

  let accountId: string | null;
  if (isSelector) {
    accountId = hint === CHOOSER_PLACEHOLDER_HINT ? droppedAccount : hint;
  } else {
    const account = signin.searchParams.get("account");
    accountId =
      account !== null && ACCOUNT_ID.test(account) ? account : droppedAccount;
  }

  const kept = new URLSearchParams();
  for (const [key, value] of redirect.searchParams) {
    if (!TRANSIENT_PARAMS.has(key)) kept.append(key, value);
  }
  const fragment = (redirect.searchParams.get("hashArgs") ?? "").replace(
    /^#/,
    "",
  );

  const destination = new URL(redirect.href);
  destination.hostname = host;
  destination.search = kept.toString();
  destination.hash = fragment === "" ? "" : `#${fragment}`;

  return { accountId, destination: destination.href };
};
