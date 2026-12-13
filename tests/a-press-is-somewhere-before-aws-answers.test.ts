import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  SessionLifecycleCoordinator,
  type LifecycleBrowser,
} from "../src/application/session-lifecycle-coordinator";
import { registerMessageRouter } from "../src/background/message-router";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import type { SessionViewCapabilityClaim } from "../src/application/session-view-capability";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  sessionInstanceRef,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import type { SessionViewRow } from "../src/shared/session-view-messages";
import { lifecycleActionViewRowsOf } from "../src/application/session-view-projection";
import type { LifecycleActionRecord } from "../src/domain/lifecycle";
import { fromRegularWindow } from "./verified-windows";

// A PRESS HAS TO BE SOMEWHERE BETWEEN THE BUTTON AND THE ANSWER.
//
// 実測 2026-08-26, reported from a real browser: an act "did nothing" — and it
// had run all the same. The act ran, AWS answered, the record was written, and
// the only thing missing was any trace of it having been STARTED.
//
// Everything the reader could see was derived from the sessions AWS lists, and
// AWS lists nothing about a request still in flight. So for the length of a
// round trip the press existed in exactly one place — the closure of a promise
// nobody could read — and a worker replaced in that window took it with it.
//
// What is asserted here is that the press lands in the store BEFORE AWS's own
// control is opened, that the answer lands in the same record, and that a
// refusal is never written in the shape of a success.

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

type Dialog = { tabId: number; verifiedAt: number } | null;

// AWS'S SIGN-OUT CONTROL, HELD OPEN. Every test here needs a moment that exists
// only while the control has not opened yet, so the answer is handed over by
// the test rather than by the clock.
class ScriptedBrowser implements LifecycleBrowser {
  dialogs = 0;
  private release: ((answer: Dialog) => void) | null = null;
  private queued: { value: Dialog } | null = null;
  answer(value: Dialog): void {
    const release = this.release;
    this.release = null;
    if (release) release(value);
    else this.queued = { value };
  }
  async openSignOutDialog(): Promise<Dialog> {
    this.dialogs += 1;
    const queued = this.queued;
    this.queued = null;
    if (queued) return queued.value;
    return new Promise<Dialog>((resolve) => {
      this.release = resolve;
    });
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

const OPENED: Dialog = { tabId: 7, verifiedAt: 1_000 };

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/WorkingRole
`;

const configurationAt = (revision: number): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision,
    graph,
    diagnostics: graph.diagnostics,
  };
};

const slot = (name: string): IdentitySlotKey =>
  extractIdentitySlotKey(`https://${name}.us-east-1.console.aws.amazon.com/`)!;
const sourceKey = slot("source-slot");
const targetKey = slot("target-slot");
const identityOf = (
  accountId: string,
  principal: string,
): ObservedIdentity => ({ accountId, accountName: null, principal });
const listRow = (key: IdentitySlotKey, identity: ObservedIdentity) => ({
  slotKey: key,
  identity,
  isCurrent: key === sourceKey,
  expiresAt: null,
});
const snapshot = (): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 100,
  current: listRow(
    sourceKey,
    identityOf("111111111111", "arn:aws:iam::111111111111:role/MainRole"),
  ),
  otherSessions: [
    listRow(
      targetKey,
      identityOf("222222222222", "arn:aws:iam::222222222222:role/WorkingRole"),
    ),
  ],
  awsReportedSessionCount: 2,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

const harness = () => {
  let activeValue = configurationAt(4);
  const configuration = new ConfigurationService({
    read: async () => structuredClone(activeValue),
    write: async (value) => {
      activeValue = structuredClone(value);
    },
  });
  const sessions = new SessionService(new SessionReconciler());
  sessions.observe(
    snapshot(),
    [sourceKey, targetKey].map((key, index) => ({
      id: index + 1,
      url: `https://${key.split("|")[1]}.us-east-1.console.aws.amazon.com/`,
    })),
    Object.values(activeValue.graph.profilesByName),
    activeValue.revision,
  );
  const recordOf = (key: IdentitySlotKey): AwsSessionRecord =>
    sessions.records().find((record) => record.identitySlotKey === key)!;
  const source = recordOf(sourceKey);
  source.matchedProfileName = "credential";
  source.matchConfidence = "confirmed";
  const target = recordOf(targetKey);
  target.matchedProfileName = "working";
  target.matchConfidence = "confirmed";
  target.originalProvenance = "managed_role";
  const local = new MemoryArea();
  const ephemeral = new MemoryArea();
  const actions = new ChromeStorageLifecycleActionRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const settings = new ChromeStorageUiSettingsRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const browser = new ScriptedBrowser();
  let now = 1_000;
  let sequence = 0;
  const coordinator = new SessionLifecycleCoordinator(
    configuration,
    sessions,
    new ChromeStorageLifecycleRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    new ChromeStorageRecoveryRepository(
      ephemeral as unknown as chrome.storage.StorageArea,
    ),
    actions,
    settings,
    browser,
    () => now,
    () => `token-${++sequence}`,
  );
  return {
    coordinator,
    sessions,
    browser,
    actions,
    recordOf,
    setNow: (value: number) => {
      now = value;
    },
  };
};

const signOutOf = async (h: ReturnType<typeof harness>) => {
  const view = await h.coordinator.sessionView("popup", fromRegularWindow);
  const row = view.rows.find((candidate) => candidate.rowId === targetKey)!;
  return {
    row,
    command: row.commands.find(
      (candidate) => candidate.kind === "START_SIGN_OUT",
    )!,
  };
};

const claimFor = (
  h: ReturnType<typeof harness>,
  row: SessionViewRow,
): SessionViewCapabilityClaim => ({
  senderContext: "popup",
  kind: "START_SIGN_OUT",
  target: sessionInstanceRef(h.recordOf(targetKey)),
  source: row.parent,
});

// UP TO THE MOMENT AWS'S CONTROL HAS BEEN ASKED FOR AND HAS NOT OPENED, which
// is the window every assertion here is made inside. Driven by the act's own
// progress rather than by a timer.
const untilAsked = async (h: ReturnType<typeof harness>) => {
  for (let index = 0; index < 200 && h.browser.dialogs === 0; index++)
    await Promise.resolve();
};

// Presses the sign-out the list drew, without waiting for AWS's control.
const press = async (h: ReturnType<typeof harness>) => {
  const { row, command } = await signOutOf(h);
  const authorized = await h.coordinator.authorizeSessionViewCommand(
    command.actionId,
    claimFor(h, row),
    fromRegularWindow,
  );
  if (!authorized.ok) throw new Error(`refused: ${authorized.refusal}`);
  const done = h.coordinator.runSessionViewCommand(authorized.binding, null);
  await untilAsked(h);
  return { row, actionId: command.actionId, done };
};

const actionsOf = async (h: ReturnType<typeof harness>) =>
  (await h.coordinator.sessionView("popup", fromRegularWindow)).actions;

describe("a press is somewhere before AWS answers", () => {
  it("is written down before AWS's control is asked for, and read back while it runs", async () => {
    const h = harness();

    const { done } = await press(h);

    expect(h.browser.dialogs).toBe(1);
    expect(await actionsOf(h)).toEqual([
      {
        targetRowId: targetKey,
        target: sessionInstanceRef(h.recordOf(targetKey)),
        kind: "START_SIGN_OUT",
        state: "pending",
        failureCode: null,
        retry: true,
      },
    ]);

    h.browser.answer(OPENED);
    await done;
    expect(h.browser.dialogs).toBe(1);
  });

  it("is still there when the window is closed and opened again", async () => {
    const h = harness();

    const { done } = await press(h);
    const first = await actionsOf(h);
    const second = await actionsOf(h);

    expect(first).toEqual(second);
    expect(second[0].state).toBe("pending");

    h.browser.answer(OPENED);
    await done;
  });

  it("settles into the same record the pending act was read from", async () => {
    const h = harness();

    const { done } = await press(h);
    h.browser.answer(OPENED);
    await done;

    const settled = await h.actions.read(1_000);
    expect(settled).toHaveLength(1);
    expect(settled[0]).toMatchObject({
      kind: "START_SIGN_OUT",
      state: "handed-off",
      failureCode: null,
    });
    expect(settled[0].activationEpoch).toBe(
      sessionInstanceRef(h.recordOf(targetKey)).activationEpoch,
    );
  });

  it("writes a refusal as a refusal, with the word the act refused with", async () => {
    const h = harness();

    const { done } = await press(h);
    h.browser.answer(null);
    await done;

    const settled = await actionsOf(h);
    // NOT `handed-off`, and not carrying null where a code belongs. A reader
    // told "done" about a sign-out that never opened goes looking for it.
    expect(settled[0]).toMatchObject({
      state: "failed",
      failureCode: "NATIVE_CONTROL_UNAVAILABLE",
    });
    expect(settled[0].retry).toBe(true);
  });

  it("does not open AWS's control twice for one token, and writes no second act", async () => {
    const h = harness();

    const { row, actionId, done } = await press(h);
    h.browser.answer(OPENED);
    await done;

    const again = await h.coordinator.authorizeSessionViewCommand(
      actionId,
      claimFor(h, row),
      fromRegularWindow,
    );

    expect(again.ok).toBe(false);
    expect(h.browser.dialogs).toBe(1);
    expect(await h.actions.read(1_000)).toHaveLength(1);
  });

  it("keeps the answer readable after the window that asked for it is gone", async () => {
    const h = harness();

    // Nobody awaits this: the popup closed the moment it was pressed.
    const { done } = await press(h);
    h.browser.answer(OPENED);
    await done;

    const settled = await h.actions.read(1_000);
    expect(settled).toHaveLength(1);
    expect(settled[0].state).toBe("handed-off");
    expect(settled[0].settledAt).not.toBeNull();
  });
});

describe("whether an act may be pressed again is the list's own answer", () => {
  const rowId = slot("drawn-slot");
  const row = (commands: SessionViewRow["commands"]): SessionViewRow => ({
    rowId,
    instance: { identitySlotKey: rowId, activationEpoch: 1 },
    parent: null,
    depth: 0,
    route: "from-session",
    status: "active",
    attribution: "resolved",
    profileName: "working",
    entryProfileName: "working",
    resolution: "confirmed-current",
    accountId: "222222222222",
    principalLabel: "WorkingRole",
    expiresAt: null,
    commands,
  });
  const acted = (): LifecycleActionRecord => ({
    schemaVersion: 1,
    operationId: "act-1",
    kind: "START_SIGN_OUT",
    targetIdentitySlotKey: rowId,
    activationEpoch: 1,
    acceptedAt: 1_000,
    expiresAt: 2_000,
    state: "failed",
    settledAt: 1_500,
    failureCode: "NATIVE_CONTROL_UNAVAILABLE",
  });

  it("says no when the row no longer draws that act", () => {
    expect(lifecycleActionViewRowsOf([acted()], [row([])], [])[0].retry).toBe(
      false,
    );
    expect(
      lifecycleActionViewRowsOf(
        [acted()],
        [row([{ kind: "START_SIGN_OUT", actionId: "again" }])],
        [],
      )[0].retry,
    ).toBe(true);
  });

  // An act on a slot the reader cannot see has nothing to be drawn under. It
  // is still in the store and still ran; what is withheld is a line beside a
  // row that is not there.
  it("draws nothing for a slot that is not in the list", () => {
    expect(lifecycleActionViewRowsOf([acted()], [], [])).toEqual([]);
  });
});

// THE WINDOW CLOSING IS NOT A REASON TO STOP.
//
// The popup goes the moment a Console tab opens, and the port with it. Nothing
// here ever cancelled an act — but the answer was posted into a port that had
// gone, which threw, and the throw was answered by posting into it again. What
// is asserted is that the act runs to its end and that nothing is thrown at
// whoever started it.
describe("an act outlives the window that asked for it", () => {
  const EXTENSION_ID = "test-extension";
  type Listener = (
    message: unknown,
    sender: chrome.runtime.MessageSender,
    sendResponse: (response: unknown) => void,
  ) => boolean | undefined;
  const listeners: Listener[] = [];

  beforeEach(() => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: EXTENSION_ID,
          onMessage: {
            addListener: (listener: Listener) => listeners.push(listener),
          },
          getURL: (path: string) =>
            `chrome-extension://${EXTENSION_ID}/${path}`,
        },
        storage: {
          local: { get: async () => ({}), set: async () => undefined },
          session: { get: async () => ({}), set: async () => undefined },
        },
        tabs: { query: async () => [], sendMessage: async () => undefined },
        windows: {
          get: async (windowId: number) => ({ id: windowId, incognito: false }),
        },
      },
    });
  });
  afterEach(() => {
    listeners.length = 0;
    Reflect.deleteProperty(globalThis, "chrome");
  });

  it("finishes, and says nothing to a port that is gone", async () => {
    let settled = false;
    let release: (() => void) | null = null;
    const lifecycle = {
      locale: async () => "ja" as const,
      authorizeSessionViewCommand: async () => ({
        ok: true as const,
        binding: {} as never,
      }),
      runSessionViewCommand: async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        settled = true;
        return { ok: true as const, operation: null };
      },
    };
    registerMessageRouter(
      new ConfigurationService({
        read: async () => null,
        write: async () => undefined,
      } as never),
      {},
      {
        sessions: new SessionService(),
        elevation: {} as never,
        lifecycle: lifecycle as never,
      },
    );

    let responses = 0;
    const answered = new Promise<void>((resolve) => {
      const handled = listeners[0]!(
        {
          protocolVersion: 2,
          requestId: "req-1",
          windowId: 11,
          type: "RUN_SESSION_VIEW_COMMAND",
          payload: {
            actionId: "act-1",
            kind: "START_SIGN_OUT",
            target: {
              identitySlotKey: targetKey,
              activationEpoch: 1,
            },
            source: null,
          },
        },
        {
          id: EXTENSION_ID,
          url: `chrome-extension://${EXTENSION_ID}/popup.html`,
        } as chrome.runtime.MessageSender,
        () => {
          // The window is gone. Chrome throws here, and the router has to
          // treat that as an audience that left rather than as a fault — not
          // as something to answer by posting into the same dead port again.
          responses += 1;
          resolve();
          throw new Error("the message port is closed");
        },
      );
      expect(handled).toBe(true);
    });

    for (let index = 0; index < 200 && release === null; index++)
      await Promise.resolve();
    (release as unknown as () => void)();
    await answered;

    expect(settled).toBe(true);
    expect(responses).toBe(1);
  });
});
