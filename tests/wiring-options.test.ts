import { afterEach, describe, expect, it, vi } from "vitest";
import { providerCopy } from "../src/application/provider-ui";
import { AGENT_PORT_MIN } from "../src/application/script-agent-bridge";
import { organizationCopy } from "../src/application/organization-copy";
import {
  organizationProviderEntry,
  type OrganizationDocument,
} from "../src/domain/organization-document";
import { formatSetupPayload } from "../src/domain/organization-location";
import { setupLinkPage, type SetupLink } from "../src/domain/setup-link-page";
import {
  EMPTY_ORGANIZATION_RECORD,
  ORGANIZATION_STORAGE_KEY,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import { portalOfferLink } from "../src/domain/portal-tab-session";
import { PROFILE_USAGE_STORAGE_KEY } from "../src/infrastructure/profile-usage-repository";
import { UI_SETTINGS_STORAGE_KEY } from "../src/infrastructure/ui-settings-repository";
import { RETIRED_SYNC_IMPORT_MARK_KEY } from "../src/application/retired-sync-import";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const windows = {
  created: [] as Array<{ url?: string; type?: string }>,
  focused: [] as number[],
};

const storageSeen = {
  listeners: [] as Array<
    (changes: Record<string, unknown>, area: string) => void
  >,
};

const messagesSeen = {
  sent: [] as Array<Record<string, unknown>>,
  localSets: [] as Array<Record<string, unknown>>,
};

const workerSeen = { answers: true };

const findById = (root: FakeElement, id: string): FakeElement | null => {
  if (root.id === id) return root;
  for (const child of root.children) {
    const hit = findById(child as FakeElement, id);
    if (hit) return hit;
  }
  return null;
};

const pick = (
  map: Record<string, unknown>,
  keys?: string | string[] | null,
): Record<string, unknown> =>
  Object.fromEntries(
    Object.entries(map).filter(
      ([key]) =>
        keys === undefined ||
        keys === null ||
        (Array.isArray(keys) ? keys.includes(key) : key === keys),
    ),
  );

const stub = (
  mainElement: FakeElement,
  session: Record<string, unknown> = {},
  local: Record<string, unknown> = {},
  providers?: ProviderEntry[],
  rejection?: readonly Record<string, unknown>[],
): void => {
  local[RETIRED_SYNC_IMPORT_MARK_KEY] ??= true;
  windows.created.length = 0;
  windows.focused.length = 0;
  storageSeen.listeners.length = 0;
  messagesSeen.sent.length = 0;
  messagesSeen.localSets.length = 0;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getManifest: () => ({ version: "9.8.7" }),
        getURL: (path: string) => `chrome-extension://test/${path}`,
        sendMessage: async (
          message: Record<string, unknown>,
          callback?: (raw: unknown) => void,
        ) => {
          messagesSeen.sent.push(message);
          if (typeof callback === "function") {
            const configuration =
              message.type === "GET_ACTIVE_CONFIGURATION" ||
              message.type === "ACTIVATE_MANUAL_CONFIGURATION";
            const answer = (): unknown => {
              if (String(message.type).startsWith("ORGANIZATION_"))
                return {
                  protocolVersion: 1,
                  requestId: message.requestId,
                  ok: true,
                  code: null,
                };
              if (String(message.type).startsWith("SITE_BRIDGE_"))
                return { ok: true, document: '{"version":1}' };
              if (message.type === "WORKER_PING")
                return {
                  protocolVersion: 1,
                  requestId: message.requestId,
                  ok: true,
                };
              if (
                rejection !== undefined &&
                message.type === "ACTIVATE_MANUAL_CONFIGURATION"
              )
                return {
                  protocolVersion: 1,
                  requestId: message.requestId,
                  ok: false,
                  diagnostics: rejection,
                  active: null,
                };
              if (configuration)
                return {
                  protocolVersion: 1,
                  requestId: message.requestId,
                  ok: true,
                  active: null,
                };
              if (
                providers !== undefined &&
                message.type === "SAVE_PROVIDER_SETTINGS"
              )
                return {
                  protocolVersion: 1,
                  requestId: message.requestId,
                  ok: true,
                  code: null,
                  status: null,
                  settings: (
                    message.payload as { settings: Record<string, unknown> }
                  ).settings,
                };
              if (
                providers !== undefined &&
                message.type === "GET_PROVIDER_STATUS"
              )
                return {
                  protocolVersion: 1,
                  requestId: message.requestId,
                  ok: true,
                  code: null,
                  status: null,
                  settings: {
                    schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
                    providers,
                  },
                };
              return undefined;
            };
            if (workerSeen.answers) setTimeout(() => callback(answer()), 0);
          }
          return undefined;
        },
        onMessage: { addListener: () => undefined },
      },
      storage: {
        local: {
          get: async (keys?: string | string[] | null) => pick(local, keys),
          set: async (items: Record<string, unknown>) => {
            messagesSeen.localSets.push(items);
            Object.assign(local, items);
          },
          remove: async () => undefined,
          onChanged: { addListener: () => undefined },
        },
        session: {
          get: async (keys?: string | string[] | null) => pick(session, keys),
          set: async () => undefined,
          remove: async () => undefined,
        },
        sync: { get: async () => ({}), set: async () => undefined },
        onChanged: {
          addListener: (
            listener: (changes: Record<string, unknown>, area: string) => void,
          ) => {
            storageSeen.listeners.push(listener);
          },
          removeListener: (
            listener: (changes: Record<string, unknown>, area: string) => void,
          ) => {
            const index = storageSeen.listeners.indexOf(listener);
            if (index >= 0) storageSeen.listeners.splice(index, 1);
          },
        },
      },
      tabs: {
        query: async (query: { url?: string }) =>
          query.url !== undefined &&
          windows.created.some((created) => created.url === query.url)
            ? [{ id: 9, windowId: 70, url: query.url }]
            : [],
        create: async () => ({ id: 1 }),
      },
      windows: {
        create: async (options: { url?: string; type?: string }) => {
          windows.created.push(options);
          return { id: 70 };
        },
        update: async (windowId: number) => {
          windows.focused.push(windowId);
          return { id: windowId };
        },
      },
      permissions: { contains: async () => true, request: async () => true },
      i18n: { getUILanguage: () => "en" },
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      confirm: () => true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      postMessage: () => undefined,
    },
  });
  Object.defineProperty(globalThis, "location", {
    configurable: true,
    value: { hash: "", pathname: "/options.html", search: "" },
  });
  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => mainElement;
  surface.body = new FakeElement("body");
};

afterEach(() => {
  vi.useRealTimers();
  workerSeen.answers = true;
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "location");
  Reflect.deleteProperty(globalThis, "history");
  removeFakeDocument();
  vi.resetModules();
});

const corp: ProviderEntry = {
  id: "s3-corp",
  name: "corp",
  kind: "s3",
  enabled: false,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
};

const activations = (): string[] =>
  messagesSeen.sent
    .filter((m) => m.type === "ACTIVATE_MANUAL_CONFIGURATION")
    .map((m) => (m.payload as { rawIni: string }).rawIni);

const saves = (): Record<string, unknown>[] =>
  messagesSeen.sent.filter((m) => m.type === "SAVE_PROVIDER_SETTINGS");

describe("what the options page builds", () => {
  it("mounts its sections, even when storage answers nothing", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));

    expect(main.children.length).toBeGreaterThan(0);
  }, 30_000);

  it("offers to resume listening after a reload while a session was live", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main, {
      "assistant.bridge": {
        port: AGENT_PORT_MIN,
        secret: "a".repeat(43),
        proof: "b".repeat(43),
        expiresAt: Date.now() + 60_000,
      },
    });

    await import("../src/options");

    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "assistant-resume") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    await vi.waitFor(() => {
      found.length = 0;
      walk(main);
      expect(found).toHaveLength(1);
      expect(found[0]?.hidden).toBe(false);
    });
  }, 30_000);

  it("keeps resume hidden when no session was live", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));

    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "assistant-resume") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    walk(main);
    expect(found).toHaveLength(1);
    expect(found[0]?.hidden).toBe(true);
  }, 30_000);

  it("opens the session details window once, and focuses it after", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));

    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "options-session-details") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    walk(main);
    expect(found).toHaveLength(1);
    expect(found[0]?.textContent).toBe("Open");

    found[0]!.dispatch("click");
    await new Promise((done) => setTimeout(done, 0));
    found[0]!.dispatch("click");
    await new Promise((done) => setTimeout(done, 0));

    expect(windows.created).toEqual([
      expect.objectContaining({
        url: "chrome-extension://test/session-details.html",
        type: "popup",
      }),
    ]);
    expect(windows.focused).toEqual([70]);
  }, 30_000);

  it("puts the session settings in General and the session list under Diagnostics", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));

    const find = (node: FakeElement, id: string): FakeElement | null => {
      if (node.id === id) return node;
      for (const child of node.children) {
        const hit = find(child as FakeElement, id);
        if (hit) return hit;
      }
      return null;
    };
    expect(find(main, "options-panel-session")).toBeNull();
    const general = find(main, "options-panel-appearance");
    const generalIds = general?.children.map((child) => child.id) ?? [];
    expect(generalIds.indexOf("options-appearance")).toBeLessThan(
      generalIds.indexOf("options-session"),
    );
    expect(generalIds.indexOf("options-session")).toBeLessThan(
      generalIds.indexOf("settings-ini-session"),
    );
    expect(generalIds.indexOf("settings-ini-session")).toBeLessThan(
      generalIds.indexOf("options-console"),
    );
    const diagnostics = find(main, "options-panel-diagnostics");
    expect(
      diagnostics ? find(diagnostics, "options-session-details") : null,
    ).not.toBeNull();
    expect(
      general ? find(general, "options-session-details") : null,
    ).toBeNull();
  }, 30_000);

  it("pulls a saved settings section into the page when it opens", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        "configuration.manualIni":
          "[profile example]\nregion = us-east-1\n\n[sws-settings]\ntheme = dark\n",
      },
    );

    await import("../src/options");

    await vi.waitFor(() => {
      expect(
        messagesSeen.localSets.map((items) => items["settings.ui"]),
      ).toContainEqual(expect.objectContaining({ theme: "dark" }));
    });
  }, 30_000);

  it("waits until this device has taken what an older version synced before it derives anything", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    const local: Record<string, unknown> = {
      [RETIRED_SYNC_IMPORT_MARK_KEY]: false,
      "configuration.manualIni":
        "[profile example]\nregion = us-east-1\n\n[sws-settings]\ntheme = dark\n",
    };
    stub(main, {}, local, [corp]);

    await import("../src/options");
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
    });
    await new Promise((done) => setTimeout(done, 50));

    expect(messagesSeen.localSets.some((items) => "settings.ui" in items)).toBe(
      false,
    );
    expect(activations()).toHaveLength(0);

    local[RETIRED_SYNC_IMPORT_MARK_KEY] = true;
    for (const listener of storageSeen.listeners)
      listener({ [RETIRED_SYNC_IMPORT_MARK_KEY]: { newValue: true } }, "local");

    await vi.waitFor(() => {
      expect(
        messagesSeen.localSets.map((items) => items["settings.ui"]),
      ).toContainEqual(expect.objectContaining({ theme: "dark" }));
    });
  }, 30_000);

  it("opens a requested portal without waiting for what an older version synced, and never derives without it", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        [RETIRED_SYNC_IMPORT_MARK_KEY]: false,
        "configuration.manualIni":
          "[profile example]\nregion = us-east-1\n\n[sws-settings]\ntheme = dark\n",
      },
      [],
    );
    const portal = "https://ssoins-example111111111.portal.eu-west-1.app.aws";
    Object.defineProperty(globalThis, "location", {
      configurable: true,
      value: {
        hash: portalOfferLink(portal).slice("options.html".length),
        pathname: "/options.html",
        search: "",
      },
    });
    Object.defineProperty(globalThis, "history", {
      configurable: true,
      value: { replaceState: () => undefined },
    });

    try {
      await import("../src/options");
      await vi.waitFor(() => {
        expect(findById(main, "provider-portal-dialog")?.open).toBe(true);
      });
      await new Promise((done) => setTimeout(done, 5_200));

      expect(
        messagesSeen.localSets.some((items) => "settings.ui" in items),
      ).toBe(false);
      expect(activations()).toHaveLength(0);
    } finally {
      Reflect.deleteProperty(globalThis, "history");
    }
  }, 30_000);

  it("keeps an enabled project Provider while the config file migration is pending", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        "configuration.manualIni": "[profile example]\nregion = us-east-1\n",
        "settings.configFileFilled": true,
        "settings.configFileMigrationNeeded": true,
      },
      [
        {
          id: "projects",
          name: "AWS projects",
          kind: "project",
          enabled: true,
        },
      ],
    );

    await import("../src/options");
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_PROVIDER_STATUS"),
      ).toBe(true);
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
    });
    await new Promise((done) => setTimeout(done, 100));

    expect(saves()).toHaveLength(0);
  }, 30_000);

  it("fills the config file with saved settings and providers on first open", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        "configuration.manualIni": "[profile example]\nregion = us-east-1\n",
        [UI_SETTINGS_STORAGE_KEY]: { ...DEFAULT_UI_SETTINGS, theme: "dark" },
      },
      [corp],
    );

    await import("../src/options");

    await vi.waitFor(() => {
      expect(messagesSeen.localSets).toContainEqual({
        "settings.configFileFilled": true,
      });
      const status = findById(main, "ini-status");
      expect(status?.textContent).toBe(providerCopy("en").configFileFilled(2));
      expect(status?.getAttribute("role")).toBe("status");
    });
    const [text] = activations();
    expect(activations()).toHaveLength(1);
    expect(text.startsWith("[profile example]\nregion = us-east-1\n\n")).toBe(
      true,
    );
    expect(text).toContain("[sws-settings]\ntheme = dark\n");
    expect(text).toContain("[sso-session corp]");
  }, 30_000);

  it("does not fill the config file again once it has been filled", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        "configuration.manualIni": "[profile example]\nregion = us-east-1\n",
        [UI_SETTINGS_STORAGE_KEY]: { ...DEFAULT_UI_SETTINGS, theme: "dark" },
        "settings.configFileFilled": true,
      },
      [corp],
    );

    await import("../src/options");
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_PROVIDER_STATUS"),
      ).toBe(true);
    });
    await new Promise((done) => setTimeout(done, 50));

    expect(activations()).toHaveLength(0);
    expect(findById(main, "ini-status")?.textContent).not.toBe(
      providerCopy("en").configFileFilled(2),
    );
  }, 30_000);

  it("leaves a disabled config file alone on first open", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      { [UI_SETTINGS_STORAGE_KEY]: { ...DEFAULT_UI_SETTINGS, theme: "dark" } },
      [corp],
    );

    await import("../src/options");
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_PROVIDER_STATUS"),
      ).toBe(true);
    });
    await new Promise((done) => setTimeout(done, 50));

    expect(activations()).toHaveLength(0);
    expect(messagesSeen.localSets).not.toContainEqual({
      "settings.configFileFilled": true,
    });
  }, 30_000);

  it("keeps a removed config file section removed on open, and unlinks its provider on activation", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      { "configuration.manualIni": "[profile example]\nregion = us-east-1\n" },
      [{ ...corp, derivedFrom: "corp" }],
    );

    await import("../src/options");
    await vi.waitFor(() => {
      expect(messagesSeen.localSets).toContainEqual({
        "settings.configFileFilled": true,
      });
    });

    expect(activations()).toHaveLength(0);
    expect(saves()).toHaveLength(0);

    findById(main, "config-activate")?.dispatch("click");
    await vi.waitFor(() => {
      expect(saves()).toHaveLength(1);
    });
    const [saved] = saves();
    expect(
      (saved.payload as { settings: { providers: ProviderEntry[] } }).settings
        .providers[0],
    ).toEqual({ ...corp, derivedFrom: null });
  }, 30_000);

  it("lists the reasons of a rejection that name no profile", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      { "configuration.manualIni": "[sso-session corp]\nregion = us-east-1\n" },
      undefined,
      [
        {
          severity: "error",
          code: "CONFIG_PARSE_RECOVERED",
          message: "Skipped a malformed line.",
          line: 2,
        },
        {
          severity: "error",
          code: "CONFIG_PARSE_FAILED",
          message: "Reason without a profile.",
        },
        {
          severity: "error",
          code: "PROFILE_INVALID",
          profile: "elsewhere",
          message: "Reason for a profile outside the text.",
        },
      ],
    );

    await import("../src/options");
    await vi.waitFor(() => {
      expect(findById(main, "config-activate")).not.toBeNull();
    });
    findById(main, "config-activate")!.dispatch("click");

    await vi.waitFor(() => {
      const list = findById(main, "ini-diagnostics")!;
      const shown = list.children.map(
        (item) => (item.children[0] as FakeElement).textContent,
      );
      expect(shown).toHaveLength(3);
      expect(shown[0]).toContain("Skipped a malformed line.");
      expect(shown[1]).toContain("Reason without a profile.");
      expect(shown[2]).toContain("Reason for a profile outside the text.");
    });
  }, 30_000);

  it("writes an unchecked linked setting back to the manual configuration", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        "configuration.manualIni":
          "[profile example]\nregion = us-east-1\n\n[sws-settings]\nlifecycle_automation_enabled = true\n",
      },
    );

    await import("../src/options");

    const toggle = await vi.waitFor(() => {
      const found = findById(main, "options-lifecycle-automation");
      expect(found).not.toBeNull();
      return found as FakeElement;
    });
    await vi.waitFor(() => {
      expect(toggle.checked).toBe(true);
    });
    toggle.checked = false;
    toggle.dispatch("change");

    await vi.waitFor(() => {
      expect(messagesSeen.sent).toContainEqual(
        expect.objectContaining({
          type: "ACTIVATE_MANUAL_CONFIGURATION",
          payload: {
            rawIni:
              "[profile example]\nregion = us-east-1\n\n[sws-settings]\nlifecycle_automation_enabled = false\n",
          },
        }),
      );
    });
  }, 30_000);

  it("writes the effective columns chosen on the page back to the config file", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        "configuration.manualIni":
          "[profile example]\nregion = us-east-1\n\n[sws-settings]\ntheme = dark\n",
      },
    );

    await import("../src/options");

    const box = await vi.waitFor(() => {
      const found = findById(main, "effective-configuration-column-uses");
      expect(found).not.toBeNull();
      return found as FakeElement;
    });
    box.checked = false;
    box.dispatch("change");

    await vi.waitFor(() => {
      expect(activations()).toContainEqual(
        expect.stringMatching(
          /^effective_columns = profile,display,target,account,color,tags,origin,usable$/m,
        ),
      );
    });
  }, 30_000);

  it("refreshes the effective table when the profile counts change while the page is open", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "effective-configuration-refresh") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    walk(main);
    expect(found).toHaveLength(1);
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
      expect(found[0]!.disabled).toBe(false);
    });
    const refresh = found[0]!;
    expect(refresh.disabled).toBe(false);

    for (const listener of storageSeen.listeners)
      listener({ [PROFILE_USAGE_STORAGE_KEY]: { newValue: {} } }, "local");

    expect(refresh.disabled).toBe(true);
  }, 30_000);

  const loadEffectiveRefresh = async (): Promise<{
    main: FakeElement;
    refresh: FakeElement;
  }> => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "effective-configuration-refresh") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    walk(main);
    expect(found).toHaveLength(1);
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
      expect(found[0]!.disabled).toBe(false);
    });
    return { main, refresh: found[0]! };
  };

  it("refreshes the effective table when the tag rules change while the page is open", async () => {
    const { refresh } = await loadEffectiveRefresh();
    expect(refresh.disabled).toBe(false);

    for (const listener of storageSeen.listeners)
      listener(
        {
          [UI_SETTINGS_STORAGE_KEY]: {
            oldValue: DEFAULT_UI_SETTINGS,
            newValue: {
              ...DEFAULT_UI_SETTINGS,
              tagRules: [{ tag: "prod", listed: "always" }],
            },
          },
        },
        "local",
      );

    expect(refresh.disabled).toBe(true);
  }, 30_000);

  it("refreshes the effective table when the tag colour setting changes on the page", async () => {
    const { main, refresh } = await loadEffectiveRefresh();
    expect(refresh.disabled).toBe(false);

    const toggle = findById(main, "options-tag-prefer-color");
    expect(toggle).not.toBeNull();
    toggle!.checked = true;
    toggle!.dispatch("change");

    expect(refresh.disabled).toBe(true);
  }, 30_000);

  it("refreshes the effective table when only the tag colour setting changes in storage", async () => {
    const { refresh } = await loadEffectiveRefresh();
    expect(refresh.disabled).toBe(false);

    for (const listener of storageSeen.listeners)
      listener(
        {
          [UI_SETTINGS_STORAGE_KEY]: {
            oldValue: DEFAULT_UI_SETTINGS,
            newValue: { ...DEFAULT_UI_SETTINGS, preferTagColor: true },
          },
        },
        "local",
      );

    expect(refresh.disabled).toBe(true);
  }, 30_000);

  it("puts the tag colour checkbox back when the write-back is refused", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(
      main,
      {},
      {
        "configuration.manualIni":
          "[profile example]\nregion = us-east-1\n\n[sws-settings]\nprefer_tag_color = true\n[sws-settings]\nprefer_tag_color = true\n",
        [UI_SETTINGS_STORAGE_KEY]: {
          ...DEFAULT_UI_SETTINGS,
          preferTagColor: true,
        },
      },
    );

    await import("../src/options");

    const toggle = await vi.waitFor(() => {
      const found = findById(main, "options-tag-prefer-color");
      expect(found).not.toBeNull();
      return found as FakeElement;
    });
    await vi.waitFor(() => {
      expect(toggle.checked).toBe(true);
    });
    toggle.checked = false;
    toggle.dispatch("change");

    await vi.waitFor(() => {
      expect(toggle.checked).toBe(true);
    });
    const saved = messagesSeen.localSets.flatMap((items) => {
      const entry = items[UI_SETTINGS_STORAGE_KEY] as
        | { preferTagColor?: boolean }
        | undefined;
      return entry ? [entry] : [];
    });
    expect(saved.some((entry) => entry.preferTagColor === false)).toBe(false);
  }, 30_000);

  it("leaves the effective table alone when only the theme changes", async () => {
    const { refresh } = await loadEffectiveRefresh();
    expect(refresh.disabled).toBe(false);

    for (const listener of storageSeen.listeners)
      listener(
        {
          [UI_SETTINGS_STORAGE_KEY]: {
            oldValue: DEFAULT_UI_SETTINGS,
            newValue: { ...DEFAULT_UI_SETTINGS, theme: "dark" },
          },
        },
        "local",
      );

    expect(refresh.disabled).toBe(false);
  }, 30_000);
});

describe("the settings page's Organization section", () => {
  const ORG_LOCATION = {
    startUrl: "https://example.awsapps.com/start",
    region: "us-east-1",
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  };
  const SAVED_ORG =
    "[profile example]\nregion = us-east-1\n\n[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\nsws_s3_account_id = 111122223333\nsws_s3_role_name = ConfigReader\n";
  const SAVED_PLAIN = "[profile example]\nregion = us-east-1\n";
  const linkedCorp: ProviderEntry = { ...corp, derivedFrom: "corp" };
  const readyCorp: ProviderEntry = { ...linkedCorp, enabled: true };

  const organizationDocument: OrganizationDocument = {
    version: 1,
    settings: {
      theme: { strength: "fixed", value: "dark" },
      consoleEnhancements: {
        tabGrouping: { strength: "fixed", value: true },
      },
    },
    tagRules: [
      { tag: "prod", listed: "always", color: "#d13212", strength: "fixed" },
    ],
    providers: [
      {
        id: "roles",
        strength: "recommended",
        kind: "s3",
        name: "Team roles",
        sources: ["identity-center", "s3"],
        region: "us-east-1",
        bucket: "example-config",
        key: "roles.ini",
        awsDeployment: {
          kind: "identity-center",
          startUrl: "https://example.awsapps.com/start",
          oidcRegion: "us-east-1",
        },
        fetchIdentity: {
          accountId: "111122223333",
          rolePatterns: ["ConfigReader"],
        },
      },
    ],
  };

  const record: OrganizationRecord = {
    ...EMPTY_ORGANIZATION_RECORD,
    setup: {
      providerId: "identity-center-1",
      approved: true,
      location: ORG_LOCATION,
    },
    source: "setup",
    status: "applied",
    checkedAt: Date.now() - 60_000,
    document: organizationDocument,
    skipped: [],
  };

  const hasClass = (node: FakeElement, name: string): boolean =>
    node.className.split(" ").includes(name) || node.classList.contains(name);

  const findByClass = (root: FakeElement, name: string): FakeElement | null => {
    if (hasClass(root, name)) return root;
    for (const child of root.children) {
      const hit = findByClass(child as FakeElement, name);
      if (hit) return hit;
    }
    return null;
  };

  const descendants = (root: FakeElement): FakeElement[] => [
    root,
    ...root.children.flatMap((child) => descendants(child as FakeElement)),
  ];

  const textOf = (node: FakeElement): string =>
    node.children.length > 0
      ? node.children.map((child) => textOf(child as FakeElement)).join("")
      : (node.textContent ?? "");

  const pause = (): Promise<void> =>
    new Promise((done) => setTimeout(done, 50));

  const settle = async (): Promise<void> => {
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_PROVIDER_STATUS"),
      ).toBe(true);
    });
    await pause();
  };

  const load = async (
    local: Record<string, unknown>,
    providers: ProviderEntry[],
    link?: SetupLink,
  ): Promise<FakeElement> => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main, {}, { "settings.configFileFilled": true, ...local }, providers);
    if (link !== undefined) arriveWith(link);
    await import("../src/options");
    await settle();
    return main;
  };

  const arriveWith = (link: SetupLink, framed = false): void => {
    const page = globalThis as unknown as {
      window: { top?: unknown };
      location: { hash: string };
      history: unknown;
    };
    page.window.top = framed ? {} : page.window;
    page.location.hash = setupLinkPage(link).replace("options.html", "");
    page.history = {
      replaceState: (_state: unknown, _title: string, url: string) => {
        page.location.hash = new URL(url, "https://example.com").hash;
      },
    };
  };

  const inPanel = (
    main: FakeElement,
    section: "organization" | "providers",
    id: string,
  ): FakeElement | null =>
    findById(findById(main, `options-panel-${section}`)!, id);

  const recordChange = (next: OrganizationRecord): void => {
    for (const listener of [...storageSeen.listeners])
      listener({ [ORGANIZATION_STORAGE_KEY]: { newValue: next } }, "local");
  };

  const awaiting: OrganizationRecord = {
    ...record,
    status: "awaiting-review",
  };

  const PORTAL_PAYLOAD =
    "v=2&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1";

  const tabOf = (main: FakeElement): FakeElement =>
    findById(main, "options-tab-organization")!;

  const rowsOf = (main: FakeElement): FakeElement[] =>
    descendants(findById(main, "options-panel-organization")!).filter((found) =>
      hasClass(found, "organization-offer"),
    );

  it("mounts the organization tab and shows the stored record, then its change", async () => {
    const main = await load(
      {
        "settings.optionsSection": "organization",
        [ORGANIZATION_STORAGE_KEY]: record,
      },
      [],
    );
    await vi.waitFor(() => {
      expect(
        findById(main, "options-tab-organization")?.getAttribute(
          "aria-selected",
        ),
      ).toBe("true");
      expect(textOf(findById(main, "organization-status")!)).toBe(
        organizationCopy("en").status.applied,
      );
    });

    for (const listener of storageSeen.listeners)
      listener(
        {
          [ORGANIZATION_STORAGE_KEY]: {
            oldValue: record,
            newValue: { ...record, status: "awaiting-review" },
          },
        },
        "local",
      );

    await vi.waitFor(() => {
      expect(textOf(findById(main, "organization-status")!)).toBe(
        organizationCopy("en").status["awaiting-review"],
      );
    });
  }, 30_000);

  it("asks Connect for the access of a Provider as it is stored now, not as it was when the page opened", async () => {
    const startUrl =
      "https://ssoins-example000000000.portal.ap-northeast-1.app.aws";
    const oidc: ProviderEntry = {
      ...corp,
      id: "s3-org-roles",
      name: "roles",
      enabled: true,
      awsDeployment: {
        kind: "identity-center",
        startUrl,
        oidcRegion: "ap-northeast-1",
      },
    };
    const providers: ProviderEntry[] = [oidc];
    const main = await load({}, providers);
    const requested: string[][] = [];
    (
      globalThis as unknown as {
        chrome: { permissions: { request: unknown } };
      }
    ).chrome.permissions.request = async ({
      origins,
    }: {
      origins: string[];
    }) => {
      requested.push(origins);
      return false;
    };

    const portal: ProviderEntry = {
      ...oidc,
      awsDeployment: { ...oidc.awsDeployment, method: "portal-session" },
    };
    providers.splice(0, 1, portal);
    for (const listener of storageSeen.listeners)
      listener(
        {
          "configuration.provider.settings": {
            oldValue: { schemaVersion: 2, providers: [oidc] },
            newValue: { schemaVersion: 2, providers: [portal] },
          },
        },
        "local",
      );
    await pause();

    findByClass(main, "provider-row-connect")!.dispatch("click");
    await vi.waitFor(() => {
      expect(requested).toHaveLength(1);
    });
    expect(requested[0]).toContain(`${startUrl}/*`);
    expect(requested[0]!.some((origin) => origin.includes("oidc."))).toBe(
      false,
    );
  }, 30_000);

  it("offers Set up for a saved config file whose provider is ready, and shows the flow in place", async () => {
    const main = await load({ "configuration.manualIni": SAVED_ORG }, [
      readyCorp,
    ]);
    await vi.waitFor(() => expect(rowsOf(main)).toHaveLength(1));
    const setUp = findByClass(rowsOf(main)[0], "organization-offer-set-up");
    expect(setUp).not.toBeNull();

    const create = vi.spyOn(chrome.tabs, "create");
    setUp!.dispatch("click");

    await vi.waitFor(() =>
      expect(
        inPanel(main, "organization", "organization-setup-approve"),
      ).not.toBeNull(),
    );
    expect(rowsOf(main)).toHaveLength(0);
    expect(create).not.toHaveBeenCalled();
  }, 30_000);

  it("shows Connect first until the provider is ready, then Set up", async () => {
    const providers = [linkedCorp];
    const main = await load(
      { "configuration.manualIni": SAVED_ORG },
      providers,
    );
    await vi.waitFor(() => expect(rowsOf(main)).toHaveLength(1));
    const notReady = rowsOf(main)[0];
    expect(findByClass(notReady, "organization-offer-set-up")).toBeNull();
    expect(
      textOf(findByClass(notReady, "organization-offer-connect-first")!),
    ).toBe(organizationCopy("en").connectFirst("corp"));

    providers[0] = readyCorp;
    for (const listener of storageSeen.listeners)
      listener(
        { "configuration.provider.settings": { newValue: {} } },
        "local",
      );

    await vi.waitFor(() => {
      expect(
        findByClass(rowsOf(main)[0], "organization-offer-set-up"),
      ).not.toBeNull();
    });
  }, 30_000);

  it("offers nothing for text in the editor until the config file is activated", async () => {
    const main = await load({ "configuration.manualIni": SAVED_PLAIN }, [
      readyCorp,
    ]);
    expect(rowsOf(main)).toHaveLength(0);

    const editor = findById(main, "ini")!;
    editor.value = SAVED_ORG;
    editor.dispatch("input");
    await pause();
    expect(rowsOf(main)).toHaveLength(0);

    expect(tabOf(main).hidden).toBe(true);

    findById(main, "config-activate")!.dispatch("click");
    await vi.waitFor(() => expect(rowsOf(main)).toHaveLength(1));
    expect(tabOf(main).hidden).toBe(false);
  }, 30_000);

  it("reselects the organization section without waiting for what an older version synced", async () => {
    const main = await load(
      {
        [RETIRED_SYNC_IMPORT_MARK_KEY]: false,
        "settings.optionsSection": "organization",
        [ORGANIZATION_STORAGE_KEY]: record,
      },
      [],
    );

    await vi.waitFor(() => {
      expect(
        findById(main, "options-tab-organization")?.getAttribute(
          "aria-selected",
        ),
      ).toBe("true");
    });
  }, 30_000);

  it("hides the organization tab and falls back from it while nothing names an organization", async () => {
    const main = await load(
      {
        "settings.optionsSection": "organization",
        "configuration.manualIni": SAVED_PLAIN,
      },
      [],
    );
    expect(tabOf(main).hidden).toBe(true);
    expect(findById(main, "options-panel-organization")!.hidden).toBe(true);
    expect(
      findById(main, "options-tab-providers")?.getAttribute("aria-selected"),
    ).toBe("true");
  }, 30_000);

  it("shows the organization tab for a browser policy", async () => {
    const main = await load(
      {
        [ORGANIZATION_STORAGE_KEY]: {
          ...EMPTY_ORGANIZATION_RECORD,
          policyLocation: ORG_LOCATION,
        },
      },
      [],
    );
    await vi.waitFor(() => expect(tabOf(main).hidden).toBe(false));
  }, 30_000);

  it("takes a setup code in the config file panel and shows the flow in place", async () => {
    const main = await load({}, []);
    expect(tabOf(main).hidden).toBe(true);
    const create = vi.spyOn(chrome.tabs, "create");

    findById(main, "organization-setup-code-input")!.value =
      formatSetupPayload(ORG_LOCATION);
    findById(main, "organization-setup-code-continue")!.dispatch("click");

    await vi.waitFor(() =>
      expect(
        inPanel(main, "organization", "organization-setup-approve"),
      ).not.toBeNull(),
    );
    expect(tabOf(main).getAttribute("aria-selected")).toBe("true");
    expect(create).not.toHaveBeenCalled();
  }, 30_000);

  const setupLink: SetupLink = {
    kind: "setup",
    payload: formatSetupPayload(ORG_LOCATION),
  };

  it("keeps the organization section selected for a setup link while the record says nothing, until Cancel", async () => {
    const main = await load({}, [], setupLink);
    expect(location.hash).toBe("");
    const shown = () => ({
      hidden: tabOf(main).hidden,
      selected: tabOf(main).getAttribute("aria-selected"),
    });
    expect(shown()).toEqual({ hidden: false, selected: "true" });
    expect(
      inPanel(main, "organization", "organization-setup-start-url")
        ?.textContent,
    ).toBe(ORG_LOCATION.startUrl);
    expect(inPanel(main, "organization", "options-organization")).toBeNull();

    recordChange(EMPTY_ORGANIZATION_RECORD);
    await pause();
    expect(shown()).toEqual({ hidden: false, selected: "true" });
    expect(
      messagesSeen.sent.filter((m) =>
        String(m.type).startsWith("ORGANIZATION_"),
      ),
    ).toEqual([]);
    expect(saves()).toEqual([]);

    findById(main, "organization-setup-cancel")!.dispatch("click");
    await vi.waitFor(() => expect(tabOf(main).hidden).toBe(true));
    expect(
      findById(main, "options-tab-providers")?.getAttribute("aria-selected"),
    ).toBe("true");
    expect(
      inPanel(main, "organization", "options-organization"),
    ).not.toBeNull();
    expect(messagesSeen.sent.map((m) => m.type)).toContain(
      "ORGANIZATION_DECLINE",
    );
  }, 30_000);

  it("shows a portal-only link at the top of the providers panel", async () => {
    const main = await load({}, [], { kind: "setup", payload: PORTAL_PAYLOAD });
    const panel = findById(main, "options-panel-providers")!;
    expect(panel.hidden).toBe(false);
    expect(panel.children[0].id).toBe("organization-setup");
    expect(panel.children.length).toBeGreaterThan(1);
    expect(tabOf(main).hidden).toBe(true);
  }, 30_000);

  it("keeps an unsaved configuration draft when a portal is approved", async () => {
    const main = await load({}, [], { kind: "setup", payload: PORTAL_PAYLOAD });
    vi.spyOn(chrome.permissions, "request").mockImplementation(
      async () => true,
    );
    const editor = findById(main, "ini")!;
    const draft = "[profile unsaved]\nrole_arn = draft";
    editor.value = draft;
    await vi.waitFor(() =>
      expect(findById(main, "organization-setup-approve")).not.toBeNull(),
    );
    findById(main, "organization-setup-approve")!.dispatch("click");
    await vi.waitFor(() => expect(editor.value).toContain("[sso-session "));
    expect(editor.value.startsWith(`${draft}\n`)).toBe(true);
  }, 30_000);

  it("shows a check link in the organization panel and adds its portal in a new tab", async () => {
    const main = await load({}, [], { ...setupLink, kind: "check" });
    expect(tabOf(main).getAttribute("aria-selected")).toBe("true");
    const create = vi.spyOn(chrome.tabs, "create");
    inPanel(
      main,
      "organization",
      "organization-setup-check-add-portal",
    )!.dispatch("click");
    expect(create).toHaveBeenCalledExactlyOnceWith({
      url: `chrome-extension://test/options.html#setup=${PORTAL_PAYLOAD}`,
    });
    expect(findById(main, "organization-check")).not.toBeNull();
  }, 30_000);

  it("shows the consent screen once for a request from the setup page, and sends only what it showed", async () => {
    const main = await load({}, [readyCorp], {
      kind: "share",
      payload: "ticket-1",
    });
    expect(location.hash).toBe("");
    expect(tabOf(main).getAttribute("aria-selected")).toBe("true");
    const shown = inPanel(main, "organization", "site-share-content")!;
    expect(
      messagesSeen.sent
        .map((m) => m.type)
        .filter((type) => String(type).startsWith("SITE_BRIDGE_")),
    ).toEqual(["SITE_BRIDGE_SHARE_CHECK"]);
    findById(main, "organization-setup-share-approve")!.dispatch("click");
    expect(messagesSeen.sent.at(-1)).toEqual({
      type: "SITE_BRIDGE_SHARE_APPROVE",
      ticket: "ticket-1",
      document: shown.textContent,
    });
  }, 30_000);

  it("previews a draft without saving or requesting anything", async () => {
    await load({}, [readyCorp]);
    const usual = {
      sent: messagesSeen.sent.map((m) => String(m.type)).sort(),
      sets: structuredClone(messagesSeen.localSets),
    };
    vi.resetModules();
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    const main = await load({}, [readyCorp], {
      kind: "preview",
      payload: "draft-1",
    });
    expect(inPanel(main, "organization", "site-preview-roles")).not.toBeNull();
    expect(messagesSeen.sent.map((m) => String(m.type)).sort()).toEqual(
      [...usual.sent, "SITE_BRIDGE_DRAFT_TAKE"].sort(),
    );
    expect(messagesSeen.localSets).toEqual([
      ...usual.sets,
      { "settings.optionsSection": "organization" },
    ]);
    expect(fetched).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  }, 30_000);

  it("leaves one flow and no extra listener after a second link", async () => {
    const main = await load({}, [readyCorp], setupLink);
    const listeners = storageSeen.listeners.length;
    findById(main, "organization-setup-approve")!.dispatch("click");
    await vi.waitFor(() =>
      expect(storageSeen.listeners.length).toBe(listeners + 1),
    );

    findById(main, "organization-setup-code-input")!.value = PORTAL_PAYLOAD;
    findById(main, "organization-setup-code-continue")!.dispatch("click");
    expect(storageSeen.listeners.length).toBe(listeners);
    recordChange(awaiting);
    await pause();
    expect(
      descendants(main).filter((node) => node.id === "organization-setup"),
    ).toHaveLength(1);
    expect(
      inPanel(main, "providers", "organization-setup-start-url"),
    ).not.toBeNull();
    expect(findById(main, "organization-setup-apply")).toBeNull();
  }, 30_000);

  it("asks for access within the click, and keeps the not-connected note after Apply", async () => {
    const providers: ProviderEntry[] = [readyCorp];
    const main = await load({}, providers, setupLink);
    const request = vi
      .spyOn(chrome.permissions, "request")
      .mockImplementation(async () => true);
    findById(main, "organization-setup-approve")!.dispatch("click");
    expect(request).toHaveBeenCalledTimes(1);
    await vi.waitFor(() =>
      expect(findById(main, "organization-setup-sign-in-again")).not.toBeNull(),
    );
    recordChange(awaiting);
    await vi.waitFor(() =>
      expect(findById(main, "organization-setup-apply")).not.toBeNull(),
    );

    request.mockImplementation(async () => false);
    providers.push(
      organizationProviderEntry(organizationDocument.providers![0]),
    );
    findById(main, "organization-setup-apply")!.dispatch("click");
    expect(request).toHaveBeenCalledTimes(2);
    recordChange(record);
    await vi.waitFor(() => {
      expect(findById(main, "organization-setup")).toBeNull();
      const note = inPanel(main, "organization", "organization-not-connected");
      expect(note?.hidden).toBe(false);
      expect(note?.textContent).toBe(organizationCopy("en").notConnected);
    });
    expect(textOf(findById(main, "organization-status")!)).toBe(
      organizationCopy("en").status.applied,
    );
  }, 30_000);

  it.each([
    ["the worker does not answer", false],
    ["the page is inside a frame", true],
  ])(
    "does not start the flow when %s",
    async (_, framed) => {
      vi.useFakeTimers();
      installFakeDocument();
      const main = new FakeElement("main");
      stub(main, {}, { "settings.configFileFilled": true }, []);
      arriveWith(setupLink, framed);
      workerSeen.answers = framed;
      await import("../src/options");
      for (let step = 0; step < 20; step += 1)
        await vi.advanceTimersByTimeAsync(1_000);
      expect(findById(main, "organization-setup")).toBeNull();
      expect(findById(main, "worker-unresponsive")?.hidden).toBe(framed);
      expect(tabOf(main).hidden).toBe(true);
    },
    30_000,
  );
});

describe("the config file editor's synced sections", () => {
  const findByClass = (root: FakeElement, name: string): FakeElement | null => {
    if (
      root.className.split(" ").includes(name) ||
      root.classList.contains(name)
    )
      return root;
    for (const child of root.children) {
      const hit = findByClass(child as FakeElement, name);
      if (hit) return hit;
    }
    return null;
  };

  const textOf = (node: FakeElement): string =>
    node.children.length > 0
      ? node.children.map((child) => textOf(child as FakeElement)).join("")
      : (node.textContent ?? "");

  const pause = (): Promise<void> =>
    new Promise((done) => setTimeout(done, 50));

  const settle = async (): Promise<void> => {
    await vi.waitFor(() => {
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_ACTIVE_CONFIGURATION"),
      ).toBe(true);
      expect(
        messagesSeen.sent.some((m) => m.type === "GET_PROVIDER_STATUS"),
      ).toBe(true);
    });
    await pause();
  };

  const load = async (
    local: Record<string, unknown>,
    providers: ProviderEntry[],
  ): Promise<FakeElement> => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main, {}, { "settings.configFileFilled": true, ...local }, providers);
    await import("../src/options");
    await settle();
    return main;
  };

  const pasteOverAll = (
    main: FakeElement,
    pasted: string,
  ): { editor: FakeElement; preventDefault: ReturnType<typeof vi.fn> } => {
    const editor = findById(main, "ini")!;
    const preventDefault = vi.fn();
    Object.assign(editor, {
      selectionStart: 0,
      selectionEnd: editor.value.length,
      setSelectionRange: () => undefined,
      dispatchEvent: (event: Event) => {
        editor.dispatch(event.type, event);
        return true;
      },
    });
    editor.dispatch("paste", {
      clipboardData: { getData: () => pasted },
      preventDefault,
    });
    return { editor, preventDefault };
  };

  const tagRulesChange = async (
    oldRules: typeof PROD,
    newRules: typeof PROD,
  ): Promise<void> => {
    for (const listener of storageSeen.listeners)
      listener(
        {
          [UI_SETTINGS_STORAGE_KEY]: {
            oldValue: { ...DEFAULT_UI_SETTINGS, tagRules: oldRules },
            newValue: { ...DEFAULT_UI_SETTINGS, tagRules: newRules },
          },
        },
        "local",
      );
    await pause();
  };

  const SSO =
    "[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n";
  const SAVED_SSO = "[profile example]\nregion = us-east-1\n\n" + SSO;
  const SAVED_TAG =
    "[profile example]\nregion = us-east-1\n\n[sws-tag prod]\nlisted = always\n";
  const PASTED = "[profile other]\nregion = us-east-1\n";
  const linkedCorp: ProviderEntry = { ...corp, derivedFrom: "corp" };
  const PROD = [{ tag: "prod", listed: "always" as const }];

  it("keeps a synced section a paste would remove and puts the pasted text back on Undo", async () => {
    const main = await load({ "configuration.manualIni": SAVED_SSO }, [
      linkedCorp,
    ]);
    const { editor, preventDefault } = pasteOverAll(main, PASTED);

    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(editor.value.startsWith(PASTED)).toBe(true);
    expect(editor.value.endsWith(SSO)).toBe(true);

    const notice = findByClass(main, "ini-paste-notice")!;
    expect(notice.hidden).toBe(false);
    expect(textOf(notice)).toBe(
      providerCopy("en").configFilePasteKept(1) +
        " " +
        providerCopy("en").configFilePasteUndo,
    );
    expect(notice.children[0].textContent).toBe(
      providerCopy("en").configFilePasteKept(1),
    );
    expect(notice.children[1].textContent).toBe(" ");
    const button = findByClass(notice, "ini-paste-undo")!;
    expect(button.tagName).toBe("button");
    expect(textOf(button)).toBe(providerCopy("en").configFilePasteUndo);

    button.dispatch("click");

    expect(editor.value).toBe(PASTED);
    expect(notice.hidden).toBe(true);
    expect(notice.children).toHaveLength(0);
  }, 30_000);

  it("withdraws the Undo offer when the config file is activated", async () => {
    const main = await load({ "configuration.manualIni": SAVED_SSO }, [
      linkedCorp,
    ]);
    pasteOverAll(main, PASTED);

    const notice = findByClass(main, "ini-paste-notice")!;
    expect(notice.hidden).toBe(false);

    findById(main, "config-activate")!.dispatch("click");

    await vi.waitFor(() => {
      expect(notice.hidden).toBe(true);
      expect(notice.children).toHaveLength(0);
    });
  }, 30_000);

  it("follows tag rule changes made elsewhere when guarding a paste", async () => {
    const main = await load(
      {
        "configuration.manualIni": SAVED_TAG,
        [UI_SETTINGS_STORAGE_KEY]: DEFAULT_UI_SETTINGS,
      },
      [],
    );

    await tagRulesChange([], PROD);
    const first = pasteOverAll(main, PASTED);
    expect(first.preventDefault).toHaveBeenCalledTimes(1);
    expect(
      first.editor.value.endsWith("[sws-tag prod]\nlisted = always\n"),
    ).toBe(true);

    await tagRulesChange(PROD, []);
    const { editor, preventDefault } = pasteOverAll(main, PASTED);
    const text = editor.value;
    expect(preventDefault).not.toHaveBeenCalled();
    expect(editor.value).toBe(text);
  }, 30_000);
});
