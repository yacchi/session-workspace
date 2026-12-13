import type { AutoRefreshIntervalMinutes } from "../domain/provider-refresh";
import type { ProviderIntegrationSettings } from "../domain/provider-integration";
import type { UiSettings } from "../domain/ui-settings";

export interface LegacyAutoRefreshProviders {
  readLegacyAutoRefreshIntervalMinutes(): Promise<AutoRefreshIntervalMinutes | null>;
  read(): Promise<ProviderIntegrationSettings>;
  write(settings: ProviderIntegrationSettings): Promise<void>;
}

export interface AutoRefreshPreference {
  read(): Promise<{ settings: UiSettings; malformed: boolean }>;
  write(settings: UiSettings): Promise<void>;
}

export const adoptLegacyAutoRefreshInterval = async (
  providers: LegacyAutoRefreshProviders,
  preference: AutoRefreshPreference,
): Promise<AutoRefreshIntervalMinutes | null> => {
  let minutes: AutoRefreshIntervalMinutes | null = null;
  try {
    minutes = await providers.readLegacyAutoRefreshIntervalMinutes();
    if (minutes === null) return null;
    const { settings, malformed } = await preference.read();
    if (malformed) return null;
    await preference.write({
      ...settings,
      autoRefreshIntervalMinutes: minutes,
    });
    await providers.write(await providers.read());
    return minutes;
  } catch {
    return null;
  }
};
