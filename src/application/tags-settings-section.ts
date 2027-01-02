import {
  MAX_PROFILE_PRIORITY,
  isProfileColor,
  isProfilePriority,
  isProfileTag,
} from "../domain/configuration";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../domain/organization-record";
import type { Locale } from "../domain/locale";
import { parseTagMatch, type TagMatchParse } from "../domain/tag-match";
import { sameValue } from "../domain/organization-merge";
import { matchesProfile, type MatchSubject } from "../domain/tag-rules";
import {
  MAX_TAG_RULES,
  TAG_LISTINGS,
  validateTagRules,
  type TagListing,
  type TagRule,
} from "../domain/ui-settings";
import {
  markAdministered,
  markFromOrganization,
  organizationCopy,
} from "./organization-copy";
import { createGuideLink } from "./guide-link";
import { createOptionsHelp } from "./options-help";
import { providerCopy } from "./provider-ui";

export interface TagCount {
  tag: string;
  count: number;
}

export type TagSubject = MatchSubject & { tags: readonly string[] };

export const tagCountsOf = (
  profiles: readonly { readonly tags: readonly string[] }[],
): TagCount[] => {
  const counts = new Map<string, number>();
  for (const profile of profiles)
    for (const tag of new Set(profile.tags))
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return [...counts]
    .map(([tag, count]) => ({ tag, count }))
    .sort(
      (left, right) =>
        right.count - left.count || left.tag.localeCompare(right.tag),
    );
};

export interface TagsSettingsSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setRules(rules: readonly TagRule[]): void;
  setPreferTagColor(preferTagColor: boolean): void;
  setAdministered(marks: OrganizationMarks): void;
  refresh(): Promise<void>;
}

interface RuleEdit {
  listed?: TagListing;
  color?: string | null;
  priority?: number | null;
  match?: string | null;
}

interface FocusKeep {
  label: string;
  value: string | null;
  start: number | null;
  end: number | null;
}

const NEW_RULE_COLOR = "#808080";

const DRAG_THRESHOLD = 4;

export interface RuleDropTarget {
  slot: number;
  index: number;
}

export const ruleDropTarget = (
  from: number,
  rowMiddles: readonly number[],
  pointerY: number,
): RuleDropTarget => {
  const slot = rowMiddles.filter((middle) => middle < pointerY).length;
  return { slot, index: slot > from ? slot - 1 : slot };
};

interface RuleDrag {
  tag: string;
  from: number;
  pointerId: number;
  startY: number;
  active: boolean;
  target: RuleDropTarget;
}

const ruleOf = (
  tag: string,
  listed: TagListing,
  color: string | null,
  priority: number | null,
  match: string | undefined,
): TagRule => ({
  tag,
  listed,
  ...(color === null ? {} : { color }),
  ...(priority === null ? {} : { priority }),
  ...(match === undefined ? {} : { match }),
});

const parsePriority = (text: string): number | null | undefined => {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  if (!/^-?\d+$/.test(trimmed)) return undefined;
  const value = Number(trimmed);
  return isProfilePriority(value) ? value : undefined;
};

const parseColorCode = (text: string): string | undefined => {
  const digits = text.trim().replace(/^#/, "").toLowerCase();
  const value =
    digits.length === 3
      ? `#${[...digits].map((digit) => digit + digit).join("")}`
      : `#${digits}`;
  return isProfileColor(value) ? value : undefined;
};

export const createTagsSettingsSection = (options: {
  locale: Locale;
  rules: readonly TagRule[];
  preferTagColor: boolean;
  loadProfiles: () => Promise<readonly TagSubject[]>;
  providersTagging: (tag: string) => readonly string[];
  onRulesChange: (rules: readonly TagRule[]) => void;
  onPreferTagColorChange: (preferTagColor: boolean) => void;
}): TagsSettingsSection => {
  let locale = options.locale;
  let rules: readonly TagRule[] = options.rules;
  let marks: OrganizationMarks = NO_ORGANIZATION_MARKS;
  let tags: readonly TagCount[] = [];
  let subjects: readonly TagSubject[] = [];
  const matchDrafts = new Map<string, string>();
  const countCells = new Map<string, HTMLTableCellElement>();
  const matchCounters = new Map<string, () => void>();
  const edited = new WeakSet<HTMLElement>();
  let shown = "";
  const copy = () => providerCopy(locale);

  const section = document.createElement("section");
  section.id = "options-tags";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "options-tags-title");

  const title = document.createElement("h2");
  title.id = "options-tags-title";
  const titleHelp = createOptionsHelp("options-help-tags", ["tag-filter"]);
  const guide = createGuideLink(locale, "customize#tag-rules");
  const titleRow = document.createElement("div");
  titleRow.className = "options-row";
  titleRow.append(title, titleHelp.element, guide.element);
  const intro = document.createElement("p");
  intro.className = "options-intro";
  section.append(titleRow, intro);

  const preferField = document.createElement("div");
  preferField.className = "options-field options-check options-row";
  const preferLabel = document.createElement("label");
  preferLabel.htmlFor = "options-tag-prefer-color";
  const preferCaption = document.createElement("span");
  const preferInput = document.createElement("input");
  preferInput.id = "options-tag-prefer-color";
  preferInput.type = "checkbox";
  preferInput.checked = options.preferTagColor;
  const preferHelp = createOptionsHelp("options-help-tag-prefer-color", []);
  preferInput.setAttribute(
    "aria-describedby",
    "options-help-tag-prefer-color-text",
  );
  preferLabel.append(preferInput, preferCaption);
  preferField.append(preferLabel, preferHelp.element);
  preferInput.addEventListener("change", () => {
    options.onPreferTagColorChange(preferInput.checked);
  });
  section.append(preferField);

  const applyMarks = (): void => {
    markAdministered(
      preferField,
      [preferInput],
      marks.settings.has("preferTagColor")
        ? organizationCopy(locale).administered
        : null,
    );
  };

  const rulesBlock = document.createElement("div");
  const rulesTitle = document.createElement("h3");
  const rulesHelp = createOptionsHelp("options-help-tag-rules", [
    "tag-listing",
    "tag-color",
  ]);
  const rulesTitleRow = document.createElement("div");
  rulesTitleRow.className = "options-row";
  rulesTitleRow.append(rulesTitle, rulesHelp.element);
  const headCell = (): HTMLTableCellElement => {
    const cell = document.createElement("th");
    cell.setAttribute("scope", "col");
    return cell;
  };
  const tagHead = headCell();
  const listedHead = headCell();
  const colorHead = headCell();
  const priorityHead = headCell();
  const priorityCaption = document.createElement("span");
  const priorityHelp = createOptionsHelp("options-help-tag-rule-priority", []);
  const priorityHeadRow = document.createElement("div");
  priorityHeadRow.className = "options-row";
  priorityHeadRow.append(priorityCaption, priorityHelp.element);
  priorityHead.append(priorityHeadRow);
  const countHead = headCell();
  const countCaption = document.createElement("span");
  const countHelp = createOptionsHelp("options-help-tag-profile-count", []);
  const countHeadRow = document.createElement("div");
  countHeadRow.className = "options-row";
  countHeadRow.append(countCaption, countHelp.element);
  countHead.append(countHeadRow);
  const actionsHead = headCell();
  const gripHead = document.createElement("td");
  gripHead.className = "tag-rule-grip-cell";
  const headRow = document.createElement("tr");
  tagHead.className = "tag-rule-name";
  countHead.className = "tag-rule-count";
  actionsHead.className = "tag-rule-actions";
  headRow.append(
    gripHead,
    tagHead,
    countHead,
    listedHead,
    colorHead,
    priorityHead,
    actionsHead,
  );
  const rulesHead = document.createElement("thead");
  rulesHead.append(headRow);
  const rulesList = document.createElement("tbody");
  rulesList.id = "options-tag-rules";
  const rulesTable = document.createElement("table");
  rulesTable.className = "data-table tag-rules-table";
  rulesTable.append(rulesHead, rulesList);
  const rulesScroll = document.createElement("div");
  rulesScroll.className = "tag-rules-scroll";
  rulesScroll.append(rulesTable);
  const rulesEmpty = document.createElement("p");
  rulesEmpty.className = "field-help";
  const matchHint = document.createElement("p");
  matchHint.id = "options-tag-rule-match-hint";
  matchHint.className = "field-help";

  const addField = document.createElement("div");
  addField.className = "options-field tag-add";
  const addLabel = document.createElement("label");
  addLabel.htmlFor = "options-tag-add";
  const addInput = document.createElement("input");
  addInput.id = "options-tag-add";
  addInput.type = "text";
  addInput.spellcheck = false;
  const addHelp = createOptionsHelp("options-help-tag-add", []);
  const addError = document.createElement("p");
  addError.id = "options-tag-add-error";
  addError.className = "field-error";
  addError.setAttribute("role", "alert");
  addInput.setAttribute(
    "aria-describedby",
    `options-help-tag-add-text ${addError.id}`,
  );
  const addButton = document.createElement("button");
  addButton.id = "options-tag-add-button";
  addButton.type = "button";
  const addRow = document.createElement("div");
  addRow.className = "options-row";
  addRow.append(addLabel, addHelp.element, addInput, addButton);
  addField.append(addRow, addError);

  const moveStatus = document.createElement("p");
  moveStatus.className = "visually-hidden";
  moveStatus.setAttribute("aria-live", "polite");

  rulesBlock.append(
    rulesTitleRow,
    rulesScroll,
    rulesEmpty,
    matchHint,
    addField,
    moveStatus,
  );

  section.append(rulesBlock);

  const moveControls = new Map<
    string,
    {
      grip: HTMLButtonElement;
      up: HTMLButtonElement;
      down: HTMLButtonElement;
    }
  >();
  let ruleRows: HTMLTableRowElement[] = [];
  let drag: RuleDrag | null = null;
  const listedSelects = new Map<string, HTMLSelectElement>();

  const showAddError = (message: string | null): void => {
    addError.textContent = message ?? "";
    if (message) addInput.setAttribute("aria-invalid", "true");
    else addInput.removeAttribute("aria-invalid");
  };

  const commit = (next: readonly TagRule[]): boolean => {
    if (!validateTagRules(next)) return false;
    rules = next;
    options.onRulesChange(next);
    return true;
  };

  const currentRule = (tag: string): TagRule | undefined =>
    rules.find((rule) => rule.tag === tag);

  const editRule = (tag: string, edit: RuleEdit): boolean => {
    const current = currentRule(tag);
    if (!current) return false;
    const color =
      edit.color !== undefined ? edit.color : (current.color ?? null);
    const priority =
      edit.priority !== undefined ? edit.priority : (current.priority ?? null);
    const match =
      edit.match !== undefined ? (edit.match ?? undefined) : current.match;
    const next = ruleOf(
      tag,
      edit.listed ?? current.listed,
      color,
      priority,
      match,
    );
    return commit(rules.map((rule) => (rule.tag === tag ? next : rule)));
  };

  const addRule = (tag: string): boolean => {
    const text = copy();
    if (!isProfileTag(tag)) {
      showAddError(text.tagAddInvalid);
      return false;
    }
    if (currentRule(tag)) {
      showAddError(text.tagAddDuplicate(tag));
      return false;
    }
    if (rules.length >= MAX_TAG_RULES) {
      showAddError(text.tagAddFull(MAX_TAG_RULES));
      return false;
    }
    if (!commit([...rules, { tag, listed: "always" }])) return false;
    showAddError(null);
    render();
    return true;
  };

  const countOf = (tag: string): number =>
    tags.find((entry) => entry.tag === tag)?.count ?? 0;

  const nameCellOf = (tag: string): HTMLTableCellElement => {
    const cell = document.createElement("th");
    cell.setAttribute("scope", "row");
    cell.className = "tag-rule-name";
    const name = document.createElement("span");
    name.textContent = tag;
    cell.append(name);
    return cell;
  };

  const paintCountCell = (cell: HTMLTableCellElement, tag: string): void => {
    const count = countOf(tag);
    cell.className =
      count === 0 ? "tag-rule-count tag-rule-count-none" : "tag-rule-count";
    cell.textContent = String(count);
  };

  const countCellOf = (tag: string): HTMLTableCellElement => {
    const cell = document.createElement("td");
    countCells.set(tag, cell);
    paintCountCell(cell, tag);
    return cell;
  };

  const deleteRule = (tag: string): void => {
    matchDrafts.delete(tag);
    if (commit(rules.filter((rule) => rule.tag !== tag))) render();
  };

  const moveRule = (
    tag: string,
    target: number,
    focus: "up" | "down" | "grip",
  ): void => {
    const index = rules.findIndex((rule) => rule.tag === tag);
    if (index < 0 || target < 0 || target >= rules.length) return;
    if (target === index) return;
    const next = [...rules];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    if (!commit(next)) return;
    render();
    moveStatus.textContent = copy().tagRuleMovedTo(tag, target + 1);
    const controls = moveControls.get(tag);
    if (!controls) return;
    if (focus === "grip") {
      controls.grip.focus();
      return;
    }
    const preferred = focus === "up" ? controls.up : controls.down;
    const other = focus === "up" ? controls.down : controls.up;
    (preferred.disabled ? other : preferred).focus();
  };

  const showDrop = (target: RuleDropTarget | null): void => {
    const last = ruleRows.length - 1;
    for (const [index, row] of ruleRows.entries()) {
      row.classList.toggle("tag-rule-drop-before", target?.slot === index);
      row.classList.toggle(
        "tag-rule-drop-after",
        index === last && target?.slot === ruleRows.length,
      );
    }
  };

  const endDrag = (): void => {
    if (!drag) return;
    ruleRows[drag.from]?.classList.remove("tag-rule-lifted");
    rulesTable.classList.remove("tag-rules-dragging");
    showDrop(null);
    drag = null;
  };

  const dropTargetAt = (from: number, pointerY: number): RuleDropTarget =>
    ruleDropTarget(
      from,
      ruleRows.map((row) => {
        const box = row.getBoundingClientRect();
        return box.top + box.height / 2;
      }),
      pointerY,
    );

  const startDrag = (
    tag: string,
    grip: HTMLButtonElement,
    event: PointerEvent,
  ): void => {
    if (!event.isPrimary || event.button !== 0 || grip.disabled) return;
    const from = rules.findIndex((rule) => rule.tag === tag);
    if (from < 0) return;
    event.preventDefault();
    endDrag();
    grip.setPointerCapture(event.pointerId);
    grip.focus();
    drag = {
      tag,
      from,
      pointerId: event.pointerId,
      startY: event.clientY,
      active: false,
      target: { slot: from, index: from },
    };
  };

  const followDrag = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (!drag.active) {
      if (Math.abs(event.clientY - drag.startY) < DRAG_THRESHOLD) return;
      drag.active = true;
      ruleRows[drag.from]?.classList.add("tag-rule-lifted");
      rulesTable.classList.add("tag-rules-dragging");
    }
    drag.target = dropTargetAt(drag.from, event.clientY);
    showDrop(drag.target.index === drag.from ? null : drag.target);
  };

  const finishDrag = (event: PointerEvent): void => {
    if (!drag || event.pointerId !== drag.pointerId) return;
    const { tag, from, active } = drag;
    const target = active ? dropTargetAt(from, event.clientY) : null;
    endDrag();
    if (target) moveRule(tag, target.index, "grip");
  };

  const gripKey = (tag: string, event: KeyboardEvent): void => {
    if (drag) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      endDrag();
      return;
    }
    if (!event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
      return;
    const step =
      event.key === "ArrowUp" ? -1 : event.key === "ArrowDown" ? 1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = rules.findIndex((rule) => rule.tag === tag);
    moveRule(tag, index + step, "grip");
  };

  const ruleRow = (rule: TagRule, index: number): HTMLTableRowElement => {
    const text = copy();
    const tag = rule.tag;
    const named = (control: string): string =>
      text.tagRuleControlFor(control, tag);

    const row = document.createElement("tr");
    const nameCell = nameCellOf(tag);

    const draft = matchDrafts.get(tag);
    const matchInput = document.createElement("input");
    matchInput.id = `options-tag-rule-${tag}-match`;
    matchInput.type = "text";
    matchInput.spellcheck = false;
    matchInput.autocomplete = "off";
    matchInput.setAttribute("aria-label", named(text.tagMatch));
    matchInput.value = draft ?? rule.match ?? "";
    const matchCount = document.createElement("p");
    matchCount.id = `options-tag-rule-${tag}-match-count`;
    matchCount.className = "field-help";
    const fromProvider = document.createElement("p");
    fromProvider.id = `options-tag-rule-${tag}-from-provider`;
    fromProvider.className = "field-help";
    const matchError = document.createElement("p");
    matchError.id = `options-tag-rule-${tag}-match-error`;
    matchError.className = "field-error";
    matchError.setAttribute("role", "alert");
    matchInput.setAttribute(
      "aria-describedby",
      `${matchHint.id} ${fromProvider.id} ${matchCount.id} ${matchError.id}`,
    );
    const matchBlock = document.createElement("div");
    matchBlock.className = "tag-rule-match";
    matchBlock.append(matchInput, fromProvider, matchCount, matchError);
    nameCell.append(matchBlock);

    const paintCount = (): void => {
      const providers = options.providersTagging(tag);
      fromProvider.hidden = providers.length === 0;
      fromProvider.textContent =
        providers.length === 0
          ? ""
          : text.tagFromProvider(new Intl.ListFormat(locale).format(providers));
      matchInput.placeholder =
        providers.length === 0 ? text.tagMatchNone : text.tagMatchProvider;
      const parsed = parseTagMatch(matchInput.value);
      matchCount.hidden = !parsed.ok;
      matchCount.textContent = parsed.ok
        ? text.tagMatchCount(
            subjects.filter((profile) =>
              matchesProfile(parsed.expression, profile),
            ).length,
          )
        : "";
    };
    const paintError = (parsed: TagMatchParse | null): void => {
      const failed = parsed !== null && !parsed.ok;
      matchError.textContent = failed
        ? text.tagMatchProblems[parsed.problem](parsed.position)
        : "";
      if (failed) matchInput.setAttribute("aria-invalid", "true");
      else matchInput.removeAttribute("aria-invalid");
    };
    paintCount();
    paintError(draft === undefined ? null : parseTagMatch(draft));
    matchCounters.set(tag, paintCount);
    matchInput.addEventListener("input", paintCount);
    matchInput.addEventListener("change", () => {
      const typed = matchInput.value.trim();
      const parsed = typed === "" ? null : parseTagMatch(typed);
      paintError(parsed);
      if (parsed !== null && !parsed.ok) {
        matchDrafts.set(tag, matchInput.value);
        return;
      }
      matchDrafts.delete(tag);
      if (typed !== (currentRule(tag)?.match ?? ""))
        editRule(tag, { match: typed === "" ? null : typed });
    });

    const grip = document.createElement("button");
    grip.type = "button";
    grip.className = "tag-rule-grip";
    grip.textContent = "\u22ee\u22ee";
    grip.setAttribute("aria-label", text.tagRuleReorderFor(tag));
    grip.setAttribute("aria-keyshortcuts", "Alt+ArrowUp Alt+ArrowDown");
    grip.disabled = rules.length < 2;
    grip.addEventListener("pointerdown", (event: PointerEvent) => {
      startDrag(tag, grip, event);
    });
    grip.addEventListener("pointermove", followDrag);
    grip.addEventListener("pointerup", finishDrag);
    grip.addEventListener("pointercancel", endDrag);
    grip.addEventListener("lostpointercapture", endDrag);
    grip.addEventListener("keydown", (event: KeyboardEvent) => {
      gripKey(tag, event);
    });
    const gripCell = document.createElement("td");
    gripCell.className = "tag-rule-grip-cell";
    gripCell.append(grip);

    const listedSelect = document.createElement("select");
    listedSelect.id = `options-tag-rule-${tag}-listed`;
    listedSelect.setAttribute("aria-label", named(text.tagRuleListed));
    for (const listing of TAG_LISTINGS) {
      const item = document.createElement("option");
      item.value = listing;
      item.textContent = text.tagListingNames[listing];
      listedSelect.append(item);
    }
    listedSelect.value = rule.listed;
    listedSelects.set(tag, listedSelect);
    listedSelect.addEventListener("change", () => {
      const listing = TAG_LISTINGS.find(
        (value) => value === listedSelect.value,
      );
      if (!listing) return;
      editRule(tag, { listed: listing });
    });
    const listedCell = document.createElement("td");
    listedCell.append(listedSelect);

    const colorInput = document.createElement("input");
    colorInput.id = `options-tag-rule-${tag}-color`;
    colorInput.type = "color";
    colorInput.setAttribute("aria-label", named(text.tagRuleColor));
    colorInput.value = rule.color ?? NEW_RULE_COLOR;
    colorInput.disabled = rule.color === undefined;
    const colorCode = document.createElement("input");
    colorCode.id = `${colorInput.id}-code`;
    colorCode.type = "text";
    colorCode.className = "tag-rule-color-code";
    colorCode.spellcheck = false;
    colorCode.autocomplete = "off";
    colorCode.placeholder = "#rrggbb";
    colorCode.setAttribute("aria-label", named(text.tagRuleColorCode));
    colorCode.value = colorInput.value;
    colorCode.disabled = colorInput.disabled;
    const colorError = document.createElement("p");
    colorError.id = `${colorCode.id}-error`;
    colorError.className = "field-error";
    colorError.setAttribute("role", "alert");
    colorCode.setAttribute("aria-describedby", colorError.id);
    const clearColorError = (): void => {
      colorError.textContent = "";
      colorCode.removeAttribute("aria-invalid");
    };
    const noColorLabel = document.createElement("label");
    noColorLabel.htmlFor = `options-tag-rule-${tag}-no-color`;
    const noColorCaption = document.createElement("span");
    noColorCaption.textContent = text.tagRuleNoColor;
    const noColorInput = document.createElement("input");
    noColorInput.id = noColorLabel.htmlFor;
    noColorInput.type = "checkbox";
    noColorInput.setAttribute("aria-label", named(text.tagRuleNoColor));
    noColorInput.checked = rule.color === undefined;
    noColorLabel.append(noColorInput, noColorCaption);
    colorInput.addEventListener("change", () => {
      const value = colorInput.value.toLowerCase();
      if (!isProfileColor(value)) {
        colorInput.value = currentRule(tag)?.color ?? NEW_RULE_COLOR;
        return;
      }
      colorCode.value = value;
      clearColorError();
      noColorInput.checked = false;
      editRule(tag, { color: value });
    });
    colorCode.addEventListener("change", () => {
      const value = parseColorCode(colorCode.value);
      if (value === undefined) {
        colorError.textContent = text.tagRuleColorInvalid;
        colorCode.setAttribute("aria-invalid", "true");
        return;
      }
      clearColorError();
      colorCode.value = value;
      colorInput.value = value;
      editRule(tag, { color: value });
    });
    noColorInput.addEventListener("change", () => {
      colorInput.disabled = noColorInput.checked;
      colorCode.disabled = noColorInput.checked;
      colorCode.value = colorInput.value.toLowerCase();
      clearColorError();
      editRule(tag, {
        color: noColorInput.checked ? null : colorInput.value.toLowerCase(),
      });
    });
    const colorRow = document.createElement("div");
    colorRow.className = "options-row tag-rule-color";
    colorRow.append(colorInput, colorCode, noColorLabel);
    const colorCell = document.createElement("td");
    colorCell.append(colorRow, colorError);

    const priorityInput = document.createElement("input");
    priorityInput.id = `options-tag-rule-${tag}-priority`;
    priorityInput.type = "text";
    priorityInput.inputMode = "numeric";
    priorityInput.className = "tag-rule-priority";
    priorityInput.placeholder = text.tagRulePriorityNone;
    priorityInput.setAttribute("aria-label", named(text.tagRulePriority));
    priorityInput.value =
      rule.priority === undefined ? "" : String(rule.priority);
    const priorityError = document.createElement("p");
    priorityError.id = `${priorityInput.id}-error`;
    priorityError.className = "field-error";
    priorityError.setAttribute("role", "alert");
    priorityInput.setAttribute(
      "aria-describedby",
      `options-help-tag-rule-priority-text ${priorityError.id}`,
    );
    priorityInput.addEventListener("change", () => {
      const parsed = parsePriority(priorityInput.value);
      if (parsed === undefined) {
        priorityError.textContent =
          text.tagRulePriorityInvalid(MAX_PROFILE_PRIORITY);
        priorityInput.setAttribute("aria-invalid", "true");
        return;
      }
      priorityError.textContent = "";
      priorityInput.removeAttribute("aria-invalid");
      editRule(tag, { priority: parsed });
    });
    const priorityCell = document.createElement("td");
    priorityCell.append(priorityInput, priorityError);

    const up = document.createElement("button");
    up.type = "button";
    up.className = "tag-rule-move";
    up.textContent = "\u2191";
    up.setAttribute("aria-label", text.tagRuleMoveUpFor(tag));
    up.disabled = index === 0;
    up.addEventListener("click", () => {
      moveRule(tag, index - 1, "up");
    });
    const down = document.createElement("button");
    down.type = "button";
    down.className = "tag-rule-move";
    down.textContent = "\u2193";
    down.setAttribute("aria-label", text.tagRuleMoveDownFor(tag));
    down.disabled = index === rules.length - 1;
    down.addEventListener("click", () => {
      moveRule(tag, index + 1, "down");
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = text.tagRuleDelete;
    remove.setAttribute("aria-label", text.tagRuleDeleteFor(tag));
    remove.addEventListener("click", () => {
      deleteRule(tag);
    });
    moveControls.set(tag, { grip, up, down });
    const movePair = document.createElement("div");
    movePair.className = "tag-rule-move-pair";
    movePair.append(up, down);
    const actions = document.createElement("div");
    actions.className = "options-row";
    actions.append(movePair, remove);
    const actionsCell = document.createElement("td");
    actionsCell.className = "tag-rule-actions";
    actionsCell.append(actions);

    const strength = marks.tagRules.get(tag);
    if (strength !== undefined) {
      markFromOrganization(nameCell, organizationCopy(locale).fromOrganization);
      if (strength === "fixed") {
        matchInput.disabled = true;
        listedSelect.disabled = true;
        colorInput.disabled = true;
        colorCode.disabled = true;
        noColorInput.disabled = true;
        priorityInput.disabled = true;
        remove.disabled = true;
      }
    }

    row.append(
      gripCell,
      nameCell,
      countCellOf(tag),
      listedCell,
      colorCell,
      priorityCell,
      actionsCell,
    );
    return row;
  };

  const unruledRow = (tag: string): HTMLTableRowElement => {
    const text = copy();
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = text.tagAddButton;
    add.setAttribute("aria-label", text.tagAddRuleFor(tag));
    add.addEventListener("click", () => {
      if (addRule(tag)) listedSelects.get(tag)?.focus();
    });
    const actions = document.createElement("div");
    actions.className = "options-row";
    actions.append(add);
    const actionsCell = document.createElement("td");
    actionsCell.className = "tag-rule-actions";
    actionsCell.append(actions);
    const gripCell = document.createElement("td");
    gripCell.className = "tag-rule-grip-cell";
    const row = document.createElement("tr");
    row.append(
      gripCell,
      nameCellOf(tag),
      countCellOf(tag),
      document.createElement("td"),
      document.createElement("td"),
      document.createElement("td"),
      actionsCell,
    );
    return row;
  };

  const controlsIn = (node: HTMLElement): HTMLElement[] => [
    node,
    ...Array.from(node.children, (child) =>
      controlsIn(child as HTMLElement),
    ).flat(),
  ];

  const layoutOf = (): string => {
    const ruled = rules.map((rule) => rule.tag);
    return JSON.stringify([
      ruled,
      tags
        .filter((entry) => !ruled.includes(entry.tag))
        .map((entry) => entry.tag),
    ]);
  };

  const paintCounts = (): void => {
    for (const [tag, cell] of countCells) paintCountCell(cell, tag);
    for (const paint of matchCounters.values()) paint();
  };

  const watchEdits = (): void => {
    for (const control of controlsIn(rulesList)) {
      if ((control as HTMLInputElement).type !== "text") continue;
      control.addEventListener("input", () => edited.add(control));
      control.addEventListener("change", () => edited.delete(control));
      control.addEventListener("blur", () => {
        if (edited.has(control)) control.dispatchEvent(new Event("change"));
      });
    }
  };

  const keepFocus = (): FocusKeep | null => {
    const active = document.activeElement as HTMLElement | null;
    if (active === null || !controlsIn(rulesList).includes(active)) return null;
    const label = active.getAttribute("aria-label");
    if (label === null) return null;
    const input = active as HTMLInputElement;
    const typed = input.type === "text";
    return {
      label,
      value: edited.delete(active) ? input.value : null,
      start: typed ? (input.selectionStart ?? null) : null,
      end: typed ? (input.selectionEnd ?? null) : null,
    };
  };

  const restoreFocus = (keep: FocusKeep | null): void => {
    if (keep === null) return;
    const control = controlsIn(rulesList).find(
      (element) => element.getAttribute("aria-label") === keep.label,
    );
    if (control === undefined) return;
    const input = control as HTMLInputElement;
    if (keep.value !== null) {
      input.value = keep.value;
      edited.add(control);
    }
    control.focus();
    if (keep.start !== null && keep.end !== null)
      input.setSelectionRange(keep.start, keep.end);
  };

  const render = (): void => {
    const keep = keepFocus();
    endDrag();
    moveControls.clear();
    listedSelects.clear();
    countCells.clear();
    matchCounters.clear();
    for (const tag of matchDrafts.keys())
      if (!currentRule(tag)) matchDrafts.delete(tag);
    const unruled = tags.filter((entry) => !currentRule(entry.tag));
    ruleRows = rules.map((rule, index) => ruleRow(rule, index));
    rulesList.replaceChildren(
      ...ruleRows,
      ...unruled.map((entry) => unruledRow(entry.tag)),
    );
    shown = layoutOf();
    const empty = rules.length === 0 && unruled.length === 0;
    rulesEmpty.hidden = !empty;
    matchHint.hidden = empty;
    rulesScroll.hidden = empty;
    watchEdits();
    restoreFocus(keep);
  };

  const applyLocale = (): void => {
    const text = copy();
    title.textContent = text.sectionTags;
    intro.textContent = text.tagsIntro;
    guide.setLocale(locale);
    titleHelp.setText(
      text.helpButtonLabel(text.sectionTags),
      text.featureHelp.tagFilter,
    );
    preferCaption.textContent = text.tagPreferColorLabel;
    preferHelp.setText(
      text.helpButtonLabel(text.tagPreferColorLabel),
      text.tagPreferColorHelp,
    );
    applyMarks();
    rulesTitle.textContent = text.tagRulesTitle;
    rulesHelp.setText(
      text.helpButtonLabel(text.tagRulesTitle),
      text.tagsDetail,
    );
    tagHead.textContent = text.tagRuleTag;
    countCaption.textContent = text.tagProfileCount;
    countHelp.setText(
      text.helpButtonLabel(text.tagProfileCount),
      text.tagProfileCountHelp,
    );
    listedHead.textContent = text.tagRuleListed;
    colorHead.textContent = text.tagRuleColor;
    priorityCaption.textContent = text.tagRulePriority;
    priorityHelp.setText(
      text.helpButtonLabel(text.tagRulePriority),
      text.tagRulePriorityHelp,
    );
    actionsHead.textContent = text.tagRuleActions;
    rulesEmpty.textContent = text.tagRulesEmpty;
    matchHint.textContent = text.tagMatchHint;
    addLabel.textContent = text.tagAddLabel;
    addHelp.setText(text.helpButtonLabel(text.tagAddLabel), text.tagAddHelp);
    addButton.textContent = text.tagAddButton;
    render();
  };

  addButton.addEventListener("click", () => {
    if (addRule(addInput.value.trim().toLowerCase())) addInput.value = "";
  });
  addInput.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    if (addRule(addInput.value.trim().toLowerCase())) addInput.value = "";
  });

  applyLocale();

  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      applyLocale();
    },
    setRules: (next) => {
      if (sameValue(next, rules)) return;
      rules = next;
      render();
    },
    setPreferTagColor: (next) => {
      preferInput.checked = next;
    },
    setAdministered: (next) => {
      marks = next;
      applyMarks();
      render();
    },
    refresh: async () => {
      const next = await options.loadProfiles().catch(() => subjects);
      subjects = next;
      tags = tagCountsOf(next);
      if (layoutOf() === shown) paintCounts();
      else render();
    },
  };
};
