import {
  canonicalStartUrl,
  defaultIdentityCenterMethod,
  withIdentityCenterMethod,
} from "../domain/identity-center-authorization";
import {
  MAX_PROVIDER_ENTRIES,
  generateProviderEntryId,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import {
  organizationBucketOrigin,
  type OrganizationLocation,
  type SetupPortal,
} from "../domain/organization-location";
import {
  addableConnections,
  pendingIniProviders,
} from "../domain/derived-identity-center-providers";
import {
  sameIdentityCenterConnection,
  sessionSourceKinds,
  sessionUsable,
} from "../domain/identity-center-from-config";
import type { OrganizationRecord } from "../domain/organization-record";
import type { ParsedIni } from "../domain/ini";
import type {
  OrganizationRequest,
  OrganizationResponse,
} from "../shared/organization-messages";
import { buildProviderEntry } from "./provider-ui";
import { connectPermissionOrigins } from "./provider-connect-permissions";
import type { OrganizationDocument } from "../domain/organization-document";
import type { ApplyConnectOutcome } from "./organization-apply-connect";
import {
  planPortalSave,
  refusedPortalSave,
  saveGrantedProvider,
  type GrantedSave,
} from "./portal-provider-save";
import type { ManualIniRead } from "../infrastructure/manual-ini-repository";
import {
  appliedManualTextOf,
  manualConfigurationOf,
} from "./manual-provider-refresh";

export interface SetupPorts {
  readProviders(): Promise<ProviderIntegrationSettings | null>;
  saveProviders(settings: ProviderIntegrationSettings): Promise<boolean>;
  connect(providerId: string): Promise<boolean>;
  requestOrigins(origins: string[]): Promise<boolean>;
  send(request: OrganizationRequest): Promise<OrganizationResponse | null>;
  readRecord(): Promise<OrganizationRecord>;
  watchRecord(onChange: (record: OrganizationRecord) => void): () => void;
  apply(
    document: OrganizationDocument,
    checkedAt: number,
  ): Promise<ApplyConnectOutcome>;
  installedScriptSha256(): Promise<string | null>;
  readManualIni(): Promise<ManualIniRead>;
  writeManualIni(text: string): Promise<boolean>;
  openSetupLink(payload: string): void;
  close(): void;
}

export type SetupPlan =
  | {
      kind: "existing";
      providerId: string;
      settings: ProviderIntegrationSettings;
    }
  | { kind: "new"; providerId: string; settings: ProviderIntegrationSettings }
  | { kind: "disabled"; providerId: string }
  | { kind: "full" };

export const planOrganizationSetup = (
  settings: ProviderIntegrationSettings,
  location: OrganizationLocation,
  uuid?: () => string,
): SetupPlan => {
  const matches = settings.providers.filter(
    (entry) =>
      entry.kind === "s3" &&
      entry.sources.includes("identity-center") &&
      canonicalStartUrl(entry.awsDeployment.startUrl) ===
        canonicalStartUrl(location.startUrl) &&
      entry.awsDeployment.oidcRegion === location.region,
  );
  const match = matches.find((entry) => entry.enabled) ?? matches[0];
  if (match)
    return match.enabled
      ? { kind: "existing", providerId: match.id, settings }
      : { kind: "disabled", providerId: match.id };
  if (settings.providers.length >= MAX_PROVIDER_ENTRIES)
    return { kind: "full" };

  const ids = settings.providers.map((entry) => entry.id);
  const id = generateProviderEntryId("s3", ids, uuid);
  const entry = buildProviderEntry(
    {
      id,
      name: new URL(location.startUrl).host,
      kind: "s3",
      enabled: true,
      sources: ["identity-center"],
      s3: null,
      deployment: withIdentityCenterMethod(
        {
          kind: "identity-center",
          startUrl: location.startUrl,
          oidcRegion: location.region,
        },
        defaultIdentityCenterMethod(location.startUrl),
      ),
      fetchIdentity: null,
      endpoint: "",
    },
    ids,
  );
  if (!entry) throw new Error("SETUP_ENTRY_INVALID");
  return {
    kind: "new",
    providerId: id,
    settings: { ...settings, providers: [...settings.providers, entry] },
  };
};

export type SetupApproval =
  | { ok: true; providerId: string }
  | {
      ok: false;
      code:
        | "PERMISSION_DENIED"
        | "PROVIDER_DISABLED"
        | "PROVIDERS_FULL"
        | "SAVE_FAILED"
        | "SETUP_FAILED";
    }
  | { ok: false; code: "INI_WRITE_FAILED"; providerId: string };

export type PortalSetupPlan =
  | {
      kind: "existing";
      providerId: string;
      settings: ProviderIntegrationSettings;
      manual: ParsedIni | null;
    }
  | { kind: "disabled"; providerId: string }
  | { kind: "full" }
  | { kind: "refused"; sessionName: string }
  | { kind: "failed" }
  | {
      kind: "new";
      save: GrantedSave;
      settings: ProviderIntegrationSettings;
      manual: ParsedIni | null;
    };

export const isPortalConnection = (
  connection: { startUrl: string; oidcRegion: string },
  portal: SetupPortal,
): boolean =>
  sameIdentityCenterConnection(
    {
      kind: "identity-center",
      startUrl: connection.startUrl,
      oidcRegion: connection.oidcRegion,
    },
    {
      kind: "identity-center",
      startUrl: portal.startUrl,
      oidcRegion: portal.region,
    },
  );

export const planPortalSetup = (
  settings: ProviderIntegrationSettings,
  portal: SetupPortal,
  stored: ManualIniRead,
): PortalSetupPlan => {
  const raw = stored.kind === "text" ? stored.text : null;
  const manual = manualConfigurationOf(raw ?? "");
  const matches = settings.providers.filter(
    (entry) =>
      entry.kind === "s3" &&
      entry.sources.includes("identity-center") &&
      isPortalConnection(entry.awsDeployment, portal),
  );
  const match = matches.find((entry) => entry.enabled) ?? matches[0];
  if (match)
    return match.enabled
      ? { kind: "existing", providerId: match.id, settings, manual }
      : { kind: "disabled", providerId: match.id };
  if (stored.kind === "unreadable")
    return refusedPortalSave(portal.startUrl, settings.providers);
  if (settings.providers.length >= MAX_PROVIDER_ENTRIES)
    return { kind: "full" };
  const session = [
    ...pendingIniProviders(settings, manual),
    ...addableConnections(settings, manual),
  ].find(
    (connection) =>
      isPortalConnection(connection.deployment, portal) &&
      sessionUsable(connection) &&
      sessionSourceKinds(connection)?.includes("identity-center") === true,
  );
  const plan = planPortalSave(
    {
      startUrl: portal.startUrl,
      sessionName: session?.sessionName ?? null,
      deployment: session?.deployment ?? {
        kind: "identity-center",
        startUrl: portal.startUrl,
        oidcRegion: portal.region,
      },
    },
    {
      providers: settings.providers,
      manual,
      appliedText: appliedManualTextOf(raw),
    },
  );
  if (plan === null) return { kind: "failed" };
  if (plan.kind === "refused") return plan;
  return {
    kind: "new",
    save: plan,
    settings: { ...settings, providers: plan.next },
    manual,
  };
};

export type PortalApproval =
  | {
      ok: true;
      providerId: string;
      added: boolean;
      connected: boolean;
      writeFailedName: string | null;
      settings: ProviderIntegrationSettings;
      manual: ParsedIni | null;
    }
  | {
      ok: false;
      code:
        | "PERMISSION_DENIED"
        | "PROVIDER_DISABLED"
        | "PROVIDERS_FULL"
        | "SAVE_FAILED"
        | "SETUP_FAILED";
    }
  | { ok: false; code: "INI_REFUSED"; sessionName: string };

export const approvePortalSetup = async ({
  ports,
  portal,
  plan,
  onConnecting,
}: {
  ports: SetupPorts;
  portal: SetupPortal;
  plan: Extract<PortalSetupPlan, { kind: "existing" | "new" }>;
  onConnecting?: (added: boolean) => void;
}): Promise<PortalApproval> => {
  const providerId =
    plan.kind === "existing" ? plan.providerId : plan.save.saved.id;
  let granted = false;
  try {
    granted = await ports.requestOrigins(
      connectPermissionOrigins(plan.settings, providerId),
    );
  } catch {
    granted = false;
  }
  if (!granted) return { ok: false, code: "PERMISSION_DENIED" };

  try {
    const settings = await ports.readProviders();
    const stored = await ports.readManualIni();
    if (settings === null) return { ok: false, code: "SETUP_FAILED" };
    const fresh = planPortalSetup(settings, portal, stored);
    if (fresh.kind === "disabled")
      return { ok: false, code: "PROVIDER_DISABLED" };
    if (fresh.kind === "full") return { ok: false, code: "PROVIDERS_FULL" };
    if (fresh.kind === "refused")
      return {
        ok: false,
        code: "INI_REFUSED",
        sessionName: fresh.sessionName,
      };
    if (fresh.kind === "failed") return { ok: false, code: "SETUP_FAILED" };
    if (fresh.kind === "existing") {
      onConnecting?.(false);
      const connected = await ports.connect(fresh.providerId);
      return {
        ok: true,
        providerId: fresh.providerId,
        added: false,
        connected,
        writeFailedName: null,
        settings: fresh.settings,
        manual: fresh.manual,
      };
    }

    const { save, settings: next, manual } = fresh;
    const outcome = { saveFailed: false, writeFailed: false, connected: false };
    await saveGrantedProvider(save, {
      giveBack: async () => undefined,
      publish: async (providers) => {
        const saved = await ports.saveProviders({ ...next, providers });
        if (!saved) outcome.saveFailed = true;
        return saved;
      },
      saved: () => undefined,
      writeManual: async (write) => {
        if (!(await ports.writeManualIni(write.text)))
          outcome.writeFailed = true;
      },
      connect: async (id) => {
        onConnecting?.(true);
        outcome.connected = await ports.connect(id);
      },
    });
    if (outcome.saveFailed) return { ok: false, code: "SAVE_FAILED" };
    return {
      ok: true,
      providerId: save.saved.id,
      added: true,
      connected: outcome.connected,
      writeFailedName: outcome.writeFailed ? save.saved.name : null,
      settings: next,
      manual,
    };
  } catch {
    return { ok: false, code: "SETUP_FAILED" };
  }
};

export const approveOrganizationSetup = async ({
  ports,
  location,
  plan,
  uuid,
  onConnecting,
}: {
  ports: SetupPorts;
  location: OrganizationLocation;
  plan: Extract<SetupPlan, { kind: "existing" | "new" }>;
  uuid?: () => string;
  onConnecting?: () => void;
}): Promise<SetupApproval> => {
  let granted = false;
  try {
    granted = await ports.requestOrigins([
      ...connectPermissionOrigins(plan.settings, plan.providerId),
      organizationBucketOrigin(location),
    ]);
  } catch {
    granted = false;
  }
  if (!granted) return { ok: false, code: "PERMISSION_DENIED" };

  try {
    const fresh = await ports.readProviders();
    if (!fresh) return { ok: false, code: "SETUP_FAILED" };
    const current = planOrganizationSetup(fresh, location, uuid);
    if (current.kind === "disabled")
      return { ok: false, code: "PROVIDER_DISABLED" };
    if (current.kind === "full") return { ok: false, code: "PROVIDERS_FULL" };
    if (
      current.kind === "new" &&
      !(await ports.saveProviders(current.settings))
    )
      return { ok: false, code: "SAVE_FAILED" };

    const { providerId } = current;
    const response = await ports.send({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "ORGANIZATION_SET_SETUP",
      payload: { providerId, location },
    });
    if (!response || !response.ok) return { ok: false, code: "SETUP_FAILED" };

    onConnecting?.();
    await ports.connect(providerId);
    return { ok: true, providerId };
  } catch {
    return { ok: false, code: "SETUP_FAILED" };
  }
};
