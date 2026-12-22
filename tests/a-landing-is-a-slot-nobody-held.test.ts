import { describe, expect, it } from "vitest";

import {
  AwsSessionRegistry,
  extractIdentitySlotKey,
  landingWitnessFrom,
  sessionInstanceRef,
  type ConfirmedTransitionTarget,
  type ObservedIdentity,
  type SlotOccupancy,
  type TransitionEvidenceInput,
} from "../src/domain/session";
import { listedAt } from "./landing-reads";

// A LANDING IS NOT "THE CALLER DOES NOT HOLD THE PREDECESSOR".
//
// It is an operation that had NO target slot when it began, and whose slot AWS
// assigned afterwards. Read the other way it swallowed the re-issue and the
// renewal — which name their slot the moment they are armed — and the gate had
// to be loosened until it stopped correlating anything at all: with no session
// id on either side, which is every single-session Console, a confirmation
// could be attached to any record in the slot however old.
//
// So the classification is the fix and the gate is only what follows from it.
const slot = extractIdentitySlotKey(
  "https://a1b2c3d4.us-east-1.console.aws.amazon.com/console/home",
)!;
const asRole: ObservedIdentity = {
  accountId: "111111111111",
  accountName: "alpha",
  principal: "arn:aws:sts::111111111111:assumed-role/Example/someone",
};
const evidence = (
  transitionId: string,
  extra: Partial<TransitionEvidenceInput> = {},
): TransitionEvidenceInput => ({
  targetProfileName: "working",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  transitionId,
  confirmedAssumedAt: 6_000,
  ...extra,
});
// THE READS, AND NOTHING WRITTEN BY HAND. `witness` cannot be described here at
// all — there is no shape to write, only two authoritative readings and the
// answer the domain derives from them.
const nobodyLooked = listedAt(0, []);
const landingFrom = (
  before: SlotOccupancy,
  registry: AwsSessionRegistry,
  readAt: number,
): ConfirmedTransitionTarget => {
  const witness = landingWitnessFrom(
    before,
    listedAt(readAt, registry.values()),
    slot,
  );
  if (!witness) throw new Error("the reads did not describe a landing");
  return { kind: "landing", identitySlotKey: slot, witness };
};
const landing = (
  registry: AwsSessionRegistry,
  readAt: number,
): ConfirmedTransitionTarget => landingFrom(nobodyLooked, registry, readAt);

describe("a landing is a slot nobody held", () => {
  // THE FAULT THIS SHAPE EXISTS FOR: the caller writing its own evidence.
  //
  // Every call site said `absentBefore: true`, so the gate below was reading
  // back the assertion of whoever wanted to be believed. The compiler now
  // refuses the literal — there is no writable shape — and this says what
  // happens to one that arrives through a cast anyway.
  it("refuses a witness the caller assembled instead of derived", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({ key: slot, identity: asRole, observedAt: 1_000 });

    const answer = registry.evidence.confirmTransition(
      {
        kind: "landing",
        identitySlotKey: slot,
        witness: {
          beforeObservedAt: 900,
          targetAbsent: true,
          appearedAt: 1_000,
          afterObservedAt: 1_100,
        },
      } as unknown as ConfirmedTransitionTarget,
      evidence("op-forged"),
      { requestedAt: 900, observedAt: 1_100 },
    );

    expect(answer.kind).toBe("stale");
    expect(registry.get(slot)!.transitionId).toBeNull();
  });

  // THE REJECTION THAT CAUSED THIS, stated as the thing that must not happen.
  // Neither side names a session id — a single-session Console never does — so
  // the only thing left to correlate with is time, and dropping it let a
  // confirmation issued at 5_000 claim a session that had been sitting there
  // since 1_000.
  it("refuses a landing that appeared before the instruction, with no session id on either side", () => {
    const registry = new AwsSessionRegistry();
    const observed = registry.observe({
      key: slot,
      identity: asRole,
      observedAt: 1_000,
    });
    expect(observed.record.sessionId).toBeNull();

    const answer = registry.evidence.confirmTransition(
      landing(registry, 1_100),
      evidence("op-late"),
      { requestedAt: 5_000, observedAt: 6_000 },
    );

    expect(answer.kind).toBe("stale");
    expect(registry.get(slot)!.matchedProfileName).toBeNull();
    expect(registry.get(slot)!.transitionId).toBeNull();
  });

  // ONE SLOT, ONE OPERATION. A second operation confirming into a record that
  // is already another operation's account of itself is not a landing at all —
  // whatever it did, it did not put THIS session here.
  it("refuses a landing onto a record another operation is already recorded on", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({ key: slot, identity: asRole, observedAt: 1_000 });
    const first = registry.evidence.confirmTransition(
      landing(registry, 1_100),
      evidence("op-1"),
      { requestedAt: 900, observedAt: 1_100 },
    );
    expect(first.kind).toBe("attach");

    const second = registry.evidence.confirmTransition(
      landing(registry, 1_200),
      evidence("op-2"),
      { requestedAt: 900, observedAt: 1_200 },
    );

    expect(second.kind).toBe("stale");
    expect(registry.get(slot)!.transitionId).toBe("op-1");
  });

  // AWS'S OWN ANSWER STILL SETTLES IT. Two identities that are both stated and
  // disagree are two sessions, and no amount of timing makes one the other.
  it("refuses a landing whose claimed identity disagrees with the slot's", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({ key: slot, identity: asRole, observedAt: 1_000 });

    const answer = registry.evidence.confirmTransition(
      landing(registry, 1_100),
      evidence("op-elsewhere"),
      {
        requestedAt: 900,
        observedAt: 1_100,
        identity: {
          accountId: "222222222222",
          accountName: "beta",
          principal: "arn:aws:sts::222222222222:assumed-role/Other/someone",
        },
      },
    );

    expect(answer.kind).toBe("stale");
    expect(registry.get(slot)!.matchedProfileName).toBeNull();
  });

  // A LEFTOVER ROW IS NOT AN OCCUPANT. AWS hands the same differentiator back
  // within seconds, so the record of the session that died is exactly what the
  // next landing has to be allowed to arrive on top of. What the witness has to
  // say is about the SLOT: nothing live in it when this asked, and a session in
  // it in the read afterwards.
  it("accepts a landing into a slot whose previous session is still in the repository as expired", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: slot,
      identity: asRole,
      observedAt: 1_000,
      sessionId: "session-a",
    });
    registry.observation.markExpired(slot, 2_000);
    expect(registry.get(slot)!.status).toBe("expired");
    // Read while the row is still sitting there: what it says is that nothing
    // is LIVE in the slot, which is the whole of what a landing needs.
    const before = listedAt(3_000, registry.values());

    registry.observe({
      key: slot,
      identity: asRole,
      observedAt: 4_000,
      sessionId: "session-b",
      expiresAt: 90_000,
    });
    const answer = registry.evidence.confirmTransition(
      landingFrom(before, registry, 4_500),
      evidence("op-refill", { credentialOrigin: "issue" }),
      { requestedAt: 3_000, observedAt: 4_500, sessionId: "session-b" },
    );

    expect(answer.kind).toBe("attach");
    expect(registry.get(slot)!.matchedProfileName).toBe("working");
  });

  // AN ATTACH IS THE CAUSALITY LAYER WRITING, and the expiry is not its field.
  // Where AWS has published an exact end for the incarnation being attached to,
  // the issuer's guess about the credentials it minted is the poorer of the two
  // and degrading it would re-age a session that has just been read.
  it("leaves an exact expiry alone when a landing attaches an issued one", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: slot,
      identity: asRole,
      observedAt: 1_000,
      expiresAt: 90_000,
    });

    registry.evidence.confirmTransition(
      landing(registry, 1_100),
      evidence("op-issue", {
        credentialOrigin: "issue",
        issuedExpiresAt: 20_000,
      }),
      { requestedAt: 900, observedAt: 1_100 },
    );

    expect(registry.get(slot)).toMatchObject({
      expirationSource: "exact",
      expiresAt: 90_000,
      matchedProfileName: "working",
    });
  });

  // AND A RE-ISSUE IS NOT A LANDING. It holds its target from the moment it is
  // armed, so it names the incarnation it expects to replace — which is what
  // makes the two answers below possible at all.
  describe("a re-issue into the slot it was armed against", () => {
    const armed = () => {
      const registry = new AwsSessionRegistry();
      const before = registry.observe({
        key: slot,
        identity: asRole,
        observedAt: 1_000,
        sessionId: "session-a",
      });
      return { registry, expected: sessionInstanceRef(before.record) };
    };

    // The read taken before the instruction shows the slot LIVE, so no witness
    // it produces can say the slot was empty — whatever the caller would have
    // liked to assert.
    it("is refused as a landing, because the read before it shows the slot held", () => {
      const { registry } = armed();
      const before = listedAt(1_500, registry.values());

      const answer = registry.evidence.confirmTransition(
        landingFrom(before, registry, 3_000),
        evidence("op-reissue"),
        { requestedAt: 2_000, observedAt: 3_000 },
      );

      expect(answer.kind).toBe("stale");
    });

    // AND NO READ AT ALL IS NOT AN EMPTY SLOT. A caller that cannot say what
    // was there gets no witness, so the landing cannot be attempted.
    it("cannot even be described as a landing when there is no read before it", () => {
      const { registry } = armed();

      expect(
        landingWitnessFrom(null, listedAt(3_000, registry.values()), slot),
      ).toBeNull();
    });

    it("moves the incarnation itself when nothing else has", () => {
      const { registry, expected } = armed();

      const answer = registry.evidence.confirmTransition(
        { kind: "activation", expected },
        evidence("op-reissue"),
        { requestedAt: 2_000, observedAt: 3_000 },
      );

      expect(answer.kind).toBe("advance");
      expect(registry.get(slot)).toMatchObject({
        activationEpoch: expected.activationEpoch + 1,
        matchedProfileName: "working",
      });
    });

    // THE OBSERVATION MAY GET THERE FIRST, and then the record in front of the
    // confirmation is already the SUCCESSOR. Attaching to it is correlating to
    // the session the re-issue made — and it is still an attach, so what the
    // observation read of that session stands.
    it("correlates to the successor an observation already established, without touching what it read", () => {
      const { registry, expected } = armed();
      const successor = registry.observe({
        key: slot,
        identity: asRole,
        observedAt: 2_500,
        sessionId: "session-b",
        expiresAt: 90_000,
      });
      expect(successor.change).toBe("new-incarnation");

      const answer = registry.evidence.confirmTransition(
        { kind: "activation", expected },
        evidence("op-reissue", {
          credentialOrigin: "issue",
          issuedExpiresAt: 20_000,
        }),
        { requestedAt: 2_000, observedAt: 3_000, sessionId: "session-b" },
      );

      expect(answer.kind).toBe("attach");
      expect(registry.get(slot)).toMatchObject({
        activationEpoch: expected.activationEpoch + 1,
        sessionId: "session-b",
        matchedProfileName: "working",
        // The observation's, untouched: the confirmation is authoritative about
        // cause, not about when the session ends.
        expirationSource: "exact",
        expiresAt: 90_000,
      });
    });
  });

  it("renames a slot AWS handed back when the first id arrives before the confirmation", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({ key: slot, identity: asRole, observedAt: 1_000 });
    registry.evidence.confirmTransition(
      landing(registry, 1_100),
      evidence("op-first", { targetProfileName: "first" }),
      { requestedAt: 900, observedAt: 1_100 },
    );
    registry.markEnded(slot, 2_000);
    const before = listedAt(2_000, registry.values());
    registry.observe({
      key: slot,
      identity: asRole,
      observedAt: 3_000,
      sessionId: "s-second",
    });
    expect(registry.get(slot)!.matchedProfileName).toBe("first");

    const answer = registry.evidence.confirmTransition(
      landingFrom(before, registry, 3_100),
      evidence("op-second", { targetProfileName: "second" }),
      { requestedAt: 2_500, observedAt: 3_100, identity: asRole },
    );

    expect(answer.kind).toBe("advance");
    expect(registry.get(slot)!.matchedProfileName).toBe("second");
    expect(registry.get(slot)!.activationEpoch).toBe(2);
  });

  it("does not rename a slot AWS handed back to another identity", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({ key: slot, identity: asRole, observedAt: 1_000 });
    registry.markEnded(slot, 2_000);
    const before = listedAt(2_000, registry.values());
    registry.observe({
      key: slot,
      identity: asRole,
      observedAt: 3_000,
      sessionId: "s-second",
    });

    const answer = registry.evidence.confirmTransition(
      landingFrom(before, registry, 3_100),
      evidence("op-second"),
      {
        requestedAt: 2_500,
        observedAt: 3_100,
        identity: { ...asRole, accountId: "222222222222" },
      },
    );

    expect(answer.kind).toBe("stale");
  });
});
