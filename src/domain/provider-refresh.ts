import { hasExactKeys } from "../domain/exact-keys";
import type { ProviderEntry } from "./provider-integration";

export const AUTO_REFRESH_OFF = 0 as const;
export const AUTO_REFRESH_INTERVAL_MINUTES = [
  AUTO_REFRESH_OFF,
  15,
  60,
  360,
  1440,
] as const;

export type AutoRefreshIntervalMinutes =
  (typeof AUTO_REFRESH_INTERVAL_MINUTES)[number];

export const PROVIDER_REFRESH_AUTH_BACKOFF_MS = 6 * 60 * 60 * 1_000;

export const PROVIDER_REFRESH_OBSERVER_WINDOW_MS = 5 * 60 * 1_000;

export const PROVIDER_REFRESH_ALARM_PREFIX = "arw-provider-refresh:";

const providerIdPattern = /^[a-z][a-z0-9-]{0,79}$/;

export const validateAutoRefreshIntervalMinutes = (
  value: unknown,
): value is AutoRefreshIntervalMinutes =>
  typeof value === "number" &&
  (AUTO_REFRESH_INTERVAL_MINUTES as readonly number[]).includes(value);

export const autoRefreshIntervalMs = (value: unknown): number | null =>
  validateAutoRefreshIntervalMinutes(value) && value !== AUTO_REFRESH_OFF
    ? value * 60 * 1_000
    : null;

export const providerRefreshAlarmName = (providerId: string): string =>
  `${PROVIDER_REFRESH_ALARM_PREFIX}${providerId}`;

export const providerIdOfRefreshAlarm = (name: string): string | null => {
  if (!name.startsWith(PROVIDER_REFRESH_ALARM_PREFIX)) return null;
  const providerId = name.slice(PROVIDER_REFRESH_ALARM_PREFIX.length);
  return providerIdPattern.test(providerId) ? providerId : null;
};

export type ProviderRefreshOutcome = "ok" | "failed";

export interface ProviderRefreshState {
  schemaVersion: 1;
  lastAttemptAt: number;
  lastOutcome: ProviderRefreshOutcome;
  lastSuccessAt: number | null;
  lastFailureCode: string | null;
  backoffUntil: number | null;
}

export type ProviderRefreshStates = Record<string, ProviderRefreshState>;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const safeTime = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;

export const validateProviderRefreshState = (
  value: unknown,
): value is ProviderRefreshState =>
  plain(value) &&
  hasExactKeys(value, {
    required: [
      "schemaVersion",
      "lastAttemptAt",
      "lastOutcome",
      "lastSuccessAt",
      "lastFailureCode",
      "backoffUntil",
    ],
    optional: [],
  }) &&
  value.schemaVersion === 1 &&
  safeTime(value.lastAttemptAt) &&
  (value.lastOutcome === "ok" || value.lastOutcome === "failed") &&
  (value.lastSuccessAt === null || safeTime(value.lastSuccessAt)) &&
  (value.lastFailureCode === null ||
    (typeof value.lastFailureCode === "string" &&
      /^[A-Z][A-Z0-9_]{0,99}$/.test(value.lastFailureCode))) &&
  (value.backoffUntil === null || safeTime(value.backoffUntil));

export const sanitizeProviderRefreshStates = (
  value: unknown,
): ProviderRefreshStates => {
  if (!plain(value)) return {};
  const states: ProviderRefreshStates = {};
  for (const [providerId, state] of Object.entries(value))
    if (
      providerIdPattern.test(providerId) &&
      validateProviderRefreshState(state)
    )
      states[providerId] = { ...state };
  return states;
};

export const recordProviderRefreshAttempt = (
  previous: ProviderRefreshState | null | undefined,
  attempt: {
    at: number;
    ok: boolean;
    failureCode?: string | null;
    backoffUntil?: number | null;
  },
): ProviderRefreshState => ({
  schemaVersion: 1,
  lastAttemptAt: attempt.at,
  lastOutcome: attempt.ok ? "ok" : "failed",
  lastSuccessAt: attempt.ok ? attempt.at : (previous?.lastSuccessAt ?? null),
  lastFailureCode: attempt.ok ? null : (attempt.failureCode ?? null),
  backoffUntil: attempt.backoffUntil ?? null,
});

export const providerRefreshBackedOff = (
  state: ProviderRefreshState | null | undefined,
  now: number,
): boolean => state?.backoffUntil != null && state.backoffUntil > now;

export const providerRefreshDue = (
  entry: ProviderEntry,
  state: ProviderRefreshState | null | undefined,
  now: number,
  intervalMs: number | null,
): boolean => {
  if (!entry.enabled || intervalMs === null) return false;
  if (providerRefreshBackedOff(state, now)) return false;
  if (!state) return true;
  return now - state.lastAttemptAt >= intervalMs;
};

export const nextProviderRefreshAt = (
  entry: ProviderEntry,
  state: ProviderRefreshState | null | undefined,
  now: number,
  intervalMs: number | null,
): number | null => {
  if (!entry.enabled || intervalMs === null) return null;
  const backoffUntil = state?.backoffUntil ?? null;
  const earliest = now + intervalMs;
  return backoffUntil !== null && backoffUntil > earliest
    ? backoffUntil
    : earliest;
};
