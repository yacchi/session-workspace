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

  async readOrThrow(): Promise<boolean> {
    return (await this.storage().get(this.key))[this.key] === true;
  }

  async write(): Promise<void> {
    await this.storage().set({ [this.key]: true });
  }

  async whenSet(timeoutMs: number): Promise<boolean> {
    if (await this.read()) return true;
    return new Promise<boolean>((resolve) => {
      const settle = (set: boolean): void => {
        clearTimeout(timer);
        chrome.storage.onChanged.removeListener(listener);
        resolve(set);
      };
      const listener = (
        changes: Record<string, chrome.storage.StorageChange>,
        areaName: string,
      ): void => {
        if (areaName === "local" && changes[this.key]?.newValue === true)
          settle(true);
      };
      const timer = setTimeout(() => settle(false), timeoutMs);
      chrome.storage.onChanged.addListener(listener);
      void this.read().then((set) => {
        if (set) settle(true);
      });
    });
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}

export class ChromeStorageLocalCount {
  constructor(
    private readonly key: string,
    private readonly area?: LocalOnlyArea,
  ) {}

  async read(): Promise<number> {
    const value = (await this.storage().get(this.key))[this.key];
    return typeof value === "number" && Number.isInteger(value) && value > 0
      ? value
      : 0;
  }

  async write(count: number): Promise<void> {
    await this.storage().set({ [this.key]: count });
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
