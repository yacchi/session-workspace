import type { ConsoleEnhancement } from "../domain/console-enhancements";
import { LOCALE_NAMES, type Locale } from "../domain/locale";
import type { OrganizationSettingKey } from "../domain/organization-document";
import type { TagRule, UiSettings } from "../domain/ui-settings";
import {
  autoRefreshIntervalLabel,
  providerCopy,
  type ProviderCopy,
} from "./provider-ui";

export const onOffText = (locale: Locale, on: boolean): string => {
  const copy = providerCopy(locale);
  return on ? copy.effectiveRenewOn : copy.effectiveRenewOff;
};

const SETTING_LABELS: {
  readonly [K in OrganizationSettingKey]: (copy: ProviderCopy) => string;
} = {
  lifecycleAutomationEnabled: (copy) => copy.lifecycleAutomationLabel,
  locale: (copy) => copy.localeLabel,
  theme: (copy) => copy.themeLabel,
  autoRefreshIntervalMinutes: (copy) => copy.autoRefreshLabel,
  renewalNoticeSeconds: (copy) => copy.renewalNoticeSecondsLabel,
  sameAccountSwitching: (copy) => copy.sameAccountSwitchingLabel,
  sameAccountEntry: (copy) => copy.sameAccountEntryLegend,
  renewBeforeMinutes: (copy) => copy.renewBeforeMinutesLabel,
};

export const settingLabel = (
  locale: Locale,
  key: OrganizationSettingKey,
): string => SETTING_LABELS[key](providerCopy(locale));

const SETTING_VALUES: {
  readonly [K in OrganizationSettingKey]: (
    locale: Locale,
    copy: ProviderCopy,
    value: UiSettings[K],
  ) => string;
} = {
  lifecycleAutomationEnabled: (locale, _copy, value) =>
    onOffText(locale, value),
  locale: (_locale, copy, value) =>
    value === "system" ? copy.localeSystem : LOCALE_NAMES[value],
  theme: (_locale, copy, value) => copy.themeNames[value],
  autoRefreshIntervalMinutes: (_locale, copy, value) =>
    autoRefreshIntervalLabel(copy, value),
  renewalNoticeSeconds: (_locale, _copy, value) => String(value),
  sameAccountSwitching: (locale, _copy, value) => onOffText(locale, value),
  sameAccountEntry: (_locale, copy, value) => copy.sameAccountEntryNames[value],
  renewBeforeMinutes: (_locale, _copy, value) => String(value),
};

export const settingValueText = <K extends OrganizationSettingKey>(
  locale: Locale,
  key: K,
  value: UiSettings[K],
): string => SETTING_VALUES[key](locale, providerCopy(locale), value);

export const consoleEnhancementLabel = (
  locale: Locale,
  name: ConsoleEnhancement,
): string => providerCopy(locale).consoleEnhancementNames[name];

export const tagRuleText = (locale: Locale, rule: TagRule): string => {
  const copy = providerCopy(locale);
  const parts = [copy.tagListingNames[rule.listed]];
  if (rule.color !== undefined) parts.push(rule.color);
  if (rule.priority !== undefined)
    parts.push(`${copy.tagRulePriority}: ${rule.priority}`);
  return parts.join(", ");
};
