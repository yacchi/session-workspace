import {
  emptyProviderBootstrapSettings,
  validateProviderBootstrapSettings,
  type ProviderBootstrapSettings,
} from "../domain/configuration-provider";
import type { LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "configuration.provider.bootstrap";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ProviderBootstrapRepository {
  read(): Promise<ProviderBootstrapSettings>;
  write(value: ProviderBootstrapSettings): Promise<void>;
}

export class ChromeStorageProviderBootstrapRepository
  implements ProviderBootstrapRepository
{
  constructor(private readonly area: LocalOnlyArea = chrome.storage.local) {}

  async read(): Promise<ProviderBootstrapSettings> {
    try {
      const value = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      return validateProviderBootstrapSettings(value)
        ? clone(value)
        : emptyProviderBootstrapSettings();
    } catch {
      return emptyProviderBootstrapSettings();
    }
  }

  async write(value: ProviderBootstrapSettings): Promise<void> {
    if (!validateProviderBootstrapSettings(value))
      throw new Error("Invalid provider bootstrap settings");
    await this.area.set({ [STORAGE_KEY]: clone(value) });
  }
}
