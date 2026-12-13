import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SESSIONS_LIST_URL } from "../src/domain/console-federation";
import {
  createRecovery,
  TAB_RECOVERY_SCHEMA_VERSION,
  type TabRecoveryState,
} from "../src/domain/lifecycle";
import { extractIdentitySlotKey } from "../src/domain/session";

const listeners: Record<string, Array<(...args: unknown[]) => unknown>> = {};
const stores: Record<string, Record<string, unknown>> = {
  local: {},
  session: {},
};
const writes: Array<{ area: string; keys: string[] }> = [];
const badges = new Map<number, string>();
const badgeCalls: Array<[string, unknown]> = [];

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
    writes.push({ area: name, keys: Object.keys(items) });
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
      action: {
        openPopup: async () => undefined,
        getBadgeText: async (details: { tabId: number }) => {
          badgeCalls.push(["getBadgeText", { tabId: details.tabId }]);
          return badges.get(details.tabId) ?? "";
        },
        setBadgeText: async (details: { tabId: number; text: string }) => {
          badgeCalls.push(["setBadgeText", { ...details }]);
          badges.set(details.tabId, details.text);
        },
        setBadgeBackgroundColor: async (details: {
          tabId: number;
          color: string;
        }) => {
          badgeCalls.push(["setBadgeBackgroundColor", { ...details }]);
        },
        setTitle: async (details: { tabId: number; title: string }) => {
          badgeCalls.push(["setTitle", { ...details }]);
        },
      },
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

const resetRecords = (): void => {
  asked = [];
  awsCalls = 0;
  writes.length = 0;
  badgeCalls.length = 0;
};

const bootWorker = async (
  tabs = [consoleTab],
  prepare: () => Promise<void> = async () => undefined,
): Promise<void> => {
  stubChrome(tabs);
  stubFetch();
  await prepare();
  await import("../src/background/service-worker");
  await settle();
  resetRecords();
  await settle();
  resetRecords();
};

const recoveryFor = (tabId: number) => {
  const key = extractIdentitySlotKey(consoleUrl)!;
  const recovery = createRecovery({
    operationId: "recovery",
    tabId,
    targetProfileName: "working",
    targetIdentitySlotKey: key,
    generationBefore: 2,
    activationEpochBefore: 4,
    returnUrl: consoleUrl,
    capturedAt: Date.now(),
  });
  const tab: TabRecoveryState = {
    schemaVersion: TAB_RECOVERY_SCHEMA_VERSION,
    tabId,
    identitySlotKey: key,
    capturedUrl: consoleUrl,
    capturedAt: recovery.capturedAt,
    expiresAt: recovery.expiresAt,
    expiredAtActivationEpoch: 4,
    restorePending: false,
    lastReloadedActivationEpoch: null,
    lastReloadedAt: null,
    lastExpiredObservationAt: recovery.capturedAt,
  };
  return { schemaVersion: 1, recoveries: [recovery], tabs: [tab] };
};

const recoveryTabIds = (): number[] => {
  const root = stores.session["session.recovery"] as
    | { tabs: Array<{ tabId: number }> }
    | undefined;
  return root?.tabs.map((tab) => tab.tabId) ?? [];
};

beforeEach(() => {
  for (const key of Object.keys(listeners)) delete listeners[key];
  stores.local = {};
  stores.session = {};
  badges.clear();
  resetRecords();
  asked = [];
  awsCalls = 0;
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("a page elsewhere costs nothing", () => {
  it("leaves the badge and the stores alone when an unrelated page finishes loading", async () => {
    await bootWorker([consoleTab, otherTab]);

    await fire("tabs.onUpdated", otherTab.id, { status: "complete" }, otherTab);

    expect(writes).toEqual([]);
    expect(badgeCalls).toEqual([]);
    expect(asked).toEqual([]);
    expect(awsCalls).toBe(0);
  }, 30_000);

  it("does nothing when the reader switches to an unrelated tab", async () => {
    await bootWorker([consoleTab, otherTab]);

    await fire("tabs.onActivated", { tabId: otherTab.id });

    expect(writes).toEqual([]);
    expect(badgeCalls).toEqual([]);
    expect(asked).toEqual([]);
  }, 30_000);

  it("reads the badge but writes no session state when a tab navigates away from AWS", async () => {
    await bootWorker([consoleTab, otherTab]);
    const next = "https://example.com/next";

    await fire(
      "tabs.onUpdated",
      otherTab.id,
      { url: next },
      { ...otherTab, url: next },
    );

    expect(badgeCalls).toEqual([["getBadgeText", { tabId: otherTab.id }]]);
    const keys = writes.flatMap((write) => write.keys);
    expect(keys).not.toContain("session.recovery");
    expect(keys).not.toContain("sessions.snapshot.head");
    expect(keys).not.toContain("sessions.tabLoadedAt");
    expect(asked).toEqual([]);
  }, 30_000);

  it("clears a dead-end badge the tab was showing when it navigates away from AWS", async () => {
    await bootWorker([consoleTab, otherTab]);
    const next = "https://example.com/next";
    badges.set(otherTab.id, "→");

    await fire(
      "tabs.onUpdated",
      otherTab.id,
      { url: next },
      { ...otherTab, url: next },
    );

    expect(badgeCalls).toContainEqual([
      "setBadgeText",
      { tabId: otherTab.id, text: "" },
    ]);
    expect(badgeCalls).toContainEqual([
      "setTitle",
      { tabId: otherTab.id, title: "" },
    ]);
  }, 30_000);

  it("cleans up a Console tab and cancels its renewal when that tab navigates away from AWS", async () => {
    const { SessionLifecycleCoordinator } = await import(
      "../src/application/session-lifecycle-coordinator"
    );
    const { RenewalCoordinator } = await import(
      "../src/application/renewal-coordinator"
    );
    await bootWorker([consoleTab], async () => {
      vi.spyOn(SessionLifecycleCoordinator.prototype, "cleanupTab");
      vi.spyOn(RenewalCoordinator.prototype, "cancelTemporaryTab");
    });
    const cleanupTab = vi.mocked(
      SessionLifecycleCoordinator.prototype.cleanupTab,
    );
    const cancelTemporaryTab = vi.mocked(
      RenewalCoordinator.prototype.cancelTemporaryTab,
    );
    cleanupTab.mockClear();
    cancelTemporaryTab.mockClear();
    const next = "https://example.com/";

    await fire(
      "tabs.onUpdated",
      consoleTab.id,
      { url: next },
      { ...consoleTab, url: next },
    );

    expect(cleanupTab).toHaveBeenCalledWith(consoleTab.id, next);
    expect(cancelTemporaryTab).toHaveBeenCalledWith(
      consoleTab.id,
      "reauth-required",
    );
    expect(badgeCalls[0]).toEqual(["getBadgeText", { tabId: consoleTab.id }]);
  }, 30_000);

  it("still observes the claimed Console tab that left AWS", async () => {
    await bootWorker([consoleTab]);
    const next = "https://example.com/";

    await fire(
      "tabs.onUpdated",
      consoleTab.id,
      { url: next },
      { ...consoleTab, url: next },
    );

    expect(asked).toContain("CONSOLE_OBSERVATION_REQUEST");
  }, 30_000);

  it("writes the recovery state away when a recovering tab leaves AWS", async () => {
    stores.session["session.recovery"] = recoveryFor(consoleTab.id);
    await bootWorker([consoleTab]);
    expect(recoveryTabIds()).toContain(consoleTab.id);
    const next = "https://example.com/";

    await fire(
      "tabs.onUpdated",
      consoleTab.id,
      { url: next },
      { ...consoleTab, url: next },
    );

    expect(recoveryTabIds()).not.toContain(consoleTab.id);
    expect(writes.flatMap((write) => write.keys)).toContain("session.recovery");
  }, 30_000);

  it("clears the badge of a tab whose URL is not yet known", async () => {
    await bootWorker([consoleTab, otherTab]);
    const unknown = { id: 9, incognito: false, windowId: 1 };

    await fire("tabs.onUpdated", unknown.id, { status: "complete" }, unknown);

    expect(badgeCalls).toContainEqual([
      "setBadgeText",
      { tabId: unknown.id, text: "" },
    ]);
    expect(badgeCalls.some(([name]) => name === "getBadgeText")).toBe(false);
  }, 30_000);

  it("decides elsewhere from the URL the change carries, not the stale tab URL", async () => {
    await bootWorker([consoleTab, otherTab]);

    await fire("tabs.onUpdated", otherTab.id, { url: consoleUrl }, otherTab);

    expect(badgeCalls).toContainEqual([
      "setBadgeText",
      { tabId: otherTab.id, text: "" },
    ]);
    expect(badgeCalls.some(([name]) => name === "getBadgeText")).toBe(false);
  }, 30_000);
});
