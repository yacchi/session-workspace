import { describe, expect, it, vi } from "vitest";
import {
  type ProviderAuthRuntime,
  type ProviderCredentialsResult,
} from "../src/domain/configuration-provider";
import type { SignedInUser } from "../src/domain/identity-center-authorization";
import {
  exactS3ObjectUrl,
  type S3ProviderSettings,
} from "../src/domain/s3-configuration";
import { WebCryptoSigV4Gateway } from "../src/infrastructure/sigv4";
import type { OptionalHostPermissionGateway } from "../src/application/s3-host-permission";
import {
  S3ConfigurationProvider,
  type S3AuthorizationGateway,
  type S3FetchGateway,
} from "../src/application/s3-configuration-provider";

const now = Date.parse("2025-01-02T03:04:05.000Z");
const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
const etag = '"00000000000000000000000000000000"';

const user: SignedInUser = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: null,
  subject: "example-user",
  awsAccessAttributes: { team: "platform" },
};

const settings = (
  overrides: Partial<S3ProviderSettings> = {},
): S3ProviderSettings => ({
  schemaVersion: 1,
  providerId: "s3-config",
  region: "us-east-1",
  bucket: "example-config-bucket",
  key: "folder/a b/日本.ini",
  expectedETag: null,
  expectedVersionId: null,
  expectedSchema: null,
  ...overrides,
});

const authRuntime = (
  overrides: Partial<ProviderAuthRuntime> = {},
): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "s3-config",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now - 1_000,
  expiresAt: now + 60_000,
  ...overrides,
});

const temporaryCredentials = {
  accessKeyId: "SANITIZEDACCESS",
  secretAccessKey: "sanitized-secret-value",
  sessionToken: "sanitized-session-value",
  expiresAt: now + 60_000,
};

const makeAuthorization = (): S3AuthorizationGateway & {
  credentials: ReturnType<typeof vi.fn>;
} => ({
  credentials: vi.fn(
    async (): Promise<ProviderCredentialsResult> => ({
      kind: "credentials",
      credentials: temporaryCredentials,
    }),
  ),
  connect: vi.fn(async () => ({
    kind: "connected" as const,
    authRuntime: authRuntime(),
  })),
  disconnect: vi.fn(async () => undefined),
});

const allowedPermissions = (): OptionalHostPermissionGateway => ({
  contains: vi.fn(async () => true),
  request: vi.fn(async () => true),
});

const bytes = (value: string): Uint8Array => new TextEncoder().encode(value);

const response = (selected: S3ProviderSettings): Response => {
  const body = bytes(goodIni);
  return {
    status: 200,
    type: "cors",
    redirected: false,
    url: exactS3ObjectUrl(selected).href,
    headers: new Headers({
      "content-length": String(body.byteLength),
      "content-type": "text/plain; charset=utf-8",
      etag,
    }),
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(body);
        controller.close();
      },
    }),
  } as Response;
};

const setup = (
  options: {
    key?: string;
    resolvedKey?: string;
    keyIdentity?: () => Promise<SignedInUser | null>;
    fetchGateway?: S3FetchGateway;
    authRuntimeFor?: ProviderAuthRuntime | null;
    onAuthRejected?: (reason: string) => void;
  } = {},
) => {
  const authorization = makeAuthorization();
  const selected = settings(
    options.key === undefined ? {} : { key: options.key },
  );
  const resolvedKey = options.resolvedKey ?? selected.key;
  const keyIdentity = vi.fn(options.keyIdentity ?? (async () => user));
  const fetchGateway = vi.fn<S3FetchGateway>(
    options.fetchGateway ??
      (async () => response(settings({ key: resolvedKey }))),
  );
  const provider = new S3ConfigurationProvider(
    selected,
    authorization,
    allowedPermissions(),
    fetchGateway,
    () => now,
    new WebCryptoSigV4Gateway(),
    15_000,
    options.onAuthRejected,
    keyIdentity,
  );
  const runtime =
    options.authRuntimeFor === undefined
      ? authRuntime()
      : options.authRuntimeFor;
  return { provider, authorization, keyIdentity, fetchGateway, runtime };
};

describe("S3 key variables filled at fetch", () => {
  it("does not read the signed-in user for a literal key", async () => {
    const { provider, keyIdentity, fetchGateway, runtime } = setup();

    const result = await provider.fetchCandidate(runtime);

    expect(keyIdentity).toHaveBeenCalledTimes(0);
    expect(fetchGateway).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({
      kind: "candidate",
      candidate: {
        sourceIdentity: { key: "folder/a b/日本.ini" },
      },
    });
  });

  it("fills {sso_email} and signs and checks the resolved object", async () => {
    const key = "users/{sso_email}/config.ini";
    const resolvedKey = "users/user@example.com/config.ini";
    const resolvedUrl = exactS3ObjectUrl(settings({ key: resolvedKey })).href;
    const { provider, fetchGateway, runtime } = setup({
      key,
      resolvedKey,
    });

    const result = await provider.fetchCandidate(runtime);

    expect(fetchGateway).toHaveBeenCalledTimes(1);
    expect(String(fetchGateway.mock.calls[0][0]).startsWith(resolvedUrl)).toBe(
      true,
    );
    expect(result).toMatchObject({
      kind: "candidate",
      candidate: {
        sourceIdentity: { key: resolvedKey },
      },
    });
  });

  it("fills {sso_attr:<key>} and {sso_user_name} together", async () => {
    const key = "teams/{sso_attr:team}/{sso_user_name}.ini";
    const { provider, runtime } = setup({
      key,
      resolvedKey: "teams/platform/example-user.ini",
    });

    const result = await provider.fetchCandidate(runtime);

    expect(result).toMatchObject({
      kind: "candidate",
      candidate: {
        sourceIdentity: { key: "teams/platform/example-user.ini" },
      },
    });
  });

  it("fails with ENDPOINT_MISMATCH when the response is for the template key", async () => {
    const key = "users/{sso_email}/config.ini";
    const { provider, runtime } = setup({
      key,
      fetchGateway: async () => response(settings({ key })),
    });

    const result = await provider.fetchCandidate(runtime);

    expect(result).toEqual({ kind: "failed", code: "ENDPOINT_MISMATCH" });
  });

  it("fails with S3_KEY_VARIABLE_MISSING when there is no signed-in user", async () => {
    const onAuthRejected = vi.fn();
    const { provider, authorization, fetchGateway, runtime } = setup({
      key: "users/{sso_email}/config.ini",
      keyIdentity: async () => null,
      onAuthRejected,
    });

    const result = await provider.fetchCandidate(runtime);

    expect(result).toEqual({
      kind: "failed",
      code: "S3_KEY_VARIABLE_MISSING",
    });
    expect(authorization.credentials).toHaveBeenCalledTimes(0);
    expect(fetchGateway).toHaveBeenCalledTimes(0);
    expect(onAuthRejected).not.toHaveBeenCalled();
  });

  it("treats a throwing identity lookup as S3_KEY_VARIABLE_MISSING", async () => {
    const onAuthRejected = vi.fn();
    const { provider, authorization, fetchGateway, runtime } = setup({
      key: "users/{sso_email}/config.ini",
      keyIdentity: async () => {
        throw new Error("x");
      },
      onAuthRejected,
    });

    const result = await provider.fetchCandidate(runtime);

    expect(result).toEqual({
      kind: "failed",
      code: "S3_KEY_VARIABLE_MISSING",
    });
    expect(authorization.credentials).toHaveBeenCalledTimes(0);
    expect(fetchGateway).toHaveBeenCalledTimes(0);
    expect(onAuthRejected).not.toHaveBeenCalled();
  });

  it("fails with S3_KEY_VARIABLE_UNKNOWN for an unknown variable", async () => {
    const onAuthRejected = vi.fn();
    const { provider, authorization, fetchGateway, runtime } = setup({
      key: "users/{nope}/config.ini",
      onAuthRejected,
    });

    const result = await provider.fetchCandidate(runtime);

    expect(result).toEqual({
      kind: "failed",
      code: "S3_KEY_VARIABLE_UNKNOWN",
    });
    expect(authorization.credentials).toHaveBeenCalledTimes(0);
    expect(fetchGateway).toHaveBeenCalledTimes(0);
    expect(onAuthRejected).not.toHaveBeenCalled();
  });

  it("fails with S3_KEY_VARIABLE_INVALID for a value containing a slash", async () => {
    const onAuthRejected = vi.fn();
    const { provider, authorization, fetchGateway, runtime } = setup({
      key: "users/{sso_email}/config.ini",
      keyIdentity: async () => ({ ...user, email: "a/b@example.com" }),
      onAuthRejected,
    });

    const result = await provider.fetchCandidate(runtime);

    expect(result).toEqual({
      kind: "failed",
      code: "S3_KEY_VARIABLE_INVALID",
    });
    expect(authorization.credentials).toHaveBeenCalledTimes(0);
    expect(fetchGateway).toHaveBeenCalledTimes(0);
    expect(onAuthRejected).not.toHaveBeenCalled();
  });

  it("checks the auth runtime before reading the signed-in user", async () => {
    const onAuthRejected = vi.fn();
    const { provider, keyIdentity, runtime } = setup({
      key: "users/{sso_email}/config.ini",
      authRuntimeFor: null,
      onAuthRejected,
    });

    const result = await provider.fetchCandidate(runtime);

    expect(result).toEqual({ kind: "auth-failed" });
    expect(keyIdentity).toHaveBeenCalledTimes(0);
  });
});
