import { describe, expect, it } from "vitest";

import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "../src/domain/console-enhancements";
import { parseIni } from "../src/domain/ini";
import {
  readSettingsIni,
  tagRulesIni,
  uiSettingsIni,
} from "../src/domain/settings-ini";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const PROFILE = "[profile example]\nregion = us-east-1\n\n";

const read = (text: string) => readSettingsIni(parseIni(PROFILE + text));

const withSettings = (overrides: Partial<UiSettings>): UiSettings => ({
  ...DEFAULT_UI_SETTINGS,
  ...overrides,
});

const roundTrip = (settings: UiSettings) =>
  readSettingsIni(parseIni(PROFILE + "\n" + uiSettingsIni(settings)));

describe("tagRulesIni", () => {
  it("writes no text for no rules", () => {
    expect(tagRulesIni([])).toBe("");
  });

  it("writes each rule with only the fields it has", () => {
    expect(
      tagRulesIni([
        { tag: "prod", listed: "always", color: "#cc0000", priority: -5 },
        { tag: "dev", listed: "search" },
      ]),
    ).toBe(
      "[sws-tag prod]\nlisted = always\ncolor = #cc0000\npriority = -5\n\n[sws-tag dev]\nlisted = search\n",
    );
  });
});

describe("uiSettingsIni", () => {
  it("writes no text when nothing differs from the defaults", () => {
    expect(uiSettingsIni(DEFAULT_UI_SETTINGS)).toBe("");
  });

  it("leaves out settings that are not shared", () => {
    expect(
      uiSettingsIni(
        withSettings({
          effectiveColumns: ["profile"],
        }),
      ),
    ).toBe("");
  });

  it("writes the differing items in order, then the tag sections", () => {
    expect(
      uiSettingsIni(
        withSettings({
          theme: "dark",
          locale: "pt-BR",
          consoleEnhancements: {
            ...DEFAULT_CONSOLE_ENHANCEMENTS,
            tabGrouping: true,
            headerTint: false,
          },
          tagRules: [{ tag: "dev", listed: "search" }],
        }),
      ),
    ).toBe(
      "[sws-settings]\nlocale = pt-BR\ntheme = dark\nconsole_header_tint = false\nconsole_tab_grouping = true\n\n[sws-tag dev]\nlisted = search\n",
    );
  });
});

describe("readSettingsIni settings section", () => {
  it("reads valid items, booleans case-insensitively and defaults included", () => {
    const result = read(
      "[sws-settings]\nlocale = ja\nlifecycle_automation_enabled = FALSE\nconsole_tab_grouping = True\ntheme = system\nauto_refresh_interval_minutes = 15\n",
    );
    expect(result).toStrictEqual({
      settings: {
        locale: "ja",
        lifecycleAutomationEnabled: false,
        theme: "system",
        autoRefreshIntervalMinutes: 15,
      },
      consoleEnhancements: { tabGrouping: true },
      tagRules: [],
      problems: [],
    });
  });

  it("keeps the other items when one value fails", () => {
    expect(read("[sws-settings]\ntheme = purple\nlocale = ja\n")).toStrictEqual(
      {
        settings: { locale: "ja" },
        consoleEnhancements: {},
        tagRules: [],
        problems: [{ section: "sws-settings", key: "theme" }],
      },
    );
  });

  it.each([
    "renew_before_minutes = 0",
    "renew_before_minutes = 1.5",
    "renewal_notice_seconds = 61",
    "auto_refresh_interval_minutes = 30",
    "lifecycle_automation_enabled = 0",
    "locale = PT-BR",
    "same_account_entry = Add",
    "profile_order = name",
    "effective_columns = profile",
    "schema_version = 1",
    "console_tint = true",
    "console_tab_grouping = yes",
  ])("reports %s as a problem on its key", (line) => {
    const key = line.split(" = ")[0];
    expect(read("[sws-settings]\n" + line + "\n").problems).toStrictEqual([
      { section: "sws-settings", key },
    ]);
  });

  it("reports a subsection as a problem on its key", () => {
    expect(
      read("[sws-settings]\nconsole =\n    tint = true\n").problems,
    ).toStrictEqual([{ section: "sws-settings", key: "console" }]);
  });
});

describe("readSettingsIni tag sections", () => {
  it("lowercases the tag and color and defaults listed to always", () => {
    expect(read("[sws-tag Prod]\ncolor = #AABBCC\n")).toStrictEqual({
      settings: {},
      consoleEnhancements: {},
      tagRules: [{ tag: "prod", listed: "always", color: "#aabbcc" }],
      problems: [],
    });
  });

  it("drops a section whose tag was already kept, with one problem", () => {
    expect(
      read(
        "[sws-tag prod]\nlisted = search\n\n[sws-tag Prod]\ncolor = #aabbcc\n",
      ),
    ).toStrictEqual({
      settings: {},
      consoleEnhancements: {},
      tagRules: [{ tag: "prod", listed: "search" }],
      problems: [{ section: "sws-tag Prod", key: null }],
    });
  });

  it("reports one problem on the first failing key and keeps no rule", () => {
    expect(
      read("[sws-tag prod]\nlisted = sometimes\npriority = x\n"),
    ).toStrictEqual({
      settings: {},
      consoleEnhancements: {},
      tagRules: [],
      problems: [{ section: "sws-tag prod", key: "listed" }],
    });
  });

  it.each([
    ["priority = +5", "priority"],
    ["priority = 1000001", "priority"],
    ["owner = me", "owner"],
    ["color = red", "color"],
  ])("reports %s on key %s", (line, key) => {
    expect(read("[sws-tag prod]\n" + line + "\n")).toStrictEqual({
      settings: {},
      consoleEnhancements: {},
      tagRules: [],
      problems: [{ section: "sws-tag prod", key }],
    });
  });

  it("reports an invalid tag name with no key", () => {
    expect(read("[sws-tag -bad]\nlisted = always\n").problems).toStrictEqual([
      { section: "sws-tag -bad", key: null },
    ]);
  });

  it("keeps rules in INI order without a count limit", () => {
    const sections = Array.from(
      { length: 33 },
      (_, index) => `[sws-tag t${index}]\nlisted = search\n`,
    ).join("\n");
    const result = read(sections);
    expect(result.problems).toStrictEqual([]);
    expect(result.tagRules).toHaveLength(33);
    expect(result.tagRules.map((rule) => rule.tag)).toStrictEqual(
      Array.from({ length: 33 }, (_, index) => `t${index}`),
    );
  });
});

describe("settings ini round trip", () => {
  const tagRules: TagRule[] = [
    { tag: "prod", listed: "always", color: "#cc0000", priority: -5 },
    { tag: "search-only", listed: "search" },
    { tag: "bare", listed: "always" },
  ];

  it.each<[string, Partial<UiSettings>, Record<string, unknown>]>([
    ["defaults", {}, {}],
    [
      "lifecycle",
      { lifecycleAutomationEnabled: false },
      { lifecycleAutomationEnabled: false },
    ],
    ["locale", { locale: "pt-BR" }, { locale: "pt-BR" }],
    ["theme", { theme: "dark" }, { theme: "dark" }],
    [
      "auto refresh",
      { autoRefreshIntervalMinutes: 1440 },
      { autoRefreshIntervalMinutes: 1440 },
    ],
    [
      "renewal notice",
      { renewalNoticeSeconds: 0 },
      { renewalNoticeSeconds: 0 },
    ],
    [
      "same account switching",
      { sameAccountSwitching: false },
      { sameAccountSwitching: false },
    ],
    [
      "same account entry",
      { sameAccountEntry: "replace" },
      { sameAccountEntry: "replace" },
    ],
    ["renew before", { renewBeforeMinutes: 60 }, { renewBeforeMinutes: 60 }],
  ])("keeps %s", (_, overrides, expectedSettings) => {
    const settings = withSettings(overrides);
    expect(roundTrip(settings)).toStrictEqual({
      settings: expectedSettings,
      consoleEnhancements: {},
      tagRules: settings.tagRules,
      problems: [],
    });
  });

  it.each(CONSOLE_ENHANCEMENTS.map((name) => [name] as const))(
    "keeps the %s console flag flipped alone",
    (name: ConsoleEnhancement) => {
      const flipped = !DEFAULT_CONSOLE_ENHANCEMENTS[name];
      const settings = withSettings({
        consoleEnhancements: {
          ...DEFAULT_CONSOLE_ENHANCEMENTS,
          [name]: flipped,
        },
      });
      expect(roundTrip(settings)).toStrictEqual({
        settings: {},
        consoleEnhancements: { [name]: flipped },
        tagRules: [],
        problems: [],
      });
    },
  );

  it("keeps every item and the tag rules together", () => {
    const flipped = Object.fromEntries(
      CONSOLE_ENHANCEMENTS.map((name) => [
        name,
        !DEFAULT_CONSOLE_ENHANCEMENTS[name],
      ]),
    ) as UiSettings["consoleEnhancements"];
    const settings = withSettings({
      lifecycleAutomationEnabled: false,
      locale: "pt-BR",
      theme: "dark",
      autoRefreshIntervalMinutes: 1440,
      renewalNoticeSeconds: 0,
      sameAccountSwitching: false,
      sameAccountEntry: "replace",
      renewBeforeMinutes: 60,
      consoleEnhancements: flipped,
      tagRules,
    });
    expect(roundTrip(settings)).toStrictEqual({
      settings: {
        lifecycleAutomationEnabled: false,
        locale: "pt-BR",
        theme: "dark",
        autoRefreshIntervalMinutes: 1440,
        renewalNoticeSeconds: 0,
        sameAccountSwitching: false,
        sameAccountEntry: "replace",
        renewBeforeMinutes: 60,
      },
      consoleEnhancements: flipped,
      tagRules,
      problems: [],
    });
  });
});
