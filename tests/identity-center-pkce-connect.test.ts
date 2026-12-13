import { describe, expect, it, vi } from "vitest";
import {
  validateProviderAuthRuntime,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import {
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  IDENTITY_CENTER_CLIENT_NAME,
  IC_ACCESS_TOKEN_MARGIN_MS,
  IDENTITY_CENTER_REDIRECT_URI,
  type AuthorizationCodeTokenRequest,
  type AwsCredentialDeployment,
  type CreateTokenResponse,
  type GetRoleCredentialsRequest,
  type GetRoleCredentialsResponse,
  type IdentityCenterProtocolTransport,
  type IdentityCenterTransportCode,
  type IdentityCenterTransportResult,
  type ListAccountRolesResponse,
  type ListAccountsResponse,
  type RegisterClientRequest,
  type RegisterClientResponse,
} from "../src/domain/identity-center-authorization";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterAuthorizationPorts,
} from "../src/application/identity-center-authorization-provider";
import type {
  IdentityCenterClientRecord,
  PendingIdentityCenterAuthorization,
} from "../src/infrastructure/identity-center-authorization-store";
import type { IdentityCenterRedirectCapture } from "../src/infrastructure/identity-center-redirect-capture";
import type {
  IdentityCenterPendingAuthorizationPort,
  PendingAuthorizationOutcome,
  PendingAuthorizationStart,
} from "../src/application/identity-center-pending-authorization";
import type {
  ProviderAuthLastFailure,
  ProviderAuthRuntimeRepository,
} from "../src/infrastructure/provider-auth-runtime-repository";

const now = Date.parse("2025-01-02T03:04:05.000Z");
const clientId = "sanitized-client-id";
const clientSecret = "sanitized-client-secret";
const accessToken = "sanitized-access-token";
const refreshToken = "sanitized-refresh-token";
const state = "example-state";
const codeVerifier = "example-code-verifier";
const authorizationCode = "example-authorization-code";
const authorizeUrl =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?client_id=sanitized-client-id&state=example-state";
const deployment: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: "https://example.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};
const region = deployment.oidcRegion;
const startUrl = deployment.startUrl;

const registration = (): RegisterClientResponse => ({
  clientId,
  clientSecret,
  clientIdIssuedAt: 1_735_700_000,
  clientSecretExpiresAt: 1_743_476_000,
});
const tokens = (): CreateTokenResponse => ({
  accessToken,
  tokenType: "Bearer",
  expiresIn: 28_800,
  refreshToken,
});
const roleCredentials = () => ({
  accessKeyId: "SANITIZEDACCESS",
  secretAccessKey: "sanitized-secret",
  sessionToken: "sanitized-session",
  expiration: now + 60 * 60_000,
});
const identity = async () => ({
  accountId: "000000000000",
  roleName: "example-role",
  assumeRoleArn: null,
});

const pendingRecord = (): PendingIdentityCenterAuthorization => ({
  schemaVersion: 1,
  providerId: "s3-config",
  state,
  codeVerifier,
  region,
  issuerUrl: startUrl,
  clientId,
  clientSecret,
  redirectUri: IDENTITY_CENTER_REDIRECT_URI,
  expiresAt: now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
});
const clientRecord = (): IdentityCenterClientRecord => ({
  schemaVersion: 1,
  region,
  issuerUrl: startUrl,
  redirectUri: IDENTITY_CENTER_REDIRECT_URI,
  clientId: "example-stored-client-id",
  clientSecret: "example-stored-client-secret",
  clientSecretExpiresAt: registration().clientSecretExpiresAt,
});

const memoryAuthRepository = (onWrite: () => void) => {
  const repository = {
    value: null as ProviderAuthRuntime | null,
    lastFailure: null as ProviderAuthLastFailure | null,
    read: vi.fn(
      async (): Promise<ProviderAuthRuntime | null> =>
        structuredClone(repository.value),
    ),
    write: vi.fn(async (value: ProviderAuthRuntime) => {
      if (!validateProviderAuthRuntime(value)) {
        throw new Error("Invalid provider auth runtime");
      }
      repository.value = structuredClone(value);
      onWrite();
    }),
    clear: vi.fn(async () => {
      repository.value = null;
      repository.lastFailure = null;
    }),
    readLastFailure: vi.fn(
      async (): Promise<ProviderAuthLastFailure | null> =>
        structuredClone(repository.lastFailure),
    ),
    writeLastFailure: vi.fn(async (value: ProviderAuthLastFailure) => {
      repository.lastFailure = structuredClone(value);
    }),
  } satisfies ProviderAuthRuntimeRepository & {
    value: ProviderAuthRuntime | null;
    lastFailure: ProviderAuthLastFailure | null;
  };
  return repository;
};

const memoryClients = (seed?: IdentityCenterClientRecord) => {
  const records = new Map<string, IdentityCenterClientRecord>();
  const key = (region: string, issuerUrl: string) => `${region} ${issuerUrl}`;
  if (seed !== undefined) {
    records.set(key(seed.region, seed.issuerUrl), structuredClone(seed));
  }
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

type CancelDuring =
  | "ensure"
  | "registerClient"
  | "outcome"
  | "createToken"
  | "write";
type Script = {
  registerFailure?: IdentityCenterTransportCode;
  tokenFailure?: IdentityCenterTransportCode;
  ensure?: boolean;
  beginFailure?: boolean;
  openApproval?: boolean;
  outcome?: "code" | "expired" | "wait" | { denied: string };
  cancelDuring?: CancelDuring;
};

class FakeTransport implements IdentityCenterProtocolTransport {
  readonly registerRequests: RegisterClientRequest[] = [];
  readonly tokenRequests: AuthorizationCodeTokenRequest[] = [];
  readonly credentialRequests: GetRoleCredentialsRequest[] = [];

  constructor(
    private readonly script: Script,
    private readonly cancelAt: (stage: CancelDuring) => void,
  ) {}

  registerClient = vi.fn(
    async (
      request: RegisterClientRequest,
    ): Promise<IdentityCenterTransportResult<RegisterClientResponse>> => {
      this.registerRequests.push({ ...request });
      this.cancelAt("registerClient");
      return this.script.registerFailure
        ? { ok: false, code: this.script.registerFailure }
        : { ok: true, value: registration() };
    },
  );

  async createToken(
    request: AuthorizationCodeTokenRequest,
  ): Promise<IdentityCenterTransportResult<CreateTokenResponse>> {
    this.tokenRequests.push({ ...request });
    this.cancelAt("createToken");
    return this.script.tokenFailure
      ? { ok: false, code: this.script.tokenFailure }
      : { ok: true, value: tokens() };
  }

  async getRoleCredentials(
    request: GetRoleCredentialsRequest,
  ): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>> {
    this.credentialRequests.push({ ...request });
    return { ok: true, value: { roleCredentials: roleCredentials() } };
  }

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

const harnessFor = (script: Script = {}, clients = memoryClients()) => {
  const cancelAt = (stage: CancelDuring): void => {
    if (script.cancelDuring === stage) {
      void provider.cancel();
    }
  };
  const auth = memoryAuthRepository(() => cancelAt("write"));
  const events: ProviderDiagnosticEvent[] = [];
  const sink: ProviderDiagnosticsSink = {
    append: async (event) => {
      events.push(structuredClone(event));
    },
  };
  const transport = new FakeTransport(script, cancelAt);
  const redirect = {
    ensure: vi.fn(async () => {
      cancelAt("ensure");
      return script.ensure ?? true;
    }),
  } satisfies Pick<IdentityCenterRedirectCapture, "ensure">;
  let settle: ((outcome: PendingAuthorizationOutcome) => void) | undefined;
  let record = pendingRecord();
  const pending = {
    begin: vi.fn(async (start: PendingAuthorizationStart) => {
      if (script.beginFailure) {
        return { ok: false, code: "RUNTIME_INVALID" } as const;
      }
      record = {
        schemaVersion: 1,
        ...start,
        state,
        codeVerifier,
        expiresAt: now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
      };
      const outcome = new Promise<PendingAuthorizationOutcome>((resolve) => {
        settle = resolve;
        if (script.outcome === "wait" || script.cancelDuring === "outcome") {
          return;
        }
        if (typeof script.outcome === "object") {
          resolve({ kind: "denied", error: script.outcome.denied });
        } else if (script.outcome === "expired") {
          resolve({ kind: "expired" });
        } else {
          resolve({ kind: "code", code: authorizationCode, pending: record });
        }
      });
      return {
        ok: true,
        authorizeUrl,
        deadline: record.expiresAt,
        outcome,
      } as const;
    }),
    abandon: vi.fn<IdentityCenterPendingAuthorizationPort["abandon"]>(
      async () => {
        if (script.outcome === "wait") {
          settle?.({ kind: "abandoned" });
        }
      },
    ),
    deliver: vi.fn(async () => {
      throw new Error("Unexpected callback delivery");
    }),
    sweep: vi.fn(async () => {
      throw new Error("Unexpected pending sweep");
    }),
  } satisfies IdentityCenterPendingAuthorizationPort;
  const opened: string[] = [];
  const browser = {
    openApproval: vi.fn(async (url: string) => {
      opened.push(url);
      if (script.cancelDuring === "outcome") {
        setTimeout(() => {
          cancelAt("outcome");
          settle?.({ kind: "code", code: authorizationCode, pending: record });
        }, 0);
      }
      return script.openApproval ?? true;
    }),
  };
  const provider: IdentityCenterAuthorizationProvider =
    new IdentityCenterAuthorizationProvider(
      "s3-config",
      deployment,
      browser,
      transport,
      auth,
      sink,
      { clients, pending, redirect },
      identity,
      null,
      () => now,
    );
  return {
    provider,
    transport,
    auth,
    events,
    clients,
    pending,
    redirect,
    browser,
    opened,
  };
};

const expectNoAuthorizationCalls = (h: ReturnType<typeof harnessFor>) => {
  for (const method of [
    h.clients.readClient,
    h.clients.writeClient,
    h.clients.clearClient,
    h.pending.begin,
    h.pending.abandon,
    h.pending.deliver,
    h.pending.sweep,
    h.redirect.ensure,
  ]) {
    expect(method).not.toHaveBeenCalled();
  }
};

describe("Identity Center PKCE connection", () => {
  it("requires capture before registering, persisting or opening a sign-in", async () => {
    const h = harnessFor({ ensure: false });
    expect(await h.provider.connect()).toEqual({
      kind: "failed",
      code: "PERMISSION_DENIED",
    });
    expect(h.transport.registerRequests).toEqual([]);
    expect(h.clients.readClient).not.toHaveBeenCalled();
    expect(h.clients.writeClient).not.toHaveBeenCalled();
    expect(h.pending.begin).not.toHaveBeenCalled();
    expect(h.browser.openApproval).not.toHaveBeenCalled();
    expect(h.provider.status()).toEqual({
      schemaVersion: 1,
      phase: "failure",
      providerId: "s3-config",
      approval: null,
      failureCode: "PERMISSION_DENIED",
    });
    expect(h.events.at(-1)?.detail).toBe(
      "code=PERMISSION_DENIED elapsedMs=0 endpoint=redirect:ensure",
    );
  });

  it("registers and stores the redirect-bound client before beginning", async () => {
    const h = harnessFor();
    expect((await h.provider.connect()).kind).toBe("connected");
    expect(h.transport.registerRequests).toEqual([
      {
        region,
        clientName: IDENTITY_CENTER_CLIENT_NAME,
        issuerUrl: startUrl,
        redirectUri: IDENTITY_CENTER_REDIRECT_URI,
      },
    ]);
    expect(h.clients.writeClient).toHaveBeenCalledExactlyOnceWith({
      schemaVersion: 1,
      region,
      issuerUrl: startUrl,
      redirectUri: IDENTITY_CENTER_REDIRECT_URI,
      clientId,
      clientSecret,
      clientSecretExpiresAt: 1_743_476_000,
    });
    expect(h.pending.begin).toHaveBeenCalledExactlyOnceWith({
      providerId: "s3-config",
      region,
      issuerUrl: startUrl,
      clientId,
      clientSecret,
      redirectUri: IDENTITY_CENTER_REDIRECT_URI,
    });
    expect(h.clients.clearClient).not.toHaveBeenCalled();
  });

  it("reuses a client valid past the pending deadline, comparing seconds to milliseconds", async () => {
    const seed = {
      ...clientRecord(),
      clientSecretExpiresAt:
        (now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS) / 1_000 + 1,
    };
    const h = harnessFor({}, memoryClients(seed));
    expect((await h.provider.connect()).kind).toBe("connected");
    expect(h.transport.registerRequests).toEqual([]);
    expect(h.clients.clearClient).not.toHaveBeenCalled();
    expect(h.clients.writeClient).not.toHaveBeenCalled();
    expect(h.pending.begin).toHaveBeenCalledWith(
      expect.objectContaining({
        clientId: seed.clientId,
        clientSecret: seed.clientSecret,
      }),
    );
  });

  it.each([
    { redirectUri: "http://127.0.0.1:8080/oauth/callback" },
    {
      clientSecretExpiresAt:
        (now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS) / 1_000,
    },
    { clientSecretExpiresAt: now / 1_000 - 1 },
  ])(
    "clears an unusable registration before replacing it: %j",
    async (override) => {
      const h = harnessFor(
        {},
        memoryClients({ ...clientRecord(), ...override }),
      );
      expect((await h.provider.connect()).kind).toBe("connected");
      expect(h.clients.clearClient).toHaveBeenCalledExactlyOnceWith(
        region,
        startUrl,
      );
      expect(h.clients.clearClient.mock.invocationCallOrder[0]).toBeLessThan(
        h.transport.registerClient.mock.invocationCallOrder[0]!,
      );
      expect(h.clients.records.get(`${region} ${startUrl}`)).toEqual(
        expect.objectContaining({ clientId, clientSecret }),
      );
    },
  );

  it("reuses a persisted registration after provider reconstruction", async () => {
    const clients = memoryClients();
    const first = harnessFor({}, clients);
    expect((await first.provider.connect()).kind).toBe("connected");
    const second = harnessFor({}, clients);
    expect((await second.provider.connect()).kind).toBe("connected");
    expect(second.transport.registerRequests).toEqual([]);
    expect(second.pending.begin).toHaveBeenCalledWith(
      expect.objectContaining({ clientId, clientSecret }),
    );
  });

  it("can finish the current sign-in when client persistence fails", async () => {
    const h = harnessFor();
    h.clients.writeClient.mockRejectedValueOnce(
      new Error("Storage unavailable"),
    );
    expect((await h.provider.connect()).kind).toBe("connected");
    expect(h.pending.begin).toHaveBeenCalled();
  });

  it("does not open a window when pending persistence fails", async () => {
    const h = harnessFor({ beginFailure: true });
    expect(await h.provider.connect()).toEqual({
      kind: "failed",
      code: "RUNTIME_INVALID",
    });
    expect(h.browser.openApproval).not.toHaveBeenCalled();
  });

  it("redeems the pending verifier and records only the three success phases", async () => {
    const h = harnessFor();
    expect((await h.provider.connect()).kind).toBe("connected");
    expect(h.transport.tokenRequests).toEqual([
      {
        region,
        clientId,
        clientSecret,
        code: authorizationCode,
        redirectUri: IDENTITY_CENTER_REDIRECT_URI,
        codeVerifier,
      },
    ]);
    expect(h.opened).toEqual([authorizeUrl]);
    expect(h.events.map((event) => event.code)).toEqual([
      "PHASE_PREPARING",
      "PHASE_AWAITING_APPROVAL",
      "PHASE_SUCCESS",
    ]);
    expect(h.events[1]?.detail).toBe(
      "host=oidc.ap-northeast-1.amazonaws.com phase=awaiting-approval",
    );
  });

  it.each([
    {
      outcome: { denied: "access_denied" },
      code: "ACCESS_DENIED",
      clear: false,
    },
    {
      outcome: { denied: "server_error" },
      code: "AUTH_PROTOCOL_REJECTED",
      clear: false,
    },
    {
      outcome: { denied: "invalid_client" },
      code: "AUTH_PROTOCOL_REJECTED",
      clear: true,
    },
    {
      outcome: { denied: "unauthorized_client" },
      code: "AUTH_PROTOCOL_REJECTED",
      clear: true,
    },
    { outcome: "expired", code: "AUTHORIZATION_EXPIRED", clear: false },
  ] as const)(
    "maps authorization outcomes without exchanging: %j",
    async ({ outcome, code, clear }) => {
      const h = harnessFor({ outcome });
      expect(await h.provider.connect()).toEqual({ kind: "failed", code });
      expect(h.transport.tokenRequests).toEqual([]);
      if (clear) {
        expect(h.clients.clearClient).toHaveBeenCalledExactlyOnceWith(
          region,
          startUrl,
        );
      } else {
        expect(h.clients.clearClient).not.toHaveBeenCalled();
      }
    },
  );

  it("abandons a cancelled wait but preserves the reusable client", async () => {
    const h = harnessFor({ outcome: "wait" });
    const connecting = h.provider.connect();
    await vi.waitFor(() => expect(h.browser.openApproval).toHaveBeenCalled());
    expect(h.provider.status().approval).toEqual({
      authorizeUrl,
      deadline: now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
    });
    await h.provider.cancel();
    expect(await connecting).toEqual({ kind: "cancelled" });
    expect(h.pending.abandon).toHaveBeenCalledWith("s3-config");
    expect(h.transport.tokenRequests).toEqual([]);
    expect(h.clients.clearClient).not.toHaveBeenCalled();
  });

  it("abandons pending authorization if its window cannot open", async () => {
    const h = harnessFor({ openApproval: false });
    expect(await h.provider.connect()).toEqual({
      kind: "failed",
      code: "AUTH_PROTOCOL_REJECTED",
    });
    expect(h.pending.abandon).toHaveBeenCalledWith("s3-config");
    expect(h.transport.tokenRequests).toEqual([]);
  });

  it.each<CancelDuring>([
    "ensure",
    "registerClient",
    "outcome",
    "createToken",
    "write",
  ])("stands down after cancellation during %s", async (cancelDuring) => {
    const h = harnessFor({ cancelDuring });
    expect(await h.provider.connect()).toEqual({ kind: "cancelled" });
    expect(h.auth.value).toBeNull();
    expect(h.clients.clearClient).not.toHaveBeenCalled();
    switch (cancelDuring) {
      case "ensure":
        expect(h.clients.readClient).not.toHaveBeenCalled();
        break;
      case "registerClient":
        expect(h.clients.writeClient).not.toHaveBeenCalled();
        expect(h.pending.begin).not.toHaveBeenCalled();
        break;
      case "outcome":
        expect(h.transport.tokenRequests).toEqual([]);
        break;
      case "createToken":
        expect(h.transport.credentialRequests).toEqual([]);
        break;
      case "write":
        expect(h.provider.status().phase).not.toBe("success");
        break;
    }
  });

  it.each(["CLIENT_REJECTED", "PROVIDER_UNAVAILABLE"] as const)(
    "clears a registration only for rejected clients: %s",
    async (tokenFailure) => {
      const h = harnessFor({ tokenFailure });
      expect(await h.provider.connect()).toEqual({
        kind: "failed",
        code: tokenFailure,
      });
      if (tokenFailure === "CLIENT_REJECTED") {
        expect(h.clients.clearClient).toHaveBeenCalledExactlyOnceWith(
          region,
          startUrl,
        );
        expect(h.clients.records.size).toBe(0);
      } else {
        expect(h.clients.clearClient).not.toHaveBeenCalled();
      }
    },
  );

  it("disconnects both pending authorization and registration, requiring a new registration", async () => {
    const h = harnessFor();
    await h.provider.connect();
    await h.provider.disconnect();
    expect(h.pending.abandon).toHaveBeenCalledWith("s3-config");
    expect(h.clients.clearClient).toHaveBeenCalledWith(region, startUrl);
    expect((await h.provider.connect()).kind).toBe("connected");
    expect(h.transport.registerRequests).toHaveLength(2);
  });
});

describe("Identity Center authorization completion", () => {
  it("redeems a restored pending record without starting another sign-in", async () => {
    const h = harnessFor();
    expect(
      (
        await h.provider.finishAuthorization(pendingRecord(), {
          state,
          code: authorizationCode,
        })
      ).kind,
    ).toBe("connected");
    expect(h.auth.value).toEqual({
      schemaVersion: 1,
      providerId: "s3-config",
      authorizationState: null,
      opaqueToken: null,
      proofKey: null,
      issuedAt: now,
      expiresAt: now + 28_800 * 1_000 - IC_ACCESS_TOKEN_MARGIN_MS,
    });
    expect(h.provider.status().phase).toBe("success");
    expect(h.transport.tokenRequests).toEqual([
      {
        region,
        clientId,
        clientSecret,
        code: authorizationCode,
        redirectUri: IDENTITY_CENTER_REDIRECT_URI,
        codeVerifier,
      },
    ]);
    expectNoAuthorizationCalls(h);
    expect(h.browser.openApproval).not.toHaveBeenCalled();
  });

  it.each([
    { providerId: "other-config" },
    { region: "us-east-1" },
    { issuerUrl: "https://example-other.awsapps.com/start" },
  ])(
    "rejects a pending record for another deployment: %j",
    async (override) => {
      const h = harnessFor();
      expect(
        await h.provider.finishAuthorization(
          { ...pendingRecord(), ...override },
          { state, code: authorizationCode },
        ),
      ).toEqual({ kind: "failed", code: "AUTH_PROTOCOL_REJECTED" });
      expect(h.transport.tokenRequests).toEqual([]);
    },
  );

  it("maps a restored denial without exchanging a code", async () => {
    const h = harnessFor();
    expect(
      await h.provider.finishAuthorization(pendingRecord(), {
        state,
        error: "access_denied",
      }),
    ).toEqual({ kind: "failed", code: "ACCESS_DENIED" });
    expect(h.transport.tokenRequests).toEqual([]);
  });

  it("serializes restored completion behind an active connection", async () => {
    const h = harnessFor({ outcome: "wait" });
    const connecting = h.provider.connect();
    await vi.waitFor(() => expect(h.browser.openApproval).toHaveBeenCalled());
    const finishing = h.provider.finishAuthorization(pendingRecord(), {
      state,
      code: authorizationCode,
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(h.transport.tokenRequests).toEqual([]);
    await h.provider.cancel();
    expect(await connecting).toEqual({ kind: "cancelled" });
    expect((await finishing).kind).toBe("connected");
  });

  it.each(["createToken", "write"] as const)(
    "cancels restored completion during %s",
    async (cancelDuring) => {
      const h = harnessFor({ cancelDuring });
      expect(
        await h.provider.finishAuthorization(pendingRecord(), {
          state,
          code: authorizationCode,
        }),
      ).toEqual({ kind: "cancelled" });
      expect(h.auth.value).toBeNull();
      expect(h.provider.status().phase).toBe("cancelled");
    },
  );
});

describe("Identity Center sign-in diagnostics", () => {
  it("keeps sign-in material out of success, denial and restored-completion diagnostics", async () => {
    const script: Script = {};
    const h = harnessFor(script);
    await h.provider.connect();
    script.outcome = { denied: "access_denied" };
    await h.provider.connect();
    await h.provider.finishAuthorization(pendingRecord(), {
      state,
      code: authorizationCode,
    });
    const diagnostics = JSON.stringify(h.events);
    for (const secret of [
      state,
      codeVerifier,
      authorizationCode,
      authorizeUrl,
      clientSecret,
      accessToken,
      refreshToken,
    ]) {
      expect(diagnostics).not.toContain(secret);
    }
  });
});
