import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import {
  IC_ACCESS_TOKEN_MARGIN_MS,
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  type AwsCredentialDeployment,
  type CreateTokenResponse,
  type GetRoleCredentialsResponse,
  type IdentityCenterProtocolTransport,
  type IdentityCenterTransportCode,
  type IdentityCenterTransportResult,
  type ListAccountRolesResponse,
  type ListAccountsResponse,
  type RegisterClientResponse,
  type SignedInUser,
} from "../src/domain/identity-center-authorization";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterAuthorizationPorts,
} from "../src/application/identity-center-authorization-provider";
import type { IdentityCenterClientRecord } from "../src/infrastructure/identity-center-authorization-store";
import type {
  IdentityCenterPendingAuthorizationPort,
  PendingAuthorizationOutcome,
  PendingAuthorizationStart,
} from "../src/application/identity-center-pending-authorization";
import { SplitProviderAuthRuntimeRepository } from "../src/infrastructure/provider-auth-runtime-repository";

const now = Date.parse("2025-01-02T03:04:05.000Z");
const expiresIn = 3_600;
const accessToken = "sanitized-access-token";
const refreshToken = "sanitized-refresh-token";
const authorizeUrl =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?client_id=sanitized-client-id&state=example-state";
const deployment: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: "https://example.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};
const user: SignedInUser = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: null,
};
const identity = async () => ({
  accountId: "210987654321",
  roleName: "example-role",
  patternIndex: 0,
});
let clock = now;

const registration = (): RegisterClientResponse => ({
  clientId: "sanitized-client-id",
  clientSecret: "sanitized-client-secret",
  clientIdIssuedAt: 1_735_700_000,
  clientSecretExpiresAt: 1_743_476_000,
});
const roleCredentials = () => ({
  accessKeyId: "SANITIZEDACCESS",
  secretAccessKey: "sanitized-secret",
  sessionToken: "sanitized-session",
  expiration: now + 60 * 60_000,
});

class MemoryArea {
  value: Record<string, unknown> = {};

  async get(key: string) {
    return { [key]: structuredClone(this.value[key]) };
  }

  async set(value: Record<string, unknown>) {
    Object.assign(this.value, structuredClone(value));
  }

  async remove(key: string) {
    delete this.value[key];
  }
}

class FakeTransport implements IdentityCenterProtocolTransport {
  onCreateToken: () => void = () => undefined;
  onRoleCredentials: () => void = () => undefined;
  roleFailure: IdentityCenterTransportCode | null = null;

  registerClient = vi.fn(
    async (): Promise<
      IdentityCenterTransportResult<RegisterClientResponse>
    > => ({ ok: true, value: registration() }),
  );

  createToken = vi.fn(
    async (): Promise<IdentityCenterTransportResult<CreateTokenResponse>> => {
      this.onCreateToken();
      return {
        ok: true,
        value: { accessToken, tokenType: "Bearer", expiresIn, refreshToken },
      };
    },
  );

  getRoleCredentials = vi.fn<
    IdentityCenterProtocolTransport["getRoleCredentials"]
  >(
    async (): Promise<
      IdentityCenterTransportResult<GetRoleCredentialsResponse>
    > => {
      this.onRoleCredentials();
      return this.roleFailure !== null
        ? { ok: false, code: this.roleFailure }
        : { ok: true, value: { roleCredentials: roleCredentials() } };
    },
  );

  getSignedInUser = vi.fn<
    NonNullable<IdentityCenterProtocolTransport["getSignedInUser"]>
  >(async () => structuredClone(user));

  async listAccounts(): Promise<
    IdentityCenterTransportResult<ListAccountsResponse>
  > {
    throw new Error("Unexpected account listing");
  }

  async listAccountRoles(): Promise<
    IdentityCenterTransportResult<ListAccountRolesResponse>
  > {
    throw new Error("Unexpected role listing");
  }
}

const memoryClients = () => {
  const records = new Map<string, IdentityCenterClientRecord>();
  const key = (region: string, issuerUrl: string) => `${region} ${issuerUrl}`;
  return {
    records,
    readClient: vi.fn(async (region: string, issuerUrl: string) =>
      structuredClone(records.get(key(region, issuerUrl)) ?? null),
    ),
    writeClient: vi.fn(async (record: IdentityCenterClientRecord) => {
      records.set(
        key(record.region, record.issuerUrl),
        structuredClone(record),
      );
    }),
    clearClient: vi.fn(async (region: string, issuerUrl: string) => {
      records.delete(key(region, issuerUrl));
    }),
  } satisfies IdentityCenterAuthorizationPorts["clients"] & {
    records: Map<string, IdentityCenterClientRecord>;
  };
};

const harness = (
  areas = { session: new MemoryArea(), local: new MemoryArea() },
) => {
  const auth = new SplitProviderAuthRuntimeRepository(
    areas.session,
    areas.local,
    undefined,
    ".s3-config",
  );
  const clients = memoryClients();
  const pending = {
    begin: vi.fn(async (start: PendingAuthorizationStart) => {
      const outcome = Promise.resolve<PendingAuthorizationOutcome>({
        kind: "code",
        code: "example-authorization-code",
        pending: {
          schemaVersion: 1,
          ...start,
          state: "example-state",
          codeVerifier: "example-code-verifier",
          expiresAt: now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
        },
      });
      return {
        ok: true,
        authorizeUrl,
        deadline: now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
        outcome,
      } as const;
    }),
    abandon: vi.fn<IdentityCenterPendingAuthorizationPort["abandon"]>(
      async () => undefined,
    ),
    deliver: vi.fn(async () => {
      throw new Error("Unexpected callback delivery");
    }),
    sweep: vi.fn(async () => {
      throw new Error("Unexpected pending sweep");
    }),
  } satisfies IdentityCenterPendingAuthorizationPort;
  const redirect = { ensure: vi.fn(async () => true) };
  const browser = {
    openApproval: vi.fn<(url: string) => Promise<boolean>>(async () => true),
  };
  const events: ProviderDiagnosticEvent[] = [];
  const sink: ProviderDiagnosticsSink = {
    append: async (event) => {
      events.push(structuredClone(event));
    },
  };
  const transport = new FakeTransport();
  const provider = new IdentityCenterAuthorizationProvider(
    "s3-config",
    deployment,
    browser,
    transport,
    auth,
    sink,
    { clients, pending, redirect },
    identity,
    () => clock,
  );
  return { provider, transport, auth, browser, events, ...areas };
};

type Harness = ReturnType<typeof harness>;

const signIn = async (h: Harness) => {
  const result = await h.provider.connect();
  expect(result.kind).toBe("connected");
  await vi.waitFor(async () =>
    expect(await h.auth.readSignedIn()).toEqual(user),
  );
  return result;
};

const expiredToken = { ok: false, code: "AUTHORIZATION_EXPIRED" };
const liveToken = {
  ok: true,
  accessToken,
  region: "ap-northeast-1",
  startUrl: "https://example.awsapps.com/start",
};

describe("an OIDC sign-in keeps only the access token", () => {
  beforeEach(() => {
    clock = now;
  });

  it("stores the access token and the record, and reads the signed-in user once", async () => {
    const h = harness();
    const result = await signIn(h);

    expect(h.transport.getSignedInUser).toHaveBeenCalledTimes(1);
    expect(h.transport.getSignedInUser).toHaveBeenCalledWith({
      region: "ap-northeast-1",
      accessToken,
    });
    for (const value of [
      h.session.value,
      h.local.value,
      h.events,
      result,
      h.provider,
    ]) {
      expect(JSON.stringify(value)).not.toContain(refreshToken);
    }
    expect(JSON.stringify(h.session.value)).toContain(accessToken);
    expect(await h.auth.read()).toMatchObject({
      providerId: "s3-config",
      authorizationState: null,
      opaqueToken: null,
      proofKey: null,
    });
    expect(await h.auth.readAccessToken()).toEqual({
      accessToken,
      expiresAt: now + expiresIn * 1_000,
    });
  });

  it("forgets the user, the record and the token on disconnect", async () => {
    const h = harness();
    await signIn(h);

    await h.provider.disconnect();

    expect(await h.auth.readSignedIn()).toBeNull();
    expect(await h.auth.read()).toBeNull();
    expect(await h.auth.readAccessToken()).toBeNull();
    expect(await h.provider.accessToken()).toEqual(expiredToken);
  });

  it("answers the token until the margin and then reports it expired without a network call", async () => {
    const h = harness();
    await signIn(h);

    clock = now + expiresIn * 1_000 - IC_ACCESS_TOKEN_MARGIN_MS - 1;
    expect(await h.provider.accessToken()).toEqual(liveToken);

    clock += 1;
    expect(await h.provider.credentials()).toEqual({ kind: "expired" });
    expect(await h.provider.accessToken()).toEqual(expiredToken);
    expect(h.transport.getRoleCredentials).not.toHaveBeenCalled();
    expect(h.transport.createToken).toHaveBeenCalledTimes(1);
    expect(h.transport.registerClient).toHaveBeenCalledTimes(1);
    expect(h.browser.openApproval).toHaveBeenCalledTimes(1);
  });

  it("drops the token after a rejected GetRoleCredentials and does not try again", async () => {
    const h = harness();
    await signIn(h);
    h.transport.roleFailure = "AUTHORIZATION_EXPIRED";

    expect(await h.provider.credentials()).toEqual({ kind: "expired" });
    expect(h.transport.getRoleCredentials).toHaveBeenCalledTimes(1);
    expect(await h.auth.readAccessToken()).toBeNull();
    expect(await h.provider.accessToken()).toEqual(expiredToken);

    expect(await h.provider.credentials()).toEqual({ kind: "expired" });
    expect(h.transport.getRoleCredentials).toHaveBeenCalledTimes(1);
    expect(h.transport.createToken).toHaveBeenCalledTimes(1);
    expect(h.browser.openApproval).toHaveBeenCalledTimes(1);
  });

  it("uses the held token, and the stored one after a worker restart", async () => {
    const h = harness();
    await signIn(h);
    const reads = vi.spyOn(h.auth, "readAccessToken");

    expect(await h.provider.accessToken()).toEqual(liveToken);
    expect(reads).not.toHaveBeenCalled();

    const next = harness({ session: h.session, local: h.local });
    expect(await next.provider.accessToken()).toEqual(liveToken);
    expect(await next.provider.credentials()).toMatchObject({
      kind: "credentials",
      patternIndex: 0,
    });
    expect(next.transport.getRoleCredentials).toHaveBeenCalledTimes(1);
    expect(next.transport.getRoleCredentials).toHaveBeenCalledWith({
      region: "ap-northeast-1",
      accessToken,
      accountId: "210987654321",
      roleName: "example-role",
    });
    expect(next.transport.createToken).not.toHaveBeenCalled();
    expect(next.browser.openApproval).not.toHaveBeenCalled();
  });

  it("keeps nothing when cancelled during CreateToken", async () => {
    const h = harness();
    let cancelling: Promise<void> | undefined;
    h.transport.onCreateToken = () => {
      cancelling = h.provider.cancel();
    };

    expect(await h.provider.connect()).toEqual({ kind: "cancelled" });
    await cancelling;

    expect(await h.auth.read()).toBeNull();
    expect(await h.auth.readAccessToken()).toBeNull();
    expect(await h.provider.accessToken()).toEqual(expiredToken);
    expect(h.transport.getSignedInUser).not.toHaveBeenCalled();
  });

  it("answers cancelled when cancelled during GetRoleCredentials", async () => {
    const h = harness();
    await signIn(h);
    let cancelling: Promise<void> | undefined;
    h.transport.onRoleCredentials = () => {
      cancelling = h.provider.cancel();
    };

    expect(await h.provider.credentials()).toEqual({ kind: "cancelled" });
    await cancelling;
  });
});
