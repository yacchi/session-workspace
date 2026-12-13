import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import { ConfigurationService } from "../src/application/configuration-service";
import {
  SessionLifecycleCoordinator,
  type LifecycleBrowser,
} from "../src/application/session-lifecycle-coordinator";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import { registerMessageRouter } from "../src/background/message-router";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
} from "../src/domain/session";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { lifecycleCopy } from "../src/application/lifecycle-view-controller";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

// THE ROW'S SIGN-OUT, THROUGH THE REAL POPUP AND THE REAL ROUTER.
//
// The popup test with a scripted answer passed while the real popup failed:
// whatever the fake said, the click was "sent". Here the answers come from the
// worker's own router and coordinator, so a token the worker would not honour
// is a failed test.

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key?: string): Promise<Record<string, unknown>> {
    if (key === undefined) return structuredClone(this.value);
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
  async remove(): Promise<void> {}
}

class OpenedBrowser implements LifecycleBrowser {
  dialogs = 0;
  async openSignOutDialog() {
    this.dialogs += 1;
    return { tabId: 7, verifiedAt: 1_000 };
  }
  async openOfficialRoleLink() {
    return null;
  }
  async prepareManualReentry() {
    return false;
  }
  async submitExactRecovery() {
    return null;
  }
  async observeFreshSessionSnapshot() {
    return null;
  }
  async tabUrl() {
    return null;
  }
  async captureTabUrls() {
    return new Map<number, string>();
  }
  async observeExpired() {
    return null;
  }
  async reloadTab() {
    return false;
  }
  async focusTab() {}
  async openConfirmedRecoveryPath() {
    return null;
  }
  async openMultiSessionEnablement() {
    return null;
  }
  async reissue() {
    return { ok: false as const, code: "ISSUE_DECLINED" as const };
  }
}

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const EXTENSION_ID = "test-extension";
const rawIni = "[working]\naws_account_id = 222222222222\nrole_name = Role\n";
const urlOf = (name: string): string =>
  `https://${name}.us-east-1.console.aws.amazon.com/`;
const sourceKey = extractIdentitySlotKey(urlOf("source-slot"))!;
const slotKey = extractIdentitySlotKey(urlOf("target-slot"))!;

afterEach(() => {
  removeFakeDocument();
  vi.resetModules();
});

// How long the worker takes to ANSWER each kind of message, by type. A worker
// that is still starting answers the popup's startup reads late, which is what
// lets a click land while they are still in flight.
type AnswerDelays = Partial<Record<string, number>>;

const boot = async (delays: AnswerDelays) => {
  installFakeDocument();
  const main = new FakeElement("main");

  const activeGraph = resolveConfiguration(parseIni(rawIni));
  const active = {
    schemaVersion: 1,
    rawIni,
    revision: 4,
    graph: activeGraph,
    diagnostics: activeGraph.diagnostics,
  };
  const configuration = new ConfigurationService({
    read: async () => {
      return structuredClone(active) as never;
    },
    write: async () => undefined,
  });
  const sessions = new SessionService(new SessionReconciler());
  const graph = resolveConfiguration(parseIni(rawIni));
  const snapshot: AwsSessionSnapshot = {
    adapterVersion: 1,
    observedAt: 100,
    current: {
      slotKey: sourceKey,
      identity: {
        accountId: "111111111111",
        accountName: null,
        principal: "arn:aws:iam::111111111111:role/Main",
      },
      isCurrent: true,
      expiresAt: null,
    },
    otherSessions: [
      {
        slotKey,
        identity: {
          accountId: "222222222222",
          accountName: null,
          principal: "arn:aws:iam::222222222222:role/Role",
        },
        isCurrent: false,
        expiresAt: null,
      },
    ],
    awsReportedSessionCount: 2,
    canAddIdentity: true,
    multiSessionState: "enabled",
    enumerated: true,
    diagnostics: [],
  };
  sessions.observe(
    snapshot,
    [
      { id: 1, url: urlOf("source-slot") },
      { id: 2, url: urlOf("target-slot") },
    ],
    Object.values(graph.profilesByName),
    4,
  );
  const record = sessions
    .records()
    .find((candidate) => candidate.identitySlotKey === slotKey) as
    | AwsSessionRecord
    | undefined;
  record!.matchedProfileName = "working";
  record!.matchConfidence = "confirmed";
  record!.originalProvenance = "managed_role";

  const local = new MemoryArea();
  const browser = new OpenedBrowser();
  let sequence = 0;
  const lifecycle = new SessionLifecycleCoordinator(
    configuration,
    sessions,
    new ChromeStorageLifecycleRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    new ChromeStorageRecoveryRepository(
      new MemoryArea() as unknown as chrome.storage.StorageArea,
    ),
    new ChromeStorageLifecycleActionRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    new ChromeStorageUiSettingsRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    browser,
    () => 1_000,
    () => `token-${++sequence}`,
  );

  const listeners: Listener[] = [];
  const sent: Array<{ type?: string; payload?: unknown }> = [];
  const answers: Array<{ type?: string; ok?: unknown; sections?: unknown }> =
    [];
  const popupSender = {
    id: EXTENSION_ID,
    url: `chrome-extension://${EXTENSION_ID}/popup.html`,
  } as chrome.runtime.MessageSender;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
        sendMessage: (
          message: { type?: string; payload?: unknown },
          // The popup's token warm-up sends without waiting for an answer.
          reply?: (response: unknown) => void,
        ) => {
          sent.push({ type: message.type, payload: message.payload });
          const respond = (response: unknown): void => {
            const deliver = (): void => {
              answers.push({
                type: message.type,
                ...(response as object),
              });
              reply?.(response);
            };
            const late = delays[message.type ?? ""] ?? 0;
            if (late > 0) setTimeout(deliver, late);
            else deliver();
          };
          const handled = listeners[0](message, popupSender, respond);
          if (!handled) respond(undefined);
        },
        onMessage: {
          addListener: (listener: Listener) => listeners.push(listener),
        },
      },
      storage: {
        local: {
          get: async (key?: unknown) =>
            key === "settings.ui"
              ? { "settings.ui": { ...DEFAULT_UI_SETTINGS } }
              : {},
          set: async () => undefined,
          remove: async () => undefined,
          onChanged: { addListener: () => undefined },
        },
        session: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
        },
        sync: { get: async () => ({}), set: async () => undefined },
        onChanged: { addListener: () => undefined },
      },
      tabs: {
        query: async () => [],
        create: async () => ({ id: 1 }),
      },
      windows: {
        get: async (id: number) => {
          return windowsStub().get(id);
        },
        getCurrent: async () => ({ id: REGULAR_WINDOW_ID, incognito: false }),
      },
      permissions: { contains: async () => true },
      i18n: { getUILanguage: () => "en" },
    },
  });
  registerMessageRouter(
    configuration,
    {},
    {
      sessions,
      elevation: {
        recordFormDiagnostic: async () => undefined,
        options: async () => [],
      } as unknown as ElevationCoordinator,
      lifecycle,
    },
  );
  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => main;
  surface.body = new FakeElement("body");

  await import("../src/popup");
  const walk = (node: FakeElement, into: FakeElement[] = []) => {
    into.push(node);
    node.children.forEach((child) => walk(child, into));
    return into;
  };
  const iconOf = () =>
    walk(main).find((node) => node.className === "session-sign-out");
  return { main, walk, iconOf, sent, answers, browser };
};

const waitFor = async (done: () => boolean, ticks = 300): Promise<void> => {
  for (let tick = 0; tick < ticks && !done(); tick++)
    await new Promise((resolve) => setTimeout(resolve, 10));
};

describe("a row's sign-out icon, against the worker that answers it", () => {
  it("reaches the worker as the slot's sign-out and is not refused", async () => {
    const { main, walk, iconOf, sent, answers, browser } = await boot({});
    await waitFor(() => iconOf() !== undefined);
    const icon = iconOf();
    expect(icon).toBeDefined();
    sent.length = 0;
    answers.length = 0;

    icon!.dispatch("click", { stopPropagation: () => undefined });
    for (let tick = 0; tick < 100 && browser.dialogs === 0; tick++)
      await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 20));

    const run = sent.find((item) => item.type === "RUN_SESSION_VIEW_COMMAND");
    expect(run?.payload).toMatchObject({ kind: "START_SIGN_OUT" });
    expect([sourceKey, slotKey]).toContain(
      (run?.payload as { target: { identitySlotKey: string } }).target
        .identitySlotKey,
    );
    const runAnswer = answers.find(
      (item) => item.type === "RUN_SESSION_VIEW_COMMAND",
    );
    expect(JSON.stringify(runAnswer)).not.toContain("refusal");
    expect(browser.dialogs).toBe(1);
    expect(
      walk(main).find((node) => node.id === "status")?.textContent,
    ).not.toBe(lifecycleCopy("en").failure);
    expect(sent.map((item) => item.type)).not.toContain("START_DIRECT_SWITCH");
  }, 30_000);

  it("is not reported as refused when the startup reads are still unanswered", async () => {
    const { main, walk, iconOf, sent, answers, browser } = await boot({
      GET_ACTIVE_CONFIGURATION: 300,
      GET_PROVIDER_STATUS: 300,
      GET_SESSION_WORKSPACE: 300,
    });
    await waitFor(() => iconOf() !== undefined);
    const icon = iconOf();
    expect(icon).toBeDefined();
    const before = sent.length;
    icon!.dispatch("click", { stopPropagation: () => undefined });
    await waitFor(() => browser.dialogs > 0, 100);
    await new Promise((done) => setTimeout(done, 500));

    const runs = sent
      .slice(before)
      .filter((item) => item.type === "RUN_SESSION_VIEW_COMMAND");
    expect(runs).toHaveLength(1);
    expect(browser.dialogs).toBe(1);
    const runAnswer = answers.find(
      (item) => item.type === "RUN_SESSION_VIEW_COMMAND",
    );
    expect(JSON.stringify(runAnswer)).not.toContain("refusal");
    expect(
      walk(main).find((node) => node.id === "status")?.textContent,
    ).not.toBe(lifecycleCopy("en").failure);
  }, 30_000);
});
