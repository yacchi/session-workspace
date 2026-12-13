import {
  LOOPBACK_PROVIDER_ID,
  LOOPBACK_PROVIDER_SCHEMA_VERSION,
  parseExactLoopbackEndpoint,
  validateLoopbackProviderSettings,
  type LoopbackProviderSettings,
} from "../domain/loopback-configuration";
import type { TrustedProviderExtensionAction } from "../shared/provider-messages";

export interface ExactLoopbackPermissionGrant {
  origins: readonly [string];
}

export interface OptionalLoopbackPermissionGateway {
  contains(grant: ExactLoopbackPermissionGrant): Promise<boolean>;
  request(grant: ExactLoopbackPermissionGrant): Promise<boolean>;
}

export class ChromeOptionalLoopbackPermissionGateway
  implements OptionalLoopbackPermissionGateway
{
  contains(grant: ExactLoopbackPermissionGrant): Promise<boolean> {
    return chrome.permissions.contains({
      origins: [...grant.origins],
    });
  }

  request(grant: ExactLoopbackPermissionGrant): Promise<boolean> {
    return chrome.permissions.request({
      origins: [...grant.origins],
    });
  }
}

export type EnableLoopbackProviderResult =
  | {
      ok: true;
      settings: LoopbackProviderSettings;
      grant: ExactLoopbackPermissionGrant;
    }
  | {
      ok: false;
      code: "ACTION_REJECTED" | "ENDPOINT_MISMATCH" | "PERMISSION_DENIED";
    };

const grantFor = (permissionOrigin: string): ExactLoopbackPermissionGrant => ({
  origins: [permissionOrigin],
});

export const requestAndEnableLoopbackProvider = async (
  endpoint: unknown,
  action: TrustedProviderExtensionAction,
  userGesture: boolean,
  gateway: OptionalLoopbackPermissionGateway,
  providerId: string = LOOPBACK_PROVIDER_ID,
): Promise<EnableLoopbackProviderResult> => {
  if (
    !userGesture ||
    action.type !== "CONNECT_CONFIGURATION_PROVIDER" ||
    action.payload.providerId !== providerId
  )
    return { ok: false, code: "ACTION_REJECTED" };
  const parsed = parseExactLoopbackEndpoint(endpoint);
  if (!parsed) return { ok: false, code: "ENDPOINT_MISMATCH" };
  const grant = grantFor(parsed.permissionOrigin);
  const alreadyGranted = await gateway.contains(grant);
  if (!alreadyGranted && !(await gateway.request(grant)))
    return { ok: false, code: "PERMISSION_DENIED" };
  return {
    ok: true,
    settings: {
      schemaVersion: LOOPBACK_PROVIDER_SCHEMA_VERSION,
      providerId,
      enabled: true,
      endpoint: parsed.endpoint,
    },
    grant,
  };
};

export const hasExactLoopbackPermissions = async (
  settings: LoopbackProviderSettings,
  gateway: OptionalLoopbackPermissionGateway,
): Promise<boolean> => {
  if (!validateLoopbackProviderSettings(settings) || !settings.enabled)
    return false;
  const endpoint = parseExactLoopbackEndpoint(settings.endpoint);
  return (
    endpoint !== null && gateway.contains(grantFor(endpoint.permissionOrigin))
  );
};
