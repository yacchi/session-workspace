import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionService } from "../src/application/session-service";
import { SessionReconciler } from "../src/application/session-reconciler";
import {
  AwsSessionRegistry,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import {
  ChromeStorageSessionRegistryRepository,
  SESSION_SNAPSHOT_COMMIT_CODE,
} from "../src/infrastructure/session-registry-repository";
import {
  SNAPSHOT_HEAD_KEY,
  commitNonceOf,
  type CommitNonce,
  type SessionSnapshotHead,
} from "../src/infrastructure/session-snapshot-plane";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import { semanticSnapshotJson } from "../src/infrastructure/session-snapshot-codec";
import { landingInto } from "./landing-reads";
import { committedRecords } from "./session-snapshot-surfaces";

const area = (): LocalOnlyArea & {
  store: Record<string, unknown>;
  writes: string[];
} => {
  const store: Record<string, unknown> = {};
  const writes: string[] = [];
  return {
    store,
    writes,
    get: async (key: string) => ({ [key]: store[key] }),
    set: async (values: Record<string, unknown>) => {
      writes.push(...Object.keys(values));
      Object.assign(store, values);
    },
    remove: async (key: string) => {
      delete store[key];
    },
  };
};

const counting = (): (() => CommitNonce) => {
  let next = 0;
  return () => commitNonceOf(`nonce-${(next += 1)}`);
};

const slotOf = (account: string): IdentitySlotKey =>
  `console.aws.amazon.com|${account}-kbggs2rx` as IdentitySlotKey;

const first = "111111111111";
const second = "222222222222";

const START = 1_800_000_000_000;
const HOUR = 3_600_000;

interface Harness {
  readonly backing: ReturnType<typeof area>;
  readonly registry: AwsSessionRegistry;
  readonly service: SessionService;
  readonly events: ProviderDiagnosticEvent[];
  generation(): number | null;
  stored(): AwsSessionRecord[];
  /** The whole of what the popup does to the registry: it reads it. */
  open(): Promise<void>;
  /** AWS listing the same session again, which is what a tick actually is. */
  see(account: string, at: number): Promise<void>;
}

const harness = (): Harness => {
  const backing = area();
  const events: ProviderDiagnosticEvent[] = [];
  const diagnostics: ProviderDiagnosticsSink = {
    append: async (event) => {
      events.push(event);
    },
  };
  const registry = new AwsSessionRegistry();
  const repository = new ChromeStorageSessionRegistryRepository(
    new SnapshotCommitOwner(),
    backing,
    { diagnostics, createCommitNonce: counting() },
  );
  const service = new SessionService(
    new SessionReconciler(registry),
    repository,
  );
  return {
    backing,
    registry,
    service,
    events,
    generation: () =>
      (backing.store[SNAPSHOT_HEAD_KEY] as SessionSnapshotHead | undefined)
        ?.generation ?? null,
    stored: () => committedRecords(backing.store) ?? [],
    open: async () => {
      await service.serialize(() => service.records());
    },
    see: async (account, at) => {
      await service.serialize(() =>
        registry.observe({
          key: slotOf(account),
          identity: {
            accountId: account,
            accountName: "example-alias",
            principal: `arn:aws:sts::${account}:assumed-role/ExampleRole/example`,
          },
          observedAt: at,
          tabId: 7,
          allowConfirmedReactivation: false,
          expiresAt: START + 12 * HOUR,
        }),
      );
    },
  };
};

const commitLines = (events: ProviderDiagnosticEvent[]): string[] =>
  events
    .filter((event) => event.code === SESSION_SNAPSHOT_COMMIT_CODE)
    .map((event) => event.detail ?? "");

describe("asking AWS again is not a write", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // THE ACCEPTANCE. 実測 2026-08-26: generation 5451 in one day over six
  // records, because every read path ended in a commit and every commit
  // rewrote a whole surface. Ten minutes of a browser in which nothing
  // happened is the shape of that day.
  it("leaves the generation where the first reconcile left it, through ten quiet minutes", async () => {
    const { see, open, generation } = harness();

    await see(first, START);
    const settled = generation();
    expect(settled).not.toBeNull();

    for (let tick = 1; tick <= 20; tick += 1) {
      const at = START + tick * 30_000;
      vi.setSystemTime(at);
      await see(first, at);
      await open();
    }

    expect(vi.getMockedSystemTime()?.getTime()).toBe(START + 10 * 60_000);
    expect(generation()).toBe(settled);
  });

  it("does not move it for a popup, however many times it is opened", async () => {
    const { see, open, generation, backing } = harness();

    await see(first, START);
    const settled = generation();
    backing.writes.length = 0;

    for (let opened = 0; opened < 25; opened += 1) await open();

    expect(generation()).toBe(settled);
    expect(backing.writes).toEqual([]);
  });

  // AND IT IS NOT A TEST AN IMPLEMENTATION THAT NEVER WRITES WOULD PASS.
  it("moves it for a new session, for an expiry that changed, and for evidence", async () => {
    const { service, registry, see, generation } = harness();

    await see(first, START);
    const afterFirst = generation()!;

    await see(second, START + 1_000);
    const afterSecond = generation()!;
    expect(afterSecond).toBeGreaterThan(afterFirst);

    await service.serialize(() =>
      registry.observe({
        key: slotOf(first),
        identity: {
          accountId: first,
          accountName: "example-alias",
          principal: `arn:aws:sts::${first}:assumed-role/ExampleRole/example`,
        },
        observedAt: START + 2_000,
        tabId: 7,
        allowConfirmedReactivation: false,
        expiresAt: START + 2 * HOUR,
      }),
    );
    const afterExpiry = generation()!;
    expect(afterExpiry).toBeGreaterThan(afterSecond);

    await service.serialize(() =>
      service.confirmTransition(
        landingInto(slotOf(second), START + 3_000),
        {
          targetProfileName: "example-target",
          credentialSourceProfileName: "example-source",
          credentialSourceSlotKey: slotOf(first),
          credentialSourceActivationEpoch: registry.get(slotOf(first))!
            .activationEpoch,
          transitionId: "transition-1",
          confirmedAssumedAt: START + 3_000,
        },
        { requestedAt: START + 2_500, observedAt: START + 3_000 },
      ),
    );
    expect(generation()!).toBeGreaterThan(afterExpiry);
  });

  it("drops the re-asking, and never the fact that it happened", async () => {
    const { see, stored, service, generation } = harness();

    await see(first, START);
    const settled = generation();

    const later = START + 9 * 60_000;
    vi.setSystemTime(later);
    await see(first, later);

    expect(generation()).toBe(settled);
    // The clock the slot is actually at is in memory, where the ordering of two
    // fetches needs it.
    expect(service.records()[0].lastObservedAt).toBe(later);
    expect(stored()[0].lastObservedAt).toBe(START);

    // And it goes down with the first thing that IS worth a write.
    await see(second, later + 1_000);

    expect(generation()).toBeGreaterThan(settled!);
    expect(
      stored().find((record) => record.identitySlotKey === slotOf(first))!
        .lastObservedAt,
    ).toBe(later);
  });

  it("says what moved the head and how big it was", async () => {
    const { see, open, events } = harness();

    await see(first, START);
    expect(commitLines(events)).toHaveLength(1);
    expect(commitLines(events)[0]).toMatch(/^bytes=\d+ code=cutover$/);

    events.length = 0;
    await open();
    await see(first, START + 1_000);
    expect(commitLines(events)).toEqual([]);

    await see(second, START + 2_000);
    expect(commitLines(events)).toHaveLength(1);
    expect(commitLines(events)[0]).toMatch(/^bytes=\d+ code=records$/);
  });
});

describe("a repeated sighting and a reordered tab list are not snapshot changes", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(START);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("stamps a first expired sighting on an active record", async () => {
    const { see, service, registry, generation, stored, events } = harness();

    await see(first, START);
    const settled = generation()!;
    events.length = 0;

    const at = START + 1_000;
    await service.serialize(() => service.markExpired(slotOf(first), at));

    const record = service.records()[0];
    expect(record.status).toBe("expired");
    expect(record.expirationSource).toBe("visible-expired");
    expect(record.expiresAt).toBe(at);
    expect(record.lastObservedAt).toBe(at);
    expect(generation()).toBe(settled + 1);
    expect(commitLines(events)).toHaveLength(1);
    expect(commitLines(events)[0]).toMatch(/code=records$/);
    expect(stored()[0].status).toBe("expired");
    expect(registry.get(slotOf(first))!.status).toBe("expired");
  });

  it("does not commit or move expiresAt for repeated sightings of an expired record", async () => {
    const { see, service, generation, stored, events } = harness();

    await see(first, START);
    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 1_000),
    );
    const settled = generation();
    events.length = 0;

    for (let tick = 1; tick <= 5; tick += 1) {
      await service.serialize(() =>
        service.markExpired(slotOf(first), START + 60_000 + tick),
      );
    }

    const record = service.records()[0];
    expect(record.expiresAt).toBe(START + 1_000);
    expect(record.expirationSource).toBe("visible-expired");
    expect(record.lastObservedAt).toBe(START + 60_005);
    expect(generation()).toBe(settled);
    expect(commitLines(events)).toEqual([]);
    expect(stored()[0].expiresAt).toBe(START + 1_000);
  });

  it("keeps lastObservedAt from moving backwards on an older sighting", async () => {
    const { see, service, generation } = harness();

    await see(first, START);
    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 1_000),
    );
    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 60_000),
    );
    const settled = generation();

    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 1_000),
    );

    const record = service.records()[0];
    expect(record.lastObservedAt).toBe(START + 60_000);
    expect(record.expiresAt).toBe(START + 1_000);
    expect(generation()).toBe(settled);
  });

  it("re-stamps an expired record whose expiry is later than the sighting", async () => {
    const { see, service, generation } = harness();

    await see(first, START);
    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 5_000),
    );
    const settled = generation()!;

    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 2_000),
    );

    const record = service.records()[0];
    expect(record.expiresAt).toBe(START + 2_000);
    expect(record.expirationSource).toBe("visible-expired");
    expect(generation()).toBe(settled + 1);
  });

  it("re-stamps an expired record that has no expiry", async () => {
    const { see, service, registry, generation } = harness();

    await see(first, START);
    await service.serialize(() => {
      registry.replace([
        {
          ...service.records()[0],
          status: "expired",
          expiresAt: null,
          expirationSource: "unknown",
        },
      ]);
    });
    const settled = generation()!;

    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 3_000),
    );

    const record = service.records()[0];
    expect(record.expiresAt).toBe(START + 3_000);
    expect(record.expirationSource).toBe("visible-expired");
    expect(generation()).toBe(settled + 1);
  });

  it("marks an ended record expired on a dialog sighting", async () => {
    const { see, service, registry, generation } = harness();

    await see(first, START);
    await service.serialize(() => {
      registry.markEnded(slotOf(first), START + 1_000);
    });
    const settled = generation()!;

    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 2_000),
    );

    const record = service.records()[0];
    expect(record.status).toBe("expired");
    expect(record.expiresAt).toBe(START + 2_000);
    expect(record.expirationSource).toBe("visible-expired");
    expect(generation()).toBe(settled + 1);
  });

  it("keeps the exact expiry AWS gave when the lapse already recorded it", async () => {
    const { see, service, registry, generation, stored } = harness();

    await see(first, START);
    await service.serialize(() => {
      registry.lapseExpired(START + 13 * HOUR);
    });
    const settled = generation()!;

    await service.serialize(() =>
      service.markExpired(slotOf(first), START + 14 * HOUR),
    );

    const record = service.records()[0];
    expect(record.expiresAt).toBe(START + 12 * HOUR);
    expect(record.expirationSource).toBe("exact");
    expect(generation()).toBe(settled);
    expect(stored()[0].expiresAt).toBe(START + 12 * HOUR);
  });

  it("counts a membership change in tabIds but not an order-only change", async () => {
    const { see, service, registry, generation, events } = harness();
    const setTabs = (tabIds: number[]) =>
      service.serialize(() => {
        registry.get(slotOf(first))!.tabIds = tabIds;
      });

    await see(first, START);
    const afterFirst = generation()!;

    await setTabs([9, 10]);
    expect(generation()).toBe(afterFirst + 1);
    const afterMembership = generation()!;

    events.length = 0;
    await setTabs([10, 9]);
    expect(generation()).toBe(afterMembership);
    expect(commitLines(events)).toEqual([]);

    await setTabs([10]);
    expect(generation()).toBe(afterMembership + 1);
    const afterRemoval = generation()!;

    await setTabs([10, 11]);
    expect(generation()).toBe(afterRemoval + 1);
  });

  it("keeps the in-memory tab order and stores the order it was given", async () => {
    const { see, service, registry, stored } = harness();
    const setTabs = (tabIds: number[]) =>
      service.serialize(() => {
        registry.get(slotOf(first))!.tabIds = tabIds;
      });

    await see(first, START);
    await setTabs([9, 10]);
    await setTabs([10, 9]);

    expect(service.records()[0].tabIds).toEqual([10, 9]);

    await see(second, START + 1_000);

    expect(
      stored().find((record) => record.identitySlotKey === slotOf(first))!
        .tabIds,
    ).toEqual([10, 9]);
    expect(service.records()[0].tabIds).toEqual([10, 9]);
  });

  it("sorts tab ids numerically in the semantic snapshot without touching the input", async () => {
    const { see, service } = harness();

    await see(first, START);
    const record = { ...service.records()[0], tabIds: [10, 9, 2] };
    const input = [record];

    expect(semanticSnapshotJson(input)).toContain('"tabIds":[2,9,10]');
    expect(input[0].tabIds).toEqual([10, 9, 2]);
    expect(semanticSnapshotJson([{ ...record, tabIds: [9, 10] }])).toBe(
      semanticSnapshotJson([{ ...record, tabIds: [10, 9] }]),
    );
  });
});
