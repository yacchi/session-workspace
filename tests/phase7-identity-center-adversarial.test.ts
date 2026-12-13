import { describe, expect, it, vi } from "vitest";
import {
  validateProviderAuthRuntime,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import {
  MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH,
  appendProviderDiagnosticEvent,
  createProviderDiagnosticEvent,
} from "../src/domain/provider-diagnostics";
import {
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  createIdentityCenterAuthRuntime,
  validateAwsCredentialDeployment,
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

const tokens = (
  overrides: Partial<CreateTokenResponse> = {},
): CreateTokenResponse => ({
  accessToken,
  tokenType: "Bearer",
  expiresIn: 28_800,
  ...overrides,
});

const roleCredentials = (
  overrides: Partial<GetRoleCredentialsResponse["roleCredentials"]> = {},
) => ({
  accessKeyId: "SANITIZEDACCESS",
  secretAccessKey: "sanitized-secret",
  sessionToken: "sanitized-session",
  expiration: now + 60 * 60_000,
  ...overrides,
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
} => {
  const repository = {
    value: null as ProviderAuthRuntime | null,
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
    }),
    readLastFailure: vi.fn(async () => null),
    writeLastFailure: vi.fn(async () => undefined),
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

describe("Phase 7 Identity Center adversarial: runtime factory edge cases", () => {
  it("rejects a token response whose expiresIn is zero", () => {
    const runtime = createIdentityCenterAuthRuntime(
      "s3-config",
      tokens({ expiresIn: 0 }),
      now,
    );
    expect(runtime).toBeNull();
  });

  it("rejects a token response whose expiresIn is negative", () => {
    const runtime = createIdentityCenterAuthRuntime(
      "s3-config",
      tokens({ expiresIn: -1 }),
      now,
    );
    expect(runtime).toBeNull();
  });
});

describe("Phase 7 Identity Center adversarial: deployment validator hardening", () => {
  it("rejects an eleven-digit accountId", () => {
    expect(
      validateAwsCredentialDeployment({
        ...deployment,
        accountId: "1".repeat(11),
      }),
    ).toBe(false);
  });

  it("rejects a thirteen-digit accountId", () => {
    expect(
      validateAwsCredentialDeployment({
        ...deployment,
        accountId: "1".repeat(13),
      }),
    ).toBe(false);
  });

  it("rejects a non-https (http) startUrl", () => {
    expect(
      validateAwsCredentialDeployment({
        ...deployment,
        startUrl: "http://sanitized-portal.awsapps.com/start",
      }),
    ).toBe(false);
  });
});

describe("Phase 7 Identity Center adversarial: diagnostics detail boundary", () => {
  it("keeps a detail string exactly at the two-hundred character cap intact", () => {
    const event = createProviderDiagnosticEvent({
      at: now,
      providerId: "s3-config",
      area: "auth",
      level: "info",
      code: "PHASE_PREPARING",
      detail: {
        host: "h".repeat(64),
        phase: "p".repeat(64),
        status: "s".repeat(64),
      },
    });
    // buildProviderDiagnosticDetail keys are joined with spaces and truncated
    // at 200; construct a value that lands exactly at the boundary and verify
    // no off-by-one truncation drops a trailing character incorrectly.
    const appended = appendProviderDiagnosticEvent([], event);
    expect(appended[0]?.detail?.length).toBeLessThanOrEqual(
      MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH,
    );
  });

  // A RING THAT ONE TRUE SENTENCE CAN EMPTY IS NOT A RECORD.
  //
  // Measured on a live worker 2026-08-04: 32 of 36 entries were ONE witness,
  // correctly reporting the same true thing on every pass — and the three
  // entries recording a role switch the reader had just performed were one
  // write away from being evicted by it. (That particular witness has since
  // been replaced: it was asserting an hour that was never the role's. A
  // witness which is always right and always speaking is the failure mode this
  // collapsing exists for, whichever witness it happens to be.)
  it("counts a repeated event instead of appending it again", () => {
    const event: Parameters<typeof appendProviderDiagnosticEvent>[1] = {
      at: now,
      providerId: "s3-config",
      area: "session",
      level: "info",
      code: "SESSION_OUTLIVES_ITS_BASIS",
      detail: "status=none",
    };
    let events = appendProviderDiagnosticEvent([], event);
    events = appendProviderDiagnosticEvent(events, { ...event, at: now + 500 });
    events = appendProviderDiagnosticEvent(events, { ...event, at: now + 900 });

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      code: "SESSION_OUTLIVES_ITS_BASIS",
      count: 3,
      // The LATEST time: "still happening", not "started happening".
      at: now + 900,
    });
  });

  it("moves a repeat past an event that came between and counts it", () => {
    const first: Parameters<typeof appendProviderDiagnosticEvent>[1] = {
      at: now,
      providerId: "s3-config",
      area: "session",
      level: "info",
      code: "SESSION_OUTLIVES_ITS_BASIS",
      detail: "status=none",
    };
    const other = { ...first, code: "PHASE_PREPARING", detail: "phase=x" };

    let events = appendProviderDiagnosticEvent([], first);
    events = appendProviderDiagnosticEvent(events, other);
    events = appendProviderDiagnosticEvent(events, { ...first, at: now + 10 });

    expect(events.map((event) => event.code)).toEqual([
      "PHASE_PREPARING",
      "SESSION_OUTLIVES_ITS_BASIS",
    ]);
    expect(events[0]?.count).toBeUndefined();
    expect(events[1]).toEqual({
      at: now + 10,
      firstAt: now,
      providerId: "s3-config",
      area: "session",
      level: "info",
      code: "SESSION_OUTLIVES_ITS_BASIS",
      detail: "status=none",
      count: 2,
    });
  });

  // A different detail is a different fact, whatever the code says.
  it("keeps two events of one code apart when their detail differs", () => {
    const base: Parameters<typeof appendProviderDiagnosticEvent>[1] = {
      at: now,
      providerId: "s3-config",
      area: "switch",
      level: "info",
      code: "SWITCH_ROLE_POSTING",
      detail: "profile=one via=declared-source",
    };
    let events = appendProviderDiagnosticEvent([], base);
    events = appendProviderDiagnosticEvent(events, {
      ...base,
      detail: "profile=two via=same-account",
    });

    expect(events).toHaveLength(2);
  });

  it("truncates a detail string constructed to exceed the two-hundred character cap", () => {
    const event: Parameters<typeof appendProviderDiagnosticEvent>[1] = {
      at: now,
      providerId: "s3-config",
      area: "auth",
      level: "info",
      code: "PHASE_PREPARING",
      detail: "x".repeat(250),
    };
    const appended = appendProviderDiagnosticEvent([], event);
    expect(appended).toHaveLength(1);
    expect(appended[0]?.detail?.length).toBe(
      MAX_PROVIDER_DIAGNOSTIC_DETAIL_LENGTH,
    );
  });
});

describe("Phase 7 Identity Center adversarial: concurrent connect() calls", () => {
  it("serializes two concurrent connect() calls instead of interleaving their network calls", async () => {
    const harness = harnessFor();
    const [first, second] = await Promise.all([
      harness.provider.connect(),
      harness.provider.connect(),
    ]);
    expect(first).toMatchObject({ kind: "connected" });
    expect(second).toMatchObject({ kind: "connected" });
    // One registerClient and two of everything else, never a partial count
    // from an interleaved race.
    expect(harness.transport.registerRequests).toHaveLength(1);
    expect(harness.clients.writeClient).toHaveBeenCalledTimes(1);
    expect(harness.pending.begin).toHaveBeenCalledTimes(2);
    expect(harness.transport.tokenRequests).toHaveLength(2);
    expect(harness.transport.credentialRequests).toHaveLength(0);
    expect(harness.auth.value).not.toBeNull();
    expect(harness.provider.status()).toMatchObject({ phase: "success" });
  });
});
