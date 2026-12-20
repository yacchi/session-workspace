import type { Locale } from "../domain/locale";
import { resolveUiLocale } from "../domain/ui-settings";
import { browserUiLanguage } from "../infrastructure/browser-language";
import { localOnlyArea } from "../infrastructure/storage-areas";
import { ChromeStorageUiSettingsRepository } from "../infrastructure/ui-settings-repository";

export const readSettingsLocale = async (): Promise<Locale> => {
  try {
    const { settings } = await new ChromeStorageUiSettingsRepository(
      localOnlyArea(),
    ).read();
    return resolveUiLocale(settings.locale, browserUiLanguage());
  } catch {
    return resolveUiLocale("system", browserUiLanguage());
  }
};
