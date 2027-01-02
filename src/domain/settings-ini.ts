import {
  CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
} from "./console-enhancements";
import { RETIRED_EFFECTIVE_COLUMNS } from "./effective-configuration";
import { formatIni, type IniSection, type ParsedIni } from "./ini";
import { ORGANIZATION_SETTING_KEYS } from "./organization-document";
import { isTagMatch } from "./tag-match";
import {
  isProfileColor,
  isProfilePriority,
  isProfileTag,
} from "./configuration";
import {
  DEFAULT_UI_SETTINGS,
  TAG_LISTINGS,
  validateTagRules,
  validateUiSettings,
  type TagListing,
  type TagRule,
  type UiSettings,
} from "./ui-settings";

export const INI_SETTING_KEYS = [
  ...ORGANIZATION_SETTING_KEYS,
  "profileOrder",
  "effectiveColumns",
] as const;
export type IniSettingKey = (typeof INI_SETTING_KEYS)[number];
export const SETTINGS_INI_KEYS: {
  readonly [K in IniSettingKey]: string;
} = {
  lifecycleAutomationEnabled: "lifecycle_automation_enabled",
  locale: "locale",
  theme: "theme",
  sameAccountSwitching: "same_account_switching",
  sameAccountEntry: "same_account_entry",
  preferTagColor: "prefer_tag_color",
  detectOpenPortals: "detect_open_portals",
  providerCacheMaxAgeMinutes: "provider_cache_max_age_minutes",
  profileOrder: "profile_order",
  effectiveColumns: "effective_columns",
};
export const CONSOLE_ENHANCEMENT_INI_KEYS: {
  readonly [N in ConsoleEnhancement]: string;
} = {
  headerTint: "console_header_tint",
  quietSignOut: "console_quiet_sign_out",
  japaneseMenuFit: "console_japanese_menu_fit",
  tabGrouping: "console_tab_grouping",
  sessionChooserNames: "console_session_chooser_names",
  askBeforeSoleSession: "console_ask_before_sole_session",
  signedOutDialogGuard: "console_signed_out_dialog_guard",
  resumePrompt: "console_resume_prompt",
};
export const AWS_PROJECTS_INI_KEY = "aws_projects";
const RETIRED_SETTINGS_INI_KEYS: readonly string[] = [
  "auto_refresh_interval_minutes",
  "renewal_notice_seconds",
  "console_renewal_notice",
  "renew_before_minutes",
];
export const TAG_RULE_INI_KEYS = {
  listed: "listed",
  color: "color",
  priority: "priority",
  match: "match",
} as const;

export type SharedSettings = { [K in IniSettingKey]?: UiSettings[K] };
export interface SettingsIniProblem {
  section: string;
  key: string | null;
}
export interface SettingsIniLinks {
  tags: readonly string[];
  settings: readonly IniSettingKey[];
  consoleEnhancements: readonly ConsoleEnhancement[];
}
export interface SettingsIniRead {
  settings: SharedSettings;
  awsProjects?: boolean;
  consoleEnhancements: Partial<Record<ConsoleEnhancement, boolean>>;
  tagRules: TagRule[];
  problems: SettingsIniProblem[];
  linked: SettingsIniLinks;
}

const SETTING_BY_INI_KEY = new Map<string, IniSettingKey>(
  INI_SETTING_KEYS.map((key) => [SETTINGS_INI_KEYS[key], key] as const),
);
const CONSOLE_BY_INI_KEY = new Map<string, ConsoleEnhancement>(
  CONSOLE_ENHANCEMENTS.map(
    (name) => [CONSOLE_ENHANCEMENT_INI_KEYS[name], name] as const,
  ),
);

const isTagListing = (value: string): value is TagListing =>
  (TAG_LISTINGS as readonly string[]).includes(value);

const parseInteger = (raw: string): number | undefined =>
  /^-?\d+$/.test(raw) ? Number(raw) : undefined;

const parseBoolean = (raw: string): boolean | undefined => {
  const value = raw.toLowerCase();
  if (value === "true") return true;
  if (value === "false") return false;
  return undefined;
};

const parseSettingValue = (raw: string, template: unknown): unknown => {
  if (Array.isArray(template))
    return raw
      .trim()
      .replace(/,\s*$/, "")
      .split(",")
      .map((part) => part.trim())
      .filter((part) => !RETIRED_EFFECTIVE_COLUMNS.includes(part));
  if (typeof template === "boolean") return parseBoolean(raw);
  if (typeof template === "number")
    return parseInteger(raw) ?? raw.toLowerCase();
  return raw;
};

const sectionOf = (
  type: IniSection["type"],
  name: string,
  values: Record<string, string>,
): IniSection => ({ type, name, values, subsections: {}, order: 0, line: 0 });

const ordered = (sections: readonly IniSection[]): IniSection[] =>
  sections.map((section, order) => ({ ...section, order }));

const tagRuleSections = (rules: readonly TagRule[]): IniSection[] =>
  rules.map((rule) =>
    sectionOf("sws-tag", rule.tag, {
      [TAG_RULE_INI_KEYS.listed]: rule.listed,
      ...(rule.color === undefined
        ? {}
        : { [TAG_RULE_INI_KEYS.color]: rule.color }),
      ...(rule.priority === undefined
        ? {}
        : { [TAG_RULE_INI_KEYS.priority]: String(rule.priority) }),
      ...(rule.match === undefined
        ? {}
        : { [TAG_RULE_INI_KEYS.match]: rule.match }),
    }),
  );

export const tagRulesIni = (rules: readonly TagRule[]): string =>
  formatIni({ profiles: [], sections: ordered(tagRuleSections(rules)) });

type TagSectionRead =
  | { ok: true; rule: TagRule }
  | { ok: false; key: string | null };

const readTagSection = (
  section: IniSection,
  keptTags: ReadonlySet<string>,
): TagSectionRead => {
  const tag = section.name.toLowerCase();
  if (!isProfileTag(tag) || keptTags.has(tag)) return { ok: false, key: null };
  const rule: TagRule = { tag, listed: "always" };
  for (const [key, raw] of Object.entries(section.values)) {
    if (key === TAG_RULE_INI_KEYS.match) {
      if (!isTagMatch(raw)) return { ok: false, key };
      rule.match = raw;
    } else if (key === TAG_RULE_INI_KEYS.listed) {
      const listed = raw.toLowerCase();
      if (!isTagListing(listed)) return { ok: false, key };
      rule.listed = listed;
    } else if (key === TAG_RULE_INI_KEYS.color) {
      const color = raw.toLowerCase();
      if (!isProfileColor(color)) return { ok: false, key };
      rule.color = color;
    } else if (key === TAG_RULE_INI_KEYS.priority) {
      const priority = parseInteger(raw);
      if (priority === undefined || !isProfilePriority(priority))
        return { ok: false, key };
      rule.priority = priority;
    } else return { ok: false, key };
  }
  const [subsectionKey] = Object.keys(section.subsections);
  if (subsectionKey !== undefined) return { ok: false, key: subsectionKey };
  if (!validateTagRules([rule])) return { ok: false, key: null };
  return { ok: true, rule };
};

export const readSettingsIni = (manual: ParsedIni): SettingsIniRead => {
  const settings: Record<string, unknown> = {};
  let awsProjects: boolean | undefined;
  const consoleEnhancements: Partial<Record<ConsoleEnhancement, boolean>> = {};
  const tagRules: TagRule[] = [];
  const problems: SettingsIniProblem[] = [];
  const keptTags = new Set<string>();
  const linkedTags: string[] = [];
  const linkedSettings = new Set<IniSettingKey>();
  const linkedConsole = new Set<ConsoleEnhancement>();
  for (const section of manual.sections) {
    if (section.type === "sws-settings") {
      for (const [key, raw] of Object.entries(section.values)) {
        if (RETIRED_SETTINGS_INI_KEYS.includes(key)) continue;
        if (key === AWS_PROJECTS_INI_KEY) {
          const value = parseBoolean(raw);
          if (value === undefined)
            problems.push({ section: "sws-settings", key });
          else awsProjects = value;
          continue;
        }
        const settingKey = SETTING_BY_INI_KEY.get(key);
        if (settingKey !== undefined) {
          linkedSettings.add(settingKey);
          const value = parseSettingValue(raw, DEFAULT_UI_SETTINGS[settingKey]);
          if (
            value !== undefined &&
            validateUiSettings({ ...DEFAULT_UI_SETTINGS, [settingKey]: value })
          )
            settings[settingKey] = value;
          else problems.push({ section: "sws-settings", key });
          continue;
        }
        const consoleName = CONSOLE_BY_INI_KEY.get(key);
        if (consoleName !== undefined) linkedConsole.add(consoleName);
        const value = consoleName === undefined ? undefined : parseBoolean(raw);
        if (consoleName !== undefined && value !== undefined)
          consoleEnhancements[consoleName] = value;
        else problems.push({ section: "sws-settings", key });
      }
      for (const key of Object.keys(section.subsections))
        problems.push({ section: "sws-settings", key });
    } else if (section.type === "sws-tag") {
      const tag = section.name.toLowerCase();
      if (isProfileTag(tag) && !linkedTags.includes(tag)) linkedTags.push(tag);
      const read = readTagSection(section, keptTags);
      if (read.ok) {
        tagRules.push(read.rule);
        keptTags.add(read.rule.tag);
      } else
        problems.push({ section: "sws-tag " + section.name, key: read.key });
    }
  }
  return {
    settings: settings as SharedSettings,
    ...(awsProjects === undefined ? {} : { awsProjects }),
    consoleEnhancements,
    tagRules,
    problems,
    linked: {
      tags: linkedTags,
      settings: INI_SETTING_KEYS.filter((key) => linkedSettings.has(key)),
      consoleEnhancements: CONSOLE_ENHANCEMENTS.filter((name) =>
        linkedConsole.has(name),
      ),
    },
  };
};
