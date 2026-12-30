import { describe, expect, it } from "vitest";
import { draftWithAddedSection } from "../src/domain/ini-draft";

const PORTAL = "[sso-session example]\nsso_region = eu-west-1\n";

describe("adding a portal's section to an unsaved draft", () => {
  it("adds only the new section, whatever line endings the stored text has", () => {
    expect(
      draftWithAddedSection(
        "[profile draft]\nregion = x",
        "[profile a]\r\nregion = y\r\n",
        `[profile a]\r\nregion = y\r\n\r\n${PORTAL}`,
      ),
    ).toBe(`[profile draft]\nregion = x\n\n${PORTAL}`);
  });

  it("adds the section when only blank lines were stored", () => {
    expect(draftWithAddedSection("[profile draft]", "\n\n", PORTAL)).toBe(
      `[profile draft]\n\n${PORTAL}`,
    );
  });

  it("does not repeat a section the draft already has", () => {
    const draft = `[profile draft]\n\n${PORTAL}`;
    expect(draftWithAddedSection(draft, "", PORTAL)).toBe(draft);
  });

  it.each([
    [
      "a bare key at the end",
      "[sws-settings]\n",
      "[sws-settings]\nlocale = ja",
    ],
    ["a change in the middle", "[profile a]\n", `[profile b]\n${PORTAL}`],
  ])("leaves the draft alone for %s", (_what, stored, written) => {
    expect(draftWithAddedSection("[profile draft]", stored, written)).toBe(
      "[profile draft]",
    );
  });
});
