import { describe, expect, it, vi } from "vitest";
import { parseIni } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  emptyRenewalOperationState,
  emptyRenewalRuntime,
  RENEWAL_OPERATION_SCHEMA_VERSION,
  RENEWAL_SCHEMA_VERSION,
  renewalAlarmName,
  validateRenewalOperationState,
  type RenewalOperation,
  type RenewalOperationState,
} from "../src/domain/renewal";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import { ConfigurationService } from "../src/application/configuration-service";
import {
  RenewalCoordinator,
  type AutomaticRenewalPreparation,
  type AutomaticRenewalPreparationResult,
  type RenewalExecutionBrowser,
} from "../src/application/renewal-coordinator";
import { buildOfficialSwitchRoleUrl } from "../src/application/elevation-service";
import type { PendingTransitionFailureCode } from "../src/domain/transition";
import { registerMessageRouter } from "../src/background/message-router";
import type { SessionService } from "../src/application/session-service";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import type {
  AwsSessionSnapshot,
  AwsSessionRecord,
  IdentitySlotKey,
  ObservedIdentity,
  ObservedSessionRow,
} from "../src/domain/session";
import { legacySlotSourceRef } from "../src/domain/session";
import type {
  SessionRegistryMutation,
  SessionRegistryRepository,
} from "../src/infrastructure/session-registry-repository";
import type { RenewalRuntimeRepository } from "../src/infrastructure/renewal-runtime-repository";
import type { RenewalAlarms } from "../src/infrastructure/renewal-alarms";
import {
  ChromeStorageRenewalOperationRepository,
  type RenewalOperationRepository,
} from "../src/infrastructure/renewal-operation-repository";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  renewBeforeMs,
} from "../src/domain/ui-settings";

// The reader's margin, handed to the coordinator the way the worker hands it.
const RENEW_BEFORE = renewBeforeMs(DEFAULT_RENEW_BEFORE_MINUTES);

const sourceSlot = "console.aws.amazon.com|source" as const;
const targetSlot = "console.aws.amazon.com|target" as const;
const otherTargetSlot = "console.aws.amazon.com|other-target" as const;
const signinUrl = buildOfficialSwitchRoleUrl("123456789012", "Target");

const identity = (accountId: string, roleName: string): ObservedIdentity => ({
  accountId,
  accountName: null,
  principal: `arn:aws:iam::${accountId}:role/${roleName}`,
});

const sourceIdentity = identity("111111111111", "SourceRole");
const targetIdentity = identity("123456789012", "Target");

const record = (
  slot: IdentitySlotKey,
  profileName: string,
  observed: ObservedIdentity,
  overrides: Partial<AwsSessionRecord> = {},
): AwsSessionRecord => ({
  identitySlotKey: slot,
  originalProvenance: profileName === "target" ? "managed_role" : "unknown",
  generation: profileName === "target" ? 2 : 1,
  activationEpoch: profileName === "target" ? 3 : 1,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: observed,
  matchedProfileName: profileName,
  matchConfidence: "confirmed",
  credentialSourceProfileName: profileName === "target" ? "source" : null,
  credentialSourceSlotKey: profileName === "target" ? sourceSlot : null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "switch",
  transitionId: profileName === "target" ? "transition" : null,
  tabIds: [profileName === "target" ? 7 : 6],
  arrivalOrdinal: 1,
  firstObservedAt: 1,
  lastObservedAt: 2,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: profileName === "target" ? 1_000_000 : null,
  expiresAt: profileName === "target" ? 4_000_000 : null,
  expirationSource: profileName === "target" ? "exact" : "unknown",
  status: "active",
  ...overrides,
});

const activeConfiguration = (autoRenew = true): ActiveConfiguration => {
  const graph = resolveConfiguration(
    parseIni(
      `[source]\naws_account_id = 111111111111\nrole_name = SourceRole\n\n[target]\nrole_arn = arn:aws:iam::123456789012:role/Target\nsource_profile = source\nsws_auto_renew = ${autoRenew}\n`,
    ),
  );
  return {
    schemaVersion: 1,
    rawIni: "fixture",
    revision: 4,
    graph,
    diagnostics: graph.diagnostics,
  };
};

const row = (
  slotKey: IdentitySlotKey,
  observed: ObservedIdentity,
  isCurrent: boolean,
): ObservedSessionRow => ({
  slotKey,
  identity: observed,
  isCurrent,
  expiresAt: null,
});

const snapshot = (
  observedAt: number,
  count: number | null = 4,
  duplicateSource = false,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current: row(sourceSlot, sourceIdentity, true),
  otherSessions: [
    row(targetSlot, targetIdentity, false),
    ...(duplicateSource ? [row(sourceSlot, sourceIdentity, false)] : []),
  ],
  awsReportedSessionCount: count,
  canAddIdentity: count === null ? null : count < 5,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

const configurationRepository = (
  initial: ActiveConfiguration | null,
): ConfigurationRepository & { value: ActiveConfiguration | null } => {
  const result = {
    value: initial,
    read: vi.fn(async () =>
      result.value ? structuredClone(result.value) : null,
    ),
    write: vi.fn(async (value: ActiveConfiguration) => {
      result.value = structuredClone(value);
    }),
  };
  return result;
};

const sessionRepository = (
  initial: AwsSessionRecord[],
): SessionRegistryRepository & { value: AwsSessionRecord[] } => {
  const result = {
    value: structuredClone(initial),
    read: vi.fn(async () => structuredClone(result.value)),
    commit: vi.fn(async (mutate: SessionRegistryMutation) => {
      result.value = structuredClone(mutate(structuredClone(result.value)));
      return structuredClone(result.value);
    }),
  };
  return result;
};

const runtimeRepository = (): RenewalRuntimeRepository & {
  value: ReturnType<typeof emptyRenewalRuntime>;
} => {
  const result = {
    value: emptyRenewalRuntime(),
    read: vi.fn(async () => structuredClone(result.value)),
    write: vi.fn(async (value: ReturnType<typeof emptyRenewalRuntime>) => {
      result.value = structuredClone(value);
    }),
  };
  return result;
};

const operationRepository = (
  initial = emptyRenewalOperationState(),
): RenewalOperationRepository & { value: RenewalOperationState } => {
  const result = {
    value: structuredClone(initial),
    read: vi.fn(async () => structuredClone(result.value)),
    write: vi.fn(async (value: RenewalOperationState) => {
      result.value = structuredClone(value);
    }),
  };
  return result;
};

const alarmRepository = (): RenewalAlarms & {
  created: Map<string, number>;
  cleared: string[];
} => {
  const result = {
    created: new Map<string, number>(),
    cleared: [] as string[],
    create: vi.fn(async (name: string, when: number) => {
      result.created.set(name, when);
    }),
    clear: vi.fn(async (name: string) => {
      result.cleared.push(name);
      return true;
    }),
  };
  return result;
};

class RenewalBrowser implements RenewalExecutionBrowser {
  snapshot: AwsSessionSnapshot | null;
  opened: Array<{ url: string; tabId: number }> = [];
  closed: number[] = [];
  prepare:
    | ((
        tabId: number,
        payload: AutomaticRenewalPreparation,
      ) => Promise<AutomaticRenewalPreparationResult | null>)
    | null = null;

  constructor(
    snapshotValue: AwsSessionSnapshot | null,
    private readonly nextTabId = 99,
  ) {
    this.snapshot = snapshotValue;
  }

  async observeFreshSnapshot() {
    return this.snapshot ? structuredClone(this.snapshot) : null;
  }

  // Opened empty, then navigated. `opened` records the pair as one entry so
  // the assertions below still read as "a tab was opened at this URL" — what
  // changed is only that the record claiming it is written in between.
  // Off unless a test turns it on, so every existing case still exercises the
  // tab path it was written for.
  inPlace:
    | ((input: {
        sourceIdentitySlotKey: string;
      }) => Promise<
        | { ok: true; renewedAt: number }
        | { ok: false; code: PendingTransitionFailureCode }
        | null
      >)
    | null = null;
  inPlaceCalls: string[] = [];

  async renewInPlace(input: { sourceIdentitySlotKey: string }) {
    this.inPlaceCalls.push(input.sourceIdentitySlotKey);
    return this.inPlace ? this.inPlace(input) : null;
  }

  // An issued session is renewed by being issued again, so this double has to
  // answer as an issuer does: renewed, or refused with a reason. There is no
  // third answer — "this build has no issuer" is a construction error, and the
  // port stopped being able to say it.
  issued: (input: {
    profileName: string;
    targetIdentitySlotKey: string;
  }) => Promise<
    | { ok: true; renewedAt: number; expiresAt: number | null }
    | { ok: false; code: PendingTransitionFailureCode }
  > = async () => ({ ok: true, renewedAt: 1_200_000, expiresAt: null });
  reissueCalls: Array<{ profileName: string; targetIdentitySlotKey: string }> =
    [];

  async reissue(input: {
    profileName: string;
    targetIdentitySlotKey: IdentitySlotKey;
  }) {
    this.reissueCalls.push(input);
    return this.issued(input);
  }

  async openTemporaryTab() {
    return this.nextTabId;
  }

  async navigateTemporaryTab(tabId: number, url: string) {
    this.opened.push({ url, tabId });
    return true;
  }

  async prepareAutomaticRenewal(
    tabId: number,
    payload: AutomaticRenewalPreparation,
  ) {
    return this.prepare?.(tabId, payload) ?? null;
  }

  async closeTemporaryTab(tabId: number) {
    this.closed.push(tabId);
  }
}

const fixture = (
  options: {
    capacity?: number | null;
    duplicateSource?: boolean;
    ids?: string[];
    operations?: RenewalOperationState;
    // The target was ISSUED rather than switched into: no session below it, no
    // slot its credentials came from, and an expiry the issuer itself gave.
    issued?: boolean;
  } = {},
) => {
  let now = 1_100_000;
  const config = configurationRepository(activeConfiguration());
  const sessions = sessionRepository([
    record(sourceSlot, "source", sourceIdentity),
    record(
      targetSlot,
      "target",
      targetIdentity,
      options.issued
        ? {
            credentialOrigin: "issue",
            credentialSourceProfileName: null,
            credentialSourceSlotKey: null,
            credentialSourceActivationEpoch: null,
            expiresAt: 4_000_000,
            expirationSource: "issued",
          }
        : {},
    ),
  ]);
  const runtime = runtimeRepository();
  const operations = operationRepository(options.operations);
  const alarms = alarmRepository();
  const browser = new RenewalBrowser(
    snapshot(
      now,
      options.capacity === undefined ? 4 : options.capacity,
      options.duplicateSource,
    ),
  );
  const ids = options.ids ?? ["operation-1", "request-1"];
  const noted: {
    code: string;
    detail: { profile: string; code: string; status?: string };
  }[] = [];
  const coordinator = new RenewalCoordinator(
    new ConfigurationService(config),
    sessions,
    runtime,
    alarms,
    async () => RENEW_BEFORE,
    browser,
    operations,
    () => now,
    () => ids.shift() ?? "fallback-id",
    (code, detail) => noted.push({ code, detail }),
  );
  return {
    coordinator,
    noted,
    config,
    sessions,
    runtime,
    operations,
    alarms,
    browser,
    now: () => now,
    setNow(value: number) {
      now = value;
      if (browser.snapshot) browser.snapshot.observedAt = value;
    },
  };
};

const scheduleAndFire = async (value: ReturnType<typeof fixture>) => {
  await value.coordinator.schedule("target", value.now());
  return value.coordinator.handleAlarm(renewalAlarmName(targetSlot));
};

describe("Phase 5 Units B1-B5 automatic renewal execution", () => {
  // The window this closes: the tab used to be opened AT the sign-in URL, and
  // the operation that claims it written afterwards. Anything the navigation
  // woke up in between — the worker's own tab listener, which is what drives
  // the renewal — looked for a claim that was not there yet and could not tell
  // "not written yet" from "not ours at all".
  it("writes the record that claims the tab before the tab goes anywhere", async () => {
    const value = fixture({ capacity: 4 });
    let claimedWhenNavigated: number[] = [];
    value.browser.navigateTemporaryTab = async (tabId: number) => {
      claimedWhenNavigated = value.operations.value.operations
        .filter((item) => item.temporaryTabId === tabId)
        .map((item) => item.temporaryTabId);
      return true;
    };

    await expect(scheduleAndFire(value)).resolves.toMatchObject({
      kind: "operation-started",
    });
    expect(claimedWhenNavigated).toEqual([99]);
  });

  // A tab the user closed in the moment it took to write the record. The claim
  // must not be left behind pointing at a tab that no longer exists: the next
  // renewal for this target would be refused as "one already in progress".
  it("takes the claim back when the tab cannot be navigated", async () => {
    const value = fixture({ capacity: 4 });
    value.browser.navigateTemporaryTab = async () => false;

    await expect(scheduleAndFire(value)).resolves.toMatchObject({
      kind: "cancelled",
      reason: "temporary-tab-unavailable",
    });
    expect(value.operations.value.operations).toEqual([]);
    expect(value.browser.closed).toEqual([99]);
  });

  // The first hop of every ordinary chain starts at the BASE: an IAM user the
  // person signed in as. Nothing can switch INTO it, so no transition ever
  // confirms it and its record carries no profile name — and the execution guard
  // demanded exactly those two things of the source. Renewal was scheduled and
  // then refused `source-unavailable`, once a minute, forever, for the
  // commonest configuration there is. Measured over an hour, 2026-08-03.
  //
  // What the guard is FOR is knowing which identity the switch will be posted
  // from, and the identity check was doing that work in both cases.
  it("renews from a base the extension never switched into", async () => {
    const value = fixture({ capacity: 4 });
    // The source session as a signed-in base looks like: no profile label, and
    // nothing confirmed it.
    const records = await value.sessions.read();
    const basis = records.find(
      (record) => record.identitySlotKey === sourceSlot,
    )!;
    basis.matchedProfileName = null;
    basis.matchConfidence = "unknown";
    await value.sessions.commit(() => records, value.now());

    await expect(scheduleAndFire(value)).resolves.toMatchObject({
      kind: "operation-started",
    });
    expect(value.operations.value.attention).toEqual([]);
  });

  // Renewing with no tab at all, which is what a multi-session Console allows.
  //
  // Measured 2026-08-03: posting the switch for a role the browser already holds
  // puts a new session into the SAME slot — new `session_id`, a fresh hour, and
  // the number of sessions held does not change. So there is nothing to open,
  // nothing to authorise, and nothing for the reader to see.
  describe("Renewing in place", () => {
    it("is preferred over the tab, and opens nothing", async () => {
      const value = fixture({ capacity: 4 });
      value.browser.inPlace = async () => ({ ok: true, renewedAt: 1_500_000 });

      await expect(scheduleAndFire(value)).resolves.toMatchObject({
        kind: "confirmed",
        profileName: "target",
      });
      expect(value.browser.inPlaceCalls).toEqual([sourceSlot]);
      expect(value.browser.opened).toEqual([]);
      expect(value.operations.value.operations).toEqual([]);
      expect(value.operations.value.attention).toEqual([]);
    });

    // The session in that slot is a NEW one, and the epoch is what stops
    // anything pending against the old one from matching. But the epoch is the
    // OBSERVATION's to move, not the renewal's.
    //
    // Bumping it here made two writers for one field. Observing rewrites the
    // registry from AWS's list and knows nothing of a `+1` added behind it, so
    // the entry armed from the bumped record disagreed with the record a
    // moment later and cancelled itself with `stale-activation-epoch`. The
    // renewal succeeded at AWS every time and was never recorded as having.
    //
    // What the renewal writes are the facts only it knows: when it happened,
    // and the expiry AWS published for the session it has just made.
    it("leaves the epoch to the observation and takes the new expiry from AWS", async () => {
      const value = fixture({ capacity: 4 });
      const before = (await value.sessions.read()).find(
        (record) => record.identitySlotKey === targetSlot,
      )!;
      // The list changes only AFTER the request, which is when it is read.
      value.browser.inPlace = async () => {
        value.browser.snapshot = {
          ...snapshot(value.now(), 4),
          otherSessions: [
            { ...row(targetSlot, targetIdentity, false), expiresAt: 9_000_000 },
          ],
        };
        return { ok: true, renewedAt: 1_500_000 };
      };

      await scheduleAndFire(value);

      const after = (await value.sessions.read()).find(
        (record) => record.identitySlotKey === targetSlot,
      )!;
      expect(after.activationEpoch).toBe(before.activationEpoch);
      expect(after.lastRefreshedAt).toBe(1_500_000);
      expect(after.expiresAt).toBe(9_000_000);
      expect(after.expirationSource).toBe("exact");
    });

    // A CONSOLE WITH NO SESSION LIST publishes no expiry anywhere, so the
    // issuer's own answer is the only one there is.
    //
    // Only the list used to be read. On legacy that means the record kept the
    // expiry of the session that had just been REPLACED — a moment already
    // past, so the next schedule was due the instant it was armed and the
    // alarm fired again. 実測 2026-08-22: five sessions in nine and a half
    // minutes, every one of them recorded as expiring at the first one's
    // expiry.
    it("takes the expiry from the issuer when AWS lists nothing", async () => {
      const value = fixture({ issued: true, capacity: null });
      // No list at all — this is what legacy looks like from in here.
      value.browser.snapshot = null;
      value.browser.issued = async () => ({
        ok: true,
        renewedAt: 1_500_000,
        expiresAt: 5_100_000,
      });

      await scheduleAndFire(value);

      const after = (await value.sessions.read()).find(
        (record) => record.identitySlotKey === targetSlot,
      )!;
      expect(after.lastRefreshedAt).toBe(1_500_000);
      expect(after.expiresAt).toBe(5_100_000);
      expect(after.expirationSource).toBe("issued");
    });

    // A renewal that does not schedule its successor is a renewal that happens
    // once. The first live run left the entry cancelled and nothing re-armed
    // until an unrelated tab event triggered a reconcile minutes later.
    it("arms the next renewal itself", async () => {
      const value = fixture({ capacity: 4 });
      value.browser.inPlace = async () => {
        value.browser.snapshot = {
          ...snapshot(value.now(), 4),
          otherSessions: [
            { ...row(targetSlot, targetIdentity, false), expiresAt: 9_000_000 },
          ],
        };
        return { ok: true, renewedAt: 1_500_000 };
      };

      await scheduleAndFire(value);

      expect(value.runtime.value.entries).toHaveLength(1);
      expect(value.runtime.value.entries[0]).toMatchObject({
        // The epoch the RECORD carries — unchanged by the renewal, because the
        // observation owns it. Arming from a number the renewal invented is
        // what made the successor disagree with the registry and cancel.
        target: { identitySlotKey: targetSlot, activationEpoch: 3 },
        // Ten minutes before the expiry AWS just published — and it is only
        // "just published" because the renewal invalidated the cached listing
        // before the observation read it.
        scheduledAt: 9_000_000 - 10 * 60 * 1000,
      });
      expect(value.alarms.created.size).toBeGreaterThan(0);
    });

    // The capacity guard is about the tab path, which holds a slot open while it
    // works. Renewing in place spends none — three sessions before, three after.
    it("renews at the session ceiling, where the tab path would refuse", async () => {
      const value = fixture({ capacity: 5 });
      value.browser.inPlace = async () => ({ ok: true, renewedAt: 1_500_000 });

      await expect(scheduleAndFire(value)).resolves.toMatchObject({
        kind: "confirmed",
      });
      expect(value.operations.value.attention).toEqual([]);
    });

    // A renewal that HAPPENED must be recorded even if the registry moved while
    // it was happening. The first live run renewed the session and then refused
    // to record it: the freshness observation writes the registry, and the guard
    // that followed compared the record against an entry the observation had
    // just moved past. `context-changed`, for a change it caused itself.
    it("records the renewal even when the session moved while it ran", async () => {
      const value = fixture({ capacity: 4 });
      value.browser.inPlace = async () => {
        // Something else reactivates the session between the request and the
        // recording, exactly as observing it can.
        const records = await value.sessions.read();
        const target = records.find(
          (record) => record.identitySlotKey === targetSlot,
        )!;
        target.activationEpoch += 1;
        await value.sessions.commit(() => records, value.now());
        return { ok: true, renewedAt: 1_500_000 };
      };

      await expect(scheduleAndFire(value)).resolves.toMatchObject({
        kind: "confirmed",
      });
      expect(value.operations.value.attention).toEqual([]);
      const after = (await value.sessions.read()).find(
        (record) => record.identitySlotKey === targetSlot,
      )!;
      expect(after.lastRefreshedAt).toBe(1_500_000);
    });

    // Declining is not failing. A Console with no such request answers `null`
    // and the tab path runs exactly as before.
    it("falls back to the tab when the Console has no such request", async () => {
      const value = fixture({ capacity: 4 });
      value.browser.inPlace = async () => null;

      await expect(scheduleAndFire(value)).resolves.toMatchObject({
        kind: "operation-started",
      });
      expect(value.browser.opened).toHaveLength(1);
    });
  });

  it("opens the exact official target role link and starts only below AWS capacity", async () => {
    const value = fixture({ capacity: 4 });
    const result = await scheduleAndFire(value);
    expect(result.kind).toBe("operation-started");
    expect(result).toMatchObject({
      operation: { signinUrl },
    });
    expect(value.browser.opened).toEqual([
      {
        url: buildOfficialSwitchRoleUrl("123456789012", "Target"),
        tabId: 99,
      },
    ]);

    for (const capacity of [5, null] as const) {
      const blocked = fixture({ capacity });
      await expect(scheduleAndFire(blocked)).resolves.toMatchObject({
        kind: "cancelled",
        reason: capacity === 5 ? "capacity-full" : "capacity-unknown",
      });
      expect(blocked.browser.opened).toHaveLength(0);
      expect(blocked.operations.value.attention.at(-1)?.reason).toBe(
        capacity === 5 ? "capacity-full" : "capacity-unknown",
      );
    }
  });

  it("requires one fresh exact source and target immediately before opening", async () => {
    const duplicate = fixture({ duplicateSource: true });
    await expect(scheduleAndFire(duplicate)).resolves.toMatchObject({
      kind: "cancelled",
      reason: "source-unavailable",
    });
    expect(duplicate.browser.opened).toHaveLength(0);

    const stale = fixture();
    await stale.coordinator.schedule("target", stale.now());
    stale.browser.snapshot!.observedAt = stale.now() - 5_001;
    await expect(
      stale.coordinator.handleAlarm(renewalAlarmName(targetSlot)),
    ).resolves.toMatchObject({
      kind: "cancelled",
      reason: "capacity-unknown",
    });
    expect(stale.browser.opened).toHaveLength(0);
  });

  it("authorizes through the coordinator without lock re-entry deadlock and confirms the same slot", async () => {
    const value = fixture();
    await expect(scheduleAndFire(value)).resolves.toMatchObject({
      kind: "operation-started",
    });
    value.browser.prepare = async (tabId, payload) => {
      const authorized = await value.coordinator.authorizeAutomaticSubmission(
        payload.authorization,
        { tabId, url: signinUrl },
      );
      return authorized.ok ? { submittedAt: authorized.submittedAt } : null;
    };

    await expect(
      value.coordinator.prepareTemporaryTab(99, signinUrl),
    ).resolves.toBe(true);
    expect(value.operations.value.operations[0]?.submittedAt).toBe(value.now());

    value.setNow(value.now() + 1_000);
    await expect(
      value.coordinator.confirmObservedRenewal(
        99,
        targetSlot,
        targetIdentity,
        value.now(),
      ),
    ).resolves.toEqual({ kind: "confirmed", profileName: "target" });

    const renewed = value.sessions.value.find(
      (item) => item.identitySlotKey === targetSlot,
    );
    expect(renewed).toMatchObject({
      generation: 2,
      activationEpoch: 4,
      // The clock beside the epoch moved with it: this activation began when
      // the renewal was confirmed.
      incarnationAt: value.now(),
      confirmedAssumedAt: value.now(),
      lastRefreshedAt: value.now(),
      expiresAt: null,
      expirationSource: "chained-timer",
      tabIds: [7],
    });
    expect(value.browser.closed).toEqual([99]);
    expect(value.operations.value.operations).toHaveLength(0);
    expect(value.runtime.value.entries[0]).toMatchObject({
      target: { identitySlotKey: targetSlot, activationEpoch: 4 },
      scheduledAt: value.now() + 50 * 60 * 1_000,
      source: "chained-timer",
    });
  });

  it("rejects wrong origin, expired TTL, incompatible form, and unconfirmed target", async () => {
    const wrongOrigin = fixture();
    await scheduleAndFire(wrongOrigin);
    await expect(
      wrongOrigin.coordinator.prepareTemporaryTab(99, "https://example.test/"),
    ).resolves.toBe(false);
    expect(wrongOrigin.browser.closed).toEqual([99]);
    expect(wrongOrigin.operations.value.attention.at(-1)?.reason).toBe(
      "reauth-required",
    );

    const expired = fixture();
    await scheduleAndFire(expired);
    expired.setNow(expired.now() + 60_001);
    await expect(
      expired.coordinator.prepareTemporaryTab(99, signinUrl),
    ).resolves.toBe(false);
    expect(expired.operations.value.attention.at(-1)?.reason).toBe(
      "confirmation-timeout",
    );

    const incompatible = fixture();
    await scheduleAndFire(incompatible);
    incompatible.browser.prepare = async () => null;
    await expect(
      incompatible.coordinator.prepareTemporaryTab(99, signinUrl),
    ).resolves.toBe(false);
    expect(incompatible.operations.value.attention.at(-1)?.reason).toBe(
      "signin-incompatible",
    );

    const unconfirmed = fixture();
    await scheduleAndFire(unconfirmed);
    unconfirmed.browser.prepare = async (tabId, payload) => {
      const result = await unconfirmed.coordinator.authorizeAutomaticSubmission(
        payload.authorization,
        { tabId, url: signinUrl },
      );
      return result.ok ? { submittedAt: result.submittedAt } : null;
    };
    await unconfirmed.coordinator.prepareTemporaryTab(99, signinUrl);
    await expect(
      unconfirmed.coordinator.confirmObservedRenewal(
        99,
        targetSlot,
        identity("123456789012", "WrongRole"),
        unconfirmed.now(),
      ),
    ).resolves.toMatchObject({
      kind: "cancelled",
      reason: "target-unconfirmed",
    });
    expect(unconfirmed.browser.closed).toEqual([99]);
  });

  it.each([
    [
      "account",
      buildOfficialSwitchRoleUrl("999999999999", "Target"),
      "context-changed",
    ],
    [
      "role",
      buildOfficialSwitchRoleUrl("123456789012", "Wrong"),
      "context-changed",
    ],
    ["extra query", `${signinUrl}&reauth=1`, "reauth-required"],
    ["fragment", `${signinUrl}#fragment`, "reauth-required"],
    [
      "lookalike",
      "https://signin.aws.amazon.com.evil/switchrole?account=123456789012&roleName=Target",
      "reauth-required",
    ],
  ] as const)(
    "rejects %s tampering against the exact opened role link",
    async (_name, tamperedUrl, expectedReason) => {
      const value = fixture();
      await scheduleAndFire(value);
      await expect(
        value.coordinator.prepareTemporaryTab(99, tamperedUrl),
      ).resolves.toBe(false);
      expect(value.browser.closed).toEqual([99]);
      expect(value.operations.value.operations).toEqual([]);
      expect(value.operations.value.attention.at(-1)?.reason).toBe(
        expectedReason,
      );
    },
  );

  it("rechecks fresh capacity immediately before authorizing submission", async () => {
    const value = fixture();
    await scheduleAndFire(value);
    value.browser.prepare = async (tabId, payload) => {
      value.browser.snapshot!.awsReportedSessionCount = 5;
      const result = await value.coordinator.authorizeAutomaticSubmission(
        payload.authorization,
        { tabId, url: signinUrl },
      );
      expect(result).toEqual({ ok: false });
      return { rejection: "authorization-rejected" };
    };
    await expect(
      value.coordinator.prepareTemporaryTab(99, signinUrl),
    ).resolves.toBe(false);
    expect(value.browser.closed).toEqual([99]);
    expect(value.operations.value.attention.at(-1)?.reason).toBe(
      "authorization-rejected",
    );
  });

  it("cancels operations on pause and closes only temporary tabs", async () => {
    const value = fixture();
    await scheduleAndFire(value);
    await value.coordinator.setPaused(true);
    expect(value.operations.value.operations).toHaveLength(0);
    expect(value.runtime.value).toEqual({
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      paused: true,
      entries: [],
      refusals: [],
      unscheduled: [],
      lastFiredAt: [],
      lastUsedAt: [],
    });
    expect(value.browser.closed).toEqual([99]);
    expect(value.browser.closed).not.toContain(7);
  });

  it("cancels an in-flight operation when policy turns false or the last target tab disappears", async () => {
    const disabled = fixture();
    await scheduleAndFire(disabled);
    disabled.config.value = activeConfiguration(false);
    await disabled.coordinator.reconcileAll(disabled.now());
    expect(disabled.operations.value.operations).toHaveLength(0);
    expect(disabled.browser.closed).toEqual([99]);
    expect(disabled.browser.closed).not.toContain(7);

    const removed = fixture();
    await scheduleAndFire(removed);
    removed.sessions.value = removed.sessions.value.map((item) =>
      item.identitySlotKey === targetSlot ? { ...item, tabIds: [] } : item,
    );
    await removed.coordinator.reconcileAll(removed.now());
    expect(removed.operations.value.operations).toHaveLength(0);
    expect(removed.browser.closed).toEqual([99]);
    expect(removed.browser.closed).not.toContain(7);
  });

  it("allows different targets concurrently while rejecting duplicate target, operation, and tab identities", () => {
    const value = fixture();
    const entry = {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(targetSlot),
      configurationRevision: 4,
      profileName: "target",
      generation: 2,
      target: { identitySlotKey: targetSlot, activationEpoch: 3 },
      sourceInstance: legacySlotSourceRef(sourceSlot),
      targetTabIds: [7],
      scheduledAt: 3_400_000,
      expiresAt: 4_000_000,
      source: "exact-expiry" as const,
    };
    const first: RenewalOperation = {
      schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
      operationId: "one",
      runtimeEntry: entry,
      temporaryTabId: 99,
      signinUrl,
      issuedAt: 1_100_000,
      expiresAt: 1_160_000,
      submittedAt: null,
    };
    const second: RenewalOperation = {
      ...structuredClone(first),
      operationId: "two",
      temporaryTabId: 100,
      runtimeEntry: {
        ...structuredClone(entry),
        alarmName: renewalAlarmName(otherTargetSlot),
        profileName: "other-target",
        target: { ...entry.target, identitySlotKey: otherTargetSlot },
        targetTabIds: [8],
      },
    };
    expect(
      validateRenewalOperationState({
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [first, second],
        attention: [],
      }),
    ).toBe(true);
    for (const invalidSigninUrl of [
      "https://signin.aws.amazon.com/switchrole",
      `${signinUrl}&extra=1`,
      `${signinUrl}#fragment`,
      signinUrl.replace("/switchrole", "/switchrole-lookalike"),
      signinUrl.replace("signin.aws.amazon.com", "signin.aws.amazon.com.evil"),
    ])
      expect(
        validateRenewalOperationState({
          schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
          operations: [{ ...first, signinUrl: invalidSigninUrl }],
          attention: [],
        }),
      ).toBe(false);
    expect(
      validateRenewalOperationState({
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [first, { ...second, runtimeEntry: entry }],
        attention: [],
      }),
    ).toBe(false);
    expect(
      validateRenewalOperationState({
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [first, { ...second, operationId: "one" }],
        attention: [],
      }),
    ).toBe(false);
    expect(
      validateRenewalOperationState({
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [first, { ...second, temporaryTabId: 99 }],
        attention: [],
      }),
    ).toBe(false);
    expect(value.operations.value.operations).toEqual([]);
  });

  it("retries colliding generated IDs and fails closed after bounded collisions", async () => {
    const reservedEntry = {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(otherTargetSlot),
      configurationRevision: 4,
      profileName: "other-target",
      generation: 1,
      target: { identitySlotKey: otherTargetSlot, activationEpoch: 1 },
      sourceInstance: legacySlotSourceRef(sourceSlot),
      targetTabIds: [8],
      scheduledAt: 2_000_000,
      expiresAt: 2_600_000,
      source: "exact-expiry" as const,
    };
    const reserved: RenewalOperation = {
      schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
      operationId: "collision",
      runtimeEntry: reservedEntry,
      temporaryTabId: 98,
      signinUrl,
      issuedAt: 1_100_000,
      expiresAt: 1_160_000,
      submittedAt: null,
    };
    const retried = fixture({
      ids: ["collision", "collision", "unique"],
      operations: {
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [reserved],
        attention: [],
      },
    });
    await expect(scheduleAndFire(retried)).resolves.toMatchObject({
      kind: "operation-started",
      operation: { operationId: "unique" },
    });

    const failed = fixture({
      ids: Array.from({ length: 16 }, () => "collision"),
      operations: {
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [reserved],
        attention: [],
      },
    });
    await expect(scheduleAndFire(failed)).resolves.toMatchObject({
      kind: "cancelled",
      reason: "operation-id-collision",
    });
    expect(failed.browser.opened).toHaveLength(0);
  });
});

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string) {
    return { [key]: structuredClone(this.value[key]) };
  }
  async set(value: Record<string, unknown>) {
    Object.assign(this.value, structuredClone(value));
  }
}

describe("Phase 5 renewal operation persistence", () => {
  it("round-trips strict JSON and rejects malformed persisted values", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageRenewalOperationRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const value = fixture();
    await scheduleAndFire(value);
    await repository.write(value.operations.value);
    expect(await repository.read()).toEqual(
      JSON.parse(JSON.stringify(value.operations.value)),
    );

    area.value["renewal.operations"] = {
      ...value.operations.value,
      operations: [
        {
          ...value.operations.value.operations[0],
          submittedAt: value.now() - 1,
        },
      ],
    };
    expect(await repository.read()).toEqual(emptyRenewalOperationState());
    await expect(
      repository.write({
        ...value.operations.value,
        operations: [
          {
            ...value.operations.value.operations[0]!,
            submittedAt: value.now() + 60_001,
          },
        ],
      }),
    ).rejects.toThrow("Invalid renewal operation state");
  });
});

describe("Phase 5 renewal router seam", () => {
  it("forwards an exact trusted Sign-In authorization request to the coordinator", async () => {
    type Listener = (
      message: unknown,
      sender: chrome.runtime.MessageSender,
      sendResponse: (response?: unknown) => void,
    ) => boolean | void;
    const listeners: Listener[] = [];
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: {
          id: "test-extension",
          onMessage: {
            addListener: (listener: Listener) => listeners.push(listener),
          },
        },
      },
    });
    const authorizeAutomaticSubmission = vi.fn(async () => ({
      ok: true as const,
      submittedAt: 1_100_000,
    }));
    registerMessageRouter(
      new ConfigurationService(configurationRepository(activeConfiguration())),
      {},
      {
        sessions: {} as SessionService,
        elevation: {} as ElevationCoordinator,
        lifecycle: {} as SessionLifecycleCoordinator,
        renewal: {
          authorizeAutomaticSubmission,
        } as unknown as RenewalCoordinator,
      },
    );
    const authorization = {
      protocolVersion: 2 as const,
      operationId: "operation-1",
      requestId: "authorization-1",
      issuedAt: 1_100_000,
      expiresAt: 1_160_000,
      configurationRevision: 4,
      profileName: "target",
      sourceInstance: legacySlotSourceRef(sourceSlot),
      target: { identitySlotKey: targetSlot, activationEpoch: 3 },
      generation: 2,
      formTabId: 99,
      signinUrl,
      expectedAccountRef: "123456789012",
      roleName: "Target",
    };
    const responses: unknown[] = [];
    expect(
      listeners[0]?.(
        {
          protocolVersion: 1,
          requestId: "router-1",
          type: "AUTHORIZE_AUTOMATIC_RENEWAL",
          payload: { authorization },
        },
        {
          id: "test-extension",
          url: signinUrl,
          tab: {
            id: 99,
            url: signinUrl,
            incognito: false,
          } as chrome.tabs.Tab,
        },
        (response) => responses.push(response),
      ),
    ).toBe(true);
    await Promise.resolve();
    await Promise.resolve();
    expect(authorizeAutomaticSubmission).toHaveBeenCalledWith(authorization, {
      tabId: 99,
      url: signinUrl,
    });
    expect(responses).toEqual([
      {
        protocolVersion: 1,
        requestId: "router-1",
        ok: true,
        submittedAt: 1_100_000,
      },
    ]);
  });
  // The operation is written AFTER its tab is opened, so a sign-in tab that
  // finishes loading in between is offered to a renewal that cannot recognise
  // it yet. Preparation must not be used to ask whether it is ours — several of
  // its branches cancel a live operation — so the question has its own answer.
  it("says whether a renewal has claimed a tab, without preparing anything", async () => {
    const entry = {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(targetSlot),
      configurationRevision: 1,
      profileName: "target",
      generation: 1,
      target: { identitySlotKey: targetSlot, activationEpoch: 1 },
      sourceInstance: legacySlotSourceRef(sourceSlot),
      targetTabIds: [7],
      scheduledAt: 1_000_000,
      expiresAt: 4_000_000,
      source: "exact-expiry" as const,
    };
    const claimed: RenewalOperation = {
      schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
      operationId: "claimed",
      runtimeEntry: entry,
      temporaryTabId: 99,
      signinUrl,
      issuedAt: 1_100_000,
      expiresAt: 1_160_000,
      submittedAt: null,
    };
    const value = fixture({
      operations: {
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [claimed],
        attention: [],
      },
    });

    expect(await value.coordinator.claimsTemporaryTab(99)).toBe(true);
    // Not written yet, or never ours. Both are "nothing to prepare".
    expect(await value.coordinator.claimsTemporaryTab(1234)).toBe(false);
    // Asking left the operation exactly where it was.
    expect((await value.operations.read()).operations).toHaveLength(1);
  });
});

// RENEWING AN ISSUED SESSION, which is the path that had no test at all.
//
// Every existing case here drives the tab path: open a tab, put the sign-in URL
// in it, authorise, confirm. An issued session is renewed by being issued
// again — no tab, no page, no source — and until now the only cover it had was
// over the SCHEDULING of that (phase5-renewal.test.ts). The branch that
// actually performs it was never executed by a test, and has still never been
// observed firing on a real session.
describe("An issued session is renewed by being issued again", () => {
  it("asks the issuer, and opens no tab at all", async () => {
    const value = fixture({ issued: true });
    value.browser.issued = async () => ({
      ok: true,
      renewedAt: 1_200_000,
      expiresAt: null,
    });

    const result = await scheduleAndFire(value);

    expect(result).toEqual({ kind: "confirmed", profileName: "target" });
    expect(value.browser.reissueCalls).toEqual([
      { profileName: "target", targetIdentitySlotKey: targetSlot },
    ]);
    // The measured claim, kept as a test: nothing is opened, navigated or
    // closed, and no operation is written for a tab that does not exist.
    expect(value.browser.opened).toEqual([]);
    expect(value.browser.closed).toEqual([]);
    expect(value.operations.value.operations).toEqual([]);
    // The renewal is recorded against the record it renewed.
    const renewed = value.sessions.value.find(
      (item) => item.identitySlotKey === targetSlot,
    );
    expect(renewed?.lastRefreshedAt).toBe(1_200_000);
  });

  it("reports the issuer's own reason when it refuses", async () => {
    const value = fixture({ issued: true });
    value.browser.issued = async () => ({
      ok: false,
      code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });

    const result = await scheduleAndFire(value);

    // The issuer's reason, not a word invented here. While this branch could
    // also be reached by an adapter that simply had no issuer wired, every
    // failure arrived as `source-unavailable` — "the session below is gone" —
    // which was true of neither case.
    expect(result).toEqual({
      kind: "cancelled",
      reason: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });
    expect(value.runtime.value.entries).toEqual([]);
    expect(
      value.runtime.value.entries.length + value.browser.opened.length,
    ).toBe(0);
  });

  it("tells the reader to authorise again, rather than blaming the source", async () => {
    const value = fixture({ issued: true });
    value.browser.issued = async () => ({
      ok: false,
      code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });

    await scheduleAndFire(value);

    expect(value.operations.value.attention.map((item) => item.reason)).toEqual(
      ["reauth-required"],
    );
  });
});

// THE LOOP GUARD.
//
// 実測 2026-08-22: an alarm fired every two seconds for thirty-six seconds and
// issued twenty-one real AWS sessions. Each firing renewed, the record came
// back saying what it said before, the same schedule was computed, and it was
// already due.
//
// Why the record did not move is still open. This does not depend on knowing:
// a renewal every two seconds is never the right answer, whatever the cause.
describe("An alarm that fires again immediately", () => {
  it("renews once, then refuses and stops", async () => {
    const value = fixture({ issued: true });
    value.browser.issued = async () => ({
      ok: true,
      renewedAt: 1_200_000,
      expiresAt: null,
    });

    const first = await scheduleAndFire(value);
    expect(first).toEqual({ kind: "confirmed", profileName: "target" });

    // The same alarm again, with no time passed. The clock is the fixture's, so
    // this is the loop exactly: two firings inside the floor.
    await value.coordinator.schedule("target", value.now());
    const second = await value.coordinator.handleAlarm(
      renewalAlarmName(targetSlot),
    );

    expect(second).toEqual({
      kind: "cancelled",
      reason: "renewal-ineffective",
    });
    // Once, not twice. The second firing must not have reached the issuer.
    expect(value.browser.reissueCalls).toHaveLength(1);
  });

  // THE WORKER RESTARTS BETWEEN ALARMS. That is not an edge case in MV3, it is
  // the normal way an alarm arrives: a fresh worker, a fresh coordinator, and
  // every field on it empty.
  //
  // The floor used to be a field, with a comment saying a restart forgetting it
  // was fine. 実測 2026-08-22: five sessions in 9.5 minutes, the last two 37
  // seconds apart, walked straight past a floor of sixty. The test that
  // "proved" the floor fired both alarms into ONE coordinator, which is the one
  // arrangement production never has.
  it("holds across a worker restart, because the floor is written down", async () => {
    const value = fixture({ issued: true });
    value.browser.issued = async () => ({
      ok: true,
      renewedAt: 1_200_000,
      expiresAt: null,
    });
    await scheduleAndFire(value);
    expect(value.browser.reissueCalls).toHaveLength(1);

    // A new coordinator over the SAME stored state: the worker came back.
    const restarted = new RenewalCoordinator(
      new ConfigurationService(value.config),
      value.sessions,
      value.runtime,
      value.alarms,
      async () => RENEW_BEFORE,
      value.browser,
      value.operations,
      () => value.now() + 30_000,
      () => "restarted-id",
      () => undefined,
    );
    await restarted.schedule("target", value.now() + 30_000);
    const second = await restarted.handleAlarm(renewalAlarmName(targetSlot));

    expect(second).toEqual({
      kind: "cancelled",
      reason: "renewal-ineffective",
    });
    expect(value.browser.reissueCalls).toHaveLength(1);
  });

  // It latches: the entry is gone and a refusal is written, so a later
  // reconcile does not simply arm it again.
  it("writes the refusal down, so reconciling does not start it over", async () => {
    const value = fixture({ issued: true });
    value.browser.issued = async () => ({
      ok: true,
      renewedAt: 1_200_000,
      expiresAt: null,
    });

    await scheduleAndFire(value);
    await value.coordinator.schedule("target", value.now());
    await value.coordinator.handleAlarm(renewalAlarmName(targetSlot));

    expect(value.runtime.value.refusals.map((item) => item.reason)).toEqual([
      "renewal-ineffective",
    ]);
    expect(value.runtime.value.entries).toEqual([]);
  });
});

// A RENEWAL THAT HAPPENED AND COULD NOT BE WRITTEN DOWN.
//
// To every later schedule that looks exactly like a renewal that never
// happened — and the schedule is due, so it fires again. That is the loop that
// issued 21 sessions in 36 seconds on 2026-08-22, and the ring said nothing
// about which step had died.
describe("when the renewal cannot be recorded", () => {
  it("says which step died, and stops instead of trying again", async () => {
    const value = fixture({ issued: true });
    value.browser.issued = async () => ({
      ok: true,
      renewedAt: 1_200_000,
      expiresAt: null,
    });
    // The write that carries the whole renewal. Refusing it is what "the record
    // did not move" looks like from the inside.
    // Hostile on purpose, and nobody's: an account number this repository
    // invents (`tests/theme.test.ts` holds the list) inside the message of a
    // throw the coordinator did not write. The message is whoever threw it
    // talking, and the ring it would land in persists and gets pasted.
    value.sessions.commit = async () => {
      throw new Error("SESSION_REGISTRY_INVALID for 999999999999");
    };

    const result = await scheduleAndFire(value);

    expect(result).toEqual({
      kind: "cancelled",
      reason: "renewal-ineffective",
    });
    const failure = value.noted.find(
      (event) => event.code === "RENEWAL_RECORD_FAILED",
    );
    expect(failure?.detail.code).toContain("writing the renewal down");
    // A plain `Error` cannot be placed, and its message is exactly what must
    // not travel.
    expect(failure?.detail.status).toBe("unknown");
    expect(JSON.stringify(failure)).not.toContain("999999999999");
    expect(JSON.stringify(failure)).not.toContain("SESSION_REGISTRY_INVALID");
    // Latched: the next reconcile must not arm the same thing again.
    expect(value.runtime.value.refusals.map((item) => item.reason)).toEqual([
      "renewal-ineffective",
    ]);
  });
});

// A RENEWAL THAT WAS DUE AND DID NOT HAPPEN, caught when the reader comes back.
//
// Chrome's alarms are not a guarantee. The machine sleeps, the worker is killed
// under memory pressure, a profile Chrome considers idle has its alarms held
// back — and a renewal armed for a moment that has passed simply did not run.
// The reader finds an expired session and no explanation.
//
// So activating a Console tab asks: is this slot's renewal already overdue? It
// can only run one that was ARMED and is PAST DUE, and it goes through the same
// path as the alarm — the same sixty-second floor, the same refusals. It never
// renews early, and it never renews a slot that has nothing scheduled.
describe("Coming back to a Console tab whose renewal was missed", () => {
  it("runs the renewal that was already due", async () => {
    const value = fixture();
    await value.coordinator.schedule("target", value.now());
    const [armed] = (await value.runtime.read()).entries;
    // Past the moment the alarm was armed for, as a sleeping machine would be.
    value.setNow(armed.scheduledAt + 60_000);

    const result = await value.coordinator.renewIfOverdue(targetSlot);

    // Whatever the alarm would have done, done now. In this fixture the
    // renewal is a switch, so it starts an operation rather than finishing in
    // one step — the point is that it RAN.
    expect(result?.kind).toBe("operation-started");
  });

  it("does nothing when the renewal is not due yet", async () => {
    const value = fixture();
    await value.coordinator.schedule("target", value.now());
    const [armed] = (await value.runtime.read()).entries;
    value.setNow(armed.scheduledAt - 60_000);

    expect(await value.coordinator.renewIfOverdue(targetSlot)).toBeNull();
  });

  it("does nothing for a slot with nothing armed", async () => {
    const value = fixture();

    expect(
      await value.coordinator.renewIfOverdue(
        "console.aws.amazon.com|nothing-here" as IdentitySlotKey,
      ),
    ).toBeNull();
  });

  // The floor is the whole reason this is safe to call on every activation:
  // somebody clicking between two Console tabs must not mint a session per
  // click. It is the alarm's own floor, read from the stored state.
  it("refuses a second run inside the floor, however it was reached", async () => {
    const value = fixture();
    await value.coordinator.schedule("target", value.now());
    const [armed] = (await value.runtime.read()).entries;
    value.setNow(armed.scheduledAt + 60_000);

    expect((await value.coordinator.renewIfOverdue(targetSlot))?.kind).toBe(
      "operation-started",
    );
    value.setNow(value.now() + 1_000);
    await value.coordinator.schedule("target", value.now());
    const again = await value.coordinator.renewIfOverdue(targetSlot);

    expect(again?.kind).not.toBe("operation-started");
  });
});

// RENEWAL FOLLOWS USE.
//
// The complaint this answers: an unattended browser minted a real AWS session
// every hour, for nobody. So a session nobody has come back to since it was
// last renewed lapses instead — and the way back is one press, offered as soon
// as AWS's own expiry dialog is seen.
//
// The trade only holds if it never costs somebody a session they were using,
// so every case below is about not being too eager.
describe("A session nobody has come back to", () => {
  const usedNow = async (value: ReturnType<typeof fixture>) =>
    value.coordinator.noteUsed(targetSlot);

  it("is renewed the first time, because the reader just asked for it", async () => {
    const value = fixture();

    // Nothing has ever been used and nothing has ever fired: the record's own
    // `confirmedAssumedAt` is the reader saying they wanted this.
    expect((await scheduleAndFire(value)).kind).toBe("operation-started");
  });

  it("is not renewed a second time when nobody came back", async () => {
    const value = fixture();
    await scheduleAndFire(value);
    value.setNow(value.now() + 3_600_000);

    await value.coordinator.schedule("target", value.now());
    const again = await value.coordinator.handleAlarm(
      renewalAlarmName(targetSlot),
    );

    expect(again).toEqual({ kind: "cancelled", reason: "not-in-use" });
  });

  it("is renewed again once the reader comes back to it", async () => {
    const value = fixture();
    await scheduleAndFire(value);
    value.setNow(value.now() + 3_600_000);
    await usedNow(value);

    await value.coordinator.schedule("target", value.now());
    const again = await value.coordinator.handleAlarm(
      renewalAlarmName(targetSlot),
    );

    expect(again.kind).toBe("operation-started");
  });

  // The use has to be SINCE the last renewal. One visit must not keep a session
  // alive for ever.
  it("is not kept alive by a visit older than the last renewal", async () => {
    const value = fixture();
    await usedNow(value);
    value.setNow(value.now() + 1_000);
    await scheduleAndFire(value);
    value.setNow(value.now() + 3_600_000);

    await value.coordinator.schedule("target", value.now());

    expect(
      await value.coordinator.handleAlarm(renewalAlarmName(targetSlot)),
    ).toEqual({ kind: "cancelled", reason: "not-in-use" });
  });

  // The floor and this are different questions, and the floor is asked first:
  // a renewal loop is a defect, and "not in use" is a preference.
  it("survives a worker restart, because the use is written down", async () => {
    const value = fixture();
    await scheduleAndFire(value);
    value.setNow(value.now() + 3_600_000);
    await value.coordinator.noteUsed(targetSlot);
    await value.coordinator.schedule("target", value.now());

    // A new coordinator over the SAME stored state, which is what every alarm
    // actually gets under MV3. As a field the use would be gone and every
    // session would look idle — the mistake `lastFiredAt` already made.
    const restarted = new RenewalCoordinator(
      new ConfigurationService(value.config),
      value.sessions,
      value.runtime,
      value.alarms,
      async () => RENEW_BEFORE,
      value.browser,
      value.operations,
      () => value.now(),
      () => "restarted-id",
      () => undefined,
    );

    expect(
      (await restarted.handleAlarm(renewalAlarmName(targetSlot))).kind,
    ).toBe("operation-started");
  });
});

// SAYING SO WHEN A RENEWAL WAS SKIPPED ON PURPOSE.
//
// The ring is where somebody looks when a renewal did not happen, and this is
// the one reason that is a CHOICE rather than a failure. Measured 2026-08-23: a
// session lapsed over four hours with nothing in the ring between the last
// renewal and the next observation, and there was no way to tell "skipped
// because nobody came back" from "Chrome never delivered the alarm". Both are
// plausible and they call for opposite next steps.
describe("A renewal skipped because nobody came back", () => {
  it("is written down, so it cannot be mistaken for an alarm that never fired", async () => {
    const value = fixture();
    await scheduleAndFire(value);
    value.setNow(value.now() + 3_600_000);
    await value.coordinator.schedule("target", value.now());
    value.noted.length = 0;

    await value.coordinator.handleAlarm(renewalAlarmName(targetSlot));

    expect(value.noted).toContainEqual({
      code: "RENEWAL_SKIPPED_NOT_IN_USE",
      detail: { profile: "target", code: "not-in-use" },
    });
  });

  it("says nothing when the renewal actually happened", async () => {
    const value = fixture();
    await scheduleAndFire(value);
    value.setNow(value.now() + 3_600_000);
    await value.coordinator.noteUsed(targetSlot);
    await value.coordinator.schedule("target", value.now());
    value.noted.length = 0;

    await value.coordinator.handleAlarm(renewalAlarmName(targetSlot));

    expect(value.noted.map((entry) => entry.code)).not.toContain(
      "RENEWAL_SKIPPED_NOT_IN_USE",
    );
  });
});
