import type { LocalOnlyArea } from "./storage-areas";

const MARK_KEY = "settings.configFileMigrated";
const NEEDED_KEY = "settings.configFileMigrationNeeded";

export class ChromeStorageConfigFileMigrationState {
  constructor(private readonly area?: LocalOnlyArea) {}

  async require(): Promise<void> {
    await this.storage().set({ [NEEDED_KEY]: true });
  }

  async pending(): Promise<boolean> {
    const area = this.storage();
    if ((await area.get(NEEDED_KEY))[NEEDED_KEY] !== true) return false;
    return (await area.get(MARK_KEY))[MARK_KEY] !== true;
  }

  async settle(): Promise<void> {
    const area = this.storage();
    await area.set({ [MARK_KEY]: true });
    await area.remove(NEEDED_KEY);
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
