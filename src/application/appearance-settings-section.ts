import type { ThemePreference } from "../domain/theme";
import type { UiSettings } from "../domain/ui-settings";
import { providerCopy, type ProviderUiLocale } from "./provider-ui";
import { createThemeSelect } from "./theme-select";

type UiLocalePreference = UiSettings["locale"];

export interface AppearanceSettingsSection {
  readonly element: HTMLElement;
  setLocale(locale: ProviderUiLocale): void;
  setLocalePreference(preference: UiLocalePreference): void;
  setTheme(preference: ThemePreference): void;
}

export const createAppearanceSettingsSection = (options: {
  locale: ProviderUiLocale;
  localePreference?: UiLocalePreference;
  theme: ThemePreference;
  onThemeChange: (preference: ThemePreference) => void;
  onLocaleChange: (preference: UiLocalePreference) => void;
}): AppearanceSettingsSection => {
  let locale = options.locale;

  const section = document.createElement("section");
  section.id = "options-appearance";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "options-appearance-title");

  const title = document.createElement("h2");
  title.id = "options-appearance-title";
  const intro = document.createElement("p");
  intro.className = "options-intro";
  section.append(title, intro);

  const theme = createThemeSelect({
    locale,
    preference: options.theme,
    onChange: options.onThemeChange,
  });
  section.append(theme.element);

  const localeField = document.createElement("div");
  localeField.className = "options-field";
  const localeLabel = document.createElement("label");
  localeLabel.htmlFor = "options-locale";
  const localeCaption = document.createElement("span");
  const localeSelect = document.createElement("select");
  localeSelect.id = "options-locale";
  const localeItems = new Map<UiLocalePreference, HTMLOptionElement>();
  for (const value of ["system", "en", "ja"] as const) {
    const item = document.createElement("option");
    item.value = value;
    localeItems.set(value, item);
    localeSelect.append(item);
  }
  localeSelect.value = options.localePreference ?? options.locale;
  localeLabel.append(localeCaption, localeSelect);
  localeField.append(localeLabel);
  section.append(localeField);

  const applyLocale = (): void => {
    const text = providerCopy(locale);
    title.textContent = text.appearanceTitle;
    intro.textContent = text.appearanceIntro;
    localeCaption.textContent = text.localeLabel;
    for (const [value, item] of localeItems)
      item.textContent = text.localeNames[value];
    theme.setLocale(locale);
  };
  applyLocale();

  localeSelect.addEventListener("change", () => {
    const value = localeSelect.value;
    if (value === "system" || value === "en" || value === "ja")
      options.onLocaleChange(value);
  });

  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      applyLocale();
    },
    setLocalePreference: (preference) => {
      localeSelect.value = preference;
    },
    setTheme: (preference) => {
      theme.setPreference(preference);
    },
  };
};
