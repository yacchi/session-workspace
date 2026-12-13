import { parseExactLoopbackEndpoint } from "../domain/loopback-configuration";
import {
  providerEntryOf,
  s3SettingsOf,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import {
  requiredProviderOriginsForDeployment,
  type OptionalHostPermissionGateway,
} from "./s3-host-permission";

export type ConnectPermissionResult =
  | { ok: true; requested: string[] }
  | { ok: false; code: "PERMISSION_DENIED" };

export const connectPermissionOrigins = (
  settings: ProviderIntegrationSettings | null | undefined,
  providerId: string,
): string[] => {
  const entry = providerEntryOf(settings, providerId);
  if (!entry) return [];
  if (entry.kind === "project") return [];
  if (entry.kind === "s3")
    return requiredProviderOriginsForDeployment(
      s3SettingsOf(entry),
      entry.awsDeployment,
    );
  const endpoint = parseExactLoopbackEndpoint(entry.endpoint);
  return endpoint ? [endpoint.permissionOrigin] : [];
};

export const permissionOriginHosts = (origins: readonly string[]): string[] => {
  const hosts: string[] = [];
  for (const origin of origins) {
    let host: string;
    try {
      host = new URL(origin.replace(/\*$/, "")).host;
    } catch {
      continue;
    }
    if (host.length > 0 && !hosts.includes(host)) hosts.push(host);
  }
  return hosts;
};

export const missingPermissionOrigins = async (
  origins: readonly string[],
  gateway: OptionalHostPermissionGateway,
): Promise<string[]> => {
  const missing: string[] = [];
  for (const origin of origins) {
    let granted = false;
    try {
      granted = await gateway.contains([origin]);
    } catch {
      granted = false;
    }
    if (!granted) missing.push(origin);
  }
  return missing;
};

export const ensureConnectPermissions = async (
  origins: readonly string[],
  gateway: OptionalHostPermissionGateway,
): Promise<ConnectPermissionResult> => {
  if (origins.length === 0) return { ok: true, requested: [] };
  try {
    return (await gateway.request([...origins]))
      ? { ok: true, requested: [...origins] }
      : { ok: false, code: "PERMISSION_DENIED" };
  } catch {
    return { ok: false, code: "PERMISSION_DENIED" };
  }
};
