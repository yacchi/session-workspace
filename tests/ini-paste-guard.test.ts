import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { keepLinkedSections } from "../src/domain/ini-paste-guard";
import {
  sameIniSection,
  scanIniLines,
  type IniLine,
} from "../src/domain/ini-lines";

const linked = (s: NonNullable<IniLine["section"]>) =>
  (s.type === "sso-session" && s.name === "corp") ||
  (s.type === "sws-tag" && s.name.toLowerCase() === "prod") ||
  s.type === "sws-settings";

const C = "[sso-session corp]\nsso_region = us-east-1\n";

const headersOf = (text: string) =>
  scanIniLines(text).filter((line) => line.kind === "header");

describe("keepLinkedSections", () => {
  it("keeps a linked section that the paste replaced entirely", () => {
    const before = C + "\n[profile dev]\nregion = us-east-1\n";
    const after = "[profile other]\nregion = eu-west-1\n";
    expect(keepLinkedSections(before, after, linked)).toEqual({
      text: "[profile other]\nregion = eu-west-1\n\n" + C,
      kept: 1,
    });
  });

  it("returns the pasted text itself when no linked section is missing", () => {
    const after = "\uFEFF[sso-session corp]\r\nsso_region = eu-west-1";
    const result = keepLinkedSections(C, after, linked);
    expect(result.text).toBe(after);
    expect(result.kept).toBe(0);
  });

  it("does nothing when the editor has no linked section", () => {
    expect(
      keepLinkedSections("[profile dev]\nregion = x\n", "", linked),
    ).toEqual({ text: "", kept: 0 });
  });

  it("does not repeat a linked section that stays outside the paste", () => {
    const before = C + "\n[profile dev]\nregion = x\n";
    const after = C + "\n[profile other]\nregion = y\n";
    expect(keepLinkedSections(before, after, linked)).toEqual({
      text: after,
      kept: 0,
    });
  });

  it("keeps a linked section when the pasted section has another type of the same name", () => {
    const result = keepLinkedSections(
      C,
      "[profile corp]\nregion = x\n",
      linked,
    );
    expect(result).toEqual({
      text: "[profile corp]\nregion = x\n\n" + C,
      kept: 1,
    });
  });

  it("keeps a linked sso-session when the pasted name differs in case", () => {
    const result = keepLinkedSections(
      C,
      "[sso-session CORP]\nsso_region = us-east-1\n",
      linked,
    );
    expect(result.kept).toBe(1);
    expect(result.text.endsWith("\n\n" + C)).toBe(true);
  });

  it("treats a sws-tag name that differs only in case as present", () => {
    const after = "[sws-tag Prod]\ncolor = blue\n";
    expect(
      keepLinkedSections("[sws-tag prod]\ncolor = red\n", after, linked),
    ).toEqual({ text: after, kept: 0 });
  });

  it("keeps a sws-settings section that the paste removed", () => {
    expect(
      keepLinkedSections(
        "[sws-settings]\ntheme = dark\n",
        "[profile dev]\n",
        linked,
      ),
    ).toEqual({
      text: "[profile dev]\n\n[sws-settings]\ntheme = dark\n",
      kept: 1,
    });
  });

  it("keeps a section header together with its key lines and the comments between them", () => {
    const before =
      "[sso-session corp]\n# note\nsso_region = us-east-1\n# trailing\n\n[profile dev]\n";
    expect(keepLinkedSections(before, "", linked)).toEqual({
      text: "[sso-session corp]\n# note\nsso_region = us-east-1\n",
      kept: 1,
    });
  });

  it("keeps a section when the paste overwrites only its header line", () => {
    expect(
      keepLinkedSections(C, "pasted\nsso_region = us-east-1\n", linked),
    ).toEqual({
      text: "pasted\nsso_region = us-east-1\n\n" + C,
      kept: 1,
    });
  });

  it("drops the byte order mark and carriage returns from a kept section", () => {
    const before = "\uFEFF[sso-session corp]\r\nsso_region = us-east-1\r\n";
    expect(keepLinkedSections(before, "", linked)).toEqual({
      text: "[sso-session corp]\nsso_region = us-east-1\n",
      kept: 1,
    });
  });

  it("takes the line ending from the pasted text when appending a kept section", () => {
    const before = "\uFEFF[sso-session corp]\r\nsso_region = us-east-1\r\n";
    expect(
      keepLinkedSections(before, "[profile dev]\r\nregion = x\r\n", linked),
    ).toEqual({
      text: "[profile dev]\r\nregion = x\r\n\r\n[sso-session corp]\r\nsso_region = us-east-1\r\n",
      kept: 1,
    });
  });

  it("keeps a section written twice in the editor twice", () => {
    const before =
      "[sso-session corp]\nsso_region = a\n\n[sso-session corp]\nsso_region = b\n";
    expect(keepLinkedSections(before, "", linked)).toEqual({
      text: before,
      kept: 2,
    });
  });

  it("keeps the kept sections in the order they appear in the editor", () => {
    const before = "[sws-tag prod]\ncolor = red\n\n" + C;
    expect(keepLinkedSections(before, "", linked)).toEqual({
      text: before,
      kept: 2,
    });
  });

  it("appends a kept section as a header after a pasted indented continuation line", () => {
    const after = "[profile dev]\ncredential_process = run\n  --flag";
    const result = keepLinkedSections(C, after, linked);
    expect(result.text).toBe(after + "\n\n" + C);
    expect(
      scanIniLines(result.text).some(
        (line) =>
          line.kind === "header" &&
          line.section !== null &&
          line.section.type === "sso-session" &&
          line.section.name === "corp",
      ),
    ).toBe(true);
  });

  it("keeps a section when the pasted text is unreadable", () => {
    const after = "[[[\nstray line\n[sso-session";
    expect(keepLinkedSections(C, after, linked)).toEqual({
      text: "[[[\nstray line\n[sso-session\n\n" + C,
      kept: 1,
    });
  });

  it("never throws on arbitrary pasted text", () => {
    fc.assert(
      fc.property(fc.string(), (after) => {
        expect(() => keepLinkedSections(C, after, linked)).not.toThrow();
      }),
    );
  });

  const lineParts = fc.constantFrom(
    "[sso-session corp]",
    "[sso-session CORP]",
    "[sws-tag prod]",
    "[sws-tag Prod]",
    "[sws-settings]",
    "[profile corp]",
    "sso_region = us-east-1",
    "  continued",
    "# note",
    "",
    "[[bad",
    "stray",
  );

  const iniText = fc
    .record({
      bom: fc.boolean(),
      lines: fc.array(lineParts, { maxLength: 12 }),
      eol: fc.constantFrom("\n", "\r\n"),
    })
    .map(({ bom, lines, eol }) => (bom ? "\uFEFF" : "") + lines.join(eol));

  it("restores every missing linked header and keeps the pasted text as a prefix", () => {
    fc.assert(
      fc.property(iniText, fc.oneof(iniText, fc.string()), (before, after) => {
        const result = keepLinkedSections(before, after, linked);
        const afterHeaders = headersOf(after);
        for (const header of headersOf(before)) {
          if (header.section === null || !linked(header.section)) continue;
          const section = header.section;
          if (
            afterHeaders.some(
              (h) => h.section !== null && sameIniSection(h.section, section),
            )
          )
            continue;
          expect(
            headersOf(result.text).some(
              (h) => h.section !== null && sameIniSection(h.section, section),
            ),
          ).toBe(true);
        }
        if (after.trim() !== "")
          expect(result.text.startsWith(after)).toBe(true);
        if (result.kept === 0) expect(result.text).toBe(after);
      }),
    );
  });
});
