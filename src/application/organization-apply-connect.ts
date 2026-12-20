import {
  organizationProviderEntry,
  type OrganizationDocument,
} from "../domain/organization-document";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import type { ProviderAuthSummary } from "../shared/provider-integration-messages";
import { connectPermissionOrigins } from "./provider-connect-permissions";
import { sendProviderMessageWithRetry } from "./provider-ui";

export interface ProviderConnections {
  settings: ProviderIntegrationSettings;
  auths: ProviderAuthSummary[];
}

export interface ApplyConnectPorts {
  requestOrigins(origins: string[]): Promise<boolean>;
  approve(checkedAt: number): Promise<boolean>;
  readConnections(): Promise<ProviderConnections | null>;
  connect(providerId: string): Promise<boolean>;
}

export type ApplyConnectOutcome =
  | { applied: false }
  | { applied: true; notConnected: string[] };

export const organizationConnectOrigins = (
  document: OrganizationDocument,
): string[] => {
  const origins = new Set<string>();
  for (const provider of document.providers ?? []) {
    const entry = organizationProviderEntry(provider);
    const settings: ProviderIntegrationSettings = {
      schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
      providers: [entry],
    };
    for (const origin of connectPermissionOrigins(settings, entry.id))
      origins.add(origin);
  }
  return [...origins];
};

const unconnectedAppliedProviders = (
  document: OrganizationDocument,
  connections: ProviderConnections,
): string[] => {
  const applied = new Set(
    (document.providers ?? []).map(
      (provider) => organizationProviderEntry(provider).id,
    ),
  );
  return connections.settings.providers
    .filter(
      (entry) =>
        entry.kind === "s3" &&
        entry.enabled &&
        applied.has(entry.id) &&
        connections.auths.find((auth) => auth.providerId === entry.id)
          ?.authState !== "connected",
    )
    .map((entry) => entry.id);
};

export const applyOrganizationAndConnect = (
  ports: ApplyConnectPorts,
  document: OrganizationDocument,
  checkedAt: number,
): Promise<ApplyConnectOutcome> => {
  const origins = organizationConnectOrigins(document);
  const granted =
    origins.length === 0
      ? Promise.resolve(true)
      : ports.requestOrigins(origins).catch(() => false);
  const approved = ports.approve(checkedAt).catch(() => false);
  return (async (): Promise<ApplyConnectOutcome> => {
    if (!(await approved)) return { applied: false };
    const permitted = await granted;
    const connections = await ports.readConnections().catch(() => null);
    if (connections === null)
      return {
        applied: true,
        notConnected: (document.providers ?? []).map(
          (provider) => organizationProviderEntry(provider).id,
        ),
      };
    const pending = unconnectedAppliedProviders(document, connections);
    if (!permitted) return { applied: true, notConnected: pending };
    const notConnected: string[] = [];
    for (const providerId of pending) {
      const connected = await ports.connect(providerId).catch(() => false);
      if (!connected) notConnected.push(providerId);
    }
    return { applied: true, notConnected };
  })();
};

export const readProviderConnections =
  async (): Promise<ProviderConnections | null> => {
    try {
      const response = await sendProviderMessageWithRetry({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "GET_PROVIDER_STATUS",
        payload: {},
      });
      return response?.ok && response.settings
        ? { settings: response.settings, auths: response.auths ?? [] }
        : null;
    } catch {
      return null;
    }
  };

export const connectConfigurationProvider = async (
  providerId: string,
): Promise<boolean> => {
  try {
    const response = await sendProviderMessageWithRetry({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "CONNECT_CONFIGURATION_PROVIDER",
      payload: { providerId },
    });
    return response?.ok === true && response.status?.phase === "success";
  } catch {
    return false;
  }
};
