import { describe, expect, it } from "vitest";
import {
  ChromeStorageSessionRegistryRepository,
  INACTIVE_RETENTION_MS,
  type SessionRegistryRepository,
} from "../src/infrastructure/session-registry-repository";
import {
  COMMIT_NONCE_EMPTY,
  commitNonceOf,
  SNAPSHOT_FORMAT_VERSION,
  SNAPSHOT_HEAD_KEY,
  SNAPSHOT_SLOT_KEYS,
  SessionSnapshotPlane,
  snapshotHeadChecksum,
  type CommitNonce,
  type SessionSnapshotFrame,
  type SessionSnapshotHead,
  type SnapshotSlot,
} from "../src/infrastructure/session-snapshot-plane";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import {
  decodeSessionSnapshot,
  encodeSessionSnapshot,
} from "../src/infrastructure/session-snapshot-codec";
import {
  AwsSessionRegistry,
  sessionInstanceRef,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  extensionVersionOf,
  type ExtensionVersion,
} from "../src/domain/extension-version";
import { chainedRecords } from "./session-snapshot-surfaces";

const LEGACY_KEY = "sessions.registry";
const clone = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

// A STORAGE AREA THAT CAN FAIL THE WAY CHROME FAILS, and at the exact moment
// each of the boundaries below is crossed. `onSet` refuses before anything is
// stored — a write that did not happen. `afterSet` runs once the bytes are
// down, so it can throw the answer away (the write DID happen) or edit what
// landed (the bytes are not what was handed over).
interface Backing extends LocalOnlyArea {
  store: Record<string, unknown>;
  onSet: ((key: string, value: unknown) => Error | null) | null;
  afterSet: ((key: string, value: unknown) => void) | null;
}

const area = (): Backing => {
  const store: Record<string, unknown> = {};
  const backing: Backing = {
    store,
    onSet: null,
    afterSet: null,
    get: async (key: string) => ({ [key]: clone(store[key]) }),
    set: async (values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        const refused = backing.onSet?.(key, value) ?? null;
        if (refused) throw refused;
        store[key] = clone(value);
        backing.afterSet?.(key, value);
      }
    },
    remove: async (key: string) => {
      delete store[key];
    },
  };
  return backing;
};

const quota = (): Error =>
  new Error("Resource::kQuotaBytes quota exceeded", {});

const collected = (): {
  sink: { append: (event: ProviderDiagnosticEvent) => Promise<void> };
  events: ProviderDiagnosticEvent[];
} => {
  const events: ProviderDiagnosticEvent[] = [];
  return {
    events,
    sink: {
      append: async (event) => {
        events.push(event);
      },
    },
  };
};

const slotOf = (account: string): IdentitySlotKey =>
  `console.aws.amazon.com|${account}-kbggs2rx` as IdentitySlotKey;

const recordFor = (account: string, observedAt: number): AwsSessionRecord => {
  const registry = new AwsSessionRegistry();
  registry.observe({
    key: slotOf(account),
    identity: {
      accountId: account,
      accountName: "example-alias",
      principal: `arn:aws:sts::${account}:assumed-role/ExampleRole/example`,
    },
    observedAt,
    tabId: 7,
    allowConfirmedReactivation: false,
    expiresAt: observedAt + 3_600_000,
  });
  return registry.values()[0];
};

const first = "111111111111";
const second = "222222222222";
const third = "333333333333";
const slots = (records: ReadonlyArray<AwsSessionRecord>): string[] =>
  records.map((record) => record.identitySlotKey).sort();

let minted = 0;
// Named, so that a test can say which write it is looking at. The property the
// PRODUCTION nonce has — surviving a worker restart — is held separately below.
const counting = () => () => commitNonceOf(`nonce-${(minted += 1)}`);

const build = (
  backing: Backing,
  diagnostics?: { append: (event: ProviderDiagnosticEvent) => Promise<void> },
  createCommitNonce: () => CommitNonce = counting(),
): SessionRegistryRepository =>
  new ChromeStorageSessionRegistryRepository(
    new SnapshotCommitOwner(),
    backing,
    {
      diagnostics,
      createCommitNonce,
    },
  );

const headOf = (backing: Backing): SessionSnapshotHead | undefined =>
  backing.store[SNAPSHOT_HEAD_KEY] as SessionSnapshotHead | undefined;
const frameOf = (
  backing: Backing,
  slot: SnapshotSlot,
): SessionSnapshotFrame | undefined =>
  backing.store[SNAPSHOT_SLOT_KEYS[slot]] as SessionSnapshotFrame | undefined;

// A surface a crashed worker left behind: written, never named by a head.
const plant = (
  backing: Backing,
  slot: SnapshotSlot,
  generation: number,
  records: ReadonlyArray<AwsSessionRecord>,
): SessionSnapshotFrame => {
  const frame: SessionSnapshotFrame = {
    formatVersion: SNAPSHOT_FORMAT_VERSION,
    generation,
    commitNonce: `planted-${slot}-${generation}`,
    snapshot: encodeSessionSnapshot(records),
  };
  backing.store[SNAPSHOT_SLOT_KEYS[slot]] = clone(frame);
  return frame;
};

const settled = async (backing: Backing): Promise<Backing> => {
  await build(backing).commit(() => [recordFor(first, 1_000)]);
  return backing;
};

describe("the head that names a surface", () => {
  it("names the slot, the write, and the bytes — never itself", async () => {
    const backing = await settled(area());
    const head = headOf(backing)!;
    const frame = frameOf(backing, head.slot)!;

    expect(Object.keys(head).sort()).toEqual([
      "checksum",
      "commitNonce",
      "formatVersion",
      "generation",
      "migratedAtVersion",
      "slot",
    ]);
    expect(head.slot).toBe("a");
    expect(Number.isSafeInteger(head.generation)).toBe(true);
    expect(head.generation).toBeGreaterThan(0);
    expect(head.commitNonce).toBe(frame.commitNonce);
    // Over the payload and the metadata that decides where it lives, and the
    // checksum is not one of the things it covers.
    const { checksum, ...named } = head;
    expect(snapshotHeadChecksum(named, frame)).toBe(checksum);
  });

  it("mints a nonce that survives the worker being killed and rebuilt", async () => {
    // Two planes are two worker generations. A module-level counter would give
    // both of them the same first name, and MV3 kills a worker whenever it
    // feels like it.
    const one = new SessionSnapshotPlane(area());
    const other = new SessionSnapshotPlane(area());
    const commit = (plane: SessionSnapshotPlane) =>
      plane.commit({
        records: [recordFor(first, 1_000)],
        head: null,
        from: null,
      });

    expect((await commit(one)).commitNonce).not.toBe(
      (await commit(other)).commitNonce,
    );
  });

  it("names each write, and never names one after the release", async () => {
    // The swap this guards against is silent: a plane handed the version
    // provider where the nonce goes stamps every commit it will ever make with
    // the same name, and the head stops being able to say WHICH write it
    // promises. The brands make that a compile error; this is the behaviour
    // behind them.
    const backing = area();
    const plane = new SessionSnapshotPlane(backing, {
      createCommitNonce: counting(),
      currentExtensionVersion: () => extensionVersionOf("1.0.0"),
    });

    const one = await plane.commit({
      records: [recordFor(first, 1_000)],
      head: null,
      from: null,
    });
    const next = await plane.commit({
      records: [recordFor(second, 2_000)],
      head: one,
      from: one.slot,
    });

    expect(one.migratedAtVersion).toBe("1.0.0");
    expect(next.migratedAtVersion).toBe("1.0.0");
    expect(one.commitNonce).not.toBe("1.0.0");
    expect(next.commitNonce).not.toBe(one.commitNonce);
  });

  it("refuses a provider that answers with no name at all", () => {
    // Raised where the wiring is wrong rather than on the read that later finds
    // a head naming nothing: every surface answers to an empty string.
    expect(() => commitNonceOf("")).toThrow(COMMIT_NONCE_EMPTY);
  });

  it("cannot be handed the two providers the wrong way round", () => {
    const backing = area();
    const version = (): ExtensionVersion | null => extensionVersionOf("1.0.0");
    const nonce = (): CommitNonce => commitNonceOf("nonce-fixed");
    const rejected = [
      () =>
        new SessionSnapshotPlane(backing, {
          // @ts-expect-error the running release is not the name of a write:
          // one name for every commit is the collision the head exists to rule
          // out.
          createCommitNonce: version,
        }),
      () =>
        new SessionSnapshotPlane(backing, {
          // @ts-expect-error and a name minted per write is not a release: the
          // artifact would go the first moment a nonce ordered above the mark.
          currentExtensionVersion: nonce,
        }),
      () =>
        new SessionSnapshotPlane(backing, {
          // @ts-expect-error nor does a bare string provider satisfy either of
          // them — the brands are mintable only through their own factories.
          createCommitNonce: () => "nonce-fixed",
        }),
    ];

    expect(rejected).toHaveLength(3);
  });

  it("moves to the other surface every time, one generation on", async () => {
    const backing = area();
    const repository = build(backing);
    const seen: Array<[SnapshotSlot, number]> = [];
    for (const account of [first, second, third]) {
      await repository.commit((current) => [
        ...current,
        recordFor(account, 1_000),
      ]);
      const head = headOf(backing)!;
      seen.push([head.slot, head.generation]);
    }

    expect(seen).toEqual([
      ["a", 1],
      ["b", 2],
      ["a", 3],
    ]);
    expect(slots(await repository.read())).toEqual([
      slotOf(first),
      slotOf(second),
      slotOf(third),
    ]);
  });
});

describe("only the surface the head names is read", () => {
  it("leaves a newer, uncommitted surface where a crashed worker put it", async () => {
    const backing = await settled(area());
    const head = headOf(backing)!;
    // The candidate a worker wrote and died before naming.
    plant(backing, "b", head.generation + 1, [recordFor(second, 2_000)]);

    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
  });

  it("ignores whatever is in the inactive slot while the active one stands", async () => {
    const backing = await settled(area());
    backing.store[SNAPSHOT_SLOT_KEYS.b] = { formatVersion: 99, rubbish: true };

    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
  });
});

describe("falling back to the last good surface", () => {
  const broken = async (): Promise<Backing> => {
    const backing = area();
    const repository = build(backing);
    await repository.commit(() => [recordFor(first, 1_000)]);
    await repository.commit((current) => [
      ...current,
      recordFor(second, 2_000),
    ]);
    // Generation 2 is active, in slot b; generation 1 is still in slot a.
    const head = headOf(backing)!;
    expect(head).toMatchObject({ slot: "b", generation: 2 });
    (frameOf(backing, "b") as { commitNonce: string }).commitNonce = "torn";
    return backing;
  };

  it("takes the previous generation, and says the read is behind the head", async () => {
    const backing = await broken();

    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
  });

  // THE ONE THAT COSTS A REGISTRY. A/B loses the previous backup for exactly as
  // long as the candidate is being written, so a broken active surface can sit
  // beside a surface that is NEWER than the head — and that surface is a
  // candidate nobody ever committed to.
  it("never mistakes an uncommitted candidate for the last good one", async () => {
    const backing = await settled(area());
    const head = headOf(backing)!;
    plant(backing, "b", head.generation + 1, [recordFor(second, 2_000)]);
    (frameOf(backing, "a") as { commitNonce: string }).commitNonce = "torn";

    await expect(build(backing).read()).rejects.toMatchObject({
      code: "SESSION_REGISTRY_UNREADABLE",
      reason: "corrupt-snapshot",
    });
    // And it did not repair its way over either of them.
    expect(headOf(backing)).toEqual(head);
    expect(frameOf(backing, "b")!.generation).toBe(head.generation + 1);
  });

  it("does not overwrite the only good surface when it commits next", async () => {
    const backing = await broken();
    const good = clone(frameOf(backing, "a"));
    const repository = build(backing);

    // The read that served off `a` writes itself back, and it has to land on
    // `b` — the broken side — with a generation above everything in sight.
    expect(slots(await repository.read())).toEqual([slotOf(first)]);

    const head = headOf(backing)!;
    expect(head.slot).toBe("b");
    expect(head.generation).toBe(3);
    expect(frameOf(backing, "a")).toEqual(good);
    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
  });
});

describe("a surface written by a build this one does not know", () => {
  const future = (): Backing => {
    const backing = area();
    backing.store[LEGACY_KEY] = {
      schemaVersion: 9,
      records: [recordFor(first, 1_000)],
    };
    return backing;
  };

  it("is not read, not repaired, and not migrated over — from the head", async () => {
    const backing = future();
    const head = { formatVersion: SNAPSHOT_FORMAT_VERSION + 1, whatever: true };
    backing.store[SNAPSHOT_HEAD_KEY] = head;
    const before = clone(backing.store);

    await expect(build(backing).read()).rejects.toMatchObject({
      code: "SESSION_REGISTRY_UNREADABLE",
      reason: "future-format",
    });
    expect(backing.store).toEqual(before);
  });

  it("is not read, not repaired, and not migrated over — from the surface", async () => {
    const backing = await settled(future());
    const head = headOf(backing)!;
    backing.store[SNAPSHOT_SLOT_KEYS[head.slot]] = {
      formatVersion: SNAPSHOT_FORMAT_VERSION + 1,
      whatever: true,
    };
    const before = clone(backing.store);

    await expect(build(backing).read()).rejects.toMatchObject({
      reason: "future-format",
    });
    expect(backing.store).toEqual(before);
  });
});

describe("the period before any head exists", () => {
  const legacy = (records: AwsSessionRecord[]): Backing => {
    const backing = area();
    backing.store[LEGACY_KEY] = { schemaVersion: 9, records };
    return backing;
  };

  it("reads the legacy key, and migrates it on the first read", async () => {
    const backing = legacy([recordFor(first, 1_000)]);

    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
    expect(headOf(backing)).toMatchObject({ slot: "a", generation: 1 });
  });

  it("carries an older stored version in as the input to the migration", async () => {
    const record = recordFor(first, 1_000);
    for (const version of [1, 2, 3, 4, 5]) {
      const backing = area();
      backing.store[LEGACY_KEY] = {
        schemaVersion: version,
        records: [
          Object.fromEntries(
            Object.entries(record).filter(
              ([name]) =>
                ![
                  "arrivalOrdinal",
                  "pendingContinuityBoundary",
                  "sessionId",
                  "identityObservedAt",
                  "incarnationAt",
                  "credentialSourceActivationEpoch",
                ].includes(name),
            ),
          ),
        ],
      };

      expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
      expect(headOf(backing)).toMatchObject({ slot: "a", generation: 1 });
      expect(backing.store[LEGACY_KEY]).toMatchObject({ schemaVersion: 9 });
    }
  });

  // WHAT THE MIGRATION IS ALLOWED TO CARRY: what the record-by-record salvage
  // said it would, and not "as many rows as were in the old array".
  it("carries exactly the rows the salvage kept, and every reference between them", async () => {
    const good = chainedRecords();
    const backing = legacy([...good, { identitySlotKey: "junk" } as never]);

    const read = await build(backing).read();

    expect(read).toHaveLength(good.length);
    const decoded = decodeSessionSnapshot(frameOf(backing, "a")!.snapshot);
    expect(decoded).toMatchObject({ readable: true, dropped: [] });
    expect(decoded.readable && decoded.records).toEqual(read);

    const refs = read.map(sessionInstanceRef);
    expect(new Set(refs.map((ref) => JSON.stringify(ref))).size).toBe(
      refs.length,
    );
    const held = new Map(refs.map((ref) => [ref.identitySlotKey, ref]));
    for (const record of read)
      if (record.credentialSourceSlotKey !== null) {
        const target = held.get(record.credentialSourceSlotKey);
        expect(target).toBeDefined();
        expect(record.credentialSourceActivationEpoch).toBe(
          target!.activationEpoch,
        );
      }
    expect(read.some((record) => record.credentialSourceSlotKey !== null)).toBe(
      true,
    );
    expect(headOf(backing)!.commitNonce).toBe(
      frameOf(backing, "a")!.commitNonce,
    );
  });

  it("puts the same rows in the same order however often it is run", async () => {
    const records = chainedRecords();
    const run = async () => {
      const backing = legacy(clone(records));
      await build(backing).read();
      return frameOf(backing, "a")!.snapshot;
    };

    const [one, other] = [await run(), await run()];
    expect(one).toEqual(other);
    expect(
      one.entries.map((entry) => [
        entry.identitySlotKey,
        entry.core.activationEpoch,
      ]),
    ).toEqual(
      records.map((record) => [record.identitySlotKey, record.activationEpoch]),
    );
  });

  // The v9 root has no generation to fence with, so the fence is the root
  // itself: if it moved while the candidate was being built, the candidate is
  // already missing what moved it.
  it("does not flip the head onto a candidate another worker has already outrun", async () => {
    const backing = legacy([recordFor(first, 1_000)]);
    const { sink, events } = collected();
    backing.afterSet = (key) => {
      if (key !== SNAPSHOT_SLOT_KEYS.a) return;
      backing.afterSet = null;
      // Another worker, still committing to v9 because no head exists yet.
      backing.store[LEGACY_KEY] = {
        schemaVersion: 9,
        records: [recordFor(first, 1_000), recordFor(second, 2_000)],
      };
    };

    const repository = build(backing, sink);
    expect(slots(await repository.read())).toEqual([slotOf(first)]);
    expect(headOf(backing)).toBeUndefined();
    expect(events.map((event) => [event.code, event.detail])).toContainEqual([
      "SESSION_SNAPSHOT_MIGRATION_DEFERRED",
      "code=legacy-changed",
    ]);

    // And the other worker's write is still there to be migrated next time.
    expect(slots(await repository.read())).toEqual([
      slotOf(first),
      slotOf(second),
    ]);
    expect(headOf(backing)).toMatchObject({ slot: "a" });
  });

  it("keeps recording into the legacy key while the migration cannot land", async () => {
    const backing = legacy([recordFor(first, 1_000)]);
    const { sink, events } = collected();
    backing.onSet = (key) => (key === SNAPSHOT_SLOT_KEYS.a ? quota() : null);
    const repository = build(backing, sink);

    // The caller succeeds: the legacy key is still the authority.
    expect(
      slots(
        await repository.commit((current) => [
          ...current,
          recordFor(second, 2_000),
        ]),
      ),
    ).toEqual([slotOf(first), slotOf(second)]);
    expect(headOf(backing)).toBeUndefined();
    expect(backing.store[LEGACY_KEY]).toMatchObject({ schemaVersion: 9 });
    expect(events.map((event) => [event.code, event.detail])).toContainEqual([
      "SESSION_SNAPSHOT_MIGRATION_DEFERRED",
      "code=quota",
    ]);

    // 容量が空いたら retry する: the next commit tries again, unasked.
    backing.onSet = null;
    expect(
      slots(
        await repository.commit((current) => [
          ...current,
          recordFor(third, 3_000),
        ]),
      ),
    ).toEqual([slotOf(first), slotOf(second), slotOf(third)]);
    expect(headOf(backing)).toMatchObject({ slot: "a", generation: 1 });
    expect(slots(await build(backing).read())).toEqual([
      slotOf(first),
      slotOf(second),
      slotOf(third),
    ]);
  });

  it("stops reading the legacy key once a head has named a surface", async () => {
    const backing = await settled(legacy([]));
    // A root no build here can read. Before the head it would fail the read
    // closed; after it, it is not consulted at all.
    backing.store[LEGACY_KEY] = { schemaVersion: 4242, records: [] };

    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
  });
});

describe("a commit that cannot be completed", () => {
  const committed = async (): Promise<Backing> => settled(area());

  it("leaves the head where it was when the candidate cannot be written", async () => {
    const backing = await committed();
    const head = clone(headOf(backing)!);
    backing.onSet = (key) => (key === SNAPSHOT_SLOT_KEYS.b ? quota() : null);

    await expect(
      build(backing).commit((current) => [
        ...current,
        recordFor(second, 2_000),
      ]),
    ).rejects.toThrow(/quota/);
    expect(headOf(backing)).toEqual(head);
    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
  });

  it("refuses to name bytes that are not the bytes it handed over", async () => {
    const backing = await committed();
    const head = clone(headOf(backing)!);
    backing.afterSet = (key) => {
      if (key !== SNAPSHOT_SLOT_KEYS.b) return;
      (backing.store[key] as { commitNonce: string }).commitNonce = "somebody";
    };

    await expect(
      build(backing).commit((current) => [
        ...current,
        recordFor(second, 2_000),
      ]),
    ).rejects.toThrow("SNAPSHOT_COMMIT_UNVERIFIED");
    expect(headOf(backing)).toEqual(head);
  });

  it("leaves the head where it was when the flip itself is refused", async () => {
    const backing = await committed();
    const head = clone(headOf(backing)!);
    backing.onSet = (key) => (key === SNAPSHOT_HEAD_KEY ? quota() : null);

    await expect(
      build(backing).commit((current) => [
        ...current,
        recordFor(second, 2_000),
      ]),
    ).rejects.toThrow(/quota/);
    expect(headOf(backing)).toEqual(head);
    expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
  });

  // SUCCEEDING AND LOSING THE ANSWER IS ONE FAILURE, NOT TWO. Reported as a
  // failed commit, the caller comes round again to redo a write that already
  // landed.
  it("resolves a refused flip against the head that is actually stored", async () => {
    const backing = await committed();
    backing.afterSet = (key) => {
      if (key !== SNAPSHOT_HEAD_KEY) return;
      backing.afterSet = null;
      throw new Error("the answer went missing");
    };

    expect(
      slots(
        await build(backing).commit((current) => [
          ...current,
          recordFor(second, 2_000),
        ]),
      ),
    ).toEqual([slotOf(first), slotOf(second)]);
    expect(headOf(backing)).toMatchObject({ slot: "b", generation: 2 });
  });
});

describe("a worker that stops at each of the boundaries", () => {
  const crashAt = async (
    key: string,
  ): Promise<{ backing: Backing; before: SessionSnapshotHead }> => {
    const backing = await settled(area());
    const before = clone(headOf(backing)!);
    backing.onSet = (name) =>
      name === key ? new Error("the worker went away") : null;
    await build(backing)
      .commit((current) => [...current, recordFor(second, 2_000)])
      .catch(() => undefined);
    backing.onSet = null;
    return { backing, before };
  };

  it("comes back to the committed registry, whichever boundary it stopped at", async () => {
    for (const key of [SNAPSHOT_SLOT_KEYS.b, SNAPSHOT_HEAD_KEY]) {
      const { backing, before } = await crashAt(key);
      expect(headOf(backing)).toEqual(before);
      expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
    }
  });

  it("comes back to the new registry once the head has moved", async () => {
    const backing = await settled(area());
    await build(backing).commit((current) => [
      ...current,
      recordFor(second, 2_000),
    ]);

    expect(slots(await build(backing).read())).toEqual([
      slotOf(first),
      slotOf(second),
    ]);
  });
});

describe("two writers over the two surfaces", () => {
  it("keeps both, when they share the one head that may move it", async () => {
    const backing = area();
    const owner = new SnapshotCommitOwner();
    const nonce = counting();
    const of = () =>
      new ChromeStorageSessionRegistryRepository(owner, backing, {
        createCommitNonce: nonce,
      });

    await Promise.all([
      of().commit((current) => [...current, recordFor(first, 1_000)]),
      of().commit((current) => [...current, recordFor(second, 2_000)]),
    ]);

    expect(slots(await of().read())).toEqual([slotOf(first), slotOf(second)]);
    expect(headOf(backing)).toMatchObject({ generation: 2 });
  });

  // Two heads is two worker generations racing, which the queue cannot order.
  // What must still hold is that neither of them leaves a registry nobody can
  // read: the loser's candidate is either named or fallen back over.
  it("never leaves a registry that has to be thrown away, when they do not", async () => {
    const backing = await settled(area());
    const before = slots(await build(backing).read());
    const one = build(backing);
    const other = build(backing);

    await Promise.allSettled([
      one.commit((current) => [...current, recordFor(second, 2_000)]),
      other.commit((current) => [...current, recordFor(third, 3_000)]),
    ]);

    const read = await build(backing).read();
    expect([
      before,
      [slotOf(first), slotOf(second)].sort(),
      [slotOf(first), slotOf(third)].sort(),
      [slotOf(first), slotOf(second), slotOf(third)].sort(),
    ]).toContainEqual(slots(read));
  });
});

// THE WAY BACK MUST NEVER BE AHEAD OF THE WAY FORWARD.
//
// The legacy root is what a build rolled back to the previous version reads.
// Written on every commit as well, it becomes the one place a half commit can
// show: the surface or the head fails, the caller is told the write failed, the
// head still names the old records — and the rollback copy is already carrying
// the new ones, with nothing left in the store able to say so.
describe("the legacy key once a head names a surface", () => {
  const watched = (backing: Backing): string[] => {
    const keys: string[] = [];
    backing.onSet = (key) => {
      keys.push(key);
      return null;
    };
    return keys;
  };

  it("freezes at the cutover, and no later commit writes a byte of it", async () => {
    const backing = area();
    const repository = build(backing);
    await repository.commit(() => [recordFor(first, 1_000)]);
    expect(headOf(backing)).toBeDefined();
    const frozen = JSON.stringify(backing.store[LEGACY_KEY]);

    const keys = watched(backing);
    for (const account of [second, third])
      await repository.commit((current) => [
        ...current,
        recordFor(account, 2_000),
      ]);

    expect(keys).not.toContain(LEGACY_KEY);
    expect(JSON.stringify(backing.store[LEGACY_KEY])).toBe(frozen);
    // And the registry itself did move, on the surfaces.
    expect(slots(await repository.read())).toEqual([
      slotOf(first),
      slotOf(second),
      slotOf(third),
    ]);
  });

  it("is not written by the sweep a read carries back either", async () => {
    const backing = area();
    const repository = build(backing);
    const inactive = {
      ...recordFor(first, 1_000),
      status: "inactive" as const,
      lastDeactivatedAt: 1_000,
    };
    await repository.commit(() => [inactive]);
    const frozen = JSON.stringify(backing.store[LEGACY_KEY]);

    const keys = watched(backing);
    expect(await repository.read(1_000 + INACTIVE_RETENTION_MS)).toMatchObject([
      { status: "stale" },
    ]);

    // The sweep DID go back through a commit — without that there is nothing
    // here for the legacy key to have stayed out of.
    expect(keys).toContain(SNAPSHOT_HEAD_KEY);
    expect(keys).not.toContain(LEGACY_KEY);
    expect(JSON.stringify(backing.store[LEGACY_KEY])).toBe(frozen);
  });

  // THE REGRESSION. Both boundaries, and after each one the caller's failure
  // and the store agree: nothing moved.
  it("moves neither the head nor the frozen root when a commit cannot finish", async () => {
    for (const key of [SNAPSHOT_SLOT_KEYS.b, SNAPSHOT_HEAD_KEY]) {
      const backing = await settled(area());
      const head = clone(headOf(backing)!);
      const frozen = JSON.stringify(backing.store[LEGACY_KEY]);
      backing.onSet = (name) => (name === key ? quota() : null);

      await expect(
        build(backing).commit((current) => [
          ...current,
          recordFor(second, 2_000),
        ]),
      ).rejects.toThrow(/quota/);

      expect(headOf(backing)).toEqual(head);
      expect(JSON.stringify(backing.store[LEGACY_KEY])).toBe(frozen);
      backing.onSet = null;
      expect(slots(await build(backing).read())).toEqual([slotOf(first)]);
    }
  });

  // What is frozen is the root the cutover was built from — not the one before
  // it. While no head exists every mutation still goes to the legacy key, and
  // the surface is made from the exact bytes that key ended up holding.
  it("freezes the root the cutover actually committed", async () => {
    const backing = area();
    const { sink } = collected();
    const repository = build(backing, sink);
    backing.onSet = (key) => (key === SNAPSHOT_SLOT_KEYS.a ? quota() : null);
    await repository.commit(() => [recordFor(first, 1_000)]);
    expect(headOf(backing)).toBeUndefined();

    backing.onSet = null;
    await repository.commit((current) => [
      ...current,
      recordFor(second, 2_000),
    ]);

    const stored = backing.store[LEGACY_KEY] as { records: AwsSessionRecord[] };
    expect(slots(stored.records)).toEqual([slotOf(first), slotOf(second)]);
    const decoded = decodeSessionSnapshot(
      frameOf(backing, headOf(backing)!.slot)!.snapshot,
    );
    expect(decoded.readable && slots(decoded.records)).toEqual([
      slotOf(first),
      slotOf(second),
    ]);
  });
});

describe("a surface holding a value no digest can be taken over", () => {
  it("is unreadable, and does not throw out of the read", async () => {
    // A store that hands back what it was handed, the way the browser's
    // structured clone does: `NaN` survives it, and JSON does not.
    const store: Record<string, unknown> = {};
    const raw: LocalOnlyArea = {
      get: async (key: string) => ({ [key]: store[key] }),
      set: async (values: Record<string, unknown>) => {
        Object.assign(store, values);
      },
      remove: async (key: string) => {
        delete store[key];
      },
    };
    const plane = new SessionSnapshotPlane(raw);
    const head = await plane.commit({
      records: [recordFor(first, 1_000)],
      head: null,
      from: null,
    });
    (
      store[SNAPSHOT_SLOT_KEYS[head.slot]] as SessionSnapshotFrame
    ).snapshot.entries = [Number.NaN as never];

    expect(await plane.read()).toEqual({ kind: "unreadable" });
  });
});
