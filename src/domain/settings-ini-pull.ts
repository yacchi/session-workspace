import {
  CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "./console-enhancements";
import { sameValue } from "./organization-merge";
import type { OrganizationMarks } from "./organization-record";
import {
  INI_SETTING_KEYS,
  type IniSettingKey,
  type SettingsIniRead,
} from "./settings-ini";
import { MAX_TAG_RULES, type TagRule, type UiSettings } from "./ui-settings";

export type SettingsPullPatch = Partial<
  Pick<UiSettings, IniSettingKey | "consoleEnhancements" | "tagRules">
>;

export interface SettingsPull {
  patch: SettingsPullPatch;
  updated: number;
  full: number;
}

const settingPull = <K extends IniSettingKey>(
  key: K,
  read: SettingsIniRead,
  current: UiSettings,
  marks: OrganizationMarks,
  patch: SettingsPullPatch,
): boolean => {
  const after = read.settings[key] as UiSettings[K] | undefined;
  if (after === undefined || sameValue(after, current[key])) return false;
  if ((marks.settings as ReadonlySet<string>).has(key)) return false;
  patch[key] = after;
  return true;
};

export const pullSettingsFromIni = (
  read: SettingsIniRead,
  current: UiSettings,
  marks: OrganizationMarks,
): SettingsPull => {
  const patch: SettingsPullPatch = {};
  let updated = 0;
  let full = 0;

  for (const key of INI_SETTING_KEYS) {
    if (settingPull(key, read, current, marks, patch)) updated += 1;
  }

  const collected: Partial<Record<ConsoleEnhancement, boolean>> = {};
  for (const name of CONSOLE_ENHANCEMENTS) {
    const after = read.consoleEnhancements[name];
    if (after === undefined || after === current.consoleEnhancements[name])
      continue;
    if (marks.consoleEnhancements.has(name)) continue;
    collected[name] = after;
    updated += 1;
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
    if (index >= 0 && sameValue(list[index], rule)) continue;
    if (marks.tagRules.get(rule.tag) === "fixed") continue;
    if (index >= 0) {
      list[index] = rule;
      applied = true;
      updated += 1;
      continue;
    }
    if (list.length >= MAX_TAG_RULES) {
      full += 1;
      continue;
    }
    list.push(rule);
    applied = true;
    updated += 1;
  }
  const ordered = read.tagRules
    .map((rule) => rule.tag)
    .filter((tag) => marks.tagRules.get(tag) !== "fixed")
    .map((tag) => list.find((entry) => entry.tag === tag))
    .filter((entry): entry is TagRule => entry !== undefined);
  const slots = list
    .map((entry, index) => (ordered.includes(entry) ? index : -1))
    .filter((index) => index >= 0);
  if (slots.some((slot, k) => list[slot] !== ordered[k])) {
    slots.forEach((slot, k) => {
      list[slot] = ordered[k];
    });
    updated += 1;
    applied = true;
  }
  if (applied) patch.tagRules = list;

  return { patch, updated, full };
};
