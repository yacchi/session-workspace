import { describe, expect, it, vi } from "vitest";

import { connectPermissionOrigins } from "../src/application/provider-connect-permissions";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { ConfigurationService } from "../src/application/configuration-service";
import type {
  ActiveConfiguration,
  ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import {
  CONNECTED_ACCOUNTS_URL,
  PROJECT_SIGNED_OUT_CODE,
} from "../src/domain/project-entry";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { TrustedProviderExtensionAction } from "../src/shared/provider-messages";

type ProviderEntry = ProviderIntegrationSettings["providers"][number];

const NOW = 1_800_000_000_000;

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });

const signedIn = {
  roles: [
    {
      accountId: "210987654321",
      accountName: "Sample Project",
      roleArn: "arn:aws:iam::210987654321:role/AccountFullAccessRole",
      idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
      isProject: true,
    },
  ],
};

const projectEntry = (): ProviderEntry => ({
  id: "projects",
  name: "Projects",
  kind: "project",
  enabled: true,
});
const loopbackEntry = (id: string): ProviderEntry => ({
  id,
  name: id,
  kind: "loopback",
  enabled: true,
  endpoint: `http://127.0.0.1:8765/${id}`,
});

const settingsWith = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const action = (
  type: "CONNECT_CONFIGURATION_PROVIDER" | "FETCH_CONFIGURATION_PROVIDER",
  providerId: string,
) =>
  ({
    protocolVersion: 1,
    requestId: "request-1",
    type,
    payload: { providerId },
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

const harness = async (
  options: {
    providers?: ProviderEntry[];
    connected?: () => Response;
  } = {},
) => {
  const local = memoryArea();
  const session = memoryArea();
  const permissionsRequest = vi.fn(async () => true);
  const updateDynamicRules = vi.fn(async () => undefined);
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: (path: string) => "chrome-extension://test-extension/" + path,
      },
      permissions: {
        contains: async () => true,
        request: permissionsRequest,
      },
      declarativeNetRequest: {
        updateDynamicRules,
      },
      windows: {
        getCurrent: async () => ({}),
        create: vi.fn(async () => ({ id: 7 })),
        remove: async () => undefined,
        onRemoved: { addListener: () => undefined },
        onBoundsChanged: { addListener: () => undefined },
      },
      storage: {
        local: local.area,
        session: session.area,
      },
    },
  });

  const fetchMock = vi.fn((input: unknown, init?: RequestInit) => {
    void init;
    if (String(input) === CONNECTED_ACCOUNTS_URL) {
      return Promise.resolve(
        options.connected ? options.connected() : json(signedIn),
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
  const configurationService = new ConfigurationService(configuration);
  const compose = vi.fn<ProviderSourceScriptGateway["compose"]>(
    async (candidates) => ({
      ok: true,
      rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
    }),
  );
  const script: ProviderSourceScriptGateway = { compose };
  const history = {
    signedInBefore: vi.fn(async () => false),
    remember: vi.fn<(providerId: string, at: number) => Promise<void>>(
      async () => undefined,
    ),
    forget: vi.fn<(providerId: string) => Promise<void>>(async () => undefined),
  };
  const events: ProviderDiagnosticEvent[] = [];

  const controller = new ProviderRuntimeController(
    configurationService,
    {
      read: async () => settingsWith(options.providers ?? [projectEntry()]),
      write: async () => undefined,
    },
    {
      read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
      write: async () => undefined,
    },
    authRuntime,
    script,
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
    history,
  );
  await controller.initialize();

  return {
    controller,
    fetchMock,
    compose,
    permissionsRequest,
    updateDynamicRules,
  };
};

describe("the runtime builds the project provider", () => {
  it("reads connected-accounts with the browser cookies and composes one project candidate", async () => {
    const { controller, fetchMock, compose } = await harness();

    await controller.fetch(action("FETCH_CONFIGURATION_PROVIDER", "projects"));

    const listed = fetchMock.mock.calls.filter(
      ([input]) => String(input) === CONNECTED_ACCOUNTS_URL,
    );
    expect(listed).toHaveLength(1);
    expect(listed[0]?.[1]).toMatchObject({ credentials: "include" });
    expect(compose).toHaveBeenCalledTimes(1);
    const candidates = compose.mock.calls[0]?.[0] ?? [];
    expect(candidates).toHaveLength(1);
    expect(candidates[0]?.sourceIdentity).toEqual({
      kind: "project",
      providerName: "Projects",
    });
  });

  it("reports a 404 from connected-accounts as signed out", async () => {
    const { controller } = await harness({
      connected: () => json({}, 404),
    });

    const result = await controller.fetch(
      action("FETCH_CONFIGURATION_PROVIDER", "projects"),
    );

    expect(result.ok).toBe(false);
    expect(result.status.failureCode).toBe(PROJECT_SIGNED_OUT_CODE);
  });

  it("connects a project entry without asking for any permission", async () => {
    const { controller, fetchMock, permissionsRequest, updateDynamicRules } =
      await harness();

    const result = await controller.connect(
      action("CONNECT_CONFIGURATION_PROVIDER", "projects"),
    );

    expect(result).toMatchObject({
      ok: true,
      status: { phase: "success" },
    });
    expect(permissionsRequest).not.toHaveBeenCalled();
    expect(updateDynamicRules).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.some(
        ([input]) => String(input) === CONNECTED_ACCOUNTS_URL,
      ),
    ).toBe(false);
  });

  it("gives a project entry no connect permission origins", () => {
    expect(
      connectPermissionOrigins(settingsWith([projectEntry()]), "projects"),
    ).toEqual([]);
  });

  it("keeps a loopback entry that uses the id projects on its loopback origin", () => {
    expect(
      connectPermissionOrigins(
        settingsWith([loopbackEntry("projects")]),
        "projects",
      ),
    ).toEqual(["http://127.0.0.1:8765/*"]);
  });

  it("never reads connected-accounts for a loopback entry that uses the id projects", async () => {
    const { controller, fetchMock } = await harness({
      providers: [loopbackEntry("projects")],
    });

    await controller.fetch(action("FETCH_CONFIGURATION_PROVIDER", "projects"));

    expect(
      fetchMock.mock.calls.some(
        ([input]) => String(input) === CONNECTED_ACCOUNTS_URL,
      ),
    ).toBe(false);
  });
});
