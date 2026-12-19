import { parseIni, type ParsedIni } from "./ini";
import { replaceSsoSessionKey } from "./ini-text-edit";
import { validateRolePattern } from "./fetch-identity-pattern";
import { validateIdentityCenterAccountId } from "./identity-center-authorization";
import { RETIRED_S3_PROFILE_KEY, S3_SOURCE_INI_KEYS } from "./s3-configuration";

const MAX_SOURCE_PROFILE_HOPS = 8;

const valueOf = (
  values: Readonly<Record<string, string>>,
  key: string,
): string => values[key] ?? "";

const permissionSetOfProfile = (
  parsed: ParsedIni,
  profileName: string,
): { accountId: string; roleName: string } | null => {
  const byName = new Map(
    parsed.profiles.map((profile) => [profile.name, profile.values]),
  );
  let current = byName.get(profileName);
  const seen = new Set<string>([profileName]);
  for (
    let hop = 0;
    current !== undefined && hop < MAX_SOURCE_PROFILE_HOPS;
    hop += 1
  ) {
    const accountId = valueOf(current, "sso_account_id");
    const roleName = valueOf(current, "sso_role_name");
    if (
      valueOf(current, "sso_session") !== "" &&
      validateIdentityCenterAccountId(accountId) &&
      roleName !== ""
    ) {
      return validateRolePattern(roleName) ? { accountId, roleName } : null;
    }
    if (valueOf(current, "role_arn") !== "") return null;
    const source = valueOf(current, "source_profile");
    if (source === "" || seen.has(source)) return null;
    seen.add(source);
    current = byName.get(source);
  }
  return null;
};

export const migrateS3ProfileKeys = (raw: string): string => {
  if (!raw.includes(RETIRED_S3_PROFILE_KEY)) return raw;
  let parsed: ParsedIni;
  try {
    parsed = parseIni(raw, "tolerant", { allowNoProfiles: true });
  } catch {
    return raw;
  }
  let text = raw;
  for (const section of parsed.sections) {
    if (section.type !== "sso-session") continue;
    const profileName = valueOf(section.values, RETIRED_S3_PROFILE_KEY);
    if (profileName === "") continue;
    if (
      valueOf(section.values, S3_SOURCE_INI_KEYS.accountId) !== "" ||
      valueOf(section.values, S3_SOURCE_INI_KEYS.roleName) !== ""
    )
      continue;
    const found = permissionSetOfProfile(parsed, profileName);
    if (found === null) continue;
    const edit = replaceSsoSessionKey(
      text,
      section.name,
      RETIRED_S3_PROFILE_KEY,
      {
        [S3_SOURCE_INI_KEYS.accountId]: found.accountId,
        [S3_SOURCE_INI_KEYS.roleName]: found.roleName,
      },
    );
    if (edit.ok) text = edit.text;
  }
  return text;
};
