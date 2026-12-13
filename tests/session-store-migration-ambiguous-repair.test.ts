import { describe, expect, it } from "vitest";
import type { AwsSessionRecord } from "../src/domain/session";
import {
  decodeSessionSnapshot,
  salvageEntry,
  type SalvageableComponent,
} from "../src/infrastructure/session-snapshot-codec";
import {
  chainedRecords,
  entriesOf,
  leafSlot,
  middleSlot,
  resign,
  spoil,
} from "./session-snapshot-surfaces";

// THE SEARCH IS HELD BY ITS OWN INVARIANT, NOT BY THE RECORD'S.
//
// What is asked here is whether a tie can decide anything, and the record
// invariant of the day has no tie in it: nothing it says relates `attribution`
// or `tabs` to any other component, so the least repair of a record is always
// the one set of components that individually failed. That is a fact about
// today's invariant and not a property of the search — one cross-component rule
// added to the domain and the tie is reachable through the decode. So the tie
// is put to `salvageEntry` directly, over the real components, with the
// invariant standing in for a domain that has one.
type Kept = { kept: SalvageableComponent[] };
const assemble = (retained: ReadonlySet<SalvageableComponent>): Kept => ({
  kept: [...retained].sort(),
});
const admitting =
  (rule: (kept: ReadonlySet<SalvageableComponent>) => boolean) =>
  (candidate: unknown): candidate is Kept =>
    rule(new Set((candidate as Kept).kept));

const bothWays = ["evidence", "attribution", "tabs"] as const;
const permutations = <T>(
  values: ReadonlyArray<T>,
): ReadonlyArray<ReadonlyArray<T>> => {
  if (values.length === 0) return [[]];
  return values.flatMap((value, index) =>
    permutations([...values.slice(0, index), ...values.slice(index + 1)]).map(
      (tail) => [value, ...tail],
    ),
  );
};

describe("two least repairs of the same entry", () => {
  // Keeping the name and keeping the chain are each fine; keeping both is not.
  // So dropping either one is a repair of exactly one component, and nothing in
  // the search can say which of the two the surface meant.
  const eitherButNotBoth = admitting(
    (kept) => !(kept.has("evidence") && kept.has("attribution")),
  );

  const salvage = (order: ReadonlyArray<SalvageableComponent>) =>
    salvageEntry({
      slot: leafSlot,
      order,
      assemble,
      admits: eitherButNotBoth,
    });

  it.each(permutations(bothWays).map((order) => [order]))(
    "returns the same record and diagnostic for every exploration order: %o",
    (order) => {
      expect(salvage(order)).toEqual(salvage(bothWays));
    },
  );

  it("gives the win to neither, and keeps what both of them kept", () => {
    const result = salvage(bothWays);

    expect(result.salvaged).toEqual({ kept: ["tabs"] });
    expect(result.salvaged).not.toEqual({ kept: ["evidence", "tabs"] });
    expect(result.salvaged).not.toEqual({ kept: ["attribution", "tabs"] });
  });

  it("says what tied and what giving neither the win cost", () => {
    expect(salvage(bothWays).losses).toEqual([
      {
        slot: leafSlot,
        component: "attribution",
        reason: "ambiguous-repair",
        candidates: [
          ["attribution", "tabs"],
          ["evidence", "tabs"],
        ],
      },
      {
        slot: leafSlot,
        component: "evidence",
        reason: "ambiguous-repair",
        candidates: [
          ["attribution", "tabs"],
          ["evidence", "tabs"],
        ],
      },
    ]);
  });

  // WHAT THEY AGREE ON IS NOT ALWAYS SOMETHING. When it is not, the entry goes
  // — which is the same answer the duplicate slot gets, one level down.
  it("takes the entry when what they agree on does not stand either", () => {
    const exactlyOne = admitting(
      (kept) => kept.has("evidence") !== kept.has("attribution"),
    );
    const result = salvageEntry({
      slot: leafSlot,
      order: bothWays,
      assemble,
      admits: exactlyOne,
    });

    expect(result.salvaged).toBeNull();
    expect(result.losses).toEqual([
      {
        slot: leafSlot,
        component: null,
        reason: "ambiguous-repair",
        candidates: [
          ["attribution", "tabs"],
          ["evidence", "tabs"],
        ],
      },
    ]);
  });
});

describe("one least repair of an entry", () => {
  const onlyTabsOffend = admitting((kept) => !kept.has("tabs"));
  const salvage = (order: ReadonlyArray<SalvageableComponent>) =>
    salvageEntry({ slot: leafSlot, order, assemble, admits: onlyTabsOffend });

  it("is taken, and reported as the loss of a component rather than a tie", () => {
    expect(salvage(bothWays)).toEqual({
      salvaged: { kept: ["attribution", "evidence"] },
      losses: [
        { slot: leafSlot, component: "tabs", reason: "component-unreadable" },
      ],
    });
  });

  it("is the same answer whichever way round the components are read", () => {
    expect(salvage(bothWays)).toEqual(salvage([...bothWays].reverse()));
  });
});

// The chain is written as the domain writes it, then the one field the
// `managed_role` claim rests on is emptied. The claim no longer stands, so the
// invariant refuses the whole component — unless something has already lowered
// the claim by the time the search looks.
const withEmptySourceName = (
  damage: (entry: Record<string, unknown>) => void,
) =>
  decodeSessionSnapshot(
    resign(
      spoil(
        spoil(entriesOf(), leafSlot, (entry) => {
          entry.evidence.credentialSourceProfileName = "";
        }),
        middleSlot,
        (entry) => damage(entry.core),
      ),
    ),
  );
const leafOf = (result: ReturnType<typeof decodeSessionSnapshot>) => {
  if (!result.readable) throw new Error(result.reason);
  return {
    record: result.records.find(
      (record: AwsSessionRecord) => record.identitySlotKey === leafSlot,
    )!,
    dropped: result.dropped.filter((item) => item.slot === leafSlot),
  };
};

describe("the reference law and the search that follows it", () => {
  // WHY THE LAW GOES FIRST. It can say why it repairs what it repairs; the
  // search can only say that something validated. Run second it would arrive at
  // a component the search had already thrown away whole, and the reason it
  // had for a smaller repair would never have been heard.
  it("lowers the claim before the search can refuse the component for it", () => {
    const { record, dropped } = leafOf(
      withEmptySourceName((core) => {
        core.identity = "nobody";
      }),
    );
    const intact = chainedRecords().find(
      (candidate) => candidate.identitySlotKey === leafSlot,
    )!;

    expect(record.originalProvenance).toBe("unknown");
    expect(record.credentialSourceSlotKey).toBeNull();
    expect(record.credentialSourceProfileName).toBeNull();
    // The rest of the chain is still here, which is the whole difference.
    expect(record.transitionId).toBe(intact.transitionId);
    expect(record.confirmedAssumedAt).toBe(intact.confirmedAssumedAt);
    expect(dropped.map((item) => item.reason)).toEqual([
      "dangling-credential-source",
      "credential-source-provenance-weakened",
    ]);
  });

  // The same damage with the source still standing: no law applies, the search
  // is all there is, and it can only answer by component.
  it("costs the whole component when no law has anything to say about it", () => {
    const { record, dropped } = leafOf(withEmptySourceName(() => {}));

    expect(record.originalProvenance).toBe("unknown");
    expect(record.transitionId).toBeNull();
    expect(dropped).toEqual([
      { slot: leafSlot, component: "evidence", reason: "component-unreadable" },
    ]);
  });
});
