import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  createRecovery,
  PENDING_RECOVERY_SCHEMA_VERSION,
  type PendingRecovery,
} from "../src/domain/lifecycle";
import {
  AwsSessionRegistry,
  extractIdentitySlotKey,
  sessionInstanceRef,
  type ObservedIdentity,
} from "../src/domain/session";
import {
  createPendingTransition,
  PENDING_TRANSITION_SCHEMA_VERSION,
} from "../src/domain/transition";
import { ChromeStorageRecoveryRepository } from "../src/infrastructure/lifecycle-repository";
import { ChromeStoragePendingTransitionRepository } from "../src/infrastructure/transition-repository";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import { awsAnswered, listedAt } from "./landing-reads";

// A LANDING IS AN ANSWER AWS GAVE, NOT A NOTE THIS EXTENSION MADE TO ITSELF.
//
// The registry is a ledger: a row saying `active` is the last answer anybody
// happened to get, and nothing on it says when that was. Dating it with the
// clock of whoever is asking produces a value indistinguishable from an answer
// AWS gave at that instant — and the landing's floor, its ceiling and the
// stale checks are all read against exactly that date.

const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const targetIdentity: ObservedIdentity = {
  accountId: "222222222222",
  accountName: null,
  principal: "arn:aws:iam::222222222222:role/path/WorkingRole",
};
const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/path/WorkingRole
`;
const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision: 4,
    graph,
    diagnostics: graph.diagnostics,
  };
};

class MemoryTransitions implements PendingTransitionRepository {
  values = new Map<
    string,
    Parameters<PendingTransitionRepository["save"]>[0]
  >();
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: Parameters<PendingTransitionRepository["save"]>[0]) {
    this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: this.value[key] } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    this.value = { ...this.value, ...JSON.parse(JSON.stringify(value)) };
  }
}

const switching = (browser?: Partial<ElevationBrowser>) => {
  const sessions = new SessionService();
  const transitions = new MemoryTransitions();
  const notes: { code: string; detail: string | undefined }[] = [];
  // A clock far away from every reading below, so a value that came from it
  // rather than from AWS cannot pass for one that did.
  let now = 9_000;
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(),
      write: async () => undefined,
    }),
    sessions,
    transitions,
    {
      resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
      submitConsoleSwitch: async () => ({ ok: true, submittedAt: 9_100 }),
      ...browser,
    } as ElevationBrowser,
    () => now,
    () => "switch-1",
    undefined,
    {
      append: async (event) =>
        void notes.push({ code: event.code, detail: event.detail }),
    },
  );
  return {
    sessions,
    transitions,
    coordinator,
    notes,
    setNow: (value: number) => {
      now = value;
    },
  };
};

const awsSaidEmptyAt = (sessions: SessionService, observedAt: number): void => {
  sessions.observe(
    awsAnswered(observedAt),
    [],
    Object.values(active().graph.profilesByName),
    4,
  );
};
const awsSaidTargetHeldAt = (
  sessions: SessionService,
  observedAt: number,
): void => {
  sessions.observe(
    {
      ...awsAnswered(observedAt),
      current: {
        slotKey: targetKey,
        identity: targetIdentity,
        isCurrent: true,
        expiresAt: null,
      },
      awsReportedSessionCount: 1,
    },
    [{ id: 42, url: "https://target-slot.us-east-1.console.aws.amazon.com/" }],
    Object.values(active().graph.profilesByName),
    4,
  );
};

describe("the read a landing is derived from", () => {
  // The whole of what a landing claims is that a read nobody has says the slot
  // was empty. Where there is no such read the claim cannot be made at all, and
  // the confirmation says so rather than falling back on the ledger.
  it("makes no witness at all when AWS was never asked", async () => {
    const h = switching();

    await h.coordinator.startDirect("working");
    awsSaidTargetHeldAt(h.sessions, 9_200);
    h.setNow(9_300);

    expect(
      await h.coordinator.confirmConsoleObservation({
        tabId: 42,
        identitySlotKey: targetKey,
        identity: targetIdentity,
        observedAt: 9_250,
      }),
    ).toBeNull();
    expect(h.notes.map((note) => note.code)).toContain(
      "CONSOLE_SESSION_LANDING_UNWITNESSED",
    );
  });

  // AND WHERE AWS COULD NOT BE ASKED, the answer is the same as never asking.
  // "The list would not answer" is not "the slot was empty".
  it("makes no witness when the list refuses to answer", async () => {
    const h = switching({ observeSessions: async () => false });

    awsSaidEmptyAt(h.sessions, 900);
    await h.coordinator.startDirect("working");

    const [pending] = await h.transitions.readAll();
    expect(pending.occupancyBefore).toBeNull();
  });

  // THE MOMENT IS AWS'S, NOT THIS WORKER'S.
  //
  // The two clocks are 8_100ms apart here, and every check the landing is put
  // through — its floor, its ceiling, the order of the two reads — is measured
  // against whichever of them was stored. A worker that woke hours after the
  // answer it is describing would otherwise date that answer "now".
  it("dates the read by when AWS answered and not by when it was asked", async () => {
    const h = switching();

    awsSaidEmptyAt(h.sessions, 900);
    await h.coordinator.startDirect("working");

    const [pending] = await h.transitions.readAll();
    expect(pending.occupancyBefore?.observedAt).toBe(900);
    expect(pending.requestedAt).toBe(9_000);
  });
});

describe("an observation and a confirmation of the same arrival", () => {
  const identity: ObservedIdentity = {
    accountId: "222222222222",
    accountName: null,
    principal: "arn:aws:sts::222222222222:assumed-role/WorkingRole/somebody",
  };
  const evidence = (transitionId: string) => ({
    targetProfileName: "working",
    credentialSourceProfileName: null,
    credentialSourceSlotKey: null,
    transitionId,
    confirmedAssumedAt: 3_000,
  });
  // The slot as it stood when the instruction went out: one session, which the
  // switch is about to replace.
  const held = () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: targetKey,
      identity,
      sessionId: "first",
      observedAt: 1_000,
    });
    return registry;
  };

  // WHICHEVER ARRIVES FIRST ESTABLISHES THE INCARNATION, and the other one
  // fills in what only it knows. There is no race to win here, and the two
  // orders have to end in the same place — one advance for one activation.
  it("moves the incarnation once, whichever of the two arrives first", () => {
    const observationFirst = held();
    const before = sessionInstanceRef(observationFirst.get(targetKey)!);
    // AWS's list names the session something new: the observation is what
    // moves the slot, and the confirmation has evidence left to attach.
    observationFirst.observe({
      key: targetKey,
      identity,
      sessionId: "second",
      observedAt: 2_500,
    });
    const attached = observationFirst.evidence.confirmTransition(
      { kind: "activation", expected: before },
      evidence("op-1"),
      { requestedAt: 2_000, observedAt: 3_000, sessionId: "second" },
    );

    expect(attached.kind).toBe("attach");
    expect(observationFirst.get(targetKey)!.activationEpoch).toBe(2);

    const confirmationFirst = held();
    const advanced = confirmationFirst.evidence.confirmTransition(
      {
        kind: "activation",
        expected: sessionInstanceRef(confirmationFirst.get(targetKey)!),
      },
      evidence("op-2"),
      { requestedAt: 2_000, observedAt: 3_000 },
    );

    expect(advanced.kind).toBe("advance");
    expect(confirmationFirst.get(targetKey)!.activationEpoch).toBe(2);

    // AND THE OBSERVATION THAT FOLLOWS IT SAYS NOTHING NEW. The slot already
    // holds this incarnation; counting it again would age a session by one
    // activation for having been looked at.
    confirmationFirst.observe({
      key: targetKey,
      identity,
      observedAt: 3_500,
    });
    expect(confirmationFirst.get(targetKey)!.activationEpoch).toBe(2);
  });

  // AND THE LIST NAMING THE NEW SESSION IS STILL THE SAME ARRIVAL.
  //
  // A multi-session Console answers the slot with a real differentiator, and it
  // is one AWS has never shown before — the confirmation moved the incarnation
  // without ever learning it. If the record still holds the PREDECESSOR's name
  // at that point, the two ids disagree, the read is taken for a different
  // session, and one switch is counted as two activations.
  it("does not count the arrival again when AWS finally names the new session", () => {
    const registry = held();
    const expected = sessionInstanceRef(registry.get(targetKey)!);

    const advanced = registry.evidence.confirmTransition(
      { kind: "activation", expected },
      evidence("op-3"),
      { requestedAt: 1_000, observedAt: 3_000 },
    );

    expect(advanced.kind).toBe("advance");
    expect(registry.get(targetKey)!.activationEpoch).toBe(2);

    registry.observe({
      key: targetKey,
      identity,
      sessionId: "second",
      observedAt: 3_500,
    });

    expect(registry.get(targetKey)!.activationEpoch).toBe(2);
    expect(registry.get(targetKey)!.sessionId).toBe("second");
  });

  // A CONFIRMATION IS ARMED AGAINST A SESSION THAT ALREADY EXISTS.
  //
  // A freed slot refilled starts its count at one again, so "the epoch matches"
  // is also what a session that arrived AFTER the instruction reads as.
  // Advancing on that replaces a session this operation never touched.
  it("refuses a confirmation whose instruction predates the session in the slot", () => {
    const registry = held();
    const expected = sessionInstanceRef(registry.get(targetKey)!);

    const answer = registry.evidence.confirmTransition(
      { kind: "activation", expected },
      evidence("op-stale"),
      { requestedAt: 500, observedAt: 3_000 },
    );

    expect(answer).toEqual({ kind: "stale", reason: "uncorrelated" });
    expect(registry.get(targetKey)!.transitionId).toBeNull();
    expect(registry.get(targetKey)!.activationEpoch).toBe(1);
  });
});

describe("what an older build left in storage", () => {
  const fresh = () =>
    createPendingTransition({
      transitionId: "old-switch",
      configurationRevision: 4,
      sourceProfileName: null,
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "path/WorkingRole",
      sourceIdentitySlotKey: null,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 100_000,
      occupancyBefore: listedAt(5, []),
    });
  const repositoryOver = (items: unknown[]) => {
    const area = new MemoryArea();
    area.value = { "transitions.pending": { schemaVersion: 1, items } };
    return new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
  };

  // ACCEPTING THE OLD SHAPE IS THE MIGRATION. Left as an absent key it would
  // reach the domain as a second kind of absence, and two shapes would answer
  // to one version number for as long as anybody kept reading them.
  it("reads a transition that carried no read as one that carried none", async () => {
    const { occupancyBefore, ...version2 } = { ...fresh(), schemaVersion: 2 };
    void occupancyBefore;

    const [item] = await repositoryOver([version2]).readAll(20);

    expect(item.schemaVersion).toBe(PENDING_TRANSITION_SCHEMA_VERSION);
    expect(item.occupancyBefore).toBeNull();
  });

  // ONE UNREADABLE SWITCH IS NOT A REASON TO FORGET THE OTHERS. The store held
  // every switch in flight, and refusing the array wholesale left the one that
  // was actually running with no record to be confirmed against.
  it("drops only the row whose version this build has never heard of", async () => {
    const readable = fresh();
    const alien = {
      ...fresh(),
      transitionId: "from-the-future",
      schemaVersion: 99,
    };

    const items = await repositoryOver([alien, readable]).readAll(20);

    expect(items.map((item) => item.transitionId)).toEqual(["old-switch"]);
  });
});

describe("what an older build left half way through a recovery", () => {
  const recoveryArea = (recoveries: unknown[]) => {
    const area = new MemoryArea();
    area.value = {
      "session.recovery": { schemaVersion: 1, recoveries, tabs: [] },
    };
    return new ChromeStorageRecoveryRepository(
      area as unknown as chrome.storage.StorageArea,
    );
  };
  const authorized = (operationId: string): PendingRecovery => ({
    ...createRecovery({
      operationId,
      tabId: 7,
      targetProfileName: "working",
      targetIdentitySlotKey: targetKey,
      generationBefore: 1,
      activationEpochBefore: 1,
      returnUrl: "https://target-slot.us-east-1.console.aws.amazon.com/",
      capturedAt: 1_000,
    }),
    sourceProfileName: "credential",
    sourceIdentitySlotKey: extractIdentitySlotKey(
      "https://source-slot.us-east-1.console.aws.amazon.com/",
    )!,
    configurationRevision: 4,
    state: "authorized",
    authorizedAt: 1_100,
  });

  // A RECOVERY IS A PERSON PART WAY BACK INTO A SESSION: their tab, the URL to
  // put back, the form already sent. Refusing the whole array for one row this
  // build cannot read strands every one of them on AWS's sign-in page, and
  // reads exactly like a browser with nobody waiting at all.
  it("keeps the recoveries it can read when one row is from another build", async () => {
    const { occupancyBefore, ...version1 } = {
      ...authorized("older"),
      schemaVersion: 1,
    };
    void occupancyBefore;
    const alien = { ...authorized("from-the-future"), schemaVersion: 99 };

    const { recoveries } = await recoveryArea([alien, version1]).read(1_500);

    expect(recoveries.map((item) => item.operationId)).toEqual(["older"]);
    expect(recoveries[0].schemaVersion).toBe(PENDING_RECOVERY_SCHEMA_VERSION);
    expect(recoveries[0].occupancyBefore).toBeNull();
    // Salvaged, not merely tolerated: the state the person is actually in is
    // what this store exists to carry across a worker that died.
    expect(recoveries[0].state).toBe("authorized");
    expect(recoveries[0].returnUrl).toBe(
      "https://target-slot.us-east-1.console.aws.amazon.com/",
    );
  });
});
