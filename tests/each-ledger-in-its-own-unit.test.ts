import { describe, expect, it, vi } from "vitest";
import { parseIni } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  attentionInstanceRefOf,
  emptyRenewalOperationState,
  emptyRenewalRuntime,
  migrateRenewalOperationState,
  renewalAlarmName,
  RENEWAL_OPERATION_SCHEMA_VERSION,
  type RenewalOperationState,
  type RenewalRuntimeState,
} from "../src/domain/renewal";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import { ConfigurationService } from "../src/application/configuration-service";
import { RenewalCoordinator } from "../src/application/renewal-coordinator";
import {
  sameSessionInstance,
  type AwsSessionRecord,
} from "../src/domain/session";
import type { SessionRegistryRepository } from "../src/infrastructure/session-registry-repository";
import type { RenewalAlarms } from "../src/infrastructure/renewal-alarms";
import type { RenewalRuntimeRepository } from "../src/infrastructure/renewal-runtime-repository";
import type { RenewalOperationRepository } from "../src/infrastructure/renewal-operation-repository";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  renewBeforeMs,
} from "../src/domain/ui-settings";

const RENEW_BEFORE = renewBeforeMs(DEFAULT_RENEW_BEFORE_MINUTES);
const slot = "console.aws.amazon.com|target" as const;
const sourceSlot = "console.aws.amazon.com|source" as const;
const ARMED_AT = 1_000_000;

const makeRecord = (
  overrides: Partial<AwsSessionRecord> = {},
): AwsSessionRecord => ({
  identitySlotKey: slot,
  originalProvenance: "managed_role",
  generation: 2,
  activationEpoch: 3,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: {
    accountId: "222222222222",
    accountName: null,
    principal: "arn:aws:iam::222222222222:role/Target",
  },
  matchedProfileName: "target",
  matchConfidence: "confirmed",
  credentialSourceProfileName: "source",
  credentialSourceSlotKey: sourceSlot,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "switch",
  transitionId: "transition",
  tabIds: [7],
  arrivalOrdinal: 1,
  firstObservedAt: 1,
  lastObservedAt: 2,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: 1_000,
  expiresAt: 9_000_000,
  expirationSource: "exact",
  status: "active",
  ...overrides,
});

const active = (autoRenew = true): ActiveConfiguration => {
  const graph = resolveConfiguration(
    parseIni(
      `[source]\naws_account_id = 111111111111\n\n` +
        `[target]\nrole_arn = arn:aws:iam::222222222222:role/Target\n` +
        `source_profile = source\nsws_auto_renew = ${autoRenew}\n\n` +
        `[other]\nrole_arn = arn:aws:iam::222222222222:role/Target\n` +
        `source_profile = source\nsws_auto_renew = ${autoRenew}\n`,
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

const fixture = (options: { autoRenew?: boolean } = {}) => {
  const config: ConfigurationRepository = {
    read: vi.fn(async () => active(options.autoRenew ?? true)),
    write: vi.fn(async () => undefined),
  };
  const records = { value: [makeRecord()] };
  const sessions: SessionRegistryRepository = {
    read: vi.fn(async () => structuredClone(records.value)),
    commit: vi.fn(async (mutate) => mutate(structuredClone(records.value))),
  };
  const runtime: RenewalRuntimeRepository & { value: RenewalRuntimeState } = {
    value: emptyRenewalRuntime(),
    read: async () => structuredClone(runtime.value),
    write: async (next) => {
      runtime.value = structuredClone(next);
    },
  };
  const operations: RenewalOperationRepository & {
    value: RenewalOperationState;
  } = {
    value: emptyRenewalOperationState(),
    read: async () => structuredClone(operations.value),
    write: async (next) => {
      operations.value = structuredClone(next);
    },
  };
  const alarms: RenewalAlarms = {
    create: vi.fn(async () => undefined),
    clear: vi.fn(async () => true),
  };
  const clock = { now: ARMED_AT };
  const noted: Array<{ code: string; profile: string; reason: string }> = [];
  const coordinator = new RenewalCoordinator(
    new ConfigurationService(config),
    sessions,
    runtime,
    alarms,
    async () => RENEW_BEFORE,
    undefined,
    operations,
    () => clock.now,
    () => "id",
    (code, detail) =>
      noted.push({ code, profile: detail.profile, reason: detail.code }),
  );
  return {
    coordinator,
    records,
    runtime,
    operations,
    noted,
    now: () => clock.now,
    setNow: (value: number) => {
      clock.now = value;
    },
    fire: async () => {
      await coordinator.schedule("target", clock.now);
      return coordinator.handleAlarm(renewalAlarmName(slot));
    },
  };
};

const currentInstance = (value: ReturnType<typeof fixture>) => ({
  identitySlotKey: value.records.value[0].identitySlotKey,
  activationEpoch: value.records.value[0].activationEpoch,
});

// RENEWAL FOLLOWS USE, AND USE IS A FACT ABOUT ONE SESSION.
//
// A slot is REUSED: the reader closes a session and opens another one for the
// same role, and AWS hands back the same slot. Kept per slot, the visit the
// reader paid to the session that has gone was the newest thing known about the
// session that is there now — and being older than the last renewal, it said
// "nobody has come back to this", about a session the reader had just asked for.
describe("A use recorded against the session that used to be in the slot", () => {
  it("does not make the session that is there now look idle", async () => {
    const value = fixture();
    await value.coordinator.noteUsed(slot);
    value.setNow(ARMED_AT + 1_000);
    expect((await value.fire()).kind).toBe("ready-for-unit-b");

    // A different session, in the same slot, that the reader asked for AFTER
    // the renewal above.
    value.setNow(ARMED_AT + 100_000);
    value.records.value = [
      makeRecord({ activationEpoch: 4, confirmedAssumedAt: value.now() }),
    ];
    value.setNow(ARMED_AT + 200_000);

    expect((await value.fire()).kind).toBe("ready-for-unit-b");
  });

  it("is not picked up again when the slot goes and comes back", async () => {
    const value = fixture();
    await value.coordinator.noteUsed(slot);
    value.setNow(ARMED_AT + 1_000);
    await value.fire();

    value.records.value = [];
    await value.coordinator.reconcileAll(value.now());
    value.setNow(ARMED_AT + 100_000);
    value.records.value = [
      makeRecord({ activationEpoch: 9, confirmedAssumedAt: value.now() }),
    ];
    value.setNow(ARMED_AT + 200_000);

    expect((await value.fire()).kind).toBe("ready-for-unit-b");
    expect(value.runtime.value.lastUsedAt).toEqual([]);
  });

  // Every ledger by the same rule, so that adding one cannot leave it unpruned
  // — which is exactly what happened to `lastUsedAt`.
  it("is dropped with the session, along with everything else that named it", async () => {
    const value = fixture();
    await value.coordinator.noteUsed(slot);
    await value.fire();
    value.setNow(ARMED_AT + 1_000);
    await value.fire();
    expect(value.runtime.value.lastUsedAt).toHaveLength(1);
    expect(value.runtime.value.lastFiredAt).toHaveLength(1);
    expect(value.runtime.value.refusals).toHaveLength(1);

    value.records.value = [];
    await value.coordinator.reconcileAll(value.now());

    expect(value.runtime.value.lastUsedAt).toEqual([]);
    expect(value.runtime.value.lastFiredAt).toEqual([]);
    expect(value.runtime.value.refusals).toEqual([]);
  });
});

// THE FLOOR IS A FACT ABOUT THE SLOT, and stays one.
//
// It is a rate limit on AWS issuing sessions into that slot. A renewal REPLACES
// the session in it, so a new activation is the case the floor exists to catch:
// counted per activation, the loop it was measured stopping would be free to
// run again.
describe("The sixty-second floor", () => {
  it("still holds when the session in the slot is a new one", async () => {
    const value = fixture();
    await value.fire();
    value.setNow(ARMED_AT + 1_000);
    value.records.value = [makeRecord({ activationEpoch: 4 })];

    expect(await value.fire()).toEqual({
      kind: "cancelled",
      reason: "renewal-ineffective",
    });
  });
});

// WHICH ATTEMPT FAILED, AND WHY. A history, so an attempt against the session
// that used to be in a slot must never be read as one against the session that
// is there now.
describe("An attention record for an earlier session in the slot", () => {
  it("is not attributed to the session that is there now", async () => {
    const value = fixture();
    await value.fire();
    value.setNow(ARMED_AT + 1_000);
    await value.fire();

    value.setNow(ARMED_AT + 2_000);
    value.records.value = [makeRecord({ activationEpoch: 4 })];
    await value.fire();

    const attention = value.operations.value.attention;
    expect(attention).toHaveLength(2);
    const current = currentInstance(value);
    expect(
      attention.filter((item) => {
        const ref = attentionInstanceRefOf(item.subject);
        return ref !== null && sameSessionInstance(ref, current);
      }),
    ).toHaveLength(1);
    expect(attention[0].subject).toEqual({
      kind: "instance",
      ref: { identitySlotKey: slot, activationEpoch: 3 },
    });
  });

  // `legacy-slot` is a reading of what an older build left behind, never a
  // decision this build makes: a coordinator writing one would be discarding an
  // activation it is holding.
  it("names an activation on every row this build writes", async () => {
    const value = fixture();
    await value.fire();
    value.setNow(ARMED_AT + 1_000);
    await value.fire();
    value.setNow(ARMED_AT + 2_000);
    value.records.value = [makeRecord({ activationEpoch: 4 })];
    await value.fire();

    expect(
      value.operations.value.attention.map((item) => item.subject.kind),
    ).toEqual(["instance", "instance"]);
  });
});

// WHY NOTHING WAS ARMED, said once and repeated never — where "once" is once
// per thing the reader could be told, not once per slot.
describe("A reason nothing was scheduled", () => {
  it("is said again for a new session in the same slot", async () => {
    const value = fixture({ autoRenew: false });
    await value.coordinator.reconcileAll(value.now());
    await value.coordinator.reconcileAll(value.now());
    expect(value.noted).toHaveLength(1);

    value.records.value = [makeRecord({ activationEpoch: 4 })];
    await value.coordinator.reconcileAll(value.now());

    expect(value.noted).toHaveLength(2);
    expect(value.noted.map((item) => item.reason)).toEqual([
      "not-enabled",
      "not-enabled",
    ]);
  });

  it("is said again for the same session read through another profile", async () => {
    const value = fixture({ autoRenew: false });
    await value.coordinator.reconcileAll(value.now());
    expect(value.noted).toHaveLength(1);

    value.records.value = [makeRecord({ matchedProfileName: "other" })];
    await value.coordinator.reconcileAll(value.now());

    expect(value.noted.map((item) => item.profile)).toEqual([
      "target",
      "other",
    ]);
  });
});

// WHAT A BROWSER THAT UPDATED MID-SESSION IS STILL HOLDING.
//
// The version before this one governed operations and attention with one
// number, and was moved with no migration on the reasoning that both are
// in-flight state a sixty-second TTL clears. Attention has no TTL: it is the
// twenty-line answer to "why did the renewal not happen", and reading it as
// nothing known emptied it in silence.
describe("A renewal operation state the previous version wrote", () => {
  const v1 = () => ({
    schemaVersion: 1,
    operations: [],
    attention: [
      {
        schemaVersion: 1,
        profileName: "target",
        targetIdentitySlotKey: slot,
        reason: "capacity-full",
        recordedAt: 900_000,
      },
      {
        schemaVersion: 1,
        profileName: "target",
        targetIdentitySlotKey: slot,
        reason: "reauth-required",
        recordedAt: 950_000,
      },
    ],
  });

  it("keeps every attempt it already recorded", () => {
    const migrated = migrateRenewalOperationState(v1());

    expect(migrated?.attention.map((item) => item.reason)).toEqual([
      "capacity-full",
      "reauth-required",
    ]);
    expect(migrated?.attention.map((item) => item.recordedAt)).toEqual([
      900_000, 950_000,
    ]);
  });

  // A slot is REUSED, so the activation cannot be recovered — and an invented
  // one would do exactly the misattribution the subject exists to prevent. The
  // slot itself IS recovered: version 1 recorded one, and it is what a reader
  // lines the row up against.
  it("keeps the slot each one named, and says no activation is known", () => {
    expect(
      migrateRenewalOperationState(v1())?.attention.map((item) => item.subject),
    ).toEqual([
      { kind: "legacy-slot", identitySlotKey: slot },
      { kind: "legacy-slot", identitySlotKey: slot },
    ]);
    expect(
      migrateRenewalOperationState(v1())?.attention.map((item) =>
        attentionInstanceRefOf(item.subject),
      ),
    ).toEqual([null, null]);
  });

  it("keeps the rows it can read when one of them is from a version nothing here wrote", () => {
    const state = v1();
    state.attention.push({ ...state.attention[0], schemaVersion: 99 });

    expect(migrateRenewalOperationState(state)?.attention).toHaveLength(2);
  });

  it("is nothing at all when the state itself is a version nothing here wrote", () => {
    expect(
      migrateRenewalOperationState({ ...v1(), schemaVersion: 99 }),
    ).toBeNull();
  });

  // Salvaging row by row is what produces a collection the validator refuses,
  // and refusing the collection throws away every row in it — including the
  // attention this migration exists to keep.
  it("leaves a legal collection behind, rather than one nothing can read", () => {
    const migrated = migrateRenewalOperationState({
      schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
      operations: [],
      attention: Array.from({ length: 40 }, (_, index) => ({
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        profileName: "target",
        subject: { kind: "legacy-slot", identitySlotKey: slot },
        reason: "capacity-full",
        recordedAt: 900_000 + index,
      })),
    });

    expect(migrated?.attention).toHaveLength(20);
    expect(migrated?.attention.at(-1)?.recordedAt).toBe(900_039);
  });
});
