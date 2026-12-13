import {
  DEFAULT_THEME_PREFERENCE,
  validateThemePreference,
  type ThemePreference,
} from "../domain/theme";
import { parseUiSettings } from "../domain/ui-settings";

const STORAGE_KEY = "settings.ui";

const preferenceOf = (raw: unknown): ThemePreference => {
  const parsed = parseUiSettings(raw);
  if (parsed) return parsed.theme;
  const theme =
    raw !== null && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as { theme?: unknown }).theme
      : undefined;
  return validateThemePreference(theme) ? theme : DEFAULT_THEME_PREFERENCE;
};

export const readThemePreference = async (): Promise<ThemePreference> => {
  try {
    const stored = await chrome.storage.local.get(STORAGE_KEY);
    return preferenceOf(stored[STORAGE_KEY]);
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
};

export const observeThemePreference = (
  listener: (preference: ThemePreference) => void,
): void => {
  try {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local" || !(STORAGE_KEY in changes)) return;
      listener(preferenceOf(changes[STORAGE_KEY].newValue));
    });
  } catch {
    return;
  }
};
