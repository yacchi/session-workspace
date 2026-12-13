import type { ResolvedRoleProfile } from "../domain/configuration";
import type {
  AwsSessionRecord,
  ObservedIdentity,
  SessionMatchConfidence,
} from "../domain/session";
import {
  resolveSessionProfile,
  type ProfileIdentity,
} from "../domain/session-resolution";

export interface SessionDisplayLabel {
  identitySlotKey: AwsSessionRecord["identitySlotKey"];
  profileName: string;
  matchKind: Extract<SessionMatchConfidence, "confirmed" | "unique-inferred">;
  color: string | null;
  emphasis: "none" | "current" | "expected-source";
  configurationRevision: number;
}

export const profileIdentitiesOf = (
  profiles: ReadonlyArray<ResolvedRoleProfile>,
): ProfileIdentity[] =>
  profiles.map((profile) => ({
    profileName: profile.profileName,
    accountRef: profile.accountRef || null,
    roleName: profile.roleName || null,
  }));

export function inferSessionLabel(
  identity: ObservedIdentity,
  record: AwsSessionRecord | null,
  profiles: ReadonlyArray<ResolvedRoleProfile>,
  configurationRevision = 1,
  emphasis: SessionDisplayLabel["emphasis"] = "none",
): SessionDisplayLabel | null {
  if (!record) return null;
  const resolution = resolveSessionProfile(
    identity,
    record,
    profileIdentitiesOf(profiles),
  );
  const profile = profiles.find(
    (candidate) => candidate.profileName === resolution.entryProfileName,
  );
  if (!profile) return null;
  return {
    identitySlotKey: record.identitySlotKey,
    profileName: sanitizeDisplayText(profile.profileName, 120),
    matchKind:
      resolution.basis === "confirmed-current"
        ? "confirmed"
        : "unique-inferred",
    color: sanitizeColor(profile.color),
    emphasis,
    configurationRevision,
  };
}
export function sanitizeDisplayText(value: string, max = 120): string {
  return [...value]
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || code === 127 ? " " : char;
    })
    .join("")
    .trim()
    .slice(0, max);
}
export function sanitizeColor(value: string | null): string | null {
  return value && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null;
}
