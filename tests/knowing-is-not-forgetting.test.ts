import { describe, expect, it } from "vitest";
import {
  attentionInstanceRefOf,
  migrateRenewalOperationState,
  renewalAlarmName,
  renewalAttentionRecord,
  RENEWAL_OPERATION_SCHEMA_VERSION,
  RENEWAL_SCHEMA_VERSION,
} from "../src/domain/renewal";
import { sameSessionInstance } from "../src/domain/session";
import {
  createLifecycleOperation,
  createRecovery,
} from "../src/domain/lifecycle";
import { ChromeStorageRenewalRuntimeRepository } from "../src/infrastructure/renewal-runtime-repository";
import { ChromeStorageRenewalOperationRepository } from "../src/infrastructure/renewal-operation-repository";
import {
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { collectStateReport } from "../src/application/state-report";
import { storeHolding } from "./session-snapshot-surfaces";
import { renderStateReport } from "../src/domain/state-report";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";

const slot = "console.aws.amazon.com|target" as const;
const otherSlot = "console.aws.amazon.com|other" as const;

const store = (initial: Record<string, unknown> = {}) => {
  const values: Record<string, unknown> = { ...initial };
  return {
    values,
    async get(key: string | string[]) {
      const keys = Array.isArray(key) ? key : [key];
      return Object.fromEntries(
        keys.flatMap((name) => (name in values ? [[name, values[name]]] : [])),
      );
    },
    async set(patch: Record<string, unknown>) {
      Object.assign(values, patch);
    },
  } as unknown as chrome.storage.StorageArea & {
    values: Record<string, unknown>;
  };
};

const sink = () => {
  const events: ProviderDiagnosticEvent[] = [];
  return {
    events,
    async append(event: ProviderDiagnosticEvent) {
      events.push(event);
    },
  };
};

// A ROW THAT NAMES A SLOT AND NO ACTIVATION IS A ROW THAT KNOWS SOMETHING.
//
// The version before this one wrote `null` for it. Refusing to invent an
// activation was right; throwing the slot away with it was not, and it left a
// reader asking "which of my sessions was this" with nothing to line the row up
// against.
describe("An attention record an older build wrote", () => {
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
    ],
  });

  it("keeps the slot it named", () => {
    const migrated = migrateRenewalOperationState(v1());

    expect(migrated?.attention[0].subject).toEqual({
      kind: "legacy-slot",
      identitySlotKey: slot,
    });
  });

  // A slot is REUSED. What is in it now may be a different session entirely,
  // and attributing a failed attempt to it is the misattribution the `instance`
  // form exists to prevent.
  it("is not attributed to whatever holds that slot now", () => {
    const subject = migrateRenewalOperationState(v1())!.attention[0].subject;

    expect(attentionInstanceRefOf(subject)).toBeNull();
    const current = { identitySlotKey: slot, activationEpoch: 4 };
    const ref = attentionInstanceRefOf(subject);
    expect(ref !== null && sameSessionInstance(ref, current)).toBe(false);
  });

  it("reaches the report the reader pastes, slot and all", async () => {
    const session = store({
      "session.renewalRuntime": {
        paused: false,
        entries: [],
        refusals: [],
        unscheduled: [],
      },
      "renewal.operations": migrateRenewalOperationState(v1()),
    });
    const report = await collectStateReport({
      local: store(),
      session,
      inspectStore: storeHolding(),
      product: { version: "0", revision: "0", commit: null, modified: null },
      now: () => 1_000_000,
    });

    expect(report.renewal?.attention).toEqual([
      {
        slot,
        profile: "target",
        reason: "capacity-full",
        at: 900_000,
      },
    ]);
    const rendered = renderStateReport(report);
    expect(rendered).toContain(slot);
    expect(rendered).toContain("capacity-full");
  });
});

// `legacy-slot` IS A READING OF THE PAST, NEVER A DECISION OF THE PRESENT.
describe("The record this build writes", () => {
  it("names the activation, because that is what it was given", () => {
    const record = renewalAttentionRecord({
      profileName: "target",
      target: { identitySlotKey: slot, activationEpoch: 3 },
      reason: "capacity-full",
      recordedAt: 1_000,
    });

    expect(record.subject).toEqual({
      kind: "instance",
      ref: { identitySlotKey: slot, activationEpoch: 3 },
    });
    expect(record.schemaVersion).toBe(RENEWAL_OPERATION_SCHEMA_VERSION);
  });

  // The only factory takes a SESSION, so nothing in this build can reach for
  // the weaker form — a coordinator that did would be discarding an activation
  // it is holding.
  it("cannot be asked for a slot with no activation", () => {
    renewalAttentionRecord({
      profileName: "target",
      // @ts-expect-error a slot alone is not a session instance
      target: { identitySlotKey: slot },
      reason: "capacity-full",
      recordedAt: 1_000,
    });
  });
});

const runtimeEntry = (identitySlotKey: string) => ({
  schemaVersion: RENEWAL_SCHEMA_VERSION,
  alarmName: renewalAlarmName(identitySlotKey as typeof slot),
  configurationRevision: 1,
  profileName: "target",
  generation: 1,
  target: { identitySlotKey, activationEpoch: 1 },
  sourceInstance: null,
  targetTabIds: [],
  scheduledAt: 1_000,
  expiresAt: null,
  source: "reissue",
});

// THE SAME RULE IN EVERY STORE: a container this build has never seen is not
// read at all; a row it cannot read costs its own row and says so.
describe("A renewal runtime an older build left behind", () => {
  it("is not read at all when the container is a version nothing here wrote", async () => {
    const area = store({
      "session.renewalRuntime": {
        schemaVersion: 99,
        paused: true,
        entries: [runtimeEntry(slot)],
        refusals: [],
        unscheduled: [],
        lastFiredAt: [],
      },
    });
    const diagnostics = sink();

    const state = await new ChromeStorageRenewalRuntimeRepository(
      area,
      diagnostics,
    ).read();

    expect(state.entries).toEqual([]);
    expect(state.paused).toBe(false);
    // Nothing was dropped: nothing was read. Reporting a row here would claim
    // this build had looked at one.
    expect(diagnostics.events).toEqual([]);
  });

  it("loses only the row it cannot read, and says which ledger lost it", async () => {
    const area = store({
      "session.renewalRuntime": {
        schemaVersion: RENEWAL_SCHEMA_VERSION,
        paused: false,
        entries: [runtimeEntry(slot), { schemaVersion: 99 }],
        refusals: [],
        unscheduled: [],
        lastFiredAt: [{ targetIdentitySlotKey: otherSlot, at: 5 }],
      },
    });
    const diagnostics = sink();

    const state = await new ChromeStorageRenewalRuntimeRepository(
      area,
      diagnostics,
    ).read();

    expect(state.entries.map((entry) => entry.target.identitySlotKey)).toEqual([
      slot,
    ]);
    expect(state.lastFiredAt).toHaveLength(1);
    expect(diagnostics.events).toHaveLength(1);
    expect(diagnostics.events[0].code).toBe("RENEWAL_RUNTIME_ROW_DROPPED");
    expect(diagnostics.events[0].detail).toBe("code=entry");
  });
});

describe("A renewal operation state an older build left behind", () => {
  const attention = (recordedAt: number) => ({
    schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
    profileName: "target",
    subject: {
      kind: "instance",
      ref: { identitySlotKey: slot, activationEpoch: 1 },
    },
    reason: "capacity-full",
    recordedAt,
  });

  it("is not read at all when the container is a version nothing here wrote", async () => {
    const area = store({
      "renewal.operations": {
        schemaVersion: 99,
        operations: [],
        attention: [attention(900_000)],
      },
    });
    const diagnostics = sink();

    const state = await new ChromeStorageRenewalOperationRepository(
      area,
      diagnostics,
    ).read();

    expect(state.attention).toEqual([]);
    expect(diagnostics.events).toEqual([]);
  });

  it("loses only the row it cannot read, and says it was an attention record", async () => {
    const area = store({
      "renewal.operations": {
        schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
        operations: [],
        attention: [attention(900_000), { schemaVersion: 99 }],
      },
    });
    const diagnostics = sink();

    const state = await new ChromeStorageRenewalOperationRepository(
      area,
      diagnostics,
    ).read();

    expect(state.attention.map((item) => item.recordedAt)).toEqual([900_000]);
    expect(diagnostics.events).toHaveLength(1);
    expect(diagnostics.events[0].code).toBe("RENEWAL_OPERATION_ROW_DROPPED");
    expect(diagnostics.events[0].detail).toBe("code=attention");
  });
});

describe("A lifecycle store an older build left behind", () => {
  const operation = createLifecycleOperation({
    operationId: "operation-1",
    kind: "multi_session_enable",
    configurationRevision: 1,
    requestedAt: 1_000,
  });

  it("is not read at all when the container is a version nothing here wrote", async () => {
    const area = store({
      "lifecycle.pending": { schemaVersion: 99, items: [operation] },
    });
    const diagnostics = sink();

    const items = await new ChromeStorageLifecycleRepository(
      area,
      diagnostics,
    ).read(1_100);

    expect(items).toEqual([]);
    expect(diagnostics.events).toEqual([]);
  });

  // One unreadable row used to answer `[]`, which is exactly what a browser
  // with nothing in flight answers — so a reader waiting on a sign-out was
  // waiting on a store that had quietly said it held nothing.
  it("loses only the row it cannot read, and keeps the operation beside it", async () => {
    const area = store({
      "lifecycle.pending": {
        schemaVersion: 1,
        items: [operation, { schemaVersion: 99 }],
      },
    });
    const diagnostics = sink();

    const items = await new ChromeStorageLifecycleRepository(
      area,
      diagnostics,
    ).read(1_100);

    expect(items.map((item) => item.operationId)).toEqual(["operation-1"]);
    expect(diagnostics.events).toHaveLength(1);
    expect(diagnostics.events[0].code).toBe("LIFECYCLE_ROW_DROPPED");
    expect(diagnostics.events[0].detail).toBe("code=operation");
  });
});

describe("A recovery store an older build left behind", () => {
  const recovery = createRecovery({
    operationId: "recovery-1",
    tabId: 7,
    targetProfileName: "target",
    targetIdentitySlotKey: slot,
    generationBefore: 1,
    activationEpochBefore: 1,
    returnUrl: "https://target.us-east-1.console.aws.amazon.com/console/home",
    capturedAt: 1_000,
  });

  it("is not read at all when the container is a version nothing here wrote", async () => {
    const area = store({
      "session.recovery": {
        schemaVersion: 99,
        recoveries: [recovery],
        tabs: [],
      },
    });
    const diagnostics = sink();

    const value = await new ChromeStorageRecoveryRepository(
      area,
      diagnostics,
    ).read(1_100);

    expect(value.recoveries).toEqual([]);
    expect(diagnostics.events).toEqual([]);
  });

  it("loses only the row it cannot read, and says a recovery lost it", async () => {
    const area = store({
      "session.recovery": {
        schemaVersion: 1,
        recoveries: [recovery, { schemaVersion: 99 }],
        tabs: [],
      },
    });
    const diagnostics = sink();

    const value = await new ChromeStorageRecoveryRepository(
      area,
      diagnostics,
    ).read(1_100);

    expect(value.recoveries.map((item) => item.operationId)).toEqual([
      "recovery-1",
    ]);
    expect(diagnostics.events).toHaveLength(1);
    expect(diagnostics.events[0].code).toBe("LIFECYCLE_ROW_DROPPED");
    expect(diagnostics.events[0].detail).toBe("code=recovery");
  });
});
