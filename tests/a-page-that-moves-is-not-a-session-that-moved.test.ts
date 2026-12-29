import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSIONS_LIST_URL } from "../src/domain/console-federation";
import {
  needsSessionObservation,
  tabSessionAddress,
  type TabSessionBinding,
} from "../src/domain/session-observation";

// WHAT A CLICK INSIDE THE CONSOLE COSTS.
//
// The Console is a single page application: opening a service, changing a
// region, following a link inside it moves the address bar without loading a
// page, and Chrome reports every one of those as `tabs.onUpdated` with a new
// URL. The tab really is the reader's own Console tab, so no gate about WHOSE
// tab it is can tell those apart from a navigation — and each one ended in a
// read of AWS's session list.
//
// The fix is not a longer cache. The listing's two-second collapse exists to
// fold the several events of ONE navigation together, and a person clicking at
// a human pace clears it every time; widening it would answer "is the answer
// still fresh" when the question is "was anything asked". So the same shape as
// the door before it: a relation, not a clock. A session is identified by its
// address — the account and differentiator AWS writes into the hostname — and
// the service, path and query in front of it belong to the page, not to the
// session.
//
// Both directions again, on purpose. An extension that simply stopped reading
// AWS would pass every "costs nothing" test here, so each one has its opposite
// beside it.

const listeners: Record<string, Array<(...args: unknown[]) => unknown>> = {};
const stores: Record<string, Record<string, unknown>> = {
  local: {},
  session: {},
};

const slot = "https://111111111111-aaaaaaaa.us-east-1.console.aws.amazon.com";
const otherSlot =
  "https://111111111111-bbbbbbbb.us-east-1.console.aws.amazon.com";
const consoleTab = {
  id: 7,
  url: `${slot}/console/home`,
  incognito: false,
  windowId: 1,
};
const plainTab = {
  id: 8,
  url: "https://example.com/inbox",
  incognito: false,
  windowId: 1,
};

const area = (name: string) => ({
  get: async (key?: string | string[] | null) =>
    typeof key === "string"
      ? key in stores[name]!
        ? { [key]: stores[name]![key] }
        : {}
      : { ...stores[name] },
  set: async (items: Record<string, unknown>) => {
    Object.assign(stores[name]!, items);
  },
  remove: async (key: string) => {
    delete stores[name]![key];
  },
  onChanged: { addListener: () => undefined },
});

const event = (name: string) => ({
  addListener: (handler: (...args: unknown[]) => unknown) => {
    (listeners[name] ??= []).push(handler);
  },
  removeListener: () => undefined,
});

let asked: string[] = [];
// Every request that left for AWS. This is the number the reader pays for.
let awsCalls = 0;

const observation = (requestId: string) => ({
  protocolVersion: 1,
  requestId,
  ok: true,
  result: {
    kind: "supported",
    value: {
      adapterVersion: 1,
      observedAt: 1,
      current: {
        slotKey: "console.aws.amazon.com|111111111111-aaaaaaaa",
        identity: {
          accountId: "111111111111",
          accountName: "Sanitized",
          principal: "role: ReadOnly",
        },
        isCurrent: true,
        expiresAt: null,
      },
      otherSessions: [],
      awsReportedSessionCount: 1,
      canAddIdentity: true,
      multiSessionState: "enabled",
      enumerated: false,
      diagnostics: [],
    },
  },
});

const stubChrome = (tabs: (typeof consoleTab)[]): void => {
  Object.defineProperty(globalThis, "addEventListener", {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        onMessage: event("runtime.onMessage"),
        onStartup: event("runtime.onStartup"),
        onUpdateAvailable: event("runtime.onUpdateAvailable"),
        onMessageExternal: event("runtime.onMessageExternal"),
        onInstalled: event("runtime.onInstalled"),
        getURL: (path: string) => `chrome-extension://test/${path}`,
        lastError: undefined,
      },
      storage: {
        local: area("local"),
        session: area("session"),
        sync: area("local"),
        onChanged: { addListener: () => undefined },
      },
      commands: { onCommand: event("commands.onCommand") },
      alarms: {
        onAlarm: event("alarms.onAlarm"),
        create: async () => undefined,
        clear: async () => true,
        getAll: async () => [],
      },
      windows: {
        WINDOW_ID_NONE: -1,
        onFocusChanged: event("windows.onFocusChanged"),
      },
      tabs: {
        onUpdated: event("tabs.onUpdated"),
        onRemoved: event("tabs.onRemoved"),
        onActivated: event("tabs.onActivated"),
        onAttached: event("tabs.onAttached"),
        query: async (filter: { windowId?: number } = {}) =>
          "windowId" in filter ? tabs.slice(0, 1) : tabs,
        get: async (tabId: number) =>
          tabs.find((tab) => tab.id === tabId) ?? consoleTab,
        create: async () => ({ id: 1 }),
        remove: async () => undefined,
        sendMessage: async (
          _tabId: number,
          request: { type: string; requestId: string },
        ) => {
          asked.push(request.type);
          return request.type === "CONSOLE_OBSERVATION_REQUEST"
            ? observation(request.requestId)
            : {
                protocolVersion: 1,
                requestId: request.requestId,
                ok: true,
                appliedRevision: 1,
              };
        },
      },
      permissions: {
        contains: async () => true,
        request: async () => true,
        getAll: async () => ({ origins: [], permissions: [] }),
      },
      action: { openPopup: async () => undefined },
      i18n: { getUILanguage: () => "en" },
    },
  });
};

const stubFetch = (): void => {
  vi.stubGlobal("fetch", async (input: unknown) => {
    if (String(input) === SESSIONS_LIST_URL) awsCalls += 1;
    return new Response(JSON.stringify({ sessions: [] }), { status: 200 });
  });
};

const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 12; turn += 1)
    await new Promise((done) => setTimeout(done, 0));
};

const fire = async (name: string, ...args: unknown[]): Promise<void> => {
  for (const handler of listeners[name] ?? []) await handler(...args);
  await settle();
};

// PAST THE BURST WINDOW. Two reads inside it are collapsed into one by the
// listing source, so a test that clicked quickly would prove only that the
// events landed close together — which is the very thing this change refuses to
// rely on.
const pastTheBurstWindow = (): Promise<unknown> =>
  new Promise((done) => setTimeout(done, 2_100));

const bootWorker = async (tabs = [consoleTab]): Promise<void> => {
  stubChrome(tabs);
  stubFetch();
  await import("../src/background/service-worker");
  await settle();
  asked = [];
  awsCalls = 0;
};

// The tab arriving on its session, so the tests below start from a browser that
// already knows where this tab is — which is the state a reader clicking around
// is always in.
const arriveAt = async (
  tab: typeof consoleTab,
  url = tab.url,
): Promise<void> => {
  await fire(
    "tabs.onUpdated",
    tab.id,
    { status: "complete", url },
    {
      ...tab,
      url,
    },
  );
  await pastTheBurstWindow();
  asked = [];
  awsCalls = 0;
};

beforeEach(() => {
  for (const key of Object.keys(listeners)) delete listeners[key];
  stores.local = {};
  stores.session = {};
  asked = [];
  awsCalls = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const unseen: TabSessionBinding = { was: { kind: "unknown" }, claimed: false };
const on = (url: string): TabSessionBinding => ({
  was: tabSessionAddress(url),
  claimed: false,
});

describe("which session a tab holds, against where the page is", () => {
  it("says nothing changed when the Console navigates itself", () => {
    expect(
      needsSessionObservation(on(`${slot}/ec2/home`), {
        kind: "navigated",
        url: `${slot}/s3/buckets?region=us-east-1#/create`,
      }),
    ).toEqual({ observe: false });
  });

  it("names the reason for each way a session can have moved", () => {
    expect(
      needsSessionObservation(on("https://example.com/"), {
        kind: "navigated",
        url: `${slot}/console/home`,
      }),
    ).toEqual({ observe: true, reason: "entered-a-session" });
    expect(
      needsSessionObservation(on(`${slot}/ec2`), {
        kind: "navigated",
        url: `${otherSlot}/ec2`,
      }),
    ).toEqual({ observe: true, reason: "address-changed" });
    expect(
      needsSessionObservation(on(`${slot}/ec2`), {
        kind: "navigated",
        url: "https://example.com/",
      }),
    ).toEqual({ observe: true, reason: "left-the-console" });
    expect(
      needsSessionObservation(on(`${slot}/ec2`), { kind: "evidence" }),
    ).toEqual({ observe: true, reason: "switch-evidence" });
    expect(
      needsSessionObservation(unseen, {
        kind: "focusReturned",
        url: `${slot}/ec2`,
      }),
    ).toEqual({ observe: true, reason: "reader-arrived" });
  });

  // A CONSOLE URL THIS CANNOT READ AN ADDRESS OUT OF — a host with no
  // differentiator in front of it, which is what AWS answers with when a
  // multi-session browser is sent through its own chooser. The missing label
  // and an unchanged one are the same absence, so the absence must not be read
  // as "still the same session".
  it("observes a Console page whose address it cannot name", () => {
    expect(
      needsSessionObservation(on(`${slot}/ec2`), {
        kind: "navigated",
        url: "https://console.aws.amazon.com/console/home",
      }),
    ).toEqual({ observe: true, reason: "address-changed" });
    expect(
      needsSessionObservation(on(`${slot}/ec2`), {
        kind: "navigated",
        url: undefined,
      }),
    ).toEqual({ observe: true, reason: "address-not-known" });
  });

  // THE ONE EVENT THE ADDRESS TEST MUST NOT SEE. A role switch changes who the
  // session is while the slot it lives in stays exactly where it was, so a gate
  // that compares addresses would throw away the only evidence there is.
  it("lets switch evidence through an address that did not move", () => {
    expect(
      needsSessionObservation(on(`${slot}/ec2`), { kind: "evidence" }),
    ).toEqual({ observe: true, reason: "switch-evidence" });
  });

  // A tab a record still claims that is NOT on a session page. There is no
  // session page to observe and nothing in AWS's list to say anything about it,
  // and refusing here does not touch the claim — see the pair below.
  it("does not read AWS when a claimed tab that holds no session is activated", () => {
    expect(
      needsSessionObservation(
        { was: { kind: "none" }, claimed: true },
        { kind: "activated", url: "https://signin.aws.amazon.com/switchrole" },
      ),
    ).toEqual({ observe: false });
  });
});

describe("what clicking around the Console costs", () => {
  // THE WHOLE POINT. Four clicks, each well past the burst window, all of them
  // inside one session.
  it("asks AWS nothing while the reader moves around inside one session", async () => {
    await bootWorker([consoleTab]);
    await arriveAt(consoleTab);

    for (const path of [
      "/ec2/home?region=us-east-1#Instances:",
      "/s3/buckets",
      "/cloudwatch/home?region=us-east-1#logsV2:log-groups",
      "/iam/home#/roles",
    ]) {
      await fire(
        "tabs.onUpdated",
        consoleTab.id,
        { url: `${slot}${path}` },
        { ...consoleTab, url: `${slot}${path}` },
      );
      await pastTheBurstWindow();
    }

    expect(awsCalls).toBe(0);
    expect(asked).toEqual([]);
  }, 60_000);

  // AND THE OPPOSITE, which is the same tab and the same kind of event.
  it("reads AWS when the tab lands in a different session", async () => {
    await bootWorker([consoleTab]);
    await arriveAt(consoleTab);

    await fire(
      "tabs.onUpdated",
      consoleTab.id,
      { url: `${otherSlot}/ec2` },
      { ...consoleTab, url: `${otherSlot}/ec2` },
    );

    expect(asked).toContain("CONSOLE_OBSERVATION_REQUEST");
    expect(awsCalls).toBeGreaterThan(0);
  }, 60_000);

  it("reads AWS when a tab that held no session reaches the Console", async () => {
    await bootWorker([consoleTab, plainTab]);
    await arriveAt(plainTab);

    await fire(
      "tabs.onUpdated",
      plainTab.id,
      { status: "complete", url: `${slot}/console/home` },
      { ...plainTab, url: `${slot}/console/home` },
    );

    expect(asked).toContain("CONSOLE_OBSERVATION_REQUEST");
    expect(awsCalls).toBeGreaterThan(0);
  }, 60_000);

  // A CONSOLE PAGE WHOSE ADDRESS CANNOT BE READ. Conservative on purpose: the
  // reader may have been sent through the session chooser and come out
  // somewhere else entirely.
  it("reads AWS when the Console URL names no session address", async () => {
    await bootWorker([consoleTab]);
    await arriveAt(consoleTab);

    const chooser = "https://console.aws.amazon.com/console/home";
    await fire(
      "tabs.onUpdated",
      consoleTab.id,
      { url: chooser },
      { ...consoleTab, url: chooser },
    );

    expect(awsCalls).toBeGreaterThan(0);
  }, 60_000);

  // THE PAIR THE HARDENING ABOVE IS ONLY SAFE AS PART OF. Activating a tab that
  // holds no session reads nothing — and the same tab reaching the Console
  // afterwards is still recognised, so nothing was given up by staying quiet.
  it("stays quiet on a tab holding no session, and still notices it arriving", async () => {
    await bootWorker([consoleTab, plainTab]);
    await pastTheBurstWindow();

    await fire("tabs.onActivated", { tabId: plainTab.id });
    expect(awsCalls).toBe(0);
    expect(asked).toEqual([]);

    await fire(
      "tabs.onUpdated",
      plainTab.id,
      { status: "complete", url: `${slot}/console/home` },
      { ...plainTab, url: `${slot}/console/home` },
    );
    expect(asked).toContain("CONSOLE_OBSERVATION_REQUEST");
    expect(awsCalls).toBeGreaterThan(0);
  }, 60_000);

  // 実測 2026-08-24, held from the door before this one: a reader who never
  // leaves the tab they are on activates nothing anywhere, and the window
  // regaining focus is the only place their coming back is visible.
  it("still notices the reader who never leaves the tab they are on", async () => {
    await bootWorker([consoleTab]);

    await fire("windows.onFocusChanged", 1);

    expect(stores.session["session.lastConsoleSlot"]).toBe(
      "console.aws.amazon.com|111111111111-aaaaaaaa",
    );
  }, 60_000);
});
