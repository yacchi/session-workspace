import { describe, expect, it, vi } from "vitest";
import {
  IDENTITY_CENTER_CLIENT_NAME,
  IDENTITY_CENTER_REDIRECT_URI,
  IDENTITY_CENTER_RESPONSE_MAX_BYTES,
  oidcEndpoint,
  ssoPortalEndpoint,
  type CreateTokenResponse,
  type GetRoleCredentialsResponse,
  type IdentityCenterTransportCode,
  type IdentityCenterTransportResult,
  type RegisterClientResponse,
} from "../src/domain/identity-center-authorization";
import { FetchIdentityCenterProtocolTransport } from "../src/infrastructure/identity-center-transport";

const region = "ap-northeast-1";
const startUrl = "https://sanitized-portal.awsapps.com/start";
const accountId = "000000000000";
const roleName = "SanitizedRole";
const clientId = "sanitized-client-id";
const clientSecret = "sanitized-client-secret";
const accessToken = "sanitized-access-token";
const code = "sanitized-authorization-code";
const codeVerifier = "sanitized-code-verifier";
const registration = {
  region,
  clientName: IDENTITY_CENTER_CLIENT_NAME,
  issuerUrl: startUrl,
  redirectUri: IDENTITY_CENTER_REDIRECT_URI,
};
const tokenRequest = {
  region,
  clientId,
  clientSecret,
  code,
  redirectUri: IDENTITY_CENTER_REDIRECT_URI,
  codeVerifier,
};

const registerResponse = (): RegisterClientResponse => ({
  clientId,
  clientSecret,
  clientIdIssuedAt: 1_735_700_000,
  clientSecretExpiresAt: 1_743_476_000,
  authorizationEndpoint: null,
  tokenEndpoint: null,
});

const tokenResponse = (): CreateTokenResponse => ({
  accessToken,
  tokenType: "Bearer",
  expiresIn: 28_800,
  refreshToken: "sanitized-refresh-token",
});

const credentialsResponse = (): GetRoleCredentialsResponse => ({
  roleCredentials: {
    accessKeyId: "SANITIZEDACCESS",
    secretAccessKey: "sanitized-secret",
    sessionToken: "sanitized-session",
    expiration: 1_735_700_000_000,
  },
});

const jsonResponse = (
  value: unknown,
  options: {
    status?: number;
    redirected?: boolean;
    type?: ResponseType;
    contentType?: string | null;
    contentLength?: string | null;
    rawBody?: Uint8Array;
  } = {},
): Response => {
  const raw =
    options.rawBody ?? new TextEncoder().encode(JSON.stringify(value));
  const headers = new Headers();
  if (options.contentType !== null)
    headers.set(
      "content-type",
      options.contentType ?? "application/json; charset=utf-8",
    );
  if (options.contentLength !== null)
    headers.set(
      "content-length",
      options.contentLength ?? String(raw.byteLength),
    );
  return {
    status: options.status ?? 200,
    type: options.type ?? "basic",
    redirected: options.redirected ?? false,
    url: "https://example.invalid/",
    headers,
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(raw);
        controller.close();
      },
    }),
  } as Response;
};

const transportFor = (
  response: () => Response,
): {
  transport: FetchIdentityCenterProtocolTransport;
  calls: Array<[RequestInfo | URL, RequestInit | undefined]>;
} => {
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const transport = new FetchIdentityCenterProtocolTransport(
    async (input, init) => {
      calls.push([input, init]);
      return response();
    },
  );
  return { transport, calls };
};

describe("Phase 7 Identity Center transport happy paths", () => {
  it("registers a public client without credentials or SigV4", async () => {
    const { transport, calls } = transportFor(() =>
      jsonResponse(registerResponse()),
    );
    await expect(transport.registerClient(registration)).resolves.toEqual({
      ok: true,
      value: registerResponse(),
    });
    const [url, init] = calls[0]!;
    expect(url).toBe(`${oidcEndpoint(region)}/client/register`);
    expect(init).toMatchObject({
      method: "POST",
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
    expect(JSON.parse(String(init?.body))).toEqual({
      clientName: IDENTITY_CENTER_CLIENT_NAME,
      clientType: "public",
      scopes: ["sso:account:access"],
      grantTypes: ["authorization_code", "refresh_token"],
      redirectUris: [IDENTITY_CENTER_REDIRECT_URI],
      issuerUrl: startUrl,
    });
    expect(JSON.stringify(init?.headers)).not.toMatch(/cookie|authorization/i);
  });

  it("creates a token with and without a refresh token", async () => {
    const { transport, calls } = transportFor(() =>
      jsonResponse(tokenResponse()),
    );
    await expect(transport.createToken(tokenRequest)).resolves.toEqual({
      ok: true,
      value: tokenResponse(),
    });
    expect(calls[0]?.[0]).toBe(`${oidcEndpoint(region)}/token`);
    expect(JSON.parse(String(calls[0]?.[1]?.body))).toEqual({
      clientId,
      clientSecret,
      grantType: "authorization_code",
      code,
      redirectUri: IDENTITY_CENTER_REDIRECT_URI,
      codeVerifier,
    });

    const withoutRefresh = {
      accessToken,
      tokenType: "Bearer",
      expiresIn: 28_800,
    };
    const bare = transportFor(() => jsonResponse(withoutRefresh));
    await expect(bare.transport.createToken(tokenRequest)).resolves.toEqual({
      ok: true,
      value: withoutRefresh,
    });
  });

  it("reads role credentials from the portal with a bearer header", async () => {
    const { transport, calls } = transportFor(() =>
      jsonResponse(credentialsResponse()),
    );
    await expect(
      transport.getRoleCredentials({
        region,
        accessToken,
        accountId,
        roleName,
      }),
    ).resolves.toEqual({ ok: true, value: credentialsResponse() });
    expect(calls[0]?.[0]).toBe(
      `${ssoPortalEndpoint(region)}/federation/credentials?account_id=${accountId}&role_name=${roleName}`,
    );
    expect(calls[0]?.[1]).toMatchObject({ method: "GET", body: null });
    expect(calls[0]?.[1]?.headers).toEqual({
      accept: "application/json",
      "x-amz-sso_bearer_token": accessToken,
    });
  });
});

describe("Phase 7 Identity Center transport fail-closed hardening", () => {
  const oidcErrors: Array<[string, IdentityCenterTransportResult<never>]> = [
    ["expired_token", { ok: false, code: "AUTHORIZATION_EXPIRED" }],
    ["access_denied", { ok: false, code: "ACCESS_DENIED" }],
    [
      "invalid_grant",
      { ok: false, code: "CLIENT_REJECTED", oidcError: "invalid_grant" },
    ],
    [
      "invalid_client",
      { ok: false, code: "CLIENT_REJECTED", oidcError: "invalid_client" },
    ],
    [
      "invalid_request",
      { ok: false, code: "CLIENT_REJECTED", oidcError: "invalid_request" },
    ],
    [
      "unauthorized_client",
      { ok: false, code: "CLIENT_REJECTED", oidcError: "unauthorized_client" },
    ],
    ["something_else", { ok: false, code: "STATUS_REJECTED" }],
  ];

  it.each(oidcErrors)("maps the 400 %s body", async (error, expected) => {
    const { transport } = transportFor(() =>
      jsonResponse(
        { error, error_description: "sanitized description" },
        { status: 400 },
      ),
    );
    await expect(transport.createToken(tokenRequest)).resolves.toEqual(
      expected,
    );
  });

  const rejectionCases: Array<
    [string, Parameters<typeof jsonResponse>[1], IdentityCenterTransportCode]
  > = [
    ["redirect", { redirected: true }, "REDIRECT_REJECTED"],
    ["opaque redirect", { type: "opaqueredirect" }, "REDIRECT_REJECTED"],
    ["server status", { status: 500 }, "STATUS_REJECTED"],
    ["a rejected token", { status: 401 }, "AUTHORIZATION_EXPIRED"],
    ["a role that is not assigned", { status: 403 }, "ACCESS_DENIED"],
    ["a role or account out of reach", { status: 404 }, "ACCESS_DENIED"],
    [
      "wrong content type",
      { contentType: "text/html" },
      "CONTENT_TYPE_REJECTED",
    ],
    ["missing content type", { contentType: null }, "CONTENT_TYPE_REJECTED"],
    [
      "an empty body",
      { rawBody: new Uint8Array(0), contentLength: null },
      "CONTENT_LENGTH_REJECTED",
    ],
    [
      "deceptive content length",
      { contentLength: "9999" },
      "CONTENT_LENGTH_REJECTED",
    ],
    [
      "invalid UTF-8",
      { rawBody: new Uint8Array([0xff]), contentLength: "1" },
      "UTF8_REJECTED",
    ],
    [
      "malformed JSON",
      { rawBody: new TextEncoder().encode("{"), contentLength: "1" },
      "RESPONSE_INVALID",
    ],
  ];

  it.each(rejectionCases)("rejects %s", async (_label, options, code) => {
    const { transport } = transportFor(() =>
      jsonResponse(registerResponse(), options),
    );
    await expect(transport.registerClient(registration)).resolves.toEqual({
      ok: false,
      code,
    });
  });

  it("rejects an oversized body before parsing it", async () => {
    const oversized = new Uint8Array(IDENTITY_CENTER_RESPONSE_MAX_BYTES + 1);
    oversized.fill(32);
    const { transport } = transportFor(() =>
      jsonResponse(null, { rawBody: oversized, contentLength: null }),
    );
    await expect(transport.registerClient(registration)).resolves.toEqual({
      ok: false,
      code: "CONTENT_LENGTH_REJECTED",
    });

    const declared = transportFor(() =>
      jsonResponse(registerResponse(), {
        contentLength: String(IDENTITY_CENTER_RESPONSE_MAX_BYTES + 1),
      }),
    );
    await expect(
      declared.transport.registerClient(registration),
    ).resolves.toEqual({ ok: false, code: "CONTENT_LENGTH_REJECTED" });
  });

  it("tolerates unexpected keys but rejects invalid or missing fields", async () => {
    for (const value of [{ ...registerResponse(), clientSecret: "" }, {}]) {
      const { transport } = transportFor(() => jsonResponse(value));
      await expect(transport.registerClient(registration)).resolves.toEqual({
        ok: false,
        code: "RESPONSE_INVALID",
      });
    }
    const extra = { ...registerResponse(), extra: true };
    const accepting = transportFor(() => jsonResponse(extra));
    await expect(
      accepting.transport.registerClient(registration),
    ).resolves.toEqual({ ok: true, value: extra });
    const absurd = Object.fromEntries(
      Array.from({ length: 33 }, (_, index) => [`key${index}`, index]),
    );
    const capped = transportFor(() =>
      jsonResponse({ ...registerResponse(), ...absurd }),
    );
    await expect(
      capped.transport.registerClient(registration),
    ).resolves.toEqual({ ok: false, code: "RESPONSE_INVALID" });
  });

  it("accepts the live CreateToken response shape with null extra fields", async () => {
    const live = {
      accessToken,
      aws_sso_app_session_id: null,
      expiresIn: 3_600,
      idToken: null,
      issuedTokenType: null,
      originSessionId: null,
      refreshToken: "sanitized-refresh-token",
      tokenType: "Bearer",
    };
    const { transport } = transportFor(() => jsonResponse(live));
    await expect(transport.createToken(tokenRequest)).resolves.toEqual({
      ok: true,
      value: live,
    });
  });

  it("rejects invalid regions, start URLs, accounts, and role names", async () => {
    const { transport, calls } = transportFor(() =>
      jsonResponse(registerResponse()),
    );
    await expect(
      transport.registerClient({
        ...registration,
        region: "NotARegion",
      }),
    ).resolves.toEqual({ ok: false, code: "CLIENT_REJECTED" });
    await expect(
      transport.registerClient({
        ...registration,
        issuerUrl: "http://insecure.example.com/start",
      }),
    ).resolves.toEqual({ ok: false, code: "CLIENT_REJECTED" });
    await expect(
      transport.getRoleCredentials({
        region,
        accessToken,
        accountId: "12345",
        roleName,
      }),
    ).resolves.toEqual({ ok: false, code: "CLIENT_REJECTED" });
    await expect(
      transport.getRoleCredentials({
        region,
        accessToken,
        accountId,
        roleName: "bad role name",
      }),
    ).resolves.toEqual({ ok: false, code: "CLIENT_REJECTED" });
    expect(calls).toEqual([]);
  });

  it("maps a network failure to PROVIDER_UNAVAILABLE", async () => {
    const transport = new FetchIdentityCenterProtocolTransport(async () => {
      throw new Error("network down");
    });
    await expect(transport.registerClient(registration)).resolves.toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
  });

  it("maps a body stream error to PROVIDER_UNAVAILABLE", async () => {
    const response = {
      ...jsonResponse(registerResponse(), { contentLength: null }),
      body: new ReadableStream<Uint8Array>({
        start(controller) {
          controller.error(new Error("reset"));
        },
      }),
    } as Response;
    const { transport } = transportFor(() => response);
    await expect(transport.registerClient(registration)).resolves.toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
  });

  it("times out and aborts an unresponsive request", async () => {
    vi.useFakeTimers();
    try {
      let signal: AbortSignal | undefined;
      const transport = new FetchIdentityCenterProtocolTransport(
        async (_url, init) => {
          signal = init?.signal ?? undefined;
          return new Promise<Response>(() => undefined);
        },
        1_000,
      );
      const pending = transport.createToken(tokenRequest);
      await vi.advanceTimersByTimeAsync(1_000);
      await expect(pending).resolves.toEqual({ ok: false, code: "TIMEOUT" });
      expect(signal?.aborted).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("Phase 7 default fetch gateway binding", () => {
  it("invokes the global fetch without an instance-bound this", async () => {
    function strictThisFetch(this: unknown): Promise<Response> {
      if (this !== undefined && this !== globalThis)
        throw new TypeError("Illegal invocation");
      return Promise.resolve(
        new Response("{}", {
          status: 500,
          headers: { "content-type": "application/json" },
        }),
      );
    }
    vi.stubGlobal("fetch", strictThisFetch);
    try {
      const transport = new FetchIdentityCenterProtocolTransport();
      await expect(transport.registerClient(registration)).resolves.toEqual({
        ok: false,
        code: "STATUS_REJECTED",
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
