import type { ActiveConfiguration } from "./configuration-service";
import type {
  ResolvedRoleProfile,
  SourceIdentityMatcher,
} from "../domain/configuration";
import {
  normalizedPrincipal,
  type AwsSessionRecord,
  type IdentitySlotKey,
  type ObservedIdentity,
  identifiedProfileName,
  isSingleSessionKey,
  occupantOf,
} from "../domain/session";
import { identityCenterRoot } from "../domain/issuing-connection";
import { sessionRouteOf, type SessionRoute } from "../domain/session-route";
import type {
  PendingTransition,
  PendingTransitionFailureCode,
} from "../domain/transition";

export interface DirectSwitchOption {
  targetProfileName: string;
  accountRef: string;
  roleName: string;
  displayName: string | null;
  color: string | null;
  region: string | null;
  canContinue: boolean;
  failureCode: PendingTransitionFailureCode | null;
  sourceChoice: "declared-source" | "same-account" | "none";
  route: SessionRoute;
  preferredSourceSlotKey: IdentitySlotKey | null;
  identityCenterBase: { accountId: string; roleName: string } | null;
  roleSessionName: string | null;
}

export const identityMatchesProfile = (
  profile: Pick<ResolvedRoleProfile, "accountRef" | "roleName">,
  identity: ObservedIdentity,
): boolean =>
  Boolean(
    (!/^\d{12}$/.test(profile.accountRef) ||
      identity.accountId === profile.accountRef) &&
      normalizedPrincipal(identity.principal) ===
        normalizedPrincipal(profile.roleName),
  );

export const identityMatchesSourceMatcher = (
  matcher: SourceIdentityMatcher,
  identity: ObservedIdentity,
): boolean => {
  if (
    /^\d{12}$/.test(matcher.accountRef) &&
    identity.accountId !== matcher.accountRef
  )
    return false;
  if (matcher.roleName === null) return true;
  return (
    normalizedPrincipal(identity.principal) ===
    normalizedPrincipal(matcher.roleName)
  );
};

export const declaredSourceMatcherOf = (
  profilesByName: Readonly<
    Record<
      string,
      | Pick<ResolvedRoleProfile, "sourceProfileName" | "sourceIdentityMatcher">
      | undefined
    >
  >,
  profileName: string,
): SourceIdentityMatcher | null =>
  profilesByName[profilesByName[profileName]?.sourceProfileName ?? profileName]
    ?.sourceIdentityMatcher ?? null;

const sourceMatches = (
  matcher: SourceIdentityMatcher | null,
  credentialSourceProfileName: string,
  record: AwsSessionRecord,
): boolean => {
  if (!matcher) return false;
  const identified = identifiedProfileName(record);
  if (identified !== null && identified !== credentialSourceProfileName)
    return false;
  if (!identityMatchesSourceMatcher(matcher, record.identity)) return false;
  return (
    matcher.roleName !== null || identified === credentialSourceProfileName
  );
};

export const buildOfficialSwitchRoleUrl = (
  accountRef: string,
  roleName: string,
): string => {
  const url = new URL("https://signin.aws.amazon.com/switchrole");
  url.searchParams.set("account", accountRef);
  url.searchParams.set("roleName", roleName);
  return url.toString();
};

export const namedByUnconfirmedLandings = (
  records: ReadonlyArray<AwsSessionRecord>,
  transitions: ReadonlyArray<PendingTransition>,
  profilesByName: Readonly<Record<string, ResolvedRoleProfile | undefined>>,
): ReadonlyArray<AwsSessionRecord> => {
  const landings = transitions
    .filter((transition) => transition.state === "switch_submitted")
    .sort((a, b) => b.requestedAt - a.requestedAt);
  if (landings.length === 0) return records;
  return records.map((record) => {
    if (record.status !== "active" || identifiedProfileName(record) === null)
      return record;
    const landing = landings.find((transition) => {
      const profile = profilesByName[transition.targetProfileName];
      return (
        profile !== undefined &&
        transition.occupancyBefore !== null &&
        occupantOf(transition.occupancyBefore, record.identitySlotKey) ===
          null &&
        (record.confirmedAssumedAt === null ||
          record.confirmedAssumedAt < transition.requestedAt) &&
        identityMatchesProfile(profile, record.identity)
      );
    });
    return landing
      ? { ...record, matchedProfileName: landing.targetProfileName }
      : record;
  });
};

export const evaluateDirectSwitch = (
  active: ActiveConfiguration | null,
  targetProfileName: string,
  records: ReadonlyArray<AwsSessionRecord> = [],
  activeAwsSlotKeys: ReadonlySet<IdentitySlotKey> = new Set(),
  sameAccountFallback = false,
): DirectSwitchOption | null => {
  if (!active) return null;
  const target = active.graph.profilesByName[targetProfileName];
  if (!target) return null;
  const credentialSourceName = target.sourceProfileName ?? target.profileName;
  const listedSlots = [...activeAwsSlotKeys].some(
    (key) => !isSingleSessionKey(key),
  );
  const open = records.filter(
    (record) =>
      record.status === "active" &&
      activeAwsSlotKeys.has(record.identitySlotKey) &&
      !(listedSlots && isSingleSessionKey(record.identitySlotKey)),
  );
  const declaredSource = declaredSourceMatcherOf(
    active.graph.profilesByName,
    target.profileName,
  );
  const matching = open.filter((record) =>
    sourceMatches(declaredSource, credentialSourceName, record),
  );
  const route = sessionRouteOf(active.graph, target.profileName);
  const sameAccount =
    matching.length === 0 &&
    sameAccountFallback &&
    (route.entry === "chain" || route.entry === "unknown") &&
    target.accountRef
      ? open.filter((record) => record.identity.accountId === target.accountRef)
      : [];
  const failureCode: PendingTransitionFailureCode | null = !target.usable
    ? "TARGET_PROFILE_UNUSABLE"
    : !target.accountRef || !target.roleName || route.entry === "unreachable"
      ? "TARGET_PROFILE_UNUSABLE"
      : null;
  return {
    targetProfileName: target.profileName,
    accountRef: target.accountRef,
    roleName: target.roleName,
    displayName: target.displayName,
    color: target.color,
    region: target.region,
    canContinue: failureCode === null,
    failureCode,
    sourceChoice:
      matching.length === 1
        ? "declared-source"
        : sameAccount.length === 1
          ? "same-account"
          : "none",
    route,
    preferredSourceSlotKey:
      matching.length === 1
        ? matching[0].identitySlotKey
        : sameAccount.length === 1
          ? sameAccount[0].identitySlotKey
          : null,
    identityCenterBase:
      identityCenterRoot(active.graph.profilesByName, target.profileName)
        ?.identityCenterBase ?? null,
    roleSessionName: target.roleSessionName,
  };
};

export const uniquelyMatchTargetRecord = (
  target: ResolvedRoleProfile,
  records: ReadonlyArray<AwsSessionRecord>,
  expectedTabId: number,
  profiles: ReadonlyArray<ResolvedRoleProfile> = [target],
): AwsSessionRecord | null => {
  const matches = records.filter(
    (record) =>
      record.status === "active" &&
      record.tabIds.includes(expectedTabId) &&
      identityMatchesProfile(target, record.identity),
  );
  if (matches.length !== 1) return null;
  const matchingProfiles = profiles.filter(
    (profile) =>
      profile.usable && identityMatchesProfile(profile, matches[0].identity),
  );
  return matchingProfiles.length === 1 &&
    matchingProfiles[0].profileName === target.profileName
    ? matches[0]
    : null;
};
