import type { ResolvedRoleProfile, WorkflowGraph } from "./configuration";
import {
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
} from "./identity-center-from-config";
import type { AwsCredentialDeployment } from "./identity-center-authorization";
import {
  identityCenterRegionOf,
  validateIdentityCenterRegion,
  validateIdentityCenterStartUrl,
} from "./identity-center-authorization";
import type { ParsedIni } from "./ini";
import {
  MANUAL_PROVIDER_ID,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "./provider-integration";

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

export type IssuingConnection =
  | { kind: "none" }
  | { kind: "session"; sessionName: string; sourceId: string | null }
  | { kind: "start-url"; startUrl: string; region: string }
  | { kind: "provider"; providerId: string };

const text = (values: Readonly<Record<string, string>>, key: string): string =>
  values[key] ?? "";

export const identityCenterRoot = (
  profilesByName: Readonly<Record<string, ResolvedRoleProfile | undefined>>,
  profileName: string,
): ResolvedRoleProfile | null => {
  const seen = new Set<string>();
  let name: string | null = profileName;
  while (name !== null && !seen.has(name)) {
    const profile: ResolvedRoleProfile | undefined = Object.hasOwn(
      profilesByName,
      name,
    )
      ? profilesByName[name]
      : undefined;
    if (profile === undefined) {
      return null;
    }
    if (profile.identityCenterBase !== null) {
      return profile;
    }
    seen.add(name);
    name = profile.sourceProfileName;
  }
  return null;
};

export const issuingConnectionOf = (
  graph: Pick<WorkflowGraph, "profilesByName">,
  active: ParsedIni,
  profileName: string,
): IssuingConnection => {
  const root = identityCenterRoot(graph.profilesByName, profileName);
  if (root === null) {
    return { kind: "none" };
  }
  const values =
    active.profiles.find((profile) => profile.name === root.profileName)
      ?.values ?? {};
  const sessionName = text(values, "sso_session");
  if (sessionName !== "") {
    return { kind: "session", sessionName, sourceId: root.arwSource };
  }
  const startUrl = text(values, "sso_start_url");
  if (startUrl !== "") {
    const region = identityCenterRegionOf(startUrl, text(values, "sso_region"));
    return validateIdentityCenterStartUrl(startUrl) &&
      validateIdentityCenterRegion(region)
      ? { kind: "start-url", startUrl, region }
      : { kind: "none" };
  }
  if (root.arwSource !== null && root.arwSource !== MANUAL_PROVIDER_ID) {
    return { kind: "provider", providerId: root.arwSource };
  }
  return { kind: "none" };
};

const isEnabledS3 = (entry: ProviderEntry): entry is S3ProviderEntry =>
  entry.kind === "s3" && entry.enabled;

const scannedIniOf = (
  sourceId: string | null,
  sessionSources: ReadonlyMap<string, readonly ParsedIni[]>,
): readonly ParsedIni[] => [
  ...(sourceId !== null && sourceId !== MANUAL_PROVIDER_ID
    ? (sessionSources.get(sourceId) ?? [])
    : []),
  ...(sessionSources.get(MANUAL_PROVIDER_ID) ?? []),
];

const sessionMatcherOf = (
  sessionName: string,
  sourceId: string | null,
  sessionSources: ReadonlyMap<string, readonly ParsedIni[]>,
): ((candidate: S3ProviderEntry) => boolean) => {
  const decider = scannedIniOf(sourceId, sessionSources).find((ini) =>
    ini.sections.some(
      (section) =>
        section.type === "sso-session" && section.name === sessionName,
    ),
  );
  if (decider === undefined) {
    return (candidate) => candidate.derivedFrom === sessionName;
  }
  const deployment: AwsCredentialDeployment | null =
    identityCenterConnectionsOfIni(decider).find(
      (connection) => connection.sessionName === sessionName,
    )?.deployment ?? null;
  return (candidate) =>
    deployment !== null &&
    sameIdentityCenterConnection(candidate.awsDeployment, deployment);
};

const matcherOf = (
  connection: IssuingConnection,
  sessionSources: ReadonlyMap<string, readonly ParsedIni[]>,
): ((candidate: S3ProviderEntry) => boolean) => {
  switch (connection.kind) {
    case "none":
      return () => false;
    case "provider":
      return (candidate) => candidate.id === connection.providerId;
    case "start-url": {
      const deployment: AwsCredentialDeployment = {
        kind: "identity-center",
        startUrl: connection.startUrl,
        oidcRegion: connection.region,
      };
      return (candidate) =>
        sameIdentityCenterConnection(candidate.awsDeployment, deployment);
    }
    case "session":
      return sessionMatcherOf(
        connection.sessionName,
        connection.sourceId,
        sessionSources,
      );
  }
};

export const issuingProviderIdOf = (
  settings: ProviderIntegrationSettings,
  connection: IssuingConnection,
  sessionSources: ReadonlyMap<string, readonly ParsedIni[]>,
): string | null => {
  const matches = matcherOf(connection, sessionSources);
  const candidates = settings.providers.filter(isEnabledS3);
  return candidates.find(matches)?.id ?? null;
};
