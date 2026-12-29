import { afterEach, describe, expect, it, vi } from "vitest";

import {
  CachedSourceScript,
  type ScriptInputs,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import { IDENTITY_CENTER_REDIRECT_URI } from "../src/domain/identity-center-authorization";
import { PKCE_VALUE_PATTERN } from "../src/domain/identity-center-pkce";
import type {
  ProviderAuthRuntime,
  ProviderBootstrapSettings,
} from "../src/domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  enabledProviderSources,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { validateProviderExtensionAction } from "../src/shared/provider-messages";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";

const now = 1_753_574_400_000;

const deployment = (
  overrides: Partial<AwsCredentialDeployment> = {},
): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: "https://alpha.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
  ...overrides,
});

const alpha = (): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment(),
  fetchIdentity: {
    accountId: "111122223333",
    rolePatterns: ["AlphaRole"],
  },
  derivedFrom: null,
});

const beta = (): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-beta0000",
  name: "Beta",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "us-east-1",
  bucket: "beta-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment({
    startUrl: "https://beta.awsapps.com/start",
    oidcRegion: "us-east-1",
  }),
  fetchIdentity: {
    accountId: "210987654321",
    rolePatterns: ["BetaRole"],
  },
  derivedFrom: null,
});

const chromeStub = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: { contains: async () => true, request: async () => true },
      tabs: { create: async () => ({ id: 1 }), remove: async () => undefined },
    },
  });
};

const offlineFetch = (): void => {
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () => {
      throw new Error("network disabled in tests");
    },
  });
};

class MemoryArea {
  value: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(items));
  }
  async remove(key: string): Promise<void> {
    delete this.value[key];
  }
}

const controllerWith = (
  settings: ProviderIntegrationSettings,
  cacheArea: MemoryArea,
  failWrite = false,
) => {
  const events: ProviderDiagnosticEvent[] = [];
  let active: ActiveConfiguration | null = null;
  const configuration: ConfigurationRepository = {
    async read() {
      return active;
    },
    async write(value) {
      active = value;
    },
  };
  let stored = structuredClone(settings);
  let bootstrap: ProviderBootstrapSettings = {
    schemaVersion: 1,
    selectedProviderId: null,
  };
  const runtimes = new Map<string, ProviderAuthRuntime>();
  const repository = new ChromeStorageScriptCacheRepository(cacheArea);
  const runner: ScriptRunner = {
    async run(input) {
      return {
        ok: true,
        rawIni: input.sources
          .map((source) => `[profile ${source.providerId}]`)
          .join("\n"),
      };
    },
  };
  const inputs: ScriptInputs = {
    scriptSha256: async () => "a".repeat(64),
    providerSources: async () => enabledProviderSources(stored),
  };
  const script = new CachedSourceScript(
    runner,
    repository,
    inputs,
    undefined,
    () => now,
  );
  const controller = new ProviderRuntimeController(
    new ConfigurationService(configuration),
    {
      async read() {
        return structuredClone(stored);
      },
      async write(value) {
        if (failWrite) throw new Error("write failed");
        stored = structuredClone(value);
      },
    },
    {
      async read() {
        return bootstrap;
      },
      async write(value) {
        bootstrap = value;
      },
    },
    {
      for: (providerId: string) => ({
        async read() {
          return runtimes.get(providerId) ?? null;
        },
        async write(value: ProviderAuthRuntime) {
          runtimes.set(providerId, value);
        },
        async clear() {
          runtimes.delete(providerId);
        },
        async readLastFailure() {
          return null;
        },
        async writeLastFailure() {},
      }),
      async clear(providerId: string) {
        runtimes.delete(providerId);
      },
    },
    script,
    undefined,
    undefined,
    {
      async read() {
        return [...events];
      },
      async append(event) {
        events.push(event);
      },
      async clear() {
        events.length = 0;
      },
    },
    {
      async read() {
        return [];
      },
      async write() {},
      async clear() {},
    },
    () => now,
  );
  return { controller, getStored: () => stored };
};

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const readyController = async (
  providers: ProviderEntry[],
  failWrite = false,
) => {
  const harness = controllerWith(
    settingsOf(providers),
    new MemoryArea(),
    failWrite,
  );
  await harness.controller.initialize();
  return harness;
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("organization hooks: settings listeners", () => {
  it("calls a settings listener once at start-up, after the settings are loaded", async () => {
    chromeStub();
    offlineFetch();
    const seen: Array<ProviderIntegrationSettings | null> = [];
    const harness = controllerWith(settingsOf([beta()]), new MemoryArea());
    harness.controller.onSettingsChanged(() =>
      seen.push(harness.controller.publicSettings()),
    );

    await harness.controller.initialize();

    expect(await harness.controller.whenReady()).toEqual({ ok: true });
    expect(seen).toEqual([settingsOf([beta()])]);
  });

  it("gives a settings listener the saved settings", async () => {
    chromeStub();
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);
    const seen: Array<ProviderIntegrationSettings | null> = [];
    controller.onSettingsChanged(() => seen.push(controller.publicSettings()));

    await controller.saveSettings(settingsOf([beta()]));

    expect(seen).toEqual([settingsOf([beta()])]);
  });

  it("keeps the save and the other listeners when one listener throws or rejects", async () => {
    chromeStub();
    offlineFetch();
    const { controller, getStored } = await readyController([alpha(), beta()]);
    const recorded = vi.fn();
    controller.onSettingsChanged(() => {
      throw new Error("listener failed");
    });
    controller.onSettingsChanged(() => Promise.reject(new Error("rejected")));
    controller.onSettingsChanged(recorded);

    await expect(
      controller.saveSettings(settingsOf([beta()])),
    ).resolves.toBeUndefined();

    expect(getStored().providers).toEqual([beta()]);
    expect(recorded).toHaveBeenCalledTimes(1);
  });

  it("resolves the save while a settings listener never settles", async () => {
    chromeStub();
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);
    controller.onSettingsChanged(() => new Promise<void>(() => undefined));

    await expect(
      controller.saveSettings(settingsOf([beta()])),
    ).resolves.toBeUndefined();
  });

  it("calls no settings listener when the save fails", async () => {
    chromeStub();
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()], true);
    const recorded = vi.fn();
    controller.onSettingsChanged(recorded);

    await expect(controller.saveSettings(settingsOf([beta()]))).rejects.toThrow(
      "write failed",
    );
    expect(recorded).not.toHaveBeenCalled();
  });
});

describe("organization hooks: role credentials per provider", () => {
  it("returns a gateway for each enabled s3 provider and null for an unknown id", async () => {
    chromeStub();
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);

    expect(
      controller.organizationRoleCredentials("s3-alpha000"),
    ).not.toBeNull();
    expect(
      controller.organizationRoleCredentials("s3-beta0000"),
    ).not.toBeNull();
    expect(controller.organizationRoleCredentials("unknown")).toBeNull();
  });

  it("returns a gateway for a provider that signs in through a portal session", async () => {
    chromeStub();
    offlineFetch();
    const portal = {
      ...alpha(),
      awsDeployment: deployment({ method: "portal-session" }),
    } as Extract<ProviderEntry, { kind: "s3" }>;
    const { controller } = await readyController([portal]);

    expect(
      controller.organizationRoleCredentials("s3-alpha000"),
    ).not.toBeNull();
  });

  it("returns null for a provider a save removed or disabled", async () => {
    chromeStub();
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);

    await controller.saveSettings(settingsOf([beta()]));
    expect(controller.organizationRoleCredentials("s3-alpha000")).toBeNull();

    await controller.saveSettings(
      settingsOf([{ ...alpha(), enabled: false }, beta()]),
    );
    expect(controller.organizationRoleCredentials("s3-alpha000")).toBeNull();
    expect(
      controller.organizationRoleCredentials("s3-beta0000"),
    ).not.toBeNull();
  });

  it("returns null for loopback and project entries", async () => {
    chromeStub();
    offlineFetch();
    const loopback = {
      id: "loop",
      name: "loop",
      kind: "loopback",
      enabled: true,
      endpoint: "http://127.0.0.1:8765/loop",
    } as ProviderEntry;
    const project = {
      id: "projects",
      name: "Projects",
      kind: "project",
      enabled: true,
    } as ProviderEntry;
    const { controller } = await readyController([loopback, project]);

    expect(controller.organizationRoleCredentials("loop")).toBeNull();
    expect(controller.organizationRoleCredentials("projects")).toBeNull();
  });

  it("returns a new gateway for a kept provider after a save", async () => {
    chromeStub();
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);
    const before = controller.organizationRoleCredentials("s3-alpha000");

    await controller.saveSettings(settingsOf([alpha(), beta()]));

    const after = controller.organizationRoleCredentials("s3-alpha000");
    expect(after).not.toBeNull();
    expect(after).not.toBe(before);
  });
});

const NOW = 1_800_000_000_000;

const until = async (condition: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 100 && !condition(); attempt += 1) {
    await new Promise((done) => setTimeout(done, 5));
  }
};

const pause = (): Promise<void> => new Promise((done) => setTimeout(done, 20));

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const memoryArea = () => {
  const values = new Map<string, unknown>();
  return {
    values,
    async get(key: string): Promise<Record<string, unknown>> {
      return values.has(key) ? { [key]: values.get(key) } : {};
    },
    async set(items: Record<string, unknown>): Promise<void> {
      for (const [key, value] of Object.entries(items)) {
        values.set(key, structuredClone(value));
      }
    },
    async remove(key: string): Promise<void> {
      values.delete(key);
    },
  };
};

const sink = (events: ProviderDiagnosticEvent[]) => ({
  read: async () => [...events],
  append: async (event: ProviderDiagnosticEvent) => {
    events.push(event);
  },
  clear: async () => {
    events.length = 0;
  },
});

const signInSettings = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [
    {
      id: "s3-config",
      name: "identity-center",
      kind: "s3",
      sources: ["identity-center"],
      enabled: true,
      region: "ap-northeast-1",
      bucket: "",
      key: "",
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start",
        oidcRegion: "ap-northeast-1",
      },
      fetchIdentity: null,
      derivedFrom: null,
    },
  ],
});

const signInHarness = async () => {
  const windowCreate = vi.fn<
    (options: { url?: string }) => Promise<{ id: number }>
  >(async () => ({ id: 7 }));
  const local = memoryArea();
  const session = memoryArea();
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: (path: string) => "chrome-extension://test-extension/" + path,
      },
      permissions: {
        contains: async () => true,
        request: async () => true,
      },
      declarativeNetRequest: {
        updateDynamicRules: vi.fn(async () => undefined),
      },
      windows: {
        getCurrent: async () => ({}),
        create: windowCreate,
        remove: async () => undefined,
        onRemoved: { addListener: () => undefined },
        onBoundsChanged: { addListener: () => undefined },
      },
      storage: { local, session },
    },
  });

  const tokenBodies: Array<Record<string, unknown>> = [];
  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/client/register")) {
      return Promise.resolve(
        json({
          clientId: "client-id",
          clientSecret: "client-secret",
          clientIdIssuedAt: 1_800_000_000,
          clientSecretExpiresAt: 1_900_000_000,
        }),
      );
    }
    if (url.includes("/token")) {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      tokenBodies.push(body);
      if (body.grantType !== "authorization_code") {
        return Promise.reject(new Error("unexpected grant"));
      }
      return Promise.resolve(
        json({
          accessToken: "access-token",
          tokenType: "Bearer",
          expiresIn: 3600,
          refreshToken: "refresh-token",
        }),
      );
    }
    if (url.includes("/assignment/accounts"))
      return Promise.resolve(json({ accountList: [] }));
    if (url.includes("/assignment/roles"))
      return Promise.resolve(json({ roleList: [] }));
    return Promise.reject(new Error("network disabled in tests"));
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: fetchMock,
  });

  let runtime: ProviderAuthRuntime | null = null;
  let lastFailure: string | null = null;
  const clearRuntime = async () => {
    runtime = null;
    lastFailure = null;
  };
  const authRuntime = {
    for: () => ({
      read: async () => runtime,
      write: async (value: ProviderAuthRuntime) => {
        runtime = value;
      },
      clear: clearRuntime,
      readLastFailure: async () =>
        lastFailure === null
          ? null
          : {
              schemaVersion: 1 as const,
              providerId: "s3-config",
              code: lastFailure,
              at: NOW,
            },
      writeLastFailure: async (value: { code: string }) => {
        lastFailure = value.code;
      },
    }),
    clear: clearRuntime,
  };

  let active: ActiveConfiguration | null = null;
  const configuration: ConfigurationRepository = {
    read: async () => active,
    write: async (value) => {
      active = value;
    },
  };
  const configurationService = new ConfigurationService(configuration);
  const script: ProviderSourceScriptGateway = {
    compose: async (candidates) => ({
      ok: true,
      rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
    }),
  };
  const history = {
    signedInBefore: vi.fn(async () => false),
    remember: vi.fn<(providerId: string, at: number) => Promise<void>>(
      async () => undefined,
    ),
    forget: vi.fn<(providerId: string) => Promise<void>>(async () => undefined),
  };
  const build = () =>
    new ProviderRuntimeController(
      configurationService,
      { read: async () => signInSettings(), write: async () => undefined },
      {
        read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
        write: async () => undefined,
      },
      authRuntime,
      script,
      undefined,
      undefined,
      sink([]),
      {
        read: async () => [],
        write: async () => undefined,
        clear: async () => undefined,
      },
      () => NOW,
      undefined,
      undefined,
      undefined,
      history,
    );
  const controller = build();
  await configurationService.activateProvided(
    [
      "[profile example-admin]",
      "sso_account_id = 111122223333",
      "sso_role_name = ExampleAdmin",
      "sws_source = s3-config",
      "",
    ].join("\n"),
  );
  await controller.initialize();

  const another = async (): Promise<ProviderRuntimeController> => {
    const second = build();
    await second.initialize();
    return second;
  };

  const fromOptions = (type: "CONNECT_CONFIGURATION_PROVIDER") => {
    const action = validateProviderExtensionAction(
      {
        protocolVersion: 1,
        requestId: `${type}-from-options`,
        type,
        payload: { providerId: "s3-config" },
      },
      {
        id: "test-extension",
        url: "chrome-extension://test-extension/options.html",
      },
    );
    if (!action) throw new Error("Trusted action unavailable");
    return action;
  };

  return { controller, another, windowCreate, tokenBodies, fromOptions };
};

type SignInHarness = Awaited<ReturnType<typeof signInHarness>>;

const authorizeUrlOf = (harnessed: SignInHarness): string =>
  String(harnessed.windowCreate.mock.calls[0]?.[0]?.url);

const expectAuthorizeUrl = (url: string): URLSearchParams => {
  const parsed = new URL(url);
  expect(parsed.origin).toBe("https://oidc.ap-northeast-1.amazonaws.com");
  expect(parsed.pathname).toBe("/authorize");
  const params = parsed.searchParams;
  expect(params.get("response_type")).toBe("code");
  expect(params.get("client_id")).toBe("client-id");
  expect(params.get("redirect_uri")).toBe(IDENTITY_CENTER_REDIRECT_URI);
  expect(params.get("code_challenge_method")).toBe("S256");
  expect(params.get("scopes")).toBe("sso:account:access");
  expect(params.get("state")).toMatch(PKCE_VALUE_PATTERN);
  expect(params.get("code_challenge")).toMatch(PKCE_VALUE_PATTERN);
  return params;
};

const signIn = async (harnessed: SignInHarness) => {
  const state = expectAuthorizeUrl(authorizeUrlOf(harnessed)).get("state");
  expect(state).toMatch(PKCE_VALUE_PATTERN);
  return harnessed.controller.completeIdentityCenterAuthorization({
    state: state!,
    code: "authorization-code",
  });
};

describe("organization hooks: sign-in listeners", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "chrome");
    Reflect.deleteProperty(globalThis, "fetch");
    vi.restoreAllMocks();
  });

  it("calls the sign-in listener once for a connect from the options page", async () => {
    const harnessed = await signInHarness();
    const signedIn = vi.fn<(providerId: string) => void>();
    harnessed.controller.onSignedIn(signedIn);

    const connecting = harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    expect(await signIn(harnessed)).toEqual({ ok: true });
    await connecting;

    expect(signedIn).toHaveBeenCalledTimes(1);
    expect(signedIn).toHaveBeenCalledWith("s3-config");
  });

  it("calls the sign-in listener of the controller that receives a cold callback", async () => {
    const harnessed = await signInHarness();
    void harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    const state = expectAuthorizeUrl(authorizeUrlOf(harnessed)).get("state");

    const second = await harnessed.another();
    const signedIn = vi.fn<(providerId: string) => void>();
    second.onSignedIn(signedIn);

    expect(
      await second.completeIdentityCenterAuthorization({
        state: state!,
        code: "authorization-code",
      }),
    ).toEqual({ ok: true });
    expect(signedIn).toHaveBeenCalledWith("s3-config");
  });

  it("asks again for the assigned roles only when a fresh answer is wanted", async () => {
    const harnessed = await signInHarness();
    const connecting = harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    expect(await signIn(harnessed)).toEqual({ ok: true });
    await connecting;
    const asked = () =>
      vi
        .mocked(fetch)
        .mock.calls.filter(([input]) =>
          String(input).includes("/assignment/roles"),
        ).length;

    await harnessed.controller.listAssignedRoles("s3-config", "111122223333");
    const held = asked();
    await harnessed.controller.listAssignedRoles("s3-config", "111122223333");
    expect(asked()).toBe(held);
    await harnessed.controller.listAssignedRoles(
      "s3-config",
      "111122223333",
      true,
    );
    expect(asked()).toBe(held + 1);
  });

  it("completes the sign-in when a sign-in listener throws or rejects", async () => {
    const harnessed = await signInHarness();
    const recorded = vi.fn<(providerId: string) => void>();
    harnessed.controller.onSignedIn(() => {
      throw new Error("listener failed");
    });
    harnessed.controller.onSignedIn(() =>
      Promise.reject(new Error("rejected")),
    );
    harnessed.controller.onSignedIn(recorded);

    const connecting = harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    expect(await signIn(harnessed)).toEqual({ ok: true });
    await connecting;
    await pause();

    expect(recorded).toHaveBeenCalledTimes(1);
    expect(
      harnessed.controller.organizationRoleCredentials("s3-config"),
    ).not.toBeNull();
  });
});
