import { describe, expect, it, vi } from "vitest";

import type {
  GetRoleCredentialsResponse,
  IdentityCenterTransportResult,
} from "../src/domain/identity-center-authorization";
import type { ResolvedFetchIdentity } from "../src/domain/identity-center-from-config";
import { readFetchIdentityCredentials } from "../src/application/fetch-identity-credentials";

const role = {
  accessKeyId: "role-access-key",
  secretAccessKey: "role-secret",
  sessionToken: "role-token",
  expiration: 1_700_000_900_000,
};

const identity: ResolvedFetchIdentity = {
  accountId: "210987654321",
  roleName: "ExampleRole",
  patternIndex: 0,
};

describe("readFetchIdentityCredentials", () => {
  it("reports a role step failure with the given endpoint", async () => {
    const roleCredentials = vi.fn(async () => ({
      ok: false as const,
      code: "TIMEOUT" as const,
    }));
    const outcome = await readFetchIdentityCredentials({
      identity,
      roleCredentials,
      roleEndpoint: "sso:getRoleCredentials",
    });
    expect(outcome).toEqual({
      ok: false,
      code: "TIMEOUT",
      endpoint: "sso:getRoleCredentials",
    });
  });

  it("returns the assignment's own credentials", async () => {
    const outcome = await readFetchIdentityCredentials({
      identity,
      roleCredentials: async (): Promise<
        IdentityCenterTransportResult<GetRoleCredentialsResponse>
      > => ({ ok: true, value: { roleCredentials: role } }),
      roleEndpoint: "sso:getRoleCredentials",
    });
    expect(outcome).toEqual({ ok: true, value: role, patternIndex: 0 });
  });
});
