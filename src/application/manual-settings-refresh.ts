import type { ParsedIni } from "../domain/ini";
import type { OrganizationMarks } from "../domain/organization-record";
import {
  CONSOLE_ENHANCEMENT_INI_KEYS,
  readSettingsIni,
  SETTINGS_INI_KEYS,
  type SettingsIniLinks,
  type SettingsIniProblem,
} from "../domain/settings-ini";
import { pullSettingsFromIni } from "../domain/settings-ini-pull";
import type { TagRule, UiSettings } from "../domain/ui-settings";
import {
  appliedManualTextOf,
  manualConfigurationOf,
} from "./manual-provider-refresh";
import {
  persistUiSettingsPatch,
  type UiSettingsStore,
} from "./ui-settings-writer";

export interface SettingsPullPorts {
  store: UiSettingsStore;
  marks: () => OrganizationMarks;
}

export interface SettingsIniPullOutcome {
  links: SettingsIniLinks | null;
  problems: readonly SettingsIniProblem[];
  updated: number;
  full: number;
  settings: UiSettings | null;
  failed: boolean;
}

export interface SettingsIniReportLinks {
  tags: readonly string[];
  settings: readonly string[];
}

const parsedOf = (rawIni: string | null): ParsedIni | null => {
  const text = appliedManualTextOf(rawIni);
  return text === null ? null : manualConfigurationOf(text);
};

export const pullSettingsIni = async (
  ports: SettingsPullPorts,
  rawIni: string | null,
): Promise<SettingsIniPullOutcome> => {
  const parsed = parsedOf(rawIni);
  if (parsed === null)
    return {
      links: null,
      problems: [],
      updated: 0,
      full: 0,
      settings: null,
      failed: false,
    };
  const read = readSettingsIni(parsed);
  const { linked: links, problems } = read;
  let current: UiSettings;
  try {
    current = (await ports.store.read()).settings;
  } catch {
    return {
      links,
      problems,
      updated: 0,
      full: 0,
      settings: null,
      failed: true,
    };
  }
  const pull = pullSettingsFromIni(read, current, ports.marks());
  if (Object.keys(pull.patch).length === 0)
    return {
      links,
      problems,
      updated: pull.updated,
      full: pull.full,
      settings: null,
      failed: false,
    };
  const ok = await persistUiSettingsPatch(ports.store, pull.patch);
  if (!ok)
    return {
      links,
      problems,
      updated: 0,
      full: 0,
      settings: null,
      failed: true,
    };
  return {
    links,
    problems,
    updated: pull.updated,
    full: pull.full,
    settings: { ...current, ...pull.patch },
    failed: false,
  };
};

export const reportLinksOf = (
  rawIni: string | null,
  rules: readonly TagRule[],
): SettingsIniReportLinks | null => {
  const parsed = parsedOf(rawIni);
  if (parsed === null) return null;
  const linked = readSettingsIni(parsed).linked;
  return {
    tags: rules
      .filter((rule) => linked.tags.includes(rule.tag))
      .map((rule) => rule.tag),
    settings: [
      ...linked.settings.map((key) => SETTINGS_INI_KEYS[key]),
      ...linked.consoleEnhancements.map(
        (name) => CONSOLE_ENHANCEMENT_INI_KEYS[name],
      ),
    ],
  };
};
