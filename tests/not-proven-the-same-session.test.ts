import { describe, expect, it } from "vitest";
import { SessionReconciler } from "../src/application/session-reconciler";
import type { ContinuityFence } from "../src/application/session-reconciler";
import {
  AwsSessionRegistry,
  SINGLE_CONSOLE_SESSION_KEY,
  sessionBindingMismatch,
  sessionBindingOf,
  sessionInstanceRef,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
} from "../src/domain/session";

const slot = (name: string) =>
  `console.aws.amazon.com|${name}` as IdentitySlotKey;
const identity = {
  accountId: "111111111111",
  accountName: "example-alias",
  principal: "arn:aws:sts::111111111111:assumed-role/Example/reader",
};
const enumerating = (
  keys: IdentitySlotKey[],
  observedAt: number,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current: null,
  otherSessions: keys.map((slotKey) => ({
    slotKey,
    identity,
    isCurrent: false,
    expiresAt: null,
  })),
  awsReportedSessionCount: keys.length,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});
const evidence = (transitionId: string, at: number) => ({
  targetProfileName: "example-profile",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  transitionId,
  confirmedAssumedAt: at,
});
const held = (registry: AwsSessionRegistry, key: IdentitySlotKey) =>
  registry.get(key) as AwsSessionRecord;

// 実測 2026-08-26, on the harness, moving inside one account:
//
//   before   aaaaaaaa  expired  Administrator  activationEpoch 1
//   after    aaaaaaaa  active   Administrator  activationEpoch 1
//
// AWS handed the freed slot straight back. Same account, same role, same
// differentiator — so nothing the identity says is different, and the record
// went on being the same incarnation. Everything outstanding against the
// session that had gone stayed valid against the one that took its place.
describe("a slot held again after AWS let it go", () => {
  it("is fenced when nothing can say it is the same session", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("reused");
    registry.observe({ key, identity, observedAt: 1_000 });
    registry.confirmTransition(
      {
        kind: "activation",
        expected: { identitySlotKey: key, activationEpoch: 1 },
      },
      evidence("op-1", 1_100),
      { requestedAt: 900, observedAt: 1_100 },
    );
    registry.markEnded(key, 2_000);

    const back = registry.observe({ key, identity, observedAt: 3_000 });

    expect(back.continuity.kind).toBe("continuity-unknown");
    expect(back.record.activationEpoch).toBe(2);
    // What the old session's transition confirmed was about the old session.
    expect(back.record.matchConfidence).toBe("unknown");
    expect(back.record.matchedProfileName).toBeNull();
    // Answered, so the next observation is not a second fence.
    expect(back.record.pendingContinuityBoundary).toBeNull();
    expect(
      registry.observe({ key, identity, observedAt: 4_000 }).record
        .activationEpoch,
    ).toBe(2);
  });

  it("keeps what the new session confirmed when AWS names it afterwards", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("named-late");
    registry.observe({ key, identity, observedAt: 1_000, sessionId: "s-old" });
    registry.markEnded(key, 2_000);
    registry.observe({ key, identity, observedAt: 3_000 });
    registry.confirmTransition(
      {
        kind: "activation",
        expected: { identitySlotKey: key, activationEpoch: 1 },
      },
      evidence("op-2", 3_100),
      { requestedAt: 2_900, observedAt: 3_100 },
    );

    const named = registry.observe({
      key,
      identity,
      observedAt: 4_000,
      sessionId: "s-new",
    });

    expect(named.record.sessionId).toBe("s-new");
    expect(named.record.activationEpoch).toBe(2);
    expect(named.record.matchConfidence).toBe("confirmed");
    expect(named.record.matchedProfileName).toBe("example-profile");
  });

  it("keeps what the new session confirmed when a listing gap precedes the first id", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("named-after-gap");
    registry.observe({ key, identity, observedAt: 1_000, sessionId: "s-old" });
    registry.markEnded(key, 2_000);
    registry.observe({ key, identity, observedAt: 3_000 });
    registry.confirmTransition(
      {
        kind: "activation",
        expected: { identitySlotKey: key, activationEpoch: 1 },
      },
      evidence("op-3", 3_100),
      { requestedAt: 2_900, observedAt: 3_100 },
    );
    registry.markEnded(key, 3_500);

    const named = registry.observe({
      key,
      identity,
      observedAt: 4_000,
      sessionId: "s-new",
    });

    expect(named.record.sessionId).toBe("s-new");
    expect(named.record.status).toBe("active");
    expect(named.record.matchConfidence).toBe("confirmed");
    expect(named.record.matchedProfileName).toBe("example-profile");
  });

  it("is not fenced when AWS names it what it named before", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("named");
    registry.observe({ key, identity, observedAt: 1_000, sessionId: "s-one" });
    registry.markEnded(key, 2_000);

    const back = registry.observe({
      key,
      identity,
      observedAt: 3_000,
      sessionId: "s-one",
    });

    expect(back.continuity.kind).toBe("known-same");
    expect(back.record.activationEpoch).toBe(1);
    expect(back.record.status).toBe("active");
    expect(back.record.pendingContinuityBoundary).toBeNull();
  });

  it("moves once, and once only, when AWS names it something else", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("renamed");
    registry.observe({ key, identity, observedAt: 1_000, sessionId: "s-one" });
    registry.markEnded(key, 2_000);

    const back = registry.observe({
      key,
      identity,
      observedAt: 3_000,
      sessionId: "s-two",
    });

    expect(back.continuity.kind).toBe("known-new");
    expect(back.record.activationEpoch).toBe(2);
    expect(back.record.pendingContinuityBoundary).toBeNull();
    expect(
      registry.observe({
        key,
        identity,
        observedAt: 4_000,
        sessionId: "s-two",
      }).record.activationEpoch,
    ).toBe(2);
  });

  // The confirmation is `known-new` on evidence of its own — it is this
  // extension's own operation, answered — so it does not wait for the fence,
  // and the fence must not fire again behind it.
  it("is not moved twice when this extension's own confirmation moved it", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("confirmed");
    registry.observe({ key, identity, observedAt: 1_000 });
    registry.markEnded(key, 2_000);

    const confirmed = registry.confirmTransition(
      {
        kind: "activation",
        expected: { identitySlotKey: key, activationEpoch: 1 },
      },
      evidence("op-2", 3_000),
      { requestedAt: 2_500, observedAt: 3_000 },
    );

    expect(confirmed.kind).toBe("advance");
    expect(held(registry, key).activationEpoch).toBe(2);
    expect(held(registry, key).pendingContinuityBoundary).toBeNull();

    const after = registry.observe({ key, identity, observedAt: 4_000 });
    expect(after.continuity.kind).toBe("known-same");
    expect(after.record.activationEpoch).toBe(2);
  });

  // A list read taken before a session began can land after it. Fencing on one
  // would put the reader behind a session that read has never seen.
  it("is not fenced by an absence older than the activation in front of it", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("late");
    registry.observe({ key, identity, observedAt: 1_000, sessionId: "s-one" });
    registry.observe({ key, identity, observedAt: 5_000, sessionId: "s-two" });
    expect(held(registry, key).activationEpoch).toBe(2);

    registry.markEnded(key, 3_000);

    expect(held(registry, key).pendingContinuityBoundary).toBeNull();
    expect(
      registry.observe({ key, identity, observedAt: 6_000 }).record
        .activationEpoch,
    ).toBe(2);
  });

  // A reconcile that could not read the list has not been told anything about
  // the slot. Treating that as a boundary fences every reader whose Console
  // happened to be unreadable once.
  it("is not fenced because the list could not be read", () => {
    const reconciler = new SessionReconciler();
    const key = slot("unreadable");
    reconciler.registry.observe({ key, identity, observedAt: 1_000 });

    reconciler.reconcile(
      [],
      { ...enumerating([], 2_000), enumerated: false },
      [],
    );
    reconciler.reconcile([], null, []);

    expect(held(reconciler.registry, key).pendingContinuityBoundary).toBeNull();
    expect(
      reconciler.registry.observe({ key, identity, observedAt: 3_000 }).record
        .activationEpoch,
    ).toBe(1);
  });

  // The evidence, never the display: a page that looks expired is also what a
  // tab left open since yesterday looks like.
  it("is not fenced by a page that merely shows an expiry", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("dialog");
    registry.observe({ key, identity, observedAt: 1_000 });

    registry.markExpired(key, 2_000);

    expect(held(registry, key).pendingContinuityBoundary).toBeNull();
    const back = registry.observe({
      key,
      identity,
      observedAt: 3_000,
      expiresAt: 9_000,
    });
    expect(back.continuity.kind).toBe("known-same");
    expect(back.record.activationEpoch).toBe(1);
  });

  it("is fenced when AWS's own published end went past", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("lapsed");
    registry.observe({ key, identity, observedAt: 1_000, expiresAt: 2_000 });

    registry.lapseExpired(3_000);

    expect(held(registry, key).pendingContinuityBoundary).toEqual({
      observedAt: 2_000,
      reason: "exact-expiry",
    });
    const back = registry.observe({
      key,
      identity,
      observedAt: 4_000,
      expiresAt: 9_000,
    });
    expect(back.continuity.kind).toBe("continuity-unknown");
    expect(back.record.activationEpoch).toBe(2);
  });

  it("refuses a capability armed against the incarnation it fenced", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("capability");
    const before = registry.observe({
      key,
      identity,
      observedAt: 1_000,
    }).record;
    const capability = sessionBindingOf(before);
    registry.markEnded(key, 2_000);

    const after = registry.observe({ key, identity, observedAt: 3_000 }).record;

    expect(
      sessionBindingMismatch(
        { target: capability.target },
        { target: sessionInstanceRef(after) },
      ),
    ).toBe("stale-activation-epoch");
    expect(
      sessionBindingMismatch(capability, sessionBindingOf(after)),
    ).not.toBe(null);
  });

  // A single-session Console answers `/sessions/v1/list` with 404, so a session
  // id is never obtainable there: the slot is the constant `~single` and every
  // sign-in reuses the same record. This is the whole of what the fence is for.
  it("fences the single-session Console, which can never name a session", () => {
    const fences: ContinuityFence[] = [];
    const reconciler = new SessionReconciler(
      undefined,
      () => {},
      (found) => fences.push(...found),
    );
    const key = SINGLE_CONSOLE_SESSION_KEY;
    reconciler.registry.observe({ key, identity, observedAt: 1_000 });

    reconciler.reconcile([], enumerating([slot("other")], 2_000), []);
    expect(held(reconciler.registry, key).status).toBe("ended");

    reconciler.reconcile([], enumerating([key, slot("other")], 3_000), []);

    expect(held(reconciler.registry, key).activationEpoch).toBe(2);
    expect(fences).toEqual([
      {
        identitySlotKey: key,
        boundary: { observedAt: 2_000, reason: "authoritative-unlisted" },
        observedAt: 3_000,
      },
    ]);
  });
});

// 実測 2026-11-09: an issued session was confirmed by name, and about forty
// seconds later the list reported the slot under a different `sessionId`. The
// name, the origin and the generation went with it, and the resume offer never
// appeared. Two issues had refilled the slot within two seconds, so the id the
// confirmation saw was not the one the list settled on.
describe("a confirmed record when the list names the slot differently", () => {
  it("loses its name once a later read states another session id", () => {
    const registry = new AwsSessionRegistry();
    const key = slot("issued-twice");
    registry.observe({ key, identity, observedAt: 1_000, sessionId: "first" });
    registry.confirmTransition(
      {
        kind: "activation",
        expected: { identitySlotKey: key, activationEpoch: 1 },
      },
      evidence("op-1", 1_100),
      { requestedAt: 1_000, observedAt: 1_100, sessionId: "first" },
    );
    expect(held(registry, key).matchConfidence).toBe("confirmed");
    const generation = held(registry, key).generation;

    registry.observe({
      key,
      identity,
      observedAt: 40_000,
      sessionId: "second",
    });

    expect(held(registry, key).matchConfidence).toBe("unknown");
    expect(held(registry, key).generation).toBe(generation + 1);
  });
});
