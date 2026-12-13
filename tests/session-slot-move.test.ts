import { describe, expect, it } from "vitest";
import { SessionReconciler } from "../src/application/session-reconciler";
import { AwsSessionRegistry } from "../src/domain/session";
import type {
  AwsSessionRecord,
  AwsSessionSnapshot,
  IdentitySlotKey,
  ObservedIdentity,
} from "../src/domain/session";

// ENABLING MULTI-SESSION MOVES THE SESSION YOU ARE ALREADY IN.
//
// The slot key gains a differentiator — `~single` becomes
// `210987654321-c6yybfzv` — so on the read that follows the opt-in, the old key
// has vanished from the list and a new one has appeared. It is the same
// session: same account, same principal, same sign-in.
//
// Treated as a stranger, it arrives with `matchedProfileName: null`, which
// means no label, no renewal armed, and nothing saying why. 実測 2026-08-22 on
// a live IAM-user browser: `SESSION_BELIEVED_ACTIVE_BUT_UNLISTED` followed by
// `SESSION_LISTED_WITHOUT_RECORD`, and a session the extension had been
// managing a minute earlier became one it did not recognise.
const slot = (name: string) =>
  `console.aws.amazon.com|${name}` as IdentitySlotKey;
const single = slot("~single");
const slotted = slot("210987654321-c6yybfzv");
const identity: ObservedIdentity = {
  accountId: "210987654321",
  accountName: null,
  principal: "arn:aws:iam::210987654321:user/reader",
};
const otherIdentity: ObservedIdentity = {
  accountId: "210987654321",
  accountName: null,
  principal: "arn:aws:sts::210987654321:assumed-role/Other/reader",
};

const managed = (
  key: IdentitySlotKey,
  who: ObservedIdentity = identity,
  profileName: string | null = "target",
): AwsSessionRecord => ({
  identitySlotKey: key,
  originalProvenance: "original",
  generation: 1,
  activationEpoch: 1,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: who,
  matchedProfileName: profileName,
  matchConfidence: profileName ? "confirmed" : "unknown",
  credentialSourceProfileName: "source",
  credentialSourceSlotKey: null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "issue",
  transitionId: "transition",
  tabIds: [],
  arrivalOrdinal: 1,
  firstObservedAt: 1,
  lastObservedAt: 2,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: 1_000,
  expiresAt: 4_000_000,
  expirationSource: "issued",
  status: "active",
});

const listing = (
  rows: Array<{ key: IdentitySlotKey; who?: ObservedIdentity }>,
  enumerated = true,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 5_000,
  current: rows[0]
    ? {
        slotKey: rows[0].key,
        identity: rows[0].who ?? identity,
        isCurrent: true,
        expiresAt: 9_000_000,
      }
    : null,
  otherSessions: rows.slice(1).map((row) => ({
    slotKey: row.key,
    identity: row.who ?? identity,
    isCurrent: false,
    expiresAt: 9_000_000,
  })),
  awsReportedSessionCount: rows.length,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated,
  diagnostics: [],
});

const reconcile = (
  records: AwsSessionRecord[],
  snapshot: AwsSessionSnapshot,
) => {
  const reconciler = new SessionReconciler(new AwsSessionRegistry(records));
  reconciler.reconcile([], snapshot, []);
  return reconciler.registry;
};

describe("a session that changed slots", () => {
  it("keeps the profile it was labelled with", () => {
    const registry = reconcile([managed(single)], listing([{ key: slotted }]));

    const moved = registry.get(slotted);
    expect(moved?.matchedProfileName).toBe("target");
    expect(moved?.matchConfidence).toBe("confirmed");
    // The credentials it holds are the ones it always held.
    expect(moved?.credentialOrigin).toBe("issue");
    expect(moved?.confirmedAssumedAt).toBe(1_000);
    // The expiry is the LIST's, not the old record's: this read is where AWS
    // said when the session ends.
    expect(moved?.expiresAt).toBe(9_000_000);
    // And the slot it left is over.
    expect(registry.get(single)?.status).not.toBe("active");
  });

  it("does not guess when two sessions could be the one that moved", () => {
    const registry = reconcile(
      [managed(single), managed(slot("~single-2"))],
      listing([{ key: slotted }]),
    );

    expect(registry.get(slotted)?.matchedProfileName).toBeNull();
  });

  it("does not carry a claim across a different identity", () => {
    const registry = reconcile(
      [managed(single)],
      listing([{ key: slotted, who: otherIdentity }]),
    );

    expect(registry.get(slotted)?.matchedProfileName).toBeNull();
  });

  it("does not move anything when the list did not enumerate", () => {
    // Nothing left, because nothing was counted. A read that failed is not
    // evidence that the old slot is gone.
    const registry = reconcile(
      [managed(single)],
      listing([{ key: slotted }], false),
    );

    expect(registry.get(slotted)?.matchedProfileName).toBeNull();
    expect(registry.get(single)?.status).toBe("active");
  });

  it("leaves a slot that is still listed alone", () => {
    const registry = reconcile(
      [managed(single)],
      listing([{ key: single }, { key: slotted }]),
    );

    expect(registry.get(slotted)?.matchedProfileName).toBeNull();
    expect(registry.get(single)?.matchedProfileName).toBe("target");
  });
});
