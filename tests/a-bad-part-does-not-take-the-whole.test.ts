import { describe, expect, it } from "vitest";
import {
  parseSessionViewResponse,
  type RecoveryViewRow,
  type SessionViewRow,
} from "../src/shared/session-view-messages";

// FIVE GRADES OF FAULT, and each one contained at its own size.
//
// The wire this replaces validated all-or-nothing: one row that broke an
// invariant threw the whole answer away, and the answer was also carrying the
// locale — so a live session nobody could name came out as a popup in English
// with no sessions in it at all. 実測 2026-08-25. These are the cases that tell
// a contained fault from a total one.
//
// The grade between the envelope and the row is the SECTION, and it is why the
// answer is a list of them: while `locale` and `rows` were keys of the
// envelope, an envelope key nobody declared had to be a total fault — which is
// right — and that made every section this build had not heard of a total fault
// too.
const row = (over: Partial<SessionViewRow> = {}): SessionViewRow => ({
  rowId: "console.aws.amazon.com|first",
  instance: {
    identitySlotKey: "console.aws.amazon.com|first",
    activationEpoch: 1,
  },
  parent: null,
  depth: 0,
  route: "reissue",
  status: "active",
  attribution: "resolved",
  profileName: "working",
  entryProfileName: "working",
  resolution: "confirmed-current",
  accountId: "111111111111",
  principalLabel: "WorkingRole",
  expiresAt: 2_000,
  commands: [{ kind: "START_SIGN_OUT", actionId: "token-1" }],
  ...over,
});
const recovery = (over: Partial<RecoveryViewRow> = {}): RecoveryViewRow => ({
  targetRowId: "console.aws.amazon.com|first",
  target: {
    identitySlotKey: "console.aws.amazon.com|first",
    activationEpoch: 1,
  },
  state: "manual_fallback",
  expiresAt: 3_000,
  commands: [{ kind: "SHOW_MANUAL_RECOVERY", actionId: "token-9" }],
  ...over,
});
const response = (sections: unknown[], over: Record<string, unknown> = {}) => ({
  protocolVersion: 2,
  requestId: "view-1",
  ok: true,
  sections,
  ...over,
});
const sound = () => [
  { kind: "locale", locale: "ja" },
  {
    kind: "sessions",
    rows: [row(), row({ rowId: "console.aws.amazon.com|second" })],
  },
  { kind: "recoveries", rows: [recovery()] },
];

describe("a session view answer that is partly wrong", () => {
  it("takes everything with it only when the envelope's own metadata is wrong", () => {
    expect(parseSessionViewResponse(response(sound()), "view-1").accepted).toBe(
      true,
    );
    expect(
      parseSessionViewResponse(
        response(sound(), { protocolVersion: 1 }),
        "view-1",
      ).accepted,
    ).toBe(false);
    expect(
      parseSessionViewResponse(
        response(sound(), { requestId: "somebody-else" }),
        "view-1",
      ).accepted,
    ).toBe(false);
    // A key beside the fixed four. Whoever wrote it was not writing this
    // protocol; what varies belongs in a section, where it costs a section.
    expect(
      parseSessionViewResponse(response(sound(), { extra: 1 }), "view-1")
        .accepted,
    ).toBe(false);
  });

  it("keeps the sections it knows when one section is of a kind it does not", () => {
    const parsed = parseSessionViewResponse(
      response([
        ...sound(),
        { kind: "somethingLater", whateverItCarries: [1, 2, 3] },
      ]),
      "view-1",
    );
    expect(parsed.accepted).toBe(true);
    if (!parsed.accepted) return;
    expect(parsed.value.locale).toBe("ja");
    expect(parsed.value.rows).toHaveLength(2);
    expect(parsed.diagnostics).toContainEqual({
      scope: "section",
      at: "3:somethingLater",
    });
  });

  it("keeps the other sections when a known one is broken", () => {
    const parsed = parseSessionViewResponse(
      response([
        { kind: "locale", locale: "kl" },
        {
          kind: "sessions",
          rows: [row(), row({ rowId: "console.aws.amazon.com|second" })],
        },
      ]),
      "view-1",
    );
    expect(parsed.accepted).toBe(true);
    if (!parsed.accepted) return;
    // The reader keeps the words it already had, and still learns what it is
    // holding. Losing the sessions because the language was wrong is the exact
    // shape of the failure this grading exists for.
    expect(parsed.value.locale).toBeNull();
    expect(parsed.value.rows.map((item) => item.rowId)).toEqual([
      "console.aws.amazon.com|first",
      "console.aws.amazon.com|second",
    ]);
    expect(parsed.diagnostics).toContainEqual({
      scope: "section",
      at: "0:locale",
    });
  });

  it("keeps a row's siblings when one row is unreadable", () => {
    const parsed = parseSessionViewResponse(
      response([
        {
          kind: "sessions",
          rows: [
            row(),
            { ...row({ rowId: "console.aws.amazon.com|second" }), depth: -1 },
            row({ rowId: "console.aws.amazon.com|third" }),
          ],
        },
      ]),
      "view-1",
    );
    expect(parsed.accepted).toBe(true);
    if (!parsed.accepted) return;
    expect(parsed.value.rows.map((item) => item.rowId)).toEqual([
      "console.aws.amazon.com|first",
      "console.aws.amazon.com|third",
    ]);
    expect(parsed.diagnostics).toContainEqual({
      scope: "row",
      at: "sessions/1",
    });
  });

  it("keeps the row and its other commands when one command is unreadable", () => {
    const parsed = parseSessionViewResponse(
      response([
        {
          kind: "sessions",
          rows: [
            {
              ...row(),
              commands: [
                { kind: "START_SIGN_OUT", actionId: "token-1" },
                { kind: "NOT_AN_ACT", actionId: "token-2" },
                // A recovery's act, on a session row. The two lists are the
                // reason the sections are two.
                { kind: "SHOW_MANUAL_RECOVERY", actionId: "token-4" },
                { kind: "START_HARD_REACTIVATION", actionId: "token-3" },
              ],
            },
          ],
        },
      ]),
      "view-1",
    );
    expect(parsed.accepted).toBe(true);
    if (!parsed.accepted) return;
    // Stopping at "isolate the broken row" would put a bad command back in
    // charge of the whole row, which is the same mistake one size down.
    expect(parsed.value.rows).toHaveLength(1);
    expect(parsed.value.rows[0].commands.map((item) => item.kind)).toEqual([
      "START_SIGN_OUT",
      "START_HARD_REACTIVATION",
    ]);
    expect(parsed.diagnostics).toContainEqual({
      scope: "command",
      at: "sessions/0/1",
    });
  });

  // SAID TWICE IS NOT SAID. Dropping only the second copy picks first-wins, and
  // this side has no grounds for that choice: the writer answered one question
  // twice and said nothing about which answer is true. So the kind goes, whole,
  // and the kinds beside it are untouched.
  it("drops every section of a kind that was answered twice, and keeps the rest", () => {
    const parsed = parseSessionViewResponse(
      response([
        { kind: "locale", locale: "ja" },
        { kind: "sessions", rows: [row()] },
        {
          kind: "sessions",
          rows: [row({ rowId: "console.aws.amazon.com|second" })],
        },
        { kind: "recoveries", rows: [recovery()] },
      ]),
      "view-1",
    );
    expect(parsed.accepted).toBe(true);
    if (!parsed.accepted) return;
    expect(parsed.value.rows).toEqual([]);
    expect(parsed.value.recoveries).toHaveLength(1);
    expect(parsed.value.locale).toBe("ja");
    expect(parsed.diagnostics).toContainEqual({
      scope: "duplicate-section",
      at: "1:sessions",
    });
    expect(parsed.diagnostics).toContainEqual({
      scope: "duplicate-section",
      at: "2:sessions",
    });
  });

  // The same answer whichever copy came first. A broken section placed ahead of
  // a sound one must not be able to silence it, and a sound one placed first
  // must not be able to stand in for the pair — both are first-wins wearing
  // different clothes.
  it("answers the same however the repeated sections are ordered", () => {
    const sound = { kind: "sessions", rows: [row()] };
    const broken = { kind: "sessions", rows: "not a list" };
    const readBoth = (sections: unknown[]) => {
      const parsed = parseSessionViewResponse(response(sections), "view-1");
      if (!parsed.accepted) throw new Error("the envelope was sound");
      return {
        rows: parsed.value.rows.length,
        recoveries: parsed.value.recoveries.length,
      };
    };
    const recoveries = { kind: "recoveries", rows: [recovery()] };

    expect(readBoth([broken, sound, recoveries])).toEqual({
      rows: 0,
      recoveries: 1,
    });
    expect(readBoth([sound, broken, recoveries])).toEqual({
      rows: 0,
      recoveries: 1,
    });
  });

  it("keeps the sessions when the recoveries beside them are unreadable", () => {
    const parsed = parseSessionViewResponse(
      response([
        {
          kind: "sessions",
          rows: [row(), row({ rowId: "console.aws.amazon.com|second" })],
        },
        {
          kind: "recoveries",
          rows: [{ ...recovery(), state: "whenever" }, recovery()],
        },
      ]),
      "view-1",
    );
    expect(parsed.accepted).toBe(true);
    if (!parsed.accepted) return;
    // What a recovery is doing is a different question from what is running,
    // and the reader is owed the second one even when the first is wrong.
    expect(parsed.value.rows).toHaveLength(2);
    expect(parsed.value.recoveries).toHaveLength(1);
    expect(parsed.diagnostics).toContainEqual({
      scope: "row",
      at: "recoveries/0",
    });
  });
});
