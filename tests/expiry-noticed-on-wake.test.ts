import { describe, expect, it } from "vitest";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { committedRecords } from "./session-snapshot-surfaces";

// WAKING UP IS ENOUGH TO NOTICE that a session ended, which is the whole of the
// fix this file guards. No tab event, no page, no dialog: the machine slept
// through the expiry and woke with the same tab still on screen, so nothing
// navigated and nothing was activated. The worker was built again for whatever
// reason came next, and by the time anything reads the record it says `expired`.
//
// Built the way the browser builds it — through `service-worker.ts` — because
// the sweep's placement in the reconcile chain is the thing being tested, and no
// unit test reaches that line. Its own file rather than an addition to
// `wiring-service-worker.test.ts`: each worker import keeps reconciling in the
// background after its test ends, and two of them sharing one fake store means
// the later test reads what the earlier one was still writing.

const stores: Record<string, Record<string, unknown>> = {
  local: {},
  session: {},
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

const event = () => ({
  addListener: () => undefined,
  removeListener: () => undefined,
});

const sent: Array<{ tabId: number; type: unknown }> = [];
const consoleTab = {
  id: 7,
  url: "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2",
};

const stubChrome = (tabs: Array<{ id: number; url: string }> = []): void => {
  Object.defineProperty(globalThis, "addEventListener", {
    configurable: true,
    value: () => undefined,
  });
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        onMessage: event(),
        onStartup: event(),
        onInstalled: event(),
        getURL: (path: string) => `chrome-extension://test/${path}`,
        // The worker asks the manifest which release it is, to stamp the head
        // the first commit writes. Absent here, every commit threw.
        getManifest: () => ({ version: "0.1.0" }),
        lastError: undefined,
      },
      storage: {
        local: area("local"),
        session: area("session"),
        sync: area("local"),
        onChanged: { addListener: () => undefined },
      },
      idle: {
        onStateChanged: event(),
        setDetectionInterval: () => undefined,
      },
      commands: { onCommand: event() },
      alarms: {
        onAlarm: event(),
        create: async () => undefined,
        clear: async () => true,
        getAll: async () => [],
      },
      tabs: {
        onUpdated: event(),
        onRemoved: event(),
        onActivated: event(),
        onAttached: event(),
        query: async () => tabs.map((tab) => ({ ...tab, incognito: false })),
        get: async (tabId: number) => {
          const found = tabs.find((tab) => tab.id === tabId);
          if (!found) throw new Error("NO_TAB");
          return found;
        },
        create: async () => ({ id: 1 }),
        remove: async () => undefined,
        sendMessage: async (tabId: number, message: { type: unknown }) => {
          sent.push({ tabId, type: message.type });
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

// THE WORLD THE WAY BACK IS TAKEN IN. The offer is made only where a press
// would be taken, and an issued session is taken by issuing its profile again,
// which needs that profile usable under the active configuration. Nothing else
// is needed: no source, no switch.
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

// A stored session, as the registry holds one. Written straight into the store
// the worker reads on the way up: the case under test is one where the record
// was already there when the worker woke.
const storedSession = (expiresAt: number, tabIds: number[] = []) => ({
  schemaVersion: 5,
  records: [
    {
      identitySlotKey: "console.aws.amazon.com|222222222222-slot",
      originalProvenance: "unknown",
      generation: 1,
      activationEpoch: 1,
      identity: {
        accountId: "222222222222",
        accountName: "example-alias",
        principal:
          "arn:aws:sts::222222222222:assumed-role/ReadOnlyAccess/example",
      },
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

// READ OFF THE COMMITTED SURFACE, not off `sessions.registry`: that key is
// frozen at the cutover the first commit performs, so after it the status in it
// is the status the record had when the worker started.
const storedStatus = (): string | undefined =>
  committedRecords(stores.local!)?.[0]?.status;

const settle = async (until: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 200 && !until(); attempt++)
    await new Promise((done) => setTimeout(done, 0));
};

// ONE TEST, ONE WORKER. A worker keeps reconciling after the test that imported
// it returns, and it writes the whole registry when it does — so a second import
// in the same file would race the first one's writes over the same fake store.
// Which side of the clock comparison the sweep reads is settled where it belongs,
// in `expiry-passes-unobserved.test.ts`, against the function itself.
describe("a session that ran out while the worker was not running", () => {
  it("ends it, and offers the way back on the page still showing it", async () => {
    stubChrome([consoleTab]);
    stores.local["configuration.active"] = activeConfiguration;
    stores.local["sessions.registry"] = storedSession(Date.now() - 60_000, [
      consoleTab.id,
    ]);

    await import("../src/background/service-worker");
    await settle(
      () =>
        storedStatus() === "expired" &&
        sent.some((item) => item.type === "SHOW_CONSOLE_RESUME_PROMPT"),
    );

    expect(storedStatus()).toBe("expired");
    expect(sent).toContainEqual({
      tabId: consoleTab.id,
      type: "SHOW_CONSOLE_RESUME_PROMPT",
    });
  }, 30_000);
});
