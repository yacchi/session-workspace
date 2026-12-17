import type { LocalOnlyArea } from "./storage-areas";

export class ChromeStorageLocalFlag {
  constructor(
    private readonly key: string,
    private readonly area?: LocalOnlyArea,
  ) {}

  async read(): Promise<boolean> {
    try {
      return (await this.storage().get(this.key))[this.key] === true;
    } catch {
      return false;
    }
  }

  async write(): Promise<void> {
    try {
      await this.storage().set({ [this.key]: true });
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
