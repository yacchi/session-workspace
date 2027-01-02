import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { providerCopy } from "../src/application/provider-ui";
import { organizationCopy } from "../src/application/organization-copy";
import {
  createTagsSettingsSection,
  type TagSubject,
} from "../src/application/tags-settings-section";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../src/domain/organization-record";
import type {
  OrganizationSettingKey,
  OrganizationStrength,
} from "../src/domain/organization-document";
import type { TagRule } from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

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

const byLabel = (root: FakeElement, label: string): FakeElement => {
  const found = walk(root).find(
    (node) => node.getAttribute("aria-label") === label,
  );
  if (!found) throw new Error(`no control labelled ${label}`);
  return found;
};

const RULES: readonly TagRule[] = [
  { tag: "admin", listed: "always" },
  { tag: "dev", listed: "search", color: "#112233" },
  { tag: "ops", listed: "always", priority: 3 },
];

const marksOf = (
  tagRules: readonly (readonly [string, OrganizationStrength])[],
): OrganizationMarks => ({
  ...NO_ORGANIZATION_MARKS,
  tagRules: new Map(tagRules),
});

const settingsMarks = (
  ...keys: OrganizationSettingKey[]
): OrganizationMarks => ({
  ...NO_ORGANIZATION_MARKS,
  settings: new Set(keys),
});

const make = (
  rules: readonly TagRule[] = RULES,
  tags: readonly TagSubject[] = [],
) => {
  const saved: TagRule[][] = [];
  const section = createTagsSettingsSection({
    locale: "en",
    rules,
    preferTagColor: false,
    loadProfiles: async () => tags,
    providersTagging: () => [],
    onRulesChange: (next) => {
      saved.push([...next]);
    },
    onPreferTagColorChange: () => {},
  });
  const root = asFake(section.element);
  return { section, root, saved };
};

const nameCellOf = (root: FakeElement, index: number): FakeElement =>
  byId(root, "options-tag-rules").children[index].children[1];

const badgesOf = (row: FakeElement): FakeElement[] =>
  row.children.filter((child) =>
    child.classList.contains("organization-badge"),
  );

const preferFieldOf = (root: FakeElement): FakeElement => {
  const field = root.children.find((child) =>
    walk(child).some((node) => node.id === "options-tag-prefer-color"),
  );
  if (!field) throw new Error("no tag colour field");
  return field;
};

const DEV_CONTROL_IDS = [
  "options-tag-rule-dev-listed",
  "options-tag-rule-dev-color",
  "options-tag-rule-dev-no-color",
  "options-tag-rule-dev-priority",
];

describe("organization marks on tag rules", () => {
  beforeEach(() => {
    installFakeDocument();
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("labels fixed rules and locks their controls but not their positions", () => {
    const { section, root } = make();
    section.setAdministered(
      marksOf([
        ["dev", "fixed"],
        ["ops", "recommended"],
      ]),
    );

    const dev = nameCellOf(root, 1);
    expect(dev.classList.contains("organization-item")).toBe(true);
    expect(badgesOf(dev).map((badge) => badge.textContent)).toEqual([
      organizationCopy("en").fromOrganization,
    ]);
    for (const id of DEV_CONTROL_IDS)
      expect(byId(root, id).disabled).toBe(true);
    expect(byLabel(root, copy.tagRuleDeleteFor("dev")).disabled).toBe(true);
    expect(byLabel(root, copy.tagRuleMoveUpFor("dev")).disabled).toBe(false);
    expect(byLabel(root, copy.tagRuleMoveDownFor("dev")).disabled).toBe(false);
    expect(byLabel(root, copy.tagRuleReorderFor("dev")).disabled).toBe(false);
  });

  it("keeps a recommended rule editable while labelling it", () => {
    const { section, root, saved } = make();
    section.setAdministered(marksOf([["ops", "recommended"]]));

    const ops = nameCellOf(root, 2);
    expect(badgesOf(ops)).toHaveLength(1);
    expect(byId(root, "options-tag-rule-ops-priority").disabled).toBe(false);
    expect(byLabel(root, copy.tagRuleDeleteFor("ops")).disabled).toBe(false);

    const priority = byId(root, "options-tag-rule-ops-priority");
    priority.value = "5";
    priority.dispatch("change");
    expect(saved.at(-1)?.find((rule) => rule.tag === "ops")?.priority).toBe(5);
  });

  it("keeps marks and locks through a move, a rule change and a locale change", () => {
    const { section, root, saved } = make();
    section.setAdministered(marksOf([["dev", "fixed"]]));

    byLabel(root, copy.tagRuleMoveUpFor("dev")).dispatch("click");
    expect(saved.at(-1)?.map((rule) => rule.tag)).toEqual([
      "dev",
      "admin",
      "ops",
    ]);
    expect(badgesOf(nameCellOf(root, 0))).toHaveLength(1);
    expect(byId(root, "options-tag-rule-dev-listed").disabled).toBe(true);
    expect(byLabel(root, copy.tagRuleMoveUpFor("dev")).disabled).toBe(true);

    section.setRules([...RULES, { tag: "new", listed: "always" }]);
    expect(badgesOf(nameCellOf(root, 1))).toHaveLength(1);
    expect(byId(root, "options-tag-rule-dev-listed").disabled).toBe(true);

    section.setLocale("ja");
    const badges = badgesOf(nameCellOf(root, 1));
    expect(badges).toHaveLength(1);
    expect(badges[0].textContent).toBe(organizationCopy("ja").fromOrganization);
  });

  it("does not stack badges after repeated marks", () => {
    const { section, root } = make();
    const marks = marksOf([["dev", "fixed"]]);
    section.setAdministered(marks);
    section.setAdministered(marks);
    section.setAdministered(marks);

    expect(badgesOf(nameCellOf(root, 1))).toHaveLength(1);
  });

  it("clears every mark and restores the section's own enabled state", () => {
    const { section, root } = make();
    section.setAdministered(marksOf([["dev", "fixed"]]));
    section.setAdministered(NO_ORGANIZATION_MARKS);

    for (let index = 0; index < RULES.length; index++) {
      const row = nameCellOf(root, index);
      expect(row.classList.contains("organization-item")).toBe(false);
      expect(badgesOf(row)).toHaveLength(0);
    }
    for (const id of DEV_CONTROL_IDS)
      expect(byId(root, id).disabled).toBe(false);
    expect(byId(root, "options-tag-rule-admin-color").disabled).toBe(true);
    expect(byId(root, "options-tag-rule-admin-no-color").disabled).toBe(false);
  });

  it("ignores marks for tags that have no rule and does not save", () => {
    const { section, root, saved } = make();
    expect(() =>
      section.setAdministered(marksOf([["missing", "fixed"]])),
    ).not.toThrow();

    for (let index = 0; index < RULES.length; index++)
      expect(badgesOf(nameCellOf(root, index))).toHaveLength(0);
    expect(saved).toHaveLength(0);
  });

  it("locks the tag colour checkbox under its own mark, without badging any rule", () => {
    const { section, root } = make();
    section.setAdministered(settingsMarks("preferTagColor"));

    const checkbox = byId(root, "options-tag-prefer-color");
    expect(checkbox.disabled).toBe(true);
    const field = preferFieldOf(root);
    expect(field.classList.contains("organization-administered")).toBe(true);
    expect(badgesOf(field).map((badge) => badge.textContent)).toEqual([
      organizationCopy("en").administered,
    ]);
    for (let index = 0; index < RULES.length; index++)
      expect(badgesOf(nameCellOf(root, index))).toHaveLength(0);

    section.setAdministered(NO_ORGANIZATION_MARKS);
    expect(checkbox.disabled).toBe(false);
    expect(field.classList.contains("organization-administered")).toBe(false);
    expect(badgesOf(field)).toHaveLength(0);
  });

  it("does not lock the tag colour checkbox for a rule mark", () => {
    const { section, root } = make();
    section.setAdministered(marksOf([["dev", "fixed"]]));

    expect(byId(root, "options-tag-prefer-color").disabled).toBe(false);
  });
});
