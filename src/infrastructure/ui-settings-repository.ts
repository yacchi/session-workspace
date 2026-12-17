import type { KeyValueArea } from "./storage-areas";
import {
  DEFAULT_UI_SETTINGS,
  parseUiSettings,
  validateUiSettings,
  type TagRuleSettings,
  type UiSettings,
} from "../domain/ui-settings";
import { isLocale } from "../domain/locale";
import {
  DEFAULT_THEME_PREFERENCE,
  validateThemePreference,
} from "../domain/theme";

export const UI_SETTINGS_STORAGE_KEY = "settings.ui";
const STORAGE_KEY = UI_SETTINGS_STORAGE_KEY;

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;

const safelyResolvedLocale = (value: unknown): UiSettings["locale"] => {
  const locale = asRecord(value)?.locale;
  return isLocale(locale) ? locale : "en";
};

const safelyResolvedTheme = (value: unknown): UiSettings["theme"] => {
  const theme = asRecord(value)?.theme;
  return validateThemePreference(theme) ? theme : DEFAULT_THEME_PREFERENCE;
};

export interface UiSettingsReadResult {
  settings: UiSettings;
  malformed: boolean;
}

export class ChromeStorageUiSettingsRepository {
  constructor(private readonly area: KeyValueArea) {}
  async read(): Promise<UiSettingsReadResult> {
    try {
      const raw = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      if (raw === undefined)
        return {
          settings: structuredClone(DEFAULT_UI_SETTINGS),
          malformed: false,
        };
      const parsed = parseUiSettings(raw);
      if (!parsed)
        return {
          settings: {
            ...DEFAULT_UI_SETTINGS,
            lifecycleAutomationEnabled: false,
            locale: safelyResolvedLocale(raw),
            theme: safelyResolvedTheme(raw),
          },
          malformed: true,
        };
      return { settings: parsed, malformed: false };
    } catch {
      return {
        settings: {
          ...DEFAULT_UI_SETTINGS,
          lifecycleAutomationEnabled: false,
        },
        malformed: true,
      };
    }
  }
  async write(value: UiSettings): Promise<void> {
    if (!validateUiSettings(value)) throw new Error("UI_SETTINGS_INVALID");
    await this.area.set({ [STORAGE_KEY]: structuredClone(value) });
  }
}

const settingsOf = (value: unknown): TagRuleSettings => {
  const parsed = parseUiSettings(value) ?? DEFAULT_UI_SETTINGS;
  return {
    tagRules: structuredClone(parsed.tagRules),
    preferTagColor: parsed.preferTagColor,
  };
};

export interface UiSettingsChangeEvents {
  addListener(
    listener: (
      changes: Record<string, { oldValue?: unknown; newValue?: unknown }>,
      areaName: string,
    ) => void,
  ): void;
}

export const watchTagRules = (
  onChange: (settings: TagRuleSettings) => void,
  events: UiSettingsChangeEvents = chrome.storage.onChanged,
): void => {
  events.addListener((changes, areaName) => {
    if (areaName !== "local") return;
    if (!Object.hasOwn(changes, UI_SETTINGS_STORAGE_KEY)) return;
    const change = changes[UI_SETTINGS_STORAGE_KEY];
    const previous = settingsOf(change.oldValue);
    const next = settingsOf(change.newValue);
    if (
      JSON.stringify(previous.tagRules) === JSON.stringify(next.tagRules) &&
      previous.preferTagColor === next.preferTagColor
    )
      return;
    onChange(next);
  });
};
