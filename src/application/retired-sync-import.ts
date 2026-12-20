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
export const RETIRED_SYNC_IMPORT_ATTEMPTS_KEY =
  "settings.retiredSyncImportAttempts";
export const MAX_RETIRED_SYNC_IMPORT_ATTEMPTS = 3;

export interface RetiredSyncImportPorts {
  mode(): Promise<StorageMode>;
  readRetired(key: RetiredSyncStorageKey): Promise<unknown>;
  removeRetired(): Promise<void>;
  providers: { write(settings: ProviderIntegrationSettings): Promise<void> };
  settings: { write(settings: UiSettings): Promise<void> };
  mark: { read(): Promise<boolean>; write(): Promise<void> };
  attempts: { read(): Promise<number>; write(count: number): Promise<void> };
}

export type RetiredSyncImportOutcome =
  | { kind: "skipped" }
  | { kind: "local-mode" }
  | { kind: "imported"; keys: RetiredSyncStorageKey[] }
  | { kind: "failed" };

const removeRetiredQuietly = (ports: RetiredSyncImportPorts): void => {
  try {
    void ports.removeRetired().catch(() => undefined);
  } catch {
    return;
  }
};

export const importRetiredSync = async (
  ports: RetiredSyncImportPorts,
): Promise<RetiredSyncImportOutcome> => {
  try {
    if (await ports.mark.read()) {
      removeRetiredQuietly(ports);
      return { kind: "skipped" };
    }
    if ((await ports.mode()) !== "sync") {
      await ports.mark.write();
      removeRetiredQuietly(ports);
      return { kind: "local-mode" };
    }
    const attempts = (await ports.attempts.read()) + 1;
    const readOrGiveUp = async (key: RetiredSyncStorageKey) => {
      try {
        return await ports.readRetired(key);
      } catch (error) {
        if (attempts >= MAX_RETIRED_SYNC_IMPORT_ATTEMPTS) return null;
        throw error;
      }
    };
    let providerValue: unknown;
    let settingsValue: unknown;
    try {
      providerValue = await readOrGiveUp("configuration.provider.settings");
      settingsValue = await readOrGiveUp("settings.ui");
    } catch {
      await ports.attempts.write(attempts);
      return { kind: "failed" };
    }
    const providers = parseProviderIntegrationSettings(providerValue);
    const settings = parseUiSettings(settingsValue);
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
    removeRetiredQuietly(ports);
    return { kind: "imported", keys };
  } catch {
    return { kind: "failed" };
  }
};
