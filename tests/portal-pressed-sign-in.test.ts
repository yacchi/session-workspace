import { afterEach, describe, expect, it, vi } from "vitest";

import type { ProviderCoordinatorResult } from "../src/application/configuration-provider-coordinator";
import { ConfigurationService } from "../src/application/configuration-service";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { TrustedProviderExtensionAction } from "../src/shared/provider-messages";

const NOW = 1_800_000_000_000;
const PORTAL = "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws";
const OIDC = "https://sanitized.awsapps.com/start";

type ProviderEntry = ProviderIntegrationSettings["providers"][number];
type FailureCode = Extract<
  ProviderCoordinatorResult,
  { ok: false }
>["status"]["failureCode"];

const portalDeployment = (): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: PORTAL,
  oidcRegion: "ap-northeast-1",
  method: "portal-session",
});

const s3Entry = (
  id: string,
  overrides: Partial<ProviderEntry> = {},
): ProviderEntry =>
  ({
    id,
    name: id,
    kind: "s3",
    sources: ["s3"],
    enabled: true,
    region: "ap-northeast-1",
    bucket: "example-bucket",
    key: "example/config.ini",
    awsDeployment: portalDeployment(),
    fetchIdentity: null,
    derivedFrom: null,
    ...overrides,
  }) as ProviderEntry;

const portalEntry = (
  id: string,
  overrides: Partial<ProviderEntry> = {},
): ProviderEntry => s3Entry(id, overrides);

const oidcEntry = (id: string): ProviderEntry =>
  s3Entry(id, {
    awsDeployment: {
      kind: "identity-center",
      startUrl: OIDC,
      oidcRegion: "ap-northeast-1",
    },
  });

const settings = (providers: ProviderEntry[]): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const fetchAction = (providerId: string): TrustedProviderExtensionAction =>
  ({
    protocolVersion: 1,
    requestId: "fetch-1",
    type: "FETCH_CONFIGURATION_PROVIDER",
    payload: { providerId },
  }) as unknown as TrustedProviderExtensionAction;

const connectAction = (providerId: string): TrustedProviderExtensionAction =>
  ({
    protocolVersion: 1,
    requestId: "connect-1",
    type: "CONNECT_CONFIGURATION_PROVIDER",
    payload: { providerId },
  }) as unknown as TrustedProviderExtensionAction;

const okResult = (
  providerId: string,
  operation: "fetch" | "connect" = "fetch",
  phase: "success" | "cancelled" = "success",
): ProviderCoordinatorResult =>
  ({
    ok: true,
    status: {
      schemaVersion: 1,
      phase,
      providerId,
      operation,
      candidate: null,
      failureCode: null,
    },
  }) as ProviderCoordinatorResult;

const failResult = (
  providerId: string,
  failureCode: FailureCode,
  operation: "fetch" | "connect" = "fetch",
): ProviderCoordinatorResult =>
  ({
    ok: false,
    status: {
      schemaVersion: 1,
      phase: "failure",
      providerId,
      operation,
      candidate: null,
      failureCode,
    },
    activation: null,
  }) as ProviderCoordinatorResult;

const memoryArea = () => {
  const items = new Map<string, unknown>();
  return {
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
};

const lapsedOidcRuntime = (providerId: string) => {
  const records = new Map<string, unknown>([
    [
      providerId,
      {
        schemaVersion: 1,
        providerId,
        authorizationState: null,
        opaqueToken: null,
        proofKey: null,
        issuedAt: NOW - 3_600_000,
        expiresAt: NOW - 60_000,
      },
    ],
  ]);
  const failures = new Map<string, unknown>();
  const writeLastFailure = vi.fn(async (value: { providerId: string }) => {
    failures.set(value.providerId, value);
  });
  const store = {
    for: (id: string) => ({
      read: async () => records.get(id) ?? null,
      write: async () => undefined,
      clear: async () => {
        records.delete(id);
      },
      readLastFailure: async () => failures.get(id) ?? null,
      writeLastFailure,
    }),
    clear: async () => undefined,
  };
  return { store, records, writeLastFailure };
};

const harness = async (
  providers: ProviderEntry[],
  authRuntime: unknown = {
    for: () => ({
      read: async () => null,
      write: async () => undefined,
      clear: async () => undefined,
      readLastFailure: async () => null,
      writeLastFailure: async () => undefined,
    }),
    clear: async () => undefined,
  },
) => {
  const windowCreate = vi.fn(async () => ({ id: 7 }));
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
      declarativeNetRequest: { updateDynamicRules: async () => undefined },
      windows: {
        getCurrent: async () => ({}),
        create: windowCreate,
        remove: async () => undefined,
        onRemoved: { addListener: () => undefined },
        onBoundsChanged: { addListener: () => undefined },
      },
      storage: {
        local: memoryArea(),
        session: memoryArea(),
      },
    },
  });
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: vi.fn(() => Promise.reject(new Error("network disabled in tests"))),
  });

  let active: ActiveConfiguration | null = null;
  const configuration: ConfigurationRepository = {
    read: async () => active,
    write: async (value) => {
      active = value;
    },
  };
  const events: ProviderDiagnosticEvent[] = [];
  const controller = new ProviderRuntimeController(
    new ConfigurationService(configuration),
    {
      read: async () => settings(providers),
      write: async () => undefined,
    },
    {
      read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
      write: async () => undefined,
    },
    authRuntime as never,
    {
      compose: async (candidates) => ({
        ok: true,
        rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
      }),
    },
    undefined,
    undefined,
    {
      read: async () => [...events],
      append: async (event: ProviderDiagnosticEvent) => {
        events.push(event);
      },
      clear: async () => {
        events.length = 0;
      },
    },
    {
      read: async () => [],
      write: async () => undefined,
      clear: async () => undefined,
    },
    () => NOW,
    {
      recordFetch: async () => undefined,
      applySettings: async () => undefined,
      authorized: async () => undefined,
    },
    undefined,
    undefined,
    {
      signedInBefore: async () => false,
      remember: async () => undefined,
      forget: async () => undefined,
    },
  );
  await controller.initialize();

  const fetchAndActivate =
    vi.fn<
      (
        action: TrustedProviderExtensionAction,
      ) => Promise<ProviderCoordinatorResult>
    >();
  Reflect.set(controller, "coordinator", { fetchAndActivate });

  const connectOnce = vi.spyOn(
    controller as unknown as {
      connectOnce: (
        action: TrustedProviderExtensionAction,
      ) => Promise<ProviderCoordinatorResult>;
    },
    "connectOnce",
  );

  return { controller, fetchAndActivate, connectOnce, windowCreate };
};

const privateMethod = (controller: ProviderRuntimeController, name: string) =>
  Reflect.get(controller, name).bind(controller) as () => unknown;

const portalFake = (
  phase: string,
  providerId: string,
): { status: () => unknown; cancel: ReturnType<typeof vi.fn> } => ({
  status: () => ({
    schemaVersion: 1,
    phase,
    providerId,
    approval: phase === "awaiting-approval" ? {} : undefined,
    failureCode: null,
  }),
  cancel: vi.fn(async () => undefined),
});

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
  vi.restoreAllMocks();
});

describe("Identity Center fetch sign-in", () => {
  it("returns a successful first fetch without signing in", async () => {
    const { controller, fetchAndActivate, connectOnce } = await harness([
      portalEntry("portal-config"),
    ]);
    fetchAndActivate.mockResolvedValueOnce(okResult("portal-config"));

    const result = await controller.fetch(fetchAction("portal-config"));

    expect(result).toEqual(okResult("portal-config"));
    expect(connectOnce).not.toHaveBeenCalled();
    expect(fetchAndActivate).toHaveBeenCalledTimes(1);
  });

  it.each(["AUTH_FAILED", "AUTHORIZATION_EXPIRED"] as const)(
    "signs in once and fetches again after %s",
    async (code) => {
      const { controller, fetchAndActivate, connectOnce } = await harness([
        portalEntry("portal-config"),
      ]);
      const second = okResult("portal-config");
      fetchAndActivate
        .mockResolvedValueOnce(failResult("portal-config", code))
        .mockResolvedValueOnce(second);
      connectOnce.mockResolvedValueOnce(okResult("portal-config", "connect"));

      const result = await controller.fetch(fetchAction("portal-config"));

      expect(result).toEqual(second);
      expect(connectOnce).toHaveBeenCalledTimes(1);
      expect(connectOnce.mock.calls[0]?.[0]).toMatchObject({
        type: "CONNECT_CONFIGURATION_PROVIDER",
        payload: { providerId: "portal-config" },
      });
      expect(fetchAndActivate).toHaveBeenCalledTimes(2);
    },
  );

  it("signs in for an Identity Center-only portal entry on AUTHORIZATION_EXPIRED", async () => {
    const { controller, fetchAndActivate, connectOnce } = await harness([
      portalEntry("portal-config", { sources: ["identity-center"] } as never),
    ]);
    const second = okResult("portal-config");
    fetchAndActivate
      .mockResolvedValueOnce(
        failResult("portal-config", "AUTHORIZATION_EXPIRED"),
      )
      .mockResolvedValueOnce(second);
    connectOnce.mockResolvedValueOnce(okResult("portal-config", "connect"));

    const result = await controller.fetch(fetchAction("portal-config"));

    expect(result).toEqual(second);
    expect(connectOnce).toHaveBeenCalledTimes(1);
    expect(fetchAndActivate).toHaveBeenCalledTimes(2);
  });

  it("returns the second failure as it is without a further sign-in", async () => {
    const { controller, fetchAndActivate, connectOnce } = await harness([
      portalEntry("portal-config"),
    ]);
    const second = failResult("portal-config", "AUTHORIZATION_EXPIRED");
    fetchAndActivate
      .mockResolvedValueOnce(failResult("portal-config", "AUTH_FAILED"))
      .mockResolvedValueOnce(second);
    connectOnce.mockResolvedValueOnce(okResult("portal-config", "connect"));

    const result = await controller.fetch(fetchAction("portal-config"));

    expect(result).toEqual(second);
    expect(connectOnce).toHaveBeenCalledTimes(1);
    expect(fetchAndActivate).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["a failed sign-in", failResult("portal-config", "AUTH_FAILED", "connect")],
    [
      "a sign-in that ended cancelled",
      okResult("portal-config", "connect", "cancelled"),
    ],
  ])(
    "returns the sign-in result after %s without a second fetch",
    async (_label, signIn) => {
      const { controller, fetchAndActivate, connectOnce } = await harness([
        portalEntry("portal-config"),
      ]);
      fetchAndActivate.mockResolvedValueOnce(
        failResult("portal-config", "AUTH_FAILED"),
      );
      connectOnce.mockResolvedValueOnce(signIn);

      const result = await controller.fetch(fetchAction("portal-config"));

      expect(result).toEqual(signIn);
      expect(connectOnce).toHaveBeenCalledTimes(1);
      expect(fetchAndActivate).toHaveBeenCalledTimes(1);
    },
  );

  it.each(["PORTAL_API_BROKEN", "TIMEOUT"] as const)(
    "does not sign in on %s",
    async (code) => {
      const { controller, fetchAndActivate, connectOnce } = await harness([
        portalEntry("portal-config"),
      ]);
      const first = failResult("portal-config", code);
      fetchAndActivate.mockResolvedValueOnce(first);

      const result = await controller.fetch(fetchAction("portal-config"));

      expect(result).toEqual(first);
      expect(connectOnce).not.toHaveBeenCalled();
      expect(fetchAndActivate).toHaveBeenCalledTimes(1);
    },
  );

  it("signs in once for an OIDC entry on AUTHORIZATION_EXPIRED and fetches again", async () => {
    const { controller, fetchAndActivate, connectOnce } = await harness([
      oidcEntry("oidc-config"),
    ]);
    const second = okResult("oidc-config");
    fetchAndActivate
      .mockResolvedValueOnce(failResult("oidc-config", "AUTHORIZATION_EXPIRED"))
      .mockResolvedValueOnce(second);
    connectOnce.mockResolvedValueOnce(okResult("oidc-config", "connect"));

    const result = await controller.fetch(fetchAction("oidc-config"));

    expect(result).toEqual(second);
    expect(connectOnce).toHaveBeenCalledTimes(1);
    expect(connectOnce.mock.calls[0]?.[0]).toMatchObject({
      type: "CONNECT_CONFIGURATION_PROVIDER",
      payload: { providerId: "oidc-config" },
    });
    expect(fetchAndActivate).toHaveBeenCalledTimes(2);
  });

  it("joins a connect already in flight instead of starting a second one", async () => {
    const { controller, fetchAndActivate, connectOnce } = await harness([
      portalEntry("portal-config"),
    ]);
    let resolveSignIn: (result: ProviderCoordinatorResult) => void = () =>
      undefined;
    connectOnce.mockImplementationOnce(
      () =>
        new Promise<ProviderCoordinatorResult>((resolve) => {
          resolveSignIn = resolve;
        }),
    );
    const second = okResult("portal-config");
    fetchAndActivate
      .mockResolvedValueOnce(failResult("portal-config", "AUTH_FAILED"))
      .mockResolvedValueOnce(second);

    const connecting = controller.connect(connectAction("portal-config"));
    const fetching = controller.fetch(fetchAction("portal-config"));
    await vi.waitFor(() => expect(fetchAndActivate).toHaveBeenCalledTimes(1));
    resolveSignIn(okResult("portal-config", "connect"));

    await connecting;
    expect(await fetching).toEqual(second);
    expect(connectOnce).toHaveBeenCalledTimes(1);
  });
});

describe("refreshProvider", () => {
  it("never signs in or opens a window on a timer fetch", async () => {
    const { controller, fetchAndActivate, connectOnce, windowCreate } =
      await harness([portalEntry("portal-config")]);
    fetchAndActivate.mockResolvedValueOnce(
      failResult("portal-config", "AUTH_FAILED"),
    );

    const refreshed = await controller.refreshProvider("portal-config");

    expect(refreshed).toBe(false);
    expect(connectOnce).not.toHaveBeenCalled();
    expect(windowCreate).not.toHaveBeenCalled();
    expect(fetchAndActivate).toHaveBeenCalledTimes(1);
  });

  it("never signs in for a lapsed OIDC sign-in and leaves it expired", async () => {
    const { store, records, writeLastFailure } =
      lapsedOidcRuntime("oidc-config");
    const { controller, fetchAndActivate, connectOnce, windowCreate } =
      await harness([oidcEntry("oidc-config")], store);
    fetchAndActivate.mockImplementationOnce(async () => {
      records.delete("oidc-config");
      return failResult("oidc-config", "AUTH_FAILED");
    });

    const refreshed = await controller.refreshProvider("oidc-config");

    expect(refreshed).toBe(false);
    expect(connectOnce).not.toHaveBeenCalled();
    expect(windowCreate).not.toHaveBeenCalled();
    expect(fetchAndActivate).toHaveBeenCalledTimes(1);
    expect(writeLastFailure).toHaveBeenCalledWith({
      schemaVersion: 1,
      providerId: "oidc-config",
      code: "AUTHORIZATION_EXPIRED",
      at: NOW,
    });
    expect(await controller.authStateOf("oidc-config")).toBe("expired");
  });
});

describe("window dismissal and approving provider", () => {
  it("cancels only portal sessions awaiting approval", async () => {
    const { controller } = await harness([portalEntry("portal-config")]);
    const awaiting = portalFake("awaiting-approval", "portal-config");
    const preparing = portalFake("preparing", "portal-other");
    const idle = portalFake("idle", "portal-idle");
    Reflect.set(
      controller,
      "portalSessions",
      new Map([
        ["portal-config", awaiting],
        ["portal-other", preparing],
        ["portal-idle", idle],
      ]),
    );

    privateMethod(controller, "cancelDismissedApproval")();
    await vi.waitFor(() => expect(awaiting.cancel).toHaveBeenCalledTimes(1));

    expect(preparing.cancel).not.toHaveBeenCalled();
    expect(idle.cancel).not.toHaveBeenCalled();
  });

  it("answers the fallback provider when no session is active", async () => {
    const { controller } = await harness([
      oidcEntry("oidc-config"),
      portalEntry("portal-config"),
    ]);
    Reflect.set(controller, "portalSessions", new Map());

    expect(privateMethod(controller, "approvingProviderId")()).toBe(
      "oidc-config",
    );
  });

  it("names the provider of a non-idle portal session", async () => {
    const { controller } = await harness([
      oidcEntry("oidc-config"),
      portalEntry("portal-config"),
    ]);
    Reflect.set(
      controller,
      "portalSessions",
      new Map([["portal-config", portalFake("preparing", "portal-config")]]),
    );

    expect(privateMethod(controller, "approvingProviderId")()).toBe(
      "portal-config",
    );
  });
});
