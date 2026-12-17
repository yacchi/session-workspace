import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createConsoleSettingsSection } from "../src/application/console-settings-section";
import { HELP_ANIMATIONS } from "../src/application/options-help";
import { createProviderListSection } from "../src/application/provider-list-section";
import {
  providerCopy,
  type ProviderCopy,
} from "../src/application/provider-ui";
import { createSessionSettingsSection } from "../src/application/session-settings-section";
import { createTagsSettingsSection } from "../src/application/tags-settings-section";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import type { Locale } from "../src/domain/locale";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  DEFAULT_UI_SETTINGS,
} from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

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

const parentOf = (node: FakeElement): FakeElement => {
  if (!node.parent) throw new Error(`${node.tagName} has no parent`);
  return node.parent;
};

const fieldOf = (root: FakeElement, forId: string): FakeElement => {
  const label = walk(root).find(
    (node) => node.tagName === "label" && node.htmlFor === forId,
  );
  if (!label) throw new Error(`no label for ${forId}`);
  return parentOf(label);
};

const noop = (): void => undefined;

interface Built {
  root: FakeElement;
  setLocale(locale: Locale): void;
}

const buildTags = (): Built => {
  const section = createTagsSettingsSection({
    locale: "en",
    rules: [],
    preferTagColor: false,
    loadTags: async () => [],
    onRulesChange: noop,
    onPreferTagColorChange: noop,
  });
  return {
    root: asFake(section.element),
    setLocale: (locale) => section.setLocale(locale),
  };
};

const buildSession = (): Built => {
  const section = createSessionSettingsSection({
    locale: "en",
    renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
    lifecycleAutomationEnabled: true,
    sameAccountSwitching: true,
    sameAccountEntry: "ask",
    onLifecycleAutomationChange: noop,
    onSameAccountSwitchingChange: noop,
    onSameAccountEntryChange: noop,
    onRenewBeforeMinutesChange: noop,
  });
  return {
    root: asFake(section.element),
    setLocale: (locale) => section.setLocale(locale),
  };
};

const buildConsole = (): Built => {
  const section = createConsoleSettingsSection({
    locale: "en",
    consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
    renewalNoticeSeconds: DEFAULT_UI_SETTINGS.renewalNoticeSeconds,
    onConsoleEnhancementsChange: noop,
    onRenewalNoticeSecondsChange: noop,
  });
  return {
    root: asFake(section.element),
    setLocale: (locale) => section.setLocale(locale),
  };
};

const buildProviders = (): Built => {
  const section = createProviderListSection({
    locale: "en",
    onSave: async () => null,
  });
  return {
    root: asFake(section.element),
    setLocale: (locale) => section.setLocale(locale),
  };
};

type Placement =
  | { rule: 1; forId: string }
  | {
      rule: 2;
      heading: "h2" | "h3";
      headingId?: string;
      headingText: (t: ProviderCopy) => string;
    }
  | { rule: 3 };

interface Row {
  id: string;
  build: () => Built;
  animations: readonly string[];
  label: (t: ProviderCopy) => string;
  body: (t: ProviderCopy) => string;
  placement: Placement;
}

const ROWS: Row[] = [
  {
    id: "options-help-tags",
    build: buildTags,
    animations: ["tag-filter"],
    label: (t) => t.helpButtonLabel(t.sectionTags),
    body: (t) => t.featureHelp.tagFilter,
    placement: {
      rule: 2,
      heading: "h2",
      headingId: "options-tags-title",
      headingText: (t) => t.sectionTags,
    },
  },
  {
    id: "options-help-tag-rules",
    build: buildTags,
    animations: ["tag-listing", "tag-color"],
    label: (t) => t.helpButtonLabel(t.tagRulesTitle),
    body: (t) => t.tagsDetail,
    placement: {
      rule: 2,
      heading: "h3",
      headingText: (t) => t.tagRulesTitle,
    },
  },
  {
    id: "options-help-session",
    build: buildSession,
    animations: ["sessions-side-by-side"],
    label: (t) => t.helpButtonLabel(t.sectionSession),
    body: (t) =>
      t.featureHelp.sessionsSideBySide(t.consoleEnhancementNames.tabGrouping),
    placement: {
      rule: 2,
      heading: "h2",
      headingId: "options-session-title",
      headingText: (t) => t.sectionSession,
    },
  },
  {
    id: "options-help-same-account-entry",
    build: buildSession,
    animations: ["same-account-role"],
    label: (t) => t.helpButtonLabel(t.sameAccountEntryLegend),
    body: (t) => t.featureHelp.sameAccountRole,
    placement: { rule: 3 },
  },
  {
    id: "options-help-console-tabGrouping",
    build: buildConsole,
    animations: ["tab-grouping"],
    label: (t) => t.helpButtonLabel(t.consoleEnhancementNames.tabGrouping),
    body: (t) => t.consoleEnhancementDetail.tabGrouping ?? "",
    placement: { rule: 1, forId: "options-console-tabGrouping" },
  },
  {
    id: "options-help-console-resumePrompt",
    build: buildConsole,
    animations: ["resume"],
    label: (t) => t.helpButtonLabel(t.consoleEnhancementNames.resumePrompt),
    body: (t) => t.featureHelp.resume,
    placement: { rule: 1, forId: "options-console-resumePrompt" },
  },
  {
    id: "options-help-auto-refresh",
    build: buildProviders,
    animations: ["auto-fetch"],
    label: (t) => t.helpButtonLabel(t.autoRefreshLabel),
    body: (t) => t.autoRefreshDetail,
    placement: { rule: 1, forId: "options-auto-refresh" },
  },
];

const expectPlacement = (
  help: FakeElement,
  placement: Placement,
  t: ProviderCopy,
): void => {
  if (placement.rule === 1) {
    const field = parentOf(help);
    expect(field.className.split(" ")).toContain("options-field");
    const label = field.children[field.children.indexOf(help) - 1];
    expect(label.tagName).toBe("label");
    expect(label.htmlFor).toBe(placement.forId);
    expect(walk(label)).not.toContain(help);
    return;
  }
  if (placement.rule === 2) {
    const row = parentOf(help);
    expect(row.className).toBe("options-help-row");
    expect(row.children).toHaveLength(2);
    const [heading] = row.children;
    expect(row.children[1]).toBe(help);
    expect(heading.tagName).toBe(placement.heading);
    if (placement.headingId !== undefined)
      expect(heading.id).toBe(placement.headingId);
    expect(walk(heading)).toHaveLength(1);
    expect(heading.textContent).toBe(placement.headingText(t));
    return;
  }
  const legend = parentOf(help);
  expect(legend.tagName).toBe("legend");
  expect(legend.children).toHaveLength(2);
  const [caption] = legend.children;
  expect(legend.children[1]).toBe(help);
  expect(caption.id).toBe("options-same-account-entry-legend");
  expect(caption.textContent).toBe(t.sameAccountEntryLegend);
  const fieldset = parentOf(legend);
  expect(fieldset.tagName).toBe("fieldset");
  expect(fieldset.getAttribute("aria-labelledby")).toBe(
    "options-same-account-entry-legend",
  );
};

describe('every "?" help on the settings page', () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  it.each(ROWS)("$id is placed, labelled and illustrated", (row) => {
    const { root, setLocale } = row.build();
    const button = byId(root, row.id);
    const help = parentOf(button);
    expect(help.className).toBe("options-help");
    expect(help.children[0]).toBe(button);
    expect(button.tagName).toBe("button");

    const en = providerCopy("en");
    expectPlacement(help, row.placement, en);
    expect(button.getAttribute("aria-label")).toBe(row.label(en));
    expect(byId(root, `${row.id}-text`).textContent).toBe(row.body(en));

    setLocale("ja");
    const ja = providerCopy("ja");
    expectPlacement(help, row.placement, ja);
    expect(button.getAttribute("aria-label")).toBe(row.label(ja));
    expect(byId(root, `${row.id}-text`).textContent).toBe(row.body(ja));

    const popover = help.children[1];
    expect(popover.querySelectorAll("img")).toEqual([]);
    button.dispatch("focus");
    expect(popover.popoverOpen).toBe(true);
    expect(
      popover.querySelectorAll("img").map((image) => image.getAttribute("src")),
    ).toEqual(row.animations.map((name) => `/help/${name}.svg`));
  });

  it("settings with a help have no Details", () => {
    const tags = buildTags();
    expect(
      walk(tags.root).filter(
        (node) => node.tagName === "details" || node.tagName === "summary",
      ),
    ).toEqual([]);

    const consoleSection = buildConsole();
    for (const forId of [
      "options-console-tabGrouping",
      "options-console-resumePrompt",
    ]) {
      expect(
        fieldOf(consoleSection.root, forId).children.some(
          (node) => node.tagName === "details",
        ),
      ).toBe(false);
    }

    const providers = buildProviders();
    expect(
      fieldOf(providers.root, "options-auto-refresh").children.some(
        (node) => node.tagName === "details",
      ),
    ).toBe(false);
  });

  it("every shipped animation is listed", () => {
    const names = readdirSync(resolve(import.meta.dirname, "../public/help"))
      .filter((file) => file.endsWith(".svg") && !file.endsWith("-still.svg"))
      .map((file) => file.slice(0, -".svg".length))
      .sort();
    expect(names).toEqual([...HELP_ANIMATIONS].sort());
  });
});
