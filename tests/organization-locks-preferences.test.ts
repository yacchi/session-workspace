import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAppearanceSettingsSection } from "../src/application/appearance-settings-section";
import { organizationCopy } from "../src/application/organization-copy";
import { createSessionSettingsSection } from "../src/application/session-settings-section";
import { CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import type { OrganizationSettingKey } from "../src/domain/organization-document";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../src/domain/organization-record";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  SAME_ACCOUNT_ENTRIES,
} from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

class Node extends FakeElement {
  parent: Node | null = null;

  override append(...nodes: FakeElement[]): void {
    super.append(...nodes);
    for (const node of nodes) if (node instanceof Node) node.parent = this;
  }

  remove(): void {
    const siblings = this.parent?.children;
    const index = siblings?.indexOf(this) ?? -1;
    if (siblings && index >= 0) siblings.splice(index, 1);
    this.parent = null;
  }
}

const marksWith = (settings: OrganizationSettingKey[]): OrganizationMarks => ({
  ...NO_ORGANIZATION_MARKS,
  settings: new Set<OrganizationSettingKey>(settings),
});

const asFake = (element: HTMLElement): FakeElement =>
  element as unknown as FakeElement;

const allElements = (root: FakeElement): Node[] => {
  const found: Node[] = [];
  for (const child of root.children) {
    found.push(child as Node);
    found.push(...allElements(child));
  }
  return found;
};

const byId = (root: FakeElement, id: string): Node => {
  const found = allElements(root).find((element) => element.id === id);
  if (!found) throw new Error(`no element #${id}`);
  return found;
};

const controlsOf = (root: FakeElement): Node[] =>
  allElements(root).filter((element) =>
    ["input", "select"].includes(element.tagName),
  );

const fieldOf = (control: Node): Node => {
  let current = control.parent;
  while (current && !current.className.split(" ").includes("options-field"))
    current = current.parent;
  if (!current) throw new Error("no field around the control");
  return current;
};

const badgesIn = (root: FakeElement): Node[] =>
  allElements(root).filter((element) =>
    element.classList.contains("organization-badge"),
  );

const administeredIn = (root: FakeElement): Node[] =>
  allElements(root).filter((element) =>
    element.classList.contains("organization-administered"),
  );

const appearanceOf = (locale: "en" | "ja" = "en") => {
  const section = createAppearanceSettingsSection({
    locale,
    theme: "system",
    onThemeChange: () => undefined,
    onLocaleChange: () => undefined,
  });
  return { section, root: asFake(section.element) };
};

const sessionOf = (locale: "en" | "ja" = "en") => {
  const section = createSessionSettingsSection({
    locale,
    renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
    lifecycleAutomationEnabled: true,
    sameAccountSwitching: true,
    sameAccountEntry: "ask",
    onLifecycleAutomationChange: () => undefined,
    onSameAccountSwitchingChange: () => undefined,
    onSameAccountEntryChange: () => undefined,
    onRenewBeforeMinutesChange: () => undefined,
  });
  return { section, root: asFake(section.element) };
};

const useNodes = (): void => {
  installFakeDocument();
  Object.defineProperty(globalThis.document, "createElement", {
    configurable: true,
    value: (tag: string) => new Node(tag),
  });
};

describe("the Appearance section under organization marks", () => {
  beforeEach(useNodes);
  afterEach(() => {
    removeFakeDocument();
  });

  it("disables only the marked control and clears it again", () => {
    const { section, root } = appearanceOf();
    section.setAdministered(marksWith(["theme"]));

    const theme = byId(root, "options-theme");
    const locale = byId(root, "options-locale");
    expect(theme.disabled).toBe(true);
    expect(locale.disabled).toBe(false);
    const themeField = fieldOf(theme);
    expect(themeField.classList.contains("organization-administered")).toBe(
      true,
    );
    expect(badgesIn(root)).toHaveLength(1);
    expect(fieldOf(locale).classList.contains("organization-badge")).toBe(
      false,
    );

    section.setAdministered(NO_ORGANIZATION_MARKS);
    expect(theme.disabled).toBe(false);
    expect(administeredIn(root)).toHaveLength(0);
    expect(badgesIn(root)).toHaveLength(0);
  });

  it("keeps one badge, in the new language, across setLocale and repeats", () => {
    const { section, root } = appearanceOf("en");
    section.setAdministered(marksWith(["locale"]));
    section.setAdministered(marksWith(["locale"]));
    section.setLocale("ja");

    const badges = badgesIn(root);
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent).toBe(organizationCopy("ja").administered);
    expect(byId(root, "options-theme").disabled).toBe(false);
  });

  it("ignores marks that belong to other sections", () => {
    const { section, root } = appearanceOf();
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      settings: new Set<OrganizationSettingKey>([
        "renewalNoticeSeconds",
        "autoRefreshIntervalMinutes",
      ]),
      consoleEnhancements: new Set([CONSOLE_ENHANCEMENTS[0]]),
      tagRules: new Map([["production", "fixed"]]),
      providers: new Map([["s3-org-example", "fixed"]]),
    });

    expect(controlsOf(root).some((control) => control.disabled)).toBe(false);
    expect(badgesIn(root)).toHaveLength(0);
  });
});

describe("the Session section under organization marks", () => {
  beforeEach(useNodes);
  afterEach(() => {
    removeFakeDocument();
  });

  it("disables all same-account radios and nothing else", () => {
    const { section, root } = sessionOf();
    section.setAdministered(marksWith(["sameAccountEntry"]));

    const radios = SAME_ACCOUNT_ENTRIES.map((entry) =>
      byId(root, `options-same-account-entry-${entry}`),
    );
    for (const radio of radios) expect(radio.disabled).toBe(true);
    expect(byId(root, "options-lifecycle-automation").disabled).toBe(false);
    expect(byId(root, "options-renew-before-minutes").disabled).toBe(false);
    expect(byId(root, "options-same-account-switching").disabled).toBe(false);

    const fieldset = fieldOf(radios[0]);
    expect(fieldset.tagName).toBe("fieldset");
    expect(badgesIn(root)).toHaveLength(1);
    expect(
      fieldset.children.filter((child) =>
        child.classList.contains("organization-badge"),
      ),
    ).toHaveLength(1);
  });

  it("disables only the renew margin when that key alone is marked", () => {
    const { section, root } = sessionOf();
    section.setAdministered(marksWith(["renewBeforeMinutes"]));

    expect(byId(root, "options-renew-before-minutes").disabled).toBe(true);
    expect(byId(root, "options-lifecycle-automation").disabled).toBe(false);
    expect(byId(root, "options-same-account-switching").disabled).toBe(false);
    expect(controlsOf(root).filter((control) => control.disabled)).toHaveLength(
      1,
    );
  });

  it("re-enables every control and removes every badge when marks are cleared", () => {
    const { section, root } = sessionOf("ja");
    const all = marksWith([
      "lifecycleAutomationEnabled",
      "renewBeforeMinutes",
      "sameAccountSwitching",
      "sameAccountEntry",
    ]);
    section.setAdministered(all);
    section.setAdministered(all);
    expect(controlsOf(root).every((control) => control.disabled)).toBe(true);
    expect(badgesIn(root)).toHaveLength(4);

    section.setAdministered(NO_ORGANIZATION_MARKS);
    expect(controlsOf(root).some((control) => control.disabled)).toBe(false);
    expect(badgesIn(root)).toHaveLength(0);
    expect(administeredIn(root)).toHaveLength(0);
  });

  it("ignores marks that belong to other sections", () => {
    const { section, root } = sessionOf();
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      settings: new Set<OrganizationSettingKey>([
        "theme",
        "locale",
        "renewalNoticeSeconds",
        "autoRefreshIntervalMinutes",
      ]),
      tagRules: new Map([["production", "fixed"]]),
      providers: new Map([["s3-org-example", "fixed"]]),
    });

    expect(controlsOf(root).some((control) => control.disabled)).toBe(false);
    expect(badgesIn(root)).toHaveLength(0);
  });
});
