import themeTokens from "../theme.css?raw";
import injectedSurfaces from "./injected-surfaces.css?raw";
import { applyThemePreference } from "../application/theme-controller";
import {
  observeThemePreference,
  readThemePreference,
} from "../infrastructure/theme-preference-source";
import {
  DEFAULT_THEME_PREFERENCE,
  type ThemePreference,
} from "../domain/theme";

export const INJECTED_STYLE_ID = "arw-injected-style";

export const installInjectedTheme = (document: Document): void => {
  const root = document.documentElement;
  if (root) applyThemePreference(root, DEFAULT_THEME_PREFERENCE);
  if (!document.querySelector(`#${INJECTED_STYLE_ID}`)) {
    const style = document.createElement("style");
    style.id = INJECTED_STYLE_ID;
    style.textContent = `${themeTokens}\n${injectedSurfaces}`;
    document.head?.append(style);
  }
  const apply = (preference: ThemePreference): void => {
    if (root) applyThemePreference(root, preference);
  };
  void readThemePreference().then(apply);
  observeThemePreference(apply);
};

export const lazyInjectedTheme = (document: Document): (() => void) => {
  let installed = false;
  return () => {
    if (installed) return;
    installed = true;
    installInjectedTheme(document);
  };
};
