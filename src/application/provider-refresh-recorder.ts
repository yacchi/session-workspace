import {
  providerRefreshStale,
  recordProviderRefreshAttempt,
} from "../domain/provider-refresh";
import {
  providerEntryOf,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import type { ProviderCacheMaxAge } from "../domain/ui-settings";
import type { ProviderRefreshStateRepository } from "../infrastructure/provider-refresh-state-repository";

export interface ProviderRefreshRecorderOptions {
  settings(): Promise<ProviderIntegrationSettings | null>;
  refresh(providerId: string): Promise<boolean>;
  connected(providerId: string): Promise<boolean>;
  maxAge(): Promise<ProviderCacheMaxAge>;
  states: ProviderRefreshStateRepository;
  now?: () => number;
}

export interface ProviderRefreshRecorder {
  recordFetch(
    providerId: string,
    ok: boolean,
    failureCode: string | null,
  ): Promise<void>;
  authorized(providerId: string): Promise<void>;
  refreshStale(): Promise<void>;
  roleRefused(providerId: string): Promise<void>;
}

export const createProviderRefreshRecorder = (
  options: ProviderRefreshRecorderOptions,
): ProviderRefreshRecorder => {
  const now = options.now ?? Date.now;
  const fetching = new Map<string, Promise<void>>();
  let sweeping: Promise<void> | null = null;
  const fetchOnce = (providerId: string): Promise<void> => {
    const running = fetching.get(providerId);
    if (running !== undefined) return running;
    const started = options
      .refresh(providerId)
      .then(
        () => undefined,
        () => undefined,
      )
      .finally(() => fetching.delete(providerId));
    fetching.set(providerId, started);
    return started;
  };
  const sweep = async (): Promise<void> => {
    const maxAge = await options.maxAge();
    if (maxAge === "manual") return;
    const settings = await options.settings();
    if (settings === null) return;
    const states = await options.states.read();
    for (const entry of settings.providers) {
      if (!entry.enabled || fetching.has(entry.id)) continue;
      if (!providerRefreshStale(states[entry.id], now(), maxAge)) continue;
      if (!(await options.connected(entry.id))) continue;
      await fetchOnce(entry.id);
    }
  };
  return {
    async recordFetch(providerId, ok, failureCode) {
      const previous = (await options.states.read())[providerId] ?? null;
      await options.states.write(
        providerId,
        recordProviderRefreshAttempt(previous, {
          at: now(),
          ok,
          failureCode,
        }),
      );
    },
    async authorized(providerId) {
      const entry = providerEntryOf(await options.settings(), providerId);
      if (entry === null || !entry.enabled) return;
      await fetchOnce(providerId);
    },
    async roleRefused(providerId) {
      if ((await options.maxAge()) === "manual") return;
      const entry = providerEntryOf(await options.settings(), providerId);
      if (entry === null || !entry.enabled) return;
      if (!(await options.connected(providerId))) return;
      await fetchOnce(providerId);
    },
    refreshStale() {
      sweeping ??= sweep().finally(() => {
        sweeping = null;
      });
      return sweeping;
    },
  };
};
