import type { ResolvedFetchIdentity } from "../domain/identity-center-from-config";
import type {
  GetRoleCredentialsResponse,
  IdentityCenterRoleCredentials,
  IdentityCenterTransportCode,
  IdentityCenterTransportResult,
} from "../domain/identity-center-authorization";
import type { AssumeRoleGateway } from "./identity-center-session-issuer";

export const FETCH_IDENTITY_SESSION_NAME = "session-workspace-fetch";
export const FETCH_IDENTITY_SESSION_SECONDS = 900;

export type FetchIdentityOutcome =
  | { ok: true; value: IdentityCenterRoleCredentials }
  | { ok: false; code: IdentityCenterTransportCode; endpoint: string };

export const readFetchIdentityCredentials = async (input: {
  identity: ResolvedFetchIdentity;
  region: string;
  roleCredentials: () => Promise<
    IdentityCenterTransportResult<GetRoleCredentialsResponse>
  >;
  roleEndpoint: string;
  assumeRole: AssumeRoleGateway | null;
}): Promise<FetchIdentityOutcome> => {
  const assignment = await input.roleCredentials();
  if (!assignment.ok)
    return {
      ok: false,
      code: assignment.code,
      endpoint: input.roleEndpoint,
    };
  if (input.identity.assumeRoleArn === null)
    return { ok: true, value: assignment.value.roleCredentials };
  if (input.assumeRole === null)
    return { ok: false, code: "ACCESS_DENIED", endpoint: "sts:assumeRole" };
  const assumed = await input.assumeRole.assume({
    region: input.region,
    credentials: assignment.value.roleCredentials,
    roleArn: input.identity.assumeRoleArn,
    roleSessionName: FETCH_IDENTITY_SESSION_NAME,
    durationSeconds: FETCH_IDENTITY_SESSION_SECONDS,
  });
  if (!assumed.ok)
    return {
      ok: false,
      code:
        assumed.code === "unreachable"
          ? "PROVIDER_UNAVAILABLE"
          : "ACCESS_DENIED",
      endpoint: "sts:assumeRole",
    };
  return {
    ok: true,
    value: {
      accessKeyId: assumed.credentials.accessKeyId,
      secretAccessKey: assumed.credentials.secretAccessKey,
      sessionToken: assumed.credentials.sessionToken,
      expiration: assumed.credentials.expiresAt,
    },
  };
};
