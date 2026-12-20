import {
  parseProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import type {
  RetiredSyncStorageKey,
  StorageMode,
} from "../domain/sync-storage";
import { parseUiSettings, type UiSettings } from "../domain/ui-settings";

export const RETIRED_SYNC_IMPORT_MARK_KEY = "settings.retiredSyncImported";

export interface RetiredSyncImportPorts {
  mode(): Promise<StorageMode>;
  readRetired(key: RetiredSyncStorageKey): Promise<unknown>;
  providers: { write(settings: ProviderIntegrationSettings): Promise<void> };
  settings: { write(settings: UiSettings): Promise<void> };
  mark: { read(): Promise<boolean>; write(): Promise<void> };
}

export type RetiredSyncImportOutcome =
  | { kind: "skipped" }
  | { kind: "local-mode" }
  | { kind: "imported"; keys: RetiredSyncStorageKey[] }
  | { kind: "failed" };

export const importRetiredSync = async (
  ports: RetiredSyncImportPorts,
): Promise<RetiredSyncImportOutcome> => {
  try {
    if (await ports.mark.read()) return { kind: "skipped" };
    if ((await ports.mode()) !== "sync") {
      await ports.mark.write();
      return { kind: "local-mode" };
    }
    const providers = parseProviderIntegrationSettings(
      await ports.readRetired("configuration.provider.settings"),
    );
    const settings = parseUiSettings(await ports.readRetired("settings.ui"));
    const keys: RetiredSyncStorageKey[] = [];
    if (providers !== null) {
      await ports.providers.write(providers);
      keys.push("configuration.provider.settings");
    }
    if (settings !== null) {
      await ports.settings.write(settings);
      keys.push("settings.ui");
    }
    await ports.mark.write();
    return { kind: "imported", keys };
  } catch {
    return { kind: "failed" };
  }
};
