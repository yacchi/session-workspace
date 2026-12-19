import { diagnostic, type Diagnostic } from "./diagnostics";
import {
  formatRolePatterns,
  MAX_SHOWN_CANDIDATES,
  parseRolePatterns,
  resolveRolePatterns,
} from "./fetch-identity-pattern";
import { formatIni, parseIni, type IniProfile } from "./ini";

export const PROFILE_ROLE_PATTERN_KEY = "sws_sso_role_name";

export type AssignedRolesLookup = (
  sessionName: string,
  accountId: string,
) => Promise<string[] | null>;

export interface ProfileRolePatternResult {
  text: string;
  diagnostics: Diagnostic[];
}

const without = (
  values: Readonly<Record<string, string>>,
  ...keys: string[]
): Record<string, string> =>
  Object.fromEntries(
    Object.entries(values).filter(([key]) => !keys.includes(key)),
  );

const listed = (roles: readonly string[]): string =>
  roles.length === 0 ? "none" : roles.slice(0, MAX_SHOWN_CANDIDATES).join(", ");

export const resolveProfileRolePatterns = async (
  rawIni: string,
  lookup: AssignedRolesLookup,
): Promise<ProfileRolePatternResult> => {
  let parsed;
  try {
    parsed = parseIni(rawIni, "tolerant");
  } catch {
    return { text: rawIni, diagnostics: [] };
  }
  if (
    !parsed.profiles.some(
      (profile) => PROFILE_ROLE_PATTERN_KEY in profile.values,
    )
  ) {
    return { text: rawIni, diagnostics: [] };
  }
  const diagnostics: Diagnostic[] = [];
  const roleLists = new Map<string, Promise<string[] | null>>();
  const rolesOf = (
    session: string,
    account: string,
  ): Promise<string[] | null> => {
    const key = `${session}|${account}`;
    const held = roleLists.get(key);
    if (held !== undefined) return held;
    const fresh = lookup(session, account).catch(() => null);
    roleLists.set(key, fresh);
    return fresh;
  };
  const fail = (
    profile: IniProfile,
    message: string,
    severity: "error" | "warning" = "error",
  ): IniProfile => {
    diagnostics.push(
      diagnostic(
        "INVALID_VALUE",
        message,
        profile.name,
        PROFILE_ROLE_PATTERN_KEY,
        severity,
      ),
    );
    return {
      ...profile,
      values: without(
        profile.values,
        PROFILE_ROLE_PATTERN_KEY,
        "sso_role_name",
      ),
    };
  };
  const profiles: IniProfile[] = [];
  for (const profile of parsed.profiles) {
    const patternText = profile.values[PROFILE_ROLE_PATTERN_KEY];
    if (patternText === undefined) {
      profiles.push(profile);
      continue;
    }
    const session = profile.values.sso_session ?? "";
    const account = profile.values.sso_account_id ?? "";
    if (profile.values.sso_role_name !== undefined) {
      profiles.push(
        fail(
          profile,
          `sso_role_name and ${PROFILE_ROLE_PATTERN_KEY} are both set, so the profile is not used.`,
        ),
      );
      continue;
    }
    const patterns = parseRolePatterns(patternText);
    if (session === "" || account === "" || patterns === null) {
      profiles.push(
        fail(
          profile,
          `${PROFILE_ROLE_PATTERN_KEY} needs sso_session, sso_account_id and a comma-separated list of up to 8 permission set patterns.`,
        ),
      );
      continue;
    }
    const roles = await rolesOf(session, account);
    if (roles === null) {
      profiles.push(
        fail(
          profile,
          `The permission sets assigned in account ${account} could not be listed for ${PROFILE_ROLE_PATTERN_KEY}. Sign in to the provider and fetch again.`,
          "warning",
        ),
      );
      continue;
    }
    const outcome = resolveRolePatterns(patterns, roles);
    if (outcome.kind === "resolved") {
      profiles.push({
        ...profile,
        values: {
          ...without(profile.values, PROFILE_ROLE_PATTERN_KEY),
          sso_role_name: outcome.roleName,
        },
      });
    } else if (outcome.kind === "ambiguous") {
      profiles.push(
        fail(
          profile,
          `${outcome.pattern} matches more than one permission set: ${listed(outcome.candidates)}.`,
        ),
      );
    } else {
      profiles.push(
        fail(
          profile,
          `No assigned permission set matches ${formatRolePatterns(patterns)}. Assigned: ${listed(outcome.candidates)}.`,
        ),
      );
    }
  }
  return {
    text: formatIni({ ...parsed, profiles }),
    diagnostics,
  };
};
