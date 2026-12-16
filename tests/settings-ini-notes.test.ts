import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { SettingsIniPullOutcome } from "../src/application/manual-settings-refresh";
import {
  consoleEnhancementLabel,
  settingLabel,
} from "../src/application/setting-item-text";
import { providerCopy } from "../src/application/provider-ui";
import {
  createSettingsIniNotes,
  type SettingsIniChangeFailure,
  type SettingsIniPanel,
} from "../src/application/settings-ini-notes";
import type { Locale } from "../src/domain/locale";
import type { SettingsIniLinks } from "../src/domain/settings-ini";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const PANELS: readonly SettingsIniPanel[] = [
  "appearance",
  "session",
  "providers",
  "tags",
  "manual",
];

const asFake = (element: unknown): FakeElement => element as FakeElement;

const walk = (node: FakeElement): FakeElement[] => [
  node,
  ...node.children.flatMap(walk),
];

const byId = (root: FakeElement, id: string): FakeElement => {
  const found = walk(root).find((node) => node.id === id);
  if (!found) throw new Error(`no #${id}`);
  return found;
};

const en = providerCopy("en");
const ja = providerCopy("ja");

const list = (locale: Locale, items: readonly string[]): string =>
  new Intl.ListFormat(locale, { type: "conjunction" }).format([...items]);

const links: SettingsIniLinks = {
  tags: ["prod", "dev"],
  settings: ["locale", "theme", "sameAccountSwitching"],
  consoleEnhancements: ["headerTint"],
};

const base: Omit<SettingsIniPullOutcome, "links"> = {
  problems: [],
  updated: 0,
  full: 0,
  settings: null,
  failed: false,
};

const pull = (
  overrides: Partial<SettingsIniPullOutcome>,
): SettingsIniPullOutcome => ({ links: null, ...base, ...overrides });

const make = (locale: Locale = "en") => {
  const notes = createSettingsIniNotes({ locale });
  const root = (panel: SettingsIniPanel) => asFake(notes.element(panel));
  const linkedOf = (panel: SettingsIniPanel) =>
    byId(root(panel), `settings-ini-${panel}-linked`);
  const statusOf = (panel: SettingsIniPanel) =>
    byId(root(panel), `settings-ini-${panel}-status`);
  return { notes, root, linkedOf, statusOf };
};

const failure = (
  kind: SettingsIniChangeFailure["kind"],
  section: string,
): SettingsIniChangeFailure => ({ kind, section });

describe("settings ini notes", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  it("starts with every linked line hidden and every status line empty", () => {
    const { linkedOf, statusOf } = make();
    for (const panel of PANELS) {
      expect(linkedOf(panel).hidden).toBe(true);
      expect(statusOf(panel).textContent).toBe("");
      expect(statusOf(panel).getAttribute("role")).toBeNull();
    }
  });

  it("returns the same note element for a panel on every call", () => {
    const { notes } = make();
    const note = notes.element("tags");
    expect(notes.element("tags")).toBe(note);
    expect(asFake(note).id).toBe("settings-ini-tags");
    expect(asFake(note).className).toBe("settings-ini-note");
  });

  it("lists linked settings and console enhancements in table order per panel", () => {
    const { notes, linkedOf } = make();
    notes.showPull(pull({ links }));

    expect(linkedOf("appearance").textContent).toBe(
      en.iniSettingsLinked(
        list("en", [
          settingLabel("en", "theme"),
          settingLabel("en", "locale"),
          consoleEnhancementLabel("en", "headerTint"),
        ]),
      ),
    );
    expect(linkedOf("appearance").textContent).toBe(
      "Linked to [sws-settings] in the manual configuration: Appearance, Language, and Tint the header with the profile's color. Changing them here also updates the manual configuration.",
    );
    expect(linkedOf("appearance").hidden).toBe(false);
  });

  it("shows only the session items that are linked, never another panel's", () => {
    const { notes, linkedOf } = make();
    notes.showPull(pull({ links }));

    expect(linkedOf("session").textContent).toBe(
      en.iniSettingsLinked(settingLabel("en", "sameAccountSwitching")),
    );
    expect(linkedOf("session").textContent).not.toContain(
      consoleEnhancementLabel("en", "headerTint"),
    );
  });

  it("hides the providers and manual lines and shows the tag rules line", () => {
    const { notes, linkedOf } = make();
    notes.showPull(pull({ links }));

    expect(linkedOf("providers").hidden).toBe(true);
    expect(linkedOf("providers").textContent).toBe("");
    expect(linkedOf("manual").hidden).toBe(true);
    expect(linkedOf("manual").textContent).toBe("");
    expect(linkedOf("tags").hidden).toBe(false);
    expect(linkedOf("tags").textContent).toBe(
      "Linked to [sws-tag] sections in the manual configuration: prod and dev. Changing or deleting these rules here also updates the manual configuration.",
    );
    expect(linkedOf("tags").textContent).toBe(
      en.iniTagRulesLinked(list("en", ["prod", "dev"])),
    );
  });

  it("hides every linked line when the links are null, and again after a null pull", () => {
    const { notes, linkedOf } = make();
    notes.showPull(pull({ links }));
    expect(linkedOf("tags").hidden).toBe(false);

    notes.showPull(pull({ links: null }));
    for (const panel of PANELS) {
      expect(linkedOf(panel).hidden).toBe(true);
      expect(linkedOf(panel).textContent).toBe("");
    }
  });

  it("states a pull that updated items with a status role and no alert", () => {
    const { notes, statusOf } = make();
    notes.showPull(pull({ updated: 2 }));

    expect(statusOf("manual").textContent).toBe(
      "Updated 2 tag rule(s) or setting(s) from the manual configuration.",
    );
    expect(statusOf("manual").getAttribute("role")).toBe("status");
  });

  it("joins a pull's parts in order and alerts when there are problems", () => {
    const { notes, statusOf } = make();
    notes.showPull(
      pull({
        updated: 2,
        full: 3,
        problems: [
          { section: "sws-settings", key: "colour" },
          { section: "sws-tag Prod", key: null },
        ],
      }),
    );

    expect(statusOf("manual").textContent).toBe(
      [
        en.iniSettingsUpdated(2),
        en.iniTagRulesFull(3, 32),
        en.iniSettingsProblem("[sws-settings] colour"),
        en.iniSettingsProblem("[sws-tag Prod]"),
      ].join(" "),
    );
    expect(statusOf("manual").getAttribute("role")).toBe("alert");
  });

  it("alerts a failed pull and clears the status and role after a clean pull", () => {
    const { notes, statusOf } = make();
    notes.showPull(pull({ failed: true }));
    expect(statusOf("manual").textContent).toBe("The operation failed.");
    expect(statusOf("manual").getAttribute("role")).toBe("alert");

    notes.showPull(pull({}));
    expect(statusOf("manual").textContent).toBe("");
    expect(statusOf("manual").getAttribute("role")).toBeNull();

    notes.showPull(pull({ updated: 1 }));
    expect(statusOf("manual").getAttribute("role")).toBe("status");
  });

  it("writes a refused change only to the panels the patch touches", () => {
    const { notes, statusOf } = make();
    notes.showChange({ theme: "dark" }, failure("refused", "sws-settings"));

    expect(statusOf("appearance").textContent).toBe(
      "This change cannot be written to [sws-settings] in the manual configuration, so nothing was saved.",
    );
    expect(statusOf("appearance").getAttribute("role")).toBe("alert");
    for (const panel of ["session", "providers", "tags", "manual"] as const) {
      expect(statusOf(panel).textContent).toBe("");
      expect(statusOf(panel).getAttribute("role")).toBeNull();
    }
  });

  it("states a change that saved but did not reach the manual configuration", () => {
    const { notes, statusOf } = make();
    notes.showChange({ tagRules: [] }, failure("ini-failed", "sws-tag prod"));

    expect(statusOf("tags").textContent).toBe(
      "The change was saved, but [sws-tag prod] in the manual configuration could not be updated.",
    );
    expect(statusOf("tags").getAttribute("role")).toBe("alert");
  });

  it("clears only the touched panels after a successful save", () => {
    const { notes, statusOf } = make();
    notes.showChange({ theme: "dark" }, failure("refused", "sws-settings"));
    notes.showChange(
      { renewBeforeMinutes: 5 },
      failure("refused", "sws-settings"),
    );
    notes.showChange({ tagRules: [] }, failure("ini-failed", "sws-tag prod"));

    notes.showChange({ theme: "dark", renewBeforeMinutes: 5 }, null);

    expect(statusOf("appearance").textContent).toBe("");
    expect(statusOf("appearance").getAttribute("role")).toBeNull();
    expect(statusOf("session").textContent).toBe("");
    expect(statusOf("session").getAttribute("role")).toBeNull();
    expect(statusOf("tags").textContent).toBe(
      en.iniSettingsWriteBackFailed("sws-tag prod"),
    );
    expect(statusOf("tags").getAttribute("role")).toBe("alert");
  });

  it("ignores keys that belong to no panel", () => {
    const { notes, statusOf } = make();
    const { effectiveColumns, profileOrder, schemaVersion } =
      DEFAULT_UI_SETTINGS;
    notes.showChange(
      { effectiveColumns, profileOrder, schemaVersion },
      failure("refused", "sws-settings"),
    );

    for (const panel of PANELS) {
      expect(statusOf(panel).textContent).toBe("");
      expect(statusOf(panel).getAttribute("role")).toBeNull();
    }
  });

  it("switches a status role between alert and status", () => {
    const { notes, statusOf } = make();
    notes.showPull(pull({ failed: true }));
    expect(statusOf("manual").getAttribute("role")).toBe("alert");

    notes.showPull(pull({ updated: 1 }));
    expect(statusOf("manual").getAttribute("role")).toBe("status");
  });

  it("re-renders linked lines and statuses in the new language on setLocale", () => {
    const { notes, linkedOf, statusOf } = make();
    notes.showPull(pull({ links, failed: true }));
    notes.showChange({ theme: "dark" }, failure("refused", "sws-settings"));

    notes.setLocale("ja");

    expect(linkedOf("appearance").textContent).toBe(
      ja.iniSettingsLinked(
        list("ja", [
          settingLabel("ja", "theme"),
          settingLabel("ja", "locale"),
          consoleEnhancementLabel("ja", "headerTint"),
        ]),
      ),
    );
    expect(linkedOf("tags").textContent).toBe(
      ja.iniTagRulesLinked(list("ja", ["prod", "dev"])),
    );
    expect(statusOf("appearance").textContent).toBe(
      ja.iniSettingsWriteBackRefused("sws-settings"),
    );
    expect(statusOf("appearance").getAttribute("role")).toBe("alert");
    expect(statusOf("manual").textContent).toBe(ja.failure);
    expect(statusOf("manual").getAttribute("role")).toBe("alert");
    expect(statusOf("session").textContent).toBe("");
    expect(statusOf("session").getAttribute("role")).toBeNull();
  });
});
