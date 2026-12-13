import type { Locale } from "../domain/locale";
import { resolveUiLocale } from "../domain/ui-settings";
import { browserUiLanguage } from "../infrastructure/browser-language";
import { createSyncStack } from "../infrastructure/sync-stack";
import { ChromeStorageUiSettingsRepository } from "../infrastructure/ui-settings-repository";

export const readSettingsLocale = async (): Promise<Locale> => {
  try {
    const { settings } = await new ChromeStorageUiSettingsRepository(
      createSyncStack().area,
    ).read();
    return resolveUiLocale(settings.locale, browserUiLanguage());
  } catch {
    return resolveUiLocale("system", browserUiLanguage());
  }
};
