import { describe, expect, it } from "vitest";
import {
  ChromeStorageSessionRegistryReader,
  ChromeStorageSessionRegistryRepository,
} from "../src/infrastructure/session-registry-repository";
import {
  SnapshotCommitOwner,
  SnapshotCommitReentered,
} from "../src/infrastructure/snapshot-commit-owner";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import { SessionService } from "../src/application/session-service";
import {
  AwsSessionRegistry,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";

const area = (): LocalOnlyArea & { store: Record<string, unknown> } => {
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

const slotOf = (account: string): IdentitySlotKey =>
  `console.aws.amazon.com|${account}-kbggs2rx` as IdentitySlotKey;

// Built the way the extension builds them, so that what these tests hand to
// the repository is what the repository actually has to validate.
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
const slots = (records: ReadonlyArray<AwsSessionRecord>): string[] =>
  records.map((record) => record.identitySlotKey).sort();

describe("the owner of a stored snapshot", () => {
  it("refuses a commit taken from inside a mutation, without waiting for it", async () => {
    const owner = new SnapshotCommitOwner();
    const nested: Promise<unknown>[] = [];

    const outer = await owner.commit<number>({
      key: "sessions.registry",
      load: async () => 1,
      apply: (current) => {
        nested.push(
          owner
            .commit<number>({
              key: "sessions.registry",
              load: async () => 0,
              apply: (inner) => inner,
              store: async () => undefined,
            })
            .catch((error: unknown) => error),
        );
        return current + 1;
      },
      store: async () => undefined,
    });

    // The refusal is a VALUE this test reads, not a timeout it waits out. That
    // is the whole difference: on 2026-08-25 the same shape stopped with no
    // record, no tab, and no diagnostic — indistinguishable from code that had
    // never run.
    expect(outer).toBe(2);
    expect(nested).toHaveLength(1);
    const refusal = await nested[0];
    expect(refusal).toBeInstanceOf(SnapshotCommitReentered);
    expect((refusal as SnapshotCommitReentered).code).toBe(
      "SNAPSHOT_COMMIT_REENTERED",
    );
  });

  it("still lets an ordinary caller queue behind a commit in flight", async () => {
    const owner = new SnapshotCommitOwner();
    const order: string[] = [];
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });

    const slow = owner.commit<string>({
      key: "sessions.registry",
      load: async () => {
        await held;
        return "slow";
      },
      apply: (current) => current,
      store: async (next) => {
        order.push(next);
      },
    });
    const other = owner.commit<string>({
      key: "sessions.registry",
      load: async () => "other",
      apply: (current) => current,
      store: async (next) => {
        order.push(next);
      },
    });
    release();

    await expect(slow).resolves.toBe("slow");
    await expect(other).resolves.toBe("other");
    // Nesting is not what "somebody else is committing" means: waiting is the
    // right answer for every caller but the callback itself.
    expect(order).toEqual(["slow", "other"]);
  });

  it("keeps the queue moving after a commit that threw", async () => {
    const owner = new SnapshotCommitOwner();
    const failed = owner.commit<number>({
      key: "sessions.registry",
      load: async () => 1,
      apply: (current) => current,
      store: async () => {
        throw new Error("SESSION_REGISTRY_INVALID");
      },
    });

    await expect(failed).rejects.toThrow("SESSION_REGISTRY_INVALID");
    await expect(
      owner.commit<number>({
        key: "sessions.registry",
        load: async () => 7,
        apply: (current) => current,
        store: async () => undefined,
      }),
    ).resolves.toBe(7);
  });

  it("has no way to spell a mutation that awaits", () => {
    const owner = new SnapshotCommitOwner();
    const service = new SessionService();
    const rejected = [
      () =>
        owner.commit<number[]>({
          key: "sessions.registry",
          load: async () => [],
          // @ts-expect-error a mutation cannot await: an AWS call or a message
          // round trip would hold the head open for as long as the network
          // felt like it.
          apply: async (current) => current,
          store: async () => undefined,
        }),
      () =>
        owner.commit<number[]>({
          key: "sessions.registry",
          load: async () => [],
          // @ts-expect-error and the upper serialize cannot be taken from in
          // here: that is the direction of the lock order that deadlocks.
          apply: (current) => service.serialize(() => current),
          store: async () => undefined,
        }),
    ];

    expect(rejected).toHaveLength(2);
  });
});

describe("who may move the stored session registry", () => {
  it("cannot be a repository that was handed no authority", () => {
    const backing = area();
    const rejected = [
      // @ts-expect-error a repository cannot conjure the authority it writes
      // under; only the background composition root has one to give.
      () => new ChromeStorageSessionRegistryRepository(),
      // @ts-expect-error and the storage area alone is not one.
      () => new ChromeStorageSessionRegistryRepository(backing),
    ];

    expect(rejected).toHaveLength(2);
    expect(
      new ChromeStorageSessionRegistryRepository(
        new SnapshotCommitOwner(),
        backing,
      ),
    ).toBeInstanceOf(ChromeStorageSessionRegistryRepository);
  });

  it("cannot be a read adapter, nor the raw storage area under it", async () => {
    const backing = area();
    const reader = new ChromeStorageSessionRegistryReader(backing);

    expect(await reader.read()).toEqual([]);
    const rejected = [
      // @ts-expect-error reading is not a permission to write.
      () => reader.commit,
      // @ts-expect-error and neither is holding the area the head lives in.
      () => backing.commit,
    ];

    expect(rejected).toHaveLength(2);
  });

  it("cannot store a candidate it built before the head was taken", async () => {
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area(),
    );
    const candidate = [recordFor(first, 1_000)];
    const rejected = [
      // @ts-expect-error the head takes a mutation, never a finished array: a
      // candidate built outside the queue has not seen what was committed
      // since, and storing it would erase that in silence.
      () => repository.commit(candidate),
    ];

    expect(rejected).toHaveLength(1);
    expect(await repository.read()).toEqual([]);
  });
});

describe("two writers of one registry", () => {
  const both = () => {
    const backing = area();
    const owner = new SnapshotCommitOwner();
    return {
      backing,
      reconcile: new ChromeStorageSessionRegistryRepository(owner, backing),
      renewal: new ChromeStorageSessionRegistryRepository(owner, backing),
    };
  };

  it("does not let the later one silently erase the earlier one", async () => {
    const { reconcile, renewal } = both();

    await Promise.all([
      reconcile.commit((current) => [...current, recordFor(first, 1_000)]),
      renewal.commit((current) => [...current, recordFor(second, 2_000)]),
    ]);

    expect(slots(await reconcile.read())).toEqual([
      slotOf(first),
      slotOf(second),
    ]);
  });

  it("shows the second one what the first committed, not what it read", async () => {
    const { reconcile, renewal } = both();
    await reconcile.commit(() => [recordFor(first, 1_000)]);
    const stale = await renewal.read();
    expect(slots(stale)).toEqual([slotOf(first)]);

    await reconcile.commit((current) => [...current, recordFor(second, 2_000)]);
    const seen = await renewal.commit((current) => current);

    expect(slots(seen)).toEqual([slotOf(first), slotOf(second)]);
  });

  it("keeps what arrived while the session service was holding its own view", async () => {
    const { reconcile, renewal } = both();
    const service = new SessionService(undefined, reconcile);
    await service.load();

    // The renewal writes a slot this service has never seen. Its own view is
    // still the empty registry it loaded, and storing that view whole is what
    // used to erase this.
    await renewal.commit(() => [recordFor(second, 2_000)]);
    await service.serialize(() => undefined);

    expect(slots(await renewal.read())).toEqual([slotOf(second)]);
  });
});

describe("the registry the extension already stores", () => {
  it("still round-trips through the head it now writes under", async () => {
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area(),
    );
    const record = recordFor(first, 1_000);

    const committed = await repository.commit(() => [record]);

    expect(committed).toEqual([record]);
    expect(await repository.read()).toEqual([record]);
  });

  it("still refuses a record the validator does not accept", async () => {
    const backing = area();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing,
    );

    await expect(
      repository.commit(() => [
        { ...recordFor(first, 1_000), status: "invented" } as never,
      ]),
    ).rejects.toThrow("SESSION_REGISTRY_INVALID");
    expect(backing.store["sessions.registry"]).toBeUndefined();
  });

  it("still migrates an older stored shape on the first read", async () => {
    const backing = area();
    const record = recordFor(first, 1_000);
    backing.store["sessions.registry"] = {
      schemaVersion: 8,
      records: [
        Object.fromEntries(
          Object.entries(record).filter(([name]) => name !== "arrivalOrdinal"),
        ),
      ],
    };
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing,
    );

    expect(await repository.read()).toEqual([record]);
    // Written back through the head, so the next worker reads version 9.
    expect(backing.store["sessions.registry"]).toEqual({
      schemaVersion: 9,
      records: [record],
    });
  });
});
