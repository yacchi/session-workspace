import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSIONS_LIST_URL } from "../src/domain/console-federation";
import { KEEP_WARM_INTERVAL_MS } from "../src/background/keep-warm";

// WHAT THE EXTENSION SPENDS WHEN NOBODY IS USING IT.
//
// Every tab event in the browser used to end in a reconcile, and a reconcile
// messages a Console page and reads AWS's session list. `onActivated` fires for
// every tab in every window, `onUpdated` for every page that finishes loading —
// so a reader moving between their mail and a ticket woke the service worker
// and spent a round trip to AWS per switch, per load, for pages that hold no
// session. Battery, and a share of AWS's own rate limit, on nothing.
//
// The two directions are held together here on purpose: an implementation that
// simply stops working would pass every "costs nothing" test in this file, so
// each one has its opposite next to it.

const listeners: Record<string, Array<(...args: unknown[]) => unknown>> = {};
const LAST_CONSOLE_SLOT = "session.lastConsoleSlot";
const stores: Record<string, Record<string, unknown>> = {
  local: {},
  session: {},
};

// The Console tab that is open the whole time. Its presence is what made the
// old cost possible: with a Console tab open, ANY tab event was answered by
// asking that page and then asking AWS.
const consoleUrl =
  "https://opaque-a.us-east-1.console.aws.amazon.com/console/home";
const consoleTab = { id: 7, url: consoleUrl, incognito: false, windowId: 1 };
const otherTab = {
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
    writes += 1;
    Object.assign(stores[name]!, items);
  },
  remove: async (key: string) => {
    writes += 1;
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

// Every message the worker sent into a page, so "did it ask the Console
// anything" is answerable without a browser.
let asked: string[] = [];
// Every request that left for AWS. This is the number the reader pays for.
let awsCalls = 0;
let idleState: chrome.idle.IdleState = "idle";
let pings = 0;
let writes = 0;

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
        slotKey: "console.aws.amazon.com|opaque-a",
        identity: {
          accountId: "123456789012",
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
        onInstalled: event("runtime.onInstalled"),
        getURL: (path: string) => `chrome-extension://test/${path}`,
        getPlatformInfo: async () => {
          pings += 1;
          return { os: "mac", arch: "arm64", nacl_arch: "arm64" };
        },
        lastError: undefined,
      },
      storage: {
        local: area("local"),
        session: area("session"),
        sync: area("local"),
        onChanged: { addListener: () => undefined },
      },
      idle: {
        onStateChanged: event("idle.onStateChanged"),
        queryState: async () => idleState,
        setDetectionInterval: () => undefined,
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

// The worker answers events before its own work finishes — that is deliberate,
// so a tab never waits on it. Let the chains it started settle before counting.
const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 12; turn += 1)
    await new Promise((done) => setTimeout(done, 0));
};

const fire = async (name: string, ...args: unknown[]): Promise<void> => {
  for (const handler of listeners[name] ?? []) await handler(...args);
  await settle();
};

const bootWorker = async (tabs = [consoleTab]): Promise<void> => {
  stubChrome(tabs);
  stubFetch();
  await import("../src/background/service-worker");
  await settle();
  // What the boot itself spent is not what this file is about.
  asked = [];
  awsCalls = 0;
  pings = 0;
  writes = 0;
  delete stores.session[LAST_CONSOLE_SLOT];
};

// WHERE THE READER WAS LAST SEEN, written by the presence funnel and by nothing
// else. It is how this file asks "was the arrival noticed" without reaching into
// the coordinators the funnel drives.
const noticedSlot = (): unknown => stores.session[LAST_CONSOLE_SLOT];

beforeEach(() => {
  for (const key of Object.keys(listeners)) delete listeners[key];
  stores.local = {};
  stores.session = {};
  asked = [];
  awsCalls = 0;
  idleState = "idle";
  pings = 0;
  writes = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("what an idle browser costs", () => {
  // TEN MINUTES OF NOTHING HAPPENING.
  //
  // Not "few requests" — none. There is no poll anywhere in the worker, and
  // this is what says so: no timer that comes due spends anything.
  it("reads nothing from AWS while nobody touches anything", async () => {
    await bootWorker();

    vi.useFakeTimers();
    await vi.advanceTimersByTimeAsync(10 * 60 * 1_000);
    vi.useRealTimers();
    await settle();

    expect(awsCalls).toBe(0);
    expect(asked).toEqual([]);
  }, 30_000);

  // SWITCHING TO A TAB THAT HOLDS NO SESSION.
  //
  // The Console tab is still open — that is the point. Before, its being open
  // was enough to make every activation anywhere cost a round trip.
  it("asks AWS nothing when the reader switches to an unrelated tab", async () => {
    await bootWorker([consoleTab, otherTab]);
    // Past the burst window, so a read really would leave for AWS. Without this
    // the boot's own answer would still be in hand and the count would prove
    // only that two events landed close together.
    await new Promise((done) => setTimeout(done, 2_100));

    await fire("tabs.onActivated", { tabId: otherTab.id });

    expect(awsCalls).toBe(0);
    expect(asked).toEqual([]);
    // Nor was it counted as the reader arriving at a session.
    expect(noticedSlot()).toBeUndefined();
  }, 30_000);

  // AND A PAGE THAT IS NOT OURS FINISHING ITS LOAD, which is nearly every page
  // load in the browser.
  it("asks AWS nothing when an unrelated page finishes loading", async () => {
    await bootWorker([consoleTab, otherTab]);

    await fire(
      "tabs.onUpdated",
      otherTab.id,
      { status: "complete", url: otherTab.url },
      otherTab,
    );

    expect(awsCalls).toBe(0);
    expect(asked).toEqual([]);
  }, 30_000);

  // THE OPPOSITE DIRECTION, without which every test above is passed by an
  // extension that does nothing at all.
  it("still asks the Console page and AWS when the reader switches to it", async () => {
    await bootWorker([consoleTab, otherTab]);
    // Past the burst window, which exists to collapse the several events of one
    // navigation and would otherwise answer this from the boot's own read.
    await new Promise((done) => setTimeout(done, 2_100));

    await fire("tabs.onActivated", { tabId: consoleTab.id });

    expect(asked).toContain("CONSOLE_OBSERVATION_REQUEST");
    expect(awsCalls).toBeGreaterThan(0);
    expect(noticedSlot()).toBe("console.aws.amazon.com|opaque-a");
  }, 30_000);

  // AND NAVIGATING THE CONSOLE ITSELF.
  it("still reconciles when the Console tab itself navigates", async () => {
    await bootWorker([consoleTab, otherTab]);
    await new Promise((done) => setTimeout(done, 2_100));

    await fire(
      "tabs.onUpdated",
      consoleTab.id,
      { status: "complete", url: consoleUrl },
      consoleTab,
    );

    expect(asked).toContain("CONSOLE_OBSERVATION_REQUEST");
    expect(awsCalls).toBeGreaterThan(0);
  }, 30_000);

  // 実測 2026-08-24 の回帰. A reader who leaves one Console tab in front and
  // works in another window activates NOTHING — no tab changes anywhere — and
  // used to be told nothing when the session under them ran out. The window
  // regaining focus is that reader arriving, and it must still reach the
  // presence funnel now that the activation listener refuses unrelated tabs.
  it("notices the reader who never leaves the tab they are on", async () => {
    await bootWorker([consoleTab]);

    await fire("windows.onFocusChanged", 1);

    expect(noticedSlot()).toBe("console.aws.amazon.com|opaque-a");
  }, 30_000);
});

describe("keeping the worker warm while the browser is in use", () => {
  it("pings the worker once per interval while the browser is active, and spends nothing else", async () => {
    idleState = "active";
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    await bootWorker();

    await vi.advanceTimersByTimeAsync(KEEP_WARM_INTERVAL_MS);
    expect(pings).toBe(1);
    await vi.advanceTimersByTimeAsync(2 * KEEP_WARM_INTERVAL_MS);
    expect(pings).toBe(3);

    await settle();
    expect(writes).toBe(0);
    expect(asked).toEqual([]);
    expect(awsCalls).toBe(0);
  }, 30_000);

  it("does not keep the worker warm when it starts while the browser is idle", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    await bootWorker();

    await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
    expect(pings).toBe(0);
  }, 30_000);

  it("stops when the browser goes idle or locks and resumes when it is active again", async () => {
    idleState = "active";
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    await bootWorker();

    await fire("idle.onStateChanged", "idle");
    pings = 0;
    await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
    expect(pings).toBe(0);

    await fire("idle.onStateChanged", "active");
    await vi.advanceTimersByTimeAsync(KEEP_WARM_INTERVAL_MS);
    expect(pings).toBe(1);

    await fire("idle.onStateChanged", "locked");
    pings = 0;
    await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
    expect(pings).toBe(0);

    await fire("idle.onStateChanged", "active");
    await vi.advanceTimersByTimeAsync(2 * KEEP_WARM_INTERVAL_MS);
    expect(pings).toBe(2);
  }, 30_000);
});
