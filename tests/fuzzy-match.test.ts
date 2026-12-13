import { describe, expect, it } from "vitest";

import {
  fuzzyMatch,
  matchFields,
  queryTokens,
} from "../src/domain/fuzzy-match";
import { romanizeTyping } from "../src/domain/kana-romaji";

// Reaching one role out of hundreds by typing.
//
// The claims here are about ORDER as much as about matching. A subsequence
// match on its own puts the row the reader meant somewhere in a list of forty,
// which is no better than the substring filter it replaced; what makes it worth
// having is that the meant row is first.

const scoreOf = (candidate: string, query: string): number => {
  const match = fuzzyMatch(candidate, query);
  if (!match) throw new Error(`${candidate} did not match ${query}`);
  return match.score;
};

describe("Finding a role by the letters of its name", () => {
  it("matches letters that are not adjacent", () => {
    expect(fuzzyMatch("acme-sandbox-admin", "asa")).not.toBeNull();
  });

  it("does not match letters that are in the wrong order", () => {
    expect(fuzzyMatch("acme-sandbox-admin", "xanadu")).toBeNull();
  });

  it("does not match a query longer than the candidate", () => {
    expect(fuzzyMatch("ci", "circle")).toBeNull();
  });

  it("ignores case in both directions", () => {
    expect(fuzzyMatch("PowerUserAccess", "pua")).not.toBeNull();
    expect(fuzzyMatch("power-user", "POWER")).not.toBeNull();
  });

  it("reports where the typed characters landed, so they can be underlined", () => {
    // p, then the only a after it, then the only d after that.
    expect(fuzzyMatch("prod-admin", "pad")?.indices).toEqual([0, 5, 6]);
  });

  // Where a query can be read out of a name in more than one way, the positions
  // reported are the ones the score chose — the reader is shown the reading the
  // row was ranked on, not the first one a left-to-right walk stumbles into.
  it("reports the positions the row was ranked on", () => {
    expect(fuzzyMatch("sandbox-admin", "sad")?.indices).toEqual([0, 8, 9]);
  });
});

describe("Which row a set of letters should put first", () => {
  // The reason the score exists. Both rows contain the letters in order; only
  // one of them is what somebody typing "asa" was thinking of.
  it("prefers the word starts over the same letters mid-word", () => {
    expect(scoreOf("acme-sandbox-admin", "asa")).toBeGreaterThan(
      scoreOf("atlas-parameters", "asa"),
    );
  });

  it("prefers camel-case word starts", () => {
    expect(scoreOf("PowerUserAccess", "pua")).toBeGreaterThan(
      scoreOf("pseudonymous-audit", "pua"),
    );
  });

  it("prefers a literal run over the same letters scattered", () => {
    expect(scoreOf("prod-admin", "prod")).toBeGreaterThan(
      scoreOf("pair-of-doors", "prod"),
    );
  });

  it("prefers the beginning of the name", () => {
    expect(scoreOf("admin-sandbox", "admin")).toBeGreaterThan(
      scoreOf("sandbox-admin", "admin"),
    );
  });

  it("prefers the shorter of two names that match equally well", () => {
    expect(scoreOf("ci", "ci")).toBeGreaterThan(
      scoreOf("ci-deployment-runner", "ci"),
    );
  });
});

describe("Searching the parts of a row", () => {
  const fields = (profile: string, role: string, account: string) => [
    { text: profile, weight: 1 },
    { text: role, weight: 0.95 },
    { text: account, weight: 0.85 },
  ];

  it("lets each word find its own part of the row", () => {
    const match = matchFields(
      fields("acme-sandbox", "AdministratorAccess", "210987654321"),
      ["sandbox", "admin"],
    );
    expect(match).not.toBeNull();
    expect(match?.indicesByField[0].length).toBe(7);
    expect(match?.indicesByField[1].length).toBe(5);
  });

  // The failure that started this: a substring over the joined fields can only
  // find the words in the order they were joined.
  it("does not care what order the words were typed in", () => {
    const row = fields("prod-workload", "AdminRole", "210987654321");
    expect(matchFields(row, ["prod", "admin"])).not.toBeNull();
    expect(matchFields(row, ["admin", "prod"])).not.toBeNull();
  });

  it("requires every word to land somewhere", () => {
    expect(
      matchFields(fields("acme-sandbox", "ReadOnly", "210987654321"), [
        "sandbox",
        "zzz",
      ]),
    ).toBeNull();
  });

  it("keeps a row whose only match is the account number", () => {
    const match = matchFields(
      fields("acme-sandbox", "ReadOnly", "210987654321"),
      ["654321"],
    );
    expect(match?.indicesByField[2]).toEqual([6, 7, 8, 9, 10, 11]);
  });

  it("matches everything when nothing has been typed", () => {
    const match = matchFields(fields("a", "b", "c"), []);
    expect(match?.score).toBe(0);
  });
});

describe("What counts as a word in the search box", () => {
  it("splits on whitespace and ignores the space that is still being typed", () => {
    expect(queryTokens("  prod   admin ")).toEqual(["prod", "admin"]);
  });

  it("is empty when nothing has been typed", () => {
    expect(queryTokens("   ")).toEqual([]);
  });

  // The whole reason the reader can leave the IME alone: what the IME produced
  // is read back as the keys that produced it, before anything is matched.
  it("reads kana back as the keys that were pressed", () => {
    expect(queryTokens("あｄみん")).toEqual(["admin"]);
    expect(
      fuzzyMatch("AdministratorAccess", queryTokens("あｄみん")[0]),
    ).not.toBeNull();
  });
});

describe("Reading kana back as keystrokes", () => {
  it("leaves ASCII alone", () => {
    expect(romanizeTyping("prod-admin 42")).toBe("prod-admin 42");
  });

  it("reads back the fullwidth letters an IME leaves behind", () => {
    expect(romanizeTyping("ｓａｎｄｂｏｘ")).toBe("sandbox");
  });

  it("reads katakana the same as hiragana", () => {
    expect(romanizeTyping("サンド")).toBe(romanizeTyping("さんど"));
  });

  it("keeps two-kana combinations to the keys that made them", () => {
    expect(romanizeTyping("しゃ")).toBe("sha");
    expect(romanizeTyping("きょ")).toBe("kyo");
  });

  it("doubles the consonant a small tsu stands for", () => {
    expect(romanizeTyping("あっぷ")).toBe("appu");
  });

  // Punctuation is left as it arrived. Which character the hyphen key comes
  // back as is the IME's business, and the query drops all of them anyway.
  it("leaves alone what is not kana", () => {
    expect(romanizeTyping("ｐろー")).toBe("proー");
  });
});

describe("Symbols in what was typed", () => {
  // A reader reaching a hyphenated row was measured typing − (U+2212), not the
  // ー another IME returns for the same key. Reading each one back would mean a
  // table nobody can finish — and one missing entry is a character no ASCII
  // name contains, which empties the whole list rather than being ignored.
  it("finds the row whichever character the hyphen key returned", () => {
    for (const typed of ["あｃめ-さ", "あｃめー さ", "あｃめ−さ", "あｃめ－さ"])
      expect(
        matchFields([{ text: "acme-sandbox", weight: 1 }], queryTokens(typed)),
        typed,
      ).not.toBeNull();
  });

  // Dropping them costs nothing to find WITH: the letters around a symbol still
  // have to appear in order, so both spellings select the same rows.
  it("selects the same rows with the symbol and without it", () => {
    expect(queryTokens("acme-sand")).toEqual(queryTokens("acmesand"));
  });

  // Typed alone, they are not a search at all — the list is not narrowed to
  // nothing by a key that carries no letters.
  it("is no query at all when nothing but symbols was typed", () => {
    expect(queryTokens("-")).toEqual([]);
  });
});
