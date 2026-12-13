import { describe, expect, it, vi } from "vitest";

import type {
  GetRoleCredentialsResponse,
  IdentityCenterTransportResult,
} from "../src/domain/identity-center-authorization";
import type { ResolvedFetchIdentity } from "../src/domain/identity-center-from-config";
import { readFetchIdentityCredentials } from "../src/application/fetch-identity-credentials";
import type { AssumeRoleGateway } from "../src/application/identity-center-session-issuer";

const role = {
  accessKeyId: "role-access-key",
  secretAccessKey: "role-secret",
  sessionToken: "role-token",
  expiration: 1_700_000_900_000,
};

const assumedCredentials = {
  accessKeyId: "assumed-access-key",
  secretAccessKey: "assumed-secret",
  sessionToken: "assumed-token",
  expiresAt: 1_700_000_500_000,
};

const ARN = "arn:aws:iam::123456789012:role/ExampleRole";

const directIdentity: ResolvedFetchIdentity = {
  accountId: "210987654321",
  roleName: "ExampleRole",
  assumeRoleArn: null,
};

const chainedIdentity: ResolvedFetchIdentity = {
  accountId: "210987654321",
  roleName: "ExampleRole",
  assumeRoleArn: ARN,
};

const okRole =
  (): IdentityCenterTransportResult<GetRoleCredentialsResponse> => ({
    ok: true,
    value: { roleCredentials: role },
  });

const fakeAssumeRole = () => {
  const assume = vi.fn<AssumeRoleGateway["assume"]>();
  const gateway: AssumeRoleGateway = {
    callerIdentity: vi.fn(),
    assume,
  };
  return { gateway, assume };
};

describe("readFetchIdentityCredentials", () => {
  it("reports a role step failure with the given endpoint and does not assume a role", async () => {
    const { gateway, assume } = fakeAssumeRole();
    const roleCredentials = vi.fn(async () => ({
      ok: false as const,
      code: "TIMEOUT" as const,
    }));

    const outcome = await readFetchIdentityCredentials({
      identity: chainedIdentity,
      region: "us-east-1",
      roleCredentials,
      roleEndpoint: "portal:federationCredentials",
      assumeRole: gateway,
    });

    expect(outcome).toStrictEqual({
      ok: false,
      code: "TIMEOUT",
      endpoint: "portal:federationCredentials",
    });
    expect(assume).not.toHaveBeenCalled();
  });

  it("returns the role credentials without assuming when there is no assume role ARN", async () => {
    const { gateway, assume } = fakeAssumeRole();

    const outcome = await readFetchIdentityCredentials({
      identity: directIdentity,
      region: "us-east-1",
      roleCredentials: vi.fn(async () => okRole()),
      roleEndpoint: "sso:getRoleCredentials",
      assumeRole: gateway,
    });

    expect(outcome).toStrictEqual({ ok: true, value: role });
    expect(assume).not.toHaveBeenCalled();
  });

  it("is denied when an ARN is set but no assume role gateway exists", async () => {
    const outcome = await readFetchIdentityCredentials({
      identity: chainedIdentity,
      region: "us-east-1",
      roleCredentials: vi.fn(async () => okRole()),
      roleEndpoint: "sso:getRoleCredentials",
      assumeRole: null,
    });

    expect(outcome).toStrictEqual({
      ok: false,
      code: "ACCESS_DENIED",
      endpoint: "sts:assumeRole",
    });
  });

  it("maps an unreachable assume role failure to PROVIDER_UNAVAILABLE", async () => {
    const { gateway, assume } = fakeAssumeRole();
    assume.mockResolvedValue({ ok: false, code: "unreachable" });

    const outcome = await readFetchIdentityCredentials({
      identity: chainedIdentity,
      region: "us-east-1",
      roleCredentials: vi.fn(async () => okRole()),
      roleEndpoint: "sso:getRoleCredentials",
      assumeRole: gateway,
    });

    expect(outcome).toStrictEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
      endpoint: "sts:assumeRole",
    });
  });

  it("maps any other assume role failure to ACCESS_DENIED", async () => {
    const { gateway, assume } = fakeAssumeRole();
    assume.mockResolvedValue({ ok: false, code: "denied" });

    const outcome = await readFetchIdentityCredentials({
      identity: chainedIdentity,
      region: "us-east-1",
      roleCredentials: vi.fn(async () => okRole()),
      roleEndpoint: "sso:getRoleCredentials",
      assumeRole: gateway,
    });

    expect(outcome).toStrictEqual({
      ok: false,
      code: "ACCESS_DENIED",
      endpoint: "sts:assumeRole",
    });
  });

  it("returns the assumed credentials with expiresAt renamed to expiration", async () => {
    const { gateway, assume } = fakeAssumeRole();
    assume.mockResolvedValue({ ok: true, credentials: assumedCredentials });

    const outcome = await readFetchIdentityCredentials({
      identity: chainedIdentity,
      region: "us-east-1",
      roleCredentials: vi.fn(async () => okRole()),
      roleEndpoint: "sso:getRoleCredentials",
      assumeRole: gateway,
    });

    expect(outcome).toStrictEqual({
      ok: true,
      value: {
        accessKeyId: "assumed-access-key",
        secretAccessKey: "assumed-secret",
        sessionToken: "assumed-token",
        expiration: 1_700_000_500_000,
      },
    });
  });

  it("assumes the ARN with the fetch session name, 900 seconds and the role credentials", async () => {
    const { gateway, assume } = fakeAssumeRole();
    assume.mockResolvedValue({ ok: true, credentials: assumedCredentials });

    await readFetchIdentityCredentials({
      identity: chainedIdentity,
      region: "us-east-1",
      roleCredentials: vi.fn(async () => okRole()),
      roleEndpoint: "sso:getRoleCredentials",
      assumeRole: gateway,
    });

    expect(assume).toHaveBeenCalledTimes(1);
    expect(assume).toHaveBeenCalledWith({
      region: "us-east-1",
      credentials: role,
      roleArn: ARN,
      roleSessionName: "session-workspace-fetch",
      durationSeconds: 900,
    });
  });
});
