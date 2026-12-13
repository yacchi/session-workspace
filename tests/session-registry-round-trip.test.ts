import { describe, expect, it } from "vitest";
import { ChromeStorageSessionRegistryRepository } from "../src/infrastructure/session-registry-repository";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
import {
  AwsSessionRegistry,
  SINGLE_CONSOLE_SESSION_KEY,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";
import { attributionAgainst } from "../src/domain/session-projection";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import { landingInto } from "./landing-reads";

const key = "console.aws.amazon.com|210987654321-kbggs2rx" as IdentitySlotKey;
const identity = {
  accountId: "210987654321",
  accountName: "example-alias",
  principal: "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
};

const area = () => {
  const store: Record<string, unknown> = {};
  return {
    store,
    get: async (k: string) => ({ [k]: store[k] }),
    set: async (values: Record<string, unknown>) => {
      Object.assign(store, values);
    },
    remove: async (k: string) => {
      delete store[k];
    },
  };
};

// The gap this closes: every unit test built records from a fixture that was
// edited in lockstep with the type, so nothing ever put a record the CODE
// produces through the validator the REPOSITORY writes with. `age` was removed
// from an identity and the record validator kept demanding it, so every write
// threw SESSION_REGISTRY_INVALID in the browser while the suite stayed green.
describe("a record this code produces, through the storage it is written to", () => {
  it("survives being written and read back", async () => {
    const backing = area();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    );
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      tabId: 7,
      allowConfirmedReactivation: false,
      expiresAt: 1_785_581_159_000,
    });

    await repository.commit(() => registry.values());

    const read = await repository.read();
    expect(read).toHaveLength(1);
    expect(read[0].identity).toEqual(identity);
    expect(read[0].expiresAt).toBe(1_785_581_159_000);
    expect(read[0].expirationSource).toBe("exact");
  });

  it("keeps a record stored back when identities still carried an age", async () => {
    const backing = area();
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
    });
    const [record] = registry.values();
    backing.store["sessions.registry"] = {
      schemaVersion: 2,
      records: [
        { ...record, identity: { ...record.identity, age: "2 hours" } },
      ],
    };

    const read = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    ).read();

    expect(read).toHaveLength(1);
    expect(read[0].identity).toEqual(identity);
    expect(
      (backing.store["sessions.registry"] as { schemaVersion: number })
        .schemaVersion,
    ).toBe(9);
  });

  // The same failure the `age` migration above exists for, one field later.
  // Every session stored before the issue path could say so was entered by
  // switching, which is what the default states — and stating it is what keeps
  // the exact-keys validator from freezing the whole registry silently.
  it("reads records stored before a session could say it was issued", async () => {
    const backing = area();
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
    });
    const [record] = registry.values();
    const withoutOrigin: Record<string, unknown> = { ...record };
    delete withoutOrigin.credentialOrigin;
    backing.store["sessions.registry"] = {
      schemaVersion: 3,
      records: [withoutOrigin],
    };

    const read = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    ).read();

    expect(read).toHaveLength(1);
    expect(read[0].credentialOrigin).toBe("switch");
    expect(
      (backing.store["sessions.registry"] as { schemaVersion: number })
        .schemaVersion,
    ).toBe(9);
  });

  // The third time, and the same failure: a record could once name a confidence
  // the record type no longer offers, and the validator is exact. Leaving one
  // alone would fail EVERY write with SESSION_REGISTRY_INVALID and freeze the
  // registry silently — so it is repaired, not dropped, and repaired whole.
  it("repairs a record that names a confidence nothing writes any more", async () => {
    const backing = area();
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
    });
    const [record] = registry.values();
    backing.store["sessions.registry"] = {
      schemaVersion: 4,
      records: [
        {
          ...record,
          matchedProfileName: "guessed",
          matchConfidence: "unique-inferred",
        },
      ],
    };

    const read = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    ).read();

    expect(read).toHaveLength(1);
    expect(read[0].matchConfidence).toBe("unknown");
    // The label went, so everything the label vouched for went with it.
    expect(read[0].matchedProfileName).toBeNull();
    expect(read[0].transitionId).toBeNull();
  });

  // `confirmed` names a profile. A record that claims the confidence without
  // the name is a pair half-written, and `identifiedProfileName` reads the pair
  // as one fact — so the half-written form is repaired on the way in rather
  // than left for every reader to guess at.
  it("repairs a record confirmed as nothing in particular", async () => {
    const backing = area();
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
    });
    const [record] = registry.values();
    backing.store["sessions.registry"] = {
      schemaVersion: 4,
      records: [
        { ...record, matchedProfileName: null, matchConfidence: "confirmed" },
      ],
    };

    const read = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    ).read();

    expect(read).toHaveLength(1);
    expect(read[0].matchConfidence).toBe("unknown");
  });
});

// ONE BAD RECORD USED TO COST EVERY OTHER ONE.
//
// Each migration ended in `validateRoot(migrated) ? migrated : null`, and that
// validator runs `.every(validateAwsSessionRecord)` — so a single record the
// validator refused made the whole read answer `[]`, which is exactly what a
// browser that has never held a session answers. The 5 → 6 step is on the path
// every existing user takes, so the loss was not hypothetical.
describe("a stored registry with one record that cannot be carried forward", () => {
  const KEPT = 12;
  const slotFor = (index: number) =>
    `console.aws.amazon.com|111111111111-s${index}` as IdentitySlotKey;

  const storedAtVersion5 = (): Record<string, unknown>[] => {
    const registry = new AwsSessionRegistry();
    for (let index = 0; index < KEPT; index += 1)
      registry.observe({
        key: slotFor(index),
        identity: identity,
        observedAt: Date.now(),
        allowConfirmedReactivation: false,
      });
    // The field the 5 → 6 step exists to remove, so these really do go through
    // the migration rather than past it.
    return registry
      .values()
      .map((record) => ({ ...record, openedFromProfileName: null }));
  };

  const readWith = async (records: unknown[]) => {
    const backing = area();
    backing.store["sessions.registry"] = { schemaVersion: 5, records };
    const appended: ProviderDiagnosticEvent[] = [];
    const read = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
      {
        diagnostics: {
          append: async (event) => {
            appended.push(event);
          },
        },
      },
    ).read();
    return { read, appended, backing };
  };

  it("keeps every record but the one", async () => {
    const { read } = await readWith([
      ...storedAtVersion5(),
      { identitySlotKey: slotFor(99), status: "active" },
    ]);

    expect(read).toHaveLength(KEPT);
    expect(read.map((record) => record.identitySlotKey)).not.toContain(
      slotFor(99),
    );
  });

  // Dropping in silence is the fault, not dropping. A reader whose session is
  // gone has one question, and the answer has to name the slot.
  it("says which record went and why", async () => {
    const { appended } = await readWith([
      ...storedAtVersion5(),
      { identitySlotKey: slotFor(99), status: "active" },
    ]);

    // The write-back the read ends in says what it wrote, so the ring holds
    // that line too; one DROP is still the claim.
    const dropped = appended.filter(
      (event) => event.code === "SESSION_REGISTRY_RECORD_DROPPED",
    );
    expect(dropped).toHaveLength(1);
    expect(dropped[0].detail).toContain("code=record-invalid");
    expect(dropped[0].detail).toContain(`slot=${slotFor(99)}`);
  });

  it("stores the salvaged registry back, at the current version", async () => {
    const { backing } = await readWith([
      ...storedAtVersion5(),
      { identitySlotKey: slotFor(99), status: "active" },
    ]);

    expect(backing.store["sessions.registry"]).toMatchObject({
      schemaVersion: 9,
    });
    expect(
      (backing.store["sessions.registry"] as { records: unknown[] }).records,
    ).toHaveLength(KEPT);
  });

  // A registry already written at the current version is read one record at a
  // time too. Without it the salvage would only ever run once — on the upgrade
  // — and the next read of a store that has since acquired a bad row would
  // empty it again.
  it("salvages a registry already stored at the current version", async () => {
    const backing = area();
    backing.store["sessions.registry"] = {
      schemaVersion: 8,
      records: [
        ...storedAtVersion5().map(({ openedFromProfileName, ...rest }) => {
          void openedFromProfileName;
          return { ...rest, pendingContinuityBoundary: null };
        }),
        { identitySlotKey: slotFor(99), status: "active" },
      ],
    };

    const read = await new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    ).read();

    expect(read).toHaveLength(KEPT);
  });

  // The one thing that is still all-or-nothing, and for a reason: a version
  // this build has never heard of is a shape whose records nothing here knows
  // how to read one at a time either.
  //
  // AND IT SAYS SO RATHER THAN ANSWERING `[]`. The empty list is the answer a
  // browser that has never held a session gives, so a caller that cannot tell
  // the two apart writes it back over a store a newer build filled.
  it("still refuses a root version it does not know, and says so", async () => {
    const backing = area();
    const stored = { schemaVersion: 99, records: storedAtVersion5() };
    backing.store["sessions.registry"] = stored;
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing as never,
    );

    await expect(repository.read()).rejects.toMatchObject({
      code: "SESSION_REGISTRY_UNREADABLE",
      reason: "unknown-legacy",
    });
    await expect(repository.commit((current) => current)).rejects.toMatchObject(
      { code: "SESSION_REGISTRY_UNREADABLE" },
    );
    // Nothing was initialised over it, and no surface was published beside it.
    expect(Object.keys(backing.store)).toEqual(["sessions.registry"]);
    expect(backing.store["sessions.registry"]).toBe(stored);
  });
});

// The single-session Console's key is the constant `~single` — "there is one" —
// so every sign-in reuses the SAME record. Without forgetting what the previous
// holder earned, the profile name, the confidence and the transition of
// whoever held the slot last are handed straight to whoever holds it now.
//
// Observed in a real legacy Console: a plain IAM user session labelled,
// confidently, as a role from a configuration that no longer existed.
describe("a slot that a different identity has taken over", () => {
  const single = SINGLE_CONSOLE_SESSION_KEY;
  const asRole = {
    accountId: "210987654321",
    accountName: "example-alias",
    principal: "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
  };
  const asUser = {
    accountId: "210987654321",
    accountName: "example-alias",
    principal: "arn:aws:iam::210987654321:user/alice",
  };

  const held = (): AwsSessionRegistry => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: single,
      identity: asRole,
      observedAt: Date.now(),
      tabId: 1,
    });
    registry.confirmTransition(
      landingInto(single, 0),
      {
        targetProfileName: "readonly",
        credentialSourceProfileName: null,
        credentialSourceSlotKey: null,
        transitionId: "t-1",
        confirmedAssumedAt: 1_000,
      },
      { requestedAt: 0, observedAt: Date.now() },
    );
    return registry;
  };

  it("keeps nothing the previous identity earned", () => {
    const registry = held();
    expect(registry.get(single)).toMatchObject({
      matchedProfileName: "readonly",
      matchConfidence: "confirmed",
    });

    registry.observe({
      key: single,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 2,
    });

    expect(registry.get(single)).toMatchObject({
      identity: asUser,
      matchedProfileName: null,
      matchConfidence: "unknown",
      transitionId: null,
      confirmedAssumedAt: null,
      // Read off the new identity, not carried over: this one IS an IAM user.
      originalProvenance: "original",
    });
  });

  // Anything still pending was about the session that is gone.
  it("counts as a new activation", () => {
    const registry = held();
    const before = registry.get(single)!;

    registry.observe({
      key: single,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 2,
    });

    expect(registry.get(single)!.generation).toBe(before.generation + 1);
    expect(registry.get(single)!.activationEpoch).toBe(
      before.activationEpoch + 1,
    );
  });

  // The same session, seen again, keeps everything. Only a stated difference
  // counts — an observation that could not read the principal is thin, not
  // contradictory.
  it.each([
    ["the same identity", asRole],
    ["an observation that read no principal", { ...asRole, principal: null }],
  ])("keeps what it learned across %s", (_name, seen) => {
    const registry = held();

    registry.observe({
      key: single,
      identity: seen,
      observedAt: Date.now(),
      tabId: 3,
    });

    expect(registry.get(single)).toMatchObject({
      matchedProfileName: "readonly",
      matchConfidence: "confirmed",
      transitionId: "t-1",
    });
  });
});

// A confirmed label names a profile. Once the configuration no longer has that
// profile, the label is the name of something that is gone, still shown
// confidently — and on the single-session key it outlives sign-ins, so it can
// be a name from a configuration the user replaced days ago.
describe("a label whose profile the configuration no longer has", () => {
  const single = SINGLE_CONSOLE_SESSION_KEY;
  const asUser = {
    accountId: "210987654321",
    accountName: "example-alias",
    principal: "arn:aws:iam::210987654321:user/alice",
  };

  const labelled = (): AwsSessionRegistry => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: single,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 1,
    });
    registry.evidence.confirmTransition(
      landingInto(single, 0),
      {
        targetProfileName: "gone-from-config",
        credentialSourceProfileName: null,
        credentialSourceSlotKey: null,
        transitionId: "t-1",
        confirmedAssumedAt: 1_000,
      },
      { requestedAt: 0, observedAt: Date.now() },
    );
    return registry;
  };

  // THE LOOKUP FAILS, AND THE RECORD DOES NOT MOVE. This used to be applied by
  // editing the record, which could not be undone: see `Attribution`.
  it("is unresolved against the configuration in force", () => {
    const registry = labelled();

    const attribution = attributionAgainst(new Set(["something", "else"])).of(
      registry.get(single) as AwsSessionRecord,
    );

    expect(attribution).toEqual({
      // NAMED ANYWAY. The lookup failed; what the evidence confirmed did not.
      profileName: "gone-from-config",
      resolution: "outside-configuration",
    });
  });

  it("resolves when the configuration still has it", () => {
    const registry = labelled();

    expect(
      attributionAgainst(new Set(["gone-from-config"])).of(
        registry.get(single) as AwsSessionRecord,
      ),
    ).toEqual({ profileName: "gone-from-config", resolution: "resolved" });
  });

  // THE WHOLE POINT OF DERIVING IT. A provider fetch that has not landed yet is
  // a configuration without the profile, and the session used to lose its name
  // for good — never attributed again, so never renewed again.
  it("resolves again once the profile is back", () => {
    const registry = labelled();
    const record = registry.get(single) as AwsSessionRecord;

    attributionAgainst(new Set(["something"])).of(record);

    expect(
      attributionAgainst(new Set(["gone-from-config"])).of(record),
    ).toEqual({ profileName: "gone-from-config", resolution: "resolved" });
  });
});

// "Signed in as itself" is a fact the identity states. It was read only when a
// record was created, so a record that predates knowing the principal stayed
// "unknown" forever — and that flag is what a switch orders candidate sessions
// by when it has to choose which one to be asked as.
describe("provenance, once the principal is known", () => {
  const single = SINGLE_CONSOLE_SESSION_KEY;
  const thin = { accountId: null, accountName: null, principal: null };
  const asUser = {
    accountId: "210987654321",
    accountName: "example-alias",
    principal: "arn:aws:iam::210987654321:user/alice",
  };

  it("is upgraded when a later observation reads an IAM user", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: single,
      identity: thin,
      observedAt: Date.now(),
      tabId: 1,
    });
    expect(registry.get(single)!.originalProvenance).toBe("unknown");

    registry.observe({
      key: single,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 1,
    });

    expect(registry.get(single)!.originalProvenance).toBe("original");
  });

  // Earned through a confirmed transition, and not readable off an identity.
  it("never downgrades a managed role", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: single,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 1,
    });
    registry.confirmTransition(
      landingInto(single, 0),
      {
        targetProfileName: "target",
        credentialSourceProfileName: "base",
        credentialSourceSlotKey: single,
        transitionId: "t-1",
        confirmedAssumedAt: 1_000,
      },
      { requestedAt: 0, observedAt: Date.now() },
    );
    const earned = registry.get(single)!.originalProvenance;

    registry.observe({
      key: single,
      identity: asUser,
      observedAt: Date.now(),
      tabId: 1,
    });

    expect(registry.get(single)!.originalProvenance).toBe(earned);
  });
});
