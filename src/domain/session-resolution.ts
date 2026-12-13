import {
  identifiedProfileName,
  normalizedPrincipal,
  type AwsSessionRecord,
  type ObservedIdentity,
} from "./session";

export interface ProfileIdentity {
  profileName: string;
  accountRef: string | null;
  roleName: string | null;
}

export type SessionResolutionBasis =
  | "confirmed-current"
  | "unique-identity-match"
  | "ambiguous"
  | "none";

export type SessionResolution = {
  basis: SessionResolutionBasis;
  historicalProfileName: string | null;
  entryProfileName: string | null;
  candidateCount: number;
};

const contradicts = (
  profile: ProfileIdentity,
  identity: ObservedIdentity,
): boolean => {
  const principal = normalizedPrincipal(identity.principal);
  if (!identity.accountId || !principal) return false;
  if (!profile.accountRef || !profile.roleName) return false;
  return (
    profile.accountRef !== identity.accountId ||
    normalizedPrincipal(profile.roleName) !== principal
  );
};

export const identityCandidatesOf = (
  identity: ObservedIdentity,
  profiles: ReadonlyArray<ProfileIdentity>,
): ProfileIdentity[] => {
  const principal = normalizedPrincipal(identity.principal);
  if (!identity.accountId || !principal) return [];
  return profiles.filter(
    (profile) =>
      profile.accountRef === identity.accountId &&
      profile.roleName !== null &&
      normalizedPrincipal(profile.roleName) === principal,
  );
};

export const resolveSessionProfile = (
  identity: ObservedIdentity,
  record: Pick<
    AwsSessionRecord,
    "matchConfidence" | "matchedProfileName"
  > | null,
  profiles: ReadonlyArray<ProfileIdentity>,
): SessionResolution => {
  const historicalProfileName = record ? identifiedProfileName(record) : null;
  const candidates = identityCandidatesOf(identity, profiles);
  const declared =
    historicalProfileName === null
      ? undefined
      : profiles.find(
          (profile) => profile.profileName === historicalProfileName,
        );
  if (
    historicalProfileName !== null &&
    declared !== undefined &&
    !contradicts(declared, identity)
  )
    return {
      basis: "confirmed-current",
      historicalProfileName,
      entryProfileName: historicalProfileName,
      candidateCount: candidates.length,
    };
  if (candidates.length === 1)
    return {
      basis: "unique-identity-match",
      historicalProfileName,
      entryProfileName: candidates[0].profileName,
      candidateCount: 1,
    };
  return {
    basis: candidates.length > 1 ? "ambiguous" : "none",
    historicalProfileName,
    entryProfileName: null,
    candidateCount: candidates.length,
  };
};

export const sameSessionResolution = (
  left: Pick<SessionResolution, "basis" | "entryProfileName"> | null,
  right: Pick<SessionResolution, "basis" | "entryProfileName"> | null,
): boolean =>
  left === null || right === null
    ? left === right
    : left.basis === right.basis &&
      left.entryProfileName === right.entryProfileName;
