const navigatorLanguage = (): string | null =>
  globalThis.navigator?.language ?? null;

export const browserUiLanguage = (): string | null => {
  try {
    const chromeLanguage = chrome?.i18n?.getUILanguage?.();
    if (chromeLanguage) return chromeLanguage;
  } catch {
    return navigatorLanguage();
  }
  return navigatorLanguage();
};
