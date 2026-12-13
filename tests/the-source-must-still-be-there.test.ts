import { describe, expect, it } from "vitest";

import {
  AwsSessionRegistry,
  extractIdentitySlotKey,
  sourceInstanceRefOf,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import {
  entryPlansOf,
  transitionEvidenceOf,
} from "../src/domain/session-projection";
import { createPendingTransition } from "../src/domain/transition";
import { ChromeStoragePendingTransitionRepository } from "../src/infrastructure/transition-repository";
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

// WHAT A SLOT KEY CANNOT SAY, and what was being asked of it anyway.
//
// AWS reuses a slot. The source of a switch was named by slot alone, and
// "something is in that slot" was read as "the session we meant is still
// there" — two different claims that a bare key cannot tell apart.

const sourceKey = extractIdentitySlotKey(
  "https://source-slot.us-east-1.console.aws.amazon.com/",
)!;
const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const sourceIdentity: ObservedIdentity = {
  accountId: "111111111111",
  accountName: "Main",
  principal: "arn:aws:iam::111111111111:role/MainRole",
};
const strangerIdentity: ObservedIdentity = {
  accountId: "333333333333",
  accountName: null,
  principal: "arn:aws:iam::333333333333:role/SomebodyElse",
};

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: this.value[key] } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    this.value = { ...this.value, ...JSON.parse(JSON.stringify(value)) };
  }
}

describe("the session a record says it came from", () => {
  // Built the only way production builds one: observed, then confirmed.
  const switchedFrom = (basis: IdentitySlotKey): AwsSessionRegistry => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: targetKey,
      identity: {
        accountId: "222222222222",
        accountName: null,
        principal:
          "arn:aws:sts::222222222222:assumed-role/path/WorkingRole/somebody",
      },
      observedAt: Date.now(),
    });
    registry.evidence.confirmTransition(
      landingInto(targetKey, 0),
      {
        targetProfileName: "working",
        credentialSourceProfileName: "credential",
        credentialSourceSlotKey: basis,
        transitionId: "t-1",
        confirmedAssumedAt: 1_000,
      },
      { requestedAt: 0, observedAt: Date.now() },
    );
    return registry;
  };
  const planFor = (registry: AwsSessionRegistry) =>
    entryPlansOf(registry.values(), {
      observedAt: 5_000,
      configurationRevision: 3,
      profileIdentities: declaredProfiles(new Set(["working", "credential"])),
      usableProfileNames: new Set(["working", "credential"]),
      // The issuer refused, so the source really is the only way in and "it is
      // not held" is the truth about it. Left unsaid, these cases would be
      // reading a route under an unstated condition.
      issuerCapabilitiesByProfile: new Map([
        [
          "working",
          {
            capability: "unavailable" as const,
            observedAt: 4_000,
            expiresAt: 304_000,
          },
        ],
        [
          "credential",
          {
            capability: "unavailable" as const,
            observedAt: 4_000,
            expiresAt: 304_000,
          },
        ],
      ]),
    }).get(targetKey)!;

  // The record names a slot and has never named more. Saying so in the type is
  // the point: the old shape left the epoch merely absent, and every reader
  // that "compared the source" was silently comparing half of it.
  it("names a slot, and offers no activation to act on", () => {
    const registry = switchedFrom(sourceKey);
    registry.observe({
      key: sourceKey,
      identity: sourceIdentity,
      observedAt: Date.now(),
    });

    const source = transitionEvidenceOf(registry.get(targetKey)!).source!;

    expect(source.kind).toBe("legacy-slot");
    expect(sourceInstanceRefOf(source)).toBeNull();
  });

  // AND THE PLAN DOES NOT INVENT ONE. The activation in an `EntryPlan` is read
  // off the session the browser holds RIGHT NOW, so when the slot changes hands
  // the plan moves with it — it never claims the incarnation that was actually
  // switched from, because nothing recorded which that was.
  it("cannot say which activation, so a plan authorizes only the live one", () => {
    const registry = switchedFrom(sourceKey);
    registry.observe({
      key: sourceKey,
      identity: sourceIdentity,
      observedAt: Date.now(),
    });
    expect(planFor(registry).source?.activationEpoch).toBe(1);

    registry.observe({
      key: sourceKey,
      identity: strangerIdentity,
      observedAt: Date.now(),
    });

    const source = transitionEvidenceOf(registry.get(targetKey)!).source!;
    expect(sourceInstanceRefOf(source)).toBeNull();
    expect(planFor(registry).source).toEqual({
      identitySlotKey: sourceKey,
      activationEpoch: 2,
    });
  });

  // Shown, and not acted on. The row still says where the session came from —
  // the reader wants to see it — while the plan refuses to name an entry,
  // because nothing the browser holds is the session that was named.
  it("is still displayed when nothing holds the slot, and still plans nothing", () => {
    const registry = switchedFrom(sourceKey);

    expect(
      transitionEvidenceOf(registry.get(targetKey)!).source,
    ).not.toBeNull();
    expect(planFor(registry).source).toBeNull();
    expect(planFor(registry).declineReason).toBe("source-not-held");
  });
});

describe("pending transitions written by an older build", () => {
  const stored = (over: Record<string, unknown> = {}) => {
    const fresh = createPendingTransition({
      transitionId: "older",
      configurationRevision: 1,
      sourceProfileName: "credential",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 100_000,
    });
    const { expectedSource, ...version1 } = { ...fresh, schemaVersion: 1 };
    void expectedSource;
    return { ...version1, ...over };
  };
  const repositoryOver = (items: unknown[]) => {
    const area = new MemoryArea();
    area.value = { "transitions.pending": { schemaVersion: 1, items } };
    return new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
  };

  // Nothing can recover the activation it was armed against — the session in
  // that slot then may be gone, and the one there now is a different one. So it
  // reads as unbound, and the re-check stands down rather than refusing a
  // switch for having been started by the previous version.
  it("read back with no activation bound, rather than an invented one", async () => {
    const items = await repositoryOver([stored()]).readAll(20);

    expect(items).toHaveLength(1);
    expect(items[0].expectedSource).toBeNull();
    // And the read it never took reads as none, rather than as an absent key
    // nothing downstream could tell from a shape this build has not seen.
    expect(items[0].occupancyBefore).toBeNull();
    expect(items[0].schemaVersion).toBe(3);
    expect(items[0].sourceIdentitySlotKey).toBe(sourceKey);
  });

  // One unreadable row used to answer `[]`, which is what a browser with no
  // switch in flight answers — so the switch that WAS in flight had nothing to
  // be confirmed against and stayed unattributed for good.
  it("keep the ones that can be read when one of them is rubbish", async () => {
    const items = await repositoryOver([
      stored({ transitionId: "first" }),
      { schemaVersion: 1, transitionId: "not-a-transition" },
      stored({ transitionId: "second" }),
    ]).readAll(20);

    expect(items.map((item) => item.transitionId)).toEqual(["first", "second"]);
  });

  // The different question: a container shape nothing here has ever written
  // holds rows nothing here knows how to read one at a time either.
  it("are dropped whole when the store itself is a version nothing wrote", async () => {
    const area = new MemoryArea();
    area.value = {
      "transitions.pending": { schemaVersion: 99, items: [stored()] },
    };
    const repository = new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );

    expect(await repository.readAll(20)).toEqual([]);
  });
});
