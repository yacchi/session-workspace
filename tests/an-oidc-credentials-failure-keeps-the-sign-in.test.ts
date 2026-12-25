import type { ResolvedFetchIdentity } from "../src/domain/identity-center-from-config";
import { describe, expect, it } from "vitest";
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
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterAuthorizationPorts,
} from "../src/application/identity-center-authorization-provider";
import { SplitProviderAuthRuntimeRepository } from "../src/infrastructure/provider-auth-runtime-repository";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";

const now = Date.parse("2025-01-02T03:04:05.000Z");
const accessToken = "sanitized-access-token";
const storedAccessToken = { accessToken, expiresAt: now + 60 * 60_000 };

const deployment: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: "https://sanitized-portal.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};

const connectedRuntime = (): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "s3-config",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now,
  expiresAt: now + 3_600 * 1_000 - IC_ACCESS_TOKEN_MARGIN_MS,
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

interface CredentialsScript {
  credentialsFailures?: Array<IdentityCenterTransportCode | null>;
}

class CredentialsTransport implements IdentityCenterProtocolTransport {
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
  private credentialCall = 0;
  private minted = 0;

  constructor(private readonly script: CredentialsScript = {}) {}

  async registerClient(
    request: RegisterClientRequest,
  ): Promise<IdentityCenterTransportResult<RegisterClientResponse>> {
    void request;
    throw new Error("credentials() must never re-register the client.");
  }

  async createToken(
    request: AuthorizationCodeTokenRequest,
  ): Promise<IdentityCenterTransportResult<CreateTokenResponse>> {
    void request;
    throw new Error("credentials() must never redeem an authorization code.");
  }

  async getRoleCredentials(
    request: GetRoleCredentialsRequest,
  ): Promise<IdentityCenterTransportResult<GetRoleCredentialsResponse>> {
    this.credentialRequests.push({ ...request });
    const failure = this.script.credentialsFailures?.[this.credentialCall];
    this.credentialCall += 1;
    if (failure) return { ok: false, code: failure };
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

interface Harness {
  identityCenter: IdentityCenterAuthorizationProvider;
  auth: SplitProviderAuthRuntimeRepository;
  session: MemoryArea;
  local: MemoryArea;
  transport: CredentialsTransport;
  events: ProviderDiagnosticEvent[];
}

const credentialsAuthorizationPorts = (): IdentityCenterAuthorizationPorts => ({
  clients: {
    readClient: async () => {
      throw new Error(
        "credentials() must never read/write the client registration.",
      );
    },
    writeClient: async () => {
      throw new Error(
        "credentials() must never read/write the client registration.",
      );
    },
    clearClient: async () => undefined,
  },
  pending: {
    begin: async () => {
      throw new Error("credentials() must never start or deliver a sign-in.");
    },
    deliver: async () => {
      throw new Error("credentials() must never start or deliver a sign-in.");
    },
    abandon: async () => undefined,
    sweep: async () => {
      throw new Error("credentials() must never start or deliver a sign-in.");
    },
  },
  redirect: {
    ensure: async () => {
      throw new Error("credentials() must never arm the redirect.");
    },
  },
});

const harnessFor = async (
  options: {
    script?: CredentialsScript;
    identity?: "none" | "assigned";
    fetchIdentity?: () => Promise<ResolvedFetchIdentity | null>;
    deployment?: Partial<AwsCredentialDeployment>;
  } = {},
): Promise<Harness> => {
  const session = new MemoryArea();
  const local = new MemoryArea();
  const events: ProviderDiagnosticEvent[] = [];
  const auth = new SplitProviderAuthRuntimeRepository(session, local);
  await auth.write(connectedRuntime());
  await auth.writeAccessToken(storedAccessToken);
  const transport = new CredentialsTransport(options.script);
  const identityCenter = new IdentityCenterAuthorizationProvider(
    "s3-config",
    { ...deployment, ...options.deployment } as AwsCredentialDeployment,
    { openApproval: async () => true },
    transport,
    auth,
    {
      async append(event) {
        events.push(event);
      },
    },
    credentialsAuthorizationPorts(),
    options.fetchIdentity ??
      (async () =>
        options.identity === "none"
          ? null
          : {
              accountId: "000000000000",
              roleName: "SanitizedRole",
              patternIndex: 0,
            }),
    () => now,
  );
  return { identityCenter, auth, session, local, transport, events };
};

describe("What a failed fetch identity leaves behind", () => {
  const untouched = async (harness: Harness) => {
    expect(await harness.auth.read()).toEqual(connectedRuntime());
    expect(await harness.auth.readAccessToken()).toEqual(storedAccessToken);
    expect(await harness.auth.readLastFailure()).toBeNull();
    expect(harness.identityCenter.status().phase).not.toBe("failure");
  };

  it.each([
    "ACCESS_DENIED",
    "PROVIDER_UNAVAILABLE",
    "STATUS_REJECTED",
  ] as const)(
    "keeps the authorization when GetRoleCredentials answers %s",
    async (code) => {
      const harness = await harnessFor({
        script: { credentialsFailures: [code] },
      });

      expect(await harness.identityCenter.credentials()).toEqual({
        kind: code === "ACCESS_DENIED" ? "denied" : "retryable",
        code,
      });
      expect(harness.transport.credentialRequests).toHaveLength(1);
      expect(harness.transport.credentialRequests[0]?.accessToken).toBe(
        accessToken,
      );
      await untouched(harness);
      expect(harness.events.map((event) => event.code)).toContain(
        "CREDENTIALS_FAILED",
      );
    },
  );

  it("answers a deployment that does not validate with a coded failure and keeps the authorization", async () => {
    const harness = await harnessFor({ deployment: { oidcRegion: "NOPE" } });

    expect(await harness.identityCenter.credentials()).toEqual({
      kind: "denied",
      code: "AUTH_PROTOCOL_REJECTED",
    });
    expect(harness.transport.credentialRequests).toHaveLength(0);
    await untouched(harness);
  });

  it("keeps the authorization when the fetch identity cannot be resolved", async () => {
    const harness = await harnessFor({ identity: "none" });

    expect(await harness.identityCenter.credentials()).toEqual({
      kind: "none",
    });
    await untouched(harness);
    expect(harness.transport.credentialRequests).toHaveLength(0);
  });

  it("names the pattern of the permission set whose credentials it returns", async () => {
    const answers = [
      { accountId: "111122223333", roleName: "UserExample", patternIndex: 0 },
      { accountId: "111122223333", roleName: "GroupA", patternIndex: 1 },
    ];
    let asked = 0;
    const harness = await harnessFor({
      fetchIdentity: async () => answers[Math.min(asked++, 1)] ?? null,
    });

    const result = await harness.identityCenter.credentials();
    const issued = harness.transport.credentialRequests[0]?.roleName;
    expect(result).toMatchObject({
      kind: "credentials",
      patternIndex: answers.find((answer) => answer.roleName === issued)
        ?.patternIndex,
    });
    expect(issued).toBe("GroupA");
  });
});
