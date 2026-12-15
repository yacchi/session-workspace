import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { organizationCopy } from "../src/application/organization-copy";
import { providerCopy } from "../src/application/provider-ui";
import {
  consoleEnhancementLabel,
  onOffText,
  settingLabel,
  settingValueText,
  tagRuleText,
} from "../src/application/setting-item-text";
import { createSettingsImportSection } from "../src/application/settings-import-section";
import { parseIni } from "../src/domain/ini";
import type { Locale } from "../src/domain/locale";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../src/domain/organization-record";
import type { SettingsImportPatch } from "../src/domain/settings-import";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  type UiSettings,
} from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");
const org = organizationCopy("en");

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

const byClass = (root: FakeElement, name: string): FakeElement[] =>
  walk(root).filter((node) => node.className.split(/\s+/).includes(name));

const byTag = (root: FakeElement, tag: string): FakeElement[] =>
  walk(root).filter((node) => node.tagName === tag);

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

const ini = (text: string) =>
  parseIni("[profile p]\nregion = us-east-1\n\n" + text, "tolerant");

const block = (root: FakeElement): FakeElement =>
  byClass(root, "settings-import-block")[0];

const harness = (
  overrides: Partial<{
    locale: Locale;
    write: (patch: SettingsImportPatch) => Promise<boolean>;
    onImported: () => Promise<void>;
  }> = {},
) => {
  const state = {
    settings: DEFAULT_UI_SETTINGS as UiSettings,
    reads: 0,
    writes: [] as SettingsImportPatch[],
    imported: 0,
  };
  const section = createSettingsImportSection({
    locale: "en",
    readSettings: async () => {
      state.reads += 1;
      return state.settings;
    },
    write: async (patch) => {
      state.writes.push(patch);
      state.settings = { ...state.settings, ...patch };
      return true;
    },
    onImported: async () => {
      state.imported += 1;
    },
    ...overrides,
  });
  return { section, root: asFake(section.element), state };
};

const withMarks = (marks: Partial<OrganizationMarks>): OrganizationMarks => ({
  ...NO_ORGANIZATION_MARKS,
  ...marks,
});

const TAB_GROUPING_ON = {
  ...DEFAULT_UI_SETTINGS.consoleEnhancements,
  tabGrouping: true,
};

describe("settings import section", () => {
  beforeEach(() => {
    installFakeDocument();
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("reads nothing at creation and stays hidden", async () => {
    const { section, root, state } = harness();
    await settle();
    expect(state.reads).toBe(0);
    expect(block(root).hidden).toBe(true);
    expect(byId(root, "settings-import-status").textContent).toBe("");
    expect(byId(root, "settings-import-status").getAttribute("aria-live")).toBe(
      "polite",
    );
    expect(section.element).toBe(root);
  });

  it("lists a console enhancement change and offers the import", async () => {
    const { section, root } = harness();
    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    await settle();

    const items = byTag(root, "li");
    expect(items.map((item) => item.textContent)).toEqual([
      copy.settingsImportChange(
        consoleEnhancementLabel("en", "tabGrouping"),
        onOffText("en", false),
        onOffText("en", true),
      ),
    ]);
    expect(byId(root, "settings-import-action").textContent).toBe(
      copy.settingsImportAction,
    );
    expect(byId(root, "settings-import-action").type).toBe("button");
  });

  it("lists a tag rule with the not-set text when it is new", async () => {
    const { section, root } = harness();
    section.setManualConfiguration(
      ini("[sws-tag prod]\nlisted = search\npriority = 5"),
    );
    await settle();

    expect(byTag(root, "li").map((item) => item.textContent)).toEqual([
      copy.settingsImportChange(
        "prod",
        copy.settingsImportNone,
        tagRuleText("en", { tag: "prod", listed: "search", priority: 5 }),
      ),
    ]);
  });

  it("marks an administered setting and offers no import for it", async () => {
    const { section, root } = harness();
    section.setAdministered(withMarks({ settings: new Set(["theme"]) }));
    section.setManualConfiguration(ini("[sws-settings]\ntheme = dark"));
    await settle();

    const [item] = byTag(root, "li");
    expect(item.textContent).toBe(
      copy.settingsImportChange(
        settingLabel("en", "theme"),
        settingValueText("en", "theme", DEFAULT_UI_SETTINGS.theme),
        settingValueText("en", "theme", "dark"),
      ),
    );
    expect(item.children.map((child) => child.textContent)).toEqual([
      org.administered,
    ]);
    expect(
      walk(root).some((node) => node.id === "settings-import-action"),
    ).toBe(false);
  });

  it("says how many changes did not fit and offers no import", async () => {
    const { section, root, state } = harness();
    state.settings = {
      ...DEFAULT_UI_SETTINGS,
      tagRules: Array.from({ length: MAX_TAG_RULES }, (_, index) => ({
        tag: `tag-${index}`,
        listed: "always" as const,
      })),
    };
    section.setManualConfiguration(ini("[sws-tag newtag]\nlisted = always"));
    await settle();

    expect(byTag(root, "p").map((node) => node.textContent)).toContain(
      org.skipped(1),
    );
    expect(
      walk(root).some((node) => node.id === "settings-import-action"),
    ).toBe(false);
  });

  it("shows one line per problem and no import when only problems remain", async () => {
    const { section, root } = harness();
    section.setManualConfiguration(
      ini(
        "[sws-settings]\nunknown_key = 1\n[sws-tag prod]\nlisted = sometimes",
      ),
    );
    await settle();

    expect(
      byClass(root, "field-error").map((node) => node.textContent),
    ).toEqual([
      copy.settingsImportProblem("[sws-settings] unknown_key"),
      copy.settingsImportProblem("[sws-tag prod] listed"),
    ]);
    expect(byTag(root, "li")).toHaveLength(0);
    expect(
      walk(root).some((node) => node.id === "settings-import-action"),
    ).toBe(false);
  });

  it("stays hidden for a manual configuration with only a profile", async () => {
    const { section, root } = harness();
    section.setManualConfiguration(ini(""));
    await settle();

    expect(block(root).hidden).toBe(true);
    expect(byTag(root, "li")).toHaveLength(0);
  });

  it("imports on click, planning again from a fresh read", async () => {
    const { section, root, state } = harness();
    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true\ntheme = dark"),
    );
    await settle();
    state.settings = { ...DEFAULT_UI_SETTINGS, theme: "dark" };

    byId(root, "settings-import-action").dispatch("click");
    await settle();

    expect(state.writes).toEqual([{ consoleEnhancements: TAB_GROUPING_ON }]);
  });

  it("writes nothing when the fresh read already matches", async () => {
    const { section, root, state } = harness();
    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    await settle();
    state.settings = {
      ...DEFAULT_UI_SETTINGS,
      consoleEnhancements: TAB_GROUPING_ON,
    };

    byId(root, "settings-import-action").dispatch("click");
    await settle();

    expect(state.writes).toEqual([]);
    expect(byId(root, "settings-import-status").textContent).toBe("");
  });

  it("reports success, calls onImported once and hides the block after the refresh", async () => {
    const { section, root, state } = harness();
    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    await settle();

    byId(root, "settings-import-action").dispatch("click");
    await settle();

    const status = byId(root, "settings-import-status");
    expect(state.writes).toHaveLength(1);
    expect(state.imported).toBe(1);
    expect(status.textContent).toBe(copy.success);
    expect(status.getAttribute("role")).toBe("status");
    expect(block(root).hidden).toBe(true);
  });

  it.each([
    ["a false result", async () => false],
    [
      "a rejection",
      async () => {
        throw new Error("write failed");
      },
    ],
  ])("reports failure for %s without calling onImported", async (_, write) => {
    const { section, root, state } = harness({ write });
    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    await settle();

    byId(root, "settings-import-action").dispatch("click");
    await settle();

    const status = byId(root, "settings-import-status");
    expect(status.textContent).toBe(copy.failure);
    expect(status.getAttribute("role")).toBe("alert");
    expect(state.imported).toBe(0);
  });

  it("discards an older refresh that settles after a newer one", async () => {
    const resolvers: Array<(settings: UiSettings) => void> = [];
    const section = createSettingsImportSection({
      locale: "en",
      readSettings: () =>
        new Promise<UiSettings>((resolve) => {
          resolvers.push(resolve);
        }),
      write: async () => true,
      onImported: async () => undefined,
    });
    const root = asFake(section.element);

    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    section.setManualConfiguration(ini("[sws-tag prod]\nlisted = search"));
    resolvers[1](DEFAULT_UI_SETTINGS);
    await settle();
    resolvers[0](DEFAULT_UI_SETTINGS);
    await settle();

    expect(byTag(root, "li").map((item) => item.textContent)).toEqual([
      copy.settingsImportChange(
        "prod",
        copy.settingsImportNone,
        tagRuleText("en", { tag: "prod", listed: "search" }),
      ),
    ]);
  });

  it("hides the block with no manual configuration or after a rejected read", async () => {
    const { section, root, state } = harness();
    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    await settle();
    expect(block(root).hidden).toBe(false);

    section.setManualConfiguration(null);
    await settle();
    expect(block(root).hidden).toBe(true);
    const readsBefore = state.reads;

    const failing = createSettingsImportSection({
      locale: "en",
      readSettings: async () => {
        throw new Error("storage unavailable");
      },
      write: async () => true,
      onImported: async () => undefined,
    });
    const failingRoot = asFake(failing.element);
    failing.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    await settle();
    expect(block(failingRoot).hidden).toBe(true);
    expect(readsBefore).toBe(1);
  });

  it("changes language without reading again and writes nothing for setters", async () => {
    const { section, root, state } = harness();
    section.setManualConfiguration(
      ini("[sws-settings]\nconsole_tab_grouping = true"),
    );
    section.setAdministered(NO_ORGANIZATION_MARKS);
    await settle();
    const reads = state.reads;

    section.setLocale("ja");

    expect(state.reads).toBe(reads);
    expect(state.writes).toEqual([]);
    expect(byTag(root, "h3")[0].textContent).toBe(
      providerCopy("ja").settingsImportTitle,
    );
  });
});
