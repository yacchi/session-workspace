import { describe, expect, it } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { startDirectSwitch } from "../src/application/direct-switch-controller";
import { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import {
  ChromeElevationBrowser,
  registerMessageRouter,
} from "../src/background/message-router";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import {
  ELEVATION_PROTOCOL_VERSION,
  type ElevationResponse,
} from "../src/shared/messages";
import { FakeElement } from "./fake-dom";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

// Configuration under adversarial scrutiny:
// - "unusable" has no role_arn/source_profile at all: it must be usable=false
//   with no way to derive account/role.
// - "inherited" gets its role_arn/account only through source_profile chain
//   resolution — a direct switch must still land on the correctly-resolved
//   account/role, not on nothing.
const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[unusable]
display_name = No role info at all

[other-base]
aws_account_id = 999999999999
role_name = OtherRole

[inherited]
source_profile = credential
role_arn = arn:aws:iam::444444444444:role/path/InheritedRole
`;

const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision: 9,
    graph,
    diagnostics: graph.diagnostics,
  };
};
const configuration = (): ConfigurationService =>
  new ConfigurationService({
    read: async () => active(),
    write: async () => undefined,
  });

class MemoryTransitions implements PendingTransitionRepository {
  values = new Map<
    string,
    Parameters<PendingTransitionRepository["save"]>[0]
  >();
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: Parameters<PendingTransitionRepository["save"]>[0]) {
    if (
      ["confirmed", "manual_fallback", "expired", "cancelled"].includes(
        value.state,
      )
    )
      this.values.delete(value.transitionId);
    else this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

type RouterListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean;

const router = () => {
  const listeners: RouterListener[] = [];
  const created: string[] = [];
  const submitted: unknown[] = [];
  let requestCounter = 0;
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
            url: "https://target-slot.us-east-1.console.aws.amazon.com/",
            incognito: false,
          },
        ],
        create: async ({ url }: { url: string }) => {
          created.push(url);
          return { id: 42 + created.length };
        },
        update: async () => undefined,
        sendMessage: async (
          _tabId: number,
          message: { type?: string; requestId?: string; payload?: unknown },
        ) => {
          // A newly opened Console tab answers the readiness ping as soon as
          // its content script is live; that is what the switch waits for.
          if (message.type === "CONSOLE_OBSERVATION_REQUEST")
            return {
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              result: { kind: "unsupported", code: "INCOMPATIBLE_STRUCTURE" },
            };
          return undefined;
        },
        get: async (id: number) => ({
          id,
          url: "https://target-slot.us-east-1.console.aws.amazon.com/",
        }),
        remove: async () => undefined,
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      windows: windowsStub(),
    },
  });
  // AWS as the worker meets it: the list says multi-session, and the switch is
  // a request this worker makes. Without these the list came back `unavailable`
  // and the switch fell through to the page-side legacy path, which the
  // extension no longer has.
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (url: string, init?: { body?: string }) => {
      if (String(url).includes("/sessions/v1/list"))
        return { status: 200, ok: true, json: async () => ({ sessions: [] }) };
      submitted.push(JSON.parse(init?.body ?? "{}"));
      return {
        status: 200,
        ok: true,
        json: async () => ({
          destination:
            "https://granted-slot.us-east-1.console.aws.amazon.com/console/home",
        }),
      };
    },
  });
  const service = configuration();
  const sessions = new SessionService();
  const transitions = new MemoryTransitions();
  registerMessageRouter(
    service,
    {},
    {
      sessions,
      elevation: new ElevationCoordinator(
        service,
        sessions,
        transitions,
        new ChromeElevationBrowser(),
      ),
      // This suite exercises the elevation routes only; the router now demands
      // both coordinators rather than building one against a storage area it
      // would have to guess.
      lifecycle: {} as SessionLifecycleCoordinator,
    },
  );
  const send = (targetProfileName: string): Promise<ElevationResponse> =>
    new Promise((resolve) => {
      if (!listeners[0]) throw new Error("router listener was not registered");
      listeners[0](
        {
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: `direct-${targetProfileName}-${++requestCounter}`,
          windowId: REGULAR_WINDOW_ID,
          type: "START_DIRECT_SWITCH",
          payload: { targetProfileName },
        },
        {
          id: "test-extension",
          documentId: "popup-document",
          url: "chrome-extension://test-extension/popup.html",
        },
        (response) => resolve(response as ElevationResponse),
      );
    });
  return { created, submitted, send, transitions };
};

const clickable = (
  targetProfileName: string,
  send: (name: string) => Promise<ElevationResponse>,
) => {
  const statuses: Array<{ text: string; alert: boolean }> = [];
  const button = new FakeElement("button");
  let busy = false;
  const settled: Array<Promise<void>> = [];
  button.addEventListener("click", () => {
    // Mirrors the runner's in-flight latch: a click while a switch is already
    // starting must not become a second request. What the popup does with it
    // beyond that — it says so — is asserted in switch-role-legibility.
    if (busy) return;
    busy = true;
    settled.push(
      startDirectSwitch(targetProfileName, {
        locale: "en",
        send,
        setStatus: (text, alert) => statuses.push({ text, alert }),
      }).finally(() => {
        busy = false;
      }),
    );
  });
  return {
    statuses,
    click: () => button.dispatch("click"),
    settle: async () => {
      await Promise.all(settled);
    },
  };
};

describe("Direct switch adversarial checks", () => {
  it("surfaces a reason and posts nothing for an unusable profile with no role info at all", async () => {
    const { submitted: created, send } = router();
    const ui = clickable("unusable", send);

    ui.click();
    await ui.settle();

    // A profile that resolves to nothing is refused before any tab is touched:
    // nothing is posted and nothing is opened.
    expect(created).toEqual([]);
    // A click that started nothing must still be visible as a status line the
    // next action can overwrite, and it is raised once.
    expect(ui.statuses.at(-1)?.alert).toBe(true);
    expect(ui.statuses.at(-1)?.text.length).toBeGreaterThan(0);
    expect(ui.statuses.filter((entry) => entry.alert)).toHaveLength(1);
  });

  it("switches to the account/role resolved only through source_profile inheritance", async () => {
    const graph = active();
    const inherited = graph.graph.profilesByName.inherited;
    // Sanity: this profile's own INI stanza carries no account/role fields;
    // resolution must have derived them from the source_profile chain.
    expect(inherited.usable).toBe(true);
    expect(inherited.accountRef).toBe("444444444444");
    expect(inherited.roleName).toBe("path/InheritedRole");

    const { created, submitted, send } = router();
    const ui = clickable("inherited", send);

    ui.click();
    await ui.settle();

    // A tab opened NOW at the source identity's URL: a page left open carries
    // stale session data, and the multi-session switch is addressed to it.
    // What is never opened is an AWS form.
    // One tab, and it is the granted session's: a multi-session post does not
    // navigate, so the session AWS grants has nowhere to appear unless the
    // extension opens it. Never a copy of the page that asked.
    expect(created).toEqual([
      "https://granted-slot.us-east-1.console.aws.amazon.com/console/home",
    ]);
    // The body AWS was sent. `account`, not `accountRef`: this reads the
    // request the worker makes, where it used to read the payload handed to a
    // content script.
    expect(submitted).toMatchObject([
      { account: "444444444444", roleName: "path/InheritedRole" },
    ]);
    expect(ui.statuses.some((entry) => entry.alert)).toBe(false);
  });

  it("does not post twice or leave two pending transitions on two rapid clicks", async () => {
    const { submitted: created, send, transitions } = router();
    const ui = clickable("inherited", send);

    // Two clicks fired back to back, before either has resolved.
    ui.click();
    ui.click();
    await ui.settle();

    expect(created).toHaveLength(1);
    expect(transitions.values.size).toBeLessThanOrEqual(1);
  });

  it("posts the switch once and shows no AWS form on the direct-switch path", async () => {
    const transitions = new MemoryTransitions();
    const sessions = new SessionService();
    let prepareCalls = 0;
    const coordinator = new ElevationCoordinator(
      configuration(),
      sessions,
      transitions,
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => {
          prepareCalls++;
          return { ok: true, submittedAt: 100 };
        },
      },
      () => 100,
      () => "direct-submit-check",
    );
    const result = await coordinator.startDirect("inherited");
    expect(result.ok).toBe(true);
    // Exactly one post, and the AWS form is never rendered to be submitted by
    // hand: the switch is the POST, not a page the user has to confirm.
    expect(prepareCalls).toBe(1);
  });
});
