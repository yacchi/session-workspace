import { describe, expect, it } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import {
  ChromeElevationBrowser,
  registerMessageRouter,
} from "../src/background/message-router";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type { PendingTransition } from "../src/domain/transition";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import {
  ELEVATION_PROTOCOL_VERSION,
  SESSION_WORKSPACE_PROTOCOL_VERSION,
} from "../src/shared/messages";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

// The wiring the service worker actually builds: a real ChromeElevationBrowser
// told how to issue, handed to a real ElevationCoordinator, driven by a real
// START_DIRECT_SWITCH through the real router.
//
// Every part of this was read out of the shipped bundle and still did not fire
// in a live browser, so it is asserted here instead of reasoned about. Its own
// file because `registerMessageRouter` may be called once per module instance.

const INI = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/path/WorkingRole
`;

class MemoryTransitions implements PendingTransitionRepository {
  private readonly values = new Map<string, PendingTransition>();
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: PendingTransition) {
    this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

const configuration = (): ConfigurationService => {
  const active: ActiveConfiguration = {
    schemaVersion: 1,
    revision: 1,
    rawIni: INI,
    graph: resolveConfiguration(parseIni(INI)),
    diagnostics: [],
  };
  return {
    getActive: async () => active,
  } as unknown as ConfigurationService;
};

type RouterListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean;

describe("Whether the issuing strategy is reached at all", () => {
  it("is consulted before the Console switch, through the real wiring", async () => {
    const listeners: RouterListener[] = [];
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          onMessage: {
            addListener: (listener: RouterListener) => listeners.push(listener),
          },
        },
        tabs: {
          query: async () => [],
          create: async () => ({ id: 42 }),
          update: async () => undefined,
          get: async () => ({ id: 42, url: "https://console.aws.amazon.com/" }),
          sendMessage: async () => undefined,
        },
        storage: {
          local: { get: async () => ({}), set: async () => undefined },
          session: { get: async () => ({}), set: async () => undefined },
        },
        windows: windowsStub(),
      },
    });

    const service = configuration();
    const sessions = new SessionService();
    const browser = new ChromeElevationBrowser();
    const consulted: string[] = [];
    browser.enableSessionIssuing({
      issuer: async () => {
        consulted.push("issuer");
        return { kind: "unready" };
      },
      base: { read: async () => null, write: async () => undefined },
    });
    registerMessageRouter(
      service,
      {},
      {
        sessions,
        elevation: new ElevationCoordinator(
          service,
          sessions,
          new MemoryTransitions(),
          browser,
        ),
        lifecycle: {} as SessionLifecycleCoordinator,
      },
    );

    // The switch itself is left to hang: this asserts only that the strategy
    // was asked, which happens before anything the browser would answer.
    listeners[0](
      {
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "direct-issue-probe",
        windowId: REGULAR_WINDOW_ID,
        type: "START_DIRECT_SWITCH",
        payload: { targetProfileName: "working" },
      },
      {
        id: "test-extension",
        documentId: "popup-document",
        url: "chrome-extension://test-extension/popup.html",
      } as never,
      () => {},
    );
    for (let attempt = 0; attempt < 50 && consulted.length === 0; attempt += 1)
      await new Promise((done) => setTimeout(done, 20));

    // If the strategy is consulted at all, it is consulted from here.
    expect(consulted).toEqual(["issuer"]);
  });

  // THE SLOT THE READER AGREED TO GIVE UP HAS TO REACH THE COORDINATOR.
  //
  // Everything else about the move was written, tested and green while this one
  // call site kept dropping the field on the floor: the popup asked, the reader
  // answered, and the background switched as though they had said "add". Found
  // by running it, not by the suite — which is why the wiring gets its own test
  // and not just the parts either side of it.
  it("passes the slot the reader gave up through to the coordinator", async () => {
    const seen: (string | null)[] = [];
    const listeners: RouterListener[] = [];
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          onMessage: {
            addListener: (listener: RouterListener) => listeners.push(listener),
          },
        },
        tabs: {
          query: async () => [],
          create: async () => ({ id: 42 }),
          update: async () => undefined,
          get: async () => ({ id: 42, url: "https://console.aws.amazon.com/" }),
          sendMessage: async () => undefined,
        },
        storage: {
          local: { get: async () => ({}), set: async () => undefined },
          session: { get: async () => ({}), set: async () => undefined },
        },
        windows: windowsStub(),
      },
    });

    registerMessageRouter(
      configuration(),
      {},
      {
        sessions: new SessionService(),
        elevation: {
          startDirect: async (
            _target: string,
            replaceSlotKey: string | null = null,
          ) => {
            seen.push(replaceSlotKey);
            return { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" as const };
          },
        } as never,
        lifecycle: {} as SessionLifecycleCoordinator,
      },
    );

    let probe = 0;
    const send = (payload: Record<string, unknown>): void => {
      probe += 1;
      listeners[0](
        {
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: `direct-replace-probe-${probe}`,
          windowId: REGULAR_WINDOW_ID,
          type: "START_DIRECT_SWITCH",
          payload,
        },
        {
          id: "test-extension",
          documentId: "popup-document",
          url: "chrome-extension://test-extension/popup.html",
        } as never,
        () => {},
      );
    };

    send({
      targetProfileName: "working",
      replaceSlotKey: "console.aws.amazon.com|222222222222-old",
    });
    send({ targetProfileName: "working" });
    for (let attempt = 0; attempt < 50 && seen.length < 2; attempt += 1)
      await new Promise((done) => setTimeout(done, 20));

    expect(seen).toEqual([
      "console.aws.amazon.com|222222222222-old",
      // An ordinary switch gives up nothing, and must not be told that it does.
      null,
    ]);
  });
});

// WHAT THE READER ALLOWS, SURVIVING A REFRESH.
//
// Every coordination pass tells the Console pages which switches are on. A pass
// that does not know sends the DEFAULTS, and the defaults are not "leave it
// alone" — they are somebody else's answer. Measured on real hardware
// 2026-08-05: the reconcile path passed the reader's settings and three
// handlers here passed nothing, so every popup refresh put the Console back.
// The symptom was a rule that had been verified working, quietly doing nothing
// again an hour later.
describe("Which console switches a message-driven refresh distributes", () => {
  it("is the reader's own, not the defaults", async () => {
    const listeners: RouterListener[] = [];
    const sent: unknown[] = [];
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          onMessage: {
            addListener: (listener: RouterListener) => listeners.push(listener),
          },
        },
        tabs: {
          query: async () => [
            {
              id: 7,
              url: "https://111111111111-abcdefgh.console.aws.amazon.com/",
              incognito: false,
            },
          ],
          create: async () => ({ id: 42 }),
          update: async () => undefined,
          get: async () => ({
            id: 7,
            url: "https://111111111111-abcdefgh.console.aws.amazon.com/",
          }),
          // Only the decoration message: an observation request goes to the
          // same tab first, and counting both would hide which one carried the
          // switches.
          sendMessage: async (
            _id: number,
            message: { type?: string; payload?: unknown },
          ) => {
            if (message.type === "APPLY_SESSION_LABELS")
              sent.push(message.payload);
            return { protocolVersion: 1, ok: true };
          },
        },
        storage: {
          local: { get: async () => ({}), set: async () => undefined },
          session: { get: async () => ({}), set: async () => undefined },
        },
        windows: windowsStub(),
      },
    });

    // Every switch OPPOSITE to its default, so a default sent in its place is
    // unmistakable rather than a coincidence.
    const chosen = {
      headerTint: false,
      quietSignOut: false,
      japaneseMenuFit: true,
      tabGrouping: true,
      sessionChooserNames: false,
      askBeforeSoleSession: true,
      signedOutDialogGuard: false,
      resumePrompt: false,
    };
    registerMessageRouter(
      configuration(),
      {},
      {
        sessions: new SessionService(),
        elevation: {} as never,
        lifecycle: {} as SessionLifecycleCoordinator,
        consoleEnhancements: async () => chosen,
      },
    );

    listeners[0](
      {
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "refresh-probe",
        windowId: REGULAR_WINDOW_ID,
        type: "REFRESH_SESSION_WORKSPACE",
        payload: {},
      },
      {
        id: "test-extension",
        documentId: "popup-document",
        url: "chrome-extension://test-extension/popup.html",
      } as never,
      () => {},
    );
    for (let attempt = 0; attempt < 50 && sent.length === 0; attempt += 1)
      await new Promise((done) => setTimeout(done, 20));

    expect(sent).toHaveLength(1);
    expect((sent[0] as { enhancements: unknown }).enhancements).toEqual(chosen);
  });
});
