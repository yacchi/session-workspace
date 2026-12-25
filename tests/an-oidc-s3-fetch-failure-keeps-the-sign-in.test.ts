import { describe, expect, it } from "vitest";
import {
  deriveProviderAuthState,
  validateProviderAuthRuntime,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import {
  IC_ACCESS_TOKEN_MARGIN_MS,
  type AwsCredentialDeployment,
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
} from "../src/domain/identity-center-authorization";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterAuthorizationPorts,
} from "../src/application/identity-center-authorization-provider";
import {
  S3ConfigurationProvider,
  type S3FetchGateway,
} from "../src/application/s3-configuration-provider";
import { exactS3ObjectUrl } from "../src/domain/s3-configuration";
import type { S3ProviderSettings } from "../src/domain/s3-configuration";
import { WebCryptoSigV4Gateway } from "../src/infrastructure/sigv4";
import type { OptionalHostPermissionGateway } from "../src/application/s3-host-permission";
import { SplitProviderAuthRuntimeRepository } from "../src/infrastructure/provider-auth-runtime-repository";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import { ConfigurationProviderCoordinator } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import { singleProviderAuthRuntimeStore } from "../src/infrastructure/provider-auth-runtime-repository";
import { validateProviderExtensionAction } from "../src/shared/provider-messages";
import { passThroughScript } from "./pass-through-script";

type LiteralS3Settings = S3ProviderSettings & { key: string };

const now = Date.parse("2025-01-02T03:04:05.000Z");
const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
const etag = '"00000000000000000000000000000000"';
const liveAccessToken = {
  accessToken: "sanitized-access-token",
  expiresAt: now + 60 * 60_000,
};

const deployment: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: "https://sanitized-portal.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};

const s3Settings: LiteralS3Settings = {
  schemaVersion: 1,
  providerId: "s3-config",
  region: "us-east-1",
  bucket: "sanitized-config-bucket",
  key: "config/aesr.ini",
  expectedETag: null,
  expectedVersionId: null,
  expectedSchema: null,
};

const runtimeOf = (value: unknown): ProviderAuthRuntime | null => {
  if (value === null) {
    return null;
  }
  if (!validateProviderAuthRuntime(value)) {
    throw new Error("expected a full provider auth runtime");
  }
  return value;
};

const connectedRuntime = (
  overrides: Partial<ProviderAuthRuntime> = {},
): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "s3-config",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now,
  expiresAt: now + 60 * 60_000 - IC_ACCESS_TOKEN_MARGIN_MS,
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

interface TransportScript {
  credentialsFailure?: IdentityCenterTransportCode;
}

class ScriptedTransport implements IdentityCenterProtocolTransport {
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

  readonly credentialRequests: GetRoleCredentialsRequest[] = [];
  private minted = 0;

  constructor(private readonly script: TransportScript = {}) {}

  async registerClient(
    request: RegisterClientRequest,
  ): Promise<IdentityCenterTransportResult<RegisterClientResponse>> {
    void request;
    throw new Error("A fetch must never re-register the client.");
  }

  async createToken(
    request: AuthorizationCodeTokenRequest,
  ): Promise<IdentityCenterTransportResult<CreateTokenResponse>> {
    void request;
    throw new Error("A fetch must never redeem an authorization code.");
  }

  async getRoleCredentials(
    request: GetRoleCredentialsRequest,
  ): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>> {
    this.credentialRequests.push({ ...request });
    if (this.script.credentialsFailure)
      return { ok: false, code: this.script.credentialsFailure };
    this.minted += 1;
    return {
      ok: true,
      value: {
        roleCredentials: {
          accessKeyId: `SANITIZEDACCESS${this.minted + 1}`,
          secretAccessKey: `sanitized-secret-${this.minted + 1}`,
          sessionToken: `sanitized-session-${this.minted + 1}`,
          expiration: now + 60 * 60_000,
        },
      },
    };
  }
}

const permissions = (): OptionalHostPermissionGateway => ({
  contains: async () => true,
  request: async () => true,
});

const bytes = (value: string): Uint8Array => new TextEncoder().encode(value);

const s3Response = (status = 200): Response =>
  ({
    status,
    type: "cors",
    redirected: false,
    url: exactS3ObjectUrl(s3Settings).href,
    headers: new Headers({
      "content-length": String(bytes(goodIni).byteLength),
      "content-type": "text/plain; charset=utf-8",
      etag,
    }),
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes(goodIni));
        controller.close();
      },
    }),
  }) as Response;

interface Harness {
  identityCenter: IdentityCenterAuthorizationProvider;
  s3: S3ConfigurationProvider;
  auth: SplitProviderAuthRuntimeRepository;
  session: MemoryArea;
  local: MemoryArea;
  transport: ScriptedTransport;
  events: ProviderDiagnosticEvent[];
  signedWith: string[];
}

const refusingAuthorizationPorts = (): IdentityCenterAuthorizationPorts => ({
  clients: {
    readClient: async () => {
      throw new Error("A fetch must never read/write the client registration.");
    },
    writeClient: async () => {
      throw new Error("A fetch must never read/write the client registration.");
    },
    clearClient: async () => undefined,
  },
  pending: {
    begin: async () => {
      throw new Error("A fetch must never start or deliver a sign-in.");
    },
    deliver: async () => {
      throw new Error("A fetch must never start or deliver a sign-in.");
    },
    abandon: async () => undefined,
    sweep: async () => {
      throw new Error("A fetch must never start or deliver a sign-in.");
    },
  },
  redirect: {
    ensure: async () => {
      throw new Error("A fetch must never arm the redirect.");
    },
  },
});

const harnessFor = async (
  options: {
    script?: TransportScript;
    runtime?: ProviderAuthRuntime;
    restart?: "browser" | "worker";
    identity?: "none";
    s3Status?: number;
  } = {},
): Promise<Harness> => {
  const session = new MemoryArea();
  const local = new MemoryArea();
  const events: ProviderDiagnosticEvent[] = [];
  const seed = new SplitProviderAuthRuntimeRepository(
    options.restart === "browser" ? new MemoryArea() : session,
    local,
  );
  await seed.write(options.runtime ?? connectedRuntime());
  await seed.writeAccessToken(liveAccessToken);
  const auth = new SplitProviderAuthRuntimeRepository(session, local);
  const transport = new ScriptedTransport(options.script);
  const identityCenter = new IdentityCenterAuthorizationProvider(
    "s3-config",
    deployment,
    { openApproval: async () => true },
    transport,
    auth,
    {
      async append(event) {
        events.push(event);
      },
    },
    refusingAuthorizationPorts(),
    async () =>
      options.identity === "none"
        ? null
        : {
            accountId: "000000000000",
            roleName: "SanitizedRole",
            patternIndex: 0,
          },
    () => now,
  );
  const signedWith: string[] = [];
  const fetchGateway: S3FetchGateway = (input, init) => {
    void input;
    const headers = (init?.headers ?? {}) as Record<string, string>;
    signedWith.push(headers["x-amz-security-token"] ?? "");
    return Promise.resolve(s3Response(options.s3Status));
  };
  const s3 = new S3ConfigurationProvider(
    s3Settings,
    identityCenter,
    permissions(),
    fetchGateway,
    () => now,
    new WebCryptoSigV4Gateway(),
    15_000,
  );
  return {
    identityCenter,
    s3,
    auth,
    session,
    local,
    transport,
    events,
    signedWith,
  };
};

describe("the OIDC sign-in after a browser restart", () => {
  it("asks for a new sign-in after a browser restart, because nothing was kept", async () => {
    const harness = await harnessFor({ restart: "browser" });

    const stored = await harness.auth.read();
    const token = await harness.identityCenter.accessToken();

    expect(stored).toBeNull();
    expect(deriveProviderAuthState(stored, now, "s3-config")).toBe(
      "not-connected",
    );
    expect(token).toEqual({ ok: false, code: "AUTHORIZATION_EXPIRED" });
    expect(harness.transport.credentialRequests).toEqual([]);
    expect(JSON.stringify(harness.local.value)).not.toContain(
      liveAccessToken.accessToken,
    );
  });
});

describe("the access token, when the S3 credentials cannot be minted", () => {
  it("is handed out anyway, because it is what was asked for", async () => {
    const harness = await harnessFor({
      restart: "worker",
      script: { credentialsFailure: "PROVIDER_UNAVAILABLE" },
    });

    const token = await harness.identityCenter.accessToken();

    expect(token).toEqual({
      ok: true,
      accessToken: liveAccessToken.accessToken,
      region: deployment.oidcRegion,
      startUrl: deployment.startUrl,
    });
    expect(harness.transport.credentialRequests).toHaveLength(0);
  });
});

describe("an S3-only connection whose fetch identity does not answer", () => {
  const coordinatorFor = (
    providers: ConstructorParameters<
      typeof ConfigurationProviderCoordinator
    >[0],
    harness: Harness,
  ): ConfigurationProviderCoordinator => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: { runtime: { id: "test-extension" } },
    });
    let active: ActiveConfiguration | null = null;
    const configuration = new ConfigurationService({
      read: async () => (active ? structuredClone(active) : null),
      write: async (value) => {
        active = structuredClone(value);
      },
    });
    return new ConfigurationProviderCoordinator(
      providers,
      configuration,
      {
        read: async () => ({
          schemaVersion: 1 as const,
          selectedProviderId: "s3-config",
        }),
        write: async () => undefined,
      },
      singleProviderAuthRuntimeStore(harness.auth),
      () => now,
      undefined,
      passThroughScript(),
    );
  };

  const trustedAction = (
    type: "FETCH_CONFIGURATION_PROVIDER" | "CONNECT_CONFIGURATION_PROVIDER",
  ) => {
    const trusted = validateProviderExtensionAction(
      {
        protocolVersion: 1,
        requestId: "action-1",
        type,
        payload: { providerId: "s3-config" },
      },
      {
        id: "test-extension",
        url: "chrome-extension://test-extension/popup.html",
      },
    );
    if (!trusted) throw new Error("Expected trusted provider action");
    return trusted;
  };

  const fetchThroughCoordinator = async (
    harness: Harness,
  ): Promise<{ ok: boolean }> =>
    coordinatorFor([harness.s3], harness).fetchAndActivate(
      trustedAction("FETCH_CONFIGURATION_PROVIDER"),
    );

  it.each([
    { kind: "failed", code: "ACCESS_DENIED" },
    { kind: "auth-failed" },
    { kind: "cancelled" },
  ] as const)(
    "keeps the authorization that was valid when a new sign-in ends as %j",
    async (outcome) => {
      const harness = await harnessFor();
      const before = await harness.auth.read();
      const failing = {
        providerId: "s3-config",
        connect: async () => outcome,
        fetchCandidate: async () => ({ kind: "empty" as const }),
        disconnect: async () => undefined,
      };
      Object.defineProperty(globalThis, "chrome", {
        configurable: true,
        value: { runtime: { id: "test-extension" } },
      });

      await coordinatorFor([failing], harness).connect(
        trustedAction("CONNECT_CONFIGURATION_PROVIDER"),
      );

      expect(await harness.auth.read()).toEqual(before);
    },
  );

  it.each([
    ["is denied", { script: { credentialsFailure: "ACCESS_DENIED" } }, 1],
    ["cannot be resolved", { identity: "none" }, 0],
  ] as const)(
    "keeps the authorization when the identity %s",
    async (_, options, asked) => {
      const harness = await harnessFor(
        options as Parameters<typeof harnessFor>[0],
      );
      const before = runtimeOf(await harness.auth.read());

      const result = await fetchThroughCoordinator(harness);

      expect(result.ok).toBe(false);
      expect(harness.signedWith).toEqual([]);
      expect(harness.transport.credentialRequests).toHaveLength(asked);
      const kept = runtimeOf(await harness.auth.read());
      expect(kept).not.toBeNull();
      expect(kept).toEqual(before);
      expect(await harness.auth.readAccessToken()).toEqual(liveAccessToken);
      expect(await harness.auth.readLastFailure()).toBeNull();
    },
  );

  it.each([401, 403])(
    "keeps the authorization when the bucket answers %i to the fetch",
    async (s3Status) => {
      const harness = await harnessFor({ s3Status });
      const before = runtimeOf(await harness.auth.read());

      const result = await fetchThroughCoordinator(harness);

      expect(result.ok).toBe(false);
      expect(harness.signedWith).toHaveLength(1);
      const kept = runtimeOf(await harness.auth.read());
      expect(kept).not.toBeNull();
      expect(kept).toEqual(before);
      expect(await harness.auth.readAccessToken()).toEqual(liveAccessToken);
    },
  );
});
