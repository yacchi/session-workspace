import type { AwsCredentialDeployment } from "./identity-center-authorization";
import {
  defaultIdentityCenterMethod,
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterRoleName,
  validateIdentityCenterStartUrl,
  validateProviderFetchIdentity,
  withIdentityCenterMethod,
  type ProviderFetchIdentity,
} from "./identity-center-authorization";
import { parseRolePatterns } from "./fetch-identity-pattern";
import { readProfileTags } from "./configuration";
import type { IniSection, ParsedIni } from "./ini";
import {
  canonicalProviderSourceKinds,
  type ProviderEntry,
  SELECTABLE_PROVIDER_SOURCE_KINDS,
  type SelectableProviderSourceKind,
} from "./provider-integration";
import { invalidS3KeyVariable } from "./s3-key-template";
import {
  isCommercialAwsRegion,
  parseS3Location,
  S3_SOURCE_INI_KEY_PREFIX,
  S3_SOURCE_INI_KEYS,
} from "./s3-configuration";

export type DerivedS3Source = {
  region: string;
  bucket: string;
  key: string;
} & ({ profileName: string } | { accountId: string; rolePatterns: string[] });

export const derivedS3FetchIdentity = (
  source: DerivedS3Source,
): ProviderFetchIdentity =>
  "profileName" in source
    ? { kind: "profile", profileName: source.profileName }
    : {
        kind: "pattern",
        accountId: source.accountId,
        rolePatterns: [...source.rolePatterns],
      };
export type DerivedS3SourceProblem =
  | "key-unknown"
  | "url-invalid"
  | "key-variable-invalid"
  | "region-invalid"
  | "profile-missing"
  | "profile-unresolved"
  | "identity-both"
  | "pattern-incomplete"
  | "pattern-invalid";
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

export const SESSION_INI_KEYS = {
  sources: "sws_sources",
  tags: "sws_tags",
} as const;

export type DerivedSourcesDeclaration =
  | { kind: "none" }
  | { kind: "declared"; sources: SelectableProviderSourceKind[] }
  | { kind: "invalid"; problem: "sources-empty" | "sources-s3-without-url" }
  | { kind: "invalid"; problem: "sources-unknown"; token: string };

export type DerivedTagsDeclaration =
  | { kind: "none" }
  | { kind: "declared"; tags: string[]; invalid: string[]; overflow: boolean };

export interface DerivedIdentityCenterConnection {
  deployment: AwsCredentialDeployment;
  sessionName: string;
  s3: DerivedS3Declaration;
  sources: DerivedSourcesDeclaration;
  tags: DerivedTagsDeclaration;
}

export type DerivedSessionProblem =
  | DerivedS3Problem
  | { sessionName: string; problem: "sources-empty" | "sources-s3-without-url" }
  | { sessionName: string; problem: "sources-unknown"; token: string }
  | { sessionName: string; problem: "tags-invalid"; token: string }
  | { sessionName: string; problem: "tags-overflow" };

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
  const base = { region, bucket: location.bucket, key: location.key };
  const profileName = text(section.values, S3_SOURCE_INI_KEYS.profile);
  const accountId = text(section.values, S3_SOURCE_INI_KEYS.accountId);
  const roleName = text(section.values, S3_SOURCE_INI_KEYS.roleName);
  const hasPattern = accountId !== "" || roleName !== "";
  if (profileName !== "" && hasPattern) {
    return invalid("identity-both");
  }
  if (hasPattern) {
    if (accountId === "" || roleName === "") {
      return invalid("pattern-incomplete");
    }
    const rolePatterns = parseRolePatterns(roleName);
    if (!validateIdentityCenterAccountId(accountId) || rolePatterns === null) {
      return invalid("pattern-invalid");
    }
    return {
      kind: "declared",
      source: { ...base, accountId, rolePatterns },
    };
  }
  if (profileName === "") {
    return invalid("profile-missing");
  }
  if (
    !validateProviderFetchIdentity({ kind: "profile", profileName }) ||
    resolveFetchIdentityProfile(parsed, profileName) === null
  ) {
    return invalid("profile-unresolved");
  }
  return { kind: "declared", source: { ...base, profileName } };
};

const clip40 = (text: string): string => {
  const points = [...text];
  return points.length > 40 ? points.slice(0, 39).join("") + "…" : text;
};

const sourcesDeclarationOf = (
  section: IniSection,
  s3: DerivedS3Declaration,
): DerivedSourcesDeclaration => {
  const value = section.values[SESSION_INI_KEYS.sources];
  if (value === undefined) {
    return { kind: "none" };
  }
  const elements = value
    .split(",")
    .map((element) => element.trim().toLowerCase())
    .filter((element) => element !== "");
  if (elements.length === 0) {
    return { kind: "invalid", problem: "sources-empty" };
  }
  const unknown = elements.find(
    (element) =>
      !(SELECTABLE_PROVIDER_SOURCE_KINDS as readonly string[]).includes(
        element,
      ),
  );
  if (unknown !== undefined) {
    return {
      kind: "invalid",
      problem: "sources-unknown",
      token: clip40(unknown),
    };
  }
  const sources = canonicalProviderSourceKinds(elements);
  if (sources.includes("s3") && s3.kind === "none") {
    return { kind: "invalid", problem: "sources-s3-without-url" };
  }
  return { kind: "declared", sources };
};

const tagsDeclarationOf = (section: IniSection): DerivedTagsDeclaration => {
  const value = section.values[SESSION_INI_KEYS.tags];
  if (value === undefined) {
    return { kind: "none" };
  }
  return { kind: "declared", ...readProfileTags(value) };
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
    const s3 = s3DeclarationOf(parsed, section);
    found.push({
      deployment: withIdentityCenterMethod(
        deployment,
        defaultIdentityCenterMethod(deployment.startUrl),
      ),
      sessionName: section.name,
      s3,
      sources: sourcesDeclarationOf(section, s3),
      tags: tagsDeclarationOf(section),
    });
  }
  return found;
};

export const sessionSourceKinds = (
  connection: DerivedIdentityCenterConnection,
): SelectableProviderSourceKind[] | null => {
  const { sources, s3 } = connection;
  if (sources.kind === "invalid") {
    return null;
  }
  if (sources.kind === "declared") {
    return sources.sources;
  }
  return s3.kind === "none" ? ["identity-center"] : ["identity-center", "s3"];
};

export const sessionUsable = (
  connection: DerivedIdentityCenterConnection,
): boolean => {
  const kinds = sessionSourceKinds(connection);
  return (
    kinds !== null &&
    (!kinds.includes("s3") || connection.s3.kind === "declared")
  );
};

export const sessionDeclaresProvider = (
  connection: DerivedIdentityCenterConnection,
): boolean =>
  connection.sources.kind !== "none" ||
  connection.s3.kind !== "none" ||
  connection.tags.kind !== "none";

export const sessionProblems = (
  connection: DerivedIdentityCenterConnection,
): DerivedSessionProblem[] => {
  const { sessionName, s3, sources, tags } = connection;
  const problems: DerivedSessionProblem[] = [];
  if (s3.kind === "invalid") {
    problems.push(derivedS3Problem(sessionName, s3));
  }
  if (sources.kind === "invalid") {
    problems.push(
      sources.problem === "sources-unknown"
        ? { sessionName, problem: sources.problem, token: sources.token }
        : { sessionName, problem: sources.problem },
    );
  }
  if (tags.kind === "declared") {
    const [firstInvalid] = tags.invalid;
    if (firstInvalid !== undefined) {
      problems.push({
        sessionName,
        problem: "tags-invalid",
        token: clip40(firstInvalid),
      });
    }
    if (tags.overflow) {
      problems.push({ sessionName, problem: "tags-overflow" });
    }
  }
  return problems;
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

export const providerFetchIdentityOf = (
  entry: Extract<ProviderEntry, { kind: "s3" }>,
  manual: ParsedIni | null,
): ResolvedFetchIdentity | null => {
  if (
    !entry.sources.includes("s3") ||
    entry.fetchIdentity === null ||
    entry.fetchIdentity.kind === "pattern"
  ) {
    return null;
  }
  if (entry.fetchIdentity.kind === "assignment") {
    const { accountId, roleName } = entry.fetchIdentity;
    return { accountId, roleName, assumeRoleArn: null };
  }
  return manual === null
    ? null
    : resolveFetchIdentityProfile(manual, entry.fetchIdentity.profileName);
};
