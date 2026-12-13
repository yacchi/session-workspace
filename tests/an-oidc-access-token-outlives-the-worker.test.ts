import { describe, expect, it, vi } from "vitest";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterAuthorizationPorts,
} from "../src/application/identity-center-authorization-provider";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import {
  IC_ACCESS_TOKEN_MARGIN_MS,
  createIdentityCenterAuthRuntime,
  type AwsCredentialDeployment,
  type CreateTokenResponse,
  type IdentityCenterProtocolTransport,
} from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  ProviderAuthReadError,
  type ProviderAccessToken,
  type ProviderAuthLastFailure,
  type ProviderAuthRuntimeRepository,
} from "../src/infrastructure/provider-auth-runtime-repository";

const deployment: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: "https://example.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};

const clock = Date.parse("2025-01-02T03:04:05.000Z");

const tokens = (accessToken: string): CreateTokenResponse => ({
  accessToken,
  tokenType: "Bearer",
  expiresIn: 3_600,
});

const record: ProviderAuthRuntime = createIdentityCenterAuthRuntime(
  "s3-main",
  tokens("seed-access-token"),
  clock,
)!;

const liveToken: ProviderAccessToken = {
  accessToken: "session-access-token",
  expiresAt: clock + IC_ACCESS_TOKEN_MARGIN_MS + 1,
};

const pending = {
  schemaVersion: 1 as const,
  providerId: "s3-main",
  state: "example-state",
  codeVerifier: "example-verifier",
  region: deployment.oidcRegion,
  issuerUrl: deployment.startUrl,
  clientId: "example-client-id",
  clientSecret: "example-client-secret",
  redirectUri: "http://127.0.0.1:53682/oauth/callback",
  expiresAt: clock + 60_000,
};

const callback = { state: "example-state", code: "example-code" };

class FakeAuth implements ProviderAuthRuntimeRepository {
  stored: ProviderAuthRuntime | null = null;
  unreadable = false;
  token: ProviderAccessToken | null = null;
  lastFailure: ProviderAuthLastFailure | null = null;
  clears = 0;

  async read(): Promise<ProviderAuthRuntime | null> {
    if (this.unreadable) {
      throw new ProviderAuthReadError("unreadable");
    }
    return this.stored;
  }

  async write(value: ProviderAuthRuntime): Promise<void> {
    this.stored = value;
  }

  async clear(): Promise<void> {
    this.clears += 1;
    this.stored = null;
    this.token = null;
  }

  async readAccessToken(): Promise<ProviderAccessToken | null> {
    return this.token;
  }

  async writeAccessToken(token: ProviderAccessToken): Promise<void> {
    this.token = token;
  }

  async clearAccessToken(): Promise<void> {
    this.token = null;
  }

  async readLastFailure(): Promise<ProviderAuthLastFailure | null> {
    return this.lastFailure;
  }

  async writeLastFailure(value: ProviderAuthLastFailure): Promise<void> {
    this.lastFailure = value;
  }
}

const setup = (options: { accessTokens?: boolean } = {}) => {
  const auth = new FakeAuth();
  const repository: ProviderAuthRuntimeRepository =
    options.accessTokens === false
      ? {
          read: () => auth.read(),
          write: (value) => auth.write(value),
          clear: () => auth.clear(),
          readLastFailure: () => auth.readLastFailure(),
          writeLastFailure: (value) => auth.writeLastFailure(value),
        }
      : auth;
  const transport = {
    registerClient: vi.fn(),
    createToken: vi.fn(async () => ({
      ok: true,
      value: tokens("signed-in-access-token"),
    })),
    getRoleCredentials: vi.fn(async () => ({
      ok: true,
      value: {
        roleCredentials: {
          accessKeyId: "example-key-id",
          secretAccessKey: "example-secret",
          sessionToken: "example-session",
          expiration: clock + 3_600_000,
        },
      },
    })),
  };
  const ports = {
    clients: {
      readClient: vi.fn(async () => null),
      writeClient: vi.fn(),
      clearClient: vi.fn(),
    },
    pending: { begin: vi.fn(), abandon: vi.fn() },
    redirect: { ensure: vi.fn(async () => true) },
  };
  const browser = { openApproval: vi.fn(async () => true) };
  const fetchIdentity = vi.fn(async () => ({
    accountId: "210987654321",
    roleName: "ExampleRole",
    assumeRoleArn: null,
  }));
  const events: ProviderDiagnosticEvent[] = [];
  const provider = new IdentityCenterAuthorizationProvider(
    "s3-main",
    deployment,
    browser,
    transport as unknown as IdentityCenterProtocolTransport,
    repository,
    {
      append: async (event) => {
        events.push(event);
      },
    },
    ports as unknown as IdentityCenterAuthorizationPorts,
    fetchIdentity,
    null,
    () => clock,
  );
  return { auth, transport, browser, provider };
};

const signedIn = (accessToken: string) => ({
  ok: true,
  accessToken,
  region: "ap-northeast-1",
  startUrl: "https://example.awsapps.com/start",
});

describe("the access token kept in the session", () => {
  it("is used by a restarted worker while it is live", async () => {
    const h = setup();
    h.auth.stored = record;
    h.auth.token = liveToken;
    expect(await h.provider.accessToken()).toEqual(
      signedIn("session-access-token"),
    );
    expect((await h.provider.credentials()).kind).toBe("credentials");
    expect(h.transport.getRoleCredentials).toHaveBeenCalledWith(
      expect.objectContaining({ accessToken: "session-access-token" }),
    );
    expect(h.transport.createToken).not.toHaveBeenCalled();
    expect(h.browser.openApproval).not.toHaveBeenCalled();
  });

  it("is not adopted again after GetRoleCredentials rejected it", async () => {
    const h = setup();
    h.auth.stored = record;
    h.auth.token = liveToken;
    h.transport.getRoleCredentials.mockResolvedValueOnce({
      ok: false,
      code: "AUTHORIZATION_EXPIRED",
    } as never);
    expect(await h.provider.credentials()).toEqual({ kind: "expired" });
    expect(h.auth.token).toBeNull();
    expect(await h.provider.credentials()).toEqual({ kind: "expired" });
    expect(await h.provider.accessToken()).toEqual({
      ok: false,
      code: "AUTHORIZATION_EXPIRED",
    });
    expect(h.transport.getRoleCredentials).toHaveBeenCalledTimes(1);
    expect(h.transport.createToken).not.toHaveBeenCalled();
    expect(h.browser.openApproval).not.toHaveBeenCalled();
  });

  it("works with a repository that has no access token methods", async () => {
    const h = setup({ accessTokens: false });
    h.auth.stored = record;
    expect(await h.provider.credentials()).toEqual({ kind: "expired" });
    expect(h.transport.getRoleCredentials).not.toHaveBeenCalled();
    expect((await h.provider.finishAuthorization(pending, callback)).kind).toBe(
      "connected",
    );
    expect(await h.provider.accessToken()).toEqual(
      signedIn("signed-in-access-token"),
    );
    expect((await h.provider.credentials()).kind).toBe("credentials");
    expect(h.transport.getRoleCredentials).toHaveBeenLastCalledWith(
      expect.objectContaining({ accessToken: "signed-in-access-token" }),
    );
    const denied = setup({ accessTokens: false });
    denied.transport.createToken.mockResolvedValueOnce({
      ok: false,
      code: "ACCESS_DENIED",
    } as never);
    expect(
      await denied.provider.finishAuthorization(pending, callback),
    ).toEqual({
      kind: "failed",
      code: "ACCESS_DENIED",
    });
  });
});

describe("an unreadable Identity Center record", () => {
  it("answers AUTH_UNREADABLE when the record cannot be read", async () => {
    const h = setup();
    h.auth.unreadable = true;
    h.auth.token = liveToken;
    expect(await h.provider.credentials()).toEqual({
      kind: "retryable",
      code: "AUTH_UNREADABLE",
    });
    expect(h.transport.getRoleCredentials).not.toHaveBeenCalled();
    expect(h.auth.clears).toBe(0);
    expect(h.auth.lastFailure).toBeNull();
  });
});
