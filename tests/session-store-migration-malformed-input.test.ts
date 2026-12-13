import { describe, expect, it } from "vitest";
import {
  SESSION_SNAPSHOT_SCHEMA_VERSION,
  decodeSessionSnapshot,
  encodeSessionSnapshot,
} from "../src/infrastructure/session-snapshot-codec";
import {
  basisSlot,
  chainedRecords,
  entriesOf,
  leafSlot,
  middleSlot,
  resign,
  spoil,
} from "./session-snapshot-surfaces";

const slotsOf = (value: unknown): string[] => {
  const result = decodeSessionSnapshot(value);
  if (!result.readable) throw new Error(`unreadable: ${result.reason}`);
  return result.records.map((record) => record.identitySlotKey);
};

describe("a stored surface whose checksum does not match it", () => {
  const tampered = () => {
    const snapshot = encodeSessionSnapshot(chainedRecords());
    return {
      ...snapshot,
      entries: spoil(
        snapshot.entries as unknown as unknown[],
        middleSlot,
        (entry) => {
          entry.attribution.matchedProfileName = "somebody else's profile";
        },
      ),
    };
  };

  it("is not read at all", () => {
    expect(decodeSessionSnapshot(tampered())).toEqual({
      readable: false,
      reason: "checksum-mismatch",
    });
  });

  // WHAT MAKES THAT A DECISION rather than an accident of the input: the very
  // same entries, over a checksum that matches them, read as three sessions.
  // Salvage is refused because the surface is not known to be anything, not
  // because there was nothing in it to salvage.
  it("is refused whole, with no component salvaged out of it", () => {
    expect(slotsOf(resign(tampered().entries))).toEqual([
      basisSlot,
      middleSlot,
      leafSlot,
    ]);
  });
});

describe("a stored value that is not a snapshot at all", () => {
  it("is unreadable rather than empty", () => {
    const entries = entriesOf();
    for (const value of [
      null,
      42,
      "sessions",
      [],
      {},
      { snapshotVersion: SESSION_SNAPSHOT_SCHEMA_VERSION },
      { ...resign(entries), entries: "three of them" },
      { ...resign(entries), checksum: 12345 },
      { ...resign(entries), somethingElse: true },
    ])
      expect(decodeSessionSnapshot(value).readable).toBe(false);
  });

  it("says nothing about sessions, which is not the same as saying there are none", () => {
    expect(decodeSessionSnapshot(null)).toEqual({
      readable: false,
      reason: "not-a-snapshot",
    });
    expect(decodeSessionSnapshot(resign([]))).toEqual({
      readable: true,
      records: [],
      dropped: [],
    });
  });
});

describe("a slot claimed by more than one entry", () => {
  const twice = (broken: "first" | "second"): unknown[] => {
    const damaged = spoil(entriesOf(), middleSlot, (entry) => {
      entry.core.status = "invented";
    });
    const good = entriesOf().filter(
      (entry) =>
        (entry as { identitySlotKey: string }).identitySlotKey ===
        (middleSlot as string),
    );
    const bad = damaged.filter(
      (entry) =>
        (entry as { identitySlotKey: string }).identitySlotKey ===
        (middleSlot as string),
    );
    const rest = entriesOf().filter(
      (entry) =>
        (entry as { identitySlotKey: string }).identitySlotKey !==
        (middleSlot as string),
    );
    return broken === "first"
      ? [...bad, ...good, ...rest]
      : [...good, ...bad, ...rest];
  };

  // FIRST-WINS IS A RULE AN ATTACKER WRITES TO: put a broken entry in front of
  // a good one and the good one is never read. So neither is, whichever came
  // first, and the ambiguity is reported rather than resolved.
  it("gives the slot to neither of them, in either order", () => {
    for (const broken of ["first", "second"] as const) {
      const result = decodeSessionSnapshot(resign(twice(broken)));
      if (!result.readable) throw new Error(result.reason);

      expect(result.records.map((record) => record.identitySlotKey)).toEqual([
        basisSlot,
        leafSlot,
      ]);
      expect(
        result.dropped.filter((item) => item.reason === "duplicate-slot"),
      ).toEqual([
        { slot: middleSlot, component: null, reason: "duplicate-slot" },
        { slot: middleSlot, component: null, reason: "duplicate-slot" },
      ]);
    }
  });

  it("does not take the other slots down with it", () => {
    const result = decodeSessionSnapshot(resign(twice("first")));
    if (!result.readable) throw new Error(result.reason);

    expect(
      result.records.find((record) => record.identitySlotKey === basisSlot),
    ).toBeDefined();
    // The leaf named the slot nobody got, so its reference goes — and the leaf
    // itself stays, which is the law the next file is about.
    const leaf = result.records.find(
      (record) => record.identitySlotKey === leafSlot,
    )!;
    expect(leaf.credentialSourceSlotKey).toBeNull();
  });
});
