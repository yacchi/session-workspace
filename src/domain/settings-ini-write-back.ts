import { parseIni, type ParsedIni } from "./ini";
import {
  editIniSection,
  removeIniSection,
  type IniSectionEditFailure,
} from "./ini-text-edit";
import { sameValue } from "./organization-merge";
import {
  CONSOLE_ENHANCEMENT_INI_KEYS,
  readSettingsIni,
  SETTINGS_INI_KEYS,
  TAG_RULE_INI_KEYS,
} from "./settings-ini";
import type { TagRule, UiSettings } from "./ui-settings";

export type SettingsWriteBack =
  | { ok: true; text: string | null; sections: readonly string[] }
  | {
      ok: false;
      section: string;
      reason: IniSectionEditFailure | "not-expressible";
    };

type TagPlan =
  | {
      kind: "edit";
      tag: string;
      after: TagRule;
      set: Record<string, string>;
      unset: string[];
    }
  | { kind: "remove"; tag: string };

const NONE: SettingsWriteBack = { ok: true, text: null, sections: [] };

const readIni = (raw: string): ParsedIni | null => {
  if (raw.trim() === "") return null;
  try {
    return parseIni(raw, "tolerant");
  } catch {
    return null;
  }
};

const ruleOf = (rules: readonly TagRule[], tag: string): TagRule | undefined =>
  rules.find((rule) => rule.tag === tag);

const tagEditPlan = (
  parsed: ParsedIni,
  tag: string,
  after: TagRule,
): TagPlan | null => {
  const section = parsed.sections.find(
    (candidate) =>
      candidate.type === "sws-tag" && candidate.name.toLowerCase() === tag,
  );
  if (section === undefined) return null;
  const written = (key: string): boolean =>
    Object.hasOwn(section.values, key) ||
    Object.hasOwn(section.subsections, key);
  const valueOf = (key: string): string | undefined =>
    Object.hasOwn(section.values, key) ? section.values[key] : undefined;
  const set: Record<string, string> = {};
  const unset: string[] = [];

  const listedKey = TAG_RULE_INI_KEYS.listed;
  if (
    written(listedKey)
      ? valueOf(listedKey)?.toLowerCase() !== after.listed
      : after.listed !== "always"
  )
    set[listedKey] = after.listed;

  const colorKey = TAG_RULE_INI_KEYS.color;
  const color = valueOf(colorKey);
  if (after.color !== undefined) {
    if (color?.toLowerCase() !== after.color) set[colorKey] = after.color;
  } else if (written(colorKey)) unset.push(colorKey);

  const priorityKey = TAG_RULE_INI_KEYS.priority;
  const priority = valueOf(priorityKey);
  if (after.priority !== undefined) {
    if (
      !(
        priority !== undefined &&
        /^-?\d+$/.test(priority) &&
        Number(priority) === after.priority
      )
    )
      set[priorityKey] = String(after.priority);
  } else if (written(priorityKey)) unset.push(priorityKey);

  if (Object.keys(set).length === 0 && unset.length === 0) return null;
  return { kind: "edit", tag, after, set, unset };
};

export const writeSettingsBack = (
  raw: string,
  current: UiSettings,
  next: UiSettings,
): SettingsWriteBack => {
  const parsed = readIni(raw);
  if (parsed === null) return NONE;
  const read = readSettingsIni(parsed);

  const set: Record<string, string> = {};
  const settingKeys = read.linked.settings.filter(
    (key) =>
      !sameValue(current[key], next[key]) &&
      !sameValue(read.settings[key], next[key]),
  );
  for (const key of settingKeys)
    set[SETTINGS_INI_KEYS[key]] = String(next[key]);
  const consoleNames = read.linked.consoleEnhancements.filter(
    (name) =>
      current.consoleEnhancements[name] !== next.consoleEnhancements[name] &&
      read.consoleEnhancements[name] !== next.consoleEnhancements[name],
  );
  for (const name of consoleNames)
    set[CONSOLE_ENHANCEMENT_INI_KEYS[name]] = String(
      next.consoleEnhancements[name],
    );

  const plans: TagPlan[] = [];
  for (const tag of read.linked.tags) {
    const before = ruleOf(current.tagRules, tag);
    const after = ruleOf(next.tagRules, tag);
    if (before !== undefined && after === undefined)
      plans.push({ kind: "remove", tag });
    else if (
      after !== undefined &&
      (before === undefined || !sameValue(before, after))
    ) {
      const plan = tagEditPlan(parsed, tag, after);
      if (plan !== null) plans.push(plan);
    }
  }

  const settingsChanged = Object.keys(set).length > 0;
  if (!settingsChanged && plans.length === 0) return NONE;

  let text = raw;
  const sections: string[] = [];
  if (settingsChanged) {
    const result = editIniSection(
      text,
      { type: "sws-settings", name: "" },
      { set, unset: [] },
    );
    if (!result.ok)
      return { ok: false, section: "sws-settings", reason: result.reason };
    text = result.text;
    sections.push("sws-settings");
  }
  for (const plan of plans) {
    const target = { type: "sws-tag" as const, name: plan.tag };
    const result =
      plan.kind === "edit"
        ? editIniSection(text, target, { set: plan.set, unset: plan.unset })
        : removeIniSection(text, target);
    const section = "sws-tag " + plan.tag;
    if (!result.ok) return { ok: false, section, reason: result.reason };
    text = result.text;
    sections.push(section);
  }

  const reparsed = readIni(text);
  if (reparsed === null)
    return { ok: false, section: sections[0] ?? "", reason: "not-expressible" };
  const back = readSettingsIni(reparsed);
  const holds = (section: string): boolean => {
    if (section === "sws-settings")
      return (
        settingKeys.every((key) => sameValue(back.settings[key], next[key])) &&
        consoleNames.every(
          (name) =>
            back.consoleEnhancements[name] === next.consoleEnhancements[name],
        )
      );
    const plan = plans.find(
      (candidate) => "sws-tag " + candidate.tag === section,
    );
    if (plan === undefined) return true;
    if (plan.kind === "remove") return !back.linked.tags.includes(plan.tag);
    const rule = ruleOf(back.tagRules, plan.tag);
    return rule !== undefined && sameValue(rule, plan.after);
  };
  const failed = sections.find((section) => !holds(section));
  if (failed !== undefined)
    return { ok: false, section: failed, reason: "not-expressible" };

  return { ok: true, text, sections };
};
