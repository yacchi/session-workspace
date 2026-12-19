import { hasExactKeys } from "../domain/exact-keys";

const providerIdPattern = /^[a-z][a-z0-9-]{0,79}$/;

export type ProviderRefreshOutcome = "ok" | "failed";

export interface ProviderRefreshState {
  schemaVersion: 1;
  lastAttemptAt: number;
  lastOutcome: ProviderRefreshOutcome;
  lastSuccessAt: number | null;
  lastFailureCode: string | null;
}

export type ProviderRefreshStates = Record<string, ProviderRefreshState>;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);
const safeTime = (value: unknown): value is number =>
  Number.isSafeInteger(value) && (value as number) > 0;

const RETIRED_STATE_KEYS = ["backoffUntil"];

const withoutRetiredKeys = (value: unknown): unknown =>
  plain(value) && RETIRED_STATE_KEYS.some((key) => Object.hasOwn(value, key))
    ? Object.fromEntries(
        Object.entries(value).filter(
          ([key]) => !RETIRED_STATE_KEYS.includes(key),
        ),
      )
    : value;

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
    ],
    optional: [],
  }) &&
  value.schemaVersion === 1 &&
  safeTime(value.lastAttemptAt) &&
  (value.lastOutcome === "ok" || value.lastOutcome === "failed") &&
  (value.lastSuccessAt === null || safeTime(value.lastSuccessAt)) &&
  (value.lastFailureCode === null ||
    (typeof value.lastFailureCode === "string" &&
      /^[A-Z][A-Z0-9_]{0,99}$/.test(value.lastFailureCode)));

export const sanitizeProviderRefreshStates = (
  value: unknown,
): ProviderRefreshStates => {
  if (!plain(value)) return {};
  const states: ProviderRefreshStates = {};
  for (const [providerId, stored] of Object.entries(value)) {
    const state = withoutRetiredKeys(stored);
    if (
      providerIdPattern.test(providerId) &&
      validateProviderRefreshState(state)
    )
      states[providerId] = { ...state };
  }
  return states;
};

export const recordProviderRefreshAttempt = (
  previous: ProviderRefreshState | null | undefined,
  attempt: {
    at: number;
    ok: boolean;
    failureCode?: string | null;
  },
): ProviderRefreshState => ({
  schemaVersion: 1,
  lastAttemptAt: attempt.at,
  lastOutcome: attempt.ok ? "ok" : "failed",
  lastSuccessAt: attempt.ok ? attempt.at : (previous?.lastSuccessAt ?? null),
  lastFailureCode: attempt.ok ? null : (attempt.failureCode ?? null),
});

export const PROVIDER_STALE_AFTER_MS = 60 * 60 * 1_000;

export const providerRefreshStale = (
  state: ProviderRefreshState | null | undefined,
  now: number,
): boolean => !state || now - state.lastAttemptAt >= PROVIDER_STALE_AFTER_MS;
