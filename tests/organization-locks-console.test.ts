import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createConsoleSettingsSection } from "../src/application/console-settings-section";
import { organizationCopy } from "../src/application/organization-copy";
import {
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancements,
} from "../src/domain/console-enhancements";
import type { Locale } from "../src/domain/locale";
import { NO_ORGANIZATION_MARKS } from "../src/domain/organization-record";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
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
    const index = this.parent?.children.indexOf(this) ?? -1;
    if (index >= 0) this.parent?.children.splice(index, 1);
    this.parent = null;
  }
}

const findOrNull = (
  root: FakeElement,
  predicate: (element: FakeElement) => boolean,
): FakeElement | null => {
  for (const child of root.children) {
    if (predicate(child)) return child;
    const found = findOrNull(child, predicate);
    if (found) return found;
  }
  return null;
};

const find = (
  root: FakeElement,
  predicate: (element: FakeElement) => boolean,
): FakeElement => {
  const found = findOrNull(root, predicate);
  if (!found) throw new Error("element not found");
  return found;
};

const checkboxOf = (root: FakeElement, name: string): FakeElement =>
  find(root, (element) => element.id === `options-console-${name}`);

const hostOf = (root: FakeElement, id: string): FakeElement =>
  find(
    root,
    (element) => element.tagName === "label" && element.htmlFor === id,
  );

const noticeInputOf = (root: FakeElement): FakeElement =>
  find(root, (element) => element.id === "options-renewal-notice-seconds");

const badgesOf = (host: FakeElement): FakeElement[] =>
  host.children.filter((child) =>
    child.classList.contains("organization-badge"),
  );

const build = (
  overrides: Partial<{
    locale: Locale;
    consoleEnhancements: ConsoleEnhancements;
  }> = {},
) => {
  const section = createConsoleSettingsSection({
    locale: overrides.locale ?? "en",
    consoleEnhancements:
      overrides.consoleEnhancements ?? DEFAULT_CONSOLE_ENHANCEMENTS,
    renewalNoticeSeconds: DEFAULT_UI_SETTINGS.renewalNoticeSeconds,
    onConsoleEnhancementsChange: () => undefined,
    onRenewalNoticeSecondsChange: () => undefined,
  });
  return { section, root: section.element as unknown as FakeElement };
};

const administeredText = organizationCopy("en").administered;

describe("administered items in the AWS Console section", () => {
  beforeEach(() => {
    installFakeDocument();
    const doc = globalThis.document as unknown as {
      createElement: (tag: string) => Node;
    };
    doc.createElement = (tag: string) => new Node(tag);
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("locks only the enhancement the administrator fixed", () => {
    const { section, root } = build();
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      consoleEnhancements: new Set(["headerTint"]),
    });

    const box = checkboxOf(root, "headerTint");
    expect(box.disabled).toBe(true);
    const label = hostOf(root, box.id);
    expect(label.classList.contains("organization-administered")).toBe(true);
    const badges = badgesOf(label);
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent).toBe(administeredText);

    const other = checkboxOf(root, "renewalNotice");
    expect(other.disabled).toBe(false);
    expect(badgesOf(hostOf(root, other.id))).toHaveLength(0);
    expect(noticeInputOf(root).disabled).toBe(false);
  });

  it("keeps a locked checkbox locked when its value is set again", () => {
    const { section, root } = build();
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      consoleEnhancements: new Set(["headerTint"]),
    });

    section.setConsoleEnhancements({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      headerTint: false,
    });

    const box = checkboxOf(root, "headerTint");
    expect(box.checked).toBe(false);
    expect(box.disabled).toBe(true);
    expect(badgesOf(hostOf(root, box.id))).toHaveLength(1);
  });

  it("locks a fixed notice delay even while renewal notices are on", () => {
    const { section, root } = build();
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      settings: new Set(["renewalNoticeSeconds"]),
    });

    const input = noticeInputOf(root);
    expect(input.disabled).toBe(true);
    expect(badgesOf(hostOf(root, input.id))).toHaveLength(1);
    expect(checkboxOf(root, "renewalNotice").disabled).toBe(false);

    section.setConsoleEnhancements(DEFAULT_CONSOLE_ENHANCEMENTS);
    expect(noticeInputOf(root).disabled).toBe(true);
  });

  it("keeps a fixed notice delay locked when renewal notices are switched on", () => {
    const { section, root } = build({
      consoleEnhancements: {
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        renewalNotice: false,
      },
    });
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      settings: new Set(["renewalNoticeSeconds"]),
    });

    const box = checkboxOf(root, "renewalNotice");
    box.checked = true;
    box.dispatch("change");

    expect(noticeInputOf(root).disabled).toBe(true);
  });

  it("re-enables the notice delay that the section itself disables when marks clear", () => {
    const { section, root } = build({
      consoleEnhancements: {
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        renewalNotice: false,
      },
    });
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      settings: new Set(["renewalNoticeSeconds"]),
    });

    section.setAdministered(NO_ORGANIZATION_MARKS);

    const input = noticeInputOf(root);
    const label = hostOf(root, input.id);
    expect(badgesOf(label)).toHaveLength(0);
    expect(label.classList.contains("organization-administered")).toBe(false);
    expect(checkboxOf(root, "renewalNotice").disabled).toBe(false);
    expect(input.disabled).toBe(true);
    expect(
      (label as Node).parent?.classList.contains("options-field-inert"),
    ).toBe(true);
  });

  it("shows the badge in the new locale and never duplicates it", () => {
    const { section, root } = build();
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      consoleEnhancements: new Set(["headerTint"]),
    });
    section.setAdministered({
      ...NO_ORGANIZATION_MARKS,
      consoleEnhancements: new Set(["headerTint"]),
    });

    section.setLocale("ja");

    const badges = badgesOf(hostOf(root, checkboxOf(root, "headerTint").id));
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent).toBe(organizationCopy("ja").administered);
  });

  it("accepts clearing marks on a section that never had any", () => {
    const { section, root } = build();
    expect(() => section.setAdministered(NO_ORGANIZATION_MARKS)).not.toThrow();
    expect(checkboxOf(root, "headerTint").disabled).toBe(false);
    expect(noticeInputOf(root).disabled).toBe(false);
  });
});
