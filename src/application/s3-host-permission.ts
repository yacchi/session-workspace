import {
  IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN,
  identityCenterMethodOf,
  oidcEndpoint,
  parsePortalStartUrl,
  ssoPortalEndpoint,
  validateAwsCredentialDeployment,
  type AwsCredentialDeployment,
} from "../domain/identity-center-authorization";
import {
  requiredProviderPermissionOrigins,
  validateS3ProviderSettings,
  type S3ProviderSettings,
} from "../domain/s3-configuration";
import { stsEndpoint } from "../domain/sts-assume-role";
import type { TrustedProviderExtensionAction } from "../shared/provider-messages";

export interface OptionalHostPermissionGateway {
  contains(origins: string[]): Promise<boolean>;
  request(origins: string[]): Promise<boolean>;
}

export class ChromeOptionalHostPermissionGateway
  implements OptionalHostPermissionGateway
{
  async contains(origins: string[]): Promise<boolean> {
    return chrome.permissions.contains({ origins });
  }

  async request(origins: string[]): Promise<boolean> {
    return chrome.permissions.request({ origins });
  }
}

export const identityCenterPermissionOrigins = (
  deployment: AwsCredentialDeployment | null | undefined,
): string[] => {
  if (!deployment || !validateAwsCredentialDeployment(deployment)) {
    return [];
  }
  const portal =
    identityCenterMethodOf(deployment) === "portal-session"
      ? parsePortalStartUrl(deployment.startUrl)
      : null;
  if (portal !== null) {
    return [
      `${portal.origin}/*`,
      `${stsEndpoint(deployment.oidcRegion).replace(/\/$/, "")}/*`,
      `${stsEndpoint("").replace(/\/$/, "")}/*`,
    ];
  }
  return [
    `${oidcEndpoint(deployment.oidcRegion)}/*`,
    `${ssoPortalEndpoint(deployment.oidcRegion)}/*`,
    `${stsEndpoint(deployment.oidcRegion).replace(/\/$/, "")}/*`,
    `${stsEndpoint("").replace(/\/$/, "")}/*`,
    IDENTITY_CENTER_REDIRECT_PERMISSION_ORIGIN,
  ];
};

export const requiredProviderOriginsForDeployment = (
  settings: S3ProviderSettings,
  deployment: AwsCredentialDeployment | null = null,
): string[] => [
  ...requiredProviderPermissionOrigins(settings),
  ...identityCenterPermissionOrigins(deployment),
];

export const namesS3Object = (settings: unknown): boolean =>
  typeof (settings as { bucket?: unknown } | null)?.bucket === "string" &&
  (settings as { bucket: string }).bucket.length > 0;

export type S3PermissionResult =
  | { ok: true; origins: string[] }
  | {
      ok: false;
      code: "ACTION_REJECTED" | "S3_SETTINGS_INVALID" | "PERMISSION_DENIED";
    };

export const requestExactS3ProviderPermissions = async (
  settings: unknown,
  action: TrustedProviderExtensionAction,
  userGesture: boolean,
  gateway: OptionalHostPermissionGateway,
  deployment: AwsCredentialDeployment | null = null,
): Promise<S3PermissionResult> => {
  if (
    !userGesture ||
    action.type !== "CONNECT_CONFIGURATION_PROVIDER" ||
    action.payload.providerId !==
      (typeof settings === "object" &&
      settings !== null &&
      "providerId" in settings
        ? (settings as { providerId: unknown }).providerId
        : null)
  )
    return { ok: false, code: "ACTION_REJECTED" };
  const wantsObject = namesS3Object(settings);
  if (wantsObject && !validateS3ProviderSettings(settings))
    return { ok: false, code: "S3_SETTINGS_INVALID" };
  const origins = requiredProviderOriginsForDeployment(
    settings as S3ProviderSettings,
    deployment,
  );
  if (origins.length === 0) return { ok: false, code: "S3_SETTINGS_INVALID" };
  const pending: string[] = [];
  for (const origin of origins) {
    let granted = false;
    try {
      granted = await gateway.contains([origin]);
    } catch {
      return { ok: false, code: "PERMISSION_DENIED" };
    }
    if (!granted) pending.push(origin);
  }
  if (pending.length === 0) return { ok: true, origins };
  try {
    return (await gateway.request(pending))
      ? { ok: true, origins }
      : { ok: false, code: "PERMISSION_DENIED" };
  } catch {
    return { ok: false, code: "PERMISSION_DENIED" };
  }
};

export const hasExactS3ProviderPermissions = async (
  settings: S3ProviderSettings,
  gateway: OptionalHostPermissionGateway,
  deployment: AwsCredentialDeployment | null = null,
): Promise<boolean> => {
  if (namesS3Object(settings) && !validateS3ProviderSettings(settings))
    return false;
  const origins = requiredProviderOriginsForDeployment(settings, deployment);
  return origins.length > 0 && gateway.contains(origins);
};
