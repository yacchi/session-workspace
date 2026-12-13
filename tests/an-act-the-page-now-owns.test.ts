import { describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  lifecycleActionLine,
  renderLifecycleView,
  type LifecycleViewState,
} from "../src/application/lifecycle-view-controller";
import {
  SessionLifecycleCoordinator,
  type LifecycleBrowser,
} from "../src/application/session-lifecycle-coordinator";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import type { SessionViewCapabilityClaim } from "../src/application/session-view-capability";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  createRecovery,
  LIFECYCLE_ACTION_COMPLETION,
  type LifecycleActionCompletionMode,
  type PendingRecovery,
} from "../src/domain/lifecycle";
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
import {
  RECOVERY_COMMAND_KINDS,
  ROW_COMMAND_KINDS,
  type SessionViewCommandKind,
} from "../src/shared/session-view-messages";
import { fromRegularWindow } from "./verified-windows";

// AN ACT THAT ENDS ON A PAGE IS OVER HERE, AND IT IS NOT DONE.
//
// H2 put the press in the store before AWS was asked, so the reader stopped
// seeing a button that did nothing. What it could not say was when an act that
// leaves through a tab had finished: a switch route and a sign-out dialog both
// hand the reader to a Console page, and both answered with an operation still
// in flight. Nothing later was about that press, so "…しています" stood until
// the record aged out ten minutes later — the same complaint, one state along.
//
// The word for that end is `handed-off`, and it is neither of the two that
// existed. Not `completed`: nobody has submitted the form, and a reader told
// the session is back would go looking for it. Not `pending`: this worker will
// learn nothing further about this press, because what happens next is
// confirmed against the operation and the recovery, under their own authority
// and against their own records.

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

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
const snapshotAt = (observedAt: number): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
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

// A DOOR THAT EITHER OPENS OR REFUSES TO. Both are answers about the dispatch
// and neither is an answer about the session, which is the whole distinction
// these tests are here to hold apart.
type Door<T> = { open: T } | { reject: true };

class HandoffBrowser implements LifecycleBrowser {
  link: Door<number | null> = { open: 99 };
  dialog: Door<{ tabId: number; verifiedAt: number } | null> = {
    open: { tabId: 98, verifiedAt: 1_000 },
  };
  issuable = false;
  now = () => 1_000;
  private async through<T>(door: Door<T>): Promise<T> {
    if ("reject" in door) throw new Error("the browser refused");
    return door.open;
  }
  async openSignOutDialog() {
    return this.through(this.dialog);
  }
  async signOutQuietly() {
    return this.through(this.dialog);
  }
  async openOfficialRoleLink() {
    return this.through(this.link);
  }
  async prepareManualReentry() {
    return false;
  }
  async submitExactRecovery() {
    return null;
  }
  // The evidence the switch route insists on seeing beside the form, taken now
  // so it is never the stale read that refuses the act for its own reasons.
  async observeFreshSessionSnapshot() {
    return snapshotAt(this.now());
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
    return { ok: true as const };
  }
  async canReissue() {
    return this.issuable;
  }
}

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
    snapshotAt(100),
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
  // BORN OF A SWITCH, so getting it back means posting the form again on a
  // page — the route this file is about. An issued session takes the other
  // road and never leaves the worker.
  const target = recordOf(targetKey);
  target.matchedProfileName = "working";
  target.matchConfidence = "confirmed";
  target.originalProvenance = "managed_role";
  target.credentialOrigin = "switch";
  target.credentialSourceSlotKey = sourceKey;
  target.credentialSourceProfileName = "credential";
  const local = new MemoryArea();
  const ephemeral = new MemoryArea();
  const recoveries = new ChromeStorageRecoveryRepository(
    ephemeral as unknown as chrome.storage.StorageArea,
  );
  const actions = new ChromeStorageLifecycleActionRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const settings = new ChromeStorageUiSettingsRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const browser = new HandoffBrowser();
  let now = 1_000;
  browser.now = () => now;
  let sequence = 0;
  const coordinator = new SessionLifecycleCoordinator(
    configuration,
    sessions,
    new ChromeStorageLifecycleRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    recoveries,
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
    seedRecovery: async (over: Partial<PendingRecovery> = {}) => {
      const record = recordOf(targetKey);
      const recovery: PendingRecovery = {
        ...createRecovery({
          operationId: "recovery-1",
          tabId: 2,
          targetProfileName: "working",
          targetIdentitySlotKey: targetKey,
          generationBefore: record.generation,
          activationEpochBefore: record.activationEpoch,
          returnUrl: `https://target-slot.us-east-1.console.aws.amazon.com/`,
          capturedAt: now,
        }),
        configurationRevision: activeValue.revision,
        sourceProfileName: "credential",
        sourceIdentitySlotKey: sourceKey,
        ...over,
      };
      await recoveries.write({ recoveries: [recovery], tabs: [] }, now);
      return recovery;
    },
    setNow: (value: number) => {
      now = value;
    },
  };
};

type Harness = ReturnType<typeof harness>;

// PRESSES WHAT THE LIST DREW, and spends the token the list handed over. Every
// act below is reached the way the reader reaches it, so a command the view
// stops offering fails here rather than passing on a hand-made binding.
//
// The restated source is the ROW'S OWN, which is what the window would send
// back; a recovery's acts carry none, because where a switch would be posted
// from is in the recovery and not on the row.
const press = async (h: Harness, kind: SessionViewCommandKind) => {
  const view = await h.coordinator.sessionView("popup", fromRegularWindow);
  const row = view.rows.find((candidate) => candidate.rowId === targetKey);
  const onRow = row?.commands.find((candidate) => candidate.kind === kind);
  const command =
    onRow ??
    view.recoveries
      .filter((recovery) => recovery.targetRowId === targetKey)
      .flatMap((recovery) => recovery.commands)
      .find((candidate) => candidate.kind === kind);
  if (!command || !row) throw new Error(`not offered: ${kind}`);
  const claim: SessionViewCapabilityClaim = {
    senderContext: "popup",
    kind,
    target: sessionInstanceRef(h.recordOf(targetKey)),
    source: onRow ? row.parent : null,
  };
  const authorized = await h.coordinator.authorizeSessionViewCommand(
    command.actionId,
    claim,
    fromRegularWindow,
  );
  if (!authorized.ok) throw new Error(`refused: ${authorized.refusal}`);
  return h.coordinator.runSessionViewCommand(authorized.binding, 2);
};

const actionsOf = async (h: Harness) =>
  (await h.coordinator.sessionView("popup", fromRegularWindow)).actions;

describe("an act that ends on a page says so, and stops there", () => {
  it("hands the sign-out dialog over the moment it is open", async () => {
    const h = harness();

    await press(h, "START_SIGN_OUT");

    expect(await actionsOf(h)).toMatchObject([
      { kind: "START_SIGN_OUT", state: "handed-off", failureCode: null },
    ]);
  });

  it("is settled, not waiting: the record is terminal before the TTL", async () => {
    const h = harness();

    await press(h, "START_SIGN_OUT");

    const [settled] = await h.actions.read(1_000);
    expect(settled.state).toBe("handed-off");
    expect(settled.settledAt).toBe(1_000);
    // AND IT IS STILL THERE, AND STILL TERMINAL, WHERE THE OLD RECORD WAS
    // STILL SAYING "…しています". Ten minutes on is inside the answer's own
    // span, which is counted from the moment it arrived.
    h.setNow(1_000 + 9 * 60 * 1_000);
    const [later] = await h.actions.read(1_000 + 9 * 60 * 1_000);
    expect(later.state).toBe("handed-off");
  });

  it("says it again when the window is closed and opened", async () => {
    const h = harness();

    await press(h, "START_SIGN_OUT");
    const first = await actionsOf(h);
    const second = await actionsOf(h);

    expect(first).toEqual(second);
    expect(second[0].state).toBe("handed-off");
  });

  it("writes a dispatch that rejected as a failure, in the adapter's own word", async () => {
    const h = harness();
    h.browser.link = { reject: true };
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();

    await press(h, "RETURN_TO_WORKING_ROLE");

    // NOT `handed-off`: nothing was handed anywhere. The word is the one the
    // same door already answers with when it returns nothing.
    expect(await actionsOf(h)).toMatchObject([
      { state: "failed", failureCode: "ADAPTER_UNSUPPORTED" },
    ]);
  });

  it("writes a dialog that rejected as a failure too", async () => {
    const h = harness();
    h.browser.dialog = { reject: true };

    await press(h, "START_SIGN_OUT");

    expect(await actionsOf(h)).toMatchObject([
      { state: "failed", failureCode: "NATIVE_CONTROL_UNAVAILABLE" },
    ]);
  });
});

// THE RECOVERY'S OWN ANSWER STILL COMES FIRST.
//
// A recovery that has already ended — in hand, or in the session it went back
// to — is read from the recovery, exactly as before. `handed-off` is only ever
// the LAST thing considered, so an act that knows how it went is never
// re-described as one that walked away.
describe("what the recovery already knows is not called a hand-off", () => {
  it("keeps a fallback's own failure code", async () => {
    const h = harness();
    await h.seedRecovery({
      state: "manual_fallback",
      failureCode: "AWS_STATE_UNCONFIRMED",
    });

    await press(h, "SHOW_MANUAL_RECOVERY");

    expect(await actionsOf(h)).toMatchObject([
      {
        kind: "SHOW_MANUAL_RECOVERY",
        state: "failed",
        failureCode: "AWS_STATE_UNCONFIRMED",
      },
    ]);
  });

  it("calls a recovery that opened no page completed", async () => {
    const h = harness();
    // The issue route: the issuer answers, a session exists, and no page was
    // ever involved. Reaching it needs a recovery to act on and an expired
    // session to act on it with.
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();

    await press(h, "RETURN_TO_WORKING_ROLE");

    expect(await actionsOf(h)).toMatchObject([
      {
        kind: "RETURN_TO_WORKING_ROLE",
        state: "completed",
        failureCode: null,
      },
    ]);
  });

  // AND THE ROUTE THAT DOES OPEN ONE IS A HAND-OFF LIKE ANY OTHER. The
  // recovery goes on moving in its own section, against its own record; this
  // record is about the press, and the press is over.
  it("hands over when the recovery leaves through the switch form", async () => {
    const h = harness();
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();

    await press(h, "RETURN_TO_WORKING_ROLE");

    expect(await actionsOf(h)).toMatchObject([
      { kind: "RETURN_TO_WORKING_ROLE", state: "handed-off" },
    ]);
  });
});

describe("every kind says where its answer comes from", () => {
  it("names all of them, and the list is the wire's own", () => {
    const kinds: readonly SessionViewCommandKind[] = [
      ...ROW_COMMAND_KINDS,
      ...RECOVERY_COMMAND_KINDS,
    ];
    for (const kind of kinds)
      expect(LIFECYCLE_ACTION_COMPLETION[kind]).toBeDefined();
    expect(Object.keys(LIFECYCLE_ACTION_COMPLETION).sort()).toEqual(
      [...kinds].sort(),
    );
  });

  it("fails to compile for a kind that was added without one", () => {
    // A kind the map does not name has no policy, and the type says so before
    // anything runs. Without this the failure is invisible: the act works, the
    // reader is told "…しています", and the record ages out ten minutes later.
    // @ts-expect-error every command kind must name its completion mode
    const unpoliced: Record<
      SessionViewCommandKind | "START_A_LATER_ACT",
      LifecycleActionCompletionMode
    > = LIFECYCLE_ACTION_COMPLETION;
    expect(unpoliced.START_SIGN_OUT).toBe("page-handoff");
  });
});

// WHAT THE READER SEES, and the only thing they were seeing before: the line
// under the row. A spinner is a sentence here, so stopping it means the
// sentence stops saying the act is still running.
describe("the line under the row stops spinning", () => {
  class RenderFake {
    textContent: string | null = "";
    dataset: Record<string, string> = {};
    children: RenderFake[] = [];
    attrs = new Map<string, string>();
    constructor(readonly tagName: string) {}
    setAttribute(name: string, value: string): void {
      this.attrs.set(name, value);
    }
    append(...children: RenderFake[]): void {
      this.children.push(...children);
    }
    replaceChildren(...children: RenderFake[]): void {
      this.children = children;
    }
    addEventListener(): void {}
    querySelectorAll(): RenderFake[] {
      return [];
    }
    focus(): void {}
  }

  const linesOf = async (h: Harness, locale: "en" | "ja") => {
    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    const state: LifecycleViewState = {
      kind: "success",
      token: 1,
      view: {
        requestId: "request-1",
        locale,
        refusal: null,
        operation: null,
        ...view,
      },
    };
    const body = new RenderFake("div");
    renderLifecycleView({
      document: {
        createElement: (tag: string) => new RenderFake(tag),
      } as unknown as Pick<Document, "createElement">,
      section: new RenderFake("section") as unknown as HTMLElement,
      status: new RenderFake("p") as unknown as HTMLElement,
      body: body as unknown as HTMLElement,
      state,
      locale,
      onAction: () => {},
    });
    const found: RenderFake[] = [];
    const visit = (node: RenderFake) => {
      if (node.dataset.lifecycleAction) found.push(node);
      node.children.forEach(visit);
    };
    body.children.forEach(visit);
    return found;
  };

  it("says the page has it, in neither of the two words it had before", async () => {
    const h = harness();
    await press(h, "START_SIGN_OUT");

    const [ja] = await linesOf(h, "ja");
    expect(ja.dataset.lifecycleAction).toBe("handed-off");
    expect(ja.textContent).toBe(
      "AWS のページに引き継ぎました。開いたページで続けてください。",
    );

    const [en] = await linesOf(h, "en");
    expect(en.textContent).toBe(
      "Handed over to AWS. Continue on the page it opened.",
    );
  });

  it("adds no retry line, because there is nothing to press again", async () => {
    const h = harness();
    await press(h, "START_SIGN_OUT");
    const [action] = await actionsOf(h);

    // The retry sentence belongs to a failure. An act the page now owns is not
    // one, and saying "you can run it again" beside it would invite a second
    // form onto the one the reader is already looking at.
    expect(lifecycleActionLine(action, "en")).toBe(
      "Handed over to AWS. Continue on the page it opened.",
    );
  });
});
