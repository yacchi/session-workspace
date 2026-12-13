import { describe, expect, it, vi } from "vitest";
import { parseIni } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  emptyRenewalOperationState,
  emptyRenewalRuntime,
  renewalAlarmName,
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
import type { PendingTransitionFailureCode } from "../src/domain/transition";
import type {
  AwsSessionSnapshot,
  AwsSessionRecord,
  IdentitySlotKey,
  ObservedIdentity,
  ObservedSessionRow,
} from "../src/domain/session";
import type {
  SessionRegistryMutation,
  SessionRegistryRepository,
} from "../src/infrastructure/session-registry-repository";
import type { RenewalRuntimeRepository } from "../src/infrastructure/renewal-runtime-repository";
import type { RenewalAlarms } from "../src/infrastructure/renewal-alarms";
import type { RenewalOperationRepository } from "../src/infrastructure/renewal-operation-repository";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  renewBeforeMs,
} from "../src/domain/ui-settings";

const RENEW_BEFORE = renewBeforeMs(DEFAULT_RENEW_BEFORE_MINUTES);

const sourceSlot = "console.aws.amazon.com|source" as const;
const midSlot = "console.aws.amazon.com|mid" as const;
const targetSlot = "console.aws.amazon.com|target" as const;

const identity = (accountId: string, roleName: string): ObservedIdentity => ({
  accountId,
  accountName: null,
  principal: `arn:aws:iam::${accountId}:role/${roleName}`,
});

const sourceIdentity = identity("111111111111", "SourceRole");
const midIdentity = identity("222222222222", "MidRole");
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
  credentialSourceProfileName:
    profileName === "target" ? "mid" : profileName === "mid" ? "source" : null,
  credentialSourceSlotKey:
    profileName === "target"
      ? midSlot
      : profileName === "mid"
        ? sourceSlot
        : null,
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

const activeConfiguration = (midRenews = false): ActiveConfiguration => {
  const graph = resolveConfiguration(
    parseIni(
      `[source]\naws_account_id = 111111111111\nrole_name = SourceRole\n${midRenews ? "target_role_name = SourceRole\n" : ""}\n[mid]\nsource_profile = source\naws_account_id = 222222222222\nrole_name = MidRole\nrole_arn = arn:aws:iam::222222222222:role/MidRole\n${midRenews ? "target_role_name = MidRole\nsws_auto_renew = true\n" : ""}\n[target]\nrole_arn = arn:aws:iam::123456789012:role/Target\nsource_profile = mid\nsws_auto_renew = true\n`,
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
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current: row(sourceSlot, sourceIdentity, true),
  otherSessions: [
    row(midSlot, midIdentity, false),
    row(targetSlot, targetIdentity, false),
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

type InPlaceAnswer =
  | { ok: true; renewedAt: number }
  | { ok: false; code: PendingTransitionFailureCode }
  | null;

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

  constructor(snapshotValue: AwsSessionSnapshot | null) {
    this.snapshot = snapshotValue;
  }

  async observeFreshSnapshot() {
    return this.snapshot ? structuredClone(this.snapshot) : null;
  }

  inPlace:
    | ((input: { sourceIdentitySlotKey: string }) => Promise<InPlaceAnswer>)
    | null = null;
  inPlaceCalls: string[] = [];

  async renewInPlace(input: { sourceIdentitySlotKey: string }) {
    this.inPlaceCalls.push(input.sourceIdentitySlotKey);
    return this.inPlace ? this.inPlace(input) : null;
  }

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
    return 99;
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

const fixture = (options: { midRenews?: boolean } = {}) => {
  const now = 1_100_000;
  const config = configurationRepository(
    activeConfiguration(options.midRenews),
  );
  const sessions = sessionRepository([
    record(sourceSlot, "source", sourceIdentity),
    options.midRenews
      ? record(midSlot, "mid", midIdentity, {
          originalProvenance: "managed_role",
          transitionId: "mid-transition",
          confirmedAssumedAt: 1_000_000,
          expiresAt: 4_000_000,
          expirationSource: "exact",
        })
      : record(midSlot, "mid", midIdentity),
    record(targetSlot, "target", targetIdentity),
  ]);
  const runtime = runtimeRepository();
  const operations = operationRepository();
  const alarms = alarmRepository();
  const browser = new RenewalBrowser(snapshot(now));
  const ids = ["operation-1", "request-1"];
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
    sessions,
    runtime,
    operations,
    browser,
    now: () => now,
  };
};

const scheduleAndFire = async (value: ReturnType<typeof fixture>) => {
  await value.coordinator.schedule("target", value.now());
  return value.coordinator.handleAlarm(renewalAlarmName(targetSlot));
};

const scheduleAndFireMid = async (value: ReturnType<typeof fixture>) => {
  await value.coordinator.schedule("mid", value.now());
  return value.coordinator.handleAlarm(renewalAlarmName(midSlot));
};

const listNewExpiries = (value: ReturnType<typeof fixture>) => {
  value.browser.snapshot = {
    ...snapshot(value.now(), 4),
    otherSessions: [
      { ...row(midSlot, midIdentity, false), expiresAt: 8_000_000 },
      { ...row(targetSlot, targetIdentity, false), expiresAt: 9_000_000 },
    ],
  };
};

const recordOf = async (
  value: ReturnType<typeof fixture>,
  slot: IdentitySlotKey,
) =>
  (await value.sessions.read()).find(
    (candidate) => candidate.identitySlotKey === slot,
  )!;

describe("every renewed hop is recorded", () => {
  it("records the intermediate hop with its own expiry and renewal time", async () => {
    const value = fixture();
    value.browser.inPlace = async (input) => {
      if (input.sourceIdentitySlotKey === sourceSlot)
        return { ok: true, renewedAt: 1_500_000 };
      listNewExpiries(value);
      return { ok: true, renewedAt: 1_600_000 };
    };

    await expect(scheduleAndFire(value)).resolves.toEqual({
      kind: "confirmed",
      profileName: "target",
    });

    expect(await recordOf(value, midSlot)).toMatchObject({
      confirmedAssumedAt: 1_500_000,
      lastRefreshedAt: 1_500_000,
      expiresAt: 8_000_000,
      expirationSource: "exact",
    });
    expect(await recordOf(value, targetSlot)).toMatchObject({
      lastRefreshedAt: 1_600_000,
      expiresAt: 9_000_000,
    });
    expect(value.runtime.value.entries).toHaveLength(1);
  });

  it("records the hops that renewed when the target fails, and cancels with the in-place code", async () => {
    const value = fixture();
    value.browser.inPlace = async (input) => {
      if (input.sourceIdentitySlotKey === sourceSlot)
        return { ok: true, renewedAt: 1_500_000 };
      return { ok: false, code: "CONSOLE_SWITCH_DESTINATION_REFUSED" };
    };

    await expect(scheduleAndFire(value)).resolves.toEqual({
      kind: "cancelled",
      reason: "CONSOLE_SWITCH_DESTINATION_REFUSED",
    });

    expect((await recordOf(value, midSlot)).lastRefreshedAt).toBe(1_500_000);
    expect((await recordOf(value, targetSlot)).lastRefreshedAt).toBeNull();
    expect(value.operations.value.attention).toContainEqual(
      expect.objectContaining({ reason: "source-unavailable" }),
    );
  });

  it("records the hops that renewed when the target declines, and starts the tab path without a refusal", async () => {
    const value = fixture();
    value.browser.inPlace = async (input) => {
      if (input.sourceIdentitySlotKey === sourceSlot)
        return { ok: true, renewedAt: 1_500_000 };
      return null;
    };

    await expect(scheduleAndFire(value)).resolves.toMatchObject({
      kind: "operation-started",
    });

    expect(value.browser.opened).toHaveLength(1);
    expect((await recordOf(value, midSlot)).lastRefreshedAt).toBe(1_500_000);
    expect((await recordOf(value, targetSlot)).lastRefreshedAt).toBeNull();
    expect(value.runtime.value.refusals).toEqual([]);
  });

  it("still records the target when recording the intermediate hop throws", async () => {
    const value = fixture();
    value.browser.inPlace = async (input) => {
      if (input.sourceIdentitySlotKey === sourceSlot)
        return { ok: true, renewedAt: 1_500_000 };
      listNewExpiries(value);
      const original = value.browser.observeFreshSnapshot.bind(value.browser);
      let calls = 0;
      value.browser.observeFreshSnapshot = async () => {
        calls += 1;
        if (calls === 1) throw new Error("listing failed");
        return original();
      };
      return { ok: true, renewedAt: 1_600_000 };
    };

    await expect(scheduleAndFire(value)).resolves.toEqual({
      kind: "confirmed",
      profileName: "target",
    });

    expect((await recordOf(value, targetSlot)).lastRefreshedAt).toBe(1_600_000);
    expect((await recordOf(value, midSlot)).lastRefreshedAt).toBeNull();
    const failures = value.noted.filter(
      (item) => item.code === "RENEWAL_RECORD_FAILED",
    );
    expect(failures).toHaveLength(1);
    expect(failures[0].detail).toMatchObject({
      profile: "target",
      code: "recording the hops it renewed",
    });
  });

  it("keeps the in-place cancellation when recording the intermediate hop throws", async () => {
    const value = fixture();
    value.browser.inPlace = async (input) => {
      if (input.sourceIdentitySlotKey === sourceSlot)
        return { ok: true, renewedAt: 1_500_000 };
      value.browser.observeFreshSnapshot = async () => {
        throw new Error("listing failed");
      };
      return { ok: false, code: "CONSOLE_SWITCH_DESTINATION_REFUSED" };
    };

    await expect(scheduleAndFire(value)).resolves.toEqual({
      kind: "cancelled",
      reason: "CONSOLE_SWITCH_DESTINATION_REFUSED",
    });

    const failures = value.noted.filter(
      (item) => item.code === "RENEWAL_RECORD_FAILED",
    );
    expect(failures).toHaveLength(1);
    expect(failures[0].detail).toMatchObject({
      code: "recording the hops it renewed",
    });
  });

  describe("a hop in the middle of a chain renews from its declared source", () => {
    it("renews the middle hop when its source slot holds the declared source's identity", async () => {
      expect(activeConfiguration(true).graph.profilesByName.mid?.usable).toBe(
        true,
      );
      const value = fixture({ midRenews: true });

      await expect(scheduleAndFireMid(value)).resolves.toMatchObject({
        kind: "operation-started",
      });

      expect(value.browser.inPlaceCalls).toEqual([sourceSlot]);
      expect(value.operations.value.attention).not.toContainEqual(
        expect.objectContaining({ reason: "source-unavailable" }),
      );
    });

    it("does not count the middle hop's own identity at its source slot as the source", async () => {
      const value = fixture({ midRenews: true });
      value.sessions.value = value.sessions.value.map((candidate) =>
        candidate.identitySlotKey === sourceSlot
          ? record(sourceSlot, "source", midIdentity)
          : candidate,
      );
      value.browser.snapshot = {
        ...snapshot(value.now()),
        current: row(sourceSlot, midIdentity, true),
      };

      await expect(scheduleAndFireMid(value)).resolves.toEqual({
        kind: "cancelled",
        reason: "source-unavailable",
      });

      expect(value.operations.value.attention).toContainEqual(
        expect.objectContaining({ reason: "source-unavailable" }),
      );
    });
  });
});
