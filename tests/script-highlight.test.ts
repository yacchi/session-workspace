import { describe, expect, it } from "vitest";

import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { scanScript, type ScriptToken } from "../src/domain/script-highlight";

// The highlighted layer sits BEHIND a transparent textarea and has to line up
// with it character for character. So the property that matters is not which
// words are coloured — it is that nothing is dropped, added, or reordered: one
// missing character shifts every following line out from under the caret.

const rebuild = (tokens: ScriptToken[]): string =>
  tokens.map((token) => token.text).join("");

const kindsOf = (source: string, kind: string): string[] =>
  scanScript(source)
    .filter((token) => token.kind === kind)
    .map((token) => token.text);

describe("Scanning a script for colouring", () => {
  it("reproduces the source exactly, whatever it contains", () => {
    for (const source of [
      "",
      "const a = 1;",
      "// just a comment",
      "/* unterminated",
      "'unterminated string",
      "`multi\nline`",
      "const s = 'it\\'s';",
      "a /= 2; b = c / d;",
      "const re = /ab+c/g;",
      "0x1f + 1_000n + .5",
      "// 日本語のコメント\nconst 名前 = 1;",
      "\n\n\t  \n",
    ])
      expect(rebuild(scanScript(source)), JSON.stringify(source)).toBe(source);
  });

  // The file the extension actually ships, which is what the editor opens on.
  it("reproduces the shipped default script exactly", () => {
    const source = readFileSync(
      resolve(import.meta.dirname, "..", "examples/default-script.js"),
      "utf8",
    );

    expect(rebuild(scanScript(source))).toBe(source);
    // And it is not one undifferentiated blob: if a whole real file comes back
    // as a single plain token the scanner has stopped doing anything.
    expect(kindsOf(source, "comment").length).toBeGreaterThan(0);
    expect(kindsOf(source, "keyword").length).toBeGreaterThan(0);
    expect(kindsOf(source, "string").length).toBeGreaterThan(0);
  });

  it("tells the four things apart", () => {
    expect(kindsOf("const x = 1; // note", "comment")).toEqual(["// note"]);
    expect(kindsOf("const x = 1; // note", "keyword")).toEqual(["const"]);
    expect(kindsOf("const x = 1; // note", "number")).toEqual(["1"]);
    expect(kindsOf("f(\"a\", `b`, 'c')", "string")).toEqual([
      '"a"',
      "`b`",
      "'c'",
    ]);
  });

  // A quote and a comment marker inside each other are the two ways a scanner
  // runs away with the rest of the file.
  it("does not let one construct swallow the next", () => {
    expect(
      kindsOf('const url = "https://example.test"; // real', "comment"),
    ).toEqual(["// real"]);
    expect(
      kindsOf('// a "quote" in a comment\nconst a = 1;', "string"),
    ).toEqual([]);
    expect(kindsOf('const a = "/* not a comment */";', "comment")).toEqual([]);
  });

  // An unterminated quote is a typo somebody is in the middle of making. It
  // ends at the line, so the mistake shows where it is instead of colouring
  // everything below it.
  it("stops an unterminated quote at the line, but not a template literal", () => {
    expect(kindsOf("const a = 'oops\nconst b = 2;", "string")).toEqual([
      "'oops",
    ]);
    expect(kindsOf("const a = 'oops\nconst b = 2;", "keyword")).toEqual([
      "const",
      "const",
    ]);
    expect(kindsOf("const a = `one\ntwo`;", "string")).toEqual(["`one\ntwo`"]);
  });

  // Deliberately not attempted: telling a regular expression from a division
  // needs the parse state a scanner does not have. Guessing wrong there colours
  // the rest of the file as a string, so it is left plain — the highlight is
  // missing rather than misleading, and the code after it stays readable.
  it("leaves a slash alone rather than guessing", () => {
    const source = "const re = /ab+c/g; const half = total / 2;";

    expect(rebuild(scanScript(source))).toBe(source);
    expect(kindsOf(source, "string")).toEqual([]);
    expect(kindsOf(source, "comment")).toEqual([]);
  });
});
