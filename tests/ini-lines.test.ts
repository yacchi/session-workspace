import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { IniParseError, parseIni, type ParsedIni } from "../src/domain/ini";
import {
  iniSectionBlocks,
  sameIniSection,
  scanIniLines,
  type IniLine,
  type IniLineKind,
} from "../src/domain/ini-lines";

const D = { type: null, name: "default" } as const;
const C = { type: "sso-session", name: "corp" } as const;

const L = (
  kind: IniLineKind,
  text: string,
  fields: Partial<Omit<IniLine, "kind" | "text">> = {},
): IniLine => ({
  kind,
  text,
  section: null,
  key: null,
  value: null,
  owner: null,
  ...fields,
});

describe("scanIniLines", () => {
  it("drops one leading byte order mark and one trailing carriage return per line", () => {
    expect(scanIniLines("\uFEFF[default]\r\nregion = us-east-1\r\n")).toEqual([
      L("header", "[default]", { section: D }),
      L("key", "region = us-east-1", {
        section: D,
        key: "region",
        value: "us-east-1",
      }),
      L("blank", "", { section: D }),
    ]);
  });

  it("drops only one trailing carriage return from a key line", () => {
    expect(scanIniLines("[default]\r\na = 1\r\r\n")).toEqual([
      L("header", "[default]", { section: D }),
      L("key", "a = 1\r", { section: D, key: "a", value: "1" }),
      L("blank", "", { section: D }),
    ]);
  });

  it("reads an empty text as one blank line outside any section", () => {
    expect(scanIniLines("")).toEqual([L("blank", "")]);
  });

  it("keeps a continuation line under the key it extends", () => {
    expect(
      scanIniLines(
        "[default]\ns3 =\n  max_concurrent_requests = 10\n  [profile x]\n\tbare\nnext = 1",
      ),
    ).toEqual([
      L("header", "[default]", { section: D }),
      L("key", "s3 =", { section: D, key: "s3", value: "" }),
      L("continuation", "  max_concurrent_requests = 10", {
        section: D,
        key: "s3",
        owner: 1,
      }),
      L("continuation", "  [profile x]", { section: D, key: "s3", owner: 1 }),
      L("continuation", "\tbare", { section: D, key: "s3", owner: 1 }),
      L("key", "next = 1", { section: D, key: "next", value: "1" }),
    ]);
  });

  it("ends a continuation at a blank or comment line", () => {
    const lines = scanIniLines("[default]\na = 1\n  # c\n  b = 2");
    expect(lines[2]).toEqual(L("blank", "  # c", { section: D }));
    expect(lines[3]).toEqual(
      L("key", "  b = 2", { section: D, key: "b", value: "2" }),
    );
  });

  it("does not open a continuation after a skipped line", () => {
    expect(scanIniLines("[default]\nplain\n  a = 1")).toEqual([
      L("header", "[default]", { section: D }),
      L("skipped", "plain", { section: D }),
      L("key", "  a = 1", { section: D, key: "a", value: "1" }),
    ]);
  });

  it("does not open a continuation after a repeated key and reads the next header", () => {
    expect(
      scanIniLines("[default]\na = 1\nA = 2\n  [profile b]\nc = 1"),
    ).toEqual([
      L("header", "[default]", { section: D }),
      L("key", "a = 1", { section: D, key: "a", value: "1" }),
      L("repeated-key", "A = 2", { section: D, key: "a", value: "2" }),
      L("header", "  [profile b]", {
        section: { type: null, name: "b" },
      }),
      L("key", "c = 1", {
        section: { type: null, name: "b" },
        key: "c",
        value: "1",
      }),
    ]);
  });

  it("counts the keys of a repeated header as read in the same section", () => {
    const lines = scanIniLines(
      "[default]\na = 1\n[sso-session corp]\na = 2\n[profile default]\na = 3\nb = 4",
    );
    expect(lines[3]).toEqual(
      L("key", "a = 2", { section: C, key: "a", value: "2" }),
    );
    expect(lines[4]).toEqual(L("header", "[profile default]", { section: D }));
    expect(lines[5]).toEqual(
      L("repeated-key", "a = 3", { section: D, key: "a", value: "3" }),
    );
    expect(lines[6]).toEqual(
      L("key", "b = 4", { section: D, key: "b", value: "4" }),
    );
  });

  it("skips lines whose separator is missing, first, or inside an invalid key", () => {
    const texts = [
      "= x",
      ": y",
      "  = z",
      "a;b = 1",
      "k#1 = 2",
      "__proto__ = 1",
      "Prototype = 2",
      "constructor: 3",
      "plain",
    ];
    const lines = scanIniLines(["[default]", ...texts].join("\n"));
    expect(lines.slice(1)).toEqual(
      texts.map((text) => L("skipped", text, { section: D })),
    );
  });

  it("splits a key at its first separator", () => {
    const lines = scanIniLines(
      [
        "[default]",
        "a = b = c",
        "url: https://example.awsapps.com/start",
        "Region=us-west-2",
      ].join("\n"),
    );
    expect(lines.slice(1)).toEqual([
      L("key", "a = b = c", { section: D, key: "a", value: "b = c" }),
      L("key", "url: https://example.awsapps.com/start", {
        section: D,
        key: "url",
        value: "https://example.awsapps.com/start",
      }),
      L("key", "Region=us-west-2", {
        section: D,
        key: "region",
        value: "us-west-2",
      }),
    ]);
  });

  it("marks a malformed header and keeps the lines under it outside any section", () => {
    const lines = scanIniLines(
      "[default]\na = 1\n[profile __proto__]\nb = 2\n  c = 3\n[]\n[unclosed\n[]x]",
    );
    expect(lines.map((line) => line.kind)).toEqual([
      "header",
      "key",
      "bad-header",
      "skipped",
      "skipped",
      "bad-header",
      "bad-header",
      "bad-header",
    ]);
    expect(lines.slice(2).map((line) => line.section)).toEqual([
      null,
      null,
      null,
      null,
      null,
      null,
    ]);
  });

  it("skips key-looking lines that come before the first header", () => {
    expect(scanIniLines("a = 1\n[default]")).toEqual([
      L("skipped", "a = 1"),
      L("header", "[default]", { section: D }),
    ]);
  });

  it("reads each kind of section header by its type and name", () => {
    expect(
      scanIniLines(
        [
          "[sws-settings]",
          "[sso-session corp]",
          "[ profile  a ]",
          "[default] # note",
          "[sso-session ]",
        ].join("\n"),
      ).map((line) => line.section),
    ).toEqual([
      { type: "sws-settings", name: "" },
      C,
      { type: null, name: "a" },
      D,
      { type: null, name: "sso-session" },
    ]);
  });

  it("reads a section header with a leading byte order mark as the first line", () => {
    expect(scanIniLines("\uFEFF[sws-settings]")).toEqual([
      L("header", "[sws-settings]", {
        section: { type: "sws-settings", name: "" },
      }),
    ]);
  });

  it("gives every line a section and continuation owner consistent with parseIni", () => {
    const FRAGMENTS = [
      "[default]",
      "[profile a]",
      "[ profile  a ]",
      "[sso-session corp]",
      "[sso-session ]",
      "[sws-settings]",
      "[services s]",
      "[default] # note",
      "[]",
      "[profile __proto__]",
      "[unclosed",
      "region = us-east-1",
      "Region=us-west-2",
      "s3 =",
      "url: https://example.awsapps.com/start",
      "a = b = c",
      "k =  ",
      "= x",
      "a;b = 1",
      "__proto__ = 1",
      "constructor: 2",
      "plain",
      "  max = 10",
      "\tbare",
      "  [profile a]",
      "  x:y",
      "  = z",
      "",
      "   ",
      "# c",
      "  ; c",
    ];
    const textArb = fc
      .record({
        bom: fc.boolean(),
        lines: fc.array(fc.constantFrom(...FRAGMENTS), {
          minLength: 1,
          maxLength: 12,
        }),
        eol: fc.constantFrom("\n", "\r\n"),
        finalEol: fc.boolean(),
      })
      .map(
        ({ bom, lines, eol, finalEol }) =>
          (bom ? "\uFEFF" : "") + lines.join(eol) + (finalEol ? eol : ""),
      );

    const identityOf = (section: NonNullable<IniLine["section"]>): string =>
      `${section.type ?? "profile"}]${section.name}`;

    const keysFromScan = (lines: IniLine[]): Record<string, string[]> => {
      const keys = new Map<string, Set<string>>();
      for (const line of lines) {
        if (line.section === null) continue;
        const identity = identityOf(line.section);
        if (line.kind === "header" && !keys.has(identity))
          keys.set(identity, new Set());
        if (line.kind === "key" && line.key !== null)
          keys.get(identity)?.add(line.key);
      }
      return Object.fromEntries(
        [...keys].map(([identity, set]) => [identity, [...set].sort()]),
      );
    };

    const keysFromParse = (parsed: ParsedIni): Record<string, string[]> => {
      const entries: [string, string[]][] = [
        ...parsed.profiles.map((profile): [string, string[]] => [
          `profile]${profile.name}`,
          [...Object.keys(profile.values), ...Object.keys(profile.subsections)],
        ]),
        ...parsed.sections.map((section): [string, string[]] => [
          `${section.type}]${section.name}`,
          [...Object.keys(section.values), ...Object.keys(section.subsections)],
        ]),
      ];
      return Object.fromEntries(
        entries.map(([identity, keys]) => [
          identity,
          [...new Set(keys)].sort(),
        ]),
      );
    };

    let accepted = 0;
    fc.assert(
      fc.property(textArb, (text) => {
        let parsed: ParsedIni;
        try {
          parsed = parseIni(text, "tolerant");
        } catch (error) {
          if (error instanceof IniParseError) return;
          throw error;
        }
        accepted++;

        const lines = scanIniLines(text);
        expect(keysFromScan(lines), text).toEqual(keysFromParse(parsed));

        const parsedValues = new Map<string, Record<string, string>>();
        for (const profile of parsed.profiles)
          parsedValues.set(`profile]${profile.name}`, profile.values);
        for (const section of parsed.sections)
          parsedValues.set(`${section.type}]${section.name}`, section.values);

        lines.forEach((line, index) => {
          if (line.kind === "key" && line.value) {
            const owned = lines.some((other) => other.owner === index);
            if (owned || line.section === null || line.key === null) return;
            const values = parsedValues.get(identityOf(line.section));
            expect(values?.[line.key], text).toBe(line.value);
          }
          if (line.kind === "continuation") {
            const owner = line.owner ?? -1;
            expect(owner >= 0 && owner < index, text).toBe(true);
            expect(lines[owner]?.kind, text).toBe("key");
          }
        });
      }),
    );
    expect(accepted).toBeGreaterThan(0);
  });
});

describe("iniSectionBlocks", () => {
  const blocksOf = (text: string) => iniSectionBlocks(scanIniLines(text));

  it("keeps trailing blank and comment lines outside the block", () => {
    expect(
      blocksOf(
        "[default]\nregion = a\n\n# note\n[sso-session corp]\nx = 1\n\n",
      ),
    ).toEqual([
      { section: D, header: 0, end: 1 },
      { section: C, header: 4, end: 5 },
    ]);
  });

  it("keeps comment and blank lines between keys inside the block", () => {
    expect(blocksOf("[default]\na = 1\n# between\n\nb = 2\n")).toEqual([
      { section: D, header: 0, end: 4 },
    ]);
  });

  it("gives a header with no keys an end equal to its header", () => {
    expect(blocksOf("[default]\n\n[sso-session corp]\n")).toEqual([
      { section: D, header: 0, end: 0 },
      { section: C, header: 2, end: 2 },
    ]);
  });

  it("ends a block at a bad header and leaves the lines after it in no block", () => {
    expect(
      blocksOf("[default]\na = 1\n[bad\nb = 2\n[sso-session corp]\nc = 3"),
    ).toEqual([
      { section: D, header: 0, end: 1 },
      { section: C, header: 4, end: 5 },
    ]);
  });

  it("leaves lines before the first header in no block", () => {
    expect(blocksOf("stray\n[default]\na = 1")).toEqual([
      { section: D, header: 1, end: 2 },
    ]);
  });

  it("extends a block over continuation, repeated and skipped lines", () => {
    expect(blocksOf("[default]\ns3 =\n  max = 1")).toEqual([
      { section: D, header: 0, end: 2 },
    ]);
    expect(blocksOf("[default]\na = 1\na = 2")).toEqual([
      { section: D, header: 0, end: 2 },
    ]);
    expect(blocksOf("[default]\na = 1\nnoseparator")).toEqual([
      { section: D, header: 0, end: 2 },
    ]);
  });

  it("returns no blocks for no lines", () => {
    expect(iniSectionBlocks([])).toEqual([]);
  });
});

describe("sameIniSection", () => {
  it("matches sws-tag names without case", () => {
    expect(
      sameIniSection(
        { type: "sws-tag", name: "Prod" },
        { type: "sws-tag", name: "prod" },
      ),
    ).toBe(true);
  });

  it("matches sso-session names exactly", () => {
    expect(
      sameIniSection(
        { type: "sso-session", name: "Corp" },
        { type: "sso-session", name: "corp" },
      ),
    ).toBe(false);
  });

  it("does not match sections of different types with the same name", () => {
    expect(
      sameIniSection(
        { type: null, name: "corp" },
        { type: "sso-session", name: "corp" },
      ),
    ).toBe(false);
  });

  it("matches profiles with the same name", () => {
    expect(
      sameIniSection({ type: null, name: "x" }, { type: null, name: "x" }),
    ).toBe(true);
  });
});
