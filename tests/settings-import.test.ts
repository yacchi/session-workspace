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
import { planSettingsImport } from "../src/domain/settings-import";
import {
  readSettingsIni,
  uiSettingsIni,
  type SettingsIniRead,
} from "../src/domain/settings-ini";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  validateUiSettings,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const PROFILE = "[profile example]\nregion = us-east-1\n";

const settingsOf = (overrides: Partial<UiSettings>): UiSettings => ({
  ...DEFAULT_UI_SETTINGS,
  ...overrides,
});

const readOf = (overrides: Partial<SettingsIniRead>): SettingsIniRead => ({
  settings: {},
  consoleEnhancements: {},
  tagRules: [],
  problems: [],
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

describe("planSettingsImport", () => {
  it("reports a changed setting and imports it into the patch", () => {
    const plan = planSettingsImport(
      readOf({ settings: { theme: "dark", locale: "system" } }),
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.changes).toEqual([
      {
        kind: "setting",
        key: "theme",
        before: "system",
        after: "dark",
        skipped: null,
      },
    ]);
    expect(plan.patch).toEqual({ theme: "dark" });
  });

  it("skips a setting the organization fixes and leaves the patch empty", () => {
    const plan = planSettingsImport(
      readOf({ settings: { theme: "dark" } }),
      DEFAULT_UI_SETTINGS,
      marksOf({ settings: ["theme"] }),
    );

    expect(plan.changes).toEqual([
      {
        kind: "setting",
        key: "theme",
        before: "system",
        after: "dark",
        skipped: "fixed",
      },
    ]);
    expect(plan.patch).toEqual({});
  });

  it("imports a console enhancement as the complete object", () => {
    const plan = planSettingsImport(
      readOf({ consoleEnhancements: { tabGrouping: true, headerTint: true } }),
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.changes).toEqual([
      {
        kind: "console",
        name: "tabGrouping",
        before: DEFAULT_CONSOLE_ENHANCEMENTS.tabGrouping,
        after: true,
        skipped: null,
      },
    ]);
    expect(plan.patch.consoleEnhancements).toEqual({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      tabGrouping: true,
    });
    expect(validateUiSettings({ ...DEFAULT_UI_SETTINGS, ...plan.patch })).toBe(
      true,
    );
  });

  it("skips a fixed console enhancement without patching it", () => {
    const plan = planSettingsImport(
      readOf({ consoleEnhancements: { tabGrouping: true } }),
      DEFAULT_UI_SETTINGS,
      marksOf({ consoleEnhancements: ["tabGrouping"] }),
    );

    expect(plan.changes[0]).toMatchObject({
      kind: "console",
      name: "tabGrouping",
      skipped: "fixed",
    });
    expect(plan.patch).toEqual({});
  });

  it("does not report items equal to the current ones, whatever the key order", () => {
    const current = settingsOf({
      tagRules: [{ tag: "prod", listed: "always", color: "#ff0000" }],
    });
    const plan = planSettingsImport(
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

    expect(plan.changes).toEqual([]);
    expect(plan.patch).toEqual({});
  });

  it("replaces a changed tag rule in place and appends a new one", () => {
    const current = settingsOf({
      tagRules: [
        { tag: "prod", listed: "always", color: "#ff0000" },
        { tag: "dev", listed: "search" },
      ],
    });
    const plan = planSettingsImport(
      readOf({
        tagRules: [
          { tag: "stage", listed: "always" },
          { tag: "prod", listed: "search" },
        ],
      }),
      current,
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.changes).toEqual([
      {
        kind: "tag",
        tag: "stage",
        before: null,
        after: { tag: "stage", listed: "always" },
        skipped: null,
      },
      {
        kind: "tag",
        tag: "prod",
        before: { tag: "prod", listed: "always", color: "#ff0000" },
        after: { tag: "prod", listed: "search" },
        skipped: null,
      },
    ]);
    expect(plan.patch.tagRules).toEqual([
      { tag: "prod", listed: "search" },
      { tag: "dev", listed: "search" },
      { tag: "stage", listed: "always" },
    ]);
  });

  it("orders changes as settings, then console enhancements, then tag rules", () => {
    const plan = planSettingsImport(
      readOf({
        settings: { theme: "dark" },
        consoleEnhancements: { tabGrouping: true },
        tagRules: [{ tag: "prod", listed: "always" }],
      }),
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.changes.map((change) => change.kind)).toEqual([
      "setting",
      "console",
      "tag",
    ]);
  });

  it("skips a fixed tag rule and keeps it out of the patch", () => {
    const plan = planSettingsImport(
      readOf({ tagRules: [{ tag: "prod", listed: "search" }] }),
      settingsOf({ tagRules: [{ tag: "prod", listed: "always" }] }),
      marksOf({ tagRules: [["prod", "fixed"]] }),
    );

    expect(plan.changes).toEqual([
      {
        kind: "tag",
        tag: "prod",
        before: { tag: "prod", listed: "always" },
        after: { tag: "prod", listed: "search" },
        skipped: "fixed",
      },
    ]);
    expect(plan.patch).toEqual({});
  });

  it("imports a recommended tag rule like any other", () => {
    const plan = planSettingsImport(
      readOf({ tagRules: [{ tag: "prod", listed: "search" }] }),
      DEFAULT_UI_SETTINGS,
      marksOf({ tagRules: [["prod", "recommended"]] }),
    );

    expect(plan.changes[0]).toMatchObject({ tag: "prod", skipped: null });
    expect(plan.patch.tagRules).toEqual([{ tag: "prod", listed: "search" }]);
  });

  it("keeps current tag rules the INI does not name, in their order", () => {
    const plan = planSettingsImport(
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

    expect(plan.patch.tagRules).toEqual([
      { tag: "prod", listed: "always" },
      { tag: "dev", listed: "always" },
      { tag: "qa", listed: "search" },
    ]);
  });

  it("marks an append beyond the tag limit as full and leaves the list alone", () => {
    const plan = planSettingsImport(
      readOf({ tagRules: [{ tag: "extra", listed: "always" }] }),
      settingsOf({ tagRules: tagsOf(MAX_TAG_RULES) }),
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.changes).toEqual([
      {
        kind: "tag",
        tag: "extra",
        before: null,
        after: { tag: "extra", listed: "always" },
        skipped: "full",
      },
    ]);
    expect(plan.patch).toEqual({});
  });

  it("still replaces a named rule when the list is full", () => {
    const plan = planSettingsImport(
      readOf({ tagRules: [{ tag: "t5", listed: "search" }] }),
      settingsOf({ tagRules: tagsOf(MAX_TAG_RULES) }),
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.changes[0]).toMatchObject({ tag: "t5", skipped: null });
    const expected = tagsOf(MAX_TAG_RULES);
    expected[5] = { tag: "t5", listed: "search" };
    expect(plan.patch.tagRules).toEqual(expected);
  });

  it("passes read problems through unchanged", () => {
    const problems = [{ section: "sws-tag bad", key: "listed" }];
    const plan = planSettingsImport(
      readOf({ problems }),
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.problems).toBe(problems);
    expect(plan.changes).toEqual([]);
    expect(plan.patch).toEqual({});
  });

  it("has an empty patch when nothing is importable", () => {
    const plan = planSettingsImport(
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

    expect(plan.changes).toEqual([]);
    expect(plan.patch).toEqual({});
  });
});

describe("planSettingsImport round trip", () => {
  const allSettings = settingsOf({
    lifecycleAutomationEnabled: false,
    locale: "ja",
    theme: "dark",
    autoRefreshIntervalMinutes: 60,
    renewalNoticeSeconds: 30,
    sameAccountSwitching: false,
    sameAccountEntry: "replace",
    renewBeforeMinutes: 20,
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

  it.each(cases)("imports %s back unchanged", (_, settings) => {
    const plan = planSettingsImport(
      readSettingsIni(parseIni(PROFILE + "\n" + uiSettingsIni(settings))),
      DEFAULT_UI_SETTINGS,
      NO_ORGANIZATION_MARKS,
    );

    expect(plan.problems).toEqual([]);
    expect(plan.changes.every((change) => change.skipped === null)).toBe(true);

    const merged = { ...DEFAULT_UI_SETTINGS, ...plan.patch };
    for (const key of ORGANIZATION_SETTING_KEYS)
      expect(merged[key]).toEqual(settings[key]);
    expect(merged.consoleEnhancements).toEqual(settings.consoleEnhancements);
    expect(merged.tagRules).toEqual(settings.tagRules);
  });
});
