import { derivedProviderEntry } from "../domain/derived-identity-center-providers";
import type { DerivedIdentityCenterConnection } from "../domain/identity-center-from-config";
import { defaultProviderTags } from "../domain/provider-name-tag";
import {
  MAX_PROVIDER_ENTRIES,
  providerSettingsFitSyncBudget,
  withProviderEntryTags,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import {
  connectPermissionOrigins,
  ensureConnectPermissions,
} from "./provider-connect-permissions";
import type { OptionalHostPermissionGateway } from "./s3-host-permission";

export interface ConnectAttempt {
  ok: boolean;
  text: string;
  alert: boolean;
}

export type PendingConnectOutcome =
  | { kind: "connected"; providerId: string }
  | { kind: "not-connected"; attempt: ConnectAttempt }
  | { kind: "full" }
  | { kind: "denied" }
  | { kind: "not-saved" };

export interface PendingConnectPorts {
  settings: ProviderIntegrationSettings;
  latest: () => ProviderIntegrationSettings | null;
  gateway: OptionalHostPermissionGateway;
  save: (providers: ProviderEntry[]) => Promise<boolean>;
  giveBack: (origins: readonly string[]) => Promise<unknown>;
  connect: (providerId: string) => Promise<ConnectAttempt>;
  random?: () => number;
}

export const connectPendingProvider = async (
  connection: DerivedIdentityCenterConnection,
  ports: PendingConnectPorts,
): Promise<PendingConnectOutcome> => {
  const derived = derivedProviderEntry(
    connection,
    ports.settings.providers.map((provider) => provider.id),
    ports.random,
  );
  const entry =
    connection.tags.kind === "none"
      ? withProviderEntryTags(derived, defaultProviderTags(derived.name))
      : derived;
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

  let attempt: ConnectAttempt;
  try {
    attempt = await ports.connect(entry.id);
  } catch {
    attempt = { ok: false, text: "", alert: false };
  }
  if (attempt.ok) return { kind: "connected", providerId: entry.id };

  const current = ports.latest();
  if (current === null) return { kind: "not-connected", attempt };
  if (current.providers.some((provider) => provider.id === entry.id)) {
    let rolledBack = false;
    try {
      rolledBack = await ports.save(
        current.providers.filter((provider) => provider.id !== entry.id),
      );
    } catch {
      rolledBack = false;
    }
    if (rolledBack) {
      await ports.giveBack(permission.requested).catch(() => undefined);
    }
    return { kind: "not-connected", attempt };
  }
  await ports.giveBack(permission.requested).catch(() => undefined);
  return { kind: "not-connected", attempt };
};
