import { afterEach, describe, expect, it, vi } from "vitest";
import { AGENT_PORT_MIN } from "../src/application/script-agent-bridge";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import { PROFILE_USAGE_STORAGE_KEY } from "../src/infrastructure/profile-usage-repository";
import { UI_SETTINGS_STORAGE_KEY } from "../src/infrastructure/ui-settings-repository";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

// WHAT THE OPTIONS PAGE BUILDS BEFORE ANYBODY LOOKS AT IT.
//
// 885 lines, none of them ever executed by a test. Every section has its own
// tests; this file decides which ones exist and what each is handed — and a
// preference wired to nothing looks exactly like a preference wired correctly
// until somebody changes it and nothing happens.

// The windows the page opened, and the ones it brought forward.
const windows = {
  created: [] as Array<{ url?: string; type?: string }>,
  focused: [] as number[],
};

const storageSeen = {
  listeners: [] as Array<
    (changes: Record<string, unknown>, area: string) => void
  >,
};

const stub = (
  mainElement: FakeElement,
  session: Record<string, unknown> = {},
): void => {
  windows.created.length = 0;
  windows.focused.length = 0;
  storageSeen.listeners.length = 0;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getURL: (path: string) => `chrome-extension://test/${path}`,
        sendMessage: async () => undefined,
        onMessage: { addListener: () => undefined },
      },
      storage: {
        local: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
          onChanged: { addListener: () => undefined },
        },
        session: {
          get: async (keys?: string | string[] | null) =>
            Object.fromEntries(
              Object.entries(session).filter(
                ([key]) =>
                  keys === undefined ||
                  keys === null ||
                  (Array.isArray(keys) ? keys.includes(key) : key === keys),
              ),
            ),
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
        },
      },
      tabs: {
        // The details window's tab, once it has been opened.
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
  // The page hands its own window to the sandbox adapter, so the test has to
  // be a page. Only the parts the adapter reaches for on the way in.
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: {
      confirm: () => true,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      postMessage: () => undefined,
    },
  });
  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => mainElement;
  surface.body = new FakeElement("body");
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "window");
  removeFakeDocument();
  vi.resetModules();
});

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

  it("gives the renewal margin a control that starts at the default", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));

    // The control added 2026-08-22. Found by walking what was actually
    // mounted, because "the section renders it" and "the page mounts the
    // section" are different claims and only the second one is this file's.
    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "options-renew-before-minutes") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    walk(main);
    expect(found).toHaveLength(1);
    expect(found[0]?.value).toBe("10");
  }, 30_000);

  // THE SESSION DETAILS, which used to be the popup's fold. One window, and a
  // second press brings it forward rather than opening another.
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
    expect(found[0]?.textContent).toBe("Session details");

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

  it("keeps the details button last in the session panel", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));

    const sessionPanel = (function find(node: FakeElement): FakeElement | null {
      if (node.id === "options-panel-session") return node;
      for (const child of node.children) {
        const hit = find(child as FakeElement);
        if (hit) return hit;
      }
      return null;
    })(main);
    const last = sessionPanel?.children[sessionPanel.children.length - 1];
    expect((last as FakeElement | undefined)?.id).toBe(
      "options-session-details",
    );
  }, 30_000);

  it("refreshes the effective table when the profile counts change while the page is open", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));
    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "effective-configuration-refresh") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    walk(main);
    expect(found).toHaveLength(1);
    const refresh = found[0]!;
    expect(refresh.disabled).toBe(false);

    for (const listener of storageSeen.listeners)
      listener({ [PROFILE_USAGE_STORAGE_KEY]: { newValue: {} } }, "local");

    expect(refresh.disabled).toBe(true);
  }, 30_000);

  const loadEffectiveRefresh = async (): Promise<FakeElement> => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main);

    await import("../src/options");
    await new Promise((done) => setTimeout(done, 0));
    const found: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      if (node.id === "effective-configuration-refresh") found.push(node);
      for (const child of node.children) walk(child as FakeElement);
    };
    walk(main);
    expect(found).toHaveLength(1);
    return found[0]!;
  };

  it("refreshes the effective table when the tag rules change while the page is open", async () => {
    const refresh = await loadEffectiveRefresh();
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

  it("leaves the effective table alone when only the theme changes", async () => {
    const refresh = await loadEffectiveRefresh();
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
