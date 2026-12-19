import { createHash } from "node:crypto";

import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import {
  decodeApprovalNotice,
  type PressedTarget,
} from "../src/domain/approval-notice";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { validateProviderExtensionAction } from "../src/shared/provider-messages";
import { IDENTITY_CENTER_REDIRECT_URI } from "../src/domain/identity-center-authorization";
import {
  IDENTITY_CENTER_CLIENTS_KEY,
  IDENTITY_CENTER_PENDING_KEY,
} from "../src/infrastructure/identity-center-authorization-store";
import { PKCE_VALUE_PATTERN } from "../src/domain/identity-center-pkce";

// A press that starts a sign-in carries what was pressed and why, so the
// approval window opens on the extension's notice page rather than on a bare
// AWS page. A connect from the options page keeps opening the AWS page.

const NOW = 1_800_000_000_000;
const TARGET: PressedTarget = {
  profileName: "example-admin",
  roleName: "ExampleAdmin",
  account: "example-dev",
};

const until = async (condition: () => boolean): Promise<void> => {
  for (let attempt = 0; attempt < 100 && !condition(); attempt += 1) {
    await new Promise((done) => setTimeout(done, 5));
  }
};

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

const pause = (): Promise<void> => new Promise((done) => setTimeout(done, 20));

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

const settings = (): ProviderIntegrationSettings => ({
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
        startUrl: "https://sanitized.awsapps.com/start",
        oidcRegion: "ap-northeast-1",
      },
      fetchIdentity: null,
      derivedFrom: null,
    },
  ],
});

type Harness = Awaited<ReturnType<typeof harness>>;

const harness = async (options: {
  signedInBefore?: () => Promise<boolean>;
  lastFailure?: string | null;
  refusedRegistrations?: number;
  runtime?: ProviderAuthRuntime | null;
}) => {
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

  const registrations: string[] = [];
  const tokenBodies: Array<Record<string, unknown>> = [];
  let refusals = options.refusedRegistrations ?? 0;
  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url.includes("/client/register")) {
      registrations.push(url);
      if (refusals > 0) {
        refusals -= 1;
        return Promise.resolve(json({ error: "server_error" }, 500));
      }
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

  let runtime: ProviderAuthRuntime | null = options.runtime ?? null;
  let lastFailure: string | null = options.lastFailure ?? null;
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
  const script: ProviderSourceScriptGateway = {
    compose: async (candidates) => ({
      ok: true,
      rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
    }),
  };
  const history = {
    signedInBefore: vi.fn(options.signedInBefore ?? (async () => false)),
    remember: vi.fn<(providerId: string, at: number) => Promise<void>>(
      async () => undefined,
    ),
    forget: vi.fn<(providerId: string) => Promise<void>>(async () => undefined),
  };

  const configurationService = new ConfigurationService(configuration);
  const controller = new ProviderRuntimeController(
    configurationService,
    { read: async () => settings(), write: async () => undefined },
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
  await configurationService.activateProvided(
    [
      `[profile ${TARGET.profileName}]`,
      "sso_account_id = 111122223333",
      "sso_role_name = ExampleAdmin",
      "sws_source = s3-config",
      "",
    ].join("\n"),
  );
  await controller.initialize();

  const fromOptions = (
    type:
      | "CONNECT_CONFIGURATION_PROVIDER"
      | "CANCEL_CONFIGURATION_PROVIDER"
      | "DISCONNECT_CONFIGURATION_PROVIDER",
  ) => {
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

  return {
    controller,
    windowCreate,
    registrations,
    tokenBodies,
    history,
    fromOptions,
    local: local.values,
    session: session.values,
  };
};

// The notice the window was opened with, read back from its fragment.
const noticeOf = (harnessed: Harness, call = 0) => {
  const url = String(harnessed.windowCreate.mock.calls[call]?.[0]?.url);
  expect(
    url.startsWith("chrome-extension://test-extension/approval-notice.html#"),
  ).toBe(true);
  return decodeApprovalNotice(url.slice(url.indexOf("#") + 1));
};

const windowUrl = (harnessed: Harness, call = 0): unknown =>
  harnessed.windowCreate.mock.calls[call]?.[0]?.url;

const authorizeUrlOf = (harnessed: Harness, call = 0): string => {
  const url = String(windowUrl(harnessed, call));
  if (
    !url.startsWith("chrome-extension://test-extension/approval-notice.html#")
  ) {
    return url;
  }
  const notice = decodeApprovalNotice(url.slice(url.indexOf("#") + 1));
  expect(notice).not.toBeNull();
  return notice!.authorizeUrl;
};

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

const signIn = async (
  harnessed: Harness,
  call = 0,
  code = "authorization-code",
) => {
  const state = expectAuthorizeUrl(authorizeUrlOf(harnessed, call)).get(
    "state",
  );
  expect(state).toMatch(PKCE_VALUE_PATTERN);
  return harnessed.controller.completeIdentityCenterAuthorization({
    state: state!,
    code,
  });
};

describe("A press that starts a sign-in", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "chrome");
    Reflect.deleteProperty(globalThis, "fetch");
    vi.restoreAllMocks();
  });

  it("opens the notice with a first sign-in when this browser never signed in", async () => {
    const harnessed = await harness({});

    void harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    const notice = noticeOf(harnessed);
    expect(notice).toEqual({
      target: TARGET,
      reason: "first-sign-in",
      authorizeUrl: expect.any(String),
    });
    expectAuthorizeUrl(notice!.authorizeUrl);
    const fragment = new URL(String(windowUrl(harnessed))).hash.slice(1);
    expect(new URLSearchParams(fragment).has("code")).toBe(false);
  });

  it("opens the notice with not-kept when signed in before and the sign-in was lost", async () => {
    const harnessed = await harness({
      signedInBefore: async () => true,
    });

    void harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    expect(noticeOf(harnessed)?.reason).toBe("not-kept");
  });

  it("opens the AWS page directly when the access token lapsed", async () => {
    const harnessed = await harness({
      signedInBefore: async () => true,
      lastFailure: "AUTHORIZATION_EXPIRED",
    });

    void harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    expectAuthorizeUrl(String(windowUrl(harnessed)));
  });

  it("opens the AWS page directly after a fetch met a lapsed sign-in", async () => {
    const harnessed = await harness({
      signedInBefore: async () => true,
      runtime: {
        schemaVersion: 1,
        providerId: "s3-config",
        authorizationState: null,
        opaqueToken: null,
        proofKey: null,
        issuedAt: NOW - 3_600_000,
        expiresAt: NOW + 3_600_000,
      },
    });

    expect(await harnessed.controller.refreshProvider("s3-config")).toBe(false);
    expect(harnessed.windowCreate).not.toHaveBeenCalled();
    expect(
      (await harnessed.controller.authSummary("s3-config"))?.authState,
    ).toBe("expired");

    void harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    expectAuthorizeUrl(String(windowUrl(harnessed)));
  });

  it("keeps a first sign-in after a fetch for a provider never signed in", async () => {
    const harnessed = await harness({});

    expect(await harnessed.controller.refreshProvider("s3-config")).toBe(false);
    expect(
      (await harnessed.controller.authSummary("s3-config"))?.authState,
    ).toBe("not-connected");

    void harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    expect(noticeOf(harnessed)?.reason).toBe("first-sign-in");
  });

  it("opens the notice with required when the sign-in history cannot be read", async () => {
    const harnessed = await harness({
      signedInBefore: async () => {
        throw new Error("storage unavailable");
      },
    });

    void harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    expect(noticeOf(harnessed)?.reason).toBe("required");
  });

  it("opens the AWS page directly when the connect came from the options page", async () => {
    const harnessed = await harness({});

    void harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    expectAuthorizeUrl(String(windowUrl(harnessed)));
  });

  it("joins a connect already waiting for approval without a second window", async () => {
    const harnessed = await harness({});

    void harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    void harnessed.controller.authorizeIssuing(TARGET);
    await pause();

    expect(harnessed.registrations).toHaveLength(1);
    expect(harnessed.windowCreate).toHaveBeenCalledTimes(1);
    expectAuthorizeUrl(String(windowUrl(harnessed)));
  });

  it("starts one registration and one window for two presses in the same tick", async () => {
    const harnessed = await harness({});

    const first = harnessed.controller.authorizeIssuing(TARGET);
    const second = harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    await pause();

    expect(harnessed.registrations).toHaveLength(1);
    expect(harnessed.windowCreate).toHaveBeenCalledTimes(1);
    expect(await signIn(harnessed)).toEqual({ ok: true });
    expect(await first).toEqual({ ok: true });
    expect(await second).toEqual({ ok: true });
    expect(harnessed.tokenBodies).toHaveLength(1);
  });

  it("opens the AWS page for a connect that follows a refused press", async () => {
    const harnessed = await harness({
      refusedRegistrations: 1,
    });

    expect(await harnessed.controller.authorizeIssuing(TARGET)).toEqual({
      ok: false,
      code: expect.any(String),
    });

    void harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    expectAuthorizeUrl(String(windowUrl(harnessed)));
  });

  it("resolves ok when the sign-in is approved", async () => {
    const harnessed = await harness({});

    const press = harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    const authorizeParams = expectAuthorizeUrl(authorizeUrlOf(harnessed));
    expect(await signIn(harnessed)).toEqual({ ok: true });

    expect(await press).toEqual({ ok: true });
    expect(harnessed.tokenBodies).toHaveLength(1);
    const body = harnessed.tokenBodies[0]!;
    expect(body).toEqual({
      clientId: "client-id",
      clientSecret: "client-secret",
      grantType: "authorization_code",
      code: "authorization-code",
      redirectUri: IDENTITY_CENTER_REDIRECT_URI,
      codeVerifier: expect.stringMatching(PKCE_VALUE_PATTERN),
    });
    expect(
      createHash("sha256")
        .update(String(body.codeVerifier))
        .digest("base64url"),
    ).toBe(authorizeParams.get("code_challenge"));
  });

  it("remembers the sign-in once it completes from the options page", async () => {
    const harnessed = await harness({});

    const connecting = harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    expect(await signIn(harnessed)).toEqual({ ok: true });
    await connecting;

    expect(harnessed.history.remember).toHaveBeenCalledTimes(1);
    expect(harnessed.history.remember).toHaveBeenCalledWith("s3-config", NOW);
  });

  it("remembers the sign-in once it completes from a press", async () => {
    const harnessed = await harness({});

    const press = harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    expect(await signIn(harnessed)).toEqual({ ok: true });
    await press;

    expect(harnessed.history.remember).toHaveBeenCalledWith("s3-config", NOW);
  });

  it("does not remember a sign-in the reader cancelled", async () => {
    const harnessed = await harness({});

    const press = harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    const cancelling = harnessed.controller.cancel(
      harnessed.fromOptions("CANCEL_CONFIGURATION_PROVIDER"),
    );
    await cancelling;

    expect(await press).toEqual({ ok: false, code: "cancelled" });
    expect(harnessed.history.remember).not.toHaveBeenCalled();
    expect(harnessed.tokenBodies).toHaveLength(0);
  });

  it("drops a callback it did not start and still finishes the real one", async () => {
    const harnessed = await harness({});
    const press = harnessed.controller.authorizeIssuing(TARGET);
    if (press === null) {
      throw new Error("Expected a pending sign-in");
    }
    let settled = false;
    void press.then(() => {
      settled = true;
    });
    await until(() => harnessed.windowCreate.mock.calls.length === 1);

    const params = expectAuthorizeUrl(authorizeUrlOf(harnessed));
    const forged = "x".repeat(43);
    expect(forged).not.toBe(params.get("state"));
    expect(
      await harnessed.controller.completeIdentityCenterAuthorization({
        state: forged,
        code: "unsolicited-code",
      }),
    ).toEqual({ ok: false, code: "AUTHORIZATION_STATE_REJECTED" });
    expect(harnessed.tokenBodies).toHaveLength(0);
    await pause();
    expect(settled).toBe(false);

    expect(await signIn(harnessed)).toEqual({ ok: true });
    expect(await press).toEqual({ ok: true });
    expect(harnessed.tokenBodies).toHaveLength(1);
    expect(harnessed.tokenBodies[0]?.code).toBe("authorization-code");
  });

  it("keeps nothing of the sign-in in local storage", async () => {
    const harnessed = await harness({});
    const press = harnessed.controller.authorizeIssuing(TARGET);
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    const state = expectAuthorizeUrl(authorizeUrlOf(harnessed)).get("state");

    expect(harnessed.session.has(IDENTITY_CENTER_CLIENTS_KEY)).toBe(true);
    expect(harnessed.local.has(IDENTITY_CENTER_CLIENTS_KEY)).toBe(false);
    expect(harnessed.local.has(IDENTITY_CENTER_PENDING_KEY)).toBe(false);
    expect(harnessed.session.has(IDENTITY_CENTER_PENDING_KEY)).toBe(true);
    expect(JSON.stringify([...harnessed.local.values()])).not.toContain(state);
    expect(JSON.stringify([...harnessed.session.values()])).toContain(state);

    expect(await signIn(harnessed)).toEqual({ ok: true });
    expect(await press).toEqual({ ok: true });
    expect(JSON.stringify([...harnessed.local.values()])).not.toContain(
      String(harnessed.tokenBodies[0]?.codeVerifier),
    );
  });

  it("forgets the sign-in history when every provider is removed", async () => {
    const harnessed = await harness({});

    await harnessed.controller.saveSettings({
      ...settings(),
      providers: [],
    });

    expect(harnessed.history.forget).toHaveBeenCalledWith("s3-config");
  });

  it("forgets the sign-in history when the Identity Center start URL changes", async () => {
    const harnessed = await harness({});
    const [entry] = settings().providers;

    await harnessed.controller.saveSettings({
      ...settings(),
      providers: [
        {
          ...entry!,
          awsDeployment: {
            kind: "identity-center",
            startUrl: "https://other.awsapps.com/start",
            oidcRegion: "ap-northeast-1",
          },
        },
      ],
    } as ProviderIntegrationSettings);

    expect(harnessed.history.forget).toHaveBeenCalledWith("s3-config");
  });

  it("keeps the sign-in history when the reader disconnects", async () => {
    const harnessed = await harness({});

    const connecting = harnessed.controller.connect(
      harnessed.fromOptions("CONNECT_CONFIGURATION_PROVIDER"),
    );
    await until(() => harnessed.windowCreate.mock.calls.length === 1);
    expect(await signIn(harnessed)).toEqual({ ok: true });
    await connecting;
    await harnessed.controller.disconnect(
      harnessed.fromOptions("DISCONNECT_CONFIGURATION_PROVIDER"),
    );

    expect(harnessed.history.forget).not.toHaveBeenCalled();
  });
});
