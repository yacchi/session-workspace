import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type { ConfigurationRepository } from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { IdentityCenterPortalSessionProvider } from "../src/application/identity-center-portal-session";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const NOW = 1_800_000_000_000;
const EXAMPLE = "https://example.awsapps.com/start";
const PORTAL = "https://ssoins-example000000000.portal.us-east-1.app.aws";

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

const entry = (
  id: string,
  startUrl: string,
  oidcRegion: string,
  overrides: Partial<ProviderEntry> = {},
): ProviderEntry =>
  ({
    id,
    name: id,
    kind: "s3",
    sources: ["identity-center"],
    enabled: true,
    region: "ap-northeast-1",
    bucket: "",
    key: "",
    awsDeployment: { kind: "identity-center", startUrl, oidcRegion },
    fetchIdentity: null,
    derivedFrom: null,
    ...overrides,
  }) as ProviderEntry;

const EXAMPLE_ENTRY = entry("example-config", EXAMPLE, "us-east-1");
const PORTAL_ENTRY = entry("portal-config", PORTAL, "us-east-1", {
  awsDeployment: {
    kind: "identity-center",
    startUrl: PORTAL,
    oidcRegion: "us-east-1",
    method: "portal-session",
  },
});

const settings = (providers: ProviderEntry[]): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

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

const harness = async (
  options: {
    providers?: ProviderEntry[];
    initialize?: boolean;
  } = {},
) => {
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
        create: async () => ({ id: 7 }),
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

  const configuration: ConfigurationRepository = {
    read: async () => null,
    write: async () => undefined,
  };
  const script: ProviderSourceScriptGateway = {
    compose: async (candidates) => ({
      ok: true,
      rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
    }),
    contributors: async () => [],
  };
  const manualIni = {
    read: async (): Promise<string | null> => null,
    write: async () => undefined,
  };
  const history = {
    signedInBefore: async () => false,
    remember: async () => undefined,
    forget: async () => undefined,
  };
  const events: ProviderDiagnosticEvent[] = [];

  let stored = settings(options.providers ?? [EXAMPLE_ENTRY]);
  const controller = new ProviderRuntimeController(
    new ConfigurationService(configuration),
    {
      read: async () => stored,
      write: async (value: ProviderIntegrationSettings) => {
        stored = value;
      },
    },
    {
      read: async () => ({ schemaVersion: 1, selectedProviderId: null }),
      write: async () => undefined,
    },
    authRuntime,
    script,
    manualIni,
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
      applySettings: async () => undefined,
      authorized: async () => undefined,
    },
    undefined,
    undefined,
    history,
  );

  if (options.initialize !== false) {
    await controller.initialize();
  }

  return { controller };
};

describe("The runtime offers the portal shortcut", () => {
  let shortcut: MockInstance<
    IdentityCenterPortalSessionProvider["shortcutSession"]
  >;

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ["Date", "setTimeout", "clearTimeout"],
      now: NOW,
    });
    shortcut = vi.spyOn(
      IdentityCenterPortalSessionProvider.prototype,
      "shortcutSession",
    );
  });

  afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(globalThis, "chrome");
    vi.restoreAllMocks();
  });

  it("offers the access of a portal-session provider without calling it", async () => {
    const { controller } = await harness({
      providers: [PORTAL_ENTRY, EXAMPLE_ENTRY],
    });

    const access = controller.portalShortcutFor("portal-config");

    expect(access?.startUrl).toBe(PORTAL);
    expect(shortcut).not.toHaveBeenCalled();
  });

  it("answers the shortcut session of the provider when asked", async () => {
    const { controller } = await harness({
      providers: [PORTAL_ENTRY, EXAMPLE_ENTRY],
    });
    shortcut.mockResolvedValue({ kind: "signed-in" });

    const access = controller.portalShortcutFor("portal-config");

    expect(await access?.session()).toEqual({ kind: "signed-in" });
    expect(shortcut).toHaveBeenCalledTimes(1);
  });

  it("passes a failed shortcut session through unchanged", async () => {
    const { controller } = await harness({
      providers: [PORTAL_ENTRY, EXAMPLE_ENTRY],
    });
    shortcut.mockResolvedValue({ kind: "failed", code: "PORTAL_API_BROKEN" });

    const access = controller.portalShortcutFor("portal-config");

    expect(await access?.session()).toEqual({
      kind: "failed",
      code: "PORTAL_API_BROKEN",
    });
  });

  it.each<[string, string, ProviderEntry[], boolean]>([
    ["an OIDC provider", "example-config", [PORTAL_ENTRY, EXAMPLE_ENTRY], true],
    ["an unknown id", "missing-config", [PORTAL_ENTRY, EXAMPLE_ENTRY], true],
    [
      "a disabled entry",
      "portal-config",
      [{ ...PORTAL_ENTRY, enabled: false }, EXAMPLE_ENTRY],
      true,
    ],
    ["settings not loaded yet", "portal-config", [PORTAL_ENTRY], false],
  ])("offers no shortcut for %s", async (_, providerId, providers, load) => {
    const { controller } = await harness({
      providers,
      initialize: load,
    });

    expect(controller.portalShortcutFor(providerId)).toBeNull();
    expect(shortcut).not.toHaveBeenCalled();
  });

  it("calls the provider built by the latest save", async () => {
    const { controller } = await harness({
      providers: [PORTAL_ENTRY, EXAMPLE_ENTRY],
    });
    shortcut.mockResolvedValue({ kind: "signed-in" });
    const access = controller.portalShortcutFor("portal-config");

    await access?.session();
    await controller.saveSettings(
      settings([{ ...PORTAL_ENTRY, name: "renamed" }, EXAMPLE_ENTRY]),
    );
    expect(await access?.session()).toEqual({ kind: "signed-in" });

    expect(shortcut).toHaveBeenCalledTimes(2);
    expect(shortcut.mock.contexts[1]).not.toBe(shortcut.mock.contexts[0]);
  });

  it.each([
    ["disabled", [{ ...PORTAL_ENTRY, enabled: false }, EXAMPLE_ENTRY]],
    ["removed", [EXAMPLE_ENTRY]],
    [
      "switched to OIDC",
      [entry("portal-config", PORTAL, "us-east-1"), EXAMPLE_ENTRY],
    ],
    [
      "given another start URL",
      [
        entry("portal-config", EXAMPLE, "us-east-1", {
          awsDeployment: {
            kind: "identity-center",
            startUrl: EXAMPLE,
            oidcRegion: "us-east-1",
            method: "portal-session",
          },
        }),
        EXAMPLE_ENTRY,
      ],
    ],
  ])("answers unready once the entry is %s", async (_, providers) => {
    const { controller } = await harness({
      providers: [PORTAL_ENTRY, EXAMPLE_ENTRY],
    });
    shortcut.mockResolvedValue({ kind: "signed-in" });
    const access = controller.portalShortcutFor("portal-config");
    await access?.session();
    shortcut.mockClear();

    await controller.saveSettings(settings(providers as ProviderEntry[]));

    expect(await access?.session()).toEqual({ kind: "unready" });
    expect(shortcut).not.toHaveBeenCalled();
  });

  it("resolves unready when the shortcut session rejects", async () => {
    const { controller } = await harness({
      providers: [PORTAL_ENTRY, EXAMPLE_ENTRY],
    });
    shortcut.mockRejectedValue(new Error("boom"));

    const access = controller.portalShortcutFor("portal-config");

    expect(await access?.session()).toEqual({ kind: "unready" });
  });
});
