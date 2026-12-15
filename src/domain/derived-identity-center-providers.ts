import {
  identityCenterMethodOf,
  withIdentityCenterMethod,
} from "./identity-center-authorization";
import {
  distinctIdentityCenterConnections,
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
  type DerivedIdentityCenterConnection,
  type DerivedS3Declaration,
  type DerivedS3Problem,
} from "./identity-center-from-config";
import type { ParsedIni } from "./ini";
import {
  canonicalProviderSourceKinds,
  generateProviderEntryId,
  MAX_PROVIDER_NAME_LENGTH,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "./provider-integration";

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

export const derivedProviderName = (
  connection: DerivedIdentityCenterConnection,
): string => connection.sessionName.slice(0, MAX_PROVIDER_NAME_LENGTH);

const derivedSources = ["identity-center"] as const;

const takenBy = (
  settings: ProviderIntegrationSettings,
  connection: DerivedIdentityCenterConnection,
): boolean =>
  settings.providers.some(
    (entry) =>
      entry.kind === "s3" &&
      (entry.derivedFrom === connection.sessionName ||
        sameIdentityCenterConnection(
          entry.awsDeployment,
          connection.deployment,
        )),
  );

export const pendingIniProviders = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): DerivedIdentityCenterConnection[] => {
  if (manual === null) {
    return [];
  }
  const pending: DerivedIdentityCenterConnection[] = [];
  for (const connection of identityCenterConnectionsOfIni(manual)) {
    if (
      connection.s3.kind === "declared" &&
      connection.sessionName.length <= MAX_PROVIDER_NAME_LENGTH &&
      !takenBy(settings, connection) &&
      !pending.some((kept) =>
        sameIdentityCenterConnection(kept.deployment, connection.deployment),
      )
    ) {
      pending.push(connection);
    }
  }
  return pending;
};

export const addableConnections = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): DerivedIdentityCenterConnection[] => {
  if (manual === null) {
    return [];
  }
  const pending = pendingIniProviders(settings, manual);
  return distinctIdentityCenterConnections(
    identityCenterConnectionsOfIni(manual).filter(
      (connection) => connection.sessionName.length <= MAX_PROVIDER_NAME_LENGTH,
    ),
  ).filter(
    (connection) =>
      !takenBy(settings, connection) &&
      !pending.some((row) =>
        sameIdentityCenterConnection(row.deployment, connection.deployment),
      ),
  );
};

export const applyDeclaredS3Source = (
  entry: S3Entry,
  declaration: DerivedS3Declaration,
): S3Entry => {
  if (declaration.kind !== "declared") {
    return entry;
  }
  const { source } = declaration;
  return {
    ...entry,
    sources: canonicalProviderSourceKinds([...entry.sources, "s3"]),
    region: source.region,
    bucket: source.bucket,
    key: source.key,
    fetchIdentity: { kind: "profile", profileName: source.profileName },
  };
};

export const derivedProviderEntry = (
  connection: DerivedIdentityCenterConnection,
  existingIds: readonly string[],
  random: () => number = Math.random,
): S3Entry =>
  applyDeclaredS3Source(
    {
      id: generateProviderEntryId("s3", existingIds, random),
      name: derivedProviderName(connection),
      kind: "s3",
      enabled: true,
      sources: [...derivedSources],
      region: "",
      bucket: "",
      key: "",
      awsDeployment: { ...connection.deployment },
      fetchIdentity: null,
      derivedFrom: connection.sessionName,
    },
    connection.s3,
  );

export interface DerivedProviderRefresh {
  settings: ProviderIntegrationSettings;
  updated: readonly string[];
  orphaned: readonly string[];
  problems: readonly DerivedS3Problem[];
}

export const refreshDerivedProviders = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): DerivedProviderRefresh => {
  const connections =
    manual === null ? [] : identityCenterConnectionsOfIni(manual);
  const byName = new Map<string, DerivedIdentityCenterConnection>();
  for (const connection of connections) {
    if (!byName.has(connection.sessionName)) {
      byName.set(connection.sessionName, connection);
    }
  }
  const providers: ProviderEntry[] = [];
  const updated: string[] = [];
  const orphaned: string[] = [];

  for (const entry of settings.providers) {
    if (entry.kind !== "s3" || entry.derivedFrom === null) {
      providers.push(entry);
      continue;
    }
    const connection = byName.get(entry.derivedFrom);
    if (connection === undefined) {
      orphaned.push(entry.id);
      providers.push(entry);
      continue;
    }
    const synced: S3Entry = sameIdentityCenterConnection(
      entry.awsDeployment,
      connection.deployment,
    )
      ? entry
      : {
          ...entry,
          awsDeployment: withIdentityCenterMethod(
            connection.deployment,
            identityCenterMethodOf(entry.awsDeployment),
          ),
        };
    const next = applyDeclaredS3Source(synced, connection.s3);
    if (JSON.stringify(next) !== JSON.stringify(entry)) {
      updated.push(entry.id);
      providers.push(next);
    } else {
      providers.push(entry);
    }
  }

  const problems: DerivedS3Problem[] = [];
  for (const connection of connections) {
    if (connection.s3.kind === "invalid") {
      problems.push({
        sessionName: connection.sessionName,
        problem: connection.s3.problem,
      });
    }
  }

  return {
    settings: { ...settings, providers },
    updated,
    orphaned,
    problems,
  };
};
