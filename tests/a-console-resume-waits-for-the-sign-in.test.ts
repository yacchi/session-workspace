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
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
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

// A CONSOLE PRESS THAT NEEDS A SIGN-IN HOLDS FOR IT AND RESUMES.
//
// The Console page's resume prompt used to refuse a press that found Identity
// Center wanting a sign-in first. Now the press is held: the sign-in opens, and
// the resume that the press asked for runs once it is approved, on the same
// ledger record and against the same baseline it was pressed on.

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

type Reissue =
  | { ok: true }
  | { ok: false; code: "ISSUE_DECLINED"; because?: string };

type HeldPress = Parameters<NonNullable<LifecycleBrowser["awaitSignIn"]>>[0];

// THE ISSUER, ANSWERED BY THE TEST. Every answer is queued before the call that
// asks for it, so a call the test did not expect fails loudly instead of hanging.
class ScriptedBrowser implements LifecycleBrowser {
  reissued = 0;
  issuable = true;
  held: HeldPress[] = [];
  offers: { key: IdentitySlotKey; profileName?: string; locale: string }[] = [];
  announced: { key: IdentitySlotKey; locale: string }[] = [];
  // Runs while the sign-in window is being opened, before it is answered.
  onHold: ((press: HeldPress) => void) | null = null;
  awaitSignIn?: LifecycleBrowser["awaitSignIn"];
  private queued: (Reissue | Promise<Reissue>)[] = [];

  constructor(canHold: boolean) {
    if (canHold)
      this.awaitSignIn = (press) => {
        this.held.push(press);
        this.onHold?.(press);
        return true;
      };
  }
  answer(value: Reissue | Promise<Reissue>): void {
    this.queued.push(value);
  }
  async openSignOutDialog() {
    return null;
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
    return new Map<number, string>([[2, targetUrl]]);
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
  async reissue(): Promise<Reissue> {
    this.reissued += 1;
    const next = this.queued.shift();
    if (!next) throw new Error("the issuer was asked but not answered");
    return next;
  }
  async canReissue() {
    return this.issuable;
  }
  async offerResume(
    key: IdentitySlotKey,
    profileName: string,
    locale: string,
  ): Promise<void> {
    this.offers.push({ key, profileName, locale });
  }
  async announceResumed(key: IdentitySlotKey, locale: string): Promise<void> {
    this.announced.push({ key, locale });
  }
}

const targetUrl = "https://target-slot.us-east-1.console.aws.amazon.com/";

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

const harness = (options: { canHold?: boolean } = {}) => {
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
  // Issued by Identity Center and already over: the press asks for a new one.
  const target = recordOf(targetKey);
  target.matchedProfileName = "working";
  target.matchConfidence = "confirmed";
  target.originalProvenance = "managed_role";
  target.credentialOrigin = "issue";
  target.credentialSourceSlotKey = null;
  target.credentialSourceProfileName = null;
  target.status = "expired";
  const local = new MemoryArea();
  const ephemeral = new MemoryArea();
  const actions = new ChromeStorageLifecycleActionRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const settings = new ChromeStorageUiSettingsRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const recovery = new ChromeStorageRecoveryRepository(
    ephemeral as unknown as chrome.storage.StorageArea,
  );
  const browser = new ScriptedBrowser(options.canHold ?? true);
  const notes: string[] = [];
  const clock = { now: 1_000 };
  let sequence = 0;
  const coordinator = new SessionLifecycleCoordinator(
    configuration,
    sessions,
    new ChromeStorageLifecycleRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    recovery,
    actions,
    settings,
    browser,
    () => clock.now,
    () => `token-${++sequence}`,
    () => "ja",
    (code) => {
      notes.push(code);
    },
  );
  return {
    coordinator,
    sessions,
    browser,
    actions,
    recovery,
    notes,
    recordOf,
    clock,
  };
};

type Harness = ReturnType<typeof harness>;

const signInRefusal = {
  ok: false as const,
  code: "ISSUE_DECLINED" as const,
  because: "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
};

const press = (h: Harness) =>
  h.coordinator.resumeFromConsolePress(2, targetKey);

// THE ACT THE TAB HAD BEEN LEFT WITH: the session lapsed while the page was
// open, which is what leaves a recovery for the press to act on.
const withRecovery = async (h: Harness) => {
  const lapsed = await h.coordinator.observeExpired(2, targetUrl, 150);
  expect(lapsed).not.toBeNull();
  h.browser.offers.length = 0;
  h.browser.announced.length = 0;
  h.notes.length = 0;
};

// A press with a recovery, answered "sign in first", and held.
const heldAfterRecovery = async () => {
  const h = harness();
  await withRecovery(h);
  h.browser.answer(signInRefusal);
  expect(await press(h)).toEqual({ state: "awaiting-sign-in" });
  return h;
};

describe("a Console press that needs a sign-in waits for it", () => {
  it("answers awaiting-sign-in at once when there is no recovery", async () => {
    const h = harness();
    h.browser.answer(signInRefusal);

    expect(await press(h)).toEqual({ state: "awaiting-sign-in" });
    expect(h.browser.held).toHaveLength(1);
    expect(await h.actions.read(1_000)).toEqual([]);
    expect(h.notes).toContain("CONSOLE_RESUME_AWAITING_SIGN_IN");
    expect(h.notes).not.toContain("CONSOLE_RESUME_REFUSED");
  });

  it("writes one awaiting record for the press when there is a recovery", async () => {
    const h = harness();
    await withRecovery(h);
    h.browser.answer(signInRefusal);

    expect(await press(h)).toEqual({ state: "awaiting-sign-in" });
    const records = await h.actions.read(1_000);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      kind: "RETURN_TO_WORKING_ROLE",
      state: "awaiting-sign-in",
    });
  });

  it("resumes the same press once the sign-in completes", async () => {
    const h = await heldAfterRecovery();
    h.browser.answer({ ok: true });

    await h.browser.held[0].resume();

    expect(h.browser.announced).toEqual([{ key: targetKey, locale: "ja" }]);
    const records = await h.actions.read(1_000);
    expect(records).toHaveLength(1);
    expect(records[0].state).toBe("completed");
    expect(h.browser.held).toHaveLength(1);
  });

  it("offers the resume under the real profile name when the resumed run is refused", async () => {
    const h = await heldAfterRecovery();
    h.browser.answer(signInRefusal);

    await h.browser.held[0].resume();

    // The resumed run does not hold a second time.
    expect(h.browser.held).toHaveLength(1);
    expect(h.browser.offers).toEqual([
      { key: targetKey, profileName: "working", locale: "ja" },
    ]);
    const records = await h.actions.read(1_000);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      state: "failed",
      failureCode: "ISSUE_DECLINED",
    });
  });

  it("settles the press as declined and offers the resume when the sign-in is dropped", async () => {
    const h = await heldAfterRecovery();

    await h.browser.held[0].dropped!("authorization-failed");

    const records = await h.actions.read(1_000);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      state: "failed",
      failureCode: "ISSUE_DECLINED",
    });
    expect(h.browser.offers).toEqual([
      { key: targetKey, profileName: "working", locale: "ja" },
    ]);
  });

  it("still answers awaiting-sign-in when the sign-in ends before it is answered", async () => {
    const h = harness();
    await withRecovery(h);
    // The sign-in is dropped while the window is being opened, so the drop
    // lands before the press has answered.
    const dropping: { done?: Promise<void> } = {};
    h.browser.onHold = (held) => {
      dropping.done = Promise.resolve(held.dropped!("authorization-failed"));
    };
    h.browser.answer(signInRefusal);

    expect(await press(h)).toEqual({ state: "awaiting-sign-in" });
    await dropping.done;

    const records = await h.actions.read(1_000);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      state: "failed",
      failureCode: "ISSUE_DECLINED",
    });
    expect(h.browser.offers).toEqual([
      { key: targetKey, profileName: "working", locale: "ja" },
    ]);
  });

  it("counts a session another hand brought back during the sign-in as back", async () => {
    const h = await heldAfterRecovery();
    // The recovery is gone and the session is live again, as it would be after
    // another tab or a second press got there first.
    await h.recovery.mutate((state) => {
      state.recoveries = [];
    }, 1_000);
    const target = h.recordOf(targetKey);
    target.status = "active";
    target.activationEpoch += 1;

    await h.browser.held[0].resume();

    expect(h.browser.announced).toHaveLength(1);
    const records = await h.actions.read(1_000);
    expect(records[0].state).toBe("completed");
    expect(h.browser.offers).toEqual([]);
  });

  it("refuses a press with a recovery as before when the browser cannot hold it", async () => {
    const h = harness({ canHold: false });
    await withRecovery(h);
    h.browser.answer(signInRefusal);

    expect(await press(h)).toEqual({ state: "failed", retryable: true });
    const records = await h.actions.read(1_000);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      state: "failed",
      failureCode: "ISSUE_DECLINED",
    });
    expect(h.notes).toContain("CONSOLE_RESUME_REFUSED");
  });

  it("refuses a press without a recovery as before when the browser cannot hold it", async () => {
    const h = harness({ canHold: false });
    h.browser.answer(signInRefusal);

    expect(await press(h)).toEqual({ state: "failed", retryable: true });
    expect(h.notes).toContain("CONSOLE_RESUME_REFUSED");
  });
});

// A SLOT THAT WAS REFILLED BEFORE THE PRESS.
describe("a press on an offer the slot was already refilled under", () => {
  it("is answered as back, with no second issue", async () => {
    const h = harness();
    await withRecovery(h);
    h.clock.now = 1_000;
    h.browser.answer({ ok: true });
    expect(await press(h)).toEqual({ state: "resumed" });
    expect(h.browser.reissued).toBe(1);

    h.clock.now = 1_000 + 41_000;
    expect(await press(h)).toEqual({ state: "resumed" });

    expect(h.browser.reissued).toBe(1);
    expect(h.notes).toContain("CONSOLE_RESUME_ALREADY_BACK");
  });

  it("does not draw the offer back over the resumed page, and the press on it issues nothing", async () => {
    const h = harness();
    await withRecovery(h);
    h.browser.answer({ ok: true });
    expect(await press(h)).toEqual({ state: "resumed" });

    const again = await h.coordinator.observeExpired(2, targetUrl, 1_050);

    expect(again).toBeNull();
    expect(h.browser.offers).toEqual([]);
    expect(h.recordOf(targetKey).expiresAt).toBe(150);

    h.clock.now = 1_000 + 41_000;
    expect(await press(h)).toEqual({ state: "resumed" });
    expect(h.browser.reissued).toBe(1);
  });

  it("does not draw the offer for a lapse the resume answered first", async () => {
    // The sweep hands over its lapsed records and the resume runs between that
    // and the offer.
    const h = harness();
    // As the sweep hands it over: ended by AWS's own number.
    const record = { ...h.recordOf(targetKey), expiresAt: 500 };
    h.browser.answer({ ok: true });
    expect(await press(h)).toEqual({ state: "resumed" });

    await h.coordinator.noteLapsed([record], 1_100);

    expect(h.browser.offers).toEqual([]);
  });

  it("still resumes a later end of the same slot", async () => {
    // The refill is remembered in memory for as long as the worker lives; the
    // end of the NEXT session is later than it, so it must not be hidden.
    const h = harness();
    await withRecovery(h);
    h.browser.answer({ ok: true });
    expect(await press(h)).toEqual({ state: "resumed" });
    const record = h.recordOf(targetKey);
    record.status = "expired";
    record.expiresAt = 1_000 + 3_600_000;
    h.clock.now = record.expiresAt + 1_000;
    h.browser.answer({ ok: true });

    expect(await press(h)).toEqual({ state: "resumed" });
    expect(h.browser.reissued).toBe(2);
  });
});

describe("a press from a second tab after the first press brought the slot back", () => {
  it("is answered as back, with no second issue", async () => {
    const h = harness();
    await withRecovery(h);
    h.browser.answer({ ok: true });
    expect(await press(h)).toEqual({ state: "resumed" });
    const target = h.recordOf(targetKey);
    target.status = "active";
    target.activationEpoch += 1;
    target.expiresAt = h.clock.now + 3_600_000;

    h.clock.now += 1_000;
    expect(await h.coordinator.resumeFromConsolePress(3, targetKey)).toEqual({
      state: "resumed",
    });

    expect(h.browser.reissued).toBe(1);
    expect(h.notes).toContain("CONSOLE_RESUME_ALREADY_BACK");
    expect(h.notes).not.toContain("CONSOLE_RESUME_REFUSED");
  });

  it("refuses a press over a record whose expiry passed though nobody marked it expired", async () => {
    const h = harness();
    await withRecovery(h);
    h.browser.answer({ ok: true });
    expect(await press(h)).toEqual({ state: "resumed" });
    const target = h.recordOf(targetKey);
    target.status = "active";
    target.activationEpoch += 1;
    target.expiresAt = h.clock.now - 1;

    h.clock.now += 1_000;
    const answer = await h.coordinator.resumeFromConsolePress(3, targetKey);

    expect(answer.state).toBe("failed");
    expect(h.notes).not.toContain("CONSOLE_RESUME_ALREADY_BACK");
    expect(h.notes).toContain("CONSOLE_RESUME_REFUSED");
  });

  it("refuses a press over a live record in a slot this extension never refilled", async () => {
    const h = harness();
    const target = h.recordOf(targetKey);
    target.status = "active";
    target.expiresAt = h.clock.now + 3_600_000;

    const answer = await press(h);

    expect(answer.state).toBe("failed");
    expect(h.browser.reissued).toBe(0);
    expect(h.notes).not.toContain("CONSOLE_RESUME_ALREADY_BACK");
    expect(h.notes).toContain("CONSOLE_RESUME_REFUSED");
  });
});
