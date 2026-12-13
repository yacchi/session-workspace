import {
  DEFAULT_OPTIONS_SECTION,
  validateOptionsSectionId,
  type OptionsSectionId,
} from "../domain/options-section";
import type { LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "settings.optionsSection";

export interface OptionsSectionRepository {
  read(): Promise<OptionsSectionId>;
  write(value: OptionsSectionId): Promise<void>;
}

export class ChromeStorageOptionsSectionRepository
  implements OptionsSectionRepository
{
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<OptionsSectionId> {
    try {
      const value = (await this.storage().get(STORAGE_KEY))[STORAGE_KEY];
      if (validateOptionsSectionId(value)) return value;
      return DEFAULT_OPTIONS_SECTION;
    } catch {
      return DEFAULT_OPTIONS_SECTION;
    }
  }

  async write(value: OptionsSectionId): Promise<void> {
    if (!validateOptionsSectionId(value))
      throw new Error("OPTIONS_SECTION_INVALID");
    try {
      await this.storage().set({ [STORAGE_KEY]: value });
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
