import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { providerCopy } from "../src/application/provider-ui";
import {
  createTagsSettingsSection,
  ruleDropTarget,
  tagCountsOf,
  type TagCount,
} from "../src/application/tags-settings-section";
import {
  MAX_TAG_RULES,
  validateTagRules,
  type TagRule,
} from "../src/domain/ui-settings";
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

const make = (
  rules: readonly TagRule[] = [],
  tags: readonly TagCount[] = [],
  preferTagColor = false,
) => {
  const saved: TagRule[][] = [];
  const preferences: boolean[] = [];
  const section = createTagsSettingsSection({
    locale: "en",
    rules,
    preferTagColor,
    loadTags: async () => tags,
    onRulesChange: (next) => {
      saved.push([...next]);
    },
    onPreferTagColorChange: (next) => {
      preferences.push(next);
    },
  });
  const root = asFake(section.element);
  return { section, root, saved, preferences };
};

const addTag = (root: FakeElement, value: string): void => {
  byId(root, "options-tag-add").value = value;
  byId(root, "options-tag-add-button").dispatch("click");
};

const priorityOf = (root: FakeElement, tag: string, value: string): void => {
  const input = byId(root, `options-tag-rule-${tag}-priority`);
  input.value = value;
  input.dispatch("change");
};

describe("the tags section's rules list", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  it("adds a rule for a tag typed with spaces and capitals, listed always, and clears the field", () => {
    const { root, saved } = make();

    addTag(root, "  Admin ");

    expect(saved).toEqual([[{ tag: "admin", listed: "always" }]]);
    expect(byId(root, "options-tag-add").value).toBe("");
    expect(validateTagRules(saved[0])).toBe(true);
  });

  it("adds a rule when Enter is pressed in the tag field", () => {
    const { root, saved } = make();
    const input = byId(root, "options-tag-add");

    input.value = "readonly";
    input.dispatch("keydown", {
      key: "Enter",
      preventDefault: () => undefined,
    });

    expect(saved).toEqual([[{ tag: "readonly", listed: "always" }]]);
  });

  it("refuses a tag outside the grammar, a duplicate, and a rule beyond the maximum, saving nothing", () => {
    const { root, saved } = make([{ tag: "admin", listed: "search" }]);
    const error = byId(root, "options-tag-add-error");

    addTag(root, "has space");
    expect(error.textContent).toBe(copy.tagAddInvalid);
    expect(byId(root, "options-tag-add").getAttribute("aria-invalid")).toBe(
      "true",
    );

    addTag(root, "ADMIN");
    expect(error.textContent).toBe(copy.tagAddDuplicate("admin"));

    const full = Array.from(
      { length: MAX_TAG_RULES },
      (_, index) => ({ tag: `tag-${index}`, listed: "always" }) as TagRule,
    );
    const fullMake = make(full);
    addTag(fullMake.root, "one-more");
    expect(byId(fullMake.root, "options-tag-add-error").textContent).toBe(
      copy.tagAddFull(MAX_TAG_RULES),
    );

    expect(saved).toEqual([]);
    expect(fullMake.saved).toEqual([]);
  });

  it("deletes a rule and saves the rest in their order", () => {
    const { root, saved } = make([
      { tag: "admin", listed: "always" },
      { tag: "readonly", listed: "search" },
    ]);

    byLabel(root, copy.tagRuleDeleteFor("admin")).dispatch("click");

    expect(saved).toEqual([[{ tag: "readonly", listed: "search" }]]);
  });

  it("moves a rule up and down, saving the whole new order, and keeps the moved rule's button usable", () => {
    const { root, saved } = make([
      { tag: "admin", listed: "always" },
      { tag: "readonly", listed: "always" },
      { tag: "customer-config", listed: "always" },
    ]);

    byLabel(root, copy.tagRuleMoveUpFor("readonly")).dispatch("click");
    expect(saved.at(-1)?.map((rule) => rule.tag)).toEqual([
      "readonly",
      "admin",
      "customer-config",
    ]);
    expect(byLabel(root, copy.tagRuleMoveUpFor("readonly")).disabled).toBe(
      true,
    );

    byLabel(root, copy.tagRuleMoveDownFor("readonly")).dispatch("click");
    expect(saved.at(-1)?.map((rule) => rule.tag)).toEqual([
      "admin",
      "readonly",
      "customer-config",
    ]);
    expect(validateTagRules(saved.at(-1))).toBe(true);
  });

  it("saves a changed listing from the select", () => {
    const { root, saved } = make([{ tag: "admin", listed: "always" }]);
    const select = byId(root, "options-tag-rule-admin-listed");

    select.value = "search";
    select.dispatch("change");

    expect(saved).toEqual([[{ tag: "admin", listed: "search" }]]);
  });

  it("saves a colour as #rrggbb and removes the key when no colour is chosen", () => {
    const { root, saved } = make([{ tag: "admin", listed: "always" }]);
    const noColor = byId(root, "options-tag-rule-admin-no-color");
    const color = byId(root, "options-tag-rule-admin-color");

    noColor.checked = false;
    noColor.dispatch("change");
    expect(color.disabled).toBe(false);
    expect(saved.at(-1)).toEqual([
      { tag: "admin", listed: "always", color: "#808080" },
    ]);

    color.value = "#ABCDEF";
    color.dispatch("change");
    expect(saved.at(-1)).toEqual([
      { tag: "admin", listed: "always", color: "#abcdef" },
    ]);

    noColor.checked = true;
    noColor.dispatch("change");
    expect(color.disabled).toBe(true);
    expect(byId(root, "options-tag-rule-admin-color-code").disabled).toBe(true);
    expect(saved.at(-1)).toEqual([{ tag: "admin", listed: "always" }]);
    expect("color" in saved.at(-1)![0]).toBe(false);
  });

  it("takes a typed colour code, keeps the swatch in step, and refuses a code it cannot read", () => {
    const { root, saved } = make([
      { tag: "admin", listed: "always", color: "#808080" },
    ]);
    const color = byId(root, "options-tag-rule-admin-color");
    const code = byId(root, "options-tag-rule-admin-color-code");
    const error = byId(root, "options-tag-rule-admin-color-code-error");

    expect(code.value).toBe("#808080");

    code.value = " 1A73E8 ";
    code.dispatch("change");
    expect(saved.at(-1)).toEqual([
      { tag: "admin", listed: "always", color: "#1a73e8" },
    ]);
    expect(code.value).toBe("#1a73e8");
    expect(color.value).toBe("#1a73e8");

    code.value = "#f0a";
    code.dispatch("change");
    expect(saved.at(-1)).toEqual([
      { tag: "admin", listed: "always", color: "#ff00aa" },
    ]);

    const before = saved.length;
    code.value = "red";
    code.dispatch("change");
    expect(saved.length).toBe(before);
    expect(error.textContent).toBe(copy.tagRuleColorInvalid);
    expect(code.getAttribute("aria-invalid")).toBe("true");

    color.value = "#00FF00";
    color.dispatch("change");
    expect(code.value).toBe("#00ff00");
    expect(error.textContent).toBe("");
    expect(code.getAttribute("aria-invalid")).toBeNull();
  });

  it("saves a whole-number priority, clears it when empty, and refuses anything else with an inline error", () => {
    const { root, saved } = make([{ tag: "admin", listed: "always" }]);

    priorityOf(root, "admin", "-5");
    expect(saved.at(-1)).toEqual([
      { tag: "admin", listed: "always", priority: -5 },
    ]);

    const countBefore = saved.length;
    priorityOf(root, "admin", "abc");
    priorityOf(root, "admin", "1000001");
    priorityOf(root, "admin", "1.5");
    expect(saved.length).toBe(countBefore);
    const input = byId(root, "options-tag-rule-admin-priority");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(
      walk(root).some(
        (node) => node.textContent === copy.tagRulePriorityInvalid(1_000_000),
      ),
    ).toBe(true);

    priorityOf(root, "admin", "");
    expect(saved.at(-1)).toEqual([{ tag: "admin", listed: "always" }]);
    expect("priority" in saved.at(-1)![0]).toBe(false);
  });

  it("names every control in a rule row after its tag, since the visible captions are column headers", () => {
    const { root } = make([
      { tag: "admin", listed: "always", color: "#112233" },
      { tag: "readonly", listed: "search", priority: 2 },
    ]);
    const rows = byId(root, "options-tag-rules").children;
    expect(rows).toHaveLength(2);
    for (const [index, tag] of ["admin", "readonly"].entries()) {
      const controls = walk(rows[index]).filter((node) =>
        ["input", "select", "button"].includes(node.tagName),
      );
      expect(controls.length).toBeGreaterThan(0);
      for (const control of controls)
        expect(control.getAttribute("aria-label") ?? "").toContain(tag);
    }
  });

  it("re-renders from rules that arrive from elsewhere, without saving them again", () => {
    const { section, root, saved } = make();

    section.setRules([{ tag: "readonly", listed: "search" }]);

    expect(saved).toEqual([]);
    expect(byLabel(root, copy.tagRuleDeleteFor("readonly"))).toBeDefined();
    expect(byId(root, "options-tag-rule-readonly-listed").value).toBe("search");
  });
});

describe("the tags section's table of rules and tags in the configuration", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const rowsOf = (root: FakeElement) =>
    byId(root, "options-tag-rules").children.map((row) => ({
      tag: row.children[1].children[0].textContent,
      count: row.children[2].textContent,
    }));

  it("lists rule tags in rule order, then tags without a rule by count, with a missing rule tag counted 0", async () => {
    const { section, root, saved } = make(
      [
        { tag: "zz-rule", listed: "always" },
        { tag: "admin", listed: "search" },
      ],
      tagCountsOf([
        { tags: ["admin", "customer-config"] },
        { tags: ["admin"] },
        { tags: ["readonly"] },
        { tags: ["readonly", "zz"] },
        { tags: ["readonly"] },
      ]),
    );
    await section.refresh();

    expect(rowsOf(root)).toEqual([
      { tag: "zz-rule", count: "0" },
      { tag: "admin", count: "2" },
      { tag: "readonly", count: "3" },
      { tag: "customer-config", count: "1" },
      { tag: "zz", count: "1" },
    ]);
    const unruled = byId(root, "options-tag-rules").children[2];
    expect(
      walk(unruled)
        .filter((node) => ["input", "select", "button"].includes(node.tagName))
        .map((node) => node.getAttribute("aria-label")),
    ).toEqual([copy.tagAddRuleFor("readonly")]);
    expect(saved).toEqual([]);
  });

  it("turns a tag without a rule into the last rule row when its add button is pressed", async () => {
    const { section, root, saved } = make(
      [{ tag: "admin", listed: "search" }],
      tagCountsOf([
        { tags: ["readonly"] },
        { tags: ["readonly"] },
        { tags: ["customer-config"] },
      ]),
    );
    await section.refresh();

    byLabel(root, copy.tagAddRuleFor("customer-config")).dispatch("click");

    expect(saved).toEqual([
      [
        { tag: "admin", listed: "search" },
        { tag: "customer-config", listed: "always" },
      ],
    ]);
    expect(rowsOf(root).map((row) => row.tag)).toEqual([
      "admin",
      "customer-config",
      "readonly",
    ]);
    expect(
      byLabel(root, copy.tagRuleMoveDownFor("customer-config")).disabled,
    ).toBe(true);
    expect(byLabel(root, copy.tagRuleMoveDownFor("admin")).disabled).toBe(
      false,
    );
  });

  it("keeps moving rules among the rule rows only, never past a tag without a rule", async () => {
    const { section, root, saved } = make(
      [
        { tag: "admin", listed: "always" },
        { tag: "readonly", listed: "always" },
      ],
      tagCountsOf([{ tags: ["ops"] }]),
    );
    await section.refresh();

    expect(byLabel(root, copy.tagRuleMoveDownFor("readonly")).disabled).toBe(
      true,
    );
    byLabel(root, copy.tagRuleMoveDownFor("readonly")).dispatch("click");
    expect(saved).toEqual([]);

    byLabel(root, copy.tagRuleMoveDownFor("admin")).dispatch("click");
    expect(saved.at(-1)?.map((rule) => rule.tag)).toEqual([
      "readonly",
      "admin",
    ]);
    expect(rowsOf(root).map((row) => row.tag)).toEqual([
      "readonly",
      "admin",
      "ops",
    ]);
  });

  it("updates the counts when the configuration changes", async () => {
    let tags = tagCountsOf([{ tags: ["admin"] }]);
    const section = createTagsSettingsSection({
      locale: "en",
      rules: [{ tag: "admin", listed: "always" }],
      preferTagColor: false,
      loadTags: async () => tags,
      onRulesChange: () => undefined,
      onPreferTagColorChange: () => undefined,
    });
    const root = asFake(section.element);
    await section.refresh();
    expect(rowsOf(root)).toEqual([{ tag: "admin", count: "1" }]);

    tags = tagCountsOf([{ tags: ["admin"] }, { tags: ["admin", "ops"] }]);
    await section.refresh();
    expect(rowsOf(root)).toEqual([
      { tag: "admin", count: "2" },
      { tag: "ops", count: "1" },
    ]);
  });

  it("hides the table and says so, in words, when there are neither rules nor tags", async () => {
    const { section, root } = make();
    await section.refresh();

    expect(byId(root, "options-tag-rules").children).toEqual([]);
    expect(
      walk(root).some(
        (node) => node.textContent === copy.tagRulesEmpty && !node.hidden,
      ),
    ).toBe(true);
  });
});

describe("tagCountsOf", () => {
  it("counts the profiles carrying each tag, most first, then by name", () => {
    expect(
      tagCountsOf([
        { tags: ["readonly", "zz"] },
        { tags: ["admin", "readonly"] },
        { tags: ["customer-config"] },
        { tags: ["admin", "customer-config"] },
        { tags: ["readonly"] },
      ]),
    ).toEqual([
      { tag: "readonly", count: 3 },
      { tag: "admin", count: 2 },
      { tag: "customer-config", count: 2 },
      { tag: "zz", count: 1 },
    ]);
  });
});

describe("the tags section's tag colour setting", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  it("starts from the saved value and reports a change to it without saving rules", () => {
    expect(
      byId(make([], [], true).root, "options-tag-prefer-color").checked,
    ).toBe(true);
    expect(byId(make().root, "options-tag-prefer-color").checked).toBe(false);

    const { root, saved, preferences } = make();
    const input = byId(root, "options-tag-prefer-color");
    input.checked = true;
    input.dispatch("change");

    expect(preferences).toEqual([true]);
    expect(saved).toEqual([]);
  });

  it("does not report a value that arrives from elsewhere", () => {
    const { section, root, saved, preferences } = make();
    section.setPreferTagColor(true);

    expect(byId(root, "options-tag-prefer-color").checked).toBe(true);
    expect(preferences).toEqual([]);
    expect(saved).toEqual([]);
  });

  it("keeps the checkbox, the helps and their order when rules are rebuilt", () => {
    const { section, root } = make();
    const before = byId(root, "options-tag-prefer-color");
    section.setPreferTagColor(true);
    section.setRules([{ tag: "admin", listed: "always" }]);
    addTag(root, "ops");

    expect(byId(root, "options-tag-prefer-color")).toBe(before);
    expect(before.checked).toBe(true);
    expect(root.children.map((child) => child.tagName)).toEqual([
      "div",
      "p",
      "div",
      "div",
    ]);
    expect(root.children[0].className).toBe("options-row");
    expect(root.children[0].children.map((child) => child.tagName)).toEqual([
      "h2",
      "span",
      "a",
    ]);
    expect(
      walk(root.children[2]).some(
        (node) => node.id === "options-tag-prefer-color",
      ),
    ).toBe(true);
    expect(root.children[3].children[0].className).toBe("options-row");
    expect(
      root.children[3].children[0].children.map((child) => child.tagName),
    ).toEqual(["h3", "span"]);
    expect(
      walk(root).some(
        (node) => node.tagName === "details" || node.tagName === "summary",
      ),
    ).toBe(false);
  });

  it("shows the caption, help and help text in the new locale", () => {
    const { section, root } = make();
    const rulesTitle = root.children[3].children[0].children[0];
    section.setLocale("ja");
    const ja = providerCopy("ja");

    const field = root.children[2];
    expect(
      walk(field).find((node) => node.tagName === "span")?.textContent,
    ).toBe(ja.tagPreferColorLabel);
    expect(byId(root, "options-help-tag-prefer-color-text").textContent).toBe(
      ja.tagPreferColorHelp,
    );
    expect(byId(root, "options-help-tags").getAttribute("aria-label")).toBe(
      ja.helpButtonLabel(ja.sectionTags),
    );
    expect(byId(root, "options-help-tags-text").textContent).toBe(
      ja.featureHelp.tagFilter,
    );
    expect(
      byId(root, "options-help-tag-rules").getAttribute("aria-label"),
    ).toBe(ja.helpButtonLabel(ja.tagRulesTitle));
    expect(byId(root, "options-help-tag-rules-text").textContent).toBe(
      ja.tagsDetail,
    );
    expect(root.children[3].children[0].children[0]).toBe(rulesTitle);
    expect(rulesTitle.textContent).toBe(ja.tagRulesTitle);
    expect(root.children[0].children[0].textContent).toBe(ja.sectionTags);
    expect(root.children[1].textContent).toBe(ja.tagsIntro);
    expect(walk(root.children[0].children[0])).toHaveLength(1);
  });
});

describe("reordering tag rules by dragging and from the keyboard", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const ROW_HEIGHT = 20;

  const tagsOf = (root: FakeElement) =>
    byId(root, "options-tag-rules").children.map(
      (row) => row.children[1].children[0].textContent,
    );

  const laidOut = (root: FakeElement): void => {
    for (const [index, row] of byId(
      root,
      "options-tag-rules",
    ).children.entries())
      Object.assign(row, {
        getBoundingClientRect: () => ({
          top: index * ROW_HEIGHT,
          height: ROW_HEIGHT,
        }),
      });
  };

  const gripOf = (root: FakeElement, tag: string): FakeElement =>
    Object.assign(byLabel(root, copy.tagRuleReorderFor(tag)), {
      setPointerCapture: () => undefined,
    });

  const pointer = (clientY: number) => ({
    pointerId: 1,
    isPrimary: true,
    button: 0,
    clientY,
    preventDefault: () => undefined,
  });

  const key = (name: string, altKey = true) => ({
    key: name,
    altKey,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    preventDefault: () => undefined,
  });

  const statusOf = (root: FakeElement): FakeElement => {
    const found = walk(root).find(
      (node) => node.getAttribute("aria-live") === "polite",
    );
    if (!found) throw new Error("no live region");
    return found;
  };

  const threeRulesAndATag = async () => {
    const made = make(
      [
        { tag: "admin", listed: "always" },
        { tag: "readonly", listed: "always" },
        { tag: "customer-config", listed: "always" },
      ],
      tagCountsOf([{ tags: ["ops"] }]),
    );
    await made.section.refresh();
    laidOut(made.root);
    return made;
  };

  it("drops between rule rows by the row middles, and past the last rule row only at the end of the rules", () => {
    const middles = [10, 30, 50];

    expect(ruleDropTarget(0, middles, 35)).toEqual({ slot: 2, index: 1 });
    expect(ruleDropTarget(2, middles, 20)).toEqual({ slot: 1, index: 1 });
    expect(ruleDropTarget(2, middles, -100)).toEqual({ slot: 0, index: 0 });
    expect(ruleDropTarget(0, middles, 10_000)).toEqual({ slot: 3, index: 2 });
  });

  it("moves a rule dragged below the tags without a rule to the end of the rules, and says where", async () => {
    const { root, saved } = await threeRulesAndATag();
    const grip = gripOf(root, "admin");

    grip.dispatch("pointerdown", pointer(10));
    grip.dispatch("pointermove", pointer(500));
    grip.dispatch("pointerup", pointer(500));

    expect(saved).toEqual([
      [
        { tag: "readonly", listed: "always" },
        { tag: "customer-config", listed: "always" },
        { tag: "admin", listed: "always" },
      ],
    ]);
    expect(tagsOf(root)).toEqual([
      "readonly",
      "customer-config",
      "admin",
      "ops",
    ]);
    expect(statusOf(root).textContent).toBe(copy.tagRuleMovedTo("admin", 3));
  });

  it("leaves the order alone and saves nothing when Escape is pressed during a drag", async () => {
    const { root, saved } = await threeRulesAndATag();
    const grip = gripOf(root, "admin");

    grip.dispatch("pointerdown", pointer(10));
    grip.dispatch("pointermove", pointer(45));
    expect(
      walk(root).some((node) => node.classList.contains("tag-rule-lifted")),
    ).toBe(true);
    grip.dispatch("keydown", key("Escape", false));
    grip.dispatch("pointermove", pointer(55));
    grip.dispatch("pointerup", pointer(55));

    expect(saved).toEqual([]);
    expect(tagsOf(root)).toEqual([
      "admin",
      "readonly",
      "customer-config",
      "ops",
    ]);
    expect(
      walk(root).some(
        (node) =>
          node.classList.contains("tag-rule-lifted") ||
          node.classList.contains("tag-rule-drop-before") ||
          node.classList.contains("tag-rule-drop-after"),
      ),
    ).toBe(false);
    expect(statusOf(root).textContent).toBe("");
  });

  it("moves a rule one step with Alt+Arrow on its handle, keeps focus on that handle, and does nothing at either end", async () => {
    const { root, saved } = await threeRulesAndATag();

    gripOf(root, "admin").dispatch("keydown", key("ArrowUp"));
    gripOf(root, "customer-config").dispatch("keydown", key("ArrowDown"));
    gripOf(root, "admin").dispatch("keydown", key("ArrowDown", false));
    expect(saved).toEqual([]);
    expect(statusOf(root).textContent).toBe("");

    gripOf(root, "admin").dispatch("keydown", key("ArrowDown"));

    expect(saved.at(-1)?.map((rule) => rule.tag)).toEqual([
      "readonly",
      "admin",
      "customer-config",
    ]);
    expect(document.activeElement).toBe(
      byLabel(root, copy.tagRuleReorderFor("admin")),
    );
    expect(statusOf(root).textContent).toBe(copy.tagRuleMovedTo("admin", 2));
  });
});
