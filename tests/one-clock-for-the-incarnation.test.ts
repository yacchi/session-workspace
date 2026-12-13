import { describe, expect, it } from "vitest";

import {
  AwsSessionRegistry,
  identitySlotKeyOfLabel,
  instanceSourceRef,
  legacySlotSourceRef,
  sessionBindingMismatch,
  type IdentitySlotKey,
  type ObservedIdentity,
  type TransitionConfirmation,
} from "../src/domain/session";
import { renewalSourcePlan } from "../src/domain/renewal";

// WHO IS ALLOWED TO SAY WHAT, and what happens when both of them say it.
//
// AWS's observation and this extension's own confirmation do not compete. The
// observation is authoritative about presence and identity and never waits; the
// confirmation is authoritative about cause and attribution and is allowed to
// arrive late. Everything below is one of the ways that used to go wrong when
// they were treated as two accounts of the same thing, racing.

const slot = identitySlotKeyOfLabel("first")!;
const other = identitySlotKeyOfLabel("second")!;
const asRole = (account = "111111111111"): ObservedIdentity => ({
  accountId: account,
  accountName: "example-alias",
  principal: `arn:aws:sts::${account}:assumed-role/ReadOnlyAccess/someone`,
});
// What a page can say about the session it holds: it names the principal and
// knows nothing else. AWS's list is the only thing that publishes an id.
const thin: ObservedIdentity = {
  accountId: null,
  accountName: null,
  principal: null,
};
const recordOf = (registry: AwsSessionRegistry, key: IdentitySlotKey = slot) =>
  registry.values().find((item) => item.identitySlotKey === key)!;
const confirmed = (result: TransitionConfirmation) => {
  if (result.kind === "stale") throw new Error(`stale: ${result.reason}`);
  return result.record;
};

describe("What one more look at a slot may not do", () => {
  it("does not erase what is known when the look says nothing", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: slot,
      identity: asRole(),
      observedAt: 1_000,
      sessionId: "session-a",
    });

    registry.observe({ key: slot, identity: thin, observedAt: 2_000 });

    const record = recordOf(registry);
    expect(record.identity.accountId).toBe("111111111111");
    expect(record.identity.principal).toContain("ReadOnlyAccess");
    expect(record.sessionId).toBe("session-a");
    expect(record.activationEpoch).toBe(1);
  });

  it("does not let an older look overwrite a newer one", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: slot,
      identity: asRole(),
      observedAt: 5_000,
      sessionId: "session-new",
    });

    // Read before the one above and landing after it — two fetches racing, which
    // is a fact about this process and not about AWS.
    registry.observe({
      key: slot,
      identity: { ...asRole(), accountName: "stale-alias" },
      observedAt: 1_000,
      sessionId: "session-old",
    });

    const record = recordOf(registry);
    expect(record.identity.accountName).toBe("example-alias");
    expect(record.sessionId).toBe("session-new");
    expect(record.identityObservedAt).toBe(5_000);
  });

  it("moves the incarnation when AWS names a different session", () => {
    const registry = new AwsSessionRegistry();
    const first = registry.observe({
      key: slot,
      identity: asRole(),
      observedAt: 1_000,
      sessionId: "session-a",
    });

    // Same identity, same slot, another session: which is exactly what a
    // renewal produces, and what nothing here could see before.
    const second = registry.observe({
      key: slot,
      identity: asRole(),
      observedAt: 2_000,
      sessionId: "session-b",
    });

    expect(first.change).toBe("created");
    expect(second.change).toBe("new-incarnation");
    expect(second.ref.activationEpoch).toBe(first.ref.activationEpoch + 1);
    expect(second.record.incarnationAt).toBe(2_000);
  });
});

describe("The same event, reported twice", () => {
  const armed = (registry: AwsSessionRegistry) => {
    registry.observe({
      key: slot,
      identity: asRole(),
      observedAt: 1_000,
      sessionId: "session-a",
    });
    return recordOf(registry);
  };

  it("moves the incarnation once, whichever of the two got there first", () => {
    const registry = new AwsSessionRegistry();
    const before = armed(registry);

    // AWS's list is read first: the renewed session is already visible, so the
    // record advances without anybody confirming anything.
    registry.observe({
      key: slot,
      identity: asRole(),
      observedAt: 3_000,
      sessionId: "session-b",
    });
    const afterObservation = recordOf(registry).activationEpoch;

    // And then this extension's own confirmation of the very same renewal.
    registry.evidence.confirmInPlaceReentry(
      { identitySlotKey: slot, activationEpoch: before.activationEpoch },
      before.generation,
      { requestedAt: 2_000, observedAt: 4_000 },
    );

    expect(afterObservation).toBe(before.activationEpoch + 1);
    expect(recordOf(registry).activationEpoch).toBe(afterObservation);
  });

  it("still records what only the confirmation knows", () => {
    const registry = new AwsSessionRegistry();
    const before = armed(registry);
    registry.observe({
      key: slot,
      identity: asRole(),
      observedAt: 3_000,
      sessionId: "session-b",
    });

    const result = registry.evidence.confirmInPlaceReentry(
      { identitySlotKey: slot, activationEpoch: before.activationEpoch },
      before.generation,
      { requestedAt: 2_000, observedAt: 4_000 },
    );

    expect(result).not.toBeNull();
    expect(recordOf(registry).confirmedAssumedAt).toBe(4_000);
    expect(recordOf(registry).lastRefreshedAt).toBe(4_000);
  });

  it("attaches the evidence a late transition carries", () => {
    const registry = new AwsSessionRegistry();
    const before = armed(registry);
    registry.observe({
      key: slot,
      identity: asRole("222222222222"),
      observedAt: 3_000,
      sessionId: "session-b",
    });

    const result = registry.evidence.confirmTransition(
      {
        kind: "activation",
        expected: {
          identitySlotKey: slot,
          activationEpoch: before.activationEpoch,
        },
      },
      {
        targetProfileName: "reader-admin",
        credentialSourceProfileName: "base",
        credentialSourceSlotKey: other,
        credentialSourceActivationEpoch: 1,
        transitionId: "operation-1",
        confirmedAssumedAt: 4_000,
      },
      { requestedAt: 2_000, observedAt: 4_000 },
    );

    expect(result.kind).toBe("attach");
    expect(confirmed(result).activationEpoch).toBe(before.activationEpoch + 1);
    expect(confirmed(result).matchedProfileName).toBe("reader-admin");
    expect(confirmed(result).matchConfidence).toBe("confirmed");
    expect(confirmed(result).confirmedAssumedAt).toBe(4_000);
  });

  it("answers the same operation asked again without moving anything", () => {
    const registry = new AwsSessionRegistry();
    const before = armed(registry);
    const evidence = {
      targetProfileName: "reader-admin",
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      transitionId: "operation-1",
      confirmedAssumedAt: 4_000,
    };
    const target = {
      kind: "activation" as const,
      expected: {
        identitySlotKey: slot,
        activationEpoch: before.activationEpoch,
      },
    };
    const witness = { requestedAt: 2_000, observedAt: 4_000 };

    const first = registry.evidence.confirmTransition(
      target,
      evidence,
      witness,
    );
    const again = registry.evidence.confirmTransition(
      target,
      evidence,
      witness,
    );

    expect(first.kind).toBe("advance");
    expect(again.kind).toBe("already");
    expect(confirmed(again).activationEpoch).toBe(
      confirmed(first).activationEpoch,
    );
  });

  it("refuses an activation that is the right number and the wrong session", () => {
    const registry = new AwsSessionRegistry();
    const before = armed(registry);

    // Somebody signs into this slot by hand while the operation is in flight.
    // It counts to `before + 1` exactly as the operation's own landing would.
    registry.observe({
      key: slot,
      identity: asRole("222222222222"),
      observedAt: 3_000,
      sessionId: "somebody-elses",
    });

    const result = registry.evidence.confirmTransition(
      {
        kind: "activation",
        expected: {
          identitySlotKey: slot,
          activationEpoch: before.activationEpoch,
        },
      },
      {
        targetProfileName: "reader-admin",
        credentialSourceProfileName: null,
        credentialSourceSlotKey: null,
        transitionId: "operation-1",
        confirmedAssumedAt: 4_000,
      },
      { requestedAt: 2_000, observedAt: 4_000, sessionId: "what-we-made" },
    );

    expect(result).toEqual({ kind: "stale", reason: "uncorrelated" });
    expect(recordOf(registry).matchedProfileName).toBeNull();
  });
});

describe("An expectation that named an activation", () => {
  const target = { identitySlotKey: slot, activationEpoch: 2 };

  it("is not satisfied by an observation that never recorded one", () => {
    expect(
      sessionBindingMismatch(
        {
          target,
          sourceInstance: instanceSourceRef({
            identitySlotKey: other,
            activationEpoch: 3,
          }),
        },
        { target, sourceInstance: legacySlotSourceRef(other) },
      ),
    ).toBe("stale-source");
  });

  it("still compares the slot alone when the expectation named only a slot", () => {
    expect(
      sessionBindingMismatch(
        { target, sourceInstance: legacySlotSourceRef(other) },
        {
          target,
          sourceInstance: instanceSourceRef({
            identitySlotKey: other,
            activationEpoch: 9,
          }),
        },
      ),
    ).toBeNull();
  });
});

describe("A renewal whose record names a slot and nothing more", () => {
  const live = () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: other,
      identity: asRole(),
      observedAt: 1_000,
      sessionId: "source-session",
    });
    return registry.values();
  };

  it("binds a source at the moment of acting, as a new capability", () => {
    const plan = renewalSourcePlan(
      { sourceInstance: legacySlotSourceRef(other) },
      live(),
      7_000,
    );

    expect(plan).toEqual({
      origin: "current",
      source: instanceSourceRef({ identitySlotKey: other, activationEpoch: 1 }),
      derivedAt: 7_000,
    });
  });

  it("says so in the type, rather than passing off the record's own edge", () => {
    const records = live();
    const plan = renewalSourcePlan(
      {
        sourceInstance: instanceSourceRef({
          identitySlotKey: other,
          activationEpoch: 1,
        }),
      },
      records,
      7_000,
    );

    expect(plan?.origin).toBe("recorded");
  });

  it("refuses when the session in that slot has been replaced since", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: other,
      identity: asRole(),
      observedAt: 1_000,
      sessionId: "source-session",
    });
    registry.observe({
      key: other,
      identity: asRole(),
      observedAt: 2_000,
      sessionId: "another-session",
    });

    expect(
      renewalSourcePlan(
        {
          sourceInstance: instanceSourceRef({
            identitySlotKey: other,
            activationEpoch: 1,
          }),
        },
        registry.values(),
        7_000,
      ),
    ).toBeNull();
  });
});
