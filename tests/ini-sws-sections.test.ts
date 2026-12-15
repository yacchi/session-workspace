import { describe, expect, it } from "vitest";

import {
  classifySection,
  formatIni,
  IniParseError,
  parseIni,
} from "../src/domain/ini";

describe("sws sections in INI", () => {
  it("classifies sws-settings as a nameless section and sws-tag as a named one", () => {
    expect(classifySection("sws-settings")).toEqual({
      type: "sws-settings",
      name: "",
    });
    expect(classifySection("  sws-settings  ")).toEqual({
      type: "sws-settings",
      name: "",
    });
    expect(classifySection("sws-tag prod")).toEqual({
      type: "sws-tag",
      name: "prod",
    });
  });

  it("keeps look-alike headers as profiles", () => {
    expect(classifySection("sws-settings x")).toEqual({
      type: null,
      name: "sws-settings x",
    });
    expect(classifySection("sws-tag")).toEqual({ type: null, name: "sws-tag" });
    expect(classifySection("profile sws-settings")).toEqual({
      type: null,
      name: "sws-settings",
    });
  });

  it("parses sws sections out of profiles and lowercases their keys", () => {
    const parsed = parseIni(
      "[default]\nregion=x\n[sws-settings]\nlifecycle_automation_enabled = true\n[sws-tag prod]\nColor = red\n",
    );

    expect(parsed.profiles.map((profile) => profile.name)).toEqual(["default"]);
    expect(
      parsed.sections.map((section) => [section.type, section.name]),
    ).toEqual([
      ["sws-settings", ""],
      ["sws-tag", "prod"],
    ]);
    expect(parsed.sections[1]?.values).toEqual({ color: "red" });
  });

  it("does not turn look-alike headers into empty-named sections", () => {
    const parsed = parseIni(
      "[default]\nregion=x\n[sws-tag ]\nkey=1\n[sws-settings x]\nkey=2\n[sws-tag]\nkey=3\n[profile sws-settings]\nkey=4\n",
    );

    expect(parsed.sections).toEqual([]);
    expect(parsed.profiles.map((profile) => profile.name)).toEqual([
      "default",
      "sws-tag",
      "sws-settings x",
      "sws-settings",
    ]);
  });

  it("throws when the text holds only sws sections and no profile", () => {
    expect(() => parseIni("[sws-settings]\na = b\n")).toThrow(IniParseError);
    expect(() => parseIni("[sws-settings]\na = b\n")).toThrow("No profiles");
  });

  it("writes the nameless section without a trailing space and round-trips", () => {
    const parsed = parseIni(
      "[default]\nregion = x\n[sws-settings]\nlifecycle_automation_enabled = true\n[sws-tag prod]\ncolor = red\n",
    );
    const text = formatIni(parsed);

    expect(text).toContain("[sws-settings]\n");
    expect(text).not.toContain("[sws-settings ]");
    expect(text).toContain("[sws-tag prod]\n");

    const reparsed = parseIni(text);
    const shape = (sections: typeof parsed.sections) =>
      sections.map(({ type, name, values, subsections }) => ({
        type,
        name,
        values,
        subsections,
      }));
    expect(shape(reparsed.sections)).toEqual(shape(parsed.sections));
    expect(reparsed.profiles.map((profile) => profile.values)).toEqual(
      parsed.profiles.map((profile) => profile.values),
    );
  });

  it("merges duplicate sws-tag sections and keeps sws-settings separate from them", () => {
    const parsed = parseIni(
      "[default]\nregion = x\n[sws-tag prod]\ncolor = red\n[sws-tag prod]\ncolor = blue\n[sws-settings]\nkey = 1\n",
    );

    expect(
      parsed.sections.map((section) => [section.type, section.name]),
    ).toEqual([
      ["sws-tag", "prod"],
      ["sws-settings", ""],
    ]);
    expect(parsed.sections[0]?.values).toEqual({ color: "red" });
    expect(parsed.diagnostics.map((item) => item.message)).toEqual([
      "Duplicate section merged into the first occurrence.",
      "Duplicate key kept the first value.",
    ]);
  });
});
