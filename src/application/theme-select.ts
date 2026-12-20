import type { Locale } from "../domain/locale";
import { THEME_PREFERENCES, type ThemePreference } from "../domain/theme";
import { providerCopy } from "./provider-ui";

export interface ThemeSelect {
  element: HTMLDivElement;
  setLocale(locale: Locale): void;
  setPreference(preference: ThemePreference): void;
}

export const createThemeSelect = (options: {
  locale: Locale;
  preference: ThemePreference;
  onChange: (preference: ThemePreference) => void;
}): ThemeSelect => {
  let locale = options.locale;

  const element = document.createElement("div");
  element.className = "options-field options-row";

  const label = document.createElement("label");
  label.htmlFor = "options-theme";
  const caption = document.createElement("span");
  label.append(caption);

  const select = document.createElement("select");
  select.id = "options-theme";
  const items = new Map<ThemePreference, HTMLOptionElement>();
  for (const preference of THEME_PREFERENCES) {
    const item = document.createElement("option");
    item.value = preference;
    items.set(preference, item);
    select.append(item);
  }
  select.value = options.preference;
  label.append(select);

  const applyLocale = (): void => {
    const text = providerCopy(locale);
    caption.textContent = text.themeLabel;
    for (const preference of THEME_PREFERENCES) {
      const item = items.get(preference);
      if (item) item.textContent = text.themeNames[preference];
    }
  };
  applyLocale();

  select.addEventListener("change", () => {
    const value = select.value;
    if ((THEME_PREFERENCES as readonly string[]).includes(value))
      options.onChange(value as ThemePreference);
  });

  element.append(label);

  return {
    element,
    setLocale: (next) => {
      locale = next;
      applyLocale();
    },
    setPreference: (preference) => {
      select.value = preference;
    },
  };
};
