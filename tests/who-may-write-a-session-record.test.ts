import { describe, expect, it } from "vitest";
import {
  AwsSessionRegistry,
  legacySlotSourceRef,
  type IdentitySlotKey,
  type ObservationPatch,
  type SessionObservationPort,
} from "../src/domain/session";
import {
  attributionAgainst,
  entryPlansOf,
  sessionTreeOf,
  transitionEvidenceOf,
  type IssuerCapabilityObservation,
} from "../src/domain/session-projection";
import { landingInto } from "./landing-reads";
import type { ProfileIdentity } from "../src/domain/session-resolution";

// THE NAMES ONLY. What is under test here is the route and the order, not the
// matching of identities — and a profile that names no account and no role
// contradicts nothing, so every session keeps exactly the answer the confirmed
// evidence gives it. See `ProfileIdentity`.
const declaredProfiles = (names: Iterable<string>): ProfileIdentity[] =>
  [...names].map((profileName) => ({
    profileName,
    accountRef: null,
    roleName: null,
  }));

const base = "console.aws.amazon.com|111111111111-aaaa" as IdentitySlotKey;
const role = "console.aws.amazon.com|111111111111-bbbb" as IdentitySlotKey;

const asUser = {
  accountId: "111111111111",
  accountName: "example-alias",
  principal: "arn:aws:iam::111111111111:user/someone",
};
const asRole = {
  accountId: "222222222222",
  accountName: "other-alias",
  principal: "arn:aws:sts::222222222222:assumed-role/Example/session-workspace",
};

// A registry holding a session that was switched into from another one, built
// the only way production builds one: observed, then confirmed.
const switched = (): AwsSessionRegistry => {
  const registry = new AwsSessionRegistry();
  registry.observe({
    key: base,
    identity: asUser,
    observedAt: Date.now(),
    tabId: 1,
  });
  registry.observe({
    key: role,
    identity: asRole,
    observedAt: Date.now(),
    tabId: 2,
  });
  registry.evidence.confirmTransition(
    landingInto(role, 0),
    {
      targetProfileName: "target",
      credentialSourceProfileName: "basis",
      credentialSourceSlotKey: base,
      transitionId: "t-1",
      confirmedAssumedAt: 1_000,
    },
    { requestedAt: 0, observedAt: Date.now() },
  );
  return registry;
};

// WHAT THE ISSUER ANSWERED, stated by every test that reads a route.
//
// The issuer outranks how a session was born, so a plan read without saying
// what it answered is a plan read under an unstated condition. These cases are
// about the SOURCE, so they say the issuer refused: then the source really is
// the only way, and "it is not held" is the truth about it.
const issuerRefuses = (
  ...names: string[]
): ReadonlyMap<string, IssuerCapabilityObservation> =>
  new Map(
    names.map((name) => [
      name,
      {
        capability: "unavailable" as const,
        observedAt: 4_000,
        expiresAt: 304_000,
      },
    ]),
  );

describe("who may write a session record", () => {
  // The rule used to be a convention, and the convention was broken by the
  // configuration path — which is the whole reason this stage happened.
  it("gives an observation no way to name what a transition confirmed", () => {
    // @ts-expect-error — `transitionId` belongs to (b). An observation cannot
    // even assemble a patch that names it.
    const forbidden: ObservationPatch = { transitionId: "t-1" };
    void forbidden;

    const registry = switched();
    const observation: SessionObservationPort = registry.observation;
    const unreachable = () =>
      // @ts-expect-error — and the port a collaborator holds has no such method.
      observation.confirmTransition(
        landingInto(role, 0),
        {
          targetProfileName: "anything",
          credentialSourceProfileName: null,
          credentialSourceSlotKey: null,
          transitionId: "t-2",
          confirmedAssumedAt: 2_000,
        },
        { requestedAt: 0, observedAt: Date.now() },
      );
    void unreachable;

    expect(transitionEvidenceOf(registry.get(role)!).transitionId).toBe("t-1");
  });

  // The configuration writes nothing at all — there is no port for it to write
  // through. What it decides is decided where it is read.
  it("gives the configuration no authority over a record", () => {
    const registry = switched();

    // @ts-expect-error — there is no attribution writer to reach.
    void registry.attribution;

    expect(registry.get(role)!.matchedProfileName).toBe("target");
  });

  // Observing a new identity in the slot must still throw away what the old
  // session earned — the erasure is right, and it is (b) that carries it out.
  it("drops what the old session earned when the slot changes hands", () => {
    const registry = switched();

    registry.observe({
      key: role,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 2,
    });

    const evidence = transitionEvidenceOf(registry.get(role)!);
    expect(evidence.transitionId).toBeNull();
    expect(evidence.source).toBeNull();
    expect(evidence.method).toBe("switch");
  });
});

describe("a configuration that is missing a profile for a while", () => {
  const usable = (...names: string[]) => new Set(names);
  // A profile that is not declared cannot be usable either, so one set stands
  // for both here. The two coming apart is its own case, below.
  const planFor = (registry: AwsSessionRegistry, names: Set<string>) =>
    entryPlansOf(registry.values(), {
      observedAt: 5_000,
      configurationRevision: 7,
      profileIdentities: declaredProfiles(names),
      usableProfileNames: names,
      issuerCapabilitiesByProfile: issuerRefuses(...names),
    }).get(role)!;

  it("declines to plan an entry while the profile is not there", () => {
    const registry = switched();

    const plan = planFor(registry, usable("basis"));

    expect(plan.route).toBe("detached");
    expect(plan.declineReason).toBe("configuration-unreachable");
    expect(plan.source).toBeNull();
  });

  // THE SAME INSTANCE, not merely the same slot. A slot is reused; the pair
  // that identifies an activation is what a renewal is armed against.
  it("plans the same instance again once the profile is back", () => {
    const registry = switched();
    const before = planFor(registry, usable("basis", "target"));

    planFor(registry, usable("basis"));
    const after = planFor(registry, usable("basis", "target"));

    expect(after.route).toBe("from-session");
    expect(after.target).toEqual(before.target);
    expect(after.source).toEqual(before.source);
  });

  it("keeps the transition evidence across the whole episode", () => {
    const registry = switched();
    const recorded = transitionEvidenceOf(registry.get(role)!);

    planFor(registry, usable("basis"));
    planFor(registry, usable("basis", "target"));

    expect(transitionEvidenceOf(registry.get(role)!)).toEqual(recorded);
    expect(recorded.transitionId).toBe("t-1");
    expect(recorded.confirmedAssumedAt).toBe(1_000);
    expect(recorded.method).toBe("switch");
    expect(recorded.source).toEqual(legacySlotSourceRef(base));
    expect(recorded.provenance).toBe("managed_role");
  });

  // And the label the reader is shown is unresolved for the one reason that is
  // true — the list does not have it — rather than because nothing ever
  // identified the session.
  it("says which of the two reasons the name is missing for", () => {
    const registry = switched();
    const record = registry.get(role)!;

    expect(attributionAgainst(usable("basis")).of(record).resolution).toBe(
      "outside-configuration",
    );
    expect(
      attributionAgainst(usable("basis")).of(registry.get(base)!).resolution,
    ).toBe("unconfirmed");
  });

  // WHAT THE EVIDENCE CONFIRMED IS STILL THERE. Blanking the name on the
  // refusal reproduced, in the reading, the loss that removing the record edit
  // was for: the caller could no longer tell it from `unconfirmed`, and had
  // nothing to put in the row.
  it("still names the profile the list no longer has", () => {
    const registry = switched();

    expect(attributionAgainst(usable("basis")).of(registry.get(role)!)).toEqual(
      { profileName: "target", resolution: "outside-configuration" },
    );
  });
});

// TWO AXES, and they fail separately. Attribution asks whether the
// configuration DECLARES the name; whether an entry can be made from it is a
// second question. Answering both from the usable set called a declared
// profile that merely does not resolve "outside the configuration", which
// sends the reader looking for something they can already see.
describe("a profile the configuration declares and cannot act on", () => {
  const planFor = (registry: AwsSessionRegistry) =>
    entryPlansOf(registry.values(), {
      observedAt: 5_000,
      configurationRevision: 7,
      profileIdentities: declaredProfiles(new Set(["basis", "target"])),
      usableProfileNames: new Set(["basis"]),
      issuerCapabilitiesByProfile: issuerRefuses("basis", "target"),
    }).get(role)!;

  it("is resolved against the configuration, and named", () => {
    const registry = switched();

    expect(
      attributionAgainst(new Set(["basis", "target"])).of(registry.get(role)!),
    ).toEqual({ profileName: "target", resolution: "resolved" });
  });

  it("declines the entry for being unusable, not for being absent", () => {
    const plan = planFor(switched());

    expect(plan.route).toBe("detached");
    expect(plan.declineReason).toBe("profile-unusable");
    expect(plan.source).toBeNull();
  });
});

describe("an entry plan's decision", () => {
  it("carries the inputs it was reached from", () => {
    const registry = switched();

    const plan = entryPlansOf(registry.values(), {
      observedAt: 9_000,
      configurationRevision: 3,
      profileIdentities: declaredProfiles(new Set(["basis", "target"])),
      usableProfileNames: new Set(["basis", "target"]),
      issuerCapabilitiesByProfile: issuerRefuses("basis", "target"),
    }).get(role)!;

    expect(plan.decision).toEqual({
      observedAt: 9_000,
      configurationRevision: 3,
      target: plan.target,
      sourceCandidates: [{ identitySlotKey: base, activationEpoch: 1 }],
      route: "from-session",
      declineReason: null,
      issuer: {
        capability: "unavailable",
        observedAt: 4_000,
        expiresAt: 304_000,
      },
    });
  });

  // Zero candidates and two candidates are different refusals, and a plan that
  // picked one anyway would post a switch from a session nobody chose.
  it("refuses rather than choose when the session below is not held", () => {
    const registry = switched();
    registry.evidence.confirmDeactivate(base, 2_000);

    const plan = entryPlansOf(registry.values(), {
      observedAt: 9_000,
      configurationRevision: 3,
      profileIdentities: declaredProfiles(new Set(["basis", "target"])),
      usableProfileNames: new Set(["basis", "target"]),
      issuerCapabilitiesByProfile: issuerRefuses("basis", "target"),
    }).get(role)!;

    expect(plan.route).toBe("detached");
    expect(plan.declineReason).toBe("source-not-held");
    expect(plan.decision.sourceCandidates).toEqual([]);
  });

  // 【推定】 draws an indent and never authorizes anything. The Console's own
  // Switch Role names the role session after the IAM user, so the tree can show
  // the edge — but `EntryPlan.source` stays empty, because a guess is not a
  // session to post from.
  it("never takes the role session name as a source", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: base,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 1,
    });
    registry.observe({
      key: role,
      identity: {
        accountId: "222222222222",
        accountName: "other-alias",
        principal: "arn:aws:sts::222222222222:assumed-role/Example/someone",
      },
      observedAt: Date.now(),
      tabId: 2,
    });
    registry.evidence.confirmTransition(
      landingInto(role, 0),
      {
        targetProfileName: "target",
        credentialSourceProfileName: null,
        credentialSourceSlotKey: null,
        transitionId: "t-9",
        confirmedAssumedAt: 1_000,
      },
      { requestedAt: 0, observedAt: Date.now() },
    );

    const plan = entryPlansOf(registry.values(), {
      observedAt: 9_000,
      configurationRevision: 3,
      profileIdentities: declaredProfiles(new Set(["target"])),
      usableProfileNames: new Set(["target"]),
      issuerCapabilitiesByProfile: issuerRefuses("target"),
    }).get(role)!;

    expect(plan.source).toBeNull();
    expect(plan.declineReason).toBe("no-source-recorded");
    expect(sessionTreeOf(registry.values()).get(role)!.parentSlotKey).toBe(
      base,
    );
  });
});

// Asserting an order holds for the inputs a test happened to give. These tokens
// hold because there is nothing else in them: no label, no status, no profile,
// no expiry. Recomputing any of those cannot move a row under the reader.
describe("the order sessions are drawn in", () => {
  it("does not move when the label or the status is recomputed", () => {
    const registry = switched();
    const before = sessionTreeOf(registry.values());

    attributionAgainst(new Set()).of(registry.get(role)!);
    registry.observation.markEnded(role, 8_000);
    registry.observation.markExpired(base, 8_000);

    const after = sessionTreeOf(registry.values());
    for (const key of [base, role])
      expect([
        after.get(key)!.firstSeenOrder,
        after.get(key)!.siblingOrder,
      ]).toEqual([
        before.get(key)!.firstSeenOrder,
        before.get(key)!.siblingOrder,
      ]);
  });
});
