import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { scanScript } from "../src/domain/script-highlight";
import { scriptTypesPathOf } from "../src/domain/script-types";

// THE TRANSLATION MAY DIFFER IN ITS COMMENTS AND IN NOTHING ELSE.
//
// The type reference is shipped twice — English and Japanese — because a page
// set to Japanese that answers "what do I return?" in English answers somebody
// who did not ask in English. Two files is two copies of a vocabulary, though,
// and the second copy is the one nobody updates: `role_arn` renamed in one and
// not the other would leave half the readers of this extension being told
// something untrue, with nothing to notice it.
//
// So the invariant is mechanical rather than a promise: strip the comments and
// the two files are the same text. Translating is then always and only writing
// prose, and a declaration added to one file alone fails here.

const root = resolve(import.meta.dirname, "..");

// The scanner the editor colours with, used for what it already knows: which
// runs of a file are comments. Its own invariant is that the tokens concatenate
// back to the input, so nothing is lost on the way to this comparison.
const declarationsOf = (locale: "en" | "ja"): string[] =>
  scanScript(readFileSync(resolve(root, scriptTypesPathOf(locale)), "utf8"))
    .filter((token) => token.kind !== "comment")
    .map((token) => token.text)
    .join("")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

describe("The two type references", () => {
  it("declare exactly the same thing, comments aside", () => {
    expect(declarationsOf("ja")).toEqual(declarationsOf("en"));
  });

  // Not vacuous: a comparison of two files that are both empty of declarations
  // passes and proves nothing.
  it("are compared on something", () => {
    expect(declarationsOf("en")).toContain("export interface ProfileValues {");
    expect(declarationsOf("en").length).toBeGreaterThan(50);
  });

  // THE PANE IS 80 COLUMNS WIDE, AND A FULL-WIDTH CHARACTER IS TWO OF THEM.
  //
  // The reference is sized to the measure the files are written to (see
  // `.script-types` in options.css), so a line past it wraps — and a
  // wrapped line of code is the one thing a reference must not show. Measured
  // 2026-08-07 on the first translation: eight lines at 82 columns, each
  // overflowing the pane by 13px, because a Japanese line counted as 80
  // characters is 160 columns of nothing like 80.
  it("stay inside the measure the pane is built for", () => {
    // U+1100 and up covers the ranges that render double-width here: CJK, kana,
    // Hangul and the full-width forms. Everything below it is single-width.
    const columns = (line: string): number =>
      [...line].reduce(
        (total, character) =>
          total +
          (/[ᄀ-ᅟ⺀-〾ぁ-꓏가-힣豈-﫿︰-﹏＀-｠￠-￦]/.test(character) ? 2 : 1),
        0,
      );

    for (const locale of ["en", "ja"] as const) {
      const path = scriptTypesPathOf(locale);
      const over = readFileSync(resolve(root, path), "utf8")
        .split("\n")
        .map((line, index) => ({ line: index + 1, width: columns(line) }))
        .filter((entry) => entry.width > 80);
      expect(over, path).toEqual([]);
    }
  });

  // The header of each file tells the reader to point their editor at it with a
  // `/// <reference path="…">` line. Pointing at the other language's file is a
  // line that does not resolve where the reader copied the file they read.
  it("each tell the reader to reference the file they are reading", () => {
    for (const locale of ["en", "ja"] as const) {
      const path = scriptTypesPathOf(locale);
      const name = path.slice(path.lastIndexOf("/") + 1);
      expect(readFileSync(resolve(root, path), "utf8"), path).toContain(
        `/// <reference path="./${name}" />`,
      );
    }
  });
});
