import type { ResolvedFetchIdentity } from "../domain/identity-center-from-config";
import type {
  GetRoleCredentialsResponse,
  IdentityCenterRoleCredentials,
  IdentityCenterTransportCode,
  IdentityCenterTransportResult,
} from "../domain/identity-center-authorization";

export type FetchIdentityOutcome =
  | { ok: true; value: IdentityCenterRoleCredentials; patternIndex: number }
  | { ok: false; code: IdentityCenterTransportCode; endpoint: string };

export const readFetchIdentityCredentials = async (input: {
  identity: ResolvedFetchIdentity;
  roleCredentials: () => Promise<
    IdentityCenterTransportResult<GetRoleCredentialsResponse>
  >;
  roleEndpoint: string;
}): Promise<FetchIdentityOutcome> => {
  const assignment = await input.roleCredentials();
  if (!assignment.ok)
    return {
      ok: false,
      code: assignment.code,
      endpoint: input.roleEndpoint,
    };
  return {
    ok: true,
    value: assignment.value.roleCredentials,
    patternIndex: input.identity.patternIndex,
  };
};
