import { hasExactKeys, keysOf } from "../domain/exact-keys";
import { parseSetupCode } from "../domain/setup-code";
import { setupLinkPage, type SetupLink } from "../domain/setup-link-page";

export const SETUP_LINK_ORIGIN = "https://yacchi.github.io";
export const SETUP_LINK_PATHNAMES: readonly string[] = [
  "/session-workspace/setup/",
  "/session-workspace/setup/index.html",
];
export const SETUP_LINK_CODE_MAX_LENGTH = 16384;

const HELLO_KEYS = keysOf<{ type: string }>({ type: "required" });
const OPEN_KEYS = keysOf<{ type: string; code: string }>({
  type: "required",
  code: "required",
});

export type SetupLinkReply =
  | { ok: true; version: string }
  | { ok: true }
  | { ok: false; code: "SETUP_LINK_INVALID" | "SETUP_LINK_NEWER" };

export interface SetupLinkDeps {
  version: string;
  openSetup(tab: chrome.tabs.Tab, payload: string): void;
  openCheck(tab: chrome.tabs.Tab, payload: string): void;
}

const INVALID: SetupLinkReply = { ok: false, code: "SETUP_LINK_INVALID" };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

export const isSiteBridgeMessage = (
  message: unknown,
): message is Record<string, unknown> & { type: "SITE_BRIDGE" } =>
  isRecord(message) && message.type === "SITE_BRIDGE";

export const isSetupLinkSender = (
  sender: chrome.runtime.MessageSender,
): sender is chrome.runtime.MessageSender & { tab: chrome.tabs.Tab } => {
  if (sender.tab === undefined || sender.id !== undefined) return false;
  if (typeof sender.url !== "string") return false;
  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    return false;
  }
  return (
    url.origin === SETUP_LINK_ORIGIN &&
    SETUP_LINK_PATHNAMES.includes(url.pathname)
  );
};

export const answerSetupLink = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  deps: SetupLinkDeps,
): SetupLinkReply | null => {
  if (!isSetupLinkSender(sender)) return null;
  if (!isRecord(message)) return INVALID;
  if (message.type === "SETUP_LINK_HELLO" && hasExactKeys(message, HELLO_KEYS))
    return { ok: true, version: deps.version };
  if (
    (message.type === "SETUP_LINK_OPEN" ||
      message.type === "SETUP_LINK_CHECK") &&
    hasExactKeys(message, OPEN_KEYS)
  ) {
    const { code } = message;
    if (typeof code !== "string" || code.length > SETUP_LINK_CODE_MAX_LENGTH)
      return INVALID;
    const parsed = parseSetupCode(code);
    if (!parsed.ok) return { ok: false, code: parsed.code };
    if (message.type === "SETUP_LINK_CHECK")
      deps.openCheck(sender.tab, parsed.payload);
    else deps.openSetup(sender.tab, parsed.payload);
    return { ok: true };
  }
  return INVALID;
};

export const openSetupPage = (
  tab: chrome.tabs.Tab,
  link: SetupLink,
): Promise<chrome.tabs.Tab> =>
  chrome.tabs.create({
    url: chrome.runtime.getURL(setupLinkPage(link)),
    windowId: tab.windowId,
    index: tab.index + 1,
    openerTabId: tab.id,
  });

export const registerSetupLinkListener = (): void => {
  chrome.runtime.onMessageExternal.addListener(
    (message, sender, sendResponse) => {
      if (isSiteBridgeMessage(message)) return false;
      const reply = answerSetupLink(message, sender, {
        version: chrome.runtime.getManifest().version,
        openSetup: (tab, payload) => {
          void openSetupPage(tab, { kind: "setup", payload });
        },
        openCheck: (tab, payload) => {
          void openSetupPage(tab, { kind: "check", payload });
        },
      });
      if (reply === null) return false;
      sendResponse(reply);
      return false;
    },
  );
};
