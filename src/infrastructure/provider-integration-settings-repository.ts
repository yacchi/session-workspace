import type { KeyValueArea } from "./storage-areas";
import {
  migrateProviderIntegrationSettings,
  validateProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";

const STORAGE_KEY = "configuration.provider.settings";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ProviderIntegrationSettingsRepository {
  read(): Promise<ProviderIntegrationSettings>;
  write(value: ProviderIntegrationSettings): Promise<void>;
}

export class ChromeStorageProviderIntegrationSettingsRepository
  implements ProviderIntegrationSettingsRepository
{
  constructor(private readonly area: KeyValueArea) {}

  async read(): Promise<ProviderIntegrationSettings> {
    try {
      return migrateProviderIntegrationSettings(
        (await this.area.get(STORAGE_KEY))[STORAGE_KEY],
      );
    } catch {
      return migrateProviderIntegrationSettings(undefined);
    }
  }

  async write(value: ProviderIntegrationSettings): Promise<void> {
    if (!validateProviderIntegrationSettings(value))
      throw new Error("Invalid provider settings");
    await this.area.set({ [STORAGE_KEY]: clone(value) });
  }
}

export interface ProviderSettingsChangeEvents {
  addListener(
    listener: (changes: Record<string, unknown>, areaName: string) => void,
  ): void;
}

export const watchProviderSettings = (
  onChange: () => void,
  events: ProviderSettingsChangeEvents = chrome.storage.onChanged,
): void => {
  events.addListener((changes, areaName) => {
    if (areaName === "local" && Object.hasOwn(changes, STORAGE_KEY)) onChange();
  });
};
