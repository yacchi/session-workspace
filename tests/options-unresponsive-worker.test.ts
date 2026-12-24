import { afterEach, describe, expect, it, vi } from "vitest";

import { formatStorageBytes } from "../src/application/provider-ui";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import { RETIRED_SYNC_IMPORT_MARK_KEY } from "../src/application/retired-sync-import";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const messagesSeen: Array<Record<string, unknown>> = [];

const storedConfiguration = (rawIni: string) => {
  const graph = resolveConfiguration(
    parseIni(rawIni, "tolerant", { allowNoProfiles: true }),
  );
  return {
    schemaVersion: 1,
    rawIni,
    revision: 1,
    graph,
    diagnostics: graph.diagnostics,
  };
};

const STORED_INI = "[profile stored-profile]\nregion = us-east-1\n";
const CACHED_SOURCE_TEXT = "[profile cached-profile]\nregion = us-east-1\n";

const corp: ProviderEntry = {
  id: "s3-corp",
  name: "corp",
  kind: "s3",
  enabled: true,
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

const cachedSource = {
  schemaVersion: 1,
  providerId: "s3-corp",
  providerName: "corp",
  identity: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    region: "us-east-1",
  },
  sourceRevision: "rev-1",
  sourceText: CACHED_SOURCE_TEXT,
  fetchedAt: 1_000,
};

interface WorkerBehaviour {
  answersPing: boolean;
  answersConfiguration: boolean;
}

const stub = (
  mainElement: FakeElement,
  behaviour: WorkerBehaviour,
): Record<string, unknown> => {
  const local: Record<string, unknown> = {
    [RETIRED_SYNC_IMPORT_MARK_KEY]: true,
    "configuration.active": storedConfiguration(STORED_INI),
    "configuration.provider.settings": {
      schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
      providers: [corp],
    },
    "configuration.script.source": { "s3-corp:identity-center": cachedSource },
    "configuration.manualIni": STORED_INI,
  };
  messagesSeen.length = 0;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getManifest: () => ({ version: "9.8.7" }),
        getURL: (path: string) => `chrome-extension://test/${path}`,
        sendMessage: (
          message: Record<string, unknown>,
          callback?: (raw: unknown) => void,
        ) => {
          messagesSeen.push(message);
          if (typeof callback !== "function") return undefined;
          if (!behaviour.answersPing) return undefined;
          const requestId = message.requestId;
          const answer = (): unknown => {
            if (message.type === "WORKER_PING")
              return { protocolVersion: 1, requestId, ok: true };
            if (message.type === "GET_ACTIVE_CONFIGURATION")
              return behaviour.answersConfiguration
                ? {
                    protocolVersion: 1,
                    requestId,
                    ok: true,
                    active: null,
                  }
                : undefined;
            if (message.type === "ACTIVATE_MANUAL_CONFIGURATION")
              return {
                protocolVersion: 1,
                requestId,
                ok: true,
                active: null,
              };
            if (message.type === "GET_PROVIDER_STATUS")
              return {
                protocolVersion: 1,
                requestId,
                ok: true,
                code: null,
                status: null,
                settings: {
                  schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
                  providers: [corp],
                },
              };
            return undefined;
          };
          queueMicrotask(() => callback(answer()));
          return undefined;
        },
        onMessage: { addListener: () => undefined },
      },
      storage: {
        local: {
          get: async (keys?: string | string[] | null) =>
            Object.fromEntries(
              Object.entries(local).filter(
                ([key]) =>
                  keys === undefined ||
                  keys === null ||
                  (Array.isArray(keys) ? keys.includes(key) : key === keys),
              ),
            ),
          set: async (items: Record<string, unknown>) => {
            Object.assign(local, items);
          },
          remove: async () => undefined,
          onChanged: { addListener: () => undefined },
        },
        session: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
        },
        sync: { get: async () => ({}), set: async () => undefined },
        onChanged: {
          addListener: () => undefined,
          removeListener: () => undefined,
        },
      },
      tabs: {
        query: async () => [],
        create: async () => ({ id: 1 }),
      },
      windows: {
        create: async () => ({ id: 70 }),
        update: async () => ({ id: 70 }),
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
  return local;
};

const findById = (root: FakeElement, id: string): FakeElement | null => {
  if (root.id === id) return root;
  for (const child of root.children) {
    const hit = findById(child as FakeElement, id);
    if (hit) return hit;
  }
  return null;
};

const textOf = (root: FakeElement): string =>
  [
    root.textContent ?? "",
    ...root.children.map((child) => textOf(child as FakeElement)),
  ].join("\n");

const settle = async (): Promise<void> => {
  for (let step = 0; step < 20; step += 1)
    await vi.advanceTimersByTimeAsync(1_000);
};

afterEach(() => {
  vi.useRealTimers();
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "location");
  removeFakeDocument();
  vi.resetModules();
});

describe("the settings page when the worker never answers", () => {
  it("shows the stored configuration and cached provider sources", async () => {
    vi.useFakeTimers();
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main, { answersPing: false, answersConfiguration: false });

    await import("../src/options");
    await settle();

    const notice = findById(main, "worker-unresponsive");
    expect(notice?.hidden).toBe(false);
    expect(notice?.getAttribute("role")).toBe("alert");
    const links = (notice?.children ?? []).filter(
      (child) => child.className === "guide-link",
    ) as unknown as { href: string }[];
    expect(
      (notice?.children ?? []).some(
        (child) => child.className === "restart-extension",
      ),
    ).toBe(true);
    expect(links.map((link) => link.href)).toEqual([
      "https://yacchi.github.io/session-workspace/help.html#stays-on-loading",
    ]);

    const effectivePanel = findById(main, "options-panel-effective");
    expect(textOf(effectivePanel!)).toContain("stored-profile");

    const storagePanel = findById(main, "options-panel-storage");
    await vi.waitFor(
      () =>
        expect(textOf(storagePanel!)).toContain(
          formatStorageBytes(
            new TextEncoder().encode(CACHED_SOURCE_TEXT).length,
          ),
        ),
      { timeout: 10_000 },
    );
  }, 30_000);

  it("still sends an activation after a failed read while the worker answers", async () => {
    installFakeDocument();
    const main = new FakeElement("main");
    stub(main, { answersPing: true, answersConfiguration: false });

    await import("../src/options");
    await vi.waitFor(() => {
      expect(findById(main, "config-activate")).not.toBeNull();
    });
    await vi.waitFor(() => {
      expect(
        messagesSeen.some(
          (message) => message.type === "GET_ACTIVE_CONFIGURATION",
        ),
      ).toBe(true);
    });
    findById(main, "config-activate")!.dispatch("click");

    await vi.waitFor(() => {
      expect(
        messagesSeen.some(
          (message) => message.type === "ACTIVATE_MANUAL_CONFIGURATION",
        ),
      ).toBe(true);
    });
  }, 30_000);
});
