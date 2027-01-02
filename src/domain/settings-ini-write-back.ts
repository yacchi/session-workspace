import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
} from "./console-enhancements";
import { formatIni, parseIni, type ParsedIni } from "./ini";
import {
  appendIniSections,
  editIniSection,
  removeIniSection,
  reorderIniSections,
  type IniSectionEditFailure,
} from "./ini-text-edit";
import { sameValue } from "./organization-merge";
import type { ProviderEntry } from "./provider-integration";
import {
  AWS_PROJECTS_INI_KEY,
  CONSOLE_ENHANCEMENT_INI_KEYS,
  INI_SETTING_KEYS,
  readSettingsIni,
  type IniSettingKey,
  SETTINGS_INI_KEYS,
  TAG_RULE_INI_KEYS,
  tagRulesIni,
  type SettingsIniRead,
} from "./settings-ini";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type UiSettings,
} from "./ui-settings";

export type SettingsWriteBack =
  | { ok: true; text: string | null; sections: readonly string[] }
  | {
      ok: false;
      section: string;
      reason: IniSectionEditFailure | "not-expressible";
    };

export type SettingsFill =
  | { ok: true; text: string | null; count: number }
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
  | { kind: "remove"; tag: string }
  | { kind: "append"; tag: string; after: TagRule };

interface KeyRow {
  iniKey: string;
  of(settings: UiSettings): unknown;
  fallback: unknown;
  written(read: SettingsIniRead): boolean;
  read(read: SettingsIniRead): unknown;
}

const KEY_ROWS: readonly KeyRow[] = [
  ...INI_SETTING_KEYS.map(
    (key): KeyRow => ({
      iniKey: SETTINGS_INI_KEYS[key],
      of: (settings) => settings[key],
      fallback: DEFAULT_UI_SETTINGS[key],
      written: (read) => read.linked.settings.includes(key),
      read: (read) => read.settings[key],
    }),
  ),
  ...CONSOLE_ENHANCEMENTS.map(
    (name): KeyRow => ({
      iniKey: CONSOLE_ENHANCEMENT_INI_KEYS[name],
      of: (settings) => settings.consoleEnhancements[name],
      fallback: DEFAULT_CONSOLE_ENHANCEMENTS[name],
      written: (read) => read.linked.consoleEnhancements.includes(name),
      read: (read) => read.consoleEnhancements[name],
    }),
  ),
];

const NONE: SettingsWriteBack = { ok: true, text: null, sections: [] };
const NO_FILL: SettingsFill = { ok: true, text: null, count: 0 };

const readIni = (raw: string): ParsedIni | null => {
  if (raw.trim() === "") return null;
  try {
    return parseIni(raw, "tolerant", { allowNoProfiles: true });
  } catch {
    return null;
  }
};

const ruleOf = (rules: readonly TagRule[], tag: string): TagRule | undefined =>
  rules.find((rule) => rule.tag === tag);

const tagsOf = (
  rules: readonly TagRule[],
  kept: (tag: string) => boolean,
): string[] => rules.map((rule) => rule.tag).filter(kept);

const sameOrder = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((tag, index) => tag === b[index]);

const writeSettingsSection = (
  text: string,
  set: Record<string, string>,
  unset: readonly string[],
):
  | { ok: true; text: string }
  | { ok: false; section: string; reason: IniSectionEditFailure } => {
  const result = editIniSection(
    text,
    { type: "sws-settings", name: "" },
    { set, unset },
  );
  if (result.ok) return result;
  if (result.reason === "section-missing")
    return {
      ok: true,
      text: appendIniSections(
        text,
        formatIni({
          profiles: [],
          sections: [
            {
              type: "sws-settings",
              name: "",
              values: set,
              subsections: {},
              order: 0,
              line: 0,
            },
          ],
        }),
      ),
    };
  return { ok: false, section: "sws-settings", reason: result.reason };
};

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

  const matchKey = TAG_RULE_INI_KEYS.match;
  if (after.match !== undefined) {
    if (valueOf(matchKey) !== after.match) set[matchKey] = after.match;
  } else if (written(matchKey)) unset.push(matchKey);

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
  const unset: string[] = [];
  const setRows: KeyRow[] = [];
  const unsetRows: KeyRow[] = [];
  for (const row of KEY_ROWS) {
    const value = row.of(next);
    if (sameValue(row.of(current), value)) continue;
    if (sameValue(value, row.fallback)) {
      if (row.written(read)) {
        unset.push(row.iniKey);
        unsetRows.push(row);
      }
    } else if (!(row.written(read) && sameValue(row.read(read), value))) {
      set[row.iniKey] = String(value);
      setRows.push(row);
    }
  }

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
  for (const after of next.tagRules) {
    if (read.linked.tags.includes(after.tag)) continue;
    const before = ruleOf(current.tagRules, after.tag);
    if (before === undefined || !sameValue(before, after))
      plans.push({ kind: "append", tag: after.tag, after });
  }

  const moved = !sameOrder(
    tagsOf(current.tagRules, (tag) => ruleOf(next.tagRules, tag) !== undefined),
    tagsOf(next.tagRules, (tag) => ruleOf(current.tagRules, tag) !== undefined),
  );

  const settingsChanged = setRows.length > 0 || unsetRows.length > 0;
  if (!settingsChanged && plans.length === 0 && !moved) return NONE;

  let text = raw;
  const sections: string[] = [];
  if (settingsChanged) {
    const result = writeSettingsSection(text, set, unset);
    if (!result.ok) return result;
    text = result.text;
    sections.push("sws-settings");
  }
  for (const plan of plans) {
    const section = "sws-tag " + plan.tag;
    if (plan.kind === "append") {
      text = appendIniSections(text, tagRulesIni([plan.after]));
      sections.push(section);
      continue;
    }
    const target = { type: "sws-tag" as const, name: plan.tag };
    const result =
      plan.kind === "edit"
        ? editIniSection(text, target, { set: plan.set, unset: plan.unset })
        : removeIniSection(text, target);
    if (!result.ok) return { ok: false, section, reason: result.reason };
    text = result.text;
    sections.push(section);
  }

  let order: string[] = [];
  if (moved) {
    const placed = readIni(text);
    const linked = placed === null ? [] : readSettingsIni(placed).linked.tags;
    order = tagsOf(next.tagRules, (tag) => linked.includes(tag));
    const written = linked.filter((tag) => order.includes(tag));
    if (!sameOrder(written, order)) {
      const result = reorderIniSections(
        text,
        order.map((tag) => ({ type: "sws-tag" as const, name: tag })),
      );
      if (!result.ok)
        return {
          ok: false,
          section: "sws-tag " + order[0],
          reason: result.reason,
        };
      text = result.text;
      for (const [index, tag] of order.entries())
        if (tag !== written[index] && !sections.includes("sws-tag " + tag))
          sections.push("sws-tag " + tag);
    } else order = [];
  }
  if (sections.length === 0) return NONE;

  const reparsed = readIni(text);
  if (reparsed === null)
    return { ok: false, section: sections[0] ?? "", reason: "not-expressible" };
  const back = readSettingsIni(reparsed);
  if (
    order.length > 0 &&
    !sameOrder(
      back.linked.tags.filter((tag) => order.includes(tag)),
      order,
    )
  )
    return {
      ok: false,
      section: "sws-tag " + order[0],
      reason: "not-expressible",
    };
  const holds = (section: string): boolean => {
    if (section === "sws-settings")
      return (
        setRows.every((row) => sameValue(row.read(back), row.of(next))) &&
        unsetRows.every((row) => !row.written(back))
      );
    const plan = plans.find(
      (candidate) => "sws-tag " + candidate.tag === section,
    );
    if (plan === undefined) return true;
    if (plan.kind === "remove") return !back.linked.tags.includes(plan.tag);
    return sameValue(ruleOf(back.tagRules, plan.tag), plan.after);
  };
  const failed = sections.find((section) => !holds(section));
  if (failed !== undefined)
    return { ok: false, section: failed, reason: "not-expressible" };

  return { ok: true, text, sections };
};

export const fillSettingsIni = (
  raw: string,
  settings: UiSettings,
  only?: readonly IniSettingKey[],
): SettingsFill => {
  const parsed = readIni(raw);
  if (parsed === null) return NO_FILL;
  const read = readSettingsIni(parsed);
  const wanted =
    only === undefined
      ? null
      : new Set(only.map((key) => SETTINGS_INI_KEYS[key]));

  const set: Record<string, string> = {};
  const setRows = KEY_ROWS.filter(
    (row) =>
      (wanted === null || wanted.has(row.iniKey)) &&
      !sameValue(row.of(settings), row.fallback) &&
      !row.written(read),
  );
  for (const row of setRows) set[row.iniKey] = String(row.of(settings));
  const rules =
    wanted === null
      ? settings.tagRules.filter((rule) => !read.linked.tags.includes(rule.tag))
      : [];

  const count = setRows.length + rules.length;
  if (count === 0) return NO_FILL;

  let text = raw;
  if (setRows.length > 0) {
    const result = writeSettingsSection(text, set, []);
    if (!result.ok) return result;
    text = result.text;
  }
  if (rules.length > 0) text = appendIniSections(text, tagRulesIni(rules));

  const reparsed = readIni(text);
  if (reparsed === null)
    return {
      ok: false,
      section: setRows.length > 0 ? "sws-settings" : "sws-tag " + rules[0].tag,
      reason: "not-expressible",
    };
  const back = readSettingsIni(reparsed);
  if (!setRows.every((row) => sameValue(row.read(back), row.of(settings))))
    return { ok: false, section: "sws-settings", reason: "not-expressible" };
  const failed = rules.find(
    (rule) => !sameValue(ruleOf(back.tagRules, rule.tag), rule),
  );
  if (failed !== undefined)
    return {
      ok: false,
      section: "sws-tag " + failed.tag,
      reason: "not-expressible",
    };

  return { ok: true, text, count };
};

const awsProjectsWritten = (parsed: ParsedIni): boolean =>
  parsed.sections.some(
    (section) =>
      section.type === "sws-settings" &&
      (Object.hasOwn(section.values, AWS_PROJECTS_INI_KEY) ||
        Object.hasOwn(section.subsections, AWS_PROJECTS_INI_KEY)),
  );

export const writeAwsProjectsBack = (
  raw: string,
  enabled: boolean,
): SettingsWriteBack => {
  const parsed = readIni(raw);
  if (parsed === null) return NONE;
  const written = awsProjectsWritten(parsed);
  if (enabled ? readSettingsIni(parsed).awsProjects === true : !written)
    return NONE;
  const result = enabled
    ? writeSettingsSection(raw, { [AWS_PROJECTS_INI_KEY]: "true" }, [])
    : writeSettingsSection(raw, {}, [AWS_PROJECTS_INI_KEY]);
  if (!result.ok) return result;
  const back = readIni(result.text);
  if (
    back === null ||
    (readSettingsIni(back).awsProjects === true) !== enabled ||
    (!enabled && awsProjectsWritten(back))
  )
    return { ok: false, section: "sws-settings", reason: "not-expressible" };
  return { ok: true, text: result.text, sections: ["sws-settings"] };
};

export const fillAwsProjects = (
  raw: string,
  providers: readonly ProviderEntry[],
): SettingsWriteBack => {
  const parsed = readIni(raw);
  if (
    parsed === null ||
    readSettingsIni(parsed).awsProjects !== undefined ||
    !providers.some((entry) => entry.kind === "project" && entry.enabled)
  )
    return NONE;
  return writeAwsProjectsBack(raw, true);
};
