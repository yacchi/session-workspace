import { describe, expect, it } from "vitest";

import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "../src/domain/console-enhancements";
import { parseIni } from "../src/domain/ini";
import { readSettingsIni, tagRulesIni } from "../src/domain/settings-ini";
import { fillSettingsIni } from "../src/domain/settings-ini-write-back";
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

const configText = (settings: UiSettings): string => {
  const fill = fillSettingsIni(PROFILE, settings);
  if (!fill.ok) throw new Error(`fill failed: ${fill.section} ${fill.reason}`);
  return fill.text ?? PROFILE;
};

const roundTrip = (settings: UiSettings) =>
  readSettingsIni(parseIni(configText(settings)));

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

describe("readSettingsIni settings section", () => {
  it("reads valid items, booleans case-insensitively and defaults included, and ignores the retired keys", () => {
    const result = read(
      "[sws-settings]\nlocale = ja\nlifecycle_automation_enabled = FALSE\nconsole_tab_grouping = True\ntheme = system\nauto_refresh_interval_minutes = 15\nrenewal_notice_seconds = 8\nconsole_renewal_notice = true\n",
    );
    expect(result).toStrictEqual({
      settings: {
        locale: "ja",
        lifecycleAutomationEnabled: false,
        theme: "system",
      },
      consoleEnhancements: { tabGrouping: true },
      tagRules: [],
      problems: [],
      linked: {
        tags: [],
        settings: ["lifecycleAutomationEnabled", "locale", "theme"],
        consoleEnhancements: ["tabGrouping"],
      },
    });
  });

  it("keeps the other items when one value fails", () => {
    expect(read("[sws-settings]\ntheme = purple\nlocale = ja\n")).toStrictEqual(
      {
        settings: { locale: "ja" },
        consoleEnhancements: {},
        tagRules: [],
        problems: [{ section: "sws-settings", key: "theme" }],
        linked: {
          tags: [],
          settings: ["locale", "theme"],
          consoleEnhancements: [],
        },
      },
    );
  });

  it("links a key whose value is invalid", () => {
    expect(
      read("[sws-settings]\ntheme = purple\nconsole_tab_grouping = yes\n")
        .linked,
    ).toStrictEqual({
      tags: [],
      settings: ["theme"],
      consoleEnhancements: ["tabGrouping"],
    });
  });

  it("reads prefer_tag_color case-insensitively and reports a non-boolean value", () => {
    expect(
      read("[sws-settings]\nprefer_tag_color = TRUE\n").settings,
    ).toStrictEqual({
      preferTagColor: true,
    });
    expect(read("[sws-settings]\nprefer_tag_color = maybe\n")).toStrictEqual({
      settings: {},
      consoleEnhancements: {},
      tagRules: [],
      problems: [{ section: "sws-settings", key: "prefer_tag_color" }],
      linked: {
        tags: [],
        settings: ["preferTagColor"],
        consoleEnhancements: [],
      },
    });
  });

  it("links nothing for an unknown key or a subsection", () => {
    expect(
      read(
        "[sws-settings]\nschema_version = 1\nconsole_tint = true\nconsole =\n    tint = true\n",
      ).linked,
    ).toStrictEqual({ tags: [], settings: [], consoleEnhancements: [] });
  });

  it("links nothing without a settings section", () => {
    expect(read("").linked).toStrictEqual({
      tags: [],
      settings: [],
      consoleEnhancements: [],
    });
  });

  it("unions the keys of repeated settings sections", () => {
    expect(
      read(
        "[sws-settings]\ntheme = dark\n\n[sws-settings]\nlocale = ja\nconsole_header_tint = false\n",
      ).linked,
    ).toStrictEqual({
      tags: [],
      settings: ["locale", "theme"],
      consoleEnhancements: ["headerTint"],
    });
  });

  it("lists linked keys in constant order, not INI order", () => {
    expect(
      read(
        "[sws-settings]\nprovider_cache_max_age_minutes = 30\nlocale = ja\nconsole_resume_prompt = true\nconsole_header_tint = false\n",
      ).linked,
    ).toStrictEqual({
      tags: [],
      settings: ["locale", "providerCacheMaxAgeMinutes"],
      consoleEnhancements: ["headerTint", "resumePrompt"],
    });
  });

  it.each([
    "provider_cache_max_age_minutes = 9",
    "provider_cache_max_age_minutes = 1441",
    "provider_cache_max_age_minutes = 30.5",
    "provider_cache_max_age_minutes = never",
    "lifecycle_automation_enabled = 0",
    "locale = PT-BR",
    "same_account_entry = Add",
    "profile_order = Name",
    "profile_order = recent",
    "effective_columns = display,target",
    "effective_columns = profile,owner",
    "effective_columns = profile,profile",
    "effective_columns = ,",
    "effective_columns = profile,,uses",
    "effective_columns = uses,",
    "schema_version = 1",
    "console_tint = true",
    "console_tab_grouping = yes",
    "aws_projects = yes",
  ])("reports %s as a problem on its key", (line) => {
    const key = line.split(" = ")[0];
    expect(read("[sws-settings]\n" + line + "\n").problems).toStrictEqual([
      { section: "sws-settings", key },
    ]);
  });

  it("reads effective_columns with a trailing comma and spaces around the names", () => {
    const got = read(
      "[sws-settings]\neffective_columns =  profile , uses ,  \n",
    );
    expect(got.problems).toStrictEqual([]);
    expect(got.settings.effectiveColumns).toStrictEqual(["profile", "uses"]);
  });

  it("accepts the retired renew column and the retired renew margin, without reading either", () => {
    const got = read(
      "[sws-settings]\neffective_columns = profile,renew,uses\nrenew_before_minutes = 99\ntheme = dark\n",
    );
    expect(got.problems).toStrictEqual([]);
    expect(got.settings.effectiveColumns).toStrictEqual(["profile", "uses"]);
    expect(got.settings).not.toHaveProperty("renewBeforeMinutes");
    expect(got.linked.settings).toStrictEqual(["theme", "effectiveColumns"]);
  });

  it("reads effective_columns in the order written", () => {
    const got = read(
      "[sws-settings]\neffective_columns = uses, profile,account\n",
    );
    expect(got.problems).toStrictEqual([]);
    expect(got.settings.effectiveColumns).toStrictEqual([
      "uses",
      "profile",
      "account",
    ]);
  });

  it.each([
    ["10", 10],
    ["1440", 1440],
    ["manual", "manual"],
    ["Manual", "manual"],
  ])("reads provider_cache_max_age_minutes = %s", (raw, value) => {
    const got = read(
      `[sws-settings]\nprovider_cache_max_age_minutes = ${raw}\n`,
    );
    expect(got.problems).toStrictEqual([]);
    expect(got.settings.providerCacheMaxAgeMinutes).toBe(value);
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
      linked: { tags: ["prod"], settings: [], consoleEnhancements: [] },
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
      linked: { tags: ["prod"], settings: [], consoleEnhancements: [] },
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
      linked: { tags: ["prod"], settings: [], consoleEnhancements: [] },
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
      linked: { tags: ["prod"], settings: [], consoleEnhancements: [] },
    });
  });

  it("reports an invalid tag name with no key", () => {
    expect(read("[sws-tag -bad]\nlisted = always\n").problems).toStrictEqual([
      { section: "sws-tag -bad", key: null },
    ]);
  });

  it("links a tag once by its lowercased name", () => {
    expect(
      read("[sws-tag Prod]\nlisted = always\n\n[sws-tag prod]\n").linked,
    ).toStrictEqual({ tags: ["prod"], settings: [], consoleEnhancements: [] });
  });

  it("links a tag whose keys cannot be read", () => {
    const result = read("[sws-tag prod]\nowner = me\n");
    expect(result.tagRules).toStrictEqual([]);
    expect(result.linked.tags).toStrictEqual(["prod"]);
  });

  it("links tags in section order and links no invalid tag name", () => {
    expect(
      read("[sws-tag b]\nlisted = search\n\n[sws-tag -bad]\n\n[sws-tag a]\n")
        .linked.tags,
    ).toStrictEqual(["b", "a"]);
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
      "same account switching",
      { sameAccountSwitching: false },
      { sameAccountSwitching: false },
    ],
    [
      "same account entry",
      { sameAccountEntry: "replace" },
      { sameAccountEntry: "replace" },
    ],
    [
      "provider cache max age",
      { providerCacheMaxAgeMinutes: 90 },
      { providerCacheMaxAgeMinutes: 90 },
    ],
  ])("keeps %s", (_, overrides, expectedSettings) => {
    const settings = withSettings(overrides);
    expect(roundTrip(settings)).toStrictEqual({
      settings: expectedSettings,
      consoleEnhancements: {},
      tagRules: settings.tagRules,
      problems: [],
      linked: {
        tags: settings.tagRules.map((rule) => rule.tag),
        settings: Object.keys(expectedSettings),
        consoleEnhancements: [],
      },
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
        linked: { tags: [], settings: [], consoleEnhancements: [name] },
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
      sameAccountSwitching: false,
      sameAccountEntry: "replace",
      providerCacheMaxAgeMinutes: 90,
      preferTagColor: true,
      consoleEnhancements: flipped,
      tagRules,
    });
    expect(roundTrip(settings)).toStrictEqual({
      settings: {
        lifecycleAutomationEnabled: false,
        locale: "pt-BR",
        theme: "dark",
        sameAccountSwitching: false,
        sameAccountEntry: "replace",
        providerCacheMaxAgeMinutes: 90,
        preferTagColor: true,
      },
      consoleEnhancements: flipped,
      tagRules,
      problems: [],
      linked: {
        tags: tagRules.map((rule) => rule.tag),
        settings: [
          "lifecycleAutomationEnabled",
          "locale",
          "theme",
          "sameAccountSwitching",
          "sameAccountEntry",
          "preferTagColor",
          "providerCacheMaxAgeMinutes",
        ],
        consoleEnhancements: [...CONSOLE_ENHANCEMENTS],
      },
    });
  });
});
