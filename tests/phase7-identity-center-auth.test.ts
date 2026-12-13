import { describe, expect, it, vi } from "vitest";
import {
  validateProviderAuthRuntime,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import {
  MAX_PROVIDER_DIAGNOSTIC_EVENTS,
  appendProviderDiagnosticEvent,
  buildProviderDiagnosticDetail,
  createProviderDiagnosticEvent,
  validateProviderDiagnosticEvents,
} from "../src/domain/provider-diagnostics";
import {
  IC_ACCESS_TOKEN_MARGIN_MS,
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  createIdentityCenterAuthRuntime,
  type AuthorizationCodeTokenRequest,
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
  type AwsCredentialDeployment,
} from "../src/domain/identity-center-authorization";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterApprovalBrowser,
  type IdentityCenterAuthorizationPorts,
} from "../src/application/identity-center-authorization-provider";
import type { ProviderAuthRuntimeRepository } from "../src/infrastructure/provider-auth-runtime-repository";
import type {
  IdentityCenterClientRecord,
  PendingIdentityCenterAuthorization,
} from "../src/infrastructure/identity-center-authorization-store";
import type {
  CallbackDelivery,
  IdentityCenterPendingAuthorizationPort,
  PendingAuthorizationBegin,
  PendingAuthorizationOutcome,
  PendingAuthorizationStart,
} from "../src/application/identity-center-pending-authorization";
import type { ProviderAuthLastFailure } from "../src/infrastructure/provider-auth-runtime-repository";
import { ChromeSessionProviderDiagnosticsRepository } from "../src/infrastructure/provider-diagnostics-repository";

const now = Date.parse("2025-01-02T03:04:05.000Z");
const clientId = "sanitized-client-id";
const clientSecret = "sanitized-client-secret";
const authorizationCode = "sanitized-authorization-code";
const state = "sanitized-state";
const codeVerifier = "sanitized-code-verifier";
const authorizeUrl =
  "https://oidc.ap-northeast-1.amazonaws.com/authorize?state=sanitized-state";
const accessToken = "sanitized-access-token";
const refreshToken = "sanitized-refresh-token";

const secretFixtures = [
  clientSecret,
  authorizationCode,
  state,
  codeVerifier,
  authorizeUrl,
  accessToken,
  refreshToken,
  "SANITIZEDACCESS",
  "sanitized-secret",
  "sanitized-session",
];

const deployment: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: "https://sanitized-portal.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};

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

const signedInRuntime = (): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "s3-config",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now,
  expiresAt: now + 28_800 * 1_000 - IC_ACCESS_TOKEN_MARGIN_MS,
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

const memoryAuthRepository = (): ProviderAuthRuntimeRepository & {
  value: ProviderAuthRuntime | null;
  lastFailure: ProviderAuthLastFailure | null;
} => {
  const repository = {
    value: null as ProviderAuthRuntime | null,
    lastFailure: null as ProviderAuthLastFailure | null,
    read: vi.fn(async () =>
      repository.value ? structuredClone(repository.value) : null,
    ),
    write: vi.fn(async (value: ProviderAuthRuntime) => {
      if (!validateProviderAuthRuntime(value))
        throw new Error("Invalid provider auth runtime");
      repository.value = structuredClone(value);
    }),
    clear: vi.fn(async () => {
      repository.value = null;
      repository.lastFailure = null;
    }),
    readLastFailure: vi.fn(async () => repository.lastFailure),
    writeLastFailure: vi.fn(async (value: ProviderAuthLastFailure) => {
      repository.lastFailure = structuredClone(value);
    }),
  };
  return repository;
};

class FakeTransport implements IdentityCenterProtocolTransport {
  // This transport is about the token flow; the assignment listings belong to
  // the source that reads them and are never reached from here.
  async listAccounts(): Promise<
    IdentityCenterTransportResult<ListAccountsResponse>
  > {
    throw new Error("This transport does not list accounts.");
  }

  async listAccountRoles(): Promise<
    IdentityCenterTransportResult<ListAccountRolesResponse>
  > {
    throw new Error("This transport does not list account roles.");
  }
  readonly tokenRequests: AuthorizationCodeTokenRequest[] = [];
  readonly credentialRequests: GetRoleCredentialsRequest[] = [];
  readonly registerRequests: RegisterClientRequest[] = [];

  constructor(
    private readonly script: {
      tokenFailure?: IdentityCenterTransportCode;
      tokenValue?: CreateTokenResponse;
      registerFailure?: IdentityCenterTransportCode;
      credentialsFailure?: IdentityCenterTransportCode;
    } = {},
  ) {}

  async registerClient(
    request: RegisterClientRequest,
  ): Promise<IdentityCenterTransportResult<RegisterClientResponse>> {
    this.registerRequests.push({ ...request });
    return this.script.registerFailure
      ? { ok: false, code: this.script.registerFailure }
      : { ok: true, value: registration() };
  }

  async createToken(
    request: AuthorizationCodeTokenRequest,
  ): Promise<IdentityCenterTransportResult<CreateTokenResponse>> {
    this.tokenRequests.push({ ...request });
    return this.script.tokenFailure
      ? { ok: false, code: this.script.tokenFailure }
      : { ok: true, value: this.script.tokenValue ?? tokens() };
  }

  async getRoleCredentials(
    request: GetRoleCredentialsRequest,
  ): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>> {
    this.credentialRequests.push({ ...request });
    return this.script.credentialsFailure
      ? { ok: false, code: this.script.credentialsFailure }
      : { ok: true, value: { roleCredentials: roleCredentials() } };
  }
}

const key = (region: string, issuerUrl: string) => `${region} ${issuerUrl}`;
const memoryClients = (
  records = new Map<string, IdentityCenterClientRecord>(),
) =>
  ({
    readClient: vi.fn(async (region: string, issuerUrl: string) => {
      const record = records.get(key(region, issuerUrl));
      return record ? structuredClone(record) : null;
    }),
    writeClient: vi.fn(async (record: IdentityCenterClientRecord) => {
      records.set(
        key(record.region, record.issuerUrl),
        structuredClone(record),
      );
    }),
    clearClient: vi.fn(async (region: string, issuerUrl: string) => {
      records.delete(key(region, issuerUrl));
    }),
  }) satisfies IdentityCenterAuthorizationPorts["clients"];

const fakePending = () =>
  ({
    begin: vi.fn(
      async (
        start: PendingAuthorizationStart,
      ): Promise<PendingAuthorizationBegin> => {
        const expiresAt = now + IDENTITY_CENTER_AUTHORIZATION_TTL_MS;
        const pending: PendingIdentityCenterAuthorization = {
          schemaVersion: 1,
          ...start,
          state,
          codeVerifier,
          expiresAt,
        };
        const outcome = Promise.resolve<PendingAuthorizationOutcome>({
          kind: "code",
          code: authorizationCode,
          pending,
        });
        return { ok: true, authorizeUrl, deadline: expiresAt, outcome };
      },
    ),
    abandon: vi.fn(async () => undefined),
    deliver: vi.fn(
      async (): Promise<CallbackDelivery> => ({ kind: "rejected" }),
    ),
    sweep: vi.fn(async () => undefined),
  }) satisfies IdentityCenterPendingAuthorizationPort;

interface Harness {
  provider: IdentityCenterAuthorizationProvider;
  transport: FakeTransport;
  auth: ReturnType<typeof memoryAuthRepository>;
  diagnostics: ChromeSessionProviderDiagnosticsRepository;
  area: MemoryArea;
  opened: string[];
  clients: IdentityCenterAuthorizationPorts["clients"];
  pending: IdentityCenterPendingAuthorizationPort;
  redirect: IdentityCenterAuthorizationPorts["redirect"];
}

const harnessFor = (
  script: ConstructorParameters<typeof FakeTransport>[0] = {},
): Harness => {
  const opened: string[] = [];
  const browser: IdentityCenterApprovalBrowser = {
    openApproval: vi.fn(async (url: string) => {
      opened.push(url);
      return true;
    }),
  };
  const transport = new FakeTransport(script);
  const auth = memoryAuthRepository();
  const area = new MemoryArea();
  const diagnostics = new ChromeSessionProviderDiagnosticsRepository(
    area as unknown as chrome.storage.StorageArea,
  );
  const clients = memoryClients();
  const pending = fakePending();
  const redirect = { ensure: vi.fn(async () => true) };
  const provider = new IdentityCenterAuthorizationProvider(
    "s3-config",
    deployment,
    browser,
    transport,
    auth,
    diagnostics,
    { clients, pending, redirect },
    async () => ({
      accountId: "000000000000",
      roleName: "SanitizedRole",
      assumeRoleArn: null,
    }),
    null,
    () => now,
  );
  return {
    provider,
    transport,
    auth,
    diagnostics,
    area,
    opened,
    clients,
    pending,
    redirect,
  };
};

describe("Phase 7 Identity Center sign-in", () => {
  it("completes the happy path and persists a valid runtime", async () => {
    const harness = harnessFor();
    await expect(harness.provider.connect()).resolves.toEqual({
      kind: "connected",
      authRuntime: signedInRuntime(),
    });
    expect(harness.auth.value).not.toBeNull();
    expect(harness.auth.value).toEqual(signedInRuntime());
    expect(validateProviderAuthRuntime(harness.auth.value)).toBe(true);
    expect(harness.opened).toEqual([authorizeUrl]);
    expect(harness.transport.credentialRequests).toEqual([]);
    expect(harness.provider.status()).toEqual({
      schemaVersion: 1,
      phase: "success",
      providerId: "s3-config",
      approval: null,
      failureCode: null,
    });
  });

  it("fails closed on access_denied, and signs in whatever the fetch identity answers", async () => {
    const denied = harnessFor({ tokenFailure: "ACCESS_DENIED" });
    await expect(denied.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "ACCESS_DENIED",
    });
    expect(denied.auth.value).toBeNull();
    expect(denied.transport.credentialRequests).toEqual([]);

    const rejected = harnessFor({ credentialsFailure: "STATUS_REJECTED" });
    expect((await rejected.provider.connect()).kind).toBe("connected");
    expect(rejected.auth.value).not.toBeNull();
    expect(rejected.transport.credentialRequests).toEqual([]);

    const unavailable = harnessFor({
      registerFailure: "PROVIDER_UNAVAILABLE",
    });
    await expect(unavailable.provider.connect()).resolves.toEqual({
      kind: "failed",
      code: "PROVIDER_UNAVAILABLE",
    });
    expect(unavailable.opened).toEqual([]);
    expect(unavailable.pending.begin).not.toHaveBeenCalled();
  });

  it("leaves the authorization that was valid when a new sign-in fails or is cancelled", async () => {
    for (const script of [
      { tokenFailure: "ACCESS_DENIED" as const },
      { registerFailure: "PROVIDER_UNAVAILABLE" as const },
    ]) {
      const harness = harnessFor(script);
      const runtime = createIdentityCenterAuthRuntime(
        "s3-config",
        tokens(),
        now,
      );
      if (runtime === null) throw new Error("no runtime");
      await harness.auth.write(runtime);

      expect((await harness.provider.connect()).kind).toBe("failed");

      expect(await harness.auth.read()).toEqual(runtime);
    }
  });

  it("clears the runtime on disconnect", async () => {
    const harness = harnessFor();
    await harness.provider.connect();
    await harness.provider.disconnect();
    expect(harness.auth.value).toBeNull();
    expect(harness.provider.status()).toMatchObject({ phase: "idle" });
  });
});

describe("Phase 7 Identity Center runtime factory", () => {
  it("maps the access token lifetime into a record that keeps no token", () => {
    const runtime = createIdentityCenterAuthRuntime("s3-config", tokens(), now);
    expect(validateProviderAuthRuntime(runtime)).toBe(true);
    expect(runtime).toEqual(signedInRuntime());
  });

  it("rejects a malformed provider id", () => {
    expect(
      createIdentityCenterAuthRuntime("Bad-Provider", tokens(), now),
    ).toBeNull();
  });
});

describe("Phase 7 provider diagnostics", () => {
  it("appends authorization events in order without leaking secrets", async () => {
    const harness = harnessFor();
    await harness.provider.connect();
    const events = await harness.diagnostics.read();
    expect(validateProviderDiagnosticEvents(events)).toBe(true);
    expect(events.map((event) => event.code)).toEqual([
      "PHASE_PREPARING",
      "PHASE_AWAITING_APPROVAL",
      "PHASE_SUCCESS",
    ]);
    expect(events.every((event) => event.area === "auth")).toBe(true);
    expect(
      events.filter((event) => event.level === "error").map((e) => e.code),
    ).toEqual([]);

    const serialized = JSON.stringify(events);
    for (const secret of secretFixtures)
      expect(serialized).not.toContain(secret);
    expect(JSON.stringify(await harness.diagnostics.read())).not.toMatch(
      /clientSecret|accessToken|refreshToken|secretAccessKey|sessionToken/,
    );
  });

  it("caps stored diagnostics at fifty events", async () => {
    const harness = harnessFor();
    for (let index = 0; index < 60; index += 1) {
      await harness.diagnostics.append(
        createProviderDiagnosticEvent({
          at: now + index,
          providerId: "s3-config",
          area: "auth",
          level: "info",
          code: "PHASE_PREPARING",
          detail: { phase: "preparing", attempt: index },
        }),
      );
    }
    const events = await harness.diagnostics.read();
    expect(events).toHaveLength(MAX_PROVIDER_DIAGNOSTIC_EVENTS);
    expect(events[0]?.at).toBe(now + 10);
    expect(events.at(-1)?.at).toBe(now + 59);
    await harness.diagnostics.clear();
    expect(await harness.diagnostics.read()).toEqual([]);
  });

  it("self-heals corrupted stored diagnostics", async () => {
    const area = new MemoryArea();
    area.value["configuration.provider.diagnostics"] = [{ bogus: true }];
    const repository = new ChromeSessionProviderDiagnosticsRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    expect(await repository.read()).toEqual([]);
    expect(area.value).toEqual({});
  });

  it("drops detail keys outside the allowlist and truncates long details", () => {
    expect(
      buildProviderDiagnosticDetail({
        endpoint: "oidc:createToken",
        code: "STATUS_REJECTED",
        elapsedMs: 12,
        ...({ accessToken: "leaked" } as Record<string, string>),
      }),
    ).toBe("code=STATUS_REJECTED elapsedMs=12 endpoint=oidc:createToken");
    const event = createProviderDiagnosticEvent({
      at: now,
      providerId: "s3-config",
      area: "auth",
      level: "error",
      code: "STATUS_REJECTED",
      detail: { host: "x".repeat(400) },
    });
    expect(event.detail?.length).toBeLessThanOrEqual(200);
    expect(appendProviderDiagnosticEvent([], event)).toEqual([event]);
    expect(
      appendProviderDiagnosticEvent([], {
        at: now,
        providerId: "s3-config",
        area: "auth",
        level: "info",
        code: "not-a-code",
      }),
    ).toEqual([]);
  });
});
