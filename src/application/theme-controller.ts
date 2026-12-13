import {
  DEFAULT_THEME_PREFERENCE,
  THEME_ATTRIBUTE,
  resolveTheme,
  validateThemePreference,
  type ResolvedTheme,
  type ThemePreference,
} from "../domain/theme";

export interface ThemeRoot {
  setAttribute(name: string, value: string): void;
}

export interface ThemeMediaQuery {
  matches: boolean;
  addEventListener?(
    type: "change",
    listener: (event: { matches: boolean }) => void,
  ): void;
}

export interface ThemeMirror {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const THEME_MIRROR_KEY = "arw.theme";

const mirrorOf = (): ThemeMirror | null => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
};

export const mirroredThemePreference = (
  mirror: ThemeMirror | null = mirrorOf(),
): ThemePreference => {
  try {
    const raw = mirror?.getItem(THEME_MIRROR_KEY);
    return validateThemePreference(raw) ? raw : DEFAULT_THEME_PREFERENCE;
  } catch {
    return DEFAULT_THEME_PREFERENCE;
  }
};

export const rememberThemePreference = (
  preference: ThemePreference,
  mirror: ThemeMirror | null = mirrorOf(),
): void => {
  try {
    mirror?.setItem(THEME_MIRROR_KEY, preference);
  } catch {
    return;
  }
};

export const applyThemePreference = (
  root: ThemeRoot,
  preference: ThemePreference,
): void => {
  root.setAttribute(THEME_ATTRIBUTE, preference);
};

export interface ThemeController {
  preference(): ThemePreference;
  resolved(): ResolvedTheme;
  set(preference: ThemePreference): void;
  observe(listener: (theme: ResolvedTheme) => void): void;
}

export const createThemeController = (options: {
  root: ThemeRoot;
  media?: ThemeMediaQuery | null;
  mirror?: ThemeMirror | null;
  initial?: ThemePreference;
}): ThemeController => {
  const media = options.media ?? null;
  const mirror = options.mirror === undefined ? mirrorOf() : options.mirror;
  let preference =
    options.initial ?? mirroredThemePreference(mirror ?? undefined);
  let resolved = resolveTheme(preference, media?.matches ?? false);
  const listeners: Array<(theme: ResolvedTheme) => void> = [];

  const publish = (): void => {
    const next = resolveTheme(preference, media?.matches ?? false);
    if (next === resolved) return;
    resolved = next;
    for (const listener of listeners) listener(resolved);
  };

  applyThemePreference(options.root, preference);
  media?.addEventListener?.("change", () => {
    publish();
  });

  return {
    preference: () => preference,
    resolved: () => resolved,
    set: (next) => {
      preference = next;
      applyThemePreference(options.root, preference);
      rememberThemePreference(preference, mirror);
      publish();
    },
    observe: (listener) => {
      listeners.push(listener);
    },
  };
};

export const prefersDarkQuery = (): ThemeMediaQuery | null => {
  try {
    return globalThis.matchMedia?.("(prefers-color-scheme: dark)") ?? null;
  } catch {
    return null;
  }
};
