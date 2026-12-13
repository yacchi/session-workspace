import { hasExactKeys, keysOf } from "./exact-keys";

export const PROFILE_USAGE_SCHEMA_VERSION = 1;
export const MAX_TRACKED_PROFILES = 500;
export const MAX_PROFILE_USE_COUNT = 1_000_000;

export interface ProfileUsage {
  schemaVersion: 1;
  countsByProfile: Record<string, number>;
}

export const EMPTY_PROFILE_USAGE: ProfileUsage = {
  schemaVersion: 1,
  countsByProfile: {},
};

const isCount = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value > 0 &&
  value <= MAX_PROFILE_USE_COUNT;

const PROFILE_USAGE_KEYS = keysOf<ProfileUsage>({
  schemaVersion: "required",
  countsByProfile: "required",
});
export const validateProfileUsage = (value: unknown): value is ProfileUsage => {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return false;
  const record = value as Record<string, unknown>;
  if (
    !hasExactKeys(record, PROFILE_USAGE_KEYS) ||
    record.schemaVersion !== PROFILE_USAGE_SCHEMA_VERSION
  )
    return false;
  const counts = record.countsByProfile;
  if (counts === null || typeof counts !== "object" || Array.isArray(counts))
    return false;
  const entries = Object.entries(counts as Record<string, unknown>);
  return (
    entries.length <= MAX_TRACKED_PROFILES &&
    entries.every(([name, count]) => name.length > 0 && isCount(count))
  );
};

export const recordProfileUse = (
  usage: ProfileUsage,
  profileName: string,
): ProfileUsage => {
  if (profileName.length === 0) return usage;
  const next: Record<string, number> = { ...usage.countsByProfile };
  next[profileName] = Math.min(
    MAX_PROFILE_USE_COUNT,
    (next[profileName] ?? 0) + 1,
  );
  const names = Object.keys(next);
  if (names.length <= MAX_TRACKED_PROFILES)
    return { schemaVersion: 1, countsByProfile: next };
  const kept = names
    .sort(
      (left, right) => next[right] - next[left] || left.localeCompare(right),
    )
    .slice(0, MAX_TRACKED_PROFILES);
  const trimmed: Record<string, number> = {};
  for (const name of kept) trimmed[name] = next[name];
  if (!(profileName in trimmed)) trimmed[profileName] = next[profileName];
  return { schemaVersion: 1, countsByProfile: trimmed };
};

export const profileUseCount = (
  usage: ProfileUsage,
  profileName: string,
): number => usage.countsByProfile[profileName] ?? 0;
