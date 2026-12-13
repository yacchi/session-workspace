import { describe, expect, it } from "vitest";
import { collectStateReport } from "../src/application/state-report";
import { renderStateReport } from "../src/domain/state-report";
import {
  AwsSessionRegistry,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";
import {
  ChromeStorageSessionRegistryReader,
  ChromeStorageSessionRegistryRepository,
} from "../src/infrastructure/session-registry-repository";
import { encodeSessionSnapshot } from "../src/infrastructure/session-snapshot-codec";
import {
  SNAPSHOT_FORMAT_VERSION,
  SNAPSHOT_HEAD_KEY,
  SNAPSHOT_SLOT_KEYS,
  type SessionSnapshotFrame,
  type SessionSnapshotHead,
} from "../src/infrastructure/session-snapshot-plane";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

// A REPORT THAT READ THE STORE FOR ITSELF WENT STALE THE DAY THE STORE MOVED.
//
// `sessions.registry` was read straight off the disk, and the cutover froze
// that key: it holds the last root written before a head existed and nothing
// writes it again. Every session recorded after that moment stopped appearing
// in the paste, while the popup beside it listed them — and the report is the
// thing a reader reaches for precisely when those two disagree.
//
// The tests that existed seeded the legacy key and never wrote a head, so they
// held the one arrangement in which the defect is invisible. These hold the
// arrangement a browser is actually in after the cutover.
const LEGACY_KEY = "sessions.registry";
const NOW = 5_000_000;
const clone = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

interface Backing extends LocalOnlyArea {
  store: Record<string, unknown>;
}

const area = (): Backing => {
  const store: Record<string, unknown> = {};
  return {
    store,
    get: async (key: string) => ({ [key]: clone(store[key]) }),
    set: async (values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values))
        store[key] = clone(value);
    },
    remove: async (key: string) => {
      delete store[key];
    },
  };
};

const reportArea = (store: Record<string, unknown>) => ({
  get: async (keys: string[]) =>
    Object.fromEntries(
      keys.flatMap((key) => (key in store ? [[key, clone(store[key])]] : [])),
    ),
});

const slotOf = (account: string): IdentitySlotKey =>
  `console.aws.amazon.com|${account}-kbggs2rx` as IdentitySlotKey;

// Built the way the extension builds one, so what the store is asked to carry
// is what it will be asked to carry.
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
    expiresAt: observedAt + 3_600_000,
  });
  return registry.values()[0];
};

const before = "111111111111";
const afterCutover = "222222222222";
const uncommitted = "333333333333";

const repositoryOn = (backing: Backing) =>
  new ChromeStorageSessionRegistryRepository(
    new SnapshotCommitOwner(),
    backing,
  );

// A store in the state every browser reaches: one root written while the
// legacy key was the authority, a head naming a surface, and a session
// recorded after the cutover that only the surfaces know about.
const cutOverStore = async (): Promise<Backing> => {
  const backing = area();
  backing.store[LEGACY_KEY] = {
    schemaVersion: 9,
    records: [recordFor(before, 1_000)],
  };
  const repository = repositoryOn(backing);
  await repository.commit((records) => records, NOW);
  await repository.commit(
    (records) => [...records, recordFor(afterCutover, 2_000)],
    NOW,
  );
  return backing;
};

const headOf = (backing: Backing): SessionSnapshotHead =>
  backing.store[SNAPSHOT_HEAD_KEY] as SessionSnapshotHead;

const frameAt = (backing: Backing, slot: "a" | "b"): SessionSnapshotFrame =>
  backing.store[SNAPSHOT_SLOT_KEYS[slot]] as SessionSnapshotFrame;

const other = (slot: "a" | "b"): "a" | "b" => (slot === "a" ? "b" : "a");

const reportOn = async (
  backing: Backing,
  session: Record<string, unknown> = {},
) =>
  collectStateReport({
    local: reportArea(backing.store),
    session: reportArea(session),
    product: { version: "1", revision: "r", commit: null, modified: null },
    now: () => NOW,
    inspectStore: new ChromeStorageSessionRegistryReader(backing),
  });

const slots = (report: Awaited<ReturnType<typeof reportOn>>): string[] =>
  report.sessions.map((item) => item.slot).sort();

describe("what the report says the registry is", () => {
  it("answers with the committed surface, never with the frozen key beside it", async () => {
    const backing = await cutOverStore();
    const report = await reportOn(backing);

    // The session recorded after the cutover exists only in the surfaces. A
    // report reading the legacy key would list the one before it and stop.
    expect(slots(report)).toEqual(
      [slotOf(before), slotOf(afterCutover)].sort(),
    );
    expect(report.store.mode).toBe("snapshot");
    expect(report.store.legacy.frozen).toBe(true);
    expect(renderStateReport(report)).toContain("legacy  v9");
  });

  it("says which surface answered, and what the other one holds", async () => {
    const backing = await cutOverStore();
    const head = headOf(backing);

    const report = await reportOn(backing);
    expect(report.store.head.slot).toBe(head.slot);
    expect(report.store[head.slot].namedByHead).toBe(true);
    const rendered = renderStateReport(report);
    expect(rendered).toContain("mode snapshot");
    expect(rendered).toContain(head.commitNonce);
    // METADATA AND NOT THE PAYLOAD: the count of what a surface holds, never
    // the entries. The records above are already the store's answer.
    expect(rendered).not.toContain("identitySlotKey");
  });

  it("serves the previous surface when the head's own will not read, and says so", async () => {
    const backing = await cutOverStore();
    const head = headOf(backing);
    const active = frameAt(backing, head.slot);
    backing.store[SNAPSHOT_SLOT_KEYS[head.slot]] = {
      ...active,
      snapshot: { ...active.snapshot, checksum: "0000000000000000" },
    };

    const report = await reportOn(backing);

    expect(report.store.mode).toBe("last-good-fallback");
    // The generation before the one the head names, which is the store as it
    // stood one commit ago — not the frozen key, and not nothing.
    expect(slots(report)).toEqual([slotOf(before)]);
    // WHY, and observed in the same read rather than reasoned about: the head
    // is not a promise about the bytes in the slot it names.
    expect(report.store[head.slot].namedByHead).toBe(false);
    expect(report.store[head.slot].checksumValid).toBe(false);
    expect(report.store[other(head.slot)].namedByHead).toBe(false);
    expect(renderStateReport(report)).toContain("MISMATCH");
  });

  it("does not show a candidate no head ever named", async () => {
    const backing = await cutOverStore();
    const head = headOf(backing);
    const active = frameAt(backing, head.slot);
    backing.store[SNAPSHOT_SLOT_KEYS[head.slot]] = {
      ...active,
      snapshot: { ...active.snapshot, checksum: "0000000000000000" },
    };
    // What a worker that died between writing a candidate and moving the head
    // leaves behind. It is NEWER than the head, and it is a state no reader
    // ever agreed to.
    backing.store[SNAPSHOT_SLOT_KEYS[other(head.slot)]] = {
      formatVersion: SNAPSHOT_FORMAT_VERSION,
      generation: head.generation + 1,
      commitNonce: "never-committed",
      snapshot: encodeSessionSnapshot([recordFor(uncommitted, 3_000)]),
    } satisfies SessionSnapshotFrame;

    const report = await reportOn(backing);
    const rendered = renderStateReport(report);

    expect(report.store.mode).toBe("unreadable");
    expect(report.store.unreadable).toBe("corrupt-snapshot");
    expect(report.sessions).toEqual([]);
    expect(rendered).not.toContain(slotOf(uncommitted));
    // The surface is DESCRIBED, which is how a reader sees there is a newer
    // generation sitting there — it is only not read.
    expect(report.store[other(head.slot)].generation).toBe(head.generation + 1);
  });

  it("does not fall back to the frozen key when the store cannot be read", async () => {
    const backing = await cutOverStore();
    backing.store[SNAPSHOT_HEAD_KEY] = {
      ...headOf(backing),
      formatVersion: SNAPSHOT_FORMAT_VERSION + 1,
    };

    const report = await reportOn(backing);
    const rendered = renderStateReport(report);

    expect(report.store.mode).toBe("unreadable");
    expect(report.store.unreadable).toBe("future-format");
    expect(report.sessions).toEqual([]);
    // The frozen key is still there and still full. Printing what it holds as
    // the current registry is exactly the stale reading this port ends.
    expect(report.store.legacy.present).toBe(true);
    expect(rendered).not.toContain(slotOf(before));
    // AND THE REST OF THE REPORT IS STILL MADE. A store nobody could open is
    // one fact about the browser, not the end of the paste.
    expect(rendered).toContain("session store");
    expect(rendered).toContain("configuration");
    expect(rendered).toContain("acts (0");
  });

  it("reads the legacy key while it is still the authority", async () => {
    const backing = area();
    backing.store[LEGACY_KEY] = {
      schemaVersion: 9,
      records: [recordFor(before, 1_000)],
    };

    const report = await reportOn(backing);

    expect(report.store.mode).toBe("legacy");
    expect(report.store.head.present).toBe(false);
    expect(report.store.legacy.frozen).toBe(false);
    expect(slots(report)).toEqual([slotOf(before)]);
  });

  // 欠落から推論しない: the ring is session storage and a restart empties it.
  // A store whose shape is consistent with a deferred cutover is also the shape
  // of one that completed, so nothing is read back out of it.
  it("says a cutover was deferred only where something wrote that down", async () => {
    const backing = await cutOverStore();

    expect((await reportOn(backing)).store.migration).toEqual({
      kind: "not-observed",
    });

    const observed = await reportOn(backing, {
      "configuration.provider.diagnostics": [
        {
          at: 4_000,
          providerId: "session-registry",
          area: "storage",
          level: "info",
          code: "SESSION_SNAPSHOT_MIGRATION_DEFERRED",
          detail: "code=quota",
        },
      ],
    });

    expect(observed.store.migration).toEqual({
      kind: "observed",
      reason: "quota",
      at: 4_000,
    });
    expect(renderStateReport(observed)).toContain("migration deferred quota");
  });

  it("leaves every byte of the store where it was", async () => {
    const backing = await cutOverStore();
    const keys = [
      SNAPSHOT_HEAD_KEY,
      SNAPSHOT_SLOT_KEYS.a,
      SNAPSHOT_SLOT_KEYS.b,
      LEGACY_KEY,
    ];
    const bytes = () =>
      JSON.stringify(keys.map((key) => backing.store[key] ?? null));
    const taken = bytes();

    await reportOn(backing);

    expect(bytes()).toBe(taken);
  });
});
