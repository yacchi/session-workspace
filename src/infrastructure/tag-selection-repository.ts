import { isProfileTag } from "../domain/configuration";
import { MAX_TAG_RULES } from "../domain/ui-settings";
import type { LocalOnlyArea } from "./storage-areas";

export const TAG_SELECTION_STORAGE_KEY = "settings.popupTagSelection";

export interface TagSelectionStore {
  read(): Promise<readonly string[]>;
  write(tags: readonly string[]): Promise<void>;
}

export class ChromeStorageTagSelectionRepository implements TagSelectionStore {
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<readonly string[]> {
    try {
      const value = (await this.storage().get(TAG_SELECTION_STORAGE_KEY))[
        TAG_SELECTION_STORAGE_KEY
      ];
      if (!Array.isArray(value)) {
        return [];
      }
      const tags: string[] = [];
      for (const element of value) {
        if (tags.length >= MAX_TAG_RULES) {
          break;
        }
        if (isProfileTag(element) && !tags.includes(element)) {
          tags.push(element);
        }
      }
      return tags;
    } catch {
      return [];
    }
  }

  async write(tags: readonly string[]): Promise<void> {
    try {
      await this.storage().set({
        [TAG_SELECTION_STORAGE_KEY]: [...tags],
      });
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
