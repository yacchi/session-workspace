import { describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  SessionLifecycleCoordinator,
  type LifecycleBrowser,
} from "../src/application/session-lifecycle-coordinator";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import type { SessionViewCapabilityClaim } from "../src/application/session-view-capability";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { createRecovery, type PendingRecovery } from "../src/domain/lifecycle";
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
import type { SessionViewCommandKind } from "../src/shared/session-view-messages";
import { fromRegularWindow } from "./verified-windows";

// A POPUP PRESS THAT NEEDS A SIGN-IN HOLDS FOR IT AND RUNS AGAIN.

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

type HeldPress = Parameters<NonNullable<LifecycleBrowser["awaitSignIn"]>>[0];

class SignInBrowser implements LifecycleBrowser {
  link: Door<number | null> = { open: 99 };
  dialog: Door<{ tabId: number; verifiedAt: number } | null> = {
    open: { tabId: 98, verifiedAt: 1_000 },
  };
  issuable = false;
  reissueAnswers: Awaited<ReturnType<LifecycleBrowser["reissue"]>>[] = [];
  reissued = 0;
  held: HeldPress[] = [];
  startsSignIn = true;
  duringHold: ((press: HeldPress) => void) | null = null;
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
    this.reissued += 1;
    return this.reissueAnswers.shift() ?? { ok: true as const };
  }
  async canReissue() {
    return this.issuable;
  }
  // A METHOD THAT READS `this`, as the router's port does, so a detached call
  // fails here instead of in the browser.
  awaitSignIn(press: HeldPress): boolean {
    this.held.push(press);
    this.duringHold?.(press);
    return this.startsSignIn;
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
  const browser = new SignInBrowser();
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

const SIGN_IN_REQUIRED = {
  ok: false as const,
  code: "ISSUE_DECLINED" as const,
  because: "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
};
const SIGN_IN_STARTED = { ok: false, code: "SIGN_IN_STARTED" };
const REFUSED_FOR_SIGN_IN = {
  ok: false,
  code: "ISSUE_DECLINED",
  signInFor: "working",
};

// THE PRESS THAT CAN NEED ONE: going back to the working role, whose recovery
// is resumed by issuing again.
const signInHarness = async (
  answers: Awaited<ReturnType<LifecycleBrowser["reissue"]>>[] = [
    SIGN_IN_REQUIRED,
  ],
) => {
  const h = harness();
  h.browser.issuable = true;
  h.browser.reissueAnswers = answers;
  h.recordOf(targetKey).status = "expired";
  await h.seedRecovery();
  return h;
};

describe("a popup press that needs a sign-in waits for it", () => {
  it("answers that the sign-in started and keeps one line awaiting it", async () => {
    const h = await signInHarness();

    expect(await press(h, "RETURN_TO_WORKING_ROLE")).toEqual(SIGN_IN_STARTED);
    expect(await actionsOf(h)).toMatchObject([
      {
        kind: "RETURN_TO_WORKING_ROLE",
        state: "awaiting-sign-in",
        failureCode: null,
      },
    ]);
    expect(h.browser.held).toHaveLength(1);
  });

  it("names the profile the issuer was asked for on the notice", async () => {
    const h = await signInHarness();

    await press(h, "RETURN_TO_WORKING_ROLE");

    expect(h.browser.held[0].target).toEqual({
      profileName: "working",
      roleName: "WorkingRole",
      account: "222222222222",
    });
  });

  it("completes the same line once the approved press runs again", async () => {
    const h = await signInHarness();
    await press(h, "RETURN_TO_WORKING_ROLE");

    await h.browser.held[0].resume();

    expect(await actionsOf(h)).toMatchObject([
      { state: "completed", failureCode: null },
    ]);
    expect(h.browser.reissued).toBe(2);
    expect(h.browser.held).toHaveLength(1);
  });

  it("fails the line when the sign-in is dropped", async () => {
    const h = await signInHarness();
    await press(h, "RETURN_TO_WORKING_ROLE");

    await h.browser.held[0].dropped?.("authorization-failed");

    expect(await actionsOf(h)).toMatchObject([
      { state: "failed", failureCode: "ISSUE_DECLINED" },
    ]);
    expect(h.browser.reissued).toBe(1);
  });

  it("fails without holding again when the resumed press is refused again", async () => {
    const h = await signInHarness([SIGN_IN_REQUIRED, SIGN_IN_REQUIRED]);
    await press(h, "RETURN_TO_WORKING_ROLE");

    await h.browser.held[0].resume();

    expect(await actionsOf(h)).toMatchObject([
      { state: "failed", failureCode: "ISSUE_DECLINED" },
    ]);
    expect(h.browser.held).toHaveLength(1);
    expect(h.browser.reissued).toBe(2);
  });

  it.each([
    [
      "the browser cannot hold a press",
      (browser: SignInBrowser) =>
        Object.assign(browser, { awaitSignIn: undefined }),
    ],
    [
      "the browser starts no sign-in",
      (browser: SignInBrowser) => {
        browser.startsSignIn = false;
      },
    ],
    [
      "opening the sign-in throws",
      (browser: SignInBrowser) => {
        browser.duringHold = () => {
          throw new Error("no window");
        };
      },
    ],
  ])("answers the refusal when %s", async (_, arrange) => {
    const h = await signInHarness();
    arrange(h.browser);

    expect(await press(h, "RETURN_TO_WORKING_ROLE")).toEqual(
      REFUSED_FOR_SIGN_IN,
    );
    expect(await actionsOf(h)).toMatchObject([
      { state: "failed", failureCode: "ISSUE_DECLINED" },
    ]);
  });

  it("leaves a sign-in that ended at once settled, not awaiting", async () => {
    const h = await signInHarness();
    let ended: unknown;
    h.browser.duringHold = (held) => {
      ended = held.dropped?.("authorization-failed");
    };

    expect(await press(h, "RETURN_TO_WORKING_ROLE")).toEqual(SIGN_IN_STARTED);
    await ended;

    expect(await actionsOf(h)).toMatchObject([
      { state: "failed", failureCode: "ISSUE_DECLINED" },
    ]);
  });

  it("does not hold a refusal that is not about the sign-in", async () => {
    const h = await signInHarness([{ ok: false, code: "ISSUE_DECLINED" }]);

    // A recovery the issuer refused for another reason falls back to hand.
    expect(await press(h, "RETURN_TO_WORKING_ROLE")).toMatchObject({
      ok: true,
      operation: { state: "manual_fallback", failureCode: "ISSUE_DECLINED" },
    });
    expect(h.browser.held).toHaveLength(0);
  });

  it("does not hold an act nobody pressed", async () => {
    const h = await signInHarness();

    expect(await h.coordinator.authorizeRecovery(2, targetKey)).toEqual(
      REFUSED_FOR_SIGN_IN,
    );
    expect(h.browser.held).toHaveLength(0);
  });
});
