import { describe, expect, it } from "vitest";

import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "../src/domain/console-enhancements";
import { parseIni } from "../src/domain/ini";
import {
  ORGANIZATION_SETTING_KEYS,
  type OrganizationSettingKey,
  type OrganizationStrength,
} from "../src/domain/organization-document";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../src/domain/organization-record";
import { pullSettingsFromIni } from "../src/domain/settings-ini-pull";
import {
  readSettingsIni,
  type SettingsIniRead,
} from "../src/domain/settings-ini";
import { fillSettingsIni } from "../src/domain/settings-ini-write-back";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  validateUiSettings,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const PROFILE = "[profile example]\nregion = us-east-1\n";

const configText = (settings: UiSettings): string => {
  const fill = fillSettingsIni(PROFILE, settings);
  if (!fill.ok) throw new Error(`fill failed: ${fill.section} ${fill.reason}`);
  return fill.text ?? PROFILE;
};

const settingsOf = (overrides: Partial<UiSettings>): UiSettings => ({
  ...DEFAULT_UI_SETTINGS,
  ...overrides,
});

const readOf = (overrides: Partial<SettingsIniRead>): SettingsIniRead => ({
  settings: {},
  consoleEnhancements: {},
  tagRules: [],
  problems: [],
  linked: { tags: [], settings: [], consoleEnhancements: [] },
  ...overrides,
});

const marksOf = (overrides: {
  settings?: OrganizationSettingKey[];
  consoleEnhancements?: ConsoleEnhancement[];
  tagRules?: [string, OrganizationStrength][];
}): OrganizationMarks => ({
  ...NO_ORGANIZATION_MARKS,
  settings: new Set<OrganizationSettingKey>(overrides.settings ?? []),
  consoleEnhancements: new Set<ConsoleEnhancement>(
    overrides.consoleEnhancements ?? [],
  ),
  tagRules: new Map<string, OrganizationStrength>(overrides.tagRules ?? []),
});

const tagsOf = (count: number): TagRule[] =>
  Array.from({ length: count }, (_, index) => ({
    tag: `t${index}`,
    listed: "always",
  }));

describe("pullSettingsFromIni", () => {
  it("counts a changed setting and pulls it into the patch", () => {
    const pull = pullSettingsFromIni(
      readOf({ settings: { theme: "dark", locale: "system" } }),
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(pull).toEqual({ patch: { theme: "dark" }, updated: 1, full: 0 });
  });

  it("skips a setting the organization fixes and leaves the patch empty", () => {
    const pull = pullSettingsFromIni(
      readOf({ settings: { theme: "dark" } }),
      DEFAULT_UI_SETTINGS,
      marksOf({ settings: ["theme"] }),
    );

    expect(pull).toEqual({ patch: {}, updated: 0, full: 0 });
  });

  it("pulls a console enhancement as the complete object", () => {
    const pull = pullSettingsFromIni(
      readOf({ consoleEnhancements: { tabGrouping: false, headerTint: true } }),
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(pull.updated).toBe(1);
    expect(pull.patch.consoleEnhancements).toEqual({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      tabGrouping: false,
    });
    expect(validateUiSettings({ ...DEFAULT_UI_SETTINGS, ...pull.patch })).toBe(
      true,
    );
  });

  it("skips a fixed console enhancement without patching it", () => {
    const pull = pullSettingsFromIni(
      readOf({ consoleEnhancements: { tabGrouping: true } }),
      DEFAULT_UI_SETTINGS,
      marksOf({ consoleEnhancements: ["tabGrouping"] }),
    );

    expect(pull).toEqual({ patch: {}, updated: 0, full: 0 });
  });

  it("does not count items equal to the current ones, whatever the key order", () => {
    const current = settingsOf({
      tagRules: [{ tag: "prod", listed: "always", color: "#ff0000" }],
    });
    const pull = pullSettingsFromIni(
      readOf({
        settings: { theme: DEFAULT_UI_SETTINGS.theme },
        consoleEnhancements: {
          tabGrouping: DEFAULT_CONSOLE_ENHANCEMENTS.tabGrouping,
        },
        tagRules: [{ color: "#ff0000", listed: "always", tag: "prod" }],
      }),
      current,
      NO_ORGANIZATION_MARKS,
    );

    expect(pull).toEqual({ patch: {}, updated: 0, full: 0 });
  });

  it("replaces a changed tag rule, appends a new one, and orders them as the INI does", () => {
    const current = settingsOf({
      tagRules: [
        { tag: "prod", listed: "always", color: "#ff0000" },
        { tag: "dev", listed: "search" },
      ],
    });
    const pull = pullSettingsFromIni(
      readOf({
        tagRules: [
          { tag: "stage", listed: "always" },
          { tag: "prod", listed: "search" },
        ],
      }),
      current,
      NO_ORGANIZATION_MARKS,
    );

    expect(pull.updated).toBe(3);
    expect(pull.patch.tagRules).toEqual([
      { tag: "stage", listed: "always" },
      { tag: "dev", listed: "search" },
      { tag: "prod", listed: "search" },
    ]);
  });

  it("reads tag rules in section order and pulls that order into the slots the INI names", () => {
    const read = readSettingsIni(
      parseIni(
        PROFILE +
          "\n[sws-tag qa]\nlisted = search\n\n[profile other]\nregion = us-west-2\n\n[sws-tag prod]\n\n[sws-tag dev]\nlisted = search\n",
      ),
    );
    expect(read.tagRules.map((rule) => rule.tag)).toEqual([
      "qa",
      "prod",
      "dev",
    ]);

    const pull = pullSettingsFromIni(
      read,
      settingsOf({
        tagRules: [
          { tag: "prod", listed: "always" },
          { tag: "org", listed: "always" },
          { tag: "dev", listed: "search" },
          { tag: "qa", listed: "search" },
        ],
      }),
      marksOf({ tagRules: [["org", "recommended"]] }),
    );

    expect(pull.updated).toBe(1);
    expect(pull.patch.tagRules).toEqual([
      { tag: "qa", listed: "search" },
      { tag: "org", listed: "always" },
      { tag: "prod", listed: "always" },
      { tag: "dev", listed: "search" },
    ]);
  });

  it("keeps a fixed rule in its slot when the INI names it elsewhere", () => {
    const pull = pullSettingsFromIni(
      readOf({
        tagRules: [
          { tag: "dev", listed: "always" },
          { tag: "prod", listed: "always" },
          { tag: "qa", listed: "always" },
        ],
      }),
      settingsOf({
        tagRules: [
          { tag: "prod", listed: "always" },
          { tag: "qa", listed: "always" },
          { tag: "dev", listed: "always" },
        ],
      }),
      marksOf({ tagRules: [["prod", "fixed"]] }),
    );

    expect(pull.patch.tagRules).toEqual([
      { tag: "prod", listed: "always" },
      { tag: "dev", listed: "always" },
      { tag: "qa", listed: "always" },
    ]);
  });

  it("does not pull the same tag rules again once they are applied", () => {
    const read = readOf({
      tagRules: [
        { tag: "stage", listed: "always" },
        { tag: "prod", listed: "search" },
      ],
    });
    const current = settingsOf({
      tagRules: [
        { tag: "prod", listed: "always", color: "#ff0000" },
        { tag: "dev", listed: "search" },
      ],
    });
    const first = pullSettingsFromIni(read, current, NO_ORGANIZATION_MARKS);
    const second = pullSettingsFromIni(
      read,
      { ...current, ...first.patch },
      NO_ORGANIZATION_MARKS,
    );

    expect(second).toEqual({ patch: {}, updated: 0, full: 0 });
  });

  it("skips a fixed tag rule and keeps it out of the patch", () => {
    const pull = pullSettingsFromIni(
      readOf({ tagRules: [{ tag: "prod", listed: "search" }] }),
      settingsOf({ tagRules: [{ tag: "prod", listed: "always" }] }),
      marksOf({ tagRules: [["prod", "fixed"]] }),
    );

    expect(pull).toEqual({ patch: {}, updated: 0, full: 0 });
  });

  it("pulls a recommended tag rule like any other", () => {
    const pull = pullSettingsFromIni(
      readOf({ tagRules: [{ tag: "prod", listed: "search" }] }),
      DEFAULT_UI_SETTINGS,
      marksOf({ tagRules: [["prod", "recommended"]] }),
    );

    expect(pull.updated).toBe(1);
    expect(pull.patch.tagRules).toEqual([{ tag: "prod", listed: "search" }]);
  });

  it("keeps current tag rules the INI does not name, in their order", () => {
    const pull = pullSettingsFromIni(
      readOf({ tagRules: [{ tag: "dev", listed: "always" }] }),
      settingsOf({
        tagRules: [
          { tag: "prod", listed: "always" },
          { tag: "dev", listed: "search" },
          { tag: "qa", listed: "search" },
        ],
      }),
      NO_ORGANIZATION_MARKS,
    );

    expect(pull.patch.tagRules).toEqual([
      { tag: "prod", listed: "always" },
      { tag: "dev", listed: "always" },
      { tag: "qa", listed: "search" },
    ]);
    expect(pull.updated).toBe(1);
  });

  it("counts a tag beyond the limit as full and leaves the list alone", () => {
    const pull = pullSettingsFromIni(
      readOf({ tagRules: [{ tag: "extra", listed: "always" }] }),
      settingsOf({ tagRules: tagsOf(MAX_TAG_RULES) }),
      NO_ORGANIZATION_MARKS,
    );

    expect(pull).toEqual({ patch: {}, updated: 0, full: 1 });
  });

  it("still replaces a named rule when the list is full", () => {
    const pull = pullSettingsFromIni(
      readOf({ tagRules: [{ tag: "t5", listed: "search" }] }),
      settingsOf({ tagRules: tagsOf(MAX_TAG_RULES) }),
      NO_ORGANIZATION_MARKS,
    );

    expect(pull.updated).toBe(1);
    expect(pull.full).toBe(0);
    const expected = tagsOf(MAX_TAG_RULES);
    expected[5] = { tag: "t5", listed: "search" };
    expect(pull.patch.tagRules).toEqual(expected);
  });

  it("appends the last free slot and counts the rule past it as full", () => {
    const pull = pullSettingsFromIni(
      readOf({
        tagRules: [
          { tag: "a", listed: "always" },
          { tag: "b", listed: "always" },
        ],
      }),
      settingsOf({ tagRules: tagsOf(MAX_TAG_RULES - 1) }),
      NO_ORGANIZATION_MARKS,
    );

    expect(pull.updated).toBe(1);
    expect(pull.full).toBe(1);
    expect(pull.patch.tagRules).toHaveLength(MAX_TAG_RULES);
    expect(pull.patch.tagRules?.at(-1)).toEqual({ tag: "a", listed: "always" });
  });

  it("has an empty patch when nothing is importable", () => {
    const pull = pullSettingsFromIni(
      readOf({
        settings: { theme: "dark" },
        tagRules: [{ tag: "prod", listed: "always" }],
      }),
      settingsOf({
        theme: "dark",
        tagRules: [{ tag: "prod", listed: "always" }],
      }),
      NO_ORGANIZATION_MARKS,
    );

    expect(pull).toEqual({ patch: {}, updated: 0, full: 0 });
  });
});

describe("pullSettingsFromIni round trip", () => {
  const allSettings = settingsOf({
    lifecycleAutomationEnabled: false,
    locale: "ja",
    theme: "dark",
    sameAccountSwitching: false,
    sameAccountEntry: "replace",
    providerCacheMaxAgeMinutes: 20,
    consoleEnhancements: Object.fromEntries(
      CONSOLE_ENHANCEMENTS.map((name) => [
        name,
        !DEFAULT_CONSOLE_ENHANCEMENTS[name],
      ]),
    ) as UiSettings["consoleEnhancements"],
    tagRules: [
      { tag: "prod", listed: "always", color: "#cc3300", priority: 10 },
      { tag: "dev", listed: "search" },
      { tag: "sandbox", listed: "always", priority: -5 },
    ],
  });

  const cases: [string, UiSettings][] = [
    ["defaults", DEFAULT_UI_SETTINGS],
    ["every shareable item non-default", allSettings],
    ["a full tag list", settingsOf({ tagRules: tagsOf(MAX_TAG_RULES) })],
  ];

  it.each(cases)("pulls %s back unchanged", (_, settings) => {
    const read = readSettingsIni(parseIni(configText(settings)));
    const pull = pullSettingsFromIni(
      read,
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(pull.full).toBe(0);
    for (const key of Object.keys(pull.patch))
      expect(
        [
          ...ORGANIZATION_SETTING_KEYS,
          "consoleEnhancements",
          "tagRules",
        ].includes(key),
      ).toBe(true);

    const merged = { ...DEFAULT_UI_SETTINGS, ...pull.patch };
    for (const key of ORGANIZATION_SETTING_KEYS)
      expect(merged[key]).toEqual(settings[key]);
    expect(merged.consoleEnhancements).toEqual(settings.consoleEnhancements);
    expect(merged.tagRules).toEqual(settings.tagRules);

    const again = pullSettingsFromIni(read, merged, NO_ORGANIZATION_MARKS);
    expect(again).toEqual({ patch: {}, updated: 0, full: 0 });
  });
});
