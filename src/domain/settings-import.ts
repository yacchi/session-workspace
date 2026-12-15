import {
  CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "./console-enhancements";
import {
  ORGANIZATION_SETTING_KEYS,
  type OrganizationSettingKey,
} from "./organization-document";
import { sameValue } from "./organization-merge";
import type { OrganizationMarks } from "./organization-record";
import type { SettingsIniProblem, SettingsIniRead } from "./settings-ini";
import { MAX_TAG_RULES, type TagRule, type UiSettings } from "./ui-settings";

export type SettingsImportSkip = "fixed" | "full";
export type SettingsImportChange = (
  | {
      [K in OrganizationSettingKey]: {
        kind: "setting";
        key: K;
        before: UiSettings[K];
        after: UiSettings[K];
      };
    }[OrganizationSettingKey]
  | {
      kind: "console";
      name: ConsoleEnhancement;
      before: boolean;
      after: boolean;
    }
  | { kind: "tag"; tag: string; before: TagRule | null; after: TagRule }
) & { skipped: SettingsImportSkip | null };
export type SettingsImportPatch = Partial<
  Pick<UiSettings, OrganizationSettingKey | "consoleEnhancements" | "tagRules">
>;
export interface SettingsImportPlan {
  changes: SettingsImportChange[];
  patch: SettingsImportPatch;
  problems: readonly SettingsIniProblem[];
}

const settingChange = <K extends OrganizationSettingKey>(
  key: K,
  read: SettingsIniRead,
  current: UiSettings,
  marks: OrganizationMarks,
  patch: SettingsImportPatch,
): SettingsImportChange | null => {
  const after = read.settings[key] as UiSettings[K] | undefined;
  if (after === undefined || sameValue(after, current[key])) return null;
  const skipped = marks.settings.has(key) ? "fixed" : null;
  if (skipped === null) patch[key] = after;
  return {
    kind: "setting",
    key,
    before: current[key],
    after,
    skipped,
  } as SettingsImportChange;
};

export const planSettingsImport = (
  read: SettingsIniRead,
  current: UiSettings,
  marks: OrganizationMarks,
): SettingsImportPlan => {
  const changes: SettingsImportChange[] = [];
  const patch: SettingsImportPatch = {};

  for (const key of ORGANIZATION_SETTING_KEYS) {
    const change = settingChange(key, read, current, marks, patch);
    if (change !== null) changes.push(change);
  }

  const collected: Partial<Record<ConsoleEnhancement, boolean>> = {};
  for (const name of CONSOLE_ENHANCEMENTS) {
    const after = read.consoleEnhancements[name];
    if (after === undefined || after === current.consoleEnhancements[name])
      continue;
    const skipped = marks.consoleEnhancements.has(name) ? "fixed" : null;
    changes.push({
      kind: "console",
      name,
      before: current.consoleEnhancements[name],
      after,
      skipped,
    });
    if (skipped === null) collected[name] = after;
  }
  if (Object.keys(collected).length > 0)
    patch.consoleEnhancements = {
      ...current.consoleEnhancements,
      ...collected,
    };

  const list: TagRule[] = [...current.tagRules];
  let applied = false;
  for (const rule of read.tagRules) {
    const index = list.findIndex((entry) => entry.tag === rule.tag);
    const before = index >= 0 ? list[index] : null;
    if (before !== null && sameValue(before, rule)) continue;
    if (marks.tagRules.get(rule.tag) === "fixed") {
      changes.push({
        kind: "tag",
        tag: rule.tag,
        before,
        after: rule,
        skipped: "fixed",
      });
      continue;
    }
    if (before !== null) {
      list[index] = rule;
      applied = true;
      changes.push({
        kind: "tag",
        tag: rule.tag,
        before,
        after: rule,
        skipped: null,
      });
      continue;
    }
    if (list.length >= MAX_TAG_RULES) {
      changes.push({
        kind: "tag",
        tag: rule.tag,
        before: null,
        after: rule,
        skipped: "full",
      });
      continue;
    }
    list.push(rule);
    applied = true;
    changes.push({
      kind: "tag",
      tag: rule.tag,
      before: null,
      after: rule,
      skipped: null,
    });
  }
  if (applied) patch.tagRules = list;

  return { changes, patch, problems: read.problems };
};
