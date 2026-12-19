import {
  isProfileColor,
  isProfilePriority,
  isProfileTag,
} from "./configuration";
import { hasExactKeys, keysOf } from "./exact-keys";
import {
  DEFAULT_CONSOLE_ENHANCEMENTS,
  parseConsoleEnhancements,
  validateConsoleEnhancements,
  type ConsoleEnhancements,
} from "./console-enhancements";
import {
  EFFECTIVE_COLUMNS,
  isEffectiveColumn,
  type EffectiveColumn,
} from "./effective-configuration";
import {
  DEFAULT_PROFILE_ORDER,
  validateProfileOrder,
  type ProfileOrder,
} from "./profile-order";
import {
  DEFAULT_THEME_PREFERENCE,
  validateThemePreference,
  type ThemePreference,
} from "./theme";
import { closestLocale, isLocale, type Locale } from "./locale";

export const DEFAULT_RENEWAL_NOTICE_SECONDS = 8;
export const MAX_RENEWAL_NOTICE_SECONDS = 60;

export interface UiSettings {
  schemaVersion: 1;
  lifecycleAutomationEnabled: boolean;
  locale: Locale | "system";
  theme: ThemePreference;
  renewalNoticeSeconds: number;
  profileOrder: ProfileOrder;
  sameAccountSwitching: boolean;
  sameAccountEntry: SameAccountEntry;
  effectiveColumns: readonly EffectiveColumn[];
  consoleEnhancements: ConsoleEnhancements;
  renewBeforeMinutes: number;
  tagRules: readonly TagRule[];
  preferTagColor: boolean;
  detectOpenPortals: boolean;
  providerCacheMaxAgeMinutes: ProviderCacheMaxAge;
}

export const TAG_LISTINGS = ["always", "search"] as const;
export type TagListing = (typeof TAG_LISTINGS)[number];
export interface TagRule {
  tag: string;
  listed: TagListing;
  color?: string;
  priority?: number;
}
export const MAX_TAG_RULES = 32;
export const DEFAULT_TAG_RULES: readonly TagRule[] = [];
const TAG_RULE_KEYS = keysOf<TagRule>({
  tag: "required",
  listed: "required",
  color: "optional",
  priority: "optional",
});
const isTagRule = (value: unknown): value is TagRule =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  hasExactKeys(value as Record<string, unknown>, TAG_RULE_KEYS) &&
  isProfileTag((value as TagRule).tag) &&
  (TAG_LISTINGS as readonly string[]).includes((value as TagRule).listed) &&
  (!("color" in value) || isProfileColor((value as TagRule).color)) &&
  (!("priority" in value) || isProfilePriority((value as TagRule).priority));
export const validateTagRules = (value: unknown): value is readonly TagRule[] =>
  Array.isArray(value) &&
  value.length <= MAX_TAG_RULES &&
  value.every(isTagRule) &&
  new Set(value.map((rule) => rule.tag)).size === value.length;
export type TagRuleSettings = Pick<UiSettings, "tagRules" | "preferTagColor">;

export const SAME_ACCOUNT_ENTRIES = ["ask", "add", "replace"] as const;
export type SameAccountEntry = (typeof SAME_ACCOUNT_ENTRIES)[number];
export const DEFAULT_SAME_ACCOUNT_ENTRY: SameAccountEntry = "ask";
export const isSameAccountEntry = (value: unknown): value is SameAccountEntry =>
  typeof value === "string" &&
  (SAME_ACCOUNT_ENTRIES as readonly string[]).includes(value);

export const DEFAULT_RENEW_BEFORE_MINUTES = 10;
export const MAX_RENEW_BEFORE_MINUTES = 60;
export const isRenewBeforeMinutes = (value: unknown): value is number =>
  Number.isSafeInteger(value) &&
  (value as number) >= 1 &&
  (value as number) <= MAX_RENEW_BEFORE_MINUTES;
export const MIN_PROVIDER_CACHE_MAX_AGE_MINUTES = 10;
export const MAX_PROVIDER_CACHE_MAX_AGE_MINUTES = 1440;
export const DEFAULT_PROVIDER_CACHE_MAX_AGE_MINUTES = 60;
export type ProviderCacheMaxAge = number | "manual";
export const isProviderCacheMaxAgeMinutes = (value: unknown): value is number =>
  Number.isSafeInteger(value) &&
  (value as number) >= MIN_PROVIDER_CACHE_MAX_AGE_MINUTES &&
  (value as number) <= MAX_PROVIDER_CACHE_MAX_AGE_MINUTES;
export const isProviderCacheMaxAge = (
  value: unknown,
): value is ProviderCacheMaxAge =>
  value === "manual" || isProviderCacheMaxAgeMinutes(value);

export const renewBeforeMs = (minutes: number): number => minutes * 60 * 1000;

export const DEFAULT_UI_SETTINGS: UiSettings = {
  schemaVersion: 1,
  lifecycleAutomationEnabled: true,
  locale: "system",
  theme: DEFAULT_THEME_PREFERENCE,
  renewalNoticeSeconds: DEFAULT_RENEWAL_NOTICE_SECONDS,
  profileOrder: DEFAULT_PROFILE_ORDER,
  sameAccountSwitching: true,
  sameAccountEntry: DEFAULT_SAME_ACCOUNT_ENTRY,
  effectiveColumns: EFFECTIVE_COLUMNS,
  consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
  renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
  tagRules: DEFAULT_TAG_RULES,
  preferTagColor: false,
  detectOpenPortals: true,
  providerCacheMaxAgeMinutes: DEFAULT_PROVIDER_CACHE_MAX_AGE_MINUTES,
};

const UI_SETTINGS_KEYS = keysOf<UiSettings>({
  schemaVersion: "required",
  lifecycleAutomationEnabled: "required",
  locale: "required",
  theme: "required",
  renewalNoticeSeconds: "required",
  profileOrder: "required",
  sameAccountSwitching: "required",
  sameAccountEntry: "required",
  effectiveColumns: "required",
  consoleEnhancements: "required",
  renewBeforeMinutes: "required",
  tagRules: "required",
  preferTagColor: "required",
  detectOpenPortals: "required",
  providerCacheMaxAgeMinutes: "required",
});
export const validateEffectiveColumns = (
  value: unknown,
): value is readonly EffectiveColumn[] =>
  Array.isArray(value) &&
  value.length > 0 &&
  value.length <= EFFECTIVE_COLUMNS.length &&
  value.every(isEffectiveColumn) &&
  new Set(value).size === value.length &&
  value.includes("profile");

export const validateUiSettings = (value: unknown): value is UiSettings =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  hasExactKeys(value as Record<string, unknown>, UI_SETTINGS_KEYS) &&
  (value as UiSettings).schemaVersion === 1 &&
  typeof (value as UiSettings).lifecycleAutomationEnabled === "boolean" &&
  ((value as UiSettings).locale === "system" ||
    isLocale((value as UiSettings).locale)) &&
  validateThemePreference((value as UiSettings).theme) &&
  validateProfileOrder((value as UiSettings).profileOrder) &&
  typeof (value as UiSettings).sameAccountSwitching === "boolean" &&
  isSameAccountEntry((value as UiSettings).sameAccountEntry) &&
  validateEffectiveColumns((value as UiSettings).effectiveColumns) &&
  validateConsoleEnhancements((value as UiSettings).consoleEnhancements) &&
  Number.isSafeInteger((value as UiSettings).renewalNoticeSeconds) &&
  (value as UiSettings).renewalNoticeSeconds >= 0 &&
  (value as UiSettings).renewalNoticeSeconds <= MAX_RENEWAL_NOTICE_SECONDS &&
  isRenewBeforeMinutes((value as UiSettings).renewBeforeMinutes) &&
  validateTagRules((value as UiSettings).tagRules) &&
  typeof (value as UiSettings).preferTagColor === "boolean" &&
  typeof (value as UiSettings).detectOpenPortals === "boolean" &&
  isProviderCacheMaxAge((value as UiSettings).providerCacheMaxAgeMinutes);

const LATER_ADDITIONS: Readonly<Record<string, unknown>> = {
  theme: DEFAULT_THEME_PREFERENCE,
  renewalNoticeSeconds: DEFAULT_RENEWAL_NOTICE_SECONDS,
  profileOrder: DEFAULT_PROFILE_ORDER,
  sameAccountSwitching: true,
  sameAccountEntry: DEFAULT_SAME_ACCOUNT_ENTRY,
  effectiveColumns: EFFECTIVE_COLUMNS,
  consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
  renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
  tagRules: DEFAULT_TAG_RULES,
  preferTagColor: false,
  detectOpenPortals: true,
  providerCacheMaxAgeMinutes: DEFAULT_PROVIDER_CACHE_MAX_AGE_MINUTES,
};

const RETIRED_KEYS = [
  "identityCenterRefreshEnabled",
  "identityCenterReauthorizeHours",
  "sessionEntry",
  "autoRefreshIntervalMinutes",
] as const;

export const parseUiSettings = (value: unknown): UiSettings | null => {
  if (validateUiSettings(value)) return structuredClone(value);
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return null;
  const record = { ...(value as Record<string, unknown>) };
  for (const key of RETIRED_KEYS) {
    delete record[key];
  }
  for (const [key, fallback] of Object.entries(LATER_ADDITIONS))
    if (!(key in record)) record[key] = fallback;
  if ("consoleEnhancements" in record) {
    const filled = parseConsoleEnhancements(record.consoleEnhancements);
    if (filled === null) return null;
    record.consoleEnhancements = filled;
  }
  return validateUiSettings(record) ? record : null;
};

export const resolveUiLocale = (
  preference: UiSettings["locale"],
  browserLanguage: string | null | undefined,
): Locale =>
  preference === "system" ? closestLocale(browserLanguage) : preference;
