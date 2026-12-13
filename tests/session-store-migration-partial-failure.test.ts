import { describe, expect, it } from "vitest";
import {
  AwsSessionRegistry,
  type AwsSessionRecord,
} from "../src/domain/session";
import {
  decodeSessionSnapshot,
  encodeSessionSnapshot,
  repairCredentialSources,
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
import { landingInto } from "./landing-reads";

const readable = (value: unknown) => {
  const result = decodeSessionSnapshot(value);
  if (!result.readable) throw new Error(`unreadable: ${result.reason}`);
  return result;
};
const bySlot = (
  records: ReadonlyArray<AwsSessionRecord>,
  slot: string,
): AwsSessionRecord | undefined =>
  records.find((record) => record.identitySlotKey === slot);

describe("one unreadable component of an entry", () => {
  const withoutOneComponent = (
    component: "attribution" | "evidence" | "tabs",
    damage: (part: Record<string, unknown>) => void,
  ) =>
    readable(
      resign(spoil(entriesOf(), leafSlot, (entry) => damage(entry[component]))),
    );

  it("costs the name, and leaves the session and its chain and its tabs", () => {
    const result = withoutOneComponent("attribution", (part) => {
      part.matchConfidence = "invented";
    });
    const leaf = bySlot(result.records, leafSlot)!;
    const intact = bySlot(chainedRecords(), leafSlot)!;

    expect(leaf.matchedProfileName).toBeNull();
    expect(leaf.matchConfidence).toBe("unknown");
    expect(leaf.credentialSourceSlotKey).toBe(middleSlot);
    expect(leaf.transitionId).toBe(intact.transitionId);
    expect(leaf.tabIds).toEqual(intact.tabIds);
    expect(leaf.expiresAt).toBe(intact.expiresAt);
    // SAID OUT LOUD, so a reader can tell an unnamed session from one whose
    // name could not be read.
    expect(result.dropped).toEqual([
      {
        slot: leafSlot,
        component: "attribution",
        reason: "component-unreadable",
      },
    ]);
  });

  it("costs the chain, and leaves the session and its name and its tabs", () => {
    const result = withoutOneComponent("evidence", (part) => {
      part.transitionId = { not: "a string" };
    });
    const leaf = bySlot(result.records, leafSlot)!;
    const intact = bySlot(chainedRecords(), leafSlot)!;

    expect(leaf.credentialSourceSlotKey).toBeNull();
    expect(leaf.credentialSourceActivationEpoch).toBeNull();
    expect(leaf.transitionId).toBeNull();
    expect(leaf.originalProvenance).toBe("unknown");
    expect(leaf.matchedProfileName).toBe(intact.matchedProfileName);
    expect(leaf.tabIds).toEqual(intact.tabIds);
    expect(result.dropped).toEqual([
      { slot: leafSlot, component: "evidence", reason: "component-unreadable" },
    ]);
  });

  it("costs the tabs, and leaves everything else", () => {
    const result = withoutOneComponent("tabs", (part) => {
      part.tabIds = "seven";
    });
    const leaf = bySlot(result.records, leafSlot)!;
    const intact = bySlot(chainedRecords(), leafSlot)!;

    expect(leaf.tabIds).toEqual([]);
    expect(leaf).toEqual({ ...intact, tabIds: [] });
    expect(result.dropped).toEqual([
      { slot: leafSlot, component: "tabs", reason: "component-unreadable" },
    ]);
  });

  // An evidence component that cannot be read is not evidence that this
  // extension minted the session. `issue` is what arms a reissue, and nothing
  // may come by it except an issue that was actually confirmed.
  it("never comes back claiming the session was issued here", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: basisSlot,
      identity: {
        accountId: "111111111111",
        accountName: null,
        principal:
          "arn:aws:sts::111111111111:assumed-role/ExampleRole/somebody",
      },
      observedAt: 1_000,
    });
    registry.evidence.confirmTransition(
      landingInto(basisSlot, 1_000),
      {
        targetProfileName: "issued-profile",
        credentialSourceProfileName: null,
        credentialSourceSlotKey: null,
        credentialOrigin: "issue",
        transitionId: "transition-issued",
        confirmedAssumedAt: 1_000,
      },
      { requestedAt: 999, observedAt: 1_000 },
    );
    const issued = registry.values();
    expect(issued[0].credentialOrigin).toBe("issue");

    const entries = encodeSessionSnapshot(issued)
      .entries as unknown as unknown[];
    const result = readable(
      resign(
        spoil(entries, basisSlot, (entry) => {
          entry.evidence.credentialOrigin = "issue-ish";
        }),
      ),
    );

    expect(bySlot(result.records, basisSlot)!.credentialOrigin).toBe("switch");
  });
});

describe("an entry whose core cannot be read", () => {
  it("takes the whole entry, and only that entry", () => {
    const result = readable(
      resign(
        spoil(entriesOf(), middleSlot, (entry) => {
          entry.core.activationEpoch = 0;
        }),
      ),
    );

    expect(result.records.map((record) => record.identitySlotKey)).toEqual([
      basisSlot,
      leafSlot,
    ]);
    expect(
      result.dropped.filter((item) => item.reason === "entry-unreadable"),
    ).toEqual([
      { slot: middleSlot, component: null, reason: "entry-unreadable" },
    ]);
  });
});

describe("a reference to a session that was not salvaged", () => {
  const withoutTheMiddle = () =>
    readable(
      resign(
        spoil(entriesOf(), middleSlot, (entry) => {
          entry.core.identity = "nobody";
        }),
      ),
    );

  // A ROW IS NOT DROPPED FOR POINTING SOMEWHERE. Losing the source makes the
  // leaf a session whose origin is not known — the state everything was in
  // before any of this was recorded — and dropping it instead would hide a
  // live session from the reader who has it open.
  it("costs the reference, not the session that made it", () => {
    const result = withoutTheMiddle();
    const leaf = bySlot(result.records, leafSlot)!;
    const intact = bySlot(chainedRecords(), leafSlot)!;

    expect(leaf.credentialSourceSlotKey).toBeNull();
    expect(leaf.credentialSourceActivationEpoch).toBeNull();
    // THE NAME OF THE SOURCE GOES WITH THE REFERENCE TO IT. All three are set
    // and cleared as one everywhere in the domain, so a row keeping the name
    // of a session it can no longer point at is a state nothing ever wrote —
    // and it is the name, not the key, that a reader is shown.
    expect(leaf.credentialSourceProfileName).toBeNull();
    expect(intact.credentialSourceProfileName).not.toBeNull();
    expect(leaf.originalProvenance).toBe("unknown");
    expect(leaf.credentialOrigin).toBe(intact.credentialOrigin);
    expect(leaf.matchedProfileName).toBe(intact.matchedProfileName);
    expect(leaf.transitionId).toBe(intact.transitionId);
    expect(
      result.dropped.filter(
        (item) => item.reason === "dangling-credential-source",
      ),
    ).toEqual([
      {
        slot: leafSlot,
        component: "evidence",
        reason: "dangling-credential-source",
      },
    ]);
  });

  it("is judged by the one function the decode itself judges by", () => {
    const result = withoutTheMiddle();

    expect(repairCredentialSources(result.records)).toEqual({
      records: result.records,
      broken: [],
    });
    expect(repairCredentialSources(chainedRecords()).broken).toEqual([]);
  });
});

describe("a reference to an activation the slot has moved past", () => {
  it("costs the reference, and the session stays", () => {
    const result = readable(
      resign(
        spoil(entriesOf(), leafSlot, (entry) => {
          entry.evidence.credentialSourceActivationEpoch = 99;
        }),
      ),
    );
    const leaf = bySlot(result.records, leafSlot)!;

    expect(bySlot(result.records, middleSlot)).toBeDefined();
    expect(leaf.credentialSourceSlotKey).toBeNull();
    expect(leaf.credentialSourceActivationEpoch).toBeNull();
    expect(leaf.originalProvenance).toBe("unknown");
    // TWO LOSSES, NOT ONE. The reference went because the slot has moved on;
    // the provenance went because the reference it rested on did.
    expect(result.dropped).toEqual([
      {
        slot: leafSlot,
        component: "evidence",
        reason: "stale-credential-source-epoch",
      },
      {
        slot: leafSlot,
        component: "evidence",
        reason: "credential-source-provenance-weakened",
      },
    ]);
  });
});
