import { derivedProviderEntry } from "../domain/derived-identity-center-providers";
import type { DerivedIdentityCenterConnection } from "../domain/identity-center-from-config";
import {
  MAX_PROVIDER_ENTRIES,
  providerSettingsFitSyncBudget,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import {
  connectPermissionOrigins,
  ensureConnectPermissions,
} from "./provider-connect-permissions";
import type { OptionalHostPermissionGateway } from "./s3-host-permission";

export type PendingConnectOutcome =
  | { kind: "connecting"; providerId: string }
  | { kind: "full" }
  | { kind: "denied" }
  | { kind: "not-saved" };

export interface PendingConnectPorts {
  settings: ProviderIntegrationSettings;
  gateway: OptionalHostPermissionGateway;
  save: (providers: ProviderEntry[]) => Promise<boolean>;
  giveBack: (origins: readonly string[]) => Promise<unknown>;
  connect: (providerId: string) => void;
  random?: () => number;
}

export const connectPendingProvider = async (
  connection: DerivedIdentityCenterConnection,
  ports: PendingConnectPorts,
): Promise<PendingConnectOutcome> => {
  const entry = derivedProviderEntry(
    connection,
    ports.settings.providers.map((provider) => provider.id),
    ports.random,
  );
  const next: ProviderEntry[] = [...ports.settings.providers, entry];
  const candidate: ProviderIntegrationSettings = {
    ...ports.settings,
    providers: next,
  };
  if (
    next.length > MAX_PROVIDER_ENTRIES ||
    !providerSettingsFitSyncBudget(candidate)
  ) {
    return { kind: "full" };
  }

  const permission = await ensureConnectPermissions(
    connectPermissionOrigins(candidate, entry.id),
    ports.gateway,
  );
  if (!permission.ok) return { kind: "denied" };

  let saved = false;
  try {
    saved = await ports.save(next);
  } catch {
    saved = false;
  }
  if (!saved) {
    await ports.giveBack(permission.requested).catch(() => undefined);
    return { kind: "not-saved" };
  }

  ports.connect(entry.id);
  return { kind: "connecting", providerId: entry.id };
};
