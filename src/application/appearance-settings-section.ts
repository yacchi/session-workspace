import {
  isLocale,
  LOCALE_NAMES,
  SUPPORTED_LOCALES,
  type Locale,
} from "../domain/locale";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../domain/organization-record";
import type { ThemePreference } from "../domain/theme";
import type { UiSettings } from "../domain/ui-settings";
import { markAdministered, organizationCopy } from "./organization-copy";
import { createGuideLink } from "./guide-link";
import { providerCopy } from "./provider-ui";
import { createThemeSelect } from "./theme-select";

type UiLocalePreference = UiSettings["locale"];

export interface AppearanceSettingsSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setLocalePreference(preference: UiLocalePreference): void;
  setTheme(preference: ThemePreference): void;
  setAdministered(marks: OrganizationMarks): void;
}

export const createAppearanceSettingsSection = (options: {
  locale: Locale;
  localePreference?: UiLocalePreference;
  theme: ThemePreference;
  onThemeChange: (preference: ThemePreference) => void;
  onLocaleChange: (preference: UiLocalePreference) => void;
}): AppearanceSettingsSection => {
  let locale = options.locale;
  let marks: OrganizationMarks = NO_ORGANIZATION_MARKS;

  const section = document.createElement("section");
  section.id = "options-appearance";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "options-appearance-title");

  const title = document.createElement("h2");
  title.id = "options-appearance-title";
  const guide = createGuideLink(locale, "settings#appearance");
  const titleRow = document.createElement("div");
  titleRow.className = "options-row";
  titleRow.append(title, guide.element);
  section.append(titleRow);

  const theme = createThemeSelect({
    locale,
    preference: options.theme,
    onChange: options.onThemeChange,
  });
  section.append(theme.element);

  const localeField = document.createElement("div");
  localeField.className = "options-field options-row";
  const localeLabel = document.createElement("label");
  localeLabel.htmlFor = "options-locale";
  const localeCaption = document.createElement("span");
  const localeSelect = document.createElement("select");
  localeSelect.id = "options-locale";
  const localeItems = new Map<UiLocalePreference, HTMLOptionElement>();
  for (const value of ["system", ...SUPPORTED_LOCALES] as const) {
    const item = document.createElement("option");
    item.value = value;
    if (value !== "system") item.setAttribute("lang", value);
    localeItems.set(value, item);
    localeSelect.append(item);
  }
  localeSelect.value = options.localePreference ?? options.locale;
  localeLabel.append(localeCaption, localeSelect);
  localeField.append(localeLabel);
  section.append(localeField);

  const themeControls = Array.from(theme.element.querySelectorAll("select"));

  const applyMarks = (): void => {
    const text = organizationCopy(locale);
    markAdministered(
      theme.element,
      themeControls,
      marks.settings.has("theme") ? text.administered : null,
    );
    markAdministered(
      localeField,
      [localeSelect],
      marks.settings.has("locale") ? text.administered : null,
    );
  };

  const applyLocale = (): void => {
    const text = providerCopy(locale);
    title.textContent = text.appearanceTitle;
    guide.setLocale(locale);
    localeCaption.textContent = text.localeLabel;
    for (const [value, item] of localeItems)
      item.textContent =
        value === "system" ? text.localeSystem : LOCALE_NAMES[value];
    theme.setLocale(locale);
    applyMarks();
  };
  applyLocale();

  localeSelect.addEventListener("change", () => {
    const value = localeSelect.value;
    if (value === "system" || isLocale(value)) options.onLocaleChange(value);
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
    setAdministered: (next) => {
      marks = next;
      applyMarks();
    },
  };
};
