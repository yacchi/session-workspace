import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { parseIni } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  ASSUMED_CHAINED_SESSION_MS,
  chooseRenewalSchedule,
  renewalPathTo,
  emptyRenewalRuntime,
  migrateRenewalRuntimeState,
  RENEWAL_SCHEMA_VERSION,
  renewalAlarmName,
  validateRenewalExecution,
  validateRenewalRuntimeState,
  type RenewalRuntimeEntry,
} from "../src/domain/renewal";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import { ConfigurationService } from "../src/application/configuration-service";
import { RenewalCoordinator } from "../src/application/renewal-coordinator";
import type { AwsSessionRecord } from "../src/domain/session";
import { legacySlotSourceRef } from "../src/domain/session";
import type { SessionRegistryRepository } from "../src/infrastructure/session-registry-repository";
import type { RenewalAlarms } from "../src/infrastructure/renewal-alarms";
import type { RenewalRuntimeRepository } from "../src/infrastructure/renewal-runtime-repository";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  renewBeforeMs,
} from "../src/domain/ui-settings";
// The reader's margin, in the shape the coordinator hands it over: how long
// before an expiry a renewal is armed. A setting now, because the length it is
// subtracted from differs by path.
const RENEW_BEFORE = renewBeforeMs(DEFAULT_RENEW_BEFORE_MINUTES);

const target = "console.aws.amazon.com|target" as const;
const source = "console.aws.amazon.com|source" as const;
const makeRecord = (
  overrides: Partial<AwsSessionRecord> = {},
): AwsSessionRecord => ({
  identitySlotKey: target,
  originalProvenance: "managed_role",
  generation: 2,
  activationEpoch: 3,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: {
    accountId: "123456789012",
    accountName: null,
    principal: "arn:aws:iam::123456789012:role/Target",
  },
  matchedProfileName: "target",
  matchConfidence: "confirmed",
  credentialSourceProfileName: "source",
  credentialSourceSlotKey: source,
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
  expiresAt: 2_000_000,
  expirationSource: "exact",
  status: "active",
  ...overrides,
});
const active = (autoRenew = true): ActiveConfiguration => {
  const graph = resolveConfiguration(
    parseIni(
      `[source]\naws_account_id = 111111111111\n\n[target]\nrole_arn = arn:aws:iam::123456789012:role/Target\nsource_profile = source\nsws_auto_renew = ${autoRenew}\n`,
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
const repo = (value: ActiveConfiguration | null): ConfigurationRepository => ({
  read: vi.fn(async () => value),
  write: vi.fn(async () => undefined),
});
const runtimeRepo = (
  initial = emptyRenewalRuntime(),
): RenewalRuntimeRepository & {
  value: ReturnType<typeof emptyRenewalRuntime>;
} => {
  const result = {
    value: structuredClone(initial),
    read: vi.fn(async () => structuredClone(result.value)),
    write: vi.fn(async (next: ReturnType<typeof emptyRenewalRuntime>) => {
      result.value = structuredClone(next);
    }),
  };
  return result;
};
const sessionRepo = (record: AwsSessionRecord): SessionRegistryRepository => ({
  read: vi.fn(async () => [structuredClone(record)]),
  commit: vi.fn(async (mutate) => mutate([structuredClone(record)])),
});
const alarms = (): RenewalAlarms & {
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

describe("Phase 5 Unit A renewal policy and scheduling", () => {
  it("schedules only an exact enabled target at expiry minus ten minutes", () => {
    const result = chooseRenewalSchedule(
      active(),
      "target",
      makeRecord(),
      1_000_000,
      RENEW_BEFORE,
    );
    expect(result).toEqual({
      kind: "schedule",
      source: "exact-expiry",
      fireAt: 1_400_000,
      expiresAt: 2_000_000,
    });
    expect(
      chooseRenewalSchedule(
        active(false),
        "target",
        makeRecord(),
        1_000_000,
        RENEW_BEFORE,
      ),
    ).toEqual({ kind: "none", reason: "not-enabled" });
    expect(
      chooseRenewalSchedule(
        active(),
        "other",
        makeRecord(),
        1_000_000,
        RENEW_BEFORE,
      ),
    ).toEqual({ kind: "none", reason: "not-enabled" });
  });
  // Ten minutes before an expiry eight minutes away is a time that has passed,
  // and an alarm set for a past time fires at once. Firing at once is right —
  // the session is inside its last ten minutes — but it must be an instant that
  // MOVES, or the firing rearms at the same past instant and the pair spins.
  // That is what happened live on 2026-08-04, paired with a renewal that left
  // the recorded expiry standing still.
  it("never places the firing behind now, even when the expiry is ahead of it", () => {
    const nearlyDue = makeRecord({ expiresAt: 2_000_000 });
    const now = 1_960_000; // 40s to expiry: ten minutes earlier is long gone.
    expect(
      chooseRenewalSchedule(active(), "target", nearlyDue, now, RENEW_BEFORE),
    ).toEqual({
      kind: "schedule",
      source: "exact-expiry",
      fireAt: now,
      expiresAt: 2_000_000,
    });
  });
  // The defect a reader hit in real use: signed in through Identity Center,
  // set to issue, and the session simply ended — AWS's own "you have been
  // signed out" dialog, with no warning, because nothing was ever scheduled.
  // An issued session is the floor of its own chain and always will be, so the
  // gate that asks which session it was assumed FROM was refusing the one kind
  // that can always be renewed. 実測 2026-08-21。
  it("schedules an issued session, which has no session below it to renew from", () => {
    const issued = makeRecord({
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      credentialOrigin: "issue",
      originalProvenance: "unknown",
      expiresAt: 2_000_000,
      expirationSource: "issued",
    });

    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        issued,
        1_000_000,
        RENEW_BEFORE,
      ),
    ).toEqual({
      kind: "schedule",
      source: "reissue",
      fireAt: 1_400_000,
      expiresAt: 2_000_000,
    });
  });

  // The same record entered by switching still has to be refused: a switch is
  // renewed by being posted again FROM somewhere, and there is nowhere.
  it("still refuses a switched session that has no source", () => {
    const orphan = makeRecord({
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      originalProvenance: "unknown",
    });

    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        orphan,
        1_000_000,
        RENEW_BEFORE,
      ),
    ).toEqual({ kind: "none", reason: "source-unavailable" });
  });

  // Issuing again needs a deadline to be scheduled against, and only the
  // issuer knows it — a switch's hour is not an issued session's life.
  it("does not schedule an issued session nothing stated an expiry for", () => {
    const undated = makeRecord({
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      credentialOrigin: "issue",
      originalProvenance: "unknown",
      expiresAt: null,
      expirationSource: "unknown",
    });

    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        undated,
        1_000_000,
        RENEW_BEFORE,
      ),
    ).toEqual({ kind: "none", reason: "unknown-expiry" });
  });

  it("uses only a confirmed chained timer and never schedules unknown activations", () => {
    const chained = makeRecord({
      expiresAt: null,
      expirationSource: "chained-timer",
      confirmedAssumedAt: 1_000_000,
    });
    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        chained,
        1_100_000,
        RENEW_BEFORE,
      ),
    ).toEqual({
      kind: "schedule",
      source: "chained-timer",
      fireAt: 4_000_000,
      expiresAt: null,
    });
    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        makeRecord({
          expiresAt: null,
          expirationSource: "unknown",
          confirmedAssumedAt: null,
        }),
        1_000_000,
        RENEW_BEFORE,
      ),
    ).toEqual({ kind: "none", reason: "unknown-expiry" });
  });
  it("validates session runtime after JSON serialization and rejects malformed values", () => {
    const entry: RenewalRuntimeEntry = {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(target),
      configurationRevision: 4,
      profileName: "target",
      generation: 2,
      target: { identitySlotKey: target, activationEpoch: 3 },
      sourceInstance: legacySlotSourceRef(source),
      targetTabIds: [7],
      scheduledAt: 1_400_000,
      expiresAt: 2_000_000,
      source: "exact-expiry",
    };
    const roundTrip = JSON.parse(
      JSON.stringify({
        schemaVersion: RENEWAL_SCHEMA_VERSION,
        paused: false,
        entries: [entry],
        refusals: [],
        unscheduled: [],
        lastFiredAt: [],
      }),
    );
    expect(validateRenewalRuntimeState(roundTrip)).toBe(true);
    expect(
      validateRenewalRuntimeState({
        ...roundTrip,
        entries: [{ ...entry, targetTabIds: [] }],
      }),
    ).toBe(false);
    expect(validateRenewalRuntimeState({ ...roundTrip, extra: true })).toBe(
      false,
    );
    // STATE WRITTEN BY THE PREVIOUS VERSION. `lastUsedAt` arrived after this
    // shape was already on people's machines, and an extension can update
    // mid-session — so the field is optional and its absence is read as
    // "nothing known about use". Requiring it would throw the whole stored
    // state away for every reader at once, which is the failure `exact-keys.ts`
    // exists to remember.
    expect(validateRenewalRuntimeState(roundTrip)).toBe(true);
    expect("lastUsedAt" in roundTrip).toBe(false);
    expect(validateRenewalRuntimeState({ ...roundTrip, lastUsedAt: [] })).toBe(
      true,
    );
    // Optional is not "anything". A present one is still checked.
    expect(
      validateRenewalRuntimeState({ ...roundTrip, lastUsedAt: [{ at: 1 }] }),
    ).toBe(false);
  });
  it("cancels alarms and runtime for false policy, removed tabs, and pause", async () => {
    const record = makeRecord();
    const runtime = runtimeRepo();
    const clock = alarms();
    const coordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo(record),
      runtime,
      clock,
      async () => RENEW_BEFORE,
    );
    await coordinator.schedule("target", 1_000_000);
    await coordinator.setPaused(true);
    await expect(coordinator.schedule("target", 1_000_000)).resolves.toEqual({
      kind: "cancelled",
      reason: "paused",
    });
    expect(runtime.value.entries).toHaveLength(0);
    expect(clock.cleared).toContain(renewalAlarmName(target));
    const falseRuntime = runtimeRepo();
    const falseAlarms = alarms();
    const falseCoordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active(false))),
      sessionRepo(record),
      falseRuntime,
      falseAlarms,
      async () => RENEW_BEFORE,
    );
    await falseCoordinator.schedule("target", 1_000_000);
    expect(falseRuntime.value.entries).toHaveLength(0);
    const removedRuntime = runtimeRepo();
    const removedAlarms = alarms();
    const removedCoordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo({ ...record, tabIds: [] }),
      removedRuntime,
      removedAlarms,
      async () => RENEW_BEFORE,
    );
    await removedCoordinator.reconcileAll(1_000_000);
    expect(removedRuntime.value.entries).toHaveLength(0);
  });
  it("serializes pause with reconciliation so cancellation cannot be lost", async () => {
    const runtime = runtimeRepo();
    const clock = alarms();
    let releaseCreate!: () => void;
    let createStarted!: () => void;
    const createReady = new Promise<void>((resolve) => {
      createStarted = resolve;
    });
    const createFinished = new Promise<void>((resolve) => {
      releaseCreate = resolve;
    });
    clock.create = vi.fn(async (name: string, when: number) => {
      createStarted();
      await createFinished;
      clock.created.set(name, when);
    });
    const coordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo(makeRecord()),
      runtime,
      clock,
      async () => RENEW_BEFORE,
    );

    const reconciliation = coordinator.reconcileAll(1_000_000);
    await createReady;
    const pause = coordinator.setPaused(true);
    await Promise.resolve();
    expect(runtime.value.paused).toBe(false);
    releaseCreate();
    await Promise.all([reconciliation, pause]);

    expect(runtime.value.paused).toBe(true);
    expect(runtime.value.entries).toHaveLength(0);
    expect(clock.cleared).toContain(renewalAlarmName(target));
  });
  it("serializes two reconciliation triggers across runtime mutations", async () => {
    const initial = emptyRenewalRuntime();
    const runtime = runtimeRepo(initial);
    let activeReads = 0;
    let maximumConcurrentReads = 0;
    runtime.read = vi.fn(async () => {
      activeReads += 1;
      maximumConcurrentReads = Math.max(maximumConcurrentReads, activeReads);
      await Promise.resolve();
      activeReads -= 1;
      return structuredClone(runtime.value);
    });
    const coordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo(makeRecord()),
      runtime,
      alarms(),
      async () => RENEW_BEFORE,
    );

    await Promise.all([
      coordinator.reconcileAll(1_000_000),
      coordinator.reconcileAll(1_000_000),
    ]);

    expect(maximumConcurrentReads).toBe(1);
    expect(runtime.value.entries).toHaveLength(1);
  });
  it("wires renewal reconciliation after serialized session observation", () => {
    const source = readFileSync(
      new URL("../src/background/service-worker.ts", import.meta.url),
      "utf8",
    );
    const reconcileStart = source.indexOf("reconcile = (tabId?: number)");
    const observation = source.indexOf(
      "coordinateSessionWorkspace",
      reconcileStart,
    );
    const renewal = source.indexOf(
      "await renewal.reconcileAll()",
      reconcileStart,
    );
    expect(observation).toBeGreaterThan(reconcileStart);
    expect(renewal).toBeGreaterThan(observation);
    expect(source).not.toContain("void renewal.reconcileAll()");
  });
  // A refusal that is a property of the configuration must not come back round.
  //
  // Cancelling the entry does not stop it: the next reconcile rebuilds it from
  // the same still-valid record, and by then the fire time is in the PAST, so
  // Chrome fires it at once. Measured over an hour against a real Console —
  // twenty identical refusals in nine minutes, paced only by Chrome's
  // one-minute alarm floor, each one overwriting the ring somebody would read.
  it("does not arm a renewal it has already refused for this session", async () => {
    const record = makeRecord();
    const runtime = runtimeRepo({
      ...emptyRenewalRuntime(),
      refusals: [
        {
          target: {
            identitySlotKey: target,
            activationEpoch: record.activationEpoch,
          },
          generation: record.generation,
          configurationRevision: active().revision,
          reason: "source-unavailable",
        },
      ],
    });
    const clock = alarms();
    const coordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo(record),
      runtime,
      clock,
      async () => RENEW_BEFORE,
    );

    await coordinator.reconcileAll(1_000_000);

    expect(clock.created.size).toBe(0);
    expect(runtime.value.entries).toEqual([]);
    // Kept, because the thing it refused has not changed.
    expect(runtime.value.refusals).toHaveLength(1);
  });

  // What DOES change the answer: a new session in that slot, or a new
  // configuration. Any of those and there is something to try again.
  it.each([
    { name: "the session was renewed", patch: { activationEpoch: 4 } },
    { name: "the session was replaced", patch: { generation: 3 } },
  ])("arms it again once $name", async ({ patch }) => {
    const record = makeRecord(patch);
    const runtime = runtimeRepo({
      ...emptyRenewalRuntime(),
      refusals: [
        {
          target: { identitySlotKey: target, activationEpoch: 3 },
          generation: 2,
          configurationRevision: active().revision,
          reason: "source-unavailable",
        },
      ],
    });
    const clock = alarms();
    const coordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo(record),
      runtime,
      clock,
      async () => RENEW_BEFORE,
    );

    await coordinator.reconcileAll(1_000_000);

    expect(clock.created.size).toBe(1);
    expect(runtime.value.entries).toHaveLength(1);
  });

  // A refusal for a session that is gone holds nothing back, so it goes too.
  it("forgets a refusal once its session is no longer tracked", async () => {
    const runtime = runtimeRepo({
      ...emptyRenewalRuntime(),
      refusals: [
        {
          target: { identitySlotKey: source, activationEpoch: 1 },
          generation: 1,
          configurationRevision: active().revision,
          reason: "source-unavailable",
        },
      ],
    });
    const coordinator = new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo(makeRecord()),
      runtime,
      alarms(),
      async () => RENEW_BEFORE,
    );

    await coordinator.reconcileAll(1_000_000);

    expect(runtime.value.refusals).toEqual([]);
  });

  it("re-reads and rejects every stale execution context", () => {
    const entry: RenewalRuntimeEntry = {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(target),
      configurationRevision: 4,
      profileName: "target",
      generation: 2,
      target: { identitySlotKey: target, activationEpoch: 3 },
      sourceInstance: legacySlotSourceRef(source),
      targetTabIds: [7],
      scheduledAt: 1_400_000,
      expiresAt: 2_000_000,
      source: "exact-expiry",
    };
    const checks: Array<
      [string, AwsSessionRecord, ActiveConfiguration | null]
    > = [
      ["stale revision", makeRecord(), { ...active(), revision: 5 }],
      ["stale profile", makeRecord({ matchedProfileName: "other" }), active()],
      ["stale generation", makeRecord({ generation: 9 }), active()],
      ["stale activation epoch", makeRecord({ activationEpoch: 9 }), active()],
      [
        "stale source",
        makeRecord({
          credentialSourceSlotKey:
            "console.aws.amazon.com|other" as typeof source,
        }),
        active(),
      ],
      [
        "stale target",
        makeRecord({
          identitySlotKey: "console.aws.amazon.com|other" as typeof target,
        }),
        active(),
      ],
      ["last target tab removed", makeRecord({ tabIds: [9] }), active()],
    ];
    for (const [name, record, configuration] of checks)
      expect(
        validateRenewalExecution(entry, configuration, record, false),
        name,
      ).toEqual({ ok: false, reason: expect.any(String) });
    expect(
      validateRenewalExecution(entry, active(), makeRecord(), true),
    ).toEqual({ ok: false, reason: "paused" });
    expect(
      validateRenewalExecution(entry, active(), makeRecord(), false),
    ).toEqual({ ok: true });
  });
});

// THE PATH A SESSION WAS BUILT ALONG, which is what renewing a chain follows.
//
// Not computed from the configuration and not chosen between the several a file
// might allow: each record names the session its credentials came from, so the
// path is the one that was actually taken, recorded as it was taken.
// A reissue names no source, and the stored runtime has to accept that. It did
// not: the type allowed null while the validator demanded a slot key, so the
// whole runtime failed validation the moment one was armed and the reconcile
// answered RENEWAL_RUNTIME_INVALID — no entry, no alarm, no renewal, and the
// reason sat in a code nothing explained. 実測 2026-08-21.
describe("A stored renewal entry for a session that was issued", () => {
  it("is valid with no source, because there is none", () => {
    const state = emptyRenewalRuntime();
    state.entries.push({
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(target),
      configurationRevision: 4,
      profileName: "target",
      generation: 2,
      target: { identitySlotKey: target, activationEpoch: 3 },
      sourceInstance: null,
      targetTabIds: [7],
      scheduledAt: 1_000,
      expiresAt: 2_000,
      source: "reissue",
    });

    expect(validateRenewalRuntimeState(state)).toBe(true);
  });
});

describe("The recorded path to a session", () => {
  const slot = (name: string) => `console.aws.amazon.com|${name}` as const;
  const link = (name: string, from: string | null): AwsSessionRecord =>
    makeRecord({
      identitySlotKey: slot(name),
      matchedProfileName: name,
      credentialSourceSlotKey: from ? slot(from) : null,
      credentialSourceActivationEpoch: null,
    });

  it("is one link for a role assumed straight from the sign-in", () => {
    const basis = link("basis", null);
    const role = link("role", "basis");

    expect(
      renewalPathTo(role, [basis, role]).map((r) => r.matchedProfileName),
    ).toEqual(["basis", "role"]);
  });

  // The same shape with more of it. n, not a different case.
  it("is the whole chain for a role assumed through others", () => {
    const basis = link("basis", null);
    const mid = link("mid", "basis");
    const tip = link("tip", "mid");

    expect(
      renewalPathTo(tip, [tip, mid, basis]).map((r) => r.matchedProfileName),
    ).toEqual(["basis", "mid", "tip"]);
  });

  // A link whose session is gone is where the walk stops: there is nothing to
  // renew from below it, and inventing a substitute would be choosing a path the
  // session was not built along.
  it("stops at the deepest link still held", () => {
    const mid = link("mid", "basis");
    const tip = link("tip", "mid");

    expect(
      renewalPathTo(tip, [tip, mid]).map((r) => r.matchedProfileName),
    ).toEqual(["mid", "tip"]);
  });

  // Storage can say anything, so the walk is bounded rather than trusting.
  it("does not walk a cycle for ever", () => {
    const a = link("a", "b");
    const b = link("b", "a");

    expect(renewalPathTo(a, [a, b])).toHaveLength(2);
  });
});

// A TAB IS THE TAB PATH'S REQUIREMENT, and nothing else's. Reissuing needs no
// tab at any point, so requiring one unarmed every issued session whose tabs
// had gone — which after a browser restart is all of them, because tab ids do
// not survive it. 実測 2026-08-21: a confirmed session five minutes from
// expiry, no schedule, and not one diagnostic saying why.
describe("Renewing a session nobody has a tab open on", () => {
  const issued = (overrides: Partial<AwsSessionRecord> = {}) =>
    makeRecord({
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      credentialOrigin: "issue",
      originalProvenance: "unknown",
      expirationSource: "issued",
      tabIds: [],
      ...overrides,
    });

  it("is still scheduled when it is issued", () => {
    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        issued(),
        1_000_000,
        RENEW_BEFORE,
      ),
    ).toMatchObject({ kind: "schedule", source: "reissue" });
  });

  it("passes the execution check with no tab of its own", () => {
    const record = issued();
    const entry: RenewalRuntimeEntry = {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(target),
      configurationRevision: 4,
      profileName: "target",
      generation: record.generation,
      target: {
        identitySlotKey: target,
        activationEpoch: record.activationEpoch,
      },
      sourceInstance: null,
      targetTabIds: [7],
      scheduledAt: 1_000,
      expiresAt: 2_000,
      source: "reissue",
    };

    expect(validateRenewalExecution(entry, active(), record, false)).toEqual({
      ok: true,
    });
  });

  // The tab path still needs its tab: it drives a page, and a page that is
  // gone cannot be driven.
  it("still refuses the tab path without one", () => {
    const record = makeRecord({ tabIds: [] });
    const entry: RenewalRuntimeEntry = {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(target),
      configurationRevision: 4,
      profileName: "target",
      generation: record.generation,
      target: {
        identitySlotKey: target,
        activationEpoch: record.activationEpoch,
      },
      sourceInstance: legacySlotSourceRef(source),
      targetTabIds: [7],
      scheduledAt: 1_000,
      expiresAt: 2_000,
      source: "exact-expiry",
    };

    expect(validateRenewalExecution(entry, active(), record, false)).toEqual({
      ok: false,
      reason: "no-target-tab",
    });
  });
});

// The third validator today that disagreed with its own type. A reissue drives
// no page, so its entry names no tabs — and the entry validator demanded at
// least one, which rejected it, which invalidated the WHOLE stored runtime.
// One tabless renewal took every other one down with it. 実測 2026-08-21.
describe("A stored reissue entry that names no tab", () => {
  it("is valid, and does not invalidate the runtime it sits in", () => {
    const state = emptyRenewalRuntime();
    state.entries.push({
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(target),
      configurationRevision: 4,
      profileName: "target",
      generation: 2,
      target: { identitySlotKey: target, activationEpoch: 3 },
      sourceInstance: null,
      targetTabIds: [],
      scheduledAt: 1_000,
      expiresAt: 2_000,
      source: "reissue",
    });

    expect(validateRenewalRuntimeState(state)).toBe(true);
  });

  // The tab path still names its tabs: it drives one, and an entry that names
  // none could never be executed.
  it("still requires them of the path that drives a page", () => {
    const state = emptyRenewalRuntime();
    state.entries.push({
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(target),
      configurationRevision: 4,
      profileName: "target",
      generation: 2,
      target: { identitySlotKey: target, activationEpoch: 3 },
      sourceInstance: legacySlotSourceRef(source),
      targetTabIds: [],
      scheduledAt: 1_000,
      expiresAt: 2_000,
      source: "exact-expiry",
    });

    expect(validateRenewalRuntimeState(state)).toBe(false);
  });
});

// THE MARGIN IS THE READER'S, and it is subtracted from whatever the expiry
// actually is. It was a constant in two places — ten minutes before a published
// expiry, and fifty minutes after a switch, which is the same ten minutes
// hidden inside an assumed hour. The length it is subtracted from differs by
// path: AWS publishes some, the issuer answers for others, and for a
// single-session Console there is nothing to read at all. 実測 2026-08-22.
describe("The margin kept before an expiry", () => {
  const TWENTY_FIVE = 25 * 60 * 1000;

  it("is subtracted from the expiry AWS published", () => {
    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        makeRecord({ expiresAt: 5_000_000, expirationSource: "exact" }),
        1_000_000,
        TWENTY_FIVE,
      ),
    ).toEqual({
      kind: "schedule",
      source: "exact-expiry",
      fireAt: 5_000_000 - TWENTY_FIVE,
      expiresAt: 5_000_000,
    });
  });

  it("is subtracted from the issuer's own answer", () => {
    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        makeRecord({
          credentialOrigin: "issue",
          credentialSourceSlotKey: null,
          credentialSourceActivationEpoch: null,
          credentialSourceProfileName: null,
          expiresAt: 5_000_000,
          expirationSource: "issued",
        }),
        1_000_000,
        TWENTY_FIVE,
      ),
    ).toMatchObject({ source: "reissue", fireAt: 5_000_000 - TWENTY_FIVE });
  });

  it("is subtracted from the assumed hour where nothing publishes one", () => {
    expect(
      chooseRenewalSchedule(
        active(),
        "target",
        makeRecord({
          expiresAt: null,
          expirationSource: "chained-timer",
          confirmedAssumedAt: 1_000_000,
        }),
        1_000_000,
        TWENTY_FIVE,
      ),
    ).toMatchObject({
      source: "chained-timer",
      fireAt: 1_000_000 + ASSUMED_CHAINED_SESSION_MS - TWENTY_FIVE,
    });
  });
});

// THE LOOP THAT ISSUED 21 SESSIONS IN 36 SECONDS.
//
// 実測 2026-08-22, on a live browser left running: an issued session came back
// with ten minutes on it — the Identity Center token it was minted from had
// about that much left — and the reader's margin was ten minutes too. So the
// renewal was due the moment it was armed, every time, and the alarm spun:
// issue, rearm, fire, issue. It stopped only when the record finally expired.
//
// Nothing was wrong with any single step. The loop lived in the arithmetic
// between them, and the fix is a rule about that arithmetic: a margin is never
// more than half the session it is subtracted from.
describe("a session shorter than the margin", () => {
  const TEN_MINUTES = 10 * 60 * 1000;
  const now = 1_000_000;

  const shortIssued = () =>
    makeRecord({
      credentialOrigin: "issue",
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      credentialSourceProfileName: null,
      confirmedAssumedAt: now,
      expiresAt: now + TEN_MINUTES,
      expirationSource: "issued",
    });

  it("is not renewed the instant it is armed", () => {
    const decision = chooseRenewalSchedule(
      active(),
      "target",
      shortIssued(),
      now,
      TEN_MINUTES,
    );

    expect(decision).toMatchObject({ kind: "schedule", source: "reissue" });
    // Half the session, so each renewal buys five minutes before the next is
    // due. Firing at `now` is what made it a loop.
    expect((decision as { fireAt: number }).fireAt).toBe(now + TEN_MINUTES / 2);
  });

  it("still keeps the reader's margin when the session is long enough", () => {
    const hour = 60 * 60 * 1000;
    const decision = chooseRenewalSchedule(
      active(),
      "target",
      makeRecord({
        credentialOrigin: "issue",
        credentialSourceSlotKey: null,
        credentialSourceActivationEpoch: null,
        credentialSourceProfileName: null,
        confirmedAssumedAt: now,
        expiresAt: now + hour,
        expirationSource: "issued",
      }),
      now,
      TEN_MINUTES,
    );

    expect((decision as { fireAt: number }).fireAt).toBe(
      now + hour - TEN_MINUTES,
    );
  });

  // The same arithmetic guards the switch path, which is scheduled from AWS's
  // own published expiry and can be just as short.
  it("caps the margin on a published expiry too", () => {
    const decision = chooseRenewalSchedule(
      active(),
      "target",
      makeRecord({
        confirmedAssumedAt: now,
        expiresAt: now + TEN_MINUTES,
        expirationSource: "exact",
      }),
      now,
      TEN_MINUTES,
    );

    expect(decision).toMatchObject({ source: "exact-expiry" });
    expect((decision as { fireAt: number }).fireAt).toBe(now + TEN_MINUTES / 2);
  });
});

describe("なぜ組まれなかったか、の言い方", () => {
  // 実測 2026-08-22: 切替 4 回で 18 行、うち 16 行が 1.5 秒に集中していた。
  // 組み直しは登録簿が書き換わるたびに走るので、理由が同じでも毎回書いていた。
  // 診断は輪なので、**押し出される証跡の方が高い。**
  it("同じ理由を二度書かない。理由が変われば書く", async () => {
    const runtime = runtimeRepo();
    const notes: { code: string; detail: { profile: string; code: string } }[] =
      [];
    const build = (autoRenew: boolean) =>
      new RenewalCoordinator(
        new ConfigurationService(repo(active(autoRenew))),
        sessionRepo(makeRecord()),
        runtime,
        alarms(),
        async () => RENEW_BEFORE,
        undefined,
        undefined,
        () => 1_000_000,
        () => "id",
        (code, detail) => notes.push({ code, detail }),
      );
    await build(false).reconcileAll(1_000_000);
    await build(false).reconcileAll(1_000_000);
    await build(false).reconcileAll(1_000_000);
    expect(notes).toHaveLength(1);
    expect(notes[0].detail.code).toBe("not-enabled");
    expect(runtime.value.unscheduled).toEqual([
      {
        target: { identitySlotKey: target, activationEpoch: 3 },
        profileName: "target",
        reason: "not-enabled",
      },
    ]);

    // 理由が変われば、それは新しい知らせ。
    const stale = makeRecord({ status: "ended" });
    await new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionRepo(stale),
      runtime,
      alarms(),
      async () => RENEW_BEFORE,
      undefined,
      undefined,
      () => 1_000_000,
      () => "id",
      (code, detail) => notes.push({ code, detail }),
    ).reconcileAll(1_000_000);
    // status が active でない記録は、そもそも組む対象に入らない。
    // 覚えていた理由も一緒に消える —— 消えなければ、次に本当に組まれなくなった
    // ときの一行が「前と同じ」に見えて黙る。
    expect(runtime.value.unscheduled).toEqual([]);
  });
});

// TWO LIVE SESSIONS OF ONE PROFILE, which the configuration allows and a slot
// key alone cannot tell apart.
//
// Everything a renewal carries used to be addressed by the slot, and the epoch
// travelled beside it as a separate number — so "the entry for this profile"
// was a question with two answers and no way to say which one had been asked.
describe("A profile holding two sessions at once", () => {
  const other = "console.aws.amazon.com|other" as const;
  const sessionsRepo = (
    ...records: AwsSessionRecord[]
  ): SessionRegistryRepository => ({
    read: vi.fn(async () => structuredClone(records)),
    commit: vi.fn(async (mutate) => mutate(structuredClone(records))),
  });

  it("arms one renewal per instance, each naming the one it was armed from", async () => {
    const first = makeRecord();
    const second = makeRecord({
      identitySlotKey: other,
      activationEpoch: 5,
      tabIds: [8],
    });
    const runtime = runtimeRepo();
    await new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionsRepo(first, second),
      runtime,
      alarms(),
      async () => RENEW_BEFORE,
    ).reconcileAll(1_000_000);

    expect(runtime.value.entries.map((entry) => entry.target)).toEqual(
      expect.arrayContaining([
        { identitySlotKey: target, activationEpoch: first.activationEpoch },
        { identitySlotKey: other, activationEpoch: second.activationEpoch },
      ]),
    );
  });

  it("will not run one instance's renewal against the other", async () => {
    const first = makeRecord();
    const second = makeRecord({
      identitySlotKey: other,
      activationEpoch: 5,
      tabIds: [8],
    });
    const runtime = runtimeRepo();
    await new RenewalCoordinator(
      new ConfigurationService(repo(active())),
      sessionsRepo(first, second),
      runtime,
      alarms(),
      async () => RENEW_BEFORE,
    ).reconcileAll(1_000_000);
    const armedForFirst = runtime.value.entries.find(
      (entry) => entry.target.identitySlotKey === target,
    ) as RenewalRuntimeEntry;

    expect(
      validateRenewalExecution(armedForFirst, active(), first, false),
    ).toEqual({ ok: true });
    expect(
      validateRenewalExecution(armedForFirst, active(), second, false),
    ).toEqual({ ok: false, reason: "stale-activation-epoch" });
  });
});

// WHAT A BROWSER THAT UPDATED MID-SESSION IS STILL HOLDING.
//
// This state lives in `chrome.storage.session`, so it outlives an extension
// reload and dies with the browser. The version before this one addressed a
// session by a bare slot key with the epoch beside it; nothing about that is
// lost in the move, so nothing here needs to be guessed — and rejecting it
// outright would cancel every armed renewal of a browser that updated.
describe("A renewal runtime the previous version wrote", () => {
  const v1 = () => ({
    schemaVersion: 1,
    paused: false,
    entries: [
      {
        schemaVersion: 1,
        alarmName: renewalAlarmName(target),
        configurationRevision: 4,
        profileName: "target",
        generation: 2,
        activationEpoch: 3,
        sourceIdentitySlotKey: source,
        targetIdentitySlotKey: target,
        targetTabIds: [7],
        scheduledAt: 1_400_000,
        expiresAt: 2_000_000,
        source: "exact-expiry",
      },
    ],
    refusals: [
      {
        targetIdentitySlotKey: target,
        generation: 2,
        activationEpoch: 3,
        configurationRevision: 4,
        reason: "source-unavailable",
      },
    ],
    unscheduled: [],
    lastFiredAt: [],
    lastUsedAt: [],
  });

  it("still names the same session it named before", () => {
    const migrated = migrateRenewalRuntimeState(v1());

    expect(migrated?.entries[0].target).toEqual({
      identitySlotKey: target,
      activationEpoch: 3,
    });
    expect(migrated?.entries[0].sourceInstance).toEqual(
      legacySlotSourceRef(source),
    );
    expect(migrated?.refusals[0].target).toEqual({
      identitySlotKey: target,
      activationEpoch: 3,
    });
    expect(validateRenewalRuntimeState(migrated)).toBe(true);
  });

  // One unreadable entry costs one alarm, which the next reconcile arms again
  // from the record. Rejecting the state costs every OTHER renewal in it.
  it("keeps the entries it can read when one of them is rubbish", () => {
    const state = v1();
    state.entries.push({
      ...state.entries[0],
      targetIdentitySlotKey: "not-a-slot-key" as typeof target,
    });

    expect(migrateRenewalRuntimeState(state)?.entries).toHaveLength(1);
  });

  it("is nothing at all when the version is one nothing here ever wrote", () => {
    expect(
      migrateRenewalRuntimeState({ ...v1(), schemaVersion: 99 }),
    ).toBeNull();
  });
});
