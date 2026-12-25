import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import {
  IDENTITY_CENTER_APPROVAL_WINDOW_KEY,
  IDENTITY_CENTER_CLIENTS_KEY,
  IDENTITY_CENTER_PENDING_KEY,
} from "../src/infrastructure/identity-center-authorization-store";
import { FetchIdentityCenterPortalTransport } from "../src/infrastructure/identity-center-portal-transport";
import { FetchIdentityCenterProtocolTransport } from "../src/infrastructure/identity-center-transport";
import type { PressedTarget } from "../src/domain/approval-notice";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import { IDENTITY_CENTER_AUTHORIZATION_TTL_MS } from "../src/domain/identity-center-authorization";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import { PORTAL_SIGN_IN_POLL_MS } from "../src/domain/identity-center-portal";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { TrustedProviderExtensionAction } from "../src/shared/provider-messages";

const NOW = 1_800_000_000_000;
const PORTAL = "https://ssoins-example000000000.portal.us-east-1.app.aws";

const flush = async (): Promise<void> => {
  for (let index = 0; index < 100; index += 1) {
    await Promise.resolve();
  }
};
const PORTAL_B = "https://ssoins-example000000001.portal.us-east-1.app.aws";
const SESSION_END = NOW + 8 * 3_600_000;
const TARGET: PressedTarget = {
  profileName: "example-admin",
  roleName: "ExampleAdmin",
  account: "example-dev",
};

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const sink = (events: ProviderDiagnosticEvent[]) => ({
  read: async () => [...events],
  append: async (event: ProviderDiagnosticEvent) => {
    events.push(event);
  },
  clear: async () => {
    events.length = 0;
  },
});

type ProviderEntry = ProviderIntegrationSettings["providers"][number];

const portalDeployment = (startUrl = PORTAL): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl,
  oidcRegion: "us-east-1",
  method: "portal-session",
});

const oidcEntry = (
  id: string,
  overrides: Partial<ProviderEntry> = {},
): ProviderEntry =>
  ({
    id,
    name: "identity-center",
    kind: "s3",
    sources: ["identity-center"],
    enabled: true,
    region: "ap-northeast-1",
    bucket: "",
    key: "",
    awsDeployment: {
      kind: "identity-center",
      startUrl: "https://sanitized.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    },
    fetchIdentity: null,
    derivedFrom: null,
    ...overrides,
  }) as ProviderEntry;

const portalEntry = (
  id: string,
  overrides: Partial<ProviderEntry> = {},
): ProviderEntry =>
  oidcEntry(id, { awsDeployment: portalDeployment(), ...overrides });

const settings = (providers: ProviderEntry[]): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const connectAction = (id: string): TrustedProviderExtensionAction =>
  ({
    protocolVersion: 1,
    requestId: "connect-1",
    type: "CONNECT_CONFIGURATION_PROVIDER",
    payload: { providerId: id },
  }) as unknown as TrustedProviderExtensionAction;

const memoryArea = () => {
  const items = new Map<string, unknown>();
  const area = {
    get: async (keys: string | string[] | null) => {
      const names =
        keys === null
          ? [...items.keys()]
          : typeof keys === "string"
            ? [keys]
            : keys;
      return Object.fromEntries(
        names
          .filter((key) => items.has(key))
          .map((key) => [key, structuredClone(items.get(key))]),
      );
    },
    set: async (values: Record<string, unknown>) => {
      for (const [key, value] of Object.entries(values)) {
        items.set(key, structuredClone(value));
      }
    },
    remove: async (keys: string | string[]) => {
      for (const key of typeof keys === "string" ? [keys] : keys) {
        items.delete(key);
      }
    },
  };
  return { items, area };
};

const issuingIni = (providerId: string): string =>
  [
    `[profile ${TARGET.profileName}]`,
    "sso_account_id = 111122223333",
    "sso_role_name = ExampleAdmin",
    `sws_source = ${providerId}`,
  ].join("\n");

const harness = async (
  options: {
    providers?: ProviderEntry[];
    permissionsGranted?: boolean;
    whoAmIStatus?: number;
    activeIni?: string;
    manualIni?: string;
  } = {},
) => {
  const providers = options.providers ?? [portalEntry("portal-config")];
  const seed =
    options.activeIni ?? issuingIni(providers[0]?.id ?? "portal-config");
  const granted = options.permissionsGranted ?? true;
  const windowCreate = vi.fn<
    (options: {
      url?: string;
      type?: string;
      focused?: boolean;
    }) => Promise<{ id: number }>
  >(async () => ({ id: 7 }));
  const windowRemove = vi.fn<(windowId: number) => Promise<void>>(
    async () => undefined,
  );
  const contains = vi.fn<(o: { origins: string[] }) => Promise<boolean>>(
    async () => granted,
  );
  const request = vi.fn<(o: { origins: string[] }) => Promise<boolean>>(
    async () => granted,
  );
  const updateDynamicRules = vi.fn(async () => undefined);
  const local = memoryArea();
  const session = memoryArea();
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: (path: string) => "chrome-extension://test-extension/" + path,
      },
      permissions: { contains, request },
      declarativeNetRequest: { updateDynamicRules },
      windows: {
        getCurrent: async () => ({}),
        create: windowCreate,
        remove: windowRemove,
        onRemoved: { addListener: () => undefined },
        onBoundsChanged: { addListener: () => undefined },
      },
      storage: {
        local: local.area,
        session: session.area,
      },
    },
  });

  let whoAmIStatus = options.whoAmIStatus ?? 200;
  const setWhoAmI = (status: number): void => {
    whoAmIStatus = status;
  };
  let registrationCount = 0;
  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => {
    const url = String(input);
    void init;
    if (url.endsWith("/api/portal/token/whoAmI")) {
      return Promise.resolve(
        whoAmIStatus === 200
          ? json({ expireDate: SESSION_END })
          : json({ message: "example" }, whoAmIStatus),
      );
    }
    if (url.includes("/api/portal/federation/credentials?")) {
      return Promise.resolve(
        json({
          roleCredentials: {
            accessKeyId: "example-access-key-id",
            secretAccessKey: "example-secret-access-key",
            sessionToken: "example-session-token",
            expiration: NOW + 3_600_000,
          },
        }),
      );
    }
    if (url.includes("/api/portal/instance/appinstances?")) {
      return Promise.resolve(
        json({
          paginationToken: null,
          result: [
            {
              id: "ins-example0000000001",
              name: "example-dev",
              description: "",
              applicationId: "app-example",
              applicationName: "AWS Account",
              icon: "",
              searchMetadata: {
                AccountId: "210987654321",
                AccountName: "example-dev",
                AccountEmail: "dev@example.com",
              },
            },
          ],
        }),
      );
    }
    if (url.includes("/profiles?")) {
      return Promise.resolve(
        json({
          paginationToken: null,
          result: [
            {
              id: "p-example",
              name: "ExampleRole",
              description: "",
              protocol: "SAML",
              relayState: "",
              url: "",
            },
          ],
        }),
      );
    }
    if (
      url.startsWith(
        "https://signin.aws.amazon.com/federation?Action=getSigninToken",
      )
    ) {
      return Promise.resolve(json({ SigninToken: "example-signin-token" }));
    }
    if (url.includes("/client/register")) {
      registrationCount += 1;
      return Promise.resolve(
        json({
          clientId: `client-id-${registrationCount}`,
          clientSecret: `client-secret-${registrationCount}`,
          clientIdIssuedAt: 1_800_000_000,
          clientSecretExpiresAt: 1_900_000_000,
        }),
      );
    }
    if (url.endsWith("/token")) {
      return Promise.resolve(
        json({
          accessToken: "access-token",
          tokenType: "Bearer",
          expiresIn: 3600,
          refreshToken: "refresh-token",
        }),
      );
    }
    if (url.endsWith("/api/portal/user")) {
      return Promise.resolve(
        json({
          email: "user@example.com",
          name: "Example User",
          identityStoreUserId: "example-user-id",
        }),
      );
    }
    return Promise.reject(new Error("network disabled in tests"));
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: fetchMock,
  });

  const runtimes = new Map<string, ProviderAuthRuntime>();
  const slotFor = (id: string) => ({
    read: async () => runtimes.get(id) ?? null,
    write: async (value: ProviderAuthRuntime) => {
      runtimes.set(id, value);
    },
    clear: async () => {
      runtimes.delete(id);
    },
    readLastFailure: async () => null,
    writeLastFailure: async () => undefined,
  });
  const authRuntime = {
    for: (id: string) => slotFor(id),
    clear: async (id: string) => {
      runtimes.delete(id);
    },
  };

  let active: ActiveConfiguration | null = null;
  const configuration: ConfigurationRepository = {
    read: async () => active,
    write: async (value) => {
      active = value;
    },
  };
  const script: ProviderSourceScriptGateway = {
    compose: async () => ({ ok: true, rawIni: seed }),
  };
  const history = {
    signedInBefore: vi.fn(async () => false),
    remember: vi.fn<(providerId: string, at: number) => Promise<void>>(
      async () => undefined,
    ),
    forget: vi.fn<(providerId: string) => Promise<void>>(async () => undefined),
  };
  const events: ProviderDiagnosticEvent[] = [];
  const authorized = vi.fn<(providerId: string) => Promise<void>>(
    async () => undefined,
  );

  const configurationService = new ConfigurationService(configuration);
  const seeded = await configurationService.activateProvided(seed);
  if (!seeded.ok) {
    throw new Error("seed configuration did not activate");
  }

  const controller = new ProviderRuntimeController(
    configurationService,
    {
      read: async () => settings(providers),
      write: async () => undefined,
    },
    {
      read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
      write: async () => undefined,
    },
    authRuntime,
    script,
    options.manualIni === undefined
      ? undefined
      : {
          read: async () => options.manualIni ?? null,
          write: async () => undefined,
          writable: async () => true,
        },
    undefined,
    sink(events),
    {
      read: async () => [],
      write: async () => undefined,
      clear: async () => undefined,
    },
    () => NOW,
    {
      recordFetch: async () => undefined,
      authorized,
    },
    undefined,
    undefined,
    history,
  );
  await controller.initialize();

  const authorizeUrlOf = (index: number): URL => {
    const url = new URL(String(windowCreate.mock.calls[index]?.[0]?.url));
    if (url.protocol === "chrome-extension:") {
      const next = new URLSearchParams(url.hash.slice(1)).get("next");
      if (next === null) throw new Error("notice without next");
      return new URL(next);
    }
    return url;
  };
  const stateOf = (index: number): string => {
    const state = authorizeUrlOf(index).searchParams.get("state");
    if (state === null) throw new Error("authorize URL without state");
    return state;
  };

  const signIn = async (): Promise<void> => {
    const opened = windowCreate.mock.calls.length;
    const press = controller.authorizeIssuing(TARGET);
    if (press === null) {
      throw new Error("no connection to sign in");
    }
    await vi.waitFor(() =>
      expect(windowCreate).toHaveBeenCalledTimes(opened + 1),
    );
    const answer = await controller.completeIdentityCenterAuthorization({
      state: stateOf(opened),
      code: "authorization-code",
    });
    expect(answer).toEqual({ ok: true });
    await press;
  };

  const issue = async (profileName = TARGET.profileName) => {
    const choice = await controller.issuingFor(profileName);
    if (choice.kind !== "issuer") {
      throw new Error(`no issuer: ${choice.kind}`);
    }
    return choice.issuer.issue({
      accountId: "210987654321",
      roleName: "ExampleAdmin",
      destination: "https://console.aws.amazon.com/",
    });
  };

  const urls = (): string[] =>
    fetchMock.mock.calls.map(([input]) => String(input));

  return {
    controller,
    windowCreate,
    windowRemove,
    contains,
    request,
    updateDynamicRules,
    fetchMock,
    runtimes,
    history,
    authorized,
    session: session.items,
    setWhoAmI,
    signIn,
    issue,
    urls,
  };
};

const pathOf = (request: unknown): string => (request as { path: string }).path;
const originOf = (request: unknown): string =>
  (request as { origin: string }).origin;

describe("Provider controller wiring per Identity Center method", () => {
  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout"],
      now: NOW,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(globalThis, "chrome");
    Reflect.deleteProperty(globalThis, "fetch");
    vi.restoreAllMocks();
  });

  it("builds a portal entry without the OIDC machinery", async () => {
    const portalOnly = await harness({
      providers: [portalEntry("portal-config")],
    });
    expect(
      await portalOnly.controller.identityCenterRegionFor(TARGET.profileName),
    ).toBe("us-east-1");
    expect(
      await portalOnly.controller.issuingFor(TARGET.profileName),
    ).toMatchObject({ kind: "issuer", providerId: "portal-config" });
    expect(
      await portalOnly.controller.authSummary("portal-config"),
    ).toMatchObject({
      method: "identity-center",
      phase: "idle",
      authState: "not-connected",
      expiresAt: null,
    });
    Reflect.deleteProperty(globalThis, "chrome");
    Reflect.deleteProperty(globalThis, "fetch");

    const providers = [oidcEntry("oidc-config"), portalEntry("portal-config")];
    const mixed = await harness({ providers });
    await expect(
      mixed.controller.saveSettings(settings(providers)),
    ).resolves.toBeUndefined();
    await expect(
      mixed.controller.connect(connectAction("portal-config")),
    ).resolves.toMatchObject({ ok: true });
    expect(mixed.windowCreate).not.toHaveBeenCalled();
    expect(mixed.urls()).toContain(PORTAL + "/api/portal/token/whoAmI");
  });

  it("connects on a live portal session without a window or an OIDC client", async () => {
    const harnessed = await harness();
    await expect(
      harnessed.controller.connect(connectAction("portal-config")),
    ).resolves.toMatchObject({ ok: true, status: { phase: "success" } });
    expect(harnessed.runtimes.get("portal-config")).toEqual({
      schemaVersion: 1,
      providerId: "portal-config",
      authorizationState: null,
      opaqueToken: null,
      proofKey: null,
      issuedAt: NOW,
      expiresAt: SESSION_END,
    });
    await flush();
    expect(harnessed.urls()).toEqual([
      PORTAL + "/api/portal/token/whoAmI",
      PORTAL + "/api/portal/user",
    ]);
    expect(harnessed.windowCreate).not.toHaveBeenCalled();
    expect(harnessed.windowRemove).not.toHaveBeenCalled();
    expect(harnessed.updateDynamicRules).not.toHaveBeenCalled();
    expect(harnessed.session.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
    expect(harnessed.session.has(IDENTITY_CENTER_CLIENTS_KEY)).toBe(false);

    expect(harnessed.history.remember).toHaveBeenCalledWith(
      "portal-config",
      NOW,
    );
    expect(harnessed.authorized).toHaveBeenCalledTimes(1);
    expect(harnessed.authorized).toHaveBeenCalledWith("portal-config");
    const asked = harnessed.contains.mock.calls.flatMap(([o]) => o.origins);
    expect(asked).toContain(PORTAL + "/*");
    expect(asked).not.toContain("https://oidc.us-east-1.amazonaws.com/*");
    expect(
      await harnessed.controller.authSummary("portal-config"),
    ).toMatchObject({
      phase: "success",
      authState: "connected",
      expiresAt: SESSION_END,
    });
  });

  it("stops before the portal when host permission is refused", async () => {
    const harnessed = await harness({ permissionsGranted: false });
    await expect(
      harnessed.controller.connect(connectAction("portal-config")),
    ).resolves.toMatchObject({
      ok: false,
      status: { failureCode: "PERMISSION_DENIED" },
    });
    expect(harnessed.fetchMock).not.toHaveBeenCalled();
    expect(harnessed.request).toHaveBeenCalledTimes(1);
    expect(harnessed.request.mock.calls[0]?.[0].origins).toContain(
      PORTAL + "/*",
    );
  });

  it("opens the portal in the approval window on a press without a session and closes it once signed in", async () => {
    const harnessed = await harness({ whoAmIStatus: 401 });
    const press = harnessed.controller.authorizeIssuing(TARGET);
    expect(press).not.toBeNull();
    await vi.waitFor(() =>
      expect(harnessed.windowCreate).toHaveBeenCalledTimes(1),
    );
    expect(harnessed.windowCreate.mock.calls[0]?.[0]).toMatchObject({
      url: PORTAL + "/",
      type: "popup",
      focused: true,
    });
    await vi.waitFor(async () =>
      expect(
        await harnessed.controller.authSummary("portal-config"),
      ).toMatchObject({
        phase: "awaiting-approval",
        approval: { deadline: NOW + IDENTITY_CENTER_AUTHORIZATION_TTL_MS },
      }),
    );
    expect(harnessed.session.has(IDENTITY_CENTER_APPROVAL_WINDOW_KEY)).toBe(
      true,
    );

    harnessed.setWhoAmI(200);
    await vi.advanceTimersByTimeAsync(PORTAL_SIGN_IN_POLL_MS);
    await expect(press).resolves.toEqual({ ok: true });
    expect(harnessed.windowRemove).toHaveBeenCalledWith(7);
    expect(harnessed.session.has(IDENTITY_CENTER_APPROVAL_WINDOW_KEY)).toBe(
      false,
    );
    expect(harnessed.windowCreate).toHaveBeenCalledTimes(1);
    expect(harnessed.authorized).toHaveBeenCalledTimes(1);
    expect(
      harnessed
        .urls()
        .some(
          (url) => url.includes("/client/register") || url.includes("oidc."),
        ),
    ).toBe(false);
  });

  it.each([
    {
      overrides: { sources: ["identity-center"] },
      result: { ok: true, status: { phase: "success" } },
      after: [
        PORTAL +
          "/api/portal/instance/appinstances?max_result=1&resource_type=AWS_ACCOUNT",
        PORTAL + "/api/portal/user",
      ],
    },
    {
      overrides: {
        sources: ["s3"],
        bucket: "sanitized-config-bucket",
        key: "workspace/config.ini",
        fetchIdentity: null,
      },
      result: { ok: false, status: { failureCode: "PROVIDER_UNAVAILABLE" } },
      after: [],
    },
    {
      overrides: {
        sources: ["s3"],
        bucket: "sanitized-config-bucket",
        key: "workspace/config.ini",
        fetchIdentity: {
          accountId: "210987654321",
          rolePatterns: ["ExampleRole"],
        },
      },
      result: { ok: true, status: { phase: "success" } },
      after: [
        PORTAL +
          "/api/portal/federation/credentials?account_id=210987654321&role_name=ExampleRole",
        PORTAL + "/api/portal/user",
      ],
    },
  ] as Array<{
    overrides: Partial<ProviderEntry>;
    result: Record<string, unknown>;
    after: string[];
  }>)(
    "falls back by the entry's sources when whoAmI fails ($after)",
    async ({ overrides, result, after }) => {
      const harnessed = await harness({
        providers: [portalEntry("portal-config", overrides)],
        whoAmIStatus: 500,
      });
      await expect(
        harnessed.controller.connect(connectAction("portal-config")),
      ).resolves.toMatchObject(result);
      await flush();
      expect(harnessed.urls().slice(1)).toEqual(after);
    },
  );

  it.each([
    { rolePatterns: ["User*", "ExampleRole"], keys: ["users", "groups"] },
    {
      rolePatterns: ["User*", "ExampleRole", "ExampleRole"],
      keys: ["users", "groups", "again"],
    },
  ])(
    "reads the S3 key of the pattern that matched ($keys)",
    async ({ rolePatterns, keys }) => {
      const harnessed = await harness({
        providers: [
          portalEntry("portal-config", {
            sources: ["s3"],
            bucket: "example-bucket",
            key: keys,
            fetchIdentity: { accountId: "210987654321", rolePatterns },
          }),
        ],
      });
      await harnessed.controller.connect(connectAction("portal-config"));
      await harnessed.controller.refreshProvider("portal-config");
      const objects = harnessed.fetchMock.mock.calls
        .map(([input]) => String(input))
        .filter((url) => url.includes(".s3."));
      expect(new Set(objects)).toEqual(
        new Set([
          "https://example-bucket.s3.ap-northeast-1.amazonaws.com/groups",
        ]),
      );
    },
  );

  it("gives each portal entry one transport for session, credentials and listing", async () => {
    const getJson = vi.spyOn(
      FetchIdentityCenterPortalTransport.prototype,
      "getJson",
    );
    const harnessed = await harness({
      providers: [
        portalEntry("portal-config"),
        portalEntry("portal-other", {
          awsDeployment: portalDeployment(PORTAL_B),
        }),
      ],
    });
    await expect(
      harnessed.controller.connect(connectAction("portal-config")),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      harnessed.controller.connect(connectAction("portal-other")),
    ).resolves.toMatchObject({ ok: true });
    await expect(harnessed.issue()).resolves.toMatchObject({
      ok: true,
      expiresAt: NOW + 3_600_000,
    });
    await harnessed.controller.refreshProvider("portal-config");
    await flush();

    const calls = getJson.mock.calls.map(([request], index) => ({
      origin: originOf(request),
      path: pathOf(request),
      context: getJson.mock.contexts[index],
    }));
    const first = calls.filter((call) => call.origin === PORTAL);
    const second = calls.filter((call) => call.origin === PORTAL_B);
    const firstPaths = first.map((call) => call.path);
    expect(firstPaths).toContain("/api/portal/token/whoAmI");
    expect(firstPaths).toContain("/api/portal/federation/credentials");
    expect(firstPaths).toContain("/api/portal/instance/appinstances");
    expect(firstPaths).toContain("/api/portal/user");
    expect(new Set(first.map((call) => call.context)).size).toBe(1);
    expect(second.length).toBeGreaterThan(0);
    expect(second.map((call) => call.path)).toContain("/api/portal/user");
    expect(new Set(second.map((call) => call.context)).size).toBe(1);
    expect(first[0]?.context).not.toBe(second[0]?.context);
    expect(harnessed.windowCreate).not.toHaveBeenCalled();

    const signin = harnessed.fetchMock.mock.calls.find(([input]) =>
      String(input).startsWith(
        "https://signin.aws.amazon.com/federation?Action=getSigninToken",
      ),
    );
    expect(signin?.[1]).toMatchObject({
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
    });
    expect(signin?.[1]?.signal).toBeInstanceOf(AbortSignal);
  });

  it("issues each profile through the portal its sso-session names", async () => {
    const ini = [
      "[sso-session portal-a]",
      `sso_start_url = ${PORTAL}`,
      "sso_region = us-east-1",
      "[sso-session portal-b]",
      `sso_start_url = ${PORTAL_B}`,
      "sso_region = us-east-1",
      "[sso-session portal-c]",
      "sso_start_url = https://other.awsapps.com/start",
      "sso_region = us-east-1",
      "[profile example-admin]",
      "sso_session = portal-a",
      "sso_account_id = 111122223333",
      "sso_role_name = ExampleAdmin",
      "[profile other-admin]",
      "sso_session = portal-b",
      "sso_account_id = 111122223333",
      "sso_role_name = ExampleAdmin",
      "[profile third-admin]",
      "sso_session = portal-c",
      "sso_account_id = 111122223333",
      "sso_role_name = ExampleAdmin",
    ].join("\n");
    const harnessed = await harness({
      providers: [
        portalEntry("portal-config"),
        portalEntry("portal-other", {
          awsDeployment: portalDeployment(PORTAL_B),
        }),
      ],
      activeIni: ini,
      manualIni: ini,
    });
    const { controller } = harnessed;
    await expect(
      controller.connect(connectAction("portal-config")),
    ).resolves.toMatchObject({ ok: true });
    await expect(
      controller.connect(connectAction("portal-other")),
    ).resolves.toMatchObject({ ok: true });

    expect(await controller.issuingFor("other-admin")).toMatchObject({
      kind: "issuer",
      providerId: "portal-other",
    });
    await expect(harnessed.issue("other-admin")).resolves.toMatchObject({
      ok: true,
      expiresAt: NOW + 3_600_000,
    });
    const credentials = harnessed
      .urls()
      .filter((url) => url.includes("/api/portal/federation/credentials?"));
    expect(credentials.length).toBeGreaterThan(0);
    expect(credentials.every((url) => url.startsWith(PORTAL_B + "/"))).toBe(
      true,
    );
    expect(credentials.filter((url) => url.startsWith(PORTAL + "/"))).toEqual(
      [],
    );

    expect(await controller.issuingFor("third-admin")).toEqual({
      kind: "no-connection",
    });
    expect(await controller.identityCenterRegionFor("third-admin")).toBeNull();
    expect(harnessed.windowCreate).not.toHaveBeenCalled();
  });

  it("wires an OIDC entry through one protocol transport as before", async () => {
    const createToken = vi.spyOn(
      FetchIdentityCenterProtocolTransport.prototype,
      "createToken",
    );
    const getRoleCredentials = vi.spyOn(
      FetchIdentityCenterProtocolTransport.prototype,
      "getRoleCredentials",
    );
    const listAccounts = vi.spyOn(
      FetchIdentityCenterProtocolTransport.prototype,
      "listAccounts",
    );
    const getJson = vi.spyOn(
      FetchIdentityCenterPortalTransport.prototype,
      "getJson",
    );
    const harnessed = await harness({ providers: [oidcEntry("s3-config")] });
    await harnessed.signIn();
    await harnessed.issue();
    await harnessed.controller.refreshProvider("s3-config");

    expect(createToken).toHaveBeenCalled();
    expect(getRoleCredentials).toHaveBeenCalled();
    expect(listAccounts).toHaveBeenCalled();
    expect(
      new Set([
        ...createToken.mock.contexts,
        ...getRoleCredentials.mock.contexts,
        ...listAccounts.mock.contexts,
      ]).size,
    ).toBe(1);
    expect(getJson).not.toHaveBeenCalled();
  });

  it("leaves no stale connection when the method changes", async () => {
    const harnessed = await harness({ providers: [oidcEntry("s3-config")] });
    const { controller } = harnessed;

    await controller.saveSettings(settings([portalEntry("s3-config")]));
    await expect(
      controller.connect(connectAction("s3-config")),
    ).resolves.toMatchObject({ ok: true });
    expect(harnessed.urls()).toContain(PORTAL + "/api/portal/token/whoAmI");
    expect(
      harnessed.urls().some((url) => url.includes("/client/register")),
    ).toBe(false);

    await controller.saveSettings(
      settings([oidcEntry("s3-config", { enabled: false })]),
    );
    expect(await controller.authSummary("s3-config")).toMatchObject({
      phase: null,
      authState: "not-connected",
    });

    await controller.saveSettings(settings([oidcEntry("s3-config")]));
    expect(await controller.authSummary("s3-config")).toMatchObject({
      phase: "idle",
    });
  });
});
