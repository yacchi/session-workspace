import { afterEach, describe, expect, it, vi } from "vitest";

import {
  LoopbackConfigurationProvider,
  type LoopbackFetchGateway,
} from "../src/application/loopback-configuration-provider";
import {
  ChromeOptionalLoopbackPermissionGateway,
  requestAndEnableLoopbackProvider,
  type ExactLoopbackPermissionGrant,
  type OptionalLoopbackPermissionGateway,
} from "../src/application/loopback-host-permission";
import { ConfigurationProviderCoordinator } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import {
  sha256Hex,
  validateConfigCandidate,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import {
  LOOPBACK_PROVIDER_ID,
  MAX_LOOPBACK_PATH_BYTES,
  MAX_LOOPBACK_SOURCE_BYTES,
  disabledLoopbackProviderSettings,
  parseExactLoopbackEndpoint,
  validateLoopbackProviderSettings,
  type LoopbackProviderSettings,
} from "../src/domain/loopback-configuration";
import {
  singleProviderAuthRuntimeStore,
  type ProviderAuthRuntimeRepository,
} from "../src/infrastructure/provider-auth-runtime-repository";
import type { ProviderBootstrapRepository } from "../src/infrastructure/provider-bootstrap-repository";
import {
  validateProviderExtensionAction,
  type ProviderActionType,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";
import { passThroughScript } from "./pass-through-script";

const endpoint = "http://127.0.0.1:43123/config/aws-roles.ini";
const now = 1_753_574_400_000;
const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
const nextIni = "[next]\naws_account_id=111111111111\nrole_name=NextRole";

const enabledSettings = (
  overrides: Partial<LoopbackProviderSettings> = {},
): LoopbackProviderSettings => ({
  schemaVersion: 1,
  providerId: LOOPBACK_PROVIDER_ID,
  enabled: true,
  endpoint,
  ...overrides,
});

const installChrome = () => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "test-extension" } },
  });
};

const action = (
  type: ProviderActionType,
  providerId = LOOPBACK_PROVIDER_ID,
  page: "popup" | "options" = "popup",
): TrustedProviderExtensionAction => {
  installChrome();
  const trusted = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: `${type.toLowerCase()}-1`,
      type,
      payload: { providerId },
    },
    {
      id: "test-extension",
      url: `chrome-extension://test-extension/${page}.html`,
    },
  );
  if (!trusted) throw new Error("Expected trusted extension action");
  return trusted;
};

const permissionGateway = (
  allowed = true,
): OptionalLoopbackPermissionGateway & {
  checked: ExactLoopbackPermissionGrant[];
  requested: ExactLoopbackPermissionGrant[];
} => {
  const result = {
    checked: [] as ExactLoopbackPermissionGrant[],
    requested: [] as ExactLoopbackPermissionGrant[],
    contains: vi.fn(async (grant: ExactLoopbackPermissionGrant) => {
      result.checked.push(structuredClone(grant));
      return allowed;
    }),
    request: vi.fn(async (grant: ExactLoopbackPermissionGrant) => {
      result.requested.push(structuredClone(grant));
      return allowed;
    }),
  };
  return result;
};

const bytes = (value: string): Uint8Array => new TextEncoder().encode(value);

const response = (
  options: {
    status?: number;
    type?: ResponseType;
    redirected?: boolean;
    url?: string;
    body?: Uint8Array[] | null;
    contentLength?: string | null;
    headers?: Record<string, string>;
  } = {},
): Response => {
  const body = options.body === undefined ? [bytes(goodIni)] : options.body;
  const actualLength =
    body?.reduce((total, chunk) => total + chunk.byteLength, 0) ?? 0;
  const headers = new Headers({
    "content-type": "text/plain; charset=utf-8",
    ...options.headers,
  });
  const selectedLength =
    options.contentLength === undefined
      ? String(actualLength)
      : options.contentLength;
  if (selectedLength !== null) headers.set("content-length", selectedLength);
  return {
    status: options.status ?? 200,
    type: options.type ?? "cors",
    redirected: options.redirected ?? false,
    url: options.url ?? endpoint,
    headers,
    body:
      body === null
        ? null
        : new ReadableStream<Uint8Array>({
            start(controller) {
              for (const chunk of body) controller.enqueue(chunk);
              controller.close();
            },
          }),
  } as Response;
};

const provider = (
  fetchGateway: LoopbackFetchGateway,
  settings = enabledSettings(),
  permissions = permissionGateway(),
  timeoutMs = 15_000,
  createAbortController?: () => AbortController,
) =>
  new LoopbackConfigurationProvider(
    settings,
    permissions,
    fetchGateway,
    () => now,
    timeoutMs,
    createAbortController,
  );

describe("Phase 6 Unit L strict loopback endpoint", () => {
  it("is disabled by default and round-trips only the exact settings shape", () => {
    const disabled = disabledLoopbackProviderSettings();
    expect(disabled).toEqual({
      schemaVersion: 1,
      providerId: LOOPBACK_PROVIDER_ID,
      enabled: false,
      endpoint: null,
    });
    expect(validateLoopbackProviderSettings(disabled)).toBe(true);
    expect(
      validateLoopbackProviderSettings(
        JSON.parse(JSON.stringify(enabledSettings())),
      ),
    ).toBe(true);
    expect(validateLoopbackProviderSettings({ ...disabled, endpoint })).toBe(
      false,
    );
    expect(
      validateLoopbackProviderSettings({
        ...enabledSettings(),
        credentials: "forbidden",
      }),
    ).toBe(false);
  });

  it("accepts only explicit IPv4 loopback, a valid port, and one bounded exact path", () => {
    expect(parseExactLoopbackEndpoint(endpoint)).toEqual({
      endpoint,
      comparableUrl: endpoint,
      origin: "http://127.0.0.1:43123",
      permissionOrigin: "http://127.0.0.1:43123/*",
      port: 43123,
      path: "/config/aws-roles.ini",
    });
    expect(
      parseExactLoopbackEndpoint("http://127.0.0.1:1/config.ini"),
    ).not.toBeNull();
    expect(
      parseExactLoopbackEndpoint("http://127.0.0.1:65535/config.ini"),
    ).not.toBeNull();
    expect(
      parseExactLoopbackEndpoint(
        `http://127.0.0.1:43123/${"x".repeat(MAX_LOOPBACK_PATH_BYTES - 1)}`,
      ),
    ).not.toBeNull();
  });

  it.each([
    "http://localhost:43123/config.ini",
    "http://[::1]:43123/config.ini",
    "http://0.0.0.0:43123/config.ini",
    "http://127.0.0.2:43123/config.ini",
    "http://192.168.1.2:43123/config.ini",
    "http://10.0.0.2:43123/config.ini",
    "http://example.test:43123/config.ini",
    "https://127.0.0.1:43123/config.ini",
    "http://user:password@127.0.0.1:43123/config.ini",
    "http://127.0.0.1/config.ini",
    "http://127.0.0.1:0/config.ini",
    "http://127.0.0.1:043123/config.ini",
    "http://127.0.0.1:65536/config.ini",
    "http://127.0.0.1:43123",
    "http://127.0.0.1:43123/config.ini?revision=1",
    "http://127.0.0.1:43123/config.ini#fragment",
    "http://127.0.0.1:43123/../config.ini",
    "http://127.0.0.1:43123/%2e%2e/config.ini",
    "http://127.0.0.1:43123/config%ZZ.ini",
    "http://127.0.0.1:43123/config file.ini",
    "http://127.0.0.1:43123/config\\file.ini",
  ])("rejects non-exact endpoint %s", (invalid) => {
    expect(parseExactLoopbackEndpoint(invalid)).toBeNull();
  });

  it("rejects a path over the UTF-8 byte boundary", () => {
    expect(
      parseExactLoopbackEndpoint(
        `http://127.0.0.1:43123/${"x".repeat(MAX_LOOPBACK_PATH_BYTES)}`,
      ),
    ).toBeNull();
  });
});

describe("Phase 6 Unit L explicit permission and enable gate", () => {
  it("requests only the exact optional loopback origin", async () => {
    const permissions = permissionGateway();
    await expect(
      requestAndEnableLoopbackProvider(
        endpoint,
        action("CONNECT_CONFIGURATION_PROVIDER"),
        true,
        permissions,
      ),
    ).resolves.toEqual({
      ok: true,
      settings: enabledSettings(),
      grant: {
        origins: ["http://127.0.0.1:43123/*"],
      },
    });
    expect(permissions.requested).toEqual([]);
    expect(permissions.checked).toEqual([
      {
        origins: ["http://127.0.0.1:43123/*"],
      },
    ]);
    await expect(
      requestAndEnableLoopbackProvider(
        endpoint,
        action("CONNECT_CONFIGURATION_PROVIDER"),
        true,
        permissionGateway(false),
      ),
    ).resolves.toEqual({
      ok: false,
      code: "PERMISSION_DENIED",
    });
  });

  it("passes only the exact origin to the concrete Chrome permission API", async () => {
    const contains = vi.fn(async () => true);
    const request = vi.fn(async () => true);
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: { id: "test-extension" },
        permissions: { contains, request },
      },
    });
    const gateway = new ChromeOptionalLoopbackPermissionGateway();
    const grant = { origins: ["http://127.0.0.1:43123/*"] } as const;
    await expect(gateway.contains(grant)).resolves.toBe(true);
    await expect(gateway.request(grant)).resolves.toBe(true);
    expect(contains).toHaveBeenCalledWith({
      origins: ["http://127.0.0.1:43123/*"],
    });
    expect(request).toHaveBeenCalledWith({
      origins: ["http://127.0.0.1:43123/*"],
    });
  });

  it("never requests permission without the exact trusted gesture and endpoint", async () => {
    const permissions = permissionGateway();
    await expect(
      requestAndEnableLoopbackProvider(
        endpoint,
        action("CONNECT_CONFIGURATION_PROVIDER"),
        false,
        permissions,
      ),
    ).resolves.toEqual({ ok: false, code: "ACTION_REJECTED" });
    await expect(
      requestAndEnableLoopbackProvider(
        endpoint,
        action("FETCH_CONFIGURATION_PROVIDER"),
        true,
        permissions,
      ),
    ).resolves.toEqual({ ok: false, code: "ACTION_REJECTED" });
    await expect(
      requestAndEnableLoopbackProvider(
        endpoint,
        action("CONNECT_CONFIGURATION_PROVIDER", "manual"),
        true,
        permissions,
      ),
    ).resolves.toEqual({ ok: false, code: "ACTION_REJECTED" });
    await expect(
      requestAndEnableLoopbackProvider(
        "http://localhost:43123/config.ini",
        action("CONNECT_CONFIGURATION_PROVIDER"),
        true,
        permissions,
      ),
    ).resolves.toEqual({ ok: false, code: "ENDPOINT_MISMATCH" });
    expect(permissions.requested).toEqual([]);

    installChrome();
    expect(
      validateProviderExtensionAction(
        {
          protocolVersion: 1,
          requestId: "content-action",
          type: "CONNECT_CONFIGURATION_PROVIDER",
          payload: { providerId: LOOPBACK_PROVIDER_ID },
        },
        {
          id: "test-extension",
          url: "https://console.aws.amazon.com/",
          tab: { id: 1 } as chrome.tabs.Tab,
        },
      ),
    ).toBeNull();
  });

  it("keeps the provider disabled when permission is denied", async () => {
    const permissions = permissionGateway(false);
    await expect(
      requestAndEnableLoopbackProvider(
        endpoint,
        action("CONNECT_CONFIGURATION_PROVIDER"),
        true,
        permissions,
      ),
    ).resolves.toEqual({ ok: false, code: "PERMISSION_DENIED" });
    expect(permissions.requested).toHaveLength(1);
  });
});

describe("Phase 6 Unit L disabled and credential-free provider", () => {
  it("cannot connect, fetch, check/request permission, or touch the network while disabled", async () => {
    const permissions = permissionGateway();
    const fetchGateway = vi.fn<LoopbackFetchGateway>();
    const disabled = provider(
      fetchGateway,
      disabledLoopbackProviderSettings(),
      permissions,
    );

    await expect(disabled.connect()).resolves.toEqual({
      kind: "failed",
      code: "PROVIDER_UNAVAILABLE",
    });
    await expect(disabled.fetchCandidate(null)).resolves.toEqual({
      kind: "failed",
      code: "PROVIDER_UNAVAILABLE",
    });
    expect(permissions.checked).toEqual([]);
    expect(permissions.requested).toEqual([]);
    expect(fetchGateway).not.toHaveBeenCalled();
  });

  it("rejects auth runtime before permission or network access", async () => {
    const permissions = permissionGateway();
    const fetchGateway = vi.fn<LoopbackFetchGateway>();
    const auth = {
      schemaVersion: 1,
      providerId: LOOPBACK_PROVIDER_ID,
      authorizationState: "forbidden",
      opaqueToken: null,
      proofKey: null,
      issuedAt: 1,
      expiresAt: 2,
    } satisfies ProviderAuthRuntime;

    await expect(
      provider(fetchGateway, enabledSettings(), permissions).fetchCandidate(
        auth,
      ),
    ).resolves.toEqual({ kind: "failed", code: "PROVIDER_UNAVAILABLE" });
    expect(permissions.checked).toEqual([]);
    expect(fetchGateway).not.toHaveBeenCalled();
  });

  it("requires the exact permission even after valid local settings", async () => {
    const permissions = permissionGateway(false);
    const fetchGateway = vi.fn<LoopbackFetchGateway>();
    const selected = provider(fetchGateway, enabledSettings(), permissions);
    await expect(selected.connect()).resolves.toEqual({
      kind: "failed",
      code: "PERMISSION_DENIED",
    });
    await expect(selected.fetchCandidate(null)).resolves.toEqual({
      kind: "failed",
      code: "PERMISSION_DENIED",
    });
    expect(fetchGateway).not.toHaveBeenCalled();
    expect(permissions.checked).toEqual([
      {
        origins: ["http://127.0.0.1:43123/*"],
      },
      {
        origins: ["http://127.0.0.1:43123/*"],
      },
    ]);
  });
});

describe("Phase 6 Unit L exact GET and candidate", () => {
  it("uses one credential-omitting GET and produces sanitized digest/revision metadata", async () => {
    const fetchGateway = vi.fn<LoopbackFetchGateway>(async () =>
      response({ headers: { "x-arw-revision": "safe-revision-1" } }),
    );
    const consoleSpies = [
      vi.spyOn(console, "log").mockImplementation(() => undefined),
      vi.spyOn(console, "warn").mockImplementation(() => undefined),
      vi.spyOn(console, "error").mockImplementation(() => undefined),
    ];

    const result = await provider(fetchGateway).fetchCandidate(null);

    expect(result).toMatchObject({
      kind: "candidate",
      candidate: {
        providerId: LOOPBACK_PROVIDER_ID,
        sourceText: goodIni,
        digestSha256: await sha256Hex(goodIni),
        providerRevision: "revision:safe-revision-1",
        fetchedAt: now,
      },
    });
    if (result.kind !== "candidate")
      throw new Error("Expected a ready-INI candidate");
    expect(validateConfigCandidate(result.candidate)).toBe(true);
    expect(fetchGateway).toHaveBeenCalledTimes(1);
    const [url, init] = fetchGateway.mock.calls[0]!;
    expect(url).toBe(endpoint);
    expect(init).toMatchObject({
      method: "GET",
      body: null,
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
    expect(
      Object.keys((init?.headers ?? {}) as Record<string, string>),
    ).toEqual(["accept"]);
    expect(JSON.stringify(result)).not.toMatch(
      /authorization|credential|cookie|token|secret|password/i,
    );
    for (const spy of consoleSpies) expect(spy).not.toHaveBeenCalled();
    for (const spy of consoleSpies) spy.mockRestore();
  });

  it("uses the digest as a safe revision when the server omits one", async () => {
    const result = await provider(async () => response()).fetchCandidate(null);
    expect(result).toMatchObject({
      kind: "candidate",
      candidate: {
        providerRevision: `sha256:${await sha256Hex(goodIni)}`,
      },
    });
  });

  it("treats a visible exact 304 as empty without reading a body", async () => {
    await expect(
      provider(async () =>
        response({ status: 304, body: null, contentLength: null }),
      ).fetchCandidate(null),
    ).resolves.toEqual({ kind: "empty" });
  });

  it.each([
    [201, "STATUS_REJECTED"],
    [401, "STATUS_REJECTED"],
    [500, "STATUS_REJECTED"],
  ])("rejects status %s", async (status, code) => {
    await expect(
      provider(async () => response({ status })).fetchCandidate(null),
    ).resolves.toEqual({ kind: "failed", code });
  });

  it.each([
    ["opaque", false, endpoint, "CORS_REJECTED"],
    ["opaqueredirect", false, endpoint, "REDIRECT_REJECTED"],
    ["cors", true, endpoint, "REDIRECT_REJECTED"],
    [
      "cors",
      false,
      "http://127.0.0.1:43123/config/other.ini",
      "ENDPOINT_MISMATCH",
    ],
    [
      "cors",
      false,
      "http://127.0.0.1:43124/config/aws-roles.ini",
      "ENDPOINT_MISMATCH",
    ],
  ] as const)(
    "rejects response visibility/redirect/final URL (%s, %s, %s)",
    async (type, redirected, url, code) => {
      await expect(
        provider(async () =>
          response({ type, redirected, url }),
        ).fetchCandidate(null),
      ).resolves.toEqual({ kind: "failed", code });
    },
  );

  it.each([
    ["text/plain; charset=iso-8859-1", {}, "CONTENT_TYPE_REJECTED"],
    ["text/plain", { "content-encoding": "gzip" }, "CONTENT_LENGTH_REJECTED"],
    ["text/plain", { "x-arw-revision": "bad revision" }, "VERSION_REJECTED"],
  ])("rejects content metadata %s", async (contentType, headers, code) => {
    await expect(
      provider(async () =>
        response({
          headers: { "content-type": contentType, ...headers },
        }),
      ).fetchCandidate(null),
    ).resolves.toEqual({ kind: "failed", code });
  });

  it("rejects fatal UTF-8 decoding failures", async () => {
    await expect(
      provider(async () =>
        response({ body: [new Uint8Array([0xc3, 0x28])] }),
      ).fetchCandidate(null),
    ).resolves.toEqual({ kind: "failed", code: "UTF8_REJECTED" });
  });
});

describe("Phase 6 Unit L bounded response body", () => {
  // ONE bound, not two. The lower one applied only to payloads activated
  // without the script, and every payload goes through it now — so the
  // transport bound is the bound, and a payload exactly at it is accepted.
  //
  // Asserted narrowly: the value here holds four megabytes of text, and a
  // deep-equality diff of that is a test run that never finishes.
  it("accepts a basic response, which is what an extension with the loopback host permission receives", async () => {
    const result = await provider(async () =>
      response({ type: "basic" }),
    ).fetchCandidate(null);
    expect(result.kind).toBe("candidate");
  });

  it("accepts a payload exactly at the 4 MiB transport boundary", async () => {
    const boundary = "x".repeat(MAX_LOOPBACK_SOURCE_BYTES);
    const result = await provider(async () =>
      response({ body: [bytes(boundary)], contentLength: null }),
    ).fetchCandidate(null);
    expect(result.kind).toBe("candidate");
  });

  it.each([
    {
      name: "declared overflow",
      body: null,
      declared: String(MAX_LOOPBACK_SOURCE_BYTES + 1),
    },
    {
      name: "stream overflow",
      body: [new Uint8Array(MAX_LOOPBACK_SOURCE_BYTES + 1)],
      declared: null,
    },
    { name: "deceptive short length", body: [bytes("abcd")], declared: "3" },
    { name: "deceptive long length", body: [bytes("abc")], declared: "4" },
    { name: "non-canonical length", body: [bytes("a")], declared: "01" },
    { name: "negative length", body: [bytes("a")], declared: "-1" },
  ])("rejects $name", async ({ body, declared }) => {
    await expect(
      provider(async () =>
        response({ body, contentLength: declared }),
      ).fetchCandidate(null),
    ).resolves.toEqual({
      kind: "failed",
      code: "CONTENT_LENGTH_REJECTED",
    });
  });
});

describe("Phase 6 Unit L timeout and atomic retention", () => {
  afterEach(() => vi.useRealTimers());

  it("times out and aborts even when fetch ignores the signal", async () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    const abort = vi.spyOn(controller, "abort");
    const fetchGateway = vi.fn<LoopbackFetchGateway>(
      () => new Promise<Response>(() => undefined),
    );
    const pending = provider(
      fetchGateway,
      enabledSettings(),
      permissionGateway(),
      100,
      () => controller,
    ).fetchCandidate(null);

    await vi.advanceTimersByTimeAsync(101);

    await expect(pending).resolves.toEqual({ kind: "failed", code: "TIMEOUT" });
    expect(abort).toHaveBeenCalledTimes(1);
  });

  it("returns only a stable redacted failure when fetch throws", async () => {
    await expect(
      provider(async () => {
        throw new Error("http://user:password@127.0.0.1 sensitive detail");
      }).fetchCandidate(null),
    ).resolves.toEqual({ kind: "failed", code: "PROVIDER_UNAVAILABLE" });
  });

  it("preserves last-known-good state atomically on 304 and failure", async () => {
    type MemoryActiveRepository = ConfigurationRepository & {
      value: ActiveConfiguration | null;
      writes: number;
    };
    const activeRepository: MemoryActiveRepository = {
      value: null as ActiveConfiguration | null,
      writes: 0,
      read: vi.fn(
        async (): Promise<ActiveConfiguration | null> =>
          activeRepository.value
            ? structuredClone(activeRepository.value)
            : null,
      ),
      write: vi.fn(async (value: ActiveConfiguration) => {
        activeRepository.value = structuredClone(value);
        activeRepository.writes += 1;
      }),
    };
    const configuration = new ConfigurationService(activeRepository);
    await configuration.activateManual(goodIni);
    const initial = structuredClone(activeRepository.value);
    let nextResponse = response({ body: [bytes(nextIni)] });
    const selected = provider(async () => nextResponse);
    const bootstrap: ProviderBootstrapRepository = {
      read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
      write: async () => undefined,
    };
    const auth: ProviderAuthRuntimeRepository = {
      read: async () => null,
      write: async () => {
        throw new Error("Loopback must not write auth state");
      },
      clear: async () => undefined,
      readLastFailure: async () => null,
      writeLastFailure: async () => undefined,
    };
    const coordinator = new ConfigurationProviderCoordinator(
      [selected],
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
      status: { phase: "success", operation: "fetch" },
    });
    expect(activeRepository.value?.rawIni).toBe(nextIni);
    const lastKnownGood = structuredClone(activeRepository.value);

    nextResponse = response({ status: 304, body: null, contentLength: null });
    await expect(
      coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: true,
      status: { phase: "empty", operation: "fetch" },
    });
    expect(activeRepository.value).toEqual(lastKnownGood);

    nextResponse = response({ status: 500 });
    await expect(
      coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: false,
      status: {
        phase: "failure",
        operation: "fetch",
        failureCode: "STATUS_REJECTED",
      },
    });
    expect(activeRepository.value).toEqual(lastKnownGood);
    expect(activeRepository.value).not.toEqual(initial);
    expect(activeRepository.writes).toBe(2);
  });
});
