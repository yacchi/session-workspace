import { PROVIDER_REFRESH_ALARM_PREFIX } from "../domain/provider-refresh";

export interface ProviderRefreshAlarms {
  create(name: string, when: number): Promise<void>;
  clear(name: string): Promise<boolean>;
  names(): Promise<string[]>;
}

export class ChromeProviderRefreshAlarms implements ProviderRefreshAlarms {
  async create(name: string, when: number): Promise<void> {
    await chrome.alarms.create(name, { when });
  }

  async clear(name: string): Promise<boolean> {
    return chrome.alarms.clear(name);
  }

  async names(): Promise<string[]> {
    try {
      return (await chrome.alarms.getAll())
        .map((alarm) => alarm.name)
        .filter((name) => name.startsWith(PROVIDER_REFRESH_ALARM_PREFIX));
    } catch {
      return [];
    }
  }
}
