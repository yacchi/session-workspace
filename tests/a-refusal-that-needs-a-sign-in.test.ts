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

class HandoffBrowser implements LifecycleBrowser {
  issuable = false;
  now = () => 1_000;
  reissued: string[] = [];
  reissueAnswer: Awaited<ReturnType<LifecycleBrowser["reissue"]>> = {
    ok: true,
  };
  held: unknown[] = [];
  startsSignIn = true;
  awaitSignIn(press: unknown) {
    this.held.push(press);
    return this.startsSignIn;
  }
  async openSignOutDialog() {
    return { tabId: 98, verifiedAt: 1_000 };
  }
  async signOutQuietly() {
    return { tabId: 98, verifiedAt: 1_000 };
  }
  async openOfficialRoleLink() {
    return 99;
  }
  async prepareManualReentry() {
    return false;
  }
  async submitExactRecovery() {
    return null;
  }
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
  async reissue(profileName: string) {
    this.reissued.push(profileName);
    return this.reissueAnswer;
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
  const now = 1_000;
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
    recoveries,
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
  };
};

type Harness = ReturnType<typeof harness>;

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

const signInRefusal = {
  ok: false as const,
  code: "ISSUE_DECLINED" as const,
  because: "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
};
const limitRefusal = {
  ok: false as const,
  code: "ISSUE_DECLINED" as const,
  because: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
};

describe("a recovery that needs a sign-in waits for it", () => {
  it("answers with the profile the recovery is for", async () => {
    const h = harness();
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();
    h.browser.reissueAnswer = signInRefusal;
    h.browser.startsSignIn = false;

    const result = await press(h, "RETURN_TO_WORKING_ROLE");

    expect(result).toEqual({
      ok: false,
      code: "ISSUE_DECLINED",
      signInFor: "working",
    });
    expect(h.browser.reissued[0]).toBe("working");
  });

  it("records the refusal as the issue refusal it is", async () => {
    const h = harness();
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();
    h.browser.reissueAnswer = signInRefusal;
    h.browser.startsSignIn = false;

    await press(h, "RETURN_TO_WORKING_ROLE");

    expect(await actionsOf(h)).toMatchObject([
      {
        kind: "RETURN_TO_WORKING_ROLE",
        state: "failed",
        failureCode: "ISSUE_DECLINED",
      },
    ]);
  });

  it("leaves the recovery detected for the press that resumes after the sign-in", async () => {
    const h = harness();
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();
    h.browser.reissueAnswer = signInRefusal;

    await press(h, "RETURN_TO_WORKING_ROLE");

    const { recoveries } = await h.recoveries.read(1_000);
    expect(recoveries).toHaveLength(1);
    expect(recoveries[0]).toMatchObject({
      operationId: "recovery-1",
      state: "detected",
      consumedAt: null,
      failureCode: null,
    });
  });

  it("holds the press for the sign-in when the browser can start one", async () => {
    const h = harness();
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();
    h.browser.reissueAnswer = signInRefusal;

    const result = await press(h, "RETURN_TO_WORKING_ROLE");

    expect(result).toEqual({ ok: false, code: "SIGN_IN_STARTED" });
    expect(h.browser.held).toHaveLength(1);
    expect(await actionsOf(h)).toMatchObject([
      { kind: "RETURN_TO_WORKING_ROLE", state: "awaiting-sign-in" },
    ]);
  });

  it("moves the recovery to a fallback on a limit refusal", async () => {
    const h = harness();
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();
    h.browser.reissueAnswer = limitRefusal;

    const result = await press(h, "RETURN_TO_WORKING_ROLE");

    expect(result).toMatchObject({
      ok: true,
      operation: {
        state: "manual_fallback",
        failureCode: "ISSUE_SESSION_LIMIT",
      },
    });
    expect("signInFor" in result).toBe(false);
    const { recoveries } = await h.recoveries.read(1_000);
    expect(recoveries[0]).toMatchObject({
      state: "manual_fallback",
      failureCode: "ISSUE_SESSION_LIMIT",
    });
  });

  it("records a limit refusal on the recovery as the issue refusal it is", async () => {
    const h = harness();
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    await h.seedRecovery();
    h.browser.reissueAnswer = limitRefusal;

    await press(h, "RETURN_TO_WORKING_ROLE");

    expect(await actionsOf(h)).toMatchObject([
      {
        kind: "RETURN_TO_WORKING_ROLE",
        state: "failed",
        failureCode: "ISSUE_SESSION_LIMIT",
      },
    ]);
  });
});

describe("a Console press with no recovery records why it was declined", () => {
  const pressWithoutRecovery = async (h: Harness) => {
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    const epoch = h.recordOf(targetKey).activationEpoch;
    const result = await h.coordinator.resumeFromConsolePress(2, targetKey);
    return { result, epoch, records: await h.actions.read(1_000) };
  };

  it("records a session limit refusal", async () => {
    const h = harness();
    h.browser.reissueAnswer = limitRefusal;

    const { result, epoch, records } = await pressWithoutRecovery(h);

    expect(result).toEqual({ state: "failed", retryable: true });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      kind: "RETURN_TO_WORKING_ROLE",
      targetIdentitySlotKey: targetKey,
      activationEpoch: epoch,
      acceptedAt: 1_000,
      state: "failed",
      settledAt: 1_000,
      failureCode: "ISSUE_SESSION_LIMIT",
    });
  });

  it("records a target that is not configured as not issuable", async () => {
    const h = harness();
    h.browser.reissueAnswer = {
      ok: false,
      code: "ISSUE_DECLINED",
      because: "TARGET_NOT_CONFIGURED",
    };

    const { records } = await pressWithoutRecovery(h);

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ failureCode: "ISSUE_NOT_ISSUABLE" });
  });

  it("records a refusal without a reason as the declined code", async () => {
    const h = harness();
    h.browser.reissueAnswer = { ok: false, code: "ISSUE_DECLINED" };

    const { records } = await pressWithoutRecovery(h);

    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ failureCode: "ISSUE_DECLINED" });
  });

  it("records a sign-in refusal that could not be held as needing a sign-in", async () => {
    const h = harness();
    h.browser.reissueAnswer = signInRefusal;
    h.browser.startsSignIn = false;

    const { result, records } = await pressWithoutRecovery(h);

    expect(result).toEqual({ state: "failed", retryable: true });
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      failureCode: "ISSUE_SIGN_IN_REQUIRED",
    });
  });

  it("records nothing for a sign-in refusal the press is held for", async () => {
    const h = harness();
    h.browser.reissueAnswer = signInRefusal;

    const { result, records } = await pressWithoutRecovery(h);

    expect(result).toEqual({ state: "awaiting-sign-in" });
    expect(records).toEqual([]);
  });

  it("records nothing when the target is not issuable", async () => {
    const h = harness();
    h.browser.issuable = false;
    h.browser.reissueAnswer = limitRefusal;

    await h.coordinator.resumeFromConsolePress(2, targetKey);

    expect(h.browser.reissued).toEqual([]);
    expect(await h.actions.read(1_000)).toEqual([]);
  });

  it("names the activation the expired record had before the press", async () => {
    const h = harness();
    h.browser.issuable = true;
    h.recordOf(targetKey).status = "expired";
    const epoch = h.recordOf(targetKey).activationEpoch;
    h.browser.reissue = async () => {
      h.recordOf(targetKey).activationEpoch += 1;
      return limitRefusal;
    };

    await h.coordinator.resumeFromConsolePress(2, targetKey);

    const records = await h.actions.read(1_000);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({ activationEpoch: epoch });
  });
});
