import {
  identityCenterMethodOf,
  withIdentityCenterMethod,
} from "./identity-center-authorization";
import {
  distinctIdentityCenterConnections,
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
  type DerivedIdentityCenterConnection,
} from "./identity-center-from-config";
import type { ParsedIni } from "./ini";
import {
  generateProviderEntryId,
  MAX_PROVIDER_NAME_LENGTH,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "./provider-integration";

export const derivedProviderName = (
  connection: DerivedIdentityCenterConnection,
): string => connection.sessionName.slice(0, MAX_PROVIDER_NAME_LENGTH);

const derivedSources = ["identity-center"] as const;

export const addableConnections = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): DerivedIdentityCenterConnection[] => {
  if (manual === null) {
    return [];
  }
  const taken = settings.providers.filter(
    (entry) => entry.kind === "s3",
  ) as Extract<ProviderEntry, { kind: "s3" }>[];
  return distinctIdentityCenterConnections(
    identityCenterConnectionsOfIni(manual),
  ).filter(
    (connection) =>
      !taken.some(
        (entry) =>
          entry.derivedFrom === connection.sessionName ||
          sameIdentityCenterConnection(
            entry.awsDeployment,
            connection.deployment,
          ),
      ),
  );
};

export const derivedProviderEntry = (
  connection: DerivedIdentityCenterConnection,
  existingIds: readonly string[],
  random: () => number = Math.random,
): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: generateProviderEntryId("s3", existingIds, random),
  name: derivedProviderName(connection),
  kind: "s3",
  enabled: false,
  sources: [...derivedSources],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: { ...connection.deployment },
  fetchIdentity: null,
  derivedFrom: connection.sessionName,
});

export interface DerivedProviderRefresh {
  settings: ProviderIntegrationSettings;
  updated: readonly string[];
  orphaned: readonly string[];
}

export const refreshDerivedProviders = (
  settings: ProviderIntegrationSettings,
  manual: ParsedIni | null,
): DerivedProviderRefresh => {
  const connections =
    manual === null
      ? []
      : distinctIdentityCenterConnections(
          identityCenterConnectionsOfIni(manual),
        );
  const byName = new Map(
    connections.map((connection) => [connection.sessionName, connection]),
  );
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
    if (
      sameIdentityCenterConnection(entry.awsDeployment, connection.deployment)
    ) {
      providers.push(entry);
      continue;
    }
    updated.push(entry.id);
    providers.push({
      ...entry,
      awsDeployment: withIdentityCenterMethod(
        connection.deployment,
        identityCenterMethodOf(entry.awsDeployment),
      ),
    });
  }

  return { settings: { ...settings, providers }, updated, orphaned };
};
