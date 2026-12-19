import { recordProviderRefreshAttempt } from "../domain/provider-refresh";
import {
  providerEntryOf,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import type { ProviderRefreshStateRepository } from "../infrastructure/provider-refresh-state-repository";

export interface ProviderRefreshRecorderOptions {
  settings(): Promise<ProviderIntegrationSettings | null>;
  refresh(providerId: string): Promise<boolean>;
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
}

export const createProviderRefreshRecorder = (
  options: ProviderRefreshRecorderOptions,
): ProviderRefreshRecorder => {
  const now = options.now ?? Date.now;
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
      await options.refresh(providerId);
    },
  };
};
