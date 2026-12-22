import { readdirSync, readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  extensionVersionOf,
  isLaterRelease,
} from "../src/domain/extension-version";
import {
  createDiagnosticStateGate,
  type DiagnosticStateGate,
} from "../src/domain/diagnostic-state-gate";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  observedLegacyCleanup,
  type ObservedLegacyCleanup,
} from "../src/domain/session-store-report";
import {
  renderStateReport,
  type StateReport,
} from "../src/domain/state-report";
import { AwsSessionRegistry } from "../src/domain/session";
import type { AwsSessionRecord, IdentitySlotKey } from "../src/domain/session";
import {
  ChromeStorageSessionRegistryRepository,
  legacyCleanupEligibility,
} from "../src/infrastructure/session-registry-repository";
import {
  commitNonceOf,
  SNAPSHOT_HEAD_KEY,
  SNAPSHOT_SLOT_KEYS,
  type CommitNonce,
  type SessionSnapshotHead,
  type SnapshotPlaneRead,
} from "../src/infrastructure/session-snapshot-plane";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import { blankStoreSection } from "./session-snapshot-surfaces";

const LEGACY_KEY = "sessions.registry";
const clone = <T>(value: T): T =>
  value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T);

interface Backing extends LocalOnlyArea {
  store: Record<string, unknown>;
  written: string[];
  removed: string[];
  onRemove: ((key: string) => Error | null) | null;
  // Runs once the bytes are down, so a test can put the store into a state a
  // commit cannot leave it in by itself — a surface torn after the head moved
  // onto it, for one.
  afterSet: ((key: string) => void) | null;
}

const area = (): Backing => {
  const store: Record<string, unknown> = {};
  const backing: Backing = {
    store,
    written: [],
    removed: [],
    onRemove: null,
    afterSet: null,
    get: async (key) => ({ [key]: clone(store[key]) }),
    set: async (values) => {
      for (const [key, value] of Object.entries(values)) {
        store[key] = clone(value);
        backing.written.push(key);
        backing.afterSet?.(key);
      }
    },
    remove: async (key) => {
      const refused = backing.onRemove?.(key) ?? null;
      if (refused) throw refused;
      backing.removed.push(key);
      delete store[key];
    },
  };
  return backing;
};

const collected = (): {
  sink: { append: (event: ProviderDiagnosticEvent) => Promise<void> };
  events: ProviderDiagnosticEvent[];
} => {
  const events: ProviderDiagnosticEvent[] = [];
  return { events, sink: { append: async (event) => void events.push(event) } };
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

// Named writes, so that two runs of the same scenario produce byte-identical
// surfaces and a test can hold one against the other.
const counting = (): (() => CommitNonce) => {
  let minted = 0;
  return () => commitNonceOf(`nonce-${(minted += 1)}`);
};

const build = (
  backing: Backing,
  version: string | null,
  sink?: { append: (event: ProviderDiagnosticEvent) => Promise<void> },
  createCommitNonce: () => CommitNonce = counting(),
  diagnosticStates?: DiagnosticStateGate,
): ChromeStorageSessionRegistryRepository =>
  new ChromeStorageSessionRegistryRepository(
    new SnapshotCommitOwner(),
    backing,
    {
      diagnostics: sink,
      createCommitNonce,
      currentExtensionVersion: () => extensionVersionOf(version),
      diagnosticStates,
    },
  );

// A browser that arrived carrying the single key, and the cutover that ran
// under `version`. The legacy key is still there afterwards — dropping it is
// the question every test below asks.
const migratedAt = async (
  version: string,
  backing: Backing = area(),
): Promise<Backing> => {
  backing.store[LEGACY_KEY] = {
    schemaVersion: 9,
    records: [recordFor("111111111111", 1_000)],
  };
  await build(backing, version).commit((current) => current);
  return backing;
};

const headOf = (backing: Backing): SessionSnapshotHead =>
  backing.store[SNAPSHOT_HEAD_KEY] as SessionSnapshotHead;
const cleanupOf = (events: ProviderDiagnosticEvent[]): ObservedLegacyCleanup =>
  observedLegacyCleanup(events);
const cleanups = (events: ProviderDiagnosticEvent[]): (string | undefined)[] =>
  events
    .filter((event) => event.code === "SESSION_LEGACY_CLEANUP")
    .map((event) => event.detail);
const surfaceBytes = (backing: Backing): string =>
  JSON.stringify([
    backing.store[SNAPSHOT_HEAD_KEY],
    backing.store[SNAPSHOT_SLOT_KEYS.a],
    backing.store[SNAPSHOT_SLOT_KEYS.b],
  ]);

describe("one release before the legacy key goes", () => {
  it("orders releases, and refuses every comparison it cannot make", () => {
    expect(isLaterRelease("1.0.1", "1.0.0")).toBe(true);
    expect(isLaterRelease("1.2", "1.1.9")).toBe(true);
    expect(isLaterRelease("2", "1.9.9.9")).toBe(true);

    expect(isLaterRelease("1.0.0", "1.0.0")).toBe(false);
    // Chrome reads a missing part as zero, so these are one release.
    expect(isLaterRelease("1.2", "1.2.0")).toBe(false);
    expect(isLaterRelease("1.0.0", "1.0.1")).toBe(false);
    expect(isLaterRelease(null, "1.0.0")).toBe(false);
    expect(isLaterRelease("1.0.1", null)).toBe(false);
    expect(isLaterRelease("1.0.1", "")).toBe(false);
    expect(isLaterRelease("1.0.1", "1.0.0-beta")).toBe(false);
    expect(isLaterRelease("1.0.1", "01.0.0")).toBe(false);
    expect(isLaterRelease("1.0.1", "1.0.0.0.0")).toBe(false);
    expect(isLaterRelease("1.0.1", "1.0.65536")).toBe(false);
  });

  it("stamps the head with the release the cutover ran under, and carries it", async () => {
    const backing = await migratedAt("1.0.0");
    expect(headOf(backing).migratedAtVersion).toBe("1.0.0");

    await build(backing, "9.9.9").commit((current) => current);
    // The mark is the release the MIGRATION ran under. Re-reading the running
    // version on every commit would move it forward with the browser and no
    // release would ever be observed to have passed.
    expect(headOf(backing).migratedAtVersion).toBe("1.0.0");
  });

  it("keeps the artifact through every commit made by the release that migrated", async () => {
    const backing = await migratedAt("1.0.0");
    const events = collected();

    await build(backing, "1.0.0", events.sink).commit((current) => current);

    expect(backing.store[LEGACY_KEY]).toBeDefined();
    expect(cleanupOf(events.events)).toEqual({
      kind: "retained-from-version",
      version: "1.0.0",
    });
  });

  it("drops it once a later release has confirmed the head and the surface it names", async () => {
    const backing = await migratedAt("1.0.0");
    const events = collected();

    await build(backing, "1.0.1", events.sink).commit((current) => current);

    expect(backing.store[LEGACY_KEY]).toBeUndefined();
    expect(backing.removed).toEqual([LEGACY_KEY]);
    expect(
      events.events
        .filter((event) => event.code === "SESSION_LEGACY_CLEANUP")
        .map((event) => event.detail),
    ).toEqual(["code=eligible", "code=succeeded"]);
    expect(cleanupOf(events.events)).toEqual({ kind: "succeeded" });
  });

  it("never drops it on the release that migrated the browser in the first place", async () => {
    // The reader who skipped straight from the single key to the release that
    // can remove it. The removal is the one thing this upgrade must not do:
    // the rollback it exists for has not been possible for a single release.
    const backing = await migratedAt("1.0.1");
    const events = collected();

    await build(backing, "1.0.1", events.sink).commit((current) => [
      ...current,
      recordFor("222222222222", 2_000),
    ]);

    expect(backing.store[LEGACY_KEY]).toBeDefined();
    expect(cleanupOf(events.events)).toEqual({
      kind: "retained-from-version",
      version: "1.0.1",
    });
  });

  it("keeps it for a version that is equal, older, malformed or never recorded", async () => {
    for (const [stamped, running] of [
      ["1.0.0", "1.0.0"],
      ["1.0.1", "1.0.0"],
      ["1.0.0", "not-a-version"],
      ["not-a-version", "1.0.1"],
    ] as const) {
      const backing = await migratedAt(stamped);
      const events = collected();

      await build(backing, running, events.sink).commit((current) => current);

      expect(backing.store[LEGACY_KEY]).toBeDefined();
      expect(cleanupOf(events.events).kind).toBe("retained-from-version");
    }

    const unstamped = await area();
    unstamped.store[LEGACY_KEY] = { schemaVersion: 9, records: [] };
    await build(unstamped, null).commit((current) => current);
    const events = collected();
    await build(unstamped, "9.9.9", events.sink).commit((current) => current);
    expect(unstamped.store[LEGACY_KEY]).toBeDefined();
    expect(cleanupOf(events.events)).toEqual({
      kind: "retained-from-version",
      version: null,
    });
  });

  // THE LAW THE SWEEP IS HELD TO, ASKED DIRECTLY.
  //
  // The public path repairs a fallback before a commit reaches the sweep, so
  // the surface it re-reads is normally the one the head names. The rule that
  // it must be is still the rule — it is the re-confirmation of authority that
  // licenses the removal — and it is fixed here rather than by growing a route
  // into the runtime that only a test would take.
  describe("what licenses the removal", () => {
    const servedFrom = (
      head: SessionSnapshotHead,
      from: SessionSnapshotHead["slot"],
    ): SnapshotPlaneRead => ({ kind: "records", records: [], head, from });

    it("wants the running release to be later than the one stamped", async () => {
      const head = headOf(await migratedAt("1.0.0"));

      expect(
        legacyCleanupEligibility(
          servedFrom(head, head.slot),
          extensionVersionOf("1.0.1"),
        ),
      ).toEqual({ eligible: true });
      expect(
        legacyCleanupEligibility(
          servedFrom(head, head.slot),
          extensionVersionOf("1.0.0"),
        ),
      ).toEqual({ eligible: false, migratedAtVersion: "1.0.0" });
    });

    it("wants the surface it just read to be the one the head names", async () => {
      const head = headOf(await migratedAt("1.0.0"));
      const spare = head.slot === "a" ? "b" : "a";

      // A browser already reading the copy of last resort, and a release that
      // would otherwise be late enough. The artifact stays, and the verdict
      // names no version: there is no confirmed head to have read one from.
      expect(
        legacyCleanupEligibility(
          servedFrom(head, spare),
          extensionVersionOf("9.9.9"),
        ),
      ).toEqual({ eligible: false, migratedAtVersion: null });
    });

    it("keeps it for every store that is not a confirmed read", async () => {
      const running = extensionVersionOf("9.9.9");

      for (const surface of [
        { kind: "absent" },
        { kind: "future" },
        { kind: "unreadable" },
      ] as const)
        expect(legacyCleanupEligibility(surface, running)).toEqual({
          eligible: false,
          migratedAtVersion: null,
        });
    });
  });

  it("keeps it when the store is future, unreadable, or being served off the spare", async () => {
    const spoil: Array<[string, (backing: Backing) => void]> = [
      [
        "future",
        (backing) => {
          backing.afterSet = (key) => {
            if (key !== SNAPSHOT_HEAD_KEY) return;
            backing.afterSet = null;
            (backing.store[key] as { formatVersion: number }).formatVersion = 2;
          };
        },
      ],
      [
        "unreadable",
        (backing) => {
          backing.afterSet = (key) => {
            if (key !== SNAPSHOT_HEAD_KEY) return;
            backing.afterSet = null;
            backing.store[SNAPSHOT_SLOT_KEYS.a] = { torn: true };
            backing.store[SNAPSHOT_SLOT_KEYS.b] = { torn: true };
          };
        },
      ],
      [
        "last-good-fallback",
        (backing) => {
          backing.afterSet = (key) => {
            if (key !== SNAPSHOT_HEAD_KEY) return;
            backing.afterSet = null;
            const head = headOf(backing);
            (
              backing.store[SNAPSHOT_SLOT_KEYS[head.slot]] as {
                commitNonce: string;
              }
            ).commitNonce = "torn";
          };
        },
      ],
    ];
    for (const [name, damage] of spoil) {
      const backing = await migratedAt("1.0.0");
      // A second commit, so that both surfaces carry a generation and the spare
      // is a real previous one rather than nothing. It has to CHANGE something:
      // a commit that would write the registry it already holds writes nothing
      // and moves no head.
      await build(backing, "1.0.0").commit((current) => [
        ...current,
        recordFor("222222222222", 2_000),
      ]);
      const events = collected();
      damage(backing);

      await build(backing, "9.9.9", events.sink).commit((current) =>
        current.slice(0, 1),
      );

      expect([name, backing.store[LEGACY_KEY] !== undefined]).toEqual([
        name,
        true,
      ]);
      expect([name, cleanupOf(events.events).kind]).toEqual([
        name,
        "retained-from-version",
      ]);
    }
  });

  it("keeps it while the cutover is still deferred", async () => {
    const backing = area();
    backing.store[LEGACY_KEY] = {
      schemaVersion: 9,
      records: [recordFor("111111111111", 1_000)],
    };
    const events = collected();
    const repository = build(backing, "9.9.9", events.sink);
    // No head can be written: the candidate surface never lands.
    backing.set = async (values) => {
      if (Object.keys(values).some((key) => key !== LEGACY_KEY))
        throw new Error("Resource::kQuotaBytes quota exceeded");
      Object.assign(backing.store, clone(values));
    };

    await repository.commit((current) => current);

    expect(backing.store[SNAPSHOT_HEAD_KEY]).toBeUndefined();
    expect(backing.store[LEGACY_KEY]).toBeDefined();
    expect(cleanupOf(events.events)).toEqual({ kind: "not-observed" });
    expect(
      events.events.some(
        (event) => event.code === "SESSION_SNAPSHOT_MIGRATION_DEFERRED",
      ),
    ).toBe(true);
  });

  it("leaves the head and both surfaces byte for byte when the removal fails", async () => {
    // The same scenario twice, with the same names minted in the same order:
    // one release that never tries the removal, and one whose removal is
    // refused. What the two stores hold has to be the same thing.
    const kept = await migratedAt("1.0.0");
    await build(kept, "1.0.0", undefined, counting()).commit(
      (current) => current,
    );

    const refused = await migratedAt("1.0.0");
    refused.onRemove = () => new Error("removal refused");
    const events = collected();
    const records = await build(
      refused,
      "1.0.1",
      events.sink,
      counting(),
    ).commit((current) => current);

    expect(surfaceBytes(refused)).toBe(surfaceBytes(kept));
    expect(refused.store[LEGACY_KEY]).toBeDefined();
    // The commit is not the sweep's to fail.
    expect(records).toHaveLength(1);
    expect(cleanupOf(events.events)).toEqual({ kind: "failed" });
    // WHICH CALL REFUSED, and at error level. "It failed" and "the removal
    // failed" send a reader to different places, and a sweep that answered the
    // first for a fault in its own code would be describing something else
    // entirely — which is why nothing else here is caught.
    expect(
      events.events
        .filter((event) => event.code === "SESSION_LEGACY_CLEANUP")
        .at(-1),
    ).toMatchObject({ level: "error", detail: "code=failed operation=remove" });

    // And it is tried again, because nothing recorded that it was done.
    refused.onRemove = null;
    await build(refused, "1.0.1").commit((current) => current);
    expect(refused.store[LEGACY_KEY]).toBeUndefined();
  });

  it("does not fail the commit when the injected version provider throws", async () => {
    // A provider is composition-root code, and a mistake in it is not a store
    // that refused. The records are already committed by the time the sweep
    // runs, so a caller told the write failed would write them a second time.
    const backing = await migratedAt("1.0.0");
    const events = collected();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing,
      {
        diagnostics: events.sink,
        createCommitNonce: counting(),
        currentExtensionVersion: () => {
          throw new Error("programming error: bogus provider");
        },
      },
    );

    const records = await repository.commit((current) => current);

    expect(records).toHaveLength(1);
    // Not folded into a silent success either: the ring names the call that
    // threw, and the artifact is still there for the next release to drop.
    expect(cleanupOf(events.events)).toEqual({ kind: "failed" });
    expect(
      events.events
        .filter((event) => event.code === "SESSION_LEGACY_CLEANUP")
        .at(-1),
    ).toMatchObject({ level: "error", detail: "code=failed operation=judge" });
    expect(backing.store[LEGACY_KEY]).toBeDefined();

    // And the release that follows still drops it.
    await build(backing, "1.0.1").commit((current) => current);
    expect(backing.store[LEGACY_KEY]).toBeUndefined();
  });

  it("does not fail the commit when the sweep itself faults", async () => {
    // The diagnostics sink throwing where it is called for effect is a fault
    // in the lines of the sweep rather than in a store: nothing is left to
    // report it to, and the caller still committed.
    const backing = await migratedAt("1.0.0");
    const records = await build(backing, "1.0.1", {
      append: () => {
        throw new Error("programming error: sink");
      },
    }).commit((current) => current);

    expect(records).toHaveLength(1);
    // The fault landed before the removal, so the artifact stands and the next
    // commit sweeps it.
    expect(backing.store[LEGACY_KEY]).toBeDefined();
    await build(backing, "1.0.1").commit((current) => current);
    expect(backing.store[LEGACY_KEY]).toBeUndefined();
  });

  it("says nothing, and writes nothing, once the artifact is already gone", async () => {
    const backing = await migratedAt("1.0.0");
    await build(backing, "1.0.1").commit((current) => current);
    expect(backing.store[LEGACY_KEY]).toBeUndefined();

    const events = collected();
    backing.removed.length = 0;
    const records = await build(backing, "1.0.1", events.sink).commit(
      (current) => current,
    );

    expect(records).toHaveLength(1);
    expect(backing.removed).toEqual([]);
    expect(
      events.events.filter((event) => event.code === "SESSION_LEGACY_CLEANUP"),
    ).toEqual([]);
  });

  it("writes the legacy key no more, once a head names a surface", async () => {
    const backing = await migratedAt("1.0.0");
    backing.written.length = 0;

    const repository = build(backing, "1.0.0");
    await repository.commit((current) => [
      ...current,
      recordFor("222222222222", 2_000),
    ]);
    await repository.read();
    await repository.commit((current) => current.slice(0, 1));

    expect(backing.written).not.toContain(LEGACY_KEY);
  });

  it("has one v9 write in the whole source, and it is the cutover's", () => {
    const root = fileURLToPath(new URL("../src", import.meta.url));
    const files: string[] = [];
    const walk = (directory: string): void => {
      for (const entry of readdirSync(directory)) {
        const path = `${directory}/${entry}`;
        if (statSync(path).isDirectory()) walk(path);
        else if (path.endsWith(".ts")) files.push(path);
      }
    };
    walk(root);

    const sources = new Map(
      files.map((path) => [
        path.slice(root.length + 1),
        readFileSync(path, "utf8"),
      ]),
    );
    const naming = [...sources]
      .filter(
        ([, text]) =>
          text.includes("LEGACY_SESSION_REGISTRY_KEY") ||
          /"sessions\.registry"/.test(text),
      )
      .map(([name]) => name)
      .sort();

    // `session-store-inspection` names it to READ it, `sync-storage` to refuse
    // to sync it, and the repository is the only module that may write it.
    expect(naming).toEqual([
      "domain/sync-storage.ts",
      "infrastructure/session-registry-repository.ts",
      "infrastructure/session-store-inspection.ts",
    ]);
    // `STORAGE_KEY` is a local name in a dozen repositories, so the count is
    // taken in the one module where it means the legacy registry key.
    expect(
      sources
        .get("infrastructure/session-registry-repository.ts")!
        .match(/area\.set\(\{ \[STORAGE_KEY\]/g),
    ).toHaveLength(1);
  });

  it("still decodes every legacy version it ever wrote", async () => {
    // The removal above is not a licence to drop the decoders: a reader may
    // upgrade across several releases at once and arrive at any of these.
    for (let version = 0; version <= 9; version += 1) {
      const backing = area();
      backing.store[LEGACY_KEY] =
        version === 0
          ? { schemaVersion: 0, items: [] }
          : { schemaVersion: version, records: [] };

      await expect(build(backing, "1.0.0").read()).resolves.toEqual([]);
    }

    const unknown = area();
    unknown.store[LEGACY_KEY] = { schemaVersion: 10, records: [] };
    await expect(build(unknown, "1.0.0").read()).rejects.toThrow(
      "SESSION_REGISTRY_UNREADABLE",
    );
  });

  it("prints the five states, and prints not-observed for the one nobody saw", () => {
    const blank: StateReport = {
      generatedAt: 2_000,
      loadedAt: null,
      product: { version: "0", revision: "0", commit: null, modified: null },
      worker: "answering",
      serviceWorker: "unknown",
      settings: null,
      configuration: null,
      providers: null,
      tabs: { open: 0, here: null, console: [] },
      store: blankStoreSection(),
      profilesOfInterest: [],
      sessions: [],
      entry: { kind: "never-evaluated" },
      lifecycle: [],
      recoveries: [],
      diagnostics: [],
      acts: [],
    };
    const line = (cleanup: ObservedLegacyCleanup): string =>
      renderStateReport({
        ...blank,
        store: { ...blankStoreSection(), cleanup },
      })
        .split("\n")
        .find((text) => text.trim().startsWith("cleanup "))!
        .trim();

    expect(line({ kind: "not-observed" })).toBe("cleanup not-observed");
    expect(line({ kind: "retained-from-version", version: "1.0.0" })).toBe(
      "cleanup retained-from-version from 1.0.0",
    );
    expect(line({ kind: "retained-from-version", version: null })).toBe(
      "cleanup retained-from-version from unstated",
    );
    expect(line({ kind: "eligible" })).toBe("cleanup eligible");
    expect(line({ kind: "succeeded" })).toBe("cleanup succeeded");
    expect(line({ kind: "failed" })).toBe("cleanup failed");
  });

  it("reads the verdict off the ring, and invents none", () => {
    const event = (detail: string): ProviderDiagnosticEvent => ({
      at: 1,
      providerId: "session-registry",
      area: "storage",
      level: "info",
      code: "SESSION_LEGACY_CLEANUP",
      detail,
    });

    expect(observedLegacyCleanup([])).toEqual({ kind: "not-observed" });
    // A verdict a later release wrote is not one of the four here.
    expect(observedLegacyCleanup([event("code=vacuumed")])).toEqual({
      kind: "not-observed",
    });
    // The last one: the ring holds every sweep and the reader is asking about
    // the store in front of them.
    expect(
      observedLegacyCleanup([
        event("code=retained-from-version version=1.0.0"),
        event("code=succeeded"),
      ]),
    ).toEqual({ kind: "succeeded" });
  });

  it("records an unchanged retained verdict once, however many commits repeat it", async () => {
    const backing = await migratedAt("1.0.0");
    const events = collected();
    const repository = build(backing, "1.0.0", events.sink);

    await repository.commit((current) => current);
    await repository.commit((current) => [
      ...current,
      recordFor("222222222222", 2_000),
    ]);

    expect(cleanups(events.events)).toEqual([
      "code=retained-from-version version=1.0.0",
    ]);
    expect(backing.store[LEGACY_KEY]).toBeDefined();
  });

  it("shares a gate only between the repositories given it", async () => {
    const backing = await migratedAt("1.0.0");
    const events = collected();
    const gate = createDiagnosticStateGate();

    await build(backing, "1.0.0", events.sink, undefined, gate).commit(
      (current) => current,
    );
    await build(backing, "1.0.0", events.sink, undefined, gate).commit(
      (current) => current,
    );
    expect(cleanups(events.events)).toEqual([
      "code=retained-from-version version=1.0.0",
    ]);

    await build(backing, "1.0.0", events.sink).commit((current) => current);
    expect(cleanups(events.events)).toEqual([
      "code=retained-from-version version=1.0.0",
      "code=retained-from-version version=1.0.0",
    ]);
  });

  it("records each change of verdict that a shared gate sees", async () => {
    const first = await migratedAt("1.0.0");
    const second = await migratedAt("1.0.1");
    const third = await migratedAt("1.0.0");
    third.onRemove = () => new Error("removal refused");
    const events = collected();
    const gate = createDiagnosticStateGate();

    await build(first, "1.0.0", events.sink, undefined, gate).commit(
      (current) => current,
    );
    await build(second, "1.0.0", events.sink, undefined, gate).commit(
      (current) => current,
    );
    await build(third, "1.0.1", events.sink, undefined, gate).commit(
      (current) => current,
    );
    await build(first, "1.0.0", events.sink, undefined, gate).commit(
      (current) => current,
    );

    expect(cleanups(events.events)).toEqual([
      "code=retained-from-version version=1.0.0",
      "code=retained-from-version version=1.0.1",
      "code=eligible",
      "code=failed operation=remove",
      "code=retained-from-version version=1.0.0",
    ]);
  });

  it("reports a fault from the sink, not the sweep, when the sink throws synchronously", async () => {
    const backing = await migratedAt("1.0.0");
    const events = collected();
    let calls = 0;
    const sink = {
      append: (event: ProviderDiagnosticEvent): Promise<void> => {
        calls += 1;
        if (calls === 1) {
          throw new Error("programming error: sink");
        }
        return events.sink.append(event);
      },
    };

    const records = await build(backing, "1.0.1", sink).commit(
      (current) => current,
    );

    expect(records).toHaveLength(1);
    expect(cleanups(events.events)).toEqual(["code=failed operation=fault"]);
    expect(backing.store[LEGACY_KEY]).toBeDefined();
  });
});

// A REPORT THAT COULD NOT BE WRITTEN IS NOT A MIGRATION THAT FAILED.
//
// The cutover is the one commit that has already changed the store by the time
// anything about it is said: the v9 root took the mutation first. So every line
// written after that point — the release the head is stamped with, the reason a
// deferral happened — is a report about a commit that stands, and a report that
// throws where it was expected to reject would hand the caller a rejection for
// records that are on disk. The caller's answer to that is to write them again.
describe("a report is not the authority it reports on", () => {
  const legacyStore = (): Backing => {
    const backing = area();
    backing.store[LEGACY_KEY] = {
      schemaVersion: 9,
      records: [recordFor("111111111111", 1_000)],
    };
    return backing;
  };
  const throwingSink = (): {
    append: (event: ProviderDiagnosticEvent) => Promise<void>;
  } => ({
    append: () => {
      throw new Error("programming error: sink");
    },
  });
  // A provider that is composition-root code and is as wrong as any other.
  const withThrowingVersion = (
    backing: Backing,
    sink?: { append: (event: ProviderDiagnosticEvent) => Promise<void> },
    diagnosticStates?: DiagnosticStateGate,
  ): ChromeStorageSessionRegistryRepository =>
    new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      backing,
      {
        diagnostics: sink,
        createCommitNonce: counting(),
        currentExtensionVersion: () => {
          throw new Error("programming error: bogus provider");
        },
        diagnosticStates,
      },
    );
  const refuseEverythingButLegacy = (backing: Backing): void => {
    backing.set = async (values) => {
      if (Object.keys(values).some((key) => key !== LEGACY_KEY))
        throw new Error("Resource::kQuotaBytes quota exceeded");
      Object.assign(backing.store, clone(values));
    };
  };

  it("migrates under no release rather than not at all", async () => {
    const backing = legacyStore();
    const events = collected();

    const records = await withThrowingVersion(backing, events.sink).commit(
      (current) => current,
    );

    expect(records).toHaveLength(1);
    // The cutover happened, and the head names a surface that reads.
    expect(headOf(backing).migratedAtVersion).toBeNull();
    expect(await build(backing, "1.0.0").read()).toHaveLength(1);
    // A head that names no release can never be shown to be one release
    // behind, so the artifact is kept — which is the side of the decision a
    // browser can be left on safely.
    expect(backing.store[LEGACY_KEY]).toBeDefined();

    // Not silently, either: the ring names the call that threw.
    expect(cleanupOf(events.events)).toEqual({ kind: "failed" });
    expect(
      events.events
        .filter((event) => event.code === "SESSION_LEGACY_CLEANUP")
        .at(-1),
    ).toMatchObject({
      level: "error",
      detail: "code=failed operation=version",
    });
    // And nothing was put off. A deferral line is what a cutover that did NOT
    // happen leaves behind, and this one happened.
    expect(
      events.events.some(
        (event) => event.code === "SESSION_SNAPSHOT_MIGRATION_DEFERRED",
      ),
    ).toBe(false);
  });

  it("leaves the same store when the sink throws beside the provider", async () => {
    const said = legacyStore();
    await withThrowingVersion(said, collected().sink).commit(
      (current) => current,
    );

    const unsaid = legacyStore();
    const records = await withThrowingVersion(unsaid, throwingSink()).commit(
      (current) => current,
    );

    // Two faults at once are still not a failed commit, and what is on disk
    // does not depend on whether anybody could be told about them.
    expect(records).toHaveLength(1);
    expect(surfaceBytes(unsaid)).toBe(surfaceBytes(said));
    expect(unsaid.store[LEGACY_KEY]).toEqual(said.store[LEGACY_KEY]);
  });

  it("does not turn a committed v9 root into a rejection when the deferral cannot be written", async () => {
    const backing = legacyStore();
    const repository = build(backing, "9.9.9", throwingSink());
    // No surface can land, so the cutover is deferred — and the sink that was
    // going to say why throws instead.
    refuseEverythingButLegacy(backing);

    const records = await repository.commit((current) => current);

    // The v9 root is the authority here and it took the mutation, so this is
    // the answer the caller is owed.
    expect(records).toHaveLength(1);
    expect(backing.store[SNAPSHOT_HEAD_KEY]).toBeUndefined();
    expect(backing.store[LEGACY_KEY]).toBeDefined();
  });

  it("records a version fault once through a shared gate", async () => {
    const gate = createDiagnosticStateGate();
    const events = collected();

    const first = await withThrowingVersion(
      legacyStore(),
      events.sink,
      gate,
    ).commit((current) => current);
    const second = await withThrowingVersion(
      legacyStore(),
      events.sink,
      gate,
    ).commit((current) => current);
    expect(first).toHaveLength(1);
    expect(second).toHaveLength(1);
    expect(cleanups(events.events)).toEqual(["code=failed operation=version"]);

    const unshared = await withThrowingVersion(
      legacyStore(),
      events.sink,
    ).commit((current) => current);
    expect(unshared).toHaveLength(1);
    expect(cleanups(events.events)).toEqual([
      "code=failed operation=version",
      "code=failed operation=version",
    ]);
  });

  it("says exactly what it always said when the sink answers", async () => {
    const deferred = legacyStore();
    const events = collected();
    const repository = build(deferred, "9.9.9", events.sink);
    refuseEverythingButLegacy(deferred);

    await repository.commit((current) => current);

    expect(
      events.events
        .filter((event) => event.code === "SESSION_SNAPSHOT_MIGRATION_DEFERRED")
        .at(-1),
    ).toMatchObject({ level: "info", detail: "code=quota" });

    // And a cutover nothing went wrong in still says nothing about the
    // artifact: the sweep is not on this path at all.
    const clean = legacyStore();
    const quiet = collected();
    await build(clean, "1.0.0", quiet.sink).commit((current) => current);
    expect(headOf(clean).migratedAtVersion).toBe("1.0.0");
    expect(
      quiet.events.filter((event) => event.code === "SESSION_LEGACY_CLEANUP"),
    ).toEqual([]);
  });
});
