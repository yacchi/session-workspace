import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import {
  PROFILE_COLOR_ATTRIBUTE,
  PROFILE_COLOR_CLASS,
  PROFILE_COLOR_PROPERTY,
  applyProfileRowColor,
} from "../src/application/profile-row-color";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import { createProfileListSection } from "../src/application/profile-list-section";
import type { ActiveConfiguration } from "../src/application/configuration-service";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// One entry profile carrying a colour, which is all this file needs to see the
// colour reach a row.
const configurationWithColour = (color: string): ActiveConfiguration =>
  ({
    schemaVersion: 1,
    rawIni: "",
    revision: 1,
    diagnostics: [],
    graph: {
      entryProfileNames: ["prod"],
      diagnostics: [],
      dependencyGraph: {
        nodeNames: ["prod"],
        edges: [],
        chainsByProfile: {},
        descendantsByProfile: {},
        cyclicProfileNames: [],
      },
      profilesByName: {
        prod: {
          profileName: "prod",
          accountRef: "111111111111",
          roleName: "Admin",
          displayName: null,
          sourceProfileName: null,
          sourceIdentityMatcher: null,
          identityCenter: false,
          identityCenterBase: null,
          roleSessionName: null,
          targetRoleName: null,
          region: null,
          color,
          image: null,
          arwAutoRenew: false,
          arwSource: null,
          arwPriority: null,
          colorTag: null,
          priorityTag: null,
          tags: [],
          accountName: null,
          usable: true,
          diagnostics: [],
        },
      },
    },
  }) as ActiveConfiguration;

describe("profile row colour", () => {
  it("gives every row its own colour and leaves an uncoloured profile plain", () => {
    const rows = [
      { name: "prod", color: "#B4341F" },
      { name: "staging", color: "#0a3d62" },
      { name: "sandbox", color: null },
    ].map((profile) => {
      const button = new FakeElement("button");
      const applied = applyProfileRowColor(button, profile.color);
      return { button, applied };
    });

    expect(rows[0].applied).toBe("#b4341f");
    expect(rows[0].button.style.properties.get(PROFILE_COLOR_PROPERTY)).toBe(
      "#b4341f",
    );
    expect(rows[0].button.getAttribute(PROFILE_COLOR_ATTRIBUTE)).toBe(
      "#b4341f",
    );
    expect(rows[1].button.style.properties.get(PROFILE_COLOR_PROPERTY)).toBe(
      "#0a3d62",
    );
    expect(rows[0].button.classList.contains(PROFILE_COLOR_CLASS)).toBe(true);
    expect(rows[1].button.classList.contains(PROFILE_COLOR_CLASS)).toBe(true);

    expect(rows[2].applied).toBeNull();
    expect(rows[2].button.classList.contains(PROFILE_COLOR_CLASS)).toBe(false);
    expect(rows[2].button.getAttribute(PROFILE_COLOR_ATTRIBUTE)).toBeNull();
    expect(rows[2].button.style.properties.size).toBe(0);
  });

  it("clears a colour a re-render no longer carries", () => {
    const button = new FakeElement("button");
    applyProfileRowColor(button, "#0a3d62");
    applyProfileRowColor(button, null);

    expect(button.classList.contains(PROFILE_COLOR_CLASS)).toBe(false);
    expect(button.style.properties.size).toBe(0);
    expect(button.getAttribute(PROFILE_COLOR_ATTRIBUTE)).toBeNull();
  });

  it("refuses a malformed colour rather than writing it to the row", () => {
    const button = new FakeElement("button");

    expect(applyProfileRowColor(button, "red;background:url(x)")).toBeNull();
    expect(applyProfileRowColor(button, "#12345")).toBeNull();
    expect(button.style.properties.size).toBe(0);
    expect(button.classList.contains(PROFILE_COLOR_CLASS)).toBe(false);
  });

  // The row itself, not a swatch beside it: the colour is what makes a
  // production account recognisable at a glance, and a small square next to the
  // name is not something a glance lands on.
  it("colours the popup profile rows themselves, not a swatch beside them", () => {
    installFakeDocument();
    try {
      const section = createProfileListSection({
        document,
        locale: () => "en",
        onSwitch: () => {},
      });
      section.setActive(configurationWithColour("#B4341F"));

      const [row] = (section.list as unknown as FakeElement).querySelectorAll(
        "button",
      );
      expect(row.classList.contains(PROFILE_COLOR_CLASS)).toBe(true);
      // Normalised on the way in, as everywhere else a colour is accepted.
      expect(row.style.properties.get(PROFILE_COLOR_PROPERTY)).toBe("#b4341f");
    } finally {
      removeFakeDocument();
    }

    const css = read("src/popup.css");
    // The colour drives an edge bar and a row background, both from the custom
    // property the row carries: nothing in the stylesheet names a colour value
    // that came from the configuration.
    expect(css).toContain(
      `.profile.${PROFILE_COLOR_CLASS} {\n  border-left: 6px solid var(${PROFILE_COLOR_PROPERTY});`,
    );
    // The tint is mixed into the theme's own surface, never into a hard-coded
    // white: the configured hue is untouched, and it is the base under it that
    // follows the theme.
    expect(css).toContain(
      `background: color-mix(\n    in srgb,\n    var(${PROFILE_COLOR_PROPERTY}) 14%,\n    var(--arw-tint-base)\n  );`,
    );
  });

  it("keeps the selected and focused states distinguishable on a coloured row", () => {
    const css = read("src/popup.css");
    const selected = css.indexOf(".profile.selected {");
    const coloredSelected = css.indexOf(
      `.profile.${PROFILE_COLOR_CLASS}.selected {`,
    );
    const focus = css.indexOf(".profile:focus-visible {");

    // Selection and focus are drawn as outlines in two different colours, so
    // neither can be confused with the row tint underneath them.
    expect(css.slice(selected)).toContain(
      "outline: 3px solid var(--arw-accent)",
    );
    expect(css.slice(focus)).toContain("outline: 3px solid var(--arw-focus)");
    // Both rules must outrank the plain selected rule: the coloured selected
    // background by specificity, the focus outline by document order.
    expect(coloredSelected).toBeGreaterThan(selected);
    expect(focus).toBeGreaterThan(selected);
  });
});
