import { CONSOLE_ENHANCEMENTS } from "../domain/console-enhancements";
import {
  MAX_ORGANIZATION_DOCUMENT_BYTES,
  ORGANIZATION_DOCUMENT_VERSION,
  ORGANIZATION_SETTING_KEYS,
  parseOrganizationDocument,
  type OrganizationDocumentParse,
  type OrganizationSettingKey,
} from "../domain/organization-document";
import type { SetupLink } from "../domain/setup-link-page";
import {
  SiteBridgeRepository,
  type ShareState,
  type SitePage,
} from "../infrastructure/site-bridge-repository";
import { localOnlyArea } from "../infrastructure/storage-areas";
import { extensionPageOf } from "../shared/organization-messages";
import {
  validateSiteBridgePageRequest,
  type SiteBridgePageReply,
  type SiteBridgePageRequest,
} from "../shared/site-bridge-messages";
import {
  isSiteBridgeMessage,
  openSetupPage,
  SETUP_LINK_ORIGIN,
} from "./setup-link-messages";

const SITE_BRIDGE_PATH = "/session-workspace/setup/";

const SITE_BRIDGE_OPS = [
  "hello",
  "settings.request",
  "settings.result",
  "preview.open",
] as const;
type SiteBridgeOp = (typeof SITE_BRIDGE_OPS)[number];

type DocumentRefusal = Extract<
  OrganizationDocumentParse,
  { ok: false }
>["code"];
const DOCUMENT_REFUSALS = {
  DOCUMENT_TOO_LARGE: "DOCUMENT_TOO_LARGE",
  DOCUMENT_MALFORMED: "DOCUMENT_INVALID",
  DOCUMENT_NEWER: "DOCUMENT_NEWER",
} as const satisfies Record<DocumentRefusal, string>;

export type SiteBridgeReply =
  | {
      ok: true;
      version: string;
      ops: readonly SiteBridgeOp[];
      document: {
        version: number;
        settings: readonly OrganizationSettingKey[];
        consoleEnhancements: readonly string[];
        maxBytes: number;
      };
    }
  | { ok: true; ticket: string }
  | ({ ok: true } & ShareState)
  | { ok: true }
  | { ok: false; code: "UNSUPPORTED"; ops: readonly SiteBridgeOp[] }
  | {
      ok: false;
      code:
        | "INVALID"
        | "GONE"
        | "FAILED"
        | (typeof DOCUMENT_REFUSALS)[DocumentRefusal];
    };

export interface SiteBridgeDeps {
  version: string;
  repository: SiteBridgeRepository;
  openPage(tab: chrome.tabs.Tab, link: SetupLink): Promise<unknown>;
}

type SiteBridgeSender = chrome.runtime.MessageSender & {
  tab: chrome.tabs.Tab & { id: number };
  documentId: string;
};

export const isSiteBridgeSender = (
  sender: chrome.runtime.MessageSender,
): sender is SiteBridgeSender => {
  if (
    sender.id !== undefined ||
    typeof sender.tab?.id !== "number" ||
    sender.frameId !== 0 ||
    typeof sender.documentId !== "string" ||
    typeof sender.url !== "string"
  )
    return false;
  try {
    const url = new URL(sender.url);
    return (
      url.origin === SETUP_LINK_ORIGIN &&
      url.pathname.startsWith(SITE_BRIDGE_PATH)
    );
  } catch {
    return false;
  }
};

const isSupportedOp = (op: string): op is SiteBridgeOp =>
  (SITE_BRIDGE_OPS as readonly string[]).includes(op);

const answerOp = async (
  op: SiteBridgeOp,
  message: Record<string, unknown>,
  sender: SiteBridgeSender,
  deps: SiteBridgeDeps,
): Promise<SiteBridgeReply> => {
  const page: SitePage = {
    tabId: sender.tab.id,
    documentId: sender.documentId,
  };
  switch (op) {
    case "hello":
      return {
        ok: true,
        version: deps.version,
        ops: SITE_BRIDGE_OPS,
        document: {
          version: ORGANIZATION_DOCUMENT_VERSION,
          settings: ORGANIZATION_SETTING_KEYS,
          consoleEnhancements: CONSOLE_ENHANCEMENTS,
          maxBytes: MAX_ORGANIZATION_DOCUMENT_BYTES,
        },
      };
    case "settings.request": {
      const ticket = await deps.repository.openShare(page);
      await deps.openPage(sender.tab, { kind: "share", payload: ticket });
      return { ok: true, ticket };
    }
    case "settings.result": {
      if (typeof message.ticket !== "string")
        return { ok: false, code: "INVALID" };
      const state = await deps.repository.collectShare(message.ticket, page);
      return state === null
        ? { ok: false, code: "GONE" }
        : { ok: true, ...state };
    }
    case "preview.open": {
      if (typeof message.document !== "string")
        return { ok: false, code: "INVALID" };
      const parsed = parseOrganizationDocument(message.document);
      if (!parsed.ok)
        return { ok: false, code: DOCUMENT_REFUSALS[parsed.code] };
      const id = await deps.repository.storeDraft(message.document);
      await deps.openPage(sender.tab, { kind: "preview", payload: id });
      return { ok: true };
    }
  }
};

export const answerSiteBridge = async (
  message: Record<string, unknown>,
  sender: SiteBridgeSender,
  deps: SiteBridgeDeps,
): Promise<SiteBridgeReply> => {
  const { op } = message;
  if (typeof op !== "string") return { ok: false, code: "INVALID" };
  if (!isSupportedOp(op))
    return { ok: false, code: "UNSUPPORTED", ops: SITE_BRIDGE_OPS };
  try {
    return await answerOp(op, message, sender, deps);
  } catch {
    return { ok: false, code: "FAILED" };
  }
};

export const answerSiteBridgePage = async (
  request: SiteBridgePageRequest,
  sender: chrome.runtime.MessageSender,
  repository: SiteBridgeRepository,
): Promise<SiteBridgePageReply> => {
  if (extensionPageOf(sender) !== "options") return { ok: false };
  try {
    switch (request.type) {
      case "SITE_BRIDGE_SHARE_CHECK":
        return { ok: await repository.isSharePending(request.ticket) };
      case "SITE_BRIDGE_SHARE_APPROVE":
        return {
          ok:
            parseOrganizationDocument(request.document).ok &&
            (await repository.answerShare(request.ticket, {
              status: "approved",
              document: request.document,
            })),
        };
      case "SITE_BRIDGE_SHARE_DECLINE":
        return {
          ok: await repository.answerShare(request.ticket, {
            status: "declined",
          }),
        };
      case "SITE_BRIDGE_DRAFT_TAKE": {
        const document = await repository.takeDraft(request.id);
        return document === null ? { ok: false } : { ok: true, document };
      }
    }
  } catch {
    return { ok: false };
  }
};

export const registerSiteBridge = (): void => {
  const repository = new SiteBridgeRepository(
    localOnlyArea(chrome.storage.session),
  );
  chrome.runtime.onMessageExternal.addListener(
    (message, sender, sendResponse) => {
      if (!isSiteBridgeMessage(message) || !isSiteBridgeSender(sender))
        return false;
      void answerSiteBridge(message, sender, {
        version: chrome.runtime.getManifest().version,
        repository,
        openPage: openSetupPage,
      }).then(sendResponse);
      return true;
    },
  );
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const request = validateSiteBridgePageRequest(message);
    if (request === null) return false;
    void answerSiteBridgePage(request, sender, repository).then(sendResponse);
    return true;
  });
};
