import { describe, expect, it } from "vitest";
import {
  AwsSessionRegistry,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";
import { entryPlansOf, sessionTreeOf } from "../src/domain/session-projection";
import { ChromeStorageSessionRegistryRepository } from "../src/infrastructure/session-registry-repository";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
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

// The slot keys sort the OPPOSITE way to the order these are met in, on
// purpose. The order used to be a timestamp with the slot key as the tie-break,
// and sessions read out of one listing share a millisecond — so every
// assertion below would pass on the old rule for the wrong reason if the two
// agreed.
const base = "console.aws.amazon.com|111111111111-zzzz" as IdentitySlotKey;
const earlier = "console.aws.amazon.com|222222222222-mmmm" as IdentitySlotKey;
const later = "console.aws.amazon.com|222222222222-aaaa" as IdentitySlotKey;
const afterwards =
  "console.aws.amazon.com|222222222222-0000" as IdentitySlotKey;

const asUser = {
  accountId: "111111111111",
  accountName: "example-alias",
  principal: "arn:aws:iam::111111111111:user/someone",
};
const asRole = (role: string) => ({
  accountId: "222222222222",
  accountName: "other-alias",
  principal: `arn:aws:sts::222222222222:assumed-role/${role}/session-workspace`,
});

// Three sessions met in one order and named in another, built the way
// production builds them: observed first, and told what they are afterwards.
const met = (): AwsSessionRegistry => {
  const registry = new AwsSessionRegistry();
  registry.observe({ key: base, identity: asUser, observedAt: 1_000 });
  registry.observe({
    key: earlier,
    identity: asRole("Alpha"),
    observedAt: 1_000,
  });
  registry.observe({ key: later, identity: asRole("Beta"), observedAt: 1_000 });
  return registry;
};

const named = (
  registry: AwsSessionRegistry,
  key: IdentitySlotKey,
  profileName: string,
  source: IdentitySlotKey | null = null,
): void => {
  registry.evidence.confirmTransition(
    landingInto(key, 0),
    {
      targetProfileName: profileName,
      credentialSourceProfileName: source === null ? null : "basis",
      credentialSourceSlotKey: source,
      transitionId: `t-${profileName}`,
      confirmedAssumedAt: 1_000,
    },
    { requestedAt: 0, observedAt: 2_000 },
  );
};

const places = (
  records: ReadonlyArray<AwsSessionRecord>,
): Array<[IdentitySlotKey, number, number]> =>
  [...sessionTreeOf(records)].map(([key, place]) => [
    key,
    place.firstSeenOrder,
    place.siblingOrder,
  ]);

const under = (
  records: ReadonlyArray<AwsSessionRecord>,
  parent: IdentitySlotKey,
): Array<[IdentitySlotKey, number]> =>
  [...sessionTreeOf(records)]
    .filter(([, place]) => place.parentSlotKey === parent)
    .map(([key, place]) => [key, place.siblingOrder]);

const plannedIn = (
  records: ReadonlyArray<AwsSessionRecord>,
  profileNames: ReadonlyArray<string>,
): IdentitySlotKey[] => [
  ...entryPlansOf(records, {
    observedAt: 5_000,
    configurationRevision: 1,
    profileIdentities: declaredProfiles(new Set(profileNames)),
    usableProfileNames: new Set(profileNames),
    // The order is what is under test, and it is the same however the issuer
    // answers — so it is said once, plainly, rather than left to a default.
    issuerCapabilitiesByProfile: new Map(
      profileNames.map((name) => [
        name,
        {
          capability: "unavailable" as const,
          observedAt: 4_000,
          expiresAt: 304_000,
        },
      ]),
    ),
  }).keys(),
];

// The same reading with REAL identities in the configuration, which is what
// the resolver needs to move a session from `unconfirmed` to a unique match.
const plannedWith = (
  records: ReadonlyArray<AwsSessionRecord>,
  profiles: ReadonlyArray<ProfileIdentity>,
): Array<[IdentitySlotKey, number]> =>
  [
    ...entryPlansOf(records, {
      observedAt: 5_000,
      configurationRevision: 1,
      profileIdentities: profiles,
      usableProfileNames: new Set(profiles.map((p) => p.profileName)),
      issuerCapabilitiesByProfile: new Map(),
    }).keys(),
  ].map((key) => [
    key,
    records.find((record) => record.identitySlotKey === key)!.arrivalOrdinal,
  ]);

const area = () => {
  const store: Record<string, unknown> = {};
  return {
    store,
    get: async (key: string) => ({ [key]: store[key] }),
    set: async (values: Record<string, unknown>) => {
      Object.assign(store, values);
    },
    remove: async (key: string) => {
      delete store[key];
    },
  };
};

describe("a row keeps its place", () => {
  it("when a session that arrived unnamed is finally named", () => {
    const registry = met();
    const before = places(registry.values());
    expect(before).toEqual([
      [base, 0, 0],
      [earlier, 1, 1],
      [later, 2, 2],
    ]);

    named(registry, earlier, "alpha");
    named(registry, later, "beta");

    expect(places(registry.values())).toEqual(before);
  });

  it("when the session expires and the slot is held again", () => {
    const registry = met();
    const before = places(registry.values());

    registry.observation.markExpired(earlier, 3_000);
    expect(places(registry.values())).toEqual(before);

    registry.observe({
      key: earlier,
      identity: asRole("Alpha"),
      observedAt: 4_000,
      expiresAt: 9_000_000,
    });
    expect(registry.get(earlier)?.status).toBe("active");
    expect(places(registry.values())).toEqual(before);
  });

  // Through `entryPlansOf`, because that is the reading that HAS a configuration
  // in it: a tree that never looks one up cannot demonstrate that losing one
  // moves nothing.
  it("when its profile leaves the configuration and comes back", () => {
    const registry = met();
    named(registry, earlier, "alpha");
    named(registry, later, "beta");
    const records = registry.values();
    const drawn = [base, earlier, later];

    expect(plannedIn(records, ["alpha", "beta"])).toEqual(drawn);
    expect(plannedIn(records, [])).toEqual(drawn);
    expect(plannedIn(records, ["alpha", "beta"])).toEqual(drawn);
  });

  it("under a parent it was cut off from and returned to", () => {
    const registry = met();
    named(registry, earlier, "alpha", base);
    named(registry, later, "beta", base);
    expect(under(registry.values(), base)).toEqual([
      [earlier, 0],
      [later, 1],
    ]);

    // Retention takes the session below them, and one nobody had seen arrives
    // while it is gone.
    const orphaned = registry
      .values()
      .filter((record) => record.identitySlotKey !== base);
    expect([...sessionTreeOf(orphaned).keys()]).toEqual([earlier, later]);
    registry.observe({
      key: afterwards,
      identity: asRole("Gamma"),
      observedAt: 6_000,
    });

    expect(under(registry.values(), base)).toEqual([
      [earlier, 0],
      [later, 1],
    ]);
  });
});

// THE ORDER IS THE TREE'S ONE JOB, and it is a TOTAL order.
//
// Every input below changes something the tree is allowed to read — whether a
// parent can be found, whether the configuration names a session, which order
// the records arrive in — and none of them may move a row relative to its
// siblings. The three were separate round trips before there was a comparator
// to point at.
describe("the order does not depend on anything but the token", () => {
  it("keeps a sibling set in one order whether or not the parentage resolves", () => {
    const registry = met();
    named(registry, earlier, "alpha", base);
    named(registry, later, "beta", base);
    const attached = registry.values();
    expect(under(attached, base)).toEqual([
      [earlier, 0],
      [later, 1],
    ]);

    // The session they were taken from is gone, so neither edge resolves and
    // both are drawn at the top. They are the same two rows in the same order.
    const orphaned = attached.filter(
      (record) => record.identitySlotKey !== base,
    );
    expect([...sessionTreeOf(orphaned)].map(([key]) => key)).toEqual([
      earlier,
      later,
    ]);
  });

  it("does not move a row when the resolver goes from unconfirmed to unique", () => {
    const registry = met();
    named(registry, earlier, "alpha");
    const declared: ProfileIdentity[] = [
      { profileName: "alpha", accountRef: "222222222222", roleName: "Alpha" },
      { profileName: "beta", accountRef: "222222222222", roleName: "Beta" },
    ];
    const confirmed = plannedWith(registry.values(), declared);

    // The confirmation is dropped and the configuration still names exactly one
    // profile of this account and this role — the state the whole reconnection
    // is about. The row is routed again, and it is routed WHERE IT WAS.
    const record = registry.get(earlier)!;
    record.matchConfidence = "unknown";
    record.matchedProfileName = null;

    expect(plannedWith(registry.values(), declared)).toEqual(confirmed);
  });

  it("emits the rows a cycle left unrooted in the token's order, not the array's", () => {
    const registry = met();
    // Each names the other, so neither is under anything and both fall to the
    // pass that catches what the walk could not reach.
    named(registry, earlier, "alpha", later);
    named(registry, later, "beta", earlier);
    const records = registry.values();
    const forwards = [...sessionTreeOf(records).keys()];

    expect(forwards).toEqual([base, earlier, later]);
    expect([...sessionTreeOf([...records].reverse()).keys()]).toEqual(forwards);
    expect([
      ...sessionTreeOf([records[2], records[0], records[1]]).keys(),
    ]).toEqual(forwards);
  });
});

describe("the token a row's place is read from", () => {
  it("is still there after a restart, and the next session lands behind it", async () => {
    const backing = area();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    );
    const registry = met();
    const written = registry.values();

    await repository.commit(() => written);
    const read = await repository.read();

    expect(read.map((record) => record.arrivalOrdinal)).toEqual(
      written.map((record) => record.arrivalOrdinal),
    );
    const restarted = new AwsSessionRegistry(read);
    restarted.observe({
      key: afterwards,
      identity: asRole("Gamma"),
      observedAt: 6_000,
    });
    expect([...sessionTreeOf(restarted.values()).keys()]).toEqual([
      base,
      earlier,
      later,
      afterwards,
    ]);
  });
});

// A store written before there was a token, ordered so that the array's own
// order disagrees with the clock the migration reads: whichever the migration
// actually used is visible in the answer.
const storedWithoutTokens = (): unknown[] => {
  const registry = new AwsSessionRegistry();
  registry.observe({
    key: earlier,
    identity: asRole("Alpha"),
    observedAt: 2_000,
  });
  registry.observe({ key: base, identity: asUser, observedAt: 1_000 });
  return registry.values().map((record) => {
    const stored: Record<string, unknown> = { ...record };
    delete stored.arrivalOrdinal;
    return stored;
  });
};

describe("a stored registry from before the token existed", () => {
  it("gives every row the order the clock that stood in for it implied", async () => {
    const backing = area();
    backing.store["sessions.registry"] = {
      schemaVersion: 8,
      records: storedWithoutTokens(),
    };

    const read = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    ).read();

    expect(
      read.map((record) => [record.identitySlotKey, record.arrivalOrdinal]),
    ).toEqual([
      [earlier, 2],
      [base, 1],
    ]);
    expect([...sessionTreeOf(read).keys()]).toEqual([base, earlier]);
  });

  it("gives the same rows the same tokens however often it is read", async () => {
    const stored = storedWithoutTokens();
    const one = area();
    const other = area();
    one.store["sessions.registry"] = {
      schemaVersion: 8,
      records: structuredClone(stored),
    };
    other.store["sessions.registry"] = {
      schemaVersion: 8,
      records: structuredClone(stored),
    };
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      one as never,
    );

    const once = await repository.read();
    const elsewhere = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      other as never,
    ).read();
    const again = await repository.read();

    expect(elsewhere).toEqual(once);
    expect(again).toEqual(once);
  });
});
