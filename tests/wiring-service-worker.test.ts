import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  DEFAULT_UI_SETTINGS,
  renewBeforeMs,
} from "../src/domain/ui-settings";
import type { ConfigurationService } from "../src/application/configuration-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { IDENTITY_CENTER_REDIRECT_RULE_ID } from "../src/infrastructure/identity-center-redirect-capture";
import type {
  ProviderRuntimeController,
  ProviderRefreshRecorder,
} from "../src/background/provider-runtime-controller";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { ORGANIZATION_SETTINGS_OPEN } from "../src/domain/organization-gate";
import {
  EMPTY_ORGANIZATION_RECORD,
  ORGANIZATION_STORAGE_KEY,
  organizationActive,
  validateOrganizationRecord,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import { MANAGED_ORGANIZATION_DOCUMENT_KEY } from "../src/infrastructure/organization-repository";
import {
  DEFAULT_TAG_RULES_MARK_KEY,
  ROLE_STRENGTH_TAG_RULES,
} from "../src/application/default-tag-rules";
import type { AutoRefreshIntervalMinutes } from "../src/domain/provider-refresh";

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
const renewalCalls: Array<{ method: string; arg: unknown }> = [];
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
        onInstalled: event("runtime.onInstalled"),
        getURL: (path: string) => `chrome-extension://test/${path}`,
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
      idle: {
        onStateChanged: event("idle.onStateChanged"),
        setDetectionInterval: () => undefined,
      },
    },
  });
};

const constructed: Record<string, unknown[]> = {};
const recorder = (name: string) =>
  class {
    constructor(...args: unknown[]) {
      constructed[name] = args;
    }
    async reconcileAll() {}
    async handleAlarm() {}
    async cancelTemporaryTab() {}
    async cleanupTab() {}
    async reloadSiblingOnActivation() {}
    async noteUsed(key: unknown) {
      renewalCalls.push({ method: "noteUsed", arg: key });
    }
    async renewIfOverdue(key: unknown) {
      renewalCalls.push({ method: "renewIfOverdue", arg: key });
      return null;
    }
  };

vi.mock("../src/application/renewal-coordinator", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  RenewalCoordinator: recorder("renewal"),
}));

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
        initializations.push(pending);
        return pending;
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
  delete listeners["idle.onStateChanged"];
  handlers["idle.onStateChanged"] = [];
  delete listeners["runtime.onInstalled"];
  handlers["runtime.onInstalled"] = [];
  delete listeners["runtime.onStartup"];
  handlers["runtime.onStartup"] = [];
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

  it("waits for the legacy auto-refresh interval to be adopted before adding the rules", async () => {
    freshWorker();
    handlers["storage.onChanged"] = [];
    stores.local["settings.ui"] = { ...DEFAULT_UI_SETTINGS };
    const { ChromeStorageProviderIntegrationSettingsRepository } = await import(
      "../src/infrastructure/provider-integration-settings-repository"
    );
    let releaseHeld: (
      minutes: AutoRefreshIntervalMinutes | null,
    ) => void = () => undefined;
    const held = new Promise<AutoRefreshIntervalMinutes | null>((resolve) => {
      releaseHeld = resolve;
    });
    const readLegacy = vi
      .spyOn(
        ChromeStorageProviderIntegrationSettingsRepository.prototype,
        "readLegacyAutoRefreshIntervalMinutes",
      )
      .mockReturnValue(held);

    try {
      await import("../src/background/service-worker");
      for (const handler of handlers["runtime.onInstalled"] ?? [])
        handler({ reason: "install" });
      await new Promise((done) => setTimeout(done, 50));

      expect(stores.local[DEFAULT_TAG_RULES_MARK_KEY]).toBeUndefined();
      expect(
        (stores.local["settings.ui"] as { tagRules: unknown }).tagRules,
      ).toEqual([]);

      releaseHeld(15);
      await vi.waitFor(() =>
        expect(stores.local[DEFAULT_TAG_RULES_MARK_KEY]).toBe(true),
      );
      expect(stores.local["settings.ui"]).toEqual(
        expect.objectContaining({
          autoRefreshIntervalMinutes: 15,
          tagRules: [...ROLE_STRENGTH_TAG_RULES],
        }),
      );
    } finally {
      releaseHeld(15);
      readLegacy.mockRestore();
    }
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

  it("tells the renewal coordinator when a Console tab is activated", async () => {
    stubChrome();
    (
      globalThis as unknown as { chrome: { tabs: Record<string, unknown> } }
    ).chrome.tabs.get = async () => ({
      id: 7,
      url: "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2",
      incognito: false,
    });
    renewalCalls.length = 0;

    await import("../src/background/service-worker");
    for (const handler of handlers["tabs.onActivated"] ?? [])
      await handler({ tabId: 7 });
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));

    const slot = "console.aws.amazon.com|222222222222-slot";
    expect(renewalCalls).toContainEqual({ method: "noteUsed", arg: slot });
    expect(renewalCalls).toContainEqual({
      method: "renewIfOverdue",
      arg: slot,
    });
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
    renewalCalls.length = 0;

    await import("../src/background/service-worker");
    for (const handler of handlers["tabs.onActivated"] ?? [])
      await handler({ tabId: 8 });
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));

    expect(renewalCalls).toEqual([]);
  }, 30_000);

  it("tells the renewal coordinator nothing when an incognito Console tab is activated", async () => {
    stubChrome();
    freshStorage();
    (
      globalThis as unknown as { chrome: { tabs: Record<string, unknown> } }
    ).chrome.tabs.get = async () => ({
      id: 7,
      url: "https://222222222222-slot.ap-northeast-1.console.aws.amazon.com/ec2",
      incognito: true,
    });
    renewalCalls.length = 0;
    handlers["tabs.onActivated"] = [];

    await import("../src/background/service-worker");
    for (const handler of handlers["tabs.onActivated"] ?? [])
      await handler({ tabId: 7 });
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));

    expect(renewalCalls).toEqual([]);
  }, 30_000);

  it("ignores an incognito Console tab that finishes loading", async () => {
    stubChrome();
    freshStorage();
    renewalCalls.length = 0;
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

    expect(renewalCalls).toEqual([]);
    expect(stores.session["sessions.tabLoadedAt"]).toBe(undefined);
  }, 30_000);

  it("records when a regular Console tab finished loading", async () => {
    stubChrome();
    freshStorage();
    renewalCalls.length = 0;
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
    expect(renewalCalls).toContainEqual({ method: "noteUsed", arg: slot });
  }, 30_000);

  it("records once per worker that tab grouping is off, however many Console tabs load", async () => {
    stubChrome();
    freshStorage();
    renewalCalls.length = 0;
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

  it("hands the renewal coordinator the reader's own margin", async () => {
    stubChrome();
    stores.local["settings.ui"] = {
      ...DEFAULT_UI_SETTINGS,
      renewBeforeMinutes: 25,
    };

    await import("../src/background/service-worker");

    const margin = constructed["renewal"]?.[4] as () => Promise<number>;
    expect(typeof margin).toBe("function");
    expect(await margin()).toBe(renewBeforeMs(25));

    stores.local["settings.ui"] = {
      ...DEFAULT_UI_SETTINGS,
      renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
    };
    expect(await margin()).toBe(renewBeforeMs(DEFAULT_RENEW_BEFORE_MINUTES));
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

  it("adds exactly one idle listener when the worker is imported", async () => {
    freshWorker();

    await import("../src/background/service-worker");

    expect(listeners["idle.onStateChanged"]).toBe(1);
  }, 30_000);

  it("registers the idle listener synchronously, not inside a callback", () => {
    const source = readFileSync(
      new URL("../src/background/service-worker.ts", import.meta.url),
      "utf8",
    );

    expect(source).toMatch(/^chrome\.idle\.onStateChanged\.addListener\(/m);
  });

  it("reports an authorization to the refresh coordinator", async () => {
    freshWorker();

    await import("../src/background/service-worker");
    const { ProviderRefreshCoordinator } = await import(
      "../src/application/provider-refresh-coordinator"
    );
    const recorder = constructed
      .providerRuntime?.[10] as ProviderRefreshRecorder;
    let release = (): void => {};
    const authorized = vi
      .spyOn(ProviderRefreshCoordinator.prototype, "authorized")
      .mockImplementation(
        () => new Promise<void>((resolve) => (release = () => resolve())),
      );
    let settled = false;

    const reported = recorder.authorized("work-oidc").then(() => {
      settled = true;
    });
    await new Promise((done) => setTimeout(done, 0));

    expect(authorized).toHaveBeenCalledWith("work-oidc");
    expect(settled).toBe(false);
    release();
    await reported;
    expect(settled).toBe(true);
  }, 30_000);
});

describe.runIf(!ORGANIZATION_SETTINGS_OPEN)(
  "the closed organization gate in the service worker",
  () => {
    const applied: OrganizationRecord = {
      ...EMPTY_ORGANIZATION_RECORD,
      setup: {
        providerId: "identity-center-1",
        approved: true,
        location: {
          startUrl: "https://example.awsapps.com/start",
          region: "us-east-1",
          accountId: "111122223333",
          roleName: "ConfigReader",
        },
      },
      source: "setup",
      status: "applied",
      checkedAt: Date.now() - 1_000,
      certificateExpiresAt: Date.now() + 86_400_000,
      document: {
        version: 1,
        settings: { theme: { strength: "fixed", value: "dark" } },
      },
    };

    const bootWorker = async () => {
      freshWorker();
      handlers["storage.onChanged"] = [];
      handlers["runtime.onMessage"] = [];
      const managedGet = vi.fn(async () => ({
        [MANAGED_ORGANIZATION_DOCUMENT_KEY]: JSON.stringify({
          version: 1,
          settings: { theme: { strength: "fixed", value: "dark" } },
        }),
      }));
      Object.assign(chrome.storage, { managed: { get: managedGet } });
      stores.local[ORGANIZATION_STORAGE_KEY] = applied;
      stores.local["settings.ui"] = { ...DEFAULT_UI_SETTINGS };
      const seededUi = { ...DEFAULT_UI_SETTINGS };
      await import("../src/background/service-worker");
      await Promise.allSettled(initializations);
      await new Promise((done) => setTimeout(done, 50));
      return { managedGet, seededUi };
    };

    it("builds no coordinator and reads no organization source", async () => {
      expect(validateOrganizationRecord(applied)).toBe(true);
      expect(organizationActive(applied, Date.now())).toBe(true);

      const { managedGet, seededUi } = await bootWorker();

      expect(initializations).toHaveLength(1);
      expect(organizationCoordinators).toHaveLength(0);
      expect(managedGet).not.toHaveBeenCalled();
      expect((constructed.router as unknown[])[2]).toHaveProperty(
        "organization",
        undefined,
      );
      expect(stores.local["settings.ui"]).toEqual(seededUi);
      expect(stores.local[ORGANIZATION_STORAGE_KEY]).toEqual(applied);
    }, 30_000);

    it("answers an organization request from the options page with UNSUPPORTED_SENDER", async () => {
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

      expect(sendResponse).toHaveBeenCalledWith({
        protocolVersion: 1,
        requestId: "refresh-1",
        ok: false,
        code: "UNSUPPORTED_SENDER",
      });
      expect(sendResponse).not.toHaveBeenCalledWith(
        expect.objectContaining({ ok: true }),
      );
    }, 30_000);

    it("reacts to no managed or settings.ui change", async () => {
      const { managedGet } = await bootWorker();

      for (const handler of handlers["storage.onChanged"] ?? [])
        handler(
          { [MANAGED_ORGANIZATION_DOCUMENT_KEY]: { newValue: "{}" } },
          "managed",
        );
      fire(
        { ...DEFAULT_UI_SETTINGS },
        { ...DEFAULT_UI_SETTINGS, theme: "light" },
      );
      await new Promise((done) => setTimeout(done, 50));

      expect(organizationCoordinators).toHaveLength(0);
      expect(managedGet).not.toHaveBeenCalled();
      expect(stores.local[ORGANIZATION_STORAGE_KEY]).toEqual(applied);
    }, 30_000);
  },
);
