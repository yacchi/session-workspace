import { readFileSync } from "node:fs";
import { passThroughScript } from "./pass-through-script";
import { describe, expect, it, vi } from "vitest";
import {
  sha256Hex,
  type ProviderAuthRuntime,
  type ProviderCredentialsResult,
  type ProviderConnectResult,
} from "../src/domain/configuration-provider";
import {
  MAX_S3_SOURCE_BYTES,
  canonicalS3Path,
  exactS3ObjectUrl,
  requiredProviderPermissionOrigins,
  validateS3ProviderSettings,
  type S3ProviderSettings,
} from "../src/domain/s3-configuration";
import { signS3Get, WebCryptoSigV4Gateway } from "../src/infrastructure/sigv4";
import {
  requestExactS3ProviderPermissions,
  type OptionalHostPermissionGateway,
} from "../src/application/s3-host-permission";
import {
  S3ConfigurationProvider,
  type S3AuthorizationGateway,
  type S3FetchGateway,
} from "../src/application/s3-configuration-provider";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ConfigurationProviderCoordinator } from "../src/application/configuration-provider-coordinator";
import type { ProviderBootstrapRepository } from "../src/infrastructure/provider-bootstrap-repository";
import {
  singleProviderAuthRuntimeStore,
  type ProviderAuthRuntimeRepository,
} from "../src/infrastructure/provider-auth-runtime-repository";
import {
  validateProviderExtensionAction,
  type ProviderActionType,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";

type LiteralS3Settings = S3ProviderSettings & { key: string };

const now = Date.parse("2025-01-02T03:04:05.000Z");
const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
const etag = '"00000000000000000000000000000000"';
const settings = (
  overrides: Partial<LiteralS3Settings> = {},
): LiteralS3Settings => ({
  schemaVersion: 1,
  providerId: "s3-config",
  region: "us-east-1",
  bucket: "sanitized-config-bucket",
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

const authorization: S3AuthorizationGateway = {
  credentials: vi.fn(
    async (): Promise<ProviderCredentialsResult> => ({
      kind: "credentials",
      patternIndex: 0,
      credentials: temporaryCredentials,
    }),
  ),
  connect: vi.fn(
    async (): Promise<ProviderConnectResult> => ({
      kind: "connected",
      authRuntime: authRuntime(),
    }),
  ),
  disconnect: vi.fn(async () => undefined),
};

const permissions = (
  allowed = true,
): OptionalHostPermissionGateway & {
  requested: string[][];
  checked: string[][];
} => {
  const result = {
    requested: [] as string[][],
    checked: [] as string[][],
    contains: vi.fn(async (origins: string[]) => {
      result.checked.push([...origins]);
      return allowed;
    }),
    request: vi.fn(async (origins: string[]) => {
      result.requested.push([...origins]);
      return allowed;
    }),
  };
  return result;
};

const bytes = (value: string): Uint8Array => new TextEncoder().encode(value);

const response = (
  options: {
    settings?: LiteralS3Settings;
    status?: number;
    type?: ResponseType;
    redirected?: boolean;
    url?: string;
    body?: Uint8Array[];
    headers?: Record<string, string>;
  } = {},
): Response => {
  const selected = options.settings ?? settings();
  const body = options.body ?? [bytes(goodIni)];
  const length = body.reduce((total, chunk) => total + chunk.byteLength, 0);
  return {
    status: options.status ?? 200,
    type: options.type ?? "cors",
    redirected: options.redirected ?? false,
    url: options.url ?? exactS3ObjectUrl(selected).href,
    headers: new Headers({
      "content-length": String(length),
      "content-type": "text/plain; charset=utf-8",
      etag,
      ...options.headers,
    }),
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of body) controller.enqueue(chunk);
        controller.close();
      },
    }),
  } as Response;
};

const provider = (
  fetchGateway: S3FetchGateway,
  selected = settings(),
  permissionGateway = permissions(),
  timeoutMs = 15_000,
) =>
  new S3ConfigurationProvider(
    selected,
    authorization,
    permissionGateway,
    fetchGateway,
    () => now,
    new WebCryptoSigV4Gateway(),
    timeoutMs,
  );

const installChrome = () => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "test-extension" } },
  });
};

const action = (
  type: ProviderActionType,
  providerId = "s3-config",
): TrustedProviderExtensionAction => {
  installChrome();
  const value = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: `${type.toLowerCase()}-1`,
      type,
      payload: { providerId },
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/popup.html",
    },
  );
  if (!value) throw new Error("Expected trusted provider action");
  return value;
};

describe("Phase 6 Unit S exact S3 inputs and SigV4", () => {
  it("validates commercial exact locations and canonically encodes the one object key", () => {
    const value = settings({
      expectedVersionId: "version/1+safe",
      expectedETag: etag,
      expectedSchema: "arw-ready-ini-v1",
    });
    expect(validateS3ProviderSettings(value)).toBe(true);
    expect(canonicalS3Path(value.key)).toBe(
      "/folder/a%20b/%E6%97%A5%E6%9C%AC.ini",
    );
    expect(exactS3ObjectUrl(value).href).toBe(
      "https://sanitized-config-bucket.s3.us-east-1.amazonaws.com/folder/a%20b/%E6%97%A5%E6%9C%AC.ini?versionId=version%2F1%2Bsafe",
    );
    for (const invalid of [
      settings({ region: "us-gov-west-1" }),
      settings({ region: "us-iso-east-1" }),
      settings({ region: "cn-north-1" }),
      settings({ bucket: "127.0.0.1" }),
      settings({ bucket: "UPPERCASE" }),
      settings({ key: "" }),
      settings({ key: "*" }),
      settings({ key: "prefix?" }),
      settings({ key: "folder/../other.ini" }),
      settings({ expectedETag: '"not-an-etag"' }),
      settings({ expectedVersionId: "../*" }),
      settings({ expectedSchema: "bad schema" }),
      { ...settings(), authOrigins: [] },
    ])
      expect(validateS3ProviderSettings(invalid)).toBe(false);
  });

  it("matches a canonical sanitized SigV4 GET fixture including the session token", async () => {
    const selected = settings({
      expectedVersionId: "version/1+safe",
      expectedETag: etag,
    });
    const signed = await signS3Get(
      {
        url: exactS3ObjectUrl(selected),
        region: selected.region,
        credentials: temporaryCredentials,
        now: new Date(now),
        ifNoneMatch: etag,
      },
      new WebCryptoSigV4Gateway(),
    );
    expect(signed.canonicalRequest).toBe(
      [
        "GET",
        "/folder/a%20b/%E6%97%A5%E6%9C%AC.ini",
        "versionId=version%2F1%2Bsafe",
        "host:sanitized-config-bucket.s3.us-east-1.amazonaws.com",
        `if-none-match:${etag}`,
        "x-amz-content-sha256:e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
        "x-amz-date:20250102T030405Z",
        "x-amz-security-token:sanitized-session-value",
        "",
        "host;if-none-match;x-amz-content-sha256;x-amz-date;x-amz-security-token",
        "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
      ].join("\n"),
    );
    expect(signed.headers).toMatchObject({
      "if-none-match": etag,
      "x-amz-security-token": "sanitized-session-value",
      "x-amz-date": "20250102T030405Z",
    });
    expect(signed.headers.authorization).toBe(
      "AWS4-HMAC-SHA256 Credential=SANITIZEDACCESS/20250102/us-east-1/s3/aws4_request, " +
        "SignedHeaders=host;if-none-match;x-amz-content-sha256;x-amz-date;x-amz-security-token, " +
        "Signature=85a6c1dc34e6245105d76bc5465f71a30a844e5a2a30f3602bf10c4dfcb51d3d",
    );
  });

  it("requests only the exact S3 origin from a trusted gesture", async () => {
    const gateway = permissions();
    const selected = settings();
    await expect(
      requestExactS3ProviderPermissions(
        selected,
        action("CONNECT_CONFIGURATION_PROVIDER"),
        true,
        gateway,
      ),
    ).resolves.toEqual({
      ok: true,
      origins: ["https://sanitized-config-bucket.s3.us-east-1.amazonaws.com/*"],
    });
    expect(gateway.requested).toEqual([]);
    expect(gateway.checked).toEqual(
      requiredProviderPermissionOrigins(selected).map((origin) => [origin]),
    );
    await expect(
      requestExactS3ProviderPermissions(
        selected,
        action("CONNECT_CONFIGURATION_PROVIDER"),
        false,
        gateway,
      ),
    ).resolves.toEqual({ ok: false, code: "ACTION_REJECTED" });
    expect(gateway.requested).toHaveLength(0);
    await expect(
      requestExactS3ProviderPermissions(
        selected,
        action("CONNECT_CONFIGURATION_PROVIDER"),
        true,
        permissions(false),
      ),
    ).resolves.toEqual({ ok: false, code: "PERMISSION_DENIED" });
  });
});

describe("Phase 6 Unit S exact GetObject acquisition", () => {
  it("performs exactly one credential-omitting GET and returns a digested candidate", async () => {
    const selected = settings();
    const fetchGateway = vi.fn<S3FetchGateway>(async () =>
      response({
        settings: selected,
        headers: {
          "x-amz-version-id": "safe-version-1",
          "x-amz-meta-arw-schema": "arw-ready-ini-v1",
        },
      }),
    );
    const result = await provider(fetchGateway, selected).fetchCandidate(
      authRuntime(),
    );
    expect(result).toMatchObject({
      kind: "candidate",
      candidate: {
        providerId: "s3-config",
        sourceText: goodIni,
        digestSha256: await sha256Hex(goodIni),
        providerRevision: "version:safe-version-1",
      },
    });
    expect(fetchGateway).toHaveBeenCalledTimes(1);
    const [url, init] = fetchGateway.mock.calls[0]!;
    expect(url).toBe(exactS3ObjectUrl(selected).href);
    expect(init).toMatchObject({
      method: "GET",
      body: null,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
    const headers = init?.headers as Record<string, string>;
    expect(headers.authorization).toContain("SANITIZEDACCESS");
    expect(headers["x-amz-security-token"]).toBe("sanitized-session-value");
    expect(Object.keys(headers)).not.toContain("cookie");
    expect(JSON.stringify(result)).not.toMatch(
      /SANITIZEDACCESS|sanitized-secret-value|sanitized-session-value/,
    );
  });

  it("treats an exact 304 response as empty/not-modified", async () => {
    const selected = settings({ expectedETag: etag });
    const fetchGateway = vi.fn<S3FetchGateway>(async () =>
      response({
        settings: selected,
        status: 304,
        body: [],
        headers: { "content-length": "0" },
      }),
    );
    await expect(
      provider(fetchGateway, selected).fetchCandidate(authRuntime()),
    ).resolves.toEqual({ kind: "empty" });
    const headers = fetchGateway.mock.calls[0]?.[1]?.headers as Record<
      string,
      string
    >;
    expect(headers["if-none-match"]).toBe(etag);
  });

  // ONE bound, not two. There used to be a second, lower one that applied
  // only to payloads activated without the script — 2 MB against the
  // transport's 4 MiB — so the same object was accepted or refused depending on
  // a setting elsewhere. Every payload goes through the script now, so the
  // transport bound is the bound, and a payload exactly at it is accepted.
  //
  // Asserted on the kind alone: a failure here holds four megabytes of text,
  // and a deep-equality diff of that is a test run that never finishes rather
  // than one that reports.
  it("enforces the 4 MiB transport boundary and rejects overflow or deceptive lengths", async () => {
    const boundary = new Uint8Array(MAX_S3_SOURCE_BYTES);
    boundary.fill(0x20);
    const atBoundary = await provider(async () =>
      response({ body: [boundary] }),
    ).fetchCandidate(authRuntime());
    expect(atBoundary.kind).toBe("candidate");

    const overflow = new Uint8Array(MAX_S3_SOURCE_BYTES);
    await expect(
      provider(async () =>
        response({
          body: [overflow, new Uint8Array([0x20])],
          headers: { "content-length": String(MAX_S3_SOURCE_BYTES) },
        }),
      ).fetchCandidate(authRuntime()),
    ).resolves.toEqual({
      kind: "failed",
      code: "CONTENT_LENGTH_REJECTED",
    });

    for (const headers of [
      { "content-length": "" },
      { "content-length": "1e3" },
      { "content-length": "2" },
      { "content-length": String(MAX_S3_SOURCE_BYTES + 1) },
    ])
      await expect(
        provider(async () =>
          response({
            body: [new Uint8Array([0x20])],
            headers,
          }),
        ).fetchCandidate(authRuntime()),
      ).resolves.toEqual({
        kind: "failed",
        code: "CONTENT_LENGTH_REJECTED",
      });
  });

  it("fails closed for malformed payload, response, endpoint, metadata, and authorization", async () => {
    const cases: Array<[Response, string]> = [
      [response({ body: [new Uint8Array([0xc3, 0x28])] }), "UTF8_REJECTED"],
      [
        response({ headers: { "content-type": "text/html" } }),
        "CONTENT_TYPE_REJECTED",
      ],
      [
        response({ headers: { "content-encoding": "gzip" } }),
        "CONTENT_LENGTH_REJECTED",
      ],
      [response({ status: 500 }), "STATUS_REJECTED"],
      [response({ type: "opaque" }), "CORS_REJECTED"],
      [response({ type: "opaqueredirect" }), "REDIRECT_REJECTED"],
      [response({ redirected: true }), "REDIRECT_REJECTED"],
      [
        response({ url: "https://different.example.test/object" }),
        "ENDPOINT_MISMATCH",
      ],
      [response({ headers: { etag: '"malformed"' } }), "ETAG_REJECTED"],
      [
        response({ headers: { "x-amz-version-id": "../bad*" } }),
        "VERSION_REJECTED",
      ],
      [
        response({ headers: { "x-amz-meta-arw-schema": "bad schema" } }),
        "SCHEMA_REJECTED",
      ],
    ];
    for (const [mockResponse, code] of cases)
      await expect(
        provider(async () => mockResponse).fetchCandidate(authRuntime()),
      ).resolves.toEqual({ kind: "failed", code });

    await expect(
      provider(async () => response({ status: 403 })).fetchCandidate(
        authRuntime(),
      ),
    ).resolves.toEqual({ kind: "failed", code: "ACCESS_DENIED" });
    const fetchGateway = vi.fn<S3FetchGateway>(async () => response());
    await expect(provider(fetchGateway).fetchCandidate(null)).resolves.toEqual({
      kind: "auth-failed",
    });
    expect(fetchGateway).not.toHaveBeenCalled();
  });

  it.each<[ProviderCredentialsResult, unknown]>([
    [{ kind: "none" }, { kind: "failed", code: "FETCH_IDENTITY_UNRESOLVED" }],
    [{ kind: "expired" }, { kind: "auth-failed" }],
    [{ kind: "cancelled" }, { kind: "cancelled" }],
    [
      { kind: "retryable", code: "PROVIDER_UNAVAILABLE" },
      { kind: "failed", code: "PROVIDER_UNAVAILABLE" },
    ],
    [
      {
        kind: "credentials",
        patternIndex: 0,
        credentials: { ...temporaryCredentials, expiresAt: now },
      },
      { kind: "failed", code: "CREDENTIALS_INVALID" },
    ],
  ])(
    "asks the fetch identity for credentials on every fetch and stops on %j",
    async (answer, expected) => {
      const fetchGateway = vi.fn<S3FetchGateway>(async () => response());
      vi.mocked(authorization.credentials).mockResolvedValueOnce(answer);
      await expect(
        provider(fetchGateway).fetchCandidate(authRuntime()),
      ).resolves.toEqual(expected);
      expect(fetchGateway).not.toHaveBeenCalled();
    },
  );

  it("asks for credentials again on every fetch and keeps none in the runtime", async () => {
    const before = vi.mocked(authorization.credentials).mock.calls.length;
    const runtime = authRuntime();
    for (let index = 0; index < 2; index += 1)
      await provider(async () => response()).fetchCandidate(runtime);
    expect(vi.mocked(authorization.credentials).mock.calls.length).toBe(
      before + 2,
    );
    expect(JSON.stringify(runtime)).not.toContain("sanitized-secret-value");
  });

  it("requires exact configured ETag, version, and schema constraints", async () => {
    const expected = settings({
      expectedETag: etag,
      expectedVersionId: "expected-version",
      expectedSchema: "expected-schema",
    });
    for (const [headers, code] of [
      [
        {
          etag: '"11111111111111111111111111111111"',
          "x-amz-version-id": "expected-version",
          "x-amz-meta-arw-schema": "expected-schema",
        },
        "ETAG_REJECTED",
      ],
      [
        {
          etag,
          "x-amz-version-id": "different-version",
          "x-amz-meta-arw-schema": "expected-schema",
        },
        "VERSION_REJECTED",
      ],
      [
        {
          etag,
          "x-amz-version-id": "expected-version",
          "x-amz-meta-arw-schema": "different-schema",
        },
        "SCHEMA_REJECTED",
      ],
    ] as const)
      await expect(
        provider(
          async () => response({ settings: expected, headers }),
          expected,
        ).fetchCandidate(authRuntime()),
      ).resolves.toEqual({ kind: "failed", code });
  });

  it("fails closed on permission denial, fetch rejection, and timeout", async () => {
    const fetchGateway = vi.fn(async () => response());
    await expect(
      provider(fetchGateway, settings(), permissions(false)).fetchCandidate(
        authRuntime(),
      ),
    ).resolves.toEqual({ kind: "failed", code: "PERMISSION_DENIED" });
    expect(fetchGateway).not.toHaveBeenCalled();

    const loggedError = vi
      .spyOn(console, "error")
      .mockImplementation(() => undefined);
    const loggedWarning = vi
      .spyOn(console, "warn")
      .mockImplementation(() => undefined);
    try {
      await expect(
        provider(async () => {
          throw new TypeError("redacted");
        }).fetchCandidate(authRuntime()),
      ).resolves.toEqual({ kind: "failed", code: "PROVIDER_UNAVAILABLE" });
      expect(loggedError).not.toHaveBeenCalled();
      expect(loggedWarning).not.toHaveBeenCalled();
    } finally {
      loggedError.mockRestore();
      loggedWarning.mockRestore();
    }

    vi.useFakeTimers();
    try {
      let markFetchStarted!: () => void;
      const fetchStarted = new Promise<void>((resolve) => {
        markFetchStarted = resolve;
      });
      const timed = provider(
        () =>
          new Promise<Response>(() => {
            markFetchStarted();
          }),
        settings(),
        permissions(),
        1_000,
      ).fetchCandidate(authRuntime());
      await fetchStarted;
      await vi.advanceTimersByTimeAsync(1_000);
      await expect(timed).resolves.toEqual({ kind: "failed", code: "TIMEOUT" });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Phase 6 Unit S coordinator and credential boundary", () => {
  it("activates a valid candidate atomically and preserves last-known-good on acquisition failure", async () => {
    const active: ConfigurationRepository & {
      value: ActiveConfiguration | null;
    } = {
      value: null as ActiveConfiguration | null,
      read: vi.fn(async () =>
        active.value ? structuredClone(active.value) : null,
      ),
      write: vi.fn(async (value: ActiveConfiguration) => {
        active.value = structuredClone(value);
      }),
    };
    const configuration = new ConfigurationService(active);
    await configuration.activateManual(
      "[previous]\naws_account_id=000000000000\nrole_name=Previous",
    );
    const state = {
      schemaVersion: 1 as const,
      selectedProviderId: "s3-config",
    };
    const bootstrap: ProviderBootstrapRepository = {
      read: vi.fn(async () => structuredClone(state)),
      write: vi.fn(async () => undefined),
    };
    let storedAuth: ProviderAuthRuntime | null = authRuntime();
    const auth: ProviderAuthRuntimeRepository = {
      read: vi.fn(async () =>
        storedAuth ? structuredClone(storedAuth) : null,
      ),
      write: vi.fn(async (value) => {
        storedAuth = structuredClone(value);
      }),
      clear: vi.fn(async () => {
        storedAuth = null;
      }),
      readLastFailure: vi.fn(async () => null),
      writeLastFailure: vi.fn(async () => undefined),
    };
    let fetchGateway: S3FetchGateway = async () => response();
    const selected = settings();
    const s3 = new S3ConfigurationProvider(
      selected,
      authorization,
      permissions(),
      (...arguments_) => fetchGateway(...arguments_),
      () => now,
    );
    const coordinator = new ConfigurationProviderCoordinator(
      [s3],
      configuration,
      bootstrap,
      singleProviderAuthRuntimeStore(auth),
      () => now,
      undefined,
      passThroughScript(),
    );
    await expect(
      coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: true,
      status: {
        phase: "success",
        candidate: { digestSha256: await sha256Hex(goodIni) },
      },
    });
    expect(active.value?.rawIni).toBe(goodIni);
    const lastKnownGood = structuredClone(active.value);

    fetchGateway = async () =>
      response({ headers: { "content-type": "text/html" } });
    await expect(
      coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: false,
      status: {
        phase: "failure",
        failureCode: "CONTENT_TYPE_REJECTED",
      },
    });
    expect(active.value).toEqual(lastKnownGood);
    expect(JSON.stringify(coordinator.status())).not.toMatch(
      /SANITIZEDACCESS|sanitized-secret-value|sanitized-session-value/,
    );
  });

  it("keeps credential field names out of content and session modules", () => {
    const sources = [
      "../src/content/signin/switch-role-content-script.ts",
      "../src/content/console/console-content-script.ts",
      "../src/domain/session.ts",
    ]
      .map((path) => readFileSync(new URL(path, import.meta.url), "utf8"))
      .join("\n");
    expect(sources).not.toMatch(
      /secretAccessKey|sessionToken|opaqueToken|proofKey/,
    );
  });
});
