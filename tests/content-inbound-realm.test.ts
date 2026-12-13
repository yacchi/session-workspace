import { afterEach, describe, expect, it } from "vitest";

import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import type { RenewalCoordinator } from "../src/application/renewal-coordinator";
import { legacySlotSourceRef } from "../src/domain/session";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import type {
  ConsoleResumeRequest,
  ContentFailureRequest,
  SessionChooserDeadEndRequest,
  SessionChooserNamesRequest,
  SessionChooserOpenPopupRequest,
  SwitchRoleContentDiagnosticRequest,
  SwitchRoleSubmitEvidenceRequest,
} from "../src/shared/messages";
import type { AuthorizeAutomaticRenewalRequest } from "../src/shared/renewal-messages";
import { windowsStub } from "./verified-windows";

// WHAT A PAGE MAY TELL THE EXTENSION, AND FROM WHICH JAR.
//
// Every message below is EVIDENCE — which slot a Console tab holds, that a
// switch form was filled and by which source, that a renewal may be submitted,
// what the chooser page is showing, what threw inside a script. All of it lands
// in a store the worker only ever reads back through the REGULAR jar, so
// evidence taken from a private window writes one realm's facts into the
// other's record. Nothing downstream can undo that once it is written.
//
// Three of these were fixed one at a time. The rest were not, and a gate that
// holds for three kinds and not for the other three is a gate that has not been
// stated — so the kinds come from a union here, and a new one cannot be added
// without a row.
//
// The union is written in this file rather than beside the types: the renewal
// message lives in `renewal-messages`, which already imports `messages`, and
// naming both from either one would close a cycle.
type ContentInboundRequest =
  | AuthorizeAutomaticRenewalRequest
  | ConsoleResumeRequest
  | ContentFailureRequest
  | SessionChooserDeadEndRequest
  | SessionChooserNamesRequest
  | SessionChooserOpenPopupRequest
  | SwitchRoleContentDiagnosticRequest
  | SwitchRoleSubmitEvidenceRequest;

const EXTENSION_ID = "test-extension";
const SLOT = "console.aws.amazon.com|222222222222-old";
const CONSOLE_URL =
  "https://222222222222-old.us-east-1.console.aws.amazon.com/ec2";
const SIGNIN_URL =
  "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=WorkingRole";
const CHOOSER_URL = "https://signin.aws.amazon.com/sessions/limit";
const TAB_ID = 7;
const WINDOW_ID = 3;

const authorization = {
  protocolVersion: 2 as const,
  operationId: "operation",
  requestId: "authorization",
  issuedAt: 1_000,
  expiresAt: 61_000,
  configurationRevision: 1,
  profileName: "target",
  sourceInstance: legacySlotSourceRef("console.aws.amazon.com|source"),
  target: {
    identitySlotKey: "console.aws.amazon.com|target",
    activationEpoch: 1,
  },
  generation: 1,
  formTabId: 99,
  signinUrl: SIGNIN_URL,
  expectedAccountRef: "222222222222",
  roleName: "WorkingRole",
};

// THE TABLE. One row per kind: the page it can honestly come from, the payload
// it carries, and the thing the router reaches when it accepts it.
//
// `pageUrl` is the whole of what makes a sender the right sender apart from the
// realm, so the incognito and unnamed cases below differ from the accepted one
// in exactly one field — which is what makes them about the realm and nothing
// else.
type Row = {
  pageUrl: string;
  payload: unknown;
  reaches: string;
};
const table: { [K in ContentInboundRequest["type"]]: Row } = {
  AUTHORIZE_AUTOMATIC_RENEWAL: {
    pageUrl: SIGNIN_URL,
    payload: { authorization },
    reaches: "renewal.authorize",
  },
  START_CONSOLE_RESUME: {
    pageUrl: CONSOLE_URL,
    payload: { identitySlotKey: SLOT },
    reaches: "lifecycle.resumeFromConsolePress",
  },
  CONTENT_SCRIPT_FAILED: {
    pageUrl: CONSOLE_URL,
    payload: { where: "console-observer", category: "unknown" },
    reaches: "runtime.onContentFailure",
  },
  SESSION_CHOOSER_NAMES: {
    pageUrl: CHOOSER_URL,
    payload: { slots: ["222222222222-old"] },
    reaches: "runtime.nameSessions",
  },
  SESSION_CHOOSER_DEAD_END: {
    pageUrl: CHOOSER_URL,
    payload: { accountId: "222222222222" },
    reaches: "runtime.consoleEnhancements",
  },
  SESSION_CHOOSER_OPEN_POPUP: {
    pageUrl: CHOOSER_URL,
    payload: {},
    reaches: "action.openPopup",
  },
  SWITCH_ROLE_CONTENT_DIAGNOSTIC: {
    pageUrl: SIGNIN_URL,
    payload: {
      transitionId: "transition-1",
      code: "SWITCH_ROLE_CONTENT_REFUSED",
      failureCode: null,
      field: null,
      formFound: false,
    },
    reaches: "elevation.recordFormDiagnostic",
  },
  SWITCH_ROLE_SUBMIT_EVIDENCE: {
    pageUrl: SIGNIN_URL,
    payload: {
      transitionId: "transition-1",
      valid: true,
      sourceIdentitySlotKey: null,
      failureCode: null,
    },
    reaches: "lifecycle.recordManualSubmitEvidence",
  },
};
const kinds = Object.keys(table) as ContentInboundRequest["type"][];

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const listeners: Listener[] = [];
const reached: string[] = [];
const mark = <T>(name: string, value: T): T => {
  reached.push(name);
  return value;
};

const register = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        onMessage: {
          addListener: (listener: Listener) => listeners.push(listener),
        },
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      tabs: { query: async () => [], sendMessage: async () => undefined },
      windows: windowsStub(),
      action: {
        openPopup: async () => mark("action.openPopup", undefined),
      },
    },
  });
  registerMessageRouter(
    new ConfigurationService({
      read: async () => null,
      write: async () => undefined,
    } as never),
    {},
    {
      sessions: new SessionService(),
      elevation: {
        recordFormDiagnostic: async () =>
          mark("elevation.recordFormDiagnostic", undefined),
      } as unknown as ElevationCoordinator,
      lifecycle: {
        resumeFromConsolePress: async () =>
          mark("lifecycle.resumeFromConsolePress", { state: "resumed" }),
        recordManualSubmitEvidence: async () =>
          mark("lifecycle.recordManualSubmitEvidence", true),
        locale: async () => "en",
      } as unknown as SessionLifecycleCoordinator,
      renewal: {
        authorizeAutomaticSubmission: async () =>
          mark("renewal.authorize", { ok: true, submittedAt: 1 }),
      } as unknown as RenewalCoordinator,
      onContentFailure: () => mark("runtime.onContentFailure", undefined),
      nameSessions: async () => mark("runtime.nameSessions", []),
      consoleEnhancements: async () =>
        mark("runtime.consoleEnhancements", DEFAULT_CONSOLE_ENHANCEMENTS),
    },
  );
};

const ask = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> =>
  new Promise((resolve) => {
    const listener = listeners[0];
    if (!listener) throw new Error("the router registered no listener");
    if (!listener(message, sender, resolve)) resolve(undefined);
  });

const message = (type: ContentInboundRequest["type"]) => ({
  protocolVersion: 1,
  requestId: `req-${type}`,
  type,
  payload: table[type].payload,
});

// The sender Chrome builds for a content script, with the one field this is
// about left to the caller. `tab.incognito` is the browser's own answer and the
// only thing here a page cannot write.
const from = (
  pageUrl: string,
  incognito: boolean | undefined,
): chrome.runtime.MessageSender =>
  ({
    id: EXTENSION_ID,
    url: pageUrl,
    tab: {
      id: TAB_ID,
      url: pageUrl,
      windowId: WINDOW_ID,
      ...(incognito === undefined ? {} : { incognito }),
    },
  }) as chrome.runtime.MessageSender;

afterEach(() => {
  listeners.length = 0;
  reached.length = 0;
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("what a content script may report, and from which realm", () => {
  for (const type of kinds)
    it(`takes ${type} from a normal tab`, async () => {
      register();

      await ask(message(type), from(table[type].pageUrl, false));

      expect(reached).toEqual([table[type].reaches]);
    });

  // The same page, in the other jar. Nothing the worker holds was observed
  // there, so nothing it is told from there is about a session it has.
  for (const type of kinds)
    it(`refuses ${type} from a private tab`, async () => {
      register();

      await ask(message(type), from(table[type].pageUrl, true));

      expect(reached).toEqual([]);
    });

  // A tab that did not say which jar it is in — gone by the time the message
  // was delivered, or a shape that answers without the field. Not knowing is
  // not evidence of the regular realm.
  for (const type of kinds)
    it(`refuses ${type} from a tab that named no realm`, async () => {
      register();

      await ask(message(type), from(table[type].pageUrl, undefined));

      expect(reached).toEqual([]);
    });

  it("withholds the dead-end band when no profile has the account", async () => {
    register();

    const answer = await ask(
      message("SESSION_CHOOSER_DEAD_END"),
      from(CHOOSER_URL, false),
    );

    expect(answer).toMatchObject({ ok: true, available: false });
  });

  it("opens no popup for a chooser tab that names no window", async () => {
    register();
    const sender = {
      id: EXTENSION_ID,
      url: CHOOSER_URL,
      tab: { id: TAB_ID, url: CHOOSER_URL, incognito: false },
    } as chrome.runtime.MessageSender;

    const answer = await ask(message("SESSION_CHOOSER_OPEN_POPUP"), sender);

    expect(answer).toMatchObject({ ok: false });
    expect(reached).toEqual([]);
  });
});
