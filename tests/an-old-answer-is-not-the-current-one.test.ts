import { describe, expect, it } from "vitest";
import { collectStateReport } from "../src/application/state-report";
import { storeHolding } from "./session-snapshot-surfaces";
import { renderStateReport } from "../src/domain/state-report";

// A DECISION THAT WAS WRITTEN DOWN IS AN ANSWER TO A MOMENT.
//
// The section exists because the route cannot be recomputed at report time: the
// issuer cannot be asked and the configuration and the sessions have moved. But
// a stored answer printed with nothing beside it makes the opposite mistake —
// it reads as the answer to what the reader is looking at NOW, and the three
// things it was decided against all move underneath it: AWS refills a slot, the
// configuration is re-read, and the issuer's answer lapses.
//
// So each line says which of the two it is, and the comparison is made against
// the binding the decision recorded. Nothing here routes anything.

const SLOT = "console.aws.amazon.com|210987654321-abcd";
const SOURCE_SLOT = "console.aws.amazon.com|111111111111-wxyz";
const NOW = 1_000_000;

const decision = (over: Record<string, unknown> = {}) => ({
  target: { identitySlotKey: SLOT, activationEpoch: 3 },
  source: null,
  route: "reissue",
  declineReason: null,
  depth: 0,
  sourceCandidates: [],
  observedAt: 900_000,
  configurationRevision: 12,
  issuer: "available",
  issuerObservedAt: 900_000,
  issuerExpiresAt: 1_200_000,
  ...over,
});

const record = (over: Record<string, unknown> = {}) => ({
  identitySlotKey: SLOT,
  matchedProfileName: "sandbox-admin",
  matchConfidence: "confirmed",
  status: "active",
  credentialOrigin: "issue",
  originalProvenance: "unknown",
  identity: {
    accountId: "210987654321",
    principal: "arn:aws:sts::210987654321:assumed-role/Admin/reader",
  },
  expiresAt: 1_800_000,
  expirationSource: "exact",
  tabIds: [1],
  generation: 1,
  activationEpoch: 3,
  ...over,
});

const area = (store: Record<string, unknown>) => ({
  async get(keys: string[]) {
    return Object.fromEntries(
      keys.flatMap((key) => (key in store ? [[key, store[key]]] : [])),
    );
  },
});

const report = async (input: {
  decisions?: unknown;
  records?: unknown[];
  revision?: number | null;
}) => {
  const local: Record<string, unknown> = {};
  if (input.revision !== null)
    local["configuration.active"] = {
      revision: input.revision ?? 12,
      graph: { profilesByName: {}, diagnostics: [] },
    };
  if (input.decisions !== undefined)
    local["session.entryDecisions"] = input.decisions;
  return collectStateReport({
    local: area(local),
    session: area({}),
    inspectStore: storeHolding(input.records ?? [record()]),
    product: {
      version: "1.2.3",
      revision: "rev-9",
      commit: null,
      modified: null,
    },
    now: () => NOW,
  });
};

const log = (...decisions: unknown[]) => ({ schemaVersion: 2, decisions });

const linesOf = async (input: Parameters<typeof report>[0]) => {
  const collected = await report(input);
  if (collected.entry.kind !== "evaluated")
    throw new Error(`expected decisions, got ${collected.entry.kind}`);
  return collected.entry.decisions;
};

describe("what the report says about decisions nobody has taken", () => {
  // THE TWO EMPTY ANSWERS SEND A READER IN OPPOSITE DIRECTIONS. One says the
  // popup has never been opened on this browser; the other says it has, and
  // found no session to decide about. An empty list was both.
  it("tells a browser that has never decided from one that had nothing to decide", async () => {
    expect((await report({})).entry).toEqual({ kind: "never-evaluated" });
    expect(renderStateReport(await report({}))).toContain("never evaluated");

    const decided = await report({ decisions: log() });
    expect(decided.entry).toEqual({ kind: "evaluated", decisions: [] });
    expect(renderStateReport(decided)).not.toContain("never evaluated");
  });

  // A log this build refuses is a third state again: something decided, and
  // this build cannot say what. Reading it as "never" would report a browser
  // the reader is not on.
  it("does not read a log it refuses as a browser that never decided", async () => {
    const foreign = await report({
      decisions: { schemaVersion: 1, decisions: [decision()] },
    });

    expect(foreign.entry).toEqual({ kind: "unreadable" });
    expect(renderStateReport(foreign)).not.toContain("never evaluated");
  });
});

describe("whether a decision that was written down is still the answer", () => {
  it("says so when the world it was decided against has not moved", async () => {
    expect(await linesOf({ decisions: log(decision()) })).toMatchObject([
      { freshness: { kind: "current" } },
    ]);
  });

  // AWS REUSES A SLOT. The key is the same and the session is not, so the
  // decision is about something the reader is no longer holding.
  it("marks a decision stale when the slot has been refilled, and keeps it", async () => {
    const lines = await linesOf({
      decisions: log(decision()),
      records: [record({ activationEpoch: 4 })],
    });

    expect(lines).toMatchObject([
      { slot: SLOT, freshness: { kind: "stale", reason: "slot-reused" } },
    ]);
    // KEPT, because it is the line that explains the row in front of the
    // reader: dropping it would report a session nothing was ever decided
    // about.
    expect(
      renderStateReport(
        await report({ decisions: log(decision()) }),
        "included",
      ),
    ).toContain(SLOT);
  });

  it("marks a decision stale when the slot is not held at all", async () => {
    expect(
      await linesOf({ decisions: log(decision()), records: [] }),
    ).toMatchObject([
      { freshness: { kind: "stale", reason: "target-not-held" } },
    ]);
  });

  it("marks a decision stale when the configuration has been re-read", async () => {
    expect(
      await linesOf({ decisions: log(decision()), revision: 13 }),
    ).toMatchObject([
      { freshness: { kind: "stale", reason: "configuration-changed" } },
    ]);
    // No configuration in force is not the revision it was decided under
    // either. Nothing can be entered at all, so nothing here is the current
    // answer.
    expect(
      await linesOf({ decisions: log(decision()), revision: null }),
    ).toMatchObject([
      { freshness: { kind: "stale", reason: "configuration-changed" } },
    ]);
  });

  // The issuer's answer is the one input with nothing local to compare against,
  // so it carries its own lifetime — see `IssuerCapabilityObservation`.
  it("marks a decision stale when the issuer's answer has lapsed", async () => {
    expect(
      await linesOf({
        decisions: log(decision({ issuerExpiresAt: NOW })),
      }),
    ).toMatchObject([
      { freshness: { kind: "stale", reason: "issuer-observation-expired" } },
    ]);
    // An answer nobody asked for cannot lapse: `unknown` with no moment to name
    // stays current for as long as its binding does.
    expect(
      await linesOf({
        decisions: log(
          decision({
            issuer: "unknown",
            issuerObservedAt: null,
            issuerExpiresAt: null,
          }),
        ),
      }),
    ).toMatchObject([{ freshness: { kind: "current" } }]);
  });

  // THE COMPARISON IS WITH THE BINDING, NOT WITH A ROUTE COMPUTED AGAIN HERE.
  //
  // Here the sessions have moved in a way that would change the ROUTE and not
  // the binding: the decision was taken from a source session that this browser
  // no longer holds, so anything recomputing the plan would answer `detached
  // (source-not-held)`. The report keeps the answer that was actually taken and
  // calls it current, because everything it was decided against is unchanged.
  // A second answer worked out here would be a decision nobody made, printed
  // beside the one that was, with nothing saying which of the two acted.
  it("does not route again to decide whether an answer still stands", async () => {
    const lines = await linesOf({
      decisions: log(
        decision({
          route: "from-session",
          source: { identitySlotKey: SOURCE_SLOT, activationEpoch: 1 },
          sourceCandidates: [
            { identitySlotKey: SOURCE_SLOT, activationEpoch: 1 },
          ],
        }),
      ),
      records: [record()],
    });

    expect(lines).toMatchObject([
      {
        route: "from-session",
        declineReason: null,
        source: SOURCE_SLOT,
        freshness: { kind: "current" },
      },
    ]);
  });
});
