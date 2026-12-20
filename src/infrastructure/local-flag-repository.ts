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

  async whenSet(): Promise<void> {
    if (await this.read()) return;
    await new Promise<void>((resolve) => {
      const settle = (): void => {
        chrome.storage.onChanged.removeListener(listener);
        resolve();
      };
      const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string,
      ): void => {
        if (areaName === "local" && changes[this.key]?.newValue === true)
          settle();
      };
      chrome.storage.onChanged.addListener(listener);
      void this.read().then((set) => {
        if (set) settle();
      });
    });
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
