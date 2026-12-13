import type { ResolvedRoleProfile } from "./configuration";
import { profileUseCount, type ProfileUsage } from "./profile-usage";

export const PROFILE_ORDERS = ["name", "usage", "priority"] as const;
export type ProfileOrder = (typeof PROFILE_ORDERS)[number];
export const DEFAULT_PROFILE_ORDER: ProfileOrder = "name";

export const validateProfileOrder = (value: unknown): value is ProfileOrder =>
  typeof value === "string" &&
  (PROFILE_ORDERS as readonly string[]).includes(value);

const rank = (profile: ResolvedRoleProfile | undefined): number =>
  profile?.arwPriority ?? Number.NEGATIVE_INFINITY;

export const orderProfileNames = (
  names: readonly string[],
  order: ProfileOrder,
  context: {
    profilesByName?: Readonly<Record<string, ResolvedRoleProfile>>;
    usage?: ProfileUsage;
  } = {},
): string[] => {
  const byName = (left: string, right: string): number =>
    left.localeCompare(right);
  const sorted = [...names];
  if (order === "usage" && context.usage) {
    const usage = context.usage;
    sorted.sort(
      (left, right) =>
        profileUseCount(usage, right) - profileUseCount(usage, left) ||
        byName(left, right),
    );
    return sorted;
  }
  if (order === "priority" && context.profilesByName) {
    const profiles = context.profilesByName;
    sorted.sort(
      (left, right) =>
        rank(profiles[right]) - rank(profiles[left]) || byName(left, right),
    );
    return sorted;
  }
  sorted.sort(byName);
  return sorted;
};
