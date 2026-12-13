import { describe, expect, it } from "vitest";
import {
  validateAwsSessionRecord,
  type AwsSessionRecord,
} from "../src/domain/session";
import {
  SESSION_SNAPSHOT_SCHEMA_VERSION,
  canonicalSnapshotJson,
  decodeSessionSnapshot,
  encodeSessionSnapshot,
  repairCredentialSources,
  sessionSnapshotChecksum,
  snapshotChecksum,
} from "../src/infrastructure/session-snapshot-codec";
import {
  basisSlot,
  chainedRecords,
  entriesOf,
  leafSlot,
  middleSlot,
  resign,
  surfaces,
} from "./session-snapshot-surfaces";

const slotsOf = (records: ReadonlyArray<AwsSessionRecord>): string[] =>
  records.map((record) => record.identitySlotKey);

describe("what a stored session snapshot always answers", () => {
  for (const { name, stored } of surfaces())
    describe(`a ${name} surface`, () => {
      const read = () => decodeSessionSnapshot(stored);

      it("answers, rather than throwing at whoever asked", () => {
        expect(() => read()).not.toThrow();
      });

      it("says it cannot be read, or hands back records that are records", () => {
        const result = read();
        if (!result.readable) {
          // NOT AN EMPTY LIST. A caller that read "no sessions" here would
          // write that back over the surface it could not read.
          expect(result).not.toHaveProperty("records");
          return;
        }
        for (const record of result.records)
          expect(validateAwsSessionRecord(record)).toBe(true);
      });

      it("gives a slot to at most one session", () => {
        const result = read();
        if (!result.readable) return;
        expect(new Set(slotsOf(result.records)).size).toBe(
          result.records.length,
        );
      });

      it("leaves no reference pointing at a session it did not hand back", () => {
        const result = read();
        if (!result.readable) return;
        // The decode's own repair, asked again: anything left for it to do is
        // something the decode returned without doing.
        expect(repairCredentialSources(result.records).broken).toEqual([]);
      });

      it("accounts for every entry it was given, as a session or as a loss", () => {
        const result = read();
        if (!result.readable) return;
        const claimed = (stored as { entries?: unknown[] }).entries ?? [];
        const named = new Set([
          ...slotsOf(result.records),
          ...result.dropped.map((item) => String(item.slot)),
        ]);
        for (const entry of claimed) {
          const slot = (entry as { identitySlotKey?: unknown }).identitySlotKey;
          expect(named.has(typeof slot === "string" ? slot : "null")).toBe(
            true,
          );
        }
      });

      it("has nothing left to lose the second time round", () => {
        const result = read();
        if (!result.readable) return;
        const again = decodeSessionSnapshot(
          encodeSessionSnapshot(result.records),
        );
        expect(again).toEqual({
          readable: true,
          records: result.records,
          dropped: [],
        });
      });
    });
});

describe("a session snapshot on the wire", () => {
  it("carries a chain of sessions there and back", () => {
    const records = chainedRecords();
    const result = decodeSessionSnapshot(encodeSessionSnapshot(records));

    expect(result).toEqual({ readable: true, records, dropped: [] });
    expect(slotsOf(records)).toEqual([basisSlot, middleSlot, leafSlot]);
    expect(records[2].credentialSourceSlotKey).toBe(middleSlot);
  });

  // The shape of what is stored is the one place a literal belongs: it is the
  // boundary, and a test that asserted it "in its own words" would agree with
  // a rewritten format that no installed build can read.
  it("files every field of a record under exactly one component", () => {
    const [record] = chainedRecords();
    const [entry] = encodeSessionSnapshot([record]).entries;

    expect(Object.keys(entry).sort()).toEqual([
      "attribution",
      "core",
      "evidence",
      "identitySlotKey",
      "tabs",
    ]);
    const filed = ["core", "attribution", "evidence", "tabs"].flatMap(
      (component) =>
        Object.keys(entry[component as "core"] as Record<string, unknown>),
    );
    expect(filed.length).toBe(new Set(filed).size);
    expect([...filed, "identitySlotKey"].sort()).toEqual(
      Object.keys(record).sort(),
    );
  });

  it("is one aggregate per slot rather than four collections", () => {
    const snapshot = encodeSessionSnapshot(chainedRecords());

    expect(Object.keys(snapshot).sort()).toEqual([
      "checksum",
      "entries",
      "snapshotVersion",
    ]);
    expect(snapshot.snapshotVersion).toBe(SESSION_SNAPSHOT_SCHEMA_VERSION);
    expect(snapshot.entries.map((entry) => entry.identitySlotKey)).toEqual([
      basisSlot,
      middleSlot,
      leafSlot,
    ]);
  });
});

describe("the checksum of a session snapshot", () => {
  it("is taken over the state, not over the order the keys were written in", () => {
    const shuffled = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(shuffled);
      if (!value || typeof value !== "object") return value;
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>)
          .reverse()
          .map(([key, item]) => [key, shuffled(item)]),
      );
    };
    const snapshot = encodeSessionSnapshot(chainedRecords());
    const reordered = shuffled(snapshot) as typeof snapshot;

    expect(Object.keys(reordered)).not.toEqual(Object.keys(snapshot));
    expect(canonicalSnapshotJson(reordered)).toBe(
      canonicalSnapshotJson(snapshot),
    );
    expect(
      sessionSnapshotChecksum({
        snapshotVersion: reordered.snapshotVersion,
        entries: reordered.entries,
      }),
    ).toBe(snapshot.checksum);
    expect(decodeSessionSnapshot(reordered).readable).toBe(true);
  });

  // THE INPUT BOUNDARY. A digest is the one answer to "are these the bytes that
  // were written", so the worst thing it can do with a value it cannot express
  // is return eight bytes of hex that nobody can tell from a true answer.
  it("refuses a value the canonical form cannot express", () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;
    for (const value of [
      undefined,
      10n,
      Symbol("no"),
      () => undefined,
      Number.NaN,
      Number.POSITIVE_INFINITY,
      Number.NEGATIVE_INFINITY,
      cyclic,
      [undefined],
      [Number.NaN],
      { at: new Date(0) },
      { entries: [{ core: { generation: Number.NaN } }] },
    ])
      expect(() => snapshotChecksum(value as never)).toThrow(
        "SNAPSHOT_CHECKSUM_UNCANONICAL",
      );
  });

  it("answers for everything a snapshot is actually made of", () => {
    const snapshot = encodeSessionSnapshot(chainedRecords());

    expect(snapshotChecksum(snapshot)).toBe(
      snapshotChecksum(
        JSON.parse(JSON.stringify(snapshot)) as unknown as object,
      ),
    );
    // An object reached twice by different paths is written twice; only a cycle
    // is refused.
    const shared = { entries: [] };
    expect(typeof snapshotChecksum({ left: shared, right: shared })).toBe(
      "string",
    );
    for (const value of [null, true, 0, -1.5, "", { absent: undefined }, [[]]])
      expect(typeof snapshotChecksum(value)).toBe("string");
  });

  // A STORED SURFACE IS ASKED, NOT TRUSTED. The digest refuses what it cannot
  // express, and a read is not allowed to throw — so the question is put before
  // the digest is taken.
  it("reads a surface holding one as not a snapshot, rather than throwing", () => {
    expect(
      decodeSessionSnapshot({
        snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION,
        checksum: "0".repeat(24),
        entries: [{ identitySlotKey: basisSlot, core: { generation: 1 / 0 } }],
      }),
    ).toEqual({ readable: false, reason: "not-a-snapshot" });
  });

  it("covers the version the surface claims to be", () => {
    const snapshot = encodeSessionSnapshot(chainedRecords());

    expect(
      sessionSnapshotChecksum({
        snapshotVersion: (SESSION_SNAPSHOT_SCHEMA_VERSION +
          1) as typeof SESSION_SNAPSHOT_SCHEMA_VERSION,
        entries: snapshot.entries,
      }),
    ).not.toBe(snapshot.checksum);
  });
});

describe("a snapshot written by another build", () => {
  it("is unreadable rather than empty, so a reader can go on reading the old store", () => {
    for (const version of [SESSION_SNAPSHOT_SCHEMA_VERSION + 1, 0, -1])
      expect(
        decodeSessionSnapshot({
          ...resign(entriesOf()),
          snapshotVersion: version,
        }),
      ).toEqual({ readable: false, reason: "unknown-version" });
  });

  it("is judged on its version before its shape", () => {
    expect(
      decodeSessionSnapshot({
        snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION + 1,
        somethingElseEntirely: true,
      }),
    ).toEqual({ readable: false, reason: "unknown-version" });
  });
});
