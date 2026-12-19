import {
  identityCenterMethodOf,
  withIdentityCenterMethod,
} from "./identity-center-authorization";
import {
  derivedS3FetchIdentity,
  distinctIdentityCenterConnections,
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
  sessionDeclaresProvider,
  sessionProblems,
  sessionUsable,
  type DerivedIdentityCenterConnection,
  type DerivedS3Declaration,
  type DerivedSessionProblem,
} from "./identity-center-from-config";
import type { ParsedIni } from "./ini";
import {
  canonicalProviderSourceKinds,
  generateProviderEntryId,
  MAX_PROVIDER_NAME_LENGTH,
  withSessionTags,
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
      sessionDeclaresProvider(connection) &&
      sessionUsable(connection) &&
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
    fetchIdentity: derivedS3FetchIdentity(source),
  };
};

export const applySessionDeclarations = (
  entry: S3Entry,
  connection: DerivedIdentityCenterConnection,
): S3Entry => {
  let result = entry;
  if (sessionUsable(connection)) {
    if (connection.sources.kind === "declared") {
      const { sources } = connection.sources;
      result =
        sources.includes("s3") && connection.s3.kind === "declared"
          ? {
              ...applyDeclaredS3Source(entry, connection.s3),
              sources: [...sources],
            }
          : { ...entry, sources: [...sources] };
    } else {
      result = applyDeclaredS3Source(entry, connection.s3);
    }
  }
  return withSessionTags(
    result,
    connection.tags.kind === "declared" ? connection.tags.tags : null,
  );
};

export const derivedProviderEntry = (
  connection: DerivedIdentityCenterConnection,
  existingIds: readonly string[],
  random: () => number = Math.random,
): S3Entry =>
  applySessionDeclarations(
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
    connection,
  );

export type IniLinkNotice =
  | { kind: "other-identity-center"; sessionName: string }
  | { kind: "name-differs"; sessionName: string };

export const linkSameNamedProviders = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): { settings: ProviderIntegrationSettings; linked: readonly string[] } => {
  if (manual === null) {
    return { settings, linked: [] };
  }
  const connections = identityCenterConnectionsOfIni(manual);
  const held = new Set<string>();
  for (const entry of settings.providers) {
    if (entry.kind === "s3" && entry.derivedFrom !== null) {
      held.add(entry.derivedFrom);
    }
  }
  const providers: ProviderEntry[] = [];
  const linked: string[] = [];
  for (const entry of settings.providers) {
    if (entry.kind !== "s3" || entry.derivedFrom !== null) {
      providers.push(entry);
      continue;
    }
    const connection = connections.find(
      (candidate) =>
        candidate.sessionName === entry.name &&
        sameIdentityCenterConnection(entry.awsDeployment, candidate.deployment),
    );
    if (connection === undefined || held.has(connection.sessionName)) {
      providers.push(entry);
      continue;
    }
    held.add(connection.sessionName);
    linked.push(entry.id);
    providers.push(
      applySessionDeclarations(
        { ...entry, derivedFrom: connection.sessionName },
        connection,
      ),
    );
  }
  return {
    settings: linked.length === 0 ? settings : { ...settings, providers },
    linked,
  };
};

export const iniLinkNotices = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): ReadonlyMap<string, IniLinkNotice> => {
  const notices = new Map<string, IniLinkNotice>();
  if (manual === null) {
    return notices;
  }
  const connections = identityCenterConnectionsOfIni(manual);
  const taken = (name: string): boolean =>
    settings.providers.some(
      (entry) => entry.kind === "s3" && entry.derivedFrom === name,
    );
  for (const entry of settings.providers) {
    if (entry.kind !== "s3" || entry.derivedFrom !== null) {
      continue;
    }
    const named = connections.find(
      (connection) => connection.sessionName === entry.name,
    );
    if (named !== undefined) {
      if (sameIdentityCenterConnection(entry.awsDeployment, named.deployment)) {
        continue;
      }
      if (!taken(named.sessionName)) {
        notices.set(entry.id, {
          kind: "other-identity-center",
          sessionName: named.sessionName,
        });
        continue;
      }
    }
    const elsewhere = connections.find(
      (connection) =>
        sameIdentityCenterConnection(
          entry.awsDeployment,
          connection.deployment,
        ) &&
        sessionDeclaresProvider(connection) &&
        !taken(connection.sessionName),
    );
    if (elsewhere !== undefined) {
      notices.set(entry.id, {
        kind: "name-differs",
        sessionName: elsewhere.sessionName,
      });
    }
  }
  return notices;
};

export interface DerivedProviderRefresh {
  settings: ProviderIntegrationSettings;
  updated: readonly string[];
  orphaned: readonly string[];
  unlinked: readonly string[];
  problems: readonly DerivedSessionProblem[];
}

export const refreshDerivedProviders = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
  unlinkMissing = false,
): DerivedProviderRefresh => {
  const link = linkSameNamedProviders(settings, manual);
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
  const unlinked: string[] = [];

  for (const entry of link.settings.providers) {
    if (entry.kind !== "s3" || entry.derivedFrom === null) {
      providers.push(entry);
      continue;
    }
    const connection = byName.get(entry.derivedFrom);
    if (connection === undefined) {
      if (
        unlinkMissing &&
        manual !== null &&
        !manual.sections.some(
          (section) =>
            section.type === "sso-session" &&
            section.name === entry.derivedFrom,
        )
      ) {
        providers.push(withSessionTags({ ...entry, derivedFrom: null }, null));
        unlinked.push(entry.id);
        continue;
      }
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
    const next = applySessionDeclarations(synced, connection);
    if (
      JSON.stringify(next) !== JSON.stringify(entry) ||
      link.linked.includes(entry.id)
    ) {
      updated.push(entry.id);
      providers.push(next);
    } else {
      providers.push(entry);
    }
  }

  const problems = connections.flatMap(sessionProblems);

  return {
    settings: { ...link.settings, providers },
    updated,
    orphaned,
    unlinked,
    problems,
  };
};
