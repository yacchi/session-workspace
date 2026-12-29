import type { AwsCredentialDeployment } from "./identity-center-authorization";
import {
  canonicalStartUrl,
  defaultIdentityCenterMethod,
  identityCenterRegionOf,
  validateIdentityCenterAccountId,
  validateIdentityCenterRegion,
  validateIdentityCenterStartUrl,
  withIdentityCenterMethod,
  type ProviderFetchIdentity,
} from "./identity-center-authorization";
import { parseRolePatterns } from "./fetch-identity-pattern";
import { readProfileTags } from "./configuration";
import type { IniSection, ParsedIni } from "./ini";
import {
  canonicalProviderSourceKinds,
  SELECTABLE_PROVIDER_SOURCE_KINDS,
  type SelectableProviderSourceKind,
} from "./provider-integration";
import { invalidS3KeyVariable } from "./s3-key-template";
import {
  isCommercialAwsRegion,
  parseS3Urls,
  RETIRED_S3_PROFILE_KEY,
  S3_SOURCE_INI_KEY_PREFIX,
  S3_SOURCE_INI_KEYS,
  s3ObjectKeyOf,
  type S3LocationsProblem,
  type S3ObjectKey,
} from "./s3-configuration";

export type DerivedS3Source = {
  region: string;
  bucket: string;
  key: S3ObjectKey;
  accountId: string;
  rolePatterns: string[];
};

export const derivedS3FetchIdentity = (
  source: DerivedS3Source,
): ProviderFetchIdentity => ({
  accountId: source.accountId,
  rolePatterns: [...source.rolePatterns],
});
export type DerivedS3SourceProblem =
  | "key-unknown"
  | S3LocationsProblem
  | "url-count-differs"
  | "key-variable-invalid"
  | "region-invalid"
  | "profile-retired"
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
  | { kind: "organization"; accountId: string; rolePatterns: string[] }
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

const KNOWN_S3_SOURCE_KEYS: ReadonlySet<string> = new Set([
  ...Object.values(S3_SOURCE_INI_KEYS),
  RETIRED_S3_PROFILE_KEY,
]);

const s3DeclarationOf = (section: IniSection): DerivedS3Declaration => {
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
  const fetchIdentityOf = (
    section: IniSection,
  ): { accountId: string; rolePatterns: string[] } | DerivedS3Invalid => {
    const accountId = text(section.values, S3_SOURCE_INI_KEYS.accountId);
    const roleName = text(section.values, S3_SOURCE_INI_KEYS.roleName);
    if (accountId === "" || roleName === "") {
      return invalid("pattern-incomplete");
    }
    const rolePatterns = parseRolePatterns(roleName);
    if (!validateIdentityCenterAccountId(accountId) || rolePatterns === null) {
      return invalid("pattern-invalid");
    }
    return { accountId, rolePatterns };
  };
  const hasLocationKey = keys.some(
    (key) =>
      key === S3_SOURCE_INI_KEYS.url ||
      key === S3_SOURCE_INI_KEYS.region ||
      key === RETIRED_S3_PROFILE_KEY,
  );
  if (!hasLocationKey) {
    const identity = fetchIdentityOf(section);
    return "kind" in identity
      ? identity
      : { kind: "organization", ...identity };
  }
  const location = parseS3Urls(text(section.values, S3_SOURCE_INI_KEYS.url));
  if (!location.ok) {
    return invalid(location.problem);
  }
  const token = location.keys.map(invalidS3KeyVariable).find(Boolean);
  if (token) {
    return { kind: "invalid", problem: "key-variable-invalid", token };
  }
  const given = section.values[S3_SOURCE_INI_KEYS.region];
  if (given !== undefined && !isCommercialAwsRegion(given)) {
    return invalid("region-invalid");
  }
  const region =
    location.region ??
    given ??
    identityCenterRegionOf(
      text(section.values, "sso_start_url"),
      text(section.values, "sso_region"),
    );
  if (!isCommercialAwsRegion(region)) {
    return invalid("region-invalid");
  }
  if (section.values[RETIRED_S3_PROFILE_KEY] !== undefined) {
    return invalid("profile-retired");
  }
  const identity = fetchIdentityOf(section);
  if ("kind" in identity) {
    return identity;
  }
  if (
    location.keys.length > 1 &&
    location.keys.length !== identity.rolePatterns.length
  ) {
    return invalid("url-count-differs");
  }
  return {
    kind: "declared",
    source: {
      region,
      bucket: location.bucket,
      key: s3ObjectKeyOf(location.keys),
      ...identity,
    },
  };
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
  if (
    sources.includes("s3") &&
    (s3.kind === "none" || s3.kind === "organization")
  ) {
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
    const startUrl = text(section.values, "sso_start_url");
    const deployment = {
      kind: "identity-center",
      startUrl,
      oidcRegion: identityCenterRegionOf(
        startUrl,
        text(section.values, "sso_region"),
      ),
    } as const;
    if (
      !validateIdentityCenterStartUrl(deployment.startUrl) ||
      !validateIdentityCenterRegion(deployment.oidcRegion)
    ) {
      continue;
    }
    const s3 = s3DeclarationOf(section);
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
  return s3.kind === "none" || s3.kind === "organization"
    ? ["identity-center"]
    : ["identity-center", "s3"];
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

const normalizedStartUrl = (value: string): string => {
  try {
    const url = new URL(canonicalStartUrl(value));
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
  patternIndex: number;
}
