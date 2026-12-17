import type { ConfigFileFillMark } from "../application/config-file-fill";
import type { LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "settings.configFileFilled";

export class ChromeStorageConfigFileFillRepository
  implements ConfigFileFillMark
{
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<boolean> {
    try {
      return (await this.storage().get(STORAGE_KEY))[STORAGE_KEY] === true;
    } catch {
      return false;
    }
  }

  async write(): Promise<void> {
    try {
      await this.storage().set({ [STORAGE_KEY]: true });
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
