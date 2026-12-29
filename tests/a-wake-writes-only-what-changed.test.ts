import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveConfiguration } from "../src/domain/configuration";
import { SESSIONS_LIST_URL } from "../src/domain/console-federation";
import { parseIni } from "../src/domain/ini";
import { SESSION_EXPIRY_ALARM } from "../src/domain/session";
import { SESSION_SNAPSHOT_COMMIT_CODE } from "../src/infrastructure/session-registry-repository";
import {
  SNAPSHOT_HEAD_KEY,
  SNAPSHOT_SLOT_KEYS,
  type SessionSnapshotHead,
} from "../src/infrastructure/session-snapshot-plane";
import { committedRecords } from "./session-snapshot-surfaces";

type AreaName = "local" | "session";
type Tab = { id: number; url: string; incognito: boolean; windowId: number };
type Pages = { observation: "supported" | "silent"; expired: boolean };
type Handler = (...args: unknown[]) => unknown;
type Listeners = Record<string, Handler[]>;

const SLOT = "console.aws.amazon.com|222222222222-slot";
const DIAGNOSTICS = "configuration.provider.diagnostics";
const RECOVERY = "session.recovery";
const SNAPSHOT_KEYS: string[] = [
  SNAPSHOT_HEAD_KEY,
  SNAPSHOT_SLOT_KEYS.a,
  SNAPSHOT_SLOT_KEYS.b,
];
const PATHS: Record<number, string> = {
  7: "ec2",
  8: "s3",
  9: "iam",
  10: "lambda",
};
const IDENTITY = {
  accountId: "222222222222",
  accountName: "example-alias",
  principal: "arn:aws:sts::222222222222:assumed-role/ReadOnlyAccess/example",
};

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[example-admin]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/ReadOnlyAccess
`;
const graph = resolveConfiguration(parseIni(rawIni));
const activeConfiguration = {
  schemaVersion: 1,
  rawIni,
  revision: 1,
  graph,
  diagnostics: graph.diagnostics,
};

const storedSession = (expiresAt: number, tabIds: number[]) => ({
  schemaVersion: 5,
  records: [
    {
      identitySlotKey: SLOT,
      originalProvenance: "unknown",
      generation: 1,
      activationEpoch: 1,
      identity: IDENTITY,
      matchedProfileName: "example-admin",
      matchConfidence: "confirmed",
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialOrigin: "issue",
      transitionId: null,
      tabIds,
      firstObservedAt: expiresAt - 3_600_000,
      lastObservedAt: expiresAt - 60_000,
      lastRefreshedAt: null,
      lastDeactivatedAt: null,
      confirmedAssumedAt: expiresAt - 3_600_000,
      expiresAt,
      expirationSource: "exact",
      status: "active",
    },
  ],
});

const stores: Record<AreaName, Record<string, unknown>> = {
  local: {},
  session: {},
};
let writes: Array<{ boot: number; area: AreaName; keys: string[] }> = [];
let alarmCalls: Array<{ boot: number; op: "create" | "clear"; name: string }> =
  [];
let asked: Array<{
  boot: number;
  tabId: number;
  type: string;
  requestId: string;
}> = [];
let boot = 0;
let listeners: Listeners = {};
let expiresAt = 0;

const area = (name: AreaName, bootNo: number) => ({
  get: async (key?: string | string[] | null) =>
    typeof key === "string"
      ? key in stores[name]
        ? { [key]: stores[name][key] }
        : {}
      : { ...stores[name] },
  set: async (items: Record<string, unknown>) => {
    writes.push({ boot: bootNo, area: name, keys: Object.keys(items) });
    Object.assign(stores[name], items);
  },
  remove: async (key: string) => {
    delete stores[name][key];
  },
  onChanged: { addListener: () => undefined },
});

const observation = (requestId: string) => ({
  protocolVersion: 1,
  requestId,
  ok: true,
  result: {
    kind: "supported",
    value: {
      adapterVersion: 1,
      observedAt: Date.now(),
      current: {
        slotKey: SLOT,
        identity: IDENTITY,
        isCurrent: true,
        expiresAt,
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

const answer = (
  request: { type: string; requestId: string },
  pages: Pages,
): unknown => {
  if (request.type === "CONSOLE_OBSERVATION_REQUEST")
    return pages.observation === "supported"
      ? observation(request.requestId)
      : undefined;
  if (request.type === "OBSERVE_EXPIRED_STATE")
    return pages.expired
      ? {
          protocolVersion: 1,
          requestId: request.requestId,
          ok: true,
          result: {
            kind: "expired",
            observedAt: Date.now(),
            identitySlotKey: SLOT,
            cause: "expired",
          },
        }
      : {
          protocolVersion: 1,
          requestId: request.requestId,
          ok: true,
          result: { kind: "not_expired" },
        };
  return {
    protocolVersion: 1,
    requestId: request.requestId,
    ok: true,
    appliedRevision: 1,
  };
};

const tabsOf = (ids: number[]): Tab[] =>
  ids.map((id) => ({
    id,
    url: `https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/${PATHS[id]}`,
    incognito: false,
    windowId: 1,
  }));

const stubChrome = (tabs: Tab[], pages: Pages): number => {
  boot += 1;
  const bootNo = boot;
  const bootListeners: Listeners = {};
  listeners = bootListeners;
  const event = (name: string) => ({
    addListener: (handler: Handler) => {
      (bootListeners[name] ??= []).push(handler);
    },
    removeListener: () => undefined,
  });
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
        getManifest: () => ({ version: "0.1.0" }),
        lastError: undefined,
      },
      storage: {
        local: area("local", bootNo),
        session: area("session", bootNo),
        sync: area("local", bootNo),
        onChanged: { addListener: () => undefined },
      },
      commands: { onCommand: event("commands.onCommand") },
      alarms: {
        onAlarm: event("alarms.onAlarm"),
        create: async (name: string) => {
          alarmCalls.push({ boot: bootNo, op: "create", name });
        },
        clear: async (name: string) => {
          alarmCalls.push({ boot: bootNo, op: "clear", name });
          return true;
        },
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
        get: async (tabId: number) => {
          const found = tabs.find((tab) => tab.id === tabId);
          if (!found) throw new Error("NO_TAB");
          return found;
        },
        create: async () => ({ id: 1 }),
        remove: async () => undefined,
        sendMessage: async (
          tabId: number,
          request: { type: string; requestId: string },
        ) => {
          asked.push({
            boot: bootNo,
            tabId,
            type: request.type,
            requestId: request.requestId,
          });
          return answer(request, pages);
        },
      },
      permissions: {
        contains: async () => true,
        request: async () => true,
        getAll: async () => ({ origins: [], permissions: [] }),
      },
      action: {
        openPopup: async () => undefined,
        setBadgeText: async () => undefined,
        setTitle: async () => undefined,
        setBadgeBackgroundColor: async () => undefined,
        getBadgeText: async () => "",
      },
      scripting: { executeScript: async () => [] },
      declarativeNetRequest: { updateDynamicRules: async () => undefined },
      i18n: { getUILanguage: () => "en" },
    },
  });
  return bootNo;
};

const stubFetch = (): void => {
  vi.stubGlobal(
    "fetch",
    async (input: unknown) =>
      new Response(
        JSON.stringify(
          String(input) === SESSIONS_LIST_URL ? { sessions: [] } : {},
        ),
        { status: 200 },
      ),
  );
};

const activity = (): number => writes.length + alarmCalls.length + asked.length;

const settleQuiet = async (): Promise<void> => {
  let last = activity();
  let quiet = 0;
  for (let turn = 0; turn < 3000 && quiet < 100; turn += 1) {
    await new Promise((done) => setTimeout(done, 0));
    const now = activity();
    quiet = now === last ? quiet + 1 : 0;
    last = now;
  }
};

const bootWorker = async (
  ids: number[],
  pages: Pages,
): Promise<{ boot: number; start: number }> => {
  vi.resetModules();
  const bootNo = stubChrome(tabsOf(ids), pages);
  stubFetch();
  const start = writes.length;
  await import("../src/background/service-worker");
  await settleQuiet();
  for (const handler of listeners["runtime.onStartup"] ?? []) await handler();
  await settleQuiet();
  return { boot: bootNo, start };
};

const writesOf = (b: number) => writes.filter((w) => w.boot === b);
const leftovers = (start: number, b: number) =>
  writes.slice(start).filter((w) => w.boot !== b);
const expiryAlarms = (b: number) =>
  alarmCalls.filter((c) => c.boot === b && c.name === SESSION_EXPIRY_ALARM);
const head = () =>
  stores.local[SNAPSHOT_HEAD_KEY] as SessionSnapshotHead | undefined;
const record = () => committedRecords(stores.local)?.[0];
const commitEvents = () =>
  ((stores.session[DIAGNOSTICS] ?? []) as Array<{ code?: unknown }>).filter(
    (event) => event.code === SESSION_SNAPSHOT_COMMIT_CODE,
  );
const touchesSnapshot = (b: number): boolean =>
  writesOf(b).some((w) => w.keys.some((key) => SNAPSHOT_KEYS.includes(key)));

const SAME_PAGES: Pages = { observation: "supported", expired: false };

beforeEach(() => {
  stores.local = {};
  stores.session = {};
  writes = [];
  alarmCalls = [];
  asked = [];
  boot = 0;
  listeners = {};
  expiresAt = Date.now() + 3_600_000;
  stores.local["configuration.active"] = activeConfiguration;
  stores.local["sessions.registry"] = storedSession(expiresAt, [7, 8, 9]);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("what a worker boot writes", () => {
  it("a boot that finds nothing new commits nothing and reconciles once", async () => {
    const first = await bootWorker([7, 8, 9], SAME_PAGES);
    expect(expiryAlarms(first.boot)).toHaveLength(1);
    expect(record()?.status).toBe("active");
    expect(record()?.matchedProfileName).toBe("example-admin");
    expect(record()?.matchConfidence).toBe("confirmed");
    expect([...(record()?.tabIds ?? [])].sort((a, b) => a - b)).toEqual([
      7, 8, 9,
    ]);
    const g = head()!.generation;

    delete stores.session[DIAGNOSTICS];
    const second = await bootWorker([9, 7, 8], SAME_PAGES);
    expect(leftovers(second.start, second.boot)).toEqual([]);
    expect(expiryAlarms(second.boot)).toHaveLength(1);
    expect(head()!.generation).toBe(g);
    expect(touchesSnapshot(second.boot)).toBe(false);
    expect(writesOf(second.boot).some((w) => w.keys.includes(RECOVERY))).toBe(
      false,
    );
    expect(commitEvents()).toEqual([]);
  }, 30_000);

  it("a boot after one more Console tab opened commits exactly once", async () => {
    await bootWorker([7, 8, 9], SAME_PAGES);
    const g = head()!.generation;

    const second = await bootWorker([7, 8, 9, 10], SAME_PAGES);
    expect(leftovers(second.start, second.boot)).toEqual([]);
    expect(expiryAlarms(second.boot)).toHaveLength(1);
    expect(head()!.generation).toBe(g + 1);
    expect([...(record()?.tabIds ?? [])].sort((a, b) => a - b)).toEqual([
      7, 8, 9, 10,
    ]);
  }, 30_000);

  it("AWS's expired dialog on several tabs is one commit, and seeing it again is none", async () => {
    const silent: Pages = { observation: "silent", expired: false };
    await bootWorker([7, 8, 9], silent);
    expect(record()?.status).toBe("active");
    const g = head()!.generation;

    const second = await bootWorker([7, 8, 9], {
      observation: "silent",
      expired: true,
    });
    expect(leftovers(second.start, second.boot)).toEqual([]);
    const asking = asked
      .filter(
        (a) => a.boot === second.boot && a.type === "OBSERVE_EXPIRED_STATE",
      )
      .map((a) => a.tabId);
    expect(asking).toEqual(expect.arrayContaining([7, 8, 9]));
    expect(record()?.status).toBe("expired");
    expect(record()?.expirationSource).toBe("visible-expired");
    expect(head()!.generation).toBe(g + 1);

    delete stores.session[DIAGNOSTICS];
    const third = await bootWorker([7, 8, 9], {
      observation: "silent",
      expired: true,
    });
    expect(leftovers(third.start, third.boot)).toEqual([]);
    expect(head()!.generation).toBe(g + 1);
    expect(touchesSnapshot(third.boot)).toBe(false);
    expect(commitEvents()).toEqual([]);
    expect(record()?.status).toBe("expired");
  }, 30_000);
});
