import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import type { ConfigurationService } from "../src/application/configuration-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { syncChecksumOf } from "../src/domain/sync-storage";
import { GzipTextCodec } from "../src/infrastructure/gzip-text-codec";
import { ChunkedSyncStore } from "../src/infrastructure/chunked-sync-store";
import { syncCapableArea } from "../src/infrastructure/storage-areas";
import { IDENTITY_CENTER_REDIRECT_RULE_ID } from "../src/infrastructure/identity-center-redirect-capture";
import type { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderRefreshRecorder } from "../src/application/provider-refresh-recorder";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { OrganizationCoordinatorPorts } from "../src/application/organization-coordinator";
import { MANAGED_ORGANIZATION_DOCUMENT_KEY } from "../src/infrastructure/organization-repository";
import { DEFAULT_TAG_RULES_MARK_KEY } from "../src/application/default-tag-rules";
import { ROLE_STRENGTH_TAG_RULES } from "../src/domain/default-tag-rules";

const INI =
  "[safe]\naws_account_id = 111111111111\nrole_name = ReadOnlyAccess\n";

const listeners: Record<string, number> = {};
const handlers: Record<string, Array<(...args: unknown[]) => unknown>> = {};
let frontTabQueries = 0;
let wholeTabQueries = 0;
const taggedRule = {
  tag: "customer-config",
  listed: "always",
  color: "#aa0000",
} as const;
const fire = (oldValue: unknown, newValue: unknown) => {
  for (const handler of handlers["storage.onChanged"] ?? [])
    handler({ "settings.ui": { oldValue, newValue } }, "local");
};
const dynamicRuleUpdates: unknown[] = [];
const stores: Record<string, Record<string, unknown>> = {
  local: {},
  session: {},
};

const area = (name: string) => ({
  get: async (key?: string | string[] | null) =>
    typeof key === "string"
      ? key in stores[name]!
        ? { [key]: stores[name]![key] }
        : {}
      : { ...stores[name] },
  set: async (items: Record<string, unknown>) => {
    Object.assign(stores[name]!, items);
  },
  remove: async (key: string | string[]) => {
    for (const one of [key].flat()) delete stores[name]![one];
  },
  onChanged: { addListener: () => undefined },
});

const event = (name: string) => ({
  addListener: (handler: (...args: unknown[]) => unknown) => {
    listeners[name] = (listeners[name] ?? 0) + 1;
    (handlers[name] ??= []).push(handler);
  },
  removeListener: () => undefined,
});

const stubChrome = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        onMessage: event("runtime.onMessage"),
        onStartup: event("runtime.onStartup"),
        onUpdateAvailable: event("runtime.onUpdateAvailable"),
        onMessageExternal: event("runtime.onMessageExternal"),
        onInstalled: event("runtime.onInstalled"),
        getURL: (path: string) => `chrome-extension://test/${path}`,
        getManifest: () => ({ version: "0.0.0" }),
        lastError: undefined,
      },
      storage: {
        local: area("local"),
        session: area("session"),
        sync: area("local"),
        onChanged: event("storage.onChanged"),
      },
      alarms: {
        onAlarm: event("alarms.onAlarm"),
        create: async () => undefined,
        clear: async () => true,
        getAll: async () => [],
      },
      tabs: {
        onUpdated: event("tabs.onUpdated"),
        onRemoved: event("tabs.onRemoved"),
        onActivated: event("tabs.onActivated"),
        onAttached: event("tabs.onAttached"),
        query: async (options: Record<string, unknown> = {}) => {
          if (options.lastFocusedWindow === true) frontTabQueries += 1;
          if (Object.keys(options).length === 0) wholeTabQueries += 1;
          return [];
        },
        create: async () => ({ id: 1 }),
        remove: async () => undefined,
        sendMessage: async () => undefined,
      },
      permissions: {
        contains: async () => true,
        request: async () => true,
        getAll: async () => ({ origins: [], permissions: [] }),
        onAdded: event("permissions.onAdded"),
      },
      declarativeNetRequest: {
        updateDynamicRules: async (options: unknown) => {
          dynamicRuleUpdates.push(options);
        },
      },
      action: { openPopup: async () => undefined },
      i18n: { getUILanguage: () => "en" },
    },
  });
};

const LAST_SLOT_KEY = "session.lastConsoleSlot";
const constructed: Record<string, unknown[]> = {};
const holders: unknown[] = [];
const actionRepositories: unknown[] = [];
const purges: Array<{
  local: unknown;
  session?: unknown;
  history: unknown;
  indexedDb: unknown;
}> = [];
const runtimes: ProviderRuntimeController[] = [];
const organizationCoordinators: unknown[] = [];
const organizationPorts: unknown[] = [];
const organizationCalls: Array<{ method: string; arg?: unknown }> = [];
const signedInListeners: Array<(providerId: string) => void> = [];
const settingsListeners: Array<() => void> = [];
const startupOrder: string[] = [];
const initializations: Promise<unknown>[] = [];

vi.mock(
  "../src/background/provider-runtime-controller",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../src/background/provider-runtime-controller")
      >();
    class RecordingProviderRuntime extends original.ProviderRuntimeController {
      constructor(
        ...args: ConstructorParameters<
          typeof original.ProviderRuntimeController
        >
      ) {
        super(...args);
        constructed.providerRuntime = args;
        runtimes.push(this);
      }
      initialize(
        ...args: Parameters<
          InstanceType<typeof original.ProviderRuntimeController>["initialize"]
        >
      ) {
        const pending = super.initialize(...args);
        void pending.then(
          () => {
            startupOrder.push("initialized");
          },
          () => undefined,
        );
        initializations.push(pending);
        return pending;
      }
      onSignedIn(listener: (providerId: string) => void): void {
        signedInListeners.push(listener);
        super.onSignedIn(listener);
      }
      onSettingsChanged(listener: () => void): void {
        settingsListeners.push(listener);
        super.onSettingsChanged(listener);
      }
    }
    return { ...original, ProviderRuntimeController: RecordingProviderRuntime };
  },
);

vi.mock(
  "../src/application/organization-coordinator",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../src/application/organization-coordinator")
      >();
    class RecordingOrganizationCoordinator extends original.OrganizationCoordinator {
      constructor(
        ...args: ConstructorParameters<typeof original.OrganizationCoordinator>
      ) {
        super(...args);
        organizationCoordinators.push(this);
        organizationPorts.push(args[0]);
      }
      start(): Promise<void> {
        organizationCalls.push({ method: "start" });
        startupOrder.push("start");
        return super.start();
      }
      refresh(): Promise<void> {
        organizationCalls.push({ method: "refresh" });
        return super.refresh();
      }
      reassert(): Promise<void> {
        organizationCalls.push({ method: "reassert" });
        return super.reassert();
      }
      signedIn(providerId: string): Promise<void> {
        organizationCalls.push({ method: "signedIn", arg: providerId });
        return super.signedIn(providerId);
      }
    }
    return {
      ...original,
      OrganizationCoordinator: RecordingOrganizationCoordinator,
    };
  },
);

vi.mock(
  "../src/application/press-awaiting-authorization",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../src/application/press-awaiting-authorization")
      >();
    class RecordingHolder extends original.PressAwaitingAuthorization {
      constructor(
        ...args: ConstructorParameters<
          typeof original.PressAwaitingAuthorization
        >
      ) {
        super(...args);
        constructed.holder = args;
        holders.push(this);
      }
    }
    return { ...original, PressAwaitingAuthorization: RecordingHolder };
  },
);

vi.mock(
  "../src/application/session-lifecycle-coordinator",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../src/application/session-lifecycle-coordinator")
      >();
    class RecordingLifecycle extends original.SessionLifecycleCoordinator {
      constructor(
        ...args: ConstructorParameters<
          typeof original.SessionLifecycleCoordinator
        >
      ) {
        super(...args);
        constructed.lifecycle = args;
      }
    }
    return { ...original, SessionLifecycleCoordinator: RecordingLifecycle };
  },
);

vi.mock("../src/background/message-router", async (importOriginal) => {
  const original =
    await importOriginal<typeof import("../src/background/message-router")>();
  class RecordingLifecycleBrowser extends original.ChromeLifecycleBrowser {
    constructor(
      ...args: ConstructorParameters<typeof original.ChromeLifecycleBrowser>
    ) {
      super(...args);
      constructed.lifecycleBrowser = args;
    }
  }
  return {
    ...original,
    ChromeLifecycleBrowser: RecordingLifecycleBrowser,
    registerMessageRouter: (
      ...args: Parameters<typeof original.registerMessageRouter>
    ) => {
      constructed.router = args;
      return original.registerMessageRouter(...args);
    },
  };
});

vi.mock(
  "../src/infrastructure/lifecycle-repository",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../src/infrastructure/lifecycle-repository")
      >();
    class RecordingActionRepository extends original.ChromeStorageLifecycleActionRepository {
      constructor(
        ...args: ConstructorParameters<
          typeof original.ChromeStorageLifecycleActionRepository
        >
      ) {
        super(...args);
        actionRepositories.push(this);
      }
    }
    return {
      ...original,
      ChromeStorageLifecycleActionRepository: RecordingActionRepository,
    };
  },
);

vi.mock(
  "../src/infrastructure/provider-auth-durable-purge",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("../src/infrastructure/provider-auth-durable-purge")
      >();
    return {
      ...original,
      purgeDurableProviderAuth: (
        deps: Parameters<typeof original.purgeDurableProviderAuth>[0],
      ) => {
        purges.push(deps);
        return original.purgeDurableProviderAuth(deps);
      },
    };
  },
);

const resetRecorders = (): void => {
  holders.length = 0;
  actionRepositories.length = 0;
  purges.length = 0;
  runtimes.length = 0;
  organizationCoordinators.length = 0;
  organizationPorts.length = 0;
  organizationCalls.length = 0;
  signedInListeners.length = 0;
  settingsListeners.length = 0;
  startupOrder.length = 0;
  initializations.length = 0;
};

const freshStorage = (): void => {
  for (const key of Object.keys(stores.local)) delete stores.local[key];
  for (const key of Object.keys(stores.session)) delete stores.session[key];
};

const freshWorker = (): void => {
  stubChrome();
  freshStorage();
  resetRecorders();
  delete listeners["runtime.onInstalled"];
  handlers["runtime.onInstalled"] = [];
  delete listeners["runtime.onStartup"];
  handlers["runtime.onStartup"] = [];
  delete listeners["runtime.onUpdateAvailable"];
  handlers["runtime.onUpdateAvailable"] = [];
  delete listeners["permissions.onAdded"];
  handlers["permissions.onAdded"] = [];
};

afterEach(() => {
  vi.resetModules();
});

describe("what the service worker is wired to", () => {
  it("builds without throwing, and listens for what it must", async () => {
    stubChrome();

    await import("../src/background/service-worker");

    expect(listeners["runtime.onMessage"]).toBeGreaterThan(0);
    expect(listeners["alarms.onAlarm"]).toBeGreaterThan(0);
    expect(listeners["tabs.onUpdated"]).toBeGreaterThan(0);
    expect(listeners["tabs.onRemoved"]).toBeGreaterThan(0);
  }, 30_000);

  it("gives each site bridge message one answer, from the site bridge", async () => {
    freshWorker();
    handlers["runtime.onMessage"] = [];
    handlers["runtime.onMessageExternal"] = [];
    await import("../src/background/service-worker");
    const pause = () => new Promise((done) => setTimeout(done, 50));
    const send = async (
      name: string,
      message: unknown,
      sender: unknown,
    ): Promise<unknown[]> => {
      const answers: unknown[] = [];
      for (const handler of handlers[name]!)
        handler(message, sender, (answer: unknown) => answers.push(answer));
      await pause();
      return answers;
    };
    const site = {
      tab: { id: 7, index: 0, windowId: 1 },
      url: "https://yacchi.github.io/session-workspace/setup/",
      frameId: 0,
      documentId: "document-a",
    };
    const ask = (message: object, sender: object = site) =>
      send(
        "runtime.onMessageExternal",
        { type: "SITE_BRIDGE", ...message },
        sender,
      );
    const page = (message: object, path: string) =>
      send("runtime.onMessage", message, {
        id: "test-extension",
        url: `chrome-extension://test-extension/${path}`,
      });

    expect(await ask({ op: "hello" }, { ...site, frameId: 2 })).toEqual([]);
    const [requested, ...others] = (await ask({
      op: "settings.request",
    })) as Array<{ ticket: string }>;
    expect(others).toEqual([]);
    const { ticket } = requested!;
    const approval = {
      type: "SITE_BRIDGE_SHARE_APPROVE",
      ticket,
      document: '{"version":1}',
    };
    expect(await page(approval, "popup.html")).toEqual([{ ok: false }]);
    expect(await ask({ op: "settings.result", ticket })).toEqual([
      { ok: true, status: "pending" },
    ]);
    expect(await page(approval, "options.html")).toEqual([{ ok: true }]);
    expect(await ask({ op: "settings.result", ticket })).toEqual([
      { ok: true, status: "approved", document: '{"version":1}' },
    ]);
  }, 30_000);

  it("keeps the version of an update the browser has downloaded for the pages to read", async () => {
    freshWorker();

    await import("../src/background/service-worker");
    for (const handler of handlers["runtime.onUpdateAvailable"] ?? [])
      handler({ version: "0.4.3" });

    await vi.waitFor(() =>
      expect(stores.session["extension.pendingUpdate"]).toBe("0.4.3"),
    );
  }, 30_000);

  it("listens for an update before any storage read has answered", async () => {
    freshWorker();
    let release: () => void = () => undefined;
    const held = new Promise<void>((done) => {
      release = done;
    });
    const session = (
      globalThis.chrome as unknown as {
        storage: {
          session: { get: (key?: unknown) => Promise<unknown> };
        };
      }
    ).storage.session;
    const get = session.get;
    session.get = async (key?: unknown) => {
      await held;
      return get(key);
    };

    try {
      await import("../src/background/service-worker");

      expect(
        handlers["runtime.onUpdateAvailable"]?.length ?? 0,
      ).toBeGreaterThan(0);
    } finally {
      release();
    }
  }, 30_000);

  it("waits for settings when a status request arrives as the message listener is registered", async () => {
    freshWorker();
    const { ChromeStorageProviderIntegrationSettingsRepository } = await import(
      "../src/infrastructure/provider-integration-settings-repository"
    );
    const provider = {
      id: "team-config",
      name: "Team Config",
      kind: "loopback",
      enabled: true,
      endpoint: "http://127.0.0.1:8765/config",
    } as const;
    let releaseSettings = (): void => {};
    const settings = new Promise<ProviderIntegrationSettings>((resolve) => {
      releaseSettings = () =>
        resolve({
          ...defaultProviderIntegrationSettings(),
          providers: [provider],
        });
    });
    const readSettings = vi
      .spyOn(
        ChromeStorageProviderIntegrationSettingsRepository.prototype,
        "read",
      )
      .mockReturnValue(settings);
    const sendResponse = vi.fn();
    const addListener = chrome.runtime.onMessage.addListener.bind(
      chrome.runtime.onMessage,
    );
    const registration = vi
      .spyOn(chrome.runtime.onMessage, "addListener")
      .mockImplementation((listener) => {
        addListener(listener);
        listener(
          {
            protocolVersion: 1,
            requestId: "startup-status",
            type: "GET_PROVIDER_STATUS",
            payload: {},
          },
          {
            id: "test-extension",
            url: "chrome-extension://test-extension/popup.html",
          },
          sendResponse,
        );
      });

    try {
      await import("../src/background/service-worker");

      expect(registration).toHaveBeenCalled();
      expect(sendResponse).not.toHaveBeenCalled();
      releaseSettings();
      await vi.waitFor(() =>
        expect(sendResponse).toHaveBeenCalledWith(
          expect.objectContaining({
            requestId: "startup-status",
            ok: true,
            settings: expect.objectContaining({ providers: [provider] }),
          }),
        ),
      );
    } finally {
      releaseSettings();
      readSettings.mockRestore();
      registration.mockRestore();
    }
  }, 30_000);

  it("adds the role tag rules once, on the first install or update, with their sections in the config file", async () => {
    freshWorker();
    handlers["storage.onChanged"] = [];
    stores.local["settings.ui"] = { ...DEFAULT_UI_SETTINGS };
    stores.local["configuration.manualIni"] = INI;
    await import("../src/background/service-worker");
    await Promise.allSettled(initializations);

    for (const handler of handlers["runtime.onInstalled"] ?? [])
      handler({ reason: "install" });
    await vi.waitFor(() =>
      expect(stores.local[DEFAULT_TAG_RULES_MARK_KEY]).toBe(true),
    );

    expect(
      (stores.local["settings.ui"] as { tagRules: unknown }).tagRules,
    ).toEqual([...ROLE_STRENGTH_TAG_RULES]);
    const ini = stores.local["configuration.manualIni"] as string;
    expect(ini).toContain("[sws-tag admin]");
    expect(ini).toContain("[sws-tag poweruser]");
    expect(ini).toContain("[sws-tag readonly]");
    expect(ini.startsWith(INI)).toBe(true);

    const before = structuredClone({
      ui: stores.local["settings.ui"],
      mark: stores.local[DEFAULT_TAG_RULES_MARK_KEY],
      ini: stores.local["configuration.manualIni"],
    });
    for (const handler of handlers["runtime.onInstalled"] ?? [])
      handler({ reason: "update" });
    await new Promise((done) => setTimeout(done, 50));

    expect(stores.local["settings.ui"]).toEqual(before.ui);
    expect(stores.local[DEFAULT_TAG_RULES_MARK_KEY]).toEqual(before.mark);
    expect(stores.local["configuration.manualIni"]).toEqual(before.ini);
  }, 30_000);

  it("keeps the config file as it was when the rules' sections cannot be activated", async () => {
    freshWorker();
    handlers["storage.onChanged"] = [];
    stores.local["settings.ui"] = { ...DEFAULT_UI_SETTINGS };
    stores.local["configuration.manualIni"] = INI;
    await import("../src/background/service-worker");
    await Promise.allSettled(initializations);
    await new Promise((done) => setTimeout(done, 50));
    const { ConfigurationService } = await import(
      "../src/application/configuration-service"
    );
    const activateManual = vi
      .spyOn(ConfigurationService.prototype, "activateManual")
      .mockResolvedValue({ ok: false, diagnostics: [], active: null });

    try {
      for (const handler of handlers["runtime.onInstalled"] ?? [])
        handler({ reason: "install" });
      await vi.waitFor(() =>
        expect(stores.local[DEFAULT_TAG_RULES_MARK_KEY]).toBe(true),
      );

      expect(stores.local["configuration.manualIni"]).toBe(INI);
      expect(
        (stores.local["settings.ui"] as { tagRules: unknown }).tagRules,
      ).toEqual([...ROLE_STRENGTH_TAG_RULES]);
    } finally {
      activateManual.mockRestore();
    }
  }, 30_000);

  it("takes what an older version synced before the update to 0.3.0 moves it into the config file, then removes the synced copies", async () => {
    freshWorker();
    handlers["storage.onChanged"] = [];
    const codec = new GzipTextCodec();
    const olderCopy = async (key: string, value: unknown) => {
      const payload = await codec.encode(JSON.stringify(value));
      stores.local[`${key}#1#0`] = payload;
      stores.local[`${key}#i`] = {
        schemaVersion: 1,
        generation: 1,
        chunks: 1,
        bytes: payload.length,
        checksum: syncChecksumOf(payload),
      };
    };
    stores.local["settings.storageMode"] = "sync";
    stores.local["settings.ui"] = { ...DEFAULT_UI_SETTINGS };
    stores.local["configuration.provider.settings"] =
      defaultProviderIntegrationSettings();
    stores.local["configuration.manualIni"] = INI;
    await olderCopy("settings.ui", {
      ...DEFAULT_UI_SETTINGS,
      profileOrder: "usage",
    });
    await olderCopy("configuration.provider.settings", {
      schemaVersion: 2,
      providers: [
        {
          id: "projects",
          name: "AWS projects",
          kind: "project",
          enabled: true,
        },
      ],
    });

    await import("../src/background/service-worker");
    for (const handler of handlers["runtime.onInstalled"] ?? [])
      handler({ reason: "update", previousVersion: "0.2.1" });
    await vi.waitFor(() =>
      expect(stores.local["settings.configFileMigrated"]).toBe(true),
    );

    expect(
      (stores.local["settings.ui"] as { profileOrder: string }).profileOrder,
    ).toBe("usage");
    const synced = new ChunkedSyncStore(
      syncCapableArea({
        getAll: async () => ({ ...stores.local }),
        set: async () => undefined,
        remove: async () => undefined,
      }),
      codec,
    );
    const ini = (await synced.readItem("configuration.manualIni")) as string;
    expect(ini).toContain("profile_order = usage");
    expect(ini).toContain("aws_projects = true");
    expect(stores.local["settings.configFileMigrationNeeded"]).toBeUndefined();
    await vi.waitFor(() => {
      expect(stores.local["settings.ui#i"]).toBeUndefined();
      expect(stores.local["configuration.provider.settings#i"]).toBeUndefined();
    });
    expect(stores.local["settings.ui#1#0"]).toBeUndefined();
    expect(stores.local["settings.ui"]).toBeDefined();
    expect(stores.local["configuration.provider.settings"]).toBeDefined();
  }, 30_000);

  it("runs a config file migration an earlier start left pending, without an update", async () => {
    freshWorker();
    handlers["storage.onChanged"] = [];
    stores.local["settings.ui"] = { ...DEFAULT_UI_SETTINGS };
    stores.local["configuration.provider.settings"] = {
      schemaVersion: 2,
      providers: [
        {
          id: "projects",
          name: "AWS projects",
          kind: "project",
          enabled: true,
        },
      ],
    };
    stores.local["configuration.manualIni"] = INI;
    stores.local["settings.configFileMigrationNeeded"] = true;

    await import("../src/background/service-worker");
    await vi.waitFor(() =>
      expect(stores.local["settings.configFileMigrated"]).toBe(true),
    );

    expect(stores.local["configuration.manualIni"]).toContain(
      "aws_projects = true",
    );
  }, 30_000);

  it("ensures the redirect rule on install, startup and a granted permission", async () => {
    freshWorker();
    await import("../src/background/service-worker");
    for (const [name, arg] of [
      ["runtime.onInstalled", { reason: "install" }],
      ["runtime.onStartup", undefined],
      ["permissions.onAdded", { origins: ["http://127.0.0.1/*"] }],
    ] as const) {
      dynamicRuleUpdates.length = 0;
      for (const handler of handlers[name] ?? []) {
        handler(arg);
      }
      await vi.waitFor(() =>
        expect(dynamicRuleUpdates).toContainEqual(
          expect.objectContaining({
            removeRuleIds: [IDENTITY_CENTER_REDIRECT_RULE_ID],
            addRules: [
              expect.objectContaining({
                id: IDENTITY_CENTER_REDIRECT_RULE_ID,
              }),
            ],
          }),
        ),
      );
    }
  }, 30_000);

  it("adds the chooser rules, takes them off when the setting goes off, and leaves the redirect rule alone", async () => {
    freshWorker();
    await import("../src/background/service-worker");
    await vi.waitFor(() =>
      expect(dynamicRuleUpdates).toContainEqual(
        expect.objectContaining({
          removeRuleIds: [2, 3, 4, 5, 6],
          addRules: [2, 3, 4, 5, 6].map((id) =>
            expect.objectContaining({ id }),
          ),
        }),
      ),
    );

    dynamicRuleUpdates.length = 0;
    stores.local["settings.ui"] = {
      ...DEFAULT_UI_SETTINGS,
      consoleEnhancements: {
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        askBeforeSoleSession: false,
      },
    };
    fire(undefined, stores.local["settings.ui"]);

    await vi.waitFor(() =>
      expect(dynamicRuleUpdates).toContainEqual({
        removeRuleIds: [2, 3, 4, 5, 6],
      }),
    );
    expect(
      dynamicRuleUpdates.some(
        (update) =>
          JSON.stringify(update).includes('"id":1') ||
          (update as { removeRuleIds?: number[] }).removeRuleIds?.includes(
            IDENTITY_CENTER_REDIRECT_RULE_ID,
          ),
      ),
    ).toBe(false);
  }, 30_000);

  it("remembers the slot of a Console tab that is activated", async () => {
    stubChrome();
    (
      globalThis as unknown as { chrome: { tabs: Record<string, unknown> } }
    ).chrome.tabs.get = async () => ({
      id: 7,
      url: "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2",
      incognito: false,
    });
    delete stores.session[LAST_SLOT_KEY];

    await import("../src/background/service-worker");
    for (const handler of handlers["tabs.onActivated"] ?? [])
      await handler({ tabId: 7 });
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));

    const slot = "console.aws.amazon.com|222222222222-slot";
    expect(stores.session[LAST_SLOT_KEY]).toBe(slot);
  }, 30_000);

  it("says nothing about a tab that is not a Console", async () => {
    stubChrome();
    (
      globalThis as unknown as { chrome: { tabs: Record<string, unknown> } }
    ).chrome.tabs.get = async () => ({
      id: 8,
      url: "https://example.com/",
      incognito: false,
    });
    delete stores.session[LAST_SLOT_KEY];

    await import("../src/background/service-worker");
    for (const handler of handlers["tabs.onActivated"] ?? [])
      await handler({ tabId: 8 });
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));

    expect(stores.session[LAST_SLOT_KEY]).toBeUndefined();
  }, 30_000);

  it("remembers nothing when an incognito Console tab is activated", async () => {
    stubChrome();
    freshStorage();
    (
      globalThis as unknown as { chrome: { tabs: Record<string, unknown> } }
    ).chrome.tabs.get = async () => ({
      id: 7,
      url: "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2",
      incognito: true,
    });
    delete stores.session[LAST_SLOT_KEY];
    handlers["tabs.onActivated"] = [];

    await import("../src/background/service-worker");
    for (const handler of handlers["tabs.onActivated"] ?? [])
      await handler({ tabId: 7 });
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));

    expect(stores.session[LAST_SLOT_KEY]).toBeUndefined();
  }, 30_000);

  it("ignores an incognito Console tab that finishes loading", async () => {
    stubChrome();
    freshStorage();
    delete stores.session[LAST_SLOT_KEY];
    handlers["tabs.onUpdated"] = [];

    await import("../src/background/service-worker");
    const incognitoTab = {
      id: 7,
      url: "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2",
      incognito: true,
    };
    for (const handler of handlers["tabs.onUpdated"] ?? [])
      await handler(7, { status: "complete" }, incognitoTab);
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));

    expect(stores.session[LAST_SLOT_KEY]).toBeUndefined();
    expect(stores.session["sessions.tabLoadedAt"]).toBe(undefined);
  }, 30_000);

  it("records when a regular Console tab finished loading", async () => {
    stubChrome();
    freshStorage();
    delete stores.session[LAST_SLOT_KEY];
    handlers["tabs.onUpdated"] = [];

    await import("../src/background/service-worker");
    const regularTab = {
      id: 7,
      url: "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2",
      incognito: false,
    };
    for (const handler of handlers["tabs.onUpdated"] ?? [])
      await handler(7, { status: "complete" }, regularTab);

    await vi.waitFor(() =>
      expect(stores.session["sessions.tabLoadedAt"]).toEqual({
        "7": expect.any(Number),
      }),
    );
    const slot = "console.aws.amazon.com|222222222222-slot";
    expect(stores.session[LAST_SLOT_KEY]).toBe(slot);
  }, 30_000);

  it("records once per worker that tab grouping is off, however many Console tabs load", async () => {
    stubChrome();
    freshStorage();
    stores.local["settings.ui"] = {
      ...DEFAULT_UI_SETTINGS,
      consoleEnhancements: {
        ...DEFAULT_UI_SETTINGS.consoleEnhancements,
        tabGrouping: false,
      },
    };
    delete stores.session[LAST_SLOT_KEY];
    handlers["tabs.onUpdated"] = [];

    await import("../src/background/service-worker");
    const url =
      "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2";
    for (const tabId of [7, 8]) {
      for (const handler of handlers["tabs.onUpdated"] ?? []) {
        await handler(
          tabId,
          { status: "complete" },
          { id: tabId, url, incognito: false },
        );
      }
    }
    const notEnabled = () =>
      (
        (stores.session["configuration.provider.diagnostics"] ?? []) as Array<{
          code: string;
          detail?: string;
        }>
      ).filter(
        (row) =>
          row.code === "TAB_NOT_GROUPED" &&
          (row.detail ?? "").split(" ").includes("code=not-enabled"),
      );

    await vi.waitFor(() => expect(notEnabled()).toHaveLength(1));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(notEnabled()).toHaveLength(1);
  }, 30_000);

  it("reconciles the open Console tabs only when the tag rules change on this machine", async () => {
    stubChrome();
    freshStorage();
    resetRecorders();
    handlers["storage.onChanged"] = [];

    await import("../src/background/service-worker");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const front = frontTabQueries;
    const whole = wholeTabQueries;

    fire({ ...DEFAULT_UI_SETTINGS }, { ...DEFAULT_UI_SETTINGS, theme: "dark" });
    await vi.waitFor(() => expect(wholeTabQueries).toBeGreaterThan(whole));

    fire(
      { ...DEFAULT_UI_SETTINGS },
      { ...DEFAULT_UI_SETTINGS, tagRules: [taggedRule] },
    );
    await vi.waitFor(() => expect(frontTabQueries).toBeGreaterThan(front));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(frontTabQueries).toBe(front + 1);
  }, 30_000);

  it("hands the configuration the tag rules from the change, without reading them back", async () => {
    stubChrome();
    freshStorage();
    resetRecorders();
    handlers["storage.onChanged"] = [];

    await import("../src/background/service-worker");
    await new Promise((resolve) => setTimeout(resolve, 50));
    const configuration = constructed.router?.[0] as ConfigurationService;
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_id = 111111111111\nrole_name = Base\n\n[tagged]\nsource_profile = base\nrole_arn = arn:aws:iam::222222222222:role/Admin\nsws_tags = customer-config\n",
        "tolerant",
      ),
    );

    fire(
      { ...DEFAULT_UI_SETTINGS },
      { ...DEFAULT_UI_SETTINGS, tagRules: [taggedRule] },
    );

    expect(
      (await configuration.applyTagRules(graph)).profilesByName.tagged?.color,
    ).toBe("#aa0000");
  }, 30_000);

  it("clears the alarms and session state an older release left for automatic renewal", async () => {
    stubChrome();
    freshStorage();
    const cleared: string[] = [];
    const alarms = (
      globalThis as unknown as {
        chrome: { alarms: Record<string, unknown> };
      }
    ).chrome.alarms;
    alarms.getAll = async () => [
      { name: "arw-renewal:console.aws.amazon.com|slot" },
      { name: "arw-session-expiry" },
    ];
    alarms.clear = async (name: string) => {
      cleared.push(name);
      return true;
    };
    stores.session["session.renewalRuntime"] = { paused: false };
    stores.session["renewal.operations"] = { attention: [] };
    stores.session["sessions.registry"] = { kept: true };

    await import("../src/background/service-worker");

    await vi.waitFor(() => {
      expect(stores.session["session.renewalRuntime"]).toBeUndefined();
      expect(stores.session["renewal.operations"]).toBeUndefined();
    });
    expect(cleared).toContain("arw-renewal:console.aws.amazon.com|slot");
    expect(stores.session["sessions.registry"]).toEqual({ kept: true });
  }, 30_000);

  it("removes the encrypted copy an older release left, and remembers who had signed in", async () => {
    stubChrome();
    freshStorage();
    resetRecorders();
    stores.local["configuration.provider.auth.durable.idc-main"] = { v: 1 };
    stores.local["configuration.provider.auth.durable"] = { v: 1 };
    stores.local["lock.registration"] = { v: 1 };
    stores.local["lock.sealed.idc-main"] = { v: 1 };
    stores.session["lock.browserSession"] = { v: 1 };

    await import("../src/background/service-worker");

    await vi.waitFor(() =>
      expect(stores.local["configuration.provider.signInHistory"]).toEqual({
        "idc-main": expect.any(Number),
      }),
    );
    expect(stores.local["configuration.provider.auth.durable.idc-main"]).toBe(
      undefined,
    );
    expect(stores.local["configuration.provider.auth.durable"]).toBe(undefined);
    expect(purges).toHaveLength(1);
    expect(purges[0]!.local).toBe(
      (globalThis as unknown as { chrome: { storage: { local: unknown } } })
        .chrome.storage.local,
    );
    expect(purges[0]!.session).toBe(
      (globalThis as unknown as { chrome: { storage: { session: unknown } } })
        .chrome.storage.session,
    );
    expect(purges[0]!.indexedDb).toBe(undefined);
    await vi.waitFor(() => {
      expect(stores.local["lock.registration"]).toBe(undefined);
      expect(stores.local["lock.sealed.idc-main"]).toBe(undefined);
      expect(stores.session["lock.browserSession"]).toBe(undefined);
    });
  }, 30_000);

  it("hands the sign-in history it purges with to the provider runtime", async () => {
    stubChrome();
    freshStorage();
    resetRecorders();

    await import("../src/background/service-worker");
    const { ChromeStorageProviderSignInHistory } = await import(
      "../src/infrastructure/provider-sign-in-history"
    );

    const args = constructed.providerRuntime as unknown[];
    const history = args[13];
    expect(history).toBeInstanceOf(ChromeStorageProviderSignInHistory);
    await vi.waitFor(() => expect(purges).toHaveLength(1));
    expect(history).toBe(purges[0]!.history);
  }, 30_000);

  it("closes an action left awaiting a sign-in by a worker that is gone", async () => {
    stubChrome();
    freshStorage();
    resetRecorders();
    const record = {
      schemaVersion: 1,
      operationId: "op-1",
      kind: "START_HARD_REACTIVATION",
      targetIdentitySlotKey: "console.aws.amazon.com|222222222222-slot",
      activationEpoch: 1,
      acceptedAt: Date.now() - 1_000,
      expiresAt: Date.now() + 60 * 60 * 1_000,
      state: "awaiting-sign-in",
      settledAt: null,
      failureCode: null,
    };
    stores.local["lifecycle.actions"] = { schemaVersion: 1, items: [record] };

    await import("../src/background/service-worker");

    await vi.waitFor(() => {
      const stored = stores.local["lifecycle.actions"] as {
        items: unknown[];
      };
      expect(stored.items[0]).toMatchObject({
        operationId: "op-1",
        state: "failed",
        failureCode: "ISSUE_DECLINED",
        settledAt: expect.any(Number),
      });
    });
    expect(actionRepositories).toHaveLength(1);
  }, 30_000);

  it("shares one held press between the router and the lifecycle browser", async () => {
    stubChrome();
    freshStorage();
    resetRecorders();

    await import("../src/background/service-worker");

    expect(holders).toHaveLength(1);
    const lifecycleArgs = constructed.lifecycleBrowser as unknown[];
    expect(lifecycleArgs.at(-2)).toBe(holders[0]);
    const routerArgs = constructed.router as unknown[];
    expect(
      (routerArgs[2] as { pressesAwaitingSignIn?: unknown })
        .pressesAwaitingSignIn,
    ).toBe(holders[0]);
  }, 30_000);

  it("fetches through the runtime once a provider is signed in to", async () => {
    freshWorker();

    await import("../src/background/service-worker");
    const recorder = constructed
      .providerRuntime?.[10] as ProviderRefreshRecorder;
    const runtime = runtimes[0]!;
    vi.spyOn(runtime, "whenReady").mockResolvedValue({ ok: true });
    vi.spyOn(runtime, "publicSettings").mockReturnValue({
      ...defaultProviderIntegrationSettings(),
      providers: [
        {
          id: "work-loopback",
          name: "Work",
          kind: "loopback",
          enabled: true,
          endpoint: "http://127.0.0.1:8765/config",
        },
      ],
    } as unknown as ProviderIntegrationSettings);
    const refreshProvider = vi
      .spyOn(runtime, "refreshProvider")
      .mockResolvedValue(true);

    await recorder.authorized("work-loopback");

    expect(refreshProvider).toHaveBeenCalledExactlyOnceWith("work-loopback");
  }, 30_000);
});

describe("the organization coordinator in the service worker", () => {
  const bootWorker = async (): Promise<void> => {
    freshWorker();
    handlers["storage.onChanged"] = [];
    handlers["runtime.onMessage"] = [];
    const managedGet = vi.fn(async () => ({}));
    Object.assign(chrome.storage, { managed: { get: managedGet } });
    stores.local["settings.ui"] = { ...DEFAULT_UI_SETTINGS };
    await import("../src/background/service-worker");
    await Promise.allSettled(initializations);
    await new Promise((done) => setTimeout(done, 50));
  };

  it("builds one coordinator and hands it to the message router", async () => {
    await bootWorker();

    expect(organizationCoordinators).toHaveLength(1);
    const routerArgs = constructed.router as unknown[];
    expect((routerArgs[2] as { organization?: unknown }).organization).toBe(
      organizationCoordinators[0],
    );
  }, 30_000);

  it("starts the coordinator once, after the provider runtime initialized", async () => {
    await bootWorker();

    expect(startupOrder).toEqual(["initialized", "start"]);
    expect(
      organizationCalls.filter((call) => call.method === "start"),
    ).toHaveLength(1);
  }, 30_000);

  it("routes assignedRoles to the provider runtime", async () => {
    await bootWorker();
    const spy = vi
      .spyOn(runtimes[0]!, "listAssignedRoles")
      .mockResolvedValue(["ConfigReader"]);

    const roles = await (
      organizationPorts[0] as OrganizationCoordinatorPorts
    ).assignedRoles("identity-center-1", "111122223333", true);

    expect(roles).toEqual(["ConfigReader"]);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith("identity-center-1", "111122223333", true);
  }, 30_000);

  it("tells the coordinator about a sign-in", async () => {
    await bootWorker();

    for (const listener of signedInListeners) listener("identity-center-1");
    await new Promise((done) => setTimeout(done, 0));

    expect(organizationCalls).toContainEqual({
      method: "signedIn",
      arg: "identity-center-1",
    });
  }, 30_000);

  it("reasserts on provider settings changes and on settings.ui changes", async () => {
    await bootWorker();
    organizationCalls.length = 0;

    for (const listener of settingsListeners) listener();
    expect(organizationCalls).toContainEqual({ method: "reassert" });

    organizationCalls.length = 0;
    fire(
      { ...DEFAULT_UI_SETTINGS },
      { ...DEFAULT_UI_SETTINGS, theme: "light" },
    );
    expect(organizationCalls).toContainEqual({ method: "reassert" });
  }, 30_000);

  it("refreshes when the browser policy document changes", async () => {
    await bootWorker();
    organizationCalls.length = 0;

    for (const handler of handlers["storage.onChanged"] ?? [])
      handler(
        { [MANAGED_ORGANIZATION_DOCUMENT_KEY]: { newValue: "{}" } },
        "managed",
      );
    expect(organizationCalls).toContainEqual({ method: "refresh" });

    organizationCalls.length = 0;
    for (const handler of handlers["storage.onChanged"] ?? [])
      handler(
        { [MANAGED_ORGANIZATION_DOCUMENT_KEY]: { newValue: "{}" } },
        "local",
      );
    expect(organizationCalls).not.toContainEqual({ method: "refresh" });
  }, 30_000);

  it("answers an organization request from the options page", async () => {
    await bootWorker();
    const sendResponse = vi.fn();

    for (const handler of handlers["runtime.onMessage"] ?? [])
      handler(
        {
          protocolVersion: 1,
          requestId: "refresh-1",
          type: "ORGANIZATION_REFRESH",
          payload: {},
        },
        {
          id: "test-extension",
          url: "chrome-extension://test-extension/options.html",
        },
        sendResponse,
      );
    await new Promise((done) => setTimeout(done, 50));

    expect(sendResponse).toHaveBeenCalledWith(
      expect.objectContaining({
        protocolVersion: 1,
        requestId: "refresh-1",
        ok: true,
      }),
    );
    expect(sendResponse).not.toHaveBeenCalledWith(
      expect.objectContaining({ code: "UNSUPPORTED_SENDER" }),
    );
  }, 30_000);
});
