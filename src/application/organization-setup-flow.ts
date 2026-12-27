import {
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
} from "../domain/organization-location";
import type { OrganizationRecord } from "../domain/organization-record";
import type {
  OrganizationRequest,
  OrganizationResponse,
} from "../shared/organization-messages";
import { buildProviderEntry } from "./provider-ui";
import { connectPermissionOrigins } from "./provider-connect-permissions";
import type { ProviderConnections } from "./organization-apply-connect";

export interface SetupPorts {
  readProviders(): Promise<ProviderIntegrationSettings | null>;
  saveProviders(settings: ProviderIntegrationSettings): Promise<boolean>;
  readConnections(): Promise<ProviderConnections | null>;
  connect(providerId: string): Promise<boolean>;
  requestOrigins(origins: string[]): Promise<boolean>;
  send(request: OrganizationRequest): Promise<OrganizationResponse | null>;
  readRecord(): Promise<OrganizationRecord>;
  watchRecord(onChange: (record: OrganizationRecord) => void): void;
  installedScriptSha256(): Promise<string | null>;
  openOptions(): void;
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
      entry.awsDeployment.startUrl === location.startUrl &&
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
    };

export const approveOrganizationSetup = async ({
  ports,
  location,
  plan,
  uuid,
}: {
  ports: SetupPorts;
  location: OrganizationLocation;
  plan: Extract<SetupPlan, { kind: "existing" | "new" }>;
  uuid?: () => string;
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

    await ports.connect(providerId);
    return { ok: true, providerId };
  } catch {
    return { ok: false, code: "SETUP_FAILED" };
  }
};
