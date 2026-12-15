import type { AwsCredentialDeployment } from "./identity-center-authorization";
import {
  defaultIdentityCenterMethod,
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterRoleName,
  validateIdentityCenterStartUrl,
  validateProviderFetchIdentity,
  withIdentityCenterMethod,
} from "./identity-center-authorization";
import type { IniSection, ParsedIni } from "./ini";
import { invalidS3KeyVariable } from "./s3-key-template";
import {
  isCommercialAwsRegion,
  parseS3Location,
  S3_SOURCE_INI_KEY_PREFIX,
  S3_SOURCE_INI_KEYS,
} from "./s3-configuration";

export interface DerivedS3Source {
  region: string;
  bucket: string;
  key: string;
  profileName: string;
}
export type DerivedS3SourceProblem =
  | "key-unknown"
  | "url-invalid"
  | "key-variable-invalid"
  | "region-invalid"
  | "profile-missing"
  | "profile-unresolved";
export type DerivedS3Invalid =
  | { kind: "invalid"; problem: "key-variable-invalid"; token: string }
  | {
      kind: "invalid";
      problem: Exclude<DerivedS3SourceProblem, "key-variable-invalid">;
    };
export type DerivedS3Declaration =
  | { kind: "none" }
  | { kind: "declared"; source: DerivedS3Source }
  | DerivedS3Invalid;
export type DerivedS3Problem =
  | { sessionName: string; problem: "key-variable-invalid"; token: string }
  | {
      sessionName: string;
      problem: Exclude<DerivedS3SourceProblem, "key-variable-invalid">;
    };

export const derivedS3Problem = (
  sessionName: string,
  declaration: DerivedS3Invalid,
): DerivedS3Problem =>
  declaration.problem === "key-variable-invalid"
    ? {
        sessionName,
        problem: declaration.problem,
        token: declaration.token,
      }
    : { sessionName, problem: declaration.problem };

export interface DerivedIdentityCenterConnection {
  deployment: AwsCredentialDeployment;
  sessionName: string;
  s3: DerivedS3Declaration;
}

const text = (values: Readonly<Record<string, string>>, key: string): string =>
  values[key] ?? "";

const KNOWN_S3_SOURCE_KEYS: ReadonlySet<string> = new Set(
  Object.values(S3_SOURCE_INI_KEYS),
);

const s3DeclarationOf = (
  parsed: ParsedIni,
  section: IniSection,
): DerivedS3Declaration => {
  const keys = [
    ...Object.keys(section.values),
    ...Object.keys(section.subsections),
  ].filter((key) => key.startsWith(S3_SOURCE_INI_KEY_PREFIX));
  if (keys.length === 0) {
    return { kind: "none" };
  }
  const invalid = (
    problem: Exclude<DerivedS3SourceProblem, "key-variable-invalid">,
  ): DerivedS3Invalid => ({
    kind: "invalid",
    problem,
  });
  if (keys.some((key) => !KNOWN_S3_SOURCE_KEYS.has(key))) {
    return invalid("key-unknown");
  }
  const location = parseS3Location(
    text(section.values, S3_SOURCE_INI_KEYS.url),
  );
  if (location === null) {
    return invalid("url-invalid");
  }
  const token = invalidS3KeyVariable(location.key);
  if (token !== null) {
    return { kind: "invalid", problem: "key-variable-invalid", token };
  }
  const given = section.values[S3_SOURCE_INI_KEYS.region];
  if (given !== undefined && !isCommercialAwsRegion(given)) {
    return invalid("region-invalid");
  }
  const region = location.region ?? given ?? text(section.values, "sso_region");
  if (!isCommercialAwsRegion(region)) {
    return invalid("region-invalid");
  }
  const profileName = text(section.values, S3_SOURCE_INI_KEYS.profile);
  if (profileName === "") {
    return invalid("profile-missing");
  }
  if (
    !validateProviderFetchIdentity({ kind: "profile", profileName }) ||
    resolveFetchIdentityProfile(parsed, profileName) === null
  ) {
    return invalid("profile-unresolved");
  }
  return {
    kind: "declared",
    source: { region, bucket: location.bucket, key: location.key, profileName },
  };
};

export const identityCenterConnectionsOfIni = (
  parsed: ParsedIni,
): DerivedIdentityCenterConnection[] => {
  const found: DerivedIdentityCenterConnection[] = [];
  for (const section of parsed.sections) {
    if (section.type !== "sso-session") {
      continue;
    }
    const deployment = {
      kind: "identity-center",
      startUrl: text(section.values, "sso_start_url"),
      oidcRegion: text(section.values, "sso_region"),
    } as const;
    if (
      !validateIdentityCenterStartUrl(deployment.startUrl) ||
      !validateIdentityCenterRegion(deployment.oidcRegion)
    ) {
      continue;
    }
    found.push({
      deployment: withIdentityCenterMethod(
        deployment,
        defaultIdentityCenterMethod(deployment.startUrl),
      ),
      sessionName: section.name,
      s3: s3DeclarationOf(parsed, section),
    });
  }
  return found;
};

export interface DerivedPermissionSetChoice {
  profileName: string;
  accountId: string;
  roleName: string;
}

export const permissionSetChoicesOfIni = (
  parsed: ParsedIni,
  sessionName: string,
): DerivedPermissionSetChoice[] => {
  const found: DerivedPermissionSetChoice[] = [];
  for (const profile of parsed.profiles) {
    if (text(profile.values, "sso_session") !== sessionName) {
      continue;
    }
    const accountId = text(profile.values, "sso_account_id");
    const roleName = text(profile.values, "sso_role_name");
    if (
      !validateIdentityCenterAccountId(accountId) ||
      !validateIdentityCenterRoleName(roleName)
    ) {
      continue;
    }
    found.push({ profileName: profile.name, accountId, roleName });
  }
  return found;
};

const normalizedStartUrl = (value: string): string => {
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}${url.search}`;
  } catch {
    return value;
  }
};

export const sameIdentityCenterConnection = (
  left: AwsCredentialDeployment,
  right: AwsCredentialDeployment,
): boolean =>
  normalizedStartUrl(left.startUrl) === normalizedStartUrl(right.startUrl) &&
  left.oidcRegion === right.oidcRegion;

export const distinctIdentityCenterConnections = (
  connections: readonly DerivedIdentityCenterConnection[],
): DerivedIdentityCenterConnection[] => {
  const kept: DerivedIdentityCenterConnection[] = [];
  for (const connection of connections) {
    if (
      kept.some((entry) =>
        sameIdentityCenterConnection(entry.deployment, connection.deployment),
      )
    ) {
      continue;
    }
    kept.push(connection);
  }
  return kept;
};

export interface ResolvedFetchIdentity {
  accountId: string;
  roleName: string;
  assumeRoleArn: string | null;
}

const MAX_SOURCE_PROFILE_HOPS = 8;

export const resolveFetchIdentityProfile = (
  parsed: ParsedIni,
  profileName: string,
): ResolvedFetchIdentity | null => {
  const byName = new Map(
    parsed.profiles.map((profile) => [profile.name, profile.values]),
  );
  let current = byName.get(profileName);
  let assumeRoleArn: string | null = null;
  const seen = new Set<string>([profileName]);
  for (
    let hop = 0;
    current !== undefined && hop < MAX_SOURCE_PROFILE_HOPS;
    hop += 1
  ) {
    const accountId = text(current, "sso_account_id");
    const roleName = text(current, "sso_role_name");
    if (
      validateIdentityCenterAccountId(accountId) &&
      validateIdentityCenterRoleName(roleName)
    ) {
      return { accountId, roleName, assumeRoleArn };
    }
    const roleArn = text(current, "role_arn");
    if (roleArn.length > 0) {
      if (assumeRoleArn !== null) {
        return null;
      }
      assumeRoleArn = roleArn;
    }
    const source = text(current, "source_profile");
    if (source.length === 0 || seen.has(source)) {
      return null;
    }
    seen.add(source);
    current = byName.get(source);
  }
  return null;
};
