import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import { ConfigurationService } from "../src/application/configuration-service";
import { lifecycleCopy } from "../src/application/lifecycle-view-controller";
import { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import {
  ChromeLifecycleBrowser,
  observeSessionListing,
  registerMessageRouter,
  SHARED_SESSION_LISTING,
} from "../src/background/message-router";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type { AwsSessionRecord } from "../src/domain/session";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

// A QUIET SIGN-OUT FROM THE POPUP'S ROW, to the end, through the real popup,
// router, coordinator and lifecycle browser. AWS is a stub that holds a list
// and empties it when the logout is requested.
//
// There is no page to report the result of this sign-out, so the only thing
// that can end it is the worker asking AWS afterwards. Before it did, the
// press stayed handed off, the operation stayed pending and the row stayed
// among the open sessions while AWS no longer listed it.

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key?: string): Promise<Record<string, unknown>> {
    if (key === undefined) return structuredClone(this.value);
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
  async remove(): Promise<void> {}
}

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const EXTENSION_ID = "test-extension";
const rawIni = "[working]\naws_account_id = 222222222222\nrole_name = Role\n";
const DIFFERENTIATOR = "222222222222-targetslot";
const listedSession = () => ({
  differentiator: DIFFERENTIATOR,
  principal_arn: "arn:aws:sts::222222222222:assumed-role/Role/reader",
  account_alias: "",
  expiry: Math.floor(Date.now() / 1000) + 3600,
  session_id: "s-1",
  auth_time: Math.floor(Date.now() / 1000) - 60,
});

afterEach(() => {
  SHARED_SESSION_LISTING.forget();
  removeFakeDocument();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const boot = async (options: {
  logoutDropsSession: boolean;
  holdLogout?: Promise<void>;
  logoutStatus?: number;
}) => {
  installFakeDocument();
  const main = new FakeElement("main");
  const config = resolveConfiguration(parseIni(rawIni));
  const active = {
    schemaVersion: 1,
    rawIni,
    revision: 4,
    graph: config,
    diagnostics: config.diagnostics,
  };
  const configuration = new ConfigurationService({
    read: async () => structuredClone(active) as never,
    write: async () => undefined,
  });
  const sessions = new SessionService(new SessionReconciler());
  const aws = { sessions: [listedSession()] as unknown[] };
  const logouts: Array<{ url: string; credentials: unknown }> = [];
  const tabsCreated: string[] = [];
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (String(url).endsWith("/v1/logout")) {
      logouts.push({ url: String(url), credentials: init?.credentials });
      await options.holdLogout;
      if (options.logoutDropsSession) aws.sessions = [];
      return new Response(null, { status: options.logoutStatus ?? 200 });
    }
    return new Response(JSON.stringify({ sessions: aws.sessions }), {
      status: 200,
    });
  });
  const local = new MemoryArea();
  const lifecycle = new SessionLifecycleCoordinator(
    configuration,
    sessions,
    new ChromeStorageLifecycleRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    new ChromeStorageRecoveryRepository(
      new MemoryArea() as unknown as chrome.storage.StorageArea,
    ),
    new ChromeStorageLifecycleActionRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    new ChromeStorageUiSettingsRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    new ChromeLifecycleBrowser(),
    () => Date.now(),
    (() => {
      let sequence = 0;
      return () => `token-${++sequence}`;
    })(),
  );
  const listeners: Listener[] = [];
  const popupSender = {
    id: EXTENSION_ID,
    url: `chrome-extension://${EXTENSION_ID}/popup.html`,
  } as chrome.runtime.MessageSender;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
        sendMessage: (message: unknown, reply: (response: unknown) => void) => {
          const handled = listeners[0](message, popupSender, reply);
          if (!handled) reply(undefined);
        },
        onMessage: {
          addListener: (listener: Listener) => listeners.push(listener),
        },
      },
      storage: {
        local: {
          get: async (key?: unknown) =>
            key === "settings.ui"
              ? { "settings.ui": { ...DEFAULT_UI_SETTINGS } }
              : key === "configuration.active"
                ? { "configuration.active": active }
                : {},
          set: async () => undefined,
          remove: async () => undefined,
          onChanged: { addListener: () => undefined },
        },
        session: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
        },
        sync: { get: async () => ({}), set: async () => undefined },
        onChanged: { addListener: () => undefined },
      },
      tabs: {
        query: async () => [],
        create: async (created: { url: string }) => {
          tabsCreated.push(created.url);
          return { id: 41 };
        },
      },
      windows: {
        get: async (id: number) => windowsStub().get(id),
        getCurrent: async () => ({ id: REGULAR_WINDOW_ID, incognito: false }),
      },
      permissions: { contains: async () => true },
      i18n: { getUILanguage: () => "en" },
    },
  });
  registerMessageRouter(
    configuration,
    {},
    {
      sessions,
      elevation: {
        recordFormDiagnostic: async () => undefined,
        options: async () => [],
      } as unknown as ElevationCoordinator,
      lifecycle,
    },
  );
  // What the worker knows when the popup opens: the one listed session, named
  // by the configuration.
  await sessions.serialize(() =>
    observeSessionListing(sessions, configuration),
  );
  const record = sessions.records()[0] as AwsSessionRecord;
  record.matchedProfileName = "working";
  record.matchConfidence = "confirmed";
  record.originalProvenance = "managed_role";

  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => main;
  surface.body = new FakeElement("body");
  await import("../src/popup");

  const walk = (node: FakeElement, into: FakeElement[] = []) => {
    into.push(node);
    node.children.forEach((child) => walk(child, into));
    return into;
  };
  const iconOf = () =>
    walk(main).find((node) => node.className === "session-sign-out");
  const statusText = () =>
    walk(main).find((node) => node.id === "status")?.textContent;
  const ask = (type: string, payload: unknown) =>
    new Promise<{ sections?: Array<Record<string, unknown>> }>((resolve) => {
      listeners[0](
        {
          protocolVersion: 2,
          requestId: crypto.randomUUID(),
          windowId: REGULAR_WINDOW_ID,
          type,
          payload,
        },
        popupSender,
        resolve as (response: unknown) => void,
      );
    });
  return {
    aws,
    main,
    walk,
    iconOf,
    statusText,
    ask,
    logouts,
    tabsCreated,
    sessions,
    store: () => local.value,
    pendingOperations: () =>
      (
        (local.value["lifecycle.pending"] as { items: unknown[] } | undefined)
          ?.items ?? []
      ).length,
  };
};

const waitFor = async (done: () => boolean, ticks = 400): Promise<void> => {
  for (let tick = 0; tick < ticks && !done(); tick++)
    await new Promise((resolve) => setTimeout(resolve, 10));
};
const press = async (booted: Awaited<ReturnType<typeof boot>>) => {
  await waitFor(() => booted.iconOf() !== undefined);
  expect(booted.iconOf()).toBeDefined();
  booted.iconOf()!.dispatch("click", { stopPropagation: () => undefined });
};

describe("a quiet sign-out whose logout AWS carried out", () => {
  it("ends as signed out: the row leaves the open sessions and nothing stays pending", async () => {
    const booted = await boot({ logoutDropsSession: true });
    await press(booted);
    await waitFor(
      () =>
        booted.statusText() === lifecycleCopy("en").acting.signOut.completed,
    );

    expect(booted.statusText()).toBe(
      lifecycleCopy("en").acting.signOut.completed,
    );
    expect(booted.iconOf()).toBeUndefined();
    expect(booted.pendingOperations()).toBe(0);
    expect(booted.sessions.records()[0].status).toBe("inactive");
    // One request from the worker, credentialed, and no tab anywhere.
    expect(booted.logouts).toEqual([
      {
        url: `https://signin.aws.amazon.com/sessions/${DIFFERENTIATOR}/v1/logout`,
        credentials: "include",
      },
    ]);
    expect(booted.tabsCreated).toEqual([]);
    const view = await booted.ask("GET_SESSION_VIEW", {});
    const rows = view.sections?.find((s) => s.kind === "sessions")
      ?.rows as Array<{ status: string }>;
    expect(rows.filter((row) => row.status === "active")).toEqual([]);
  }, 30_000);
});

describe("a quiet sign-out while its logout is still going", () => {
  it("shows the pending words and no sign-out icon on the row", async () => {
    let release: () => void = () => undefined;
    const booted = await boot({
      logoutDropsSession: true,
      holdLogout: new Promise<void>((resolve) => {
        release = resolve;
      }),
    });
    await press(booted);
    await waitFor(
      () => booted.statusText() === lifecycleCopy("en").acting.signOut.pending,
    );
    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(booted.statusText()).toBe(
      lifecycleCopy("en").acting.signOut.pending,
    );
    expect(booted.iconOf()).toBeUndefined();

    release();
    await waitFor(
      () =>
        booted.statusText() === lifecycleCopy("en").acting.signOut.completed,
    );
    expect(booted.statusText()).toBe(
      lifecycleCopy("en").acting.signOut.completed,
    );
  }, 30_000);
});

describe("a quiet sign-out after which AWS still lists the slot", () => {
  it("fails with its own words, is offered again, and is not left pending", async () => {
    const booted = await boot({ logoutDropsSession: false });
    await press(booted);
    const copy = lifecycleCopy("en");
    const failed = `${copy.acting.signOut.failed} ${copy.actingRetry}`;
    await waitFor(() => booted.statusText() === failed);

    expect(booted.statusText()).toBe(failed);
    expect(booted.pendingOperations()).toBe(0);
    expect(booted.sessions.records()[0].status).toBe("active");
    expect(booted.iconOf()).toBeDefined();
  }, 30_000);
});

describe("a quiet sign-out whose logout AWS refuses", () => {
  it("fails with its own words, is offered again, and is not left pending", async () => {
    const booted = await boot({ logoutDropsSession: false, logoutStatus: 403 });
    await press(booted);
    const copy = lifecycleCopy("en");
    const failed = `${copy.acting.signOut.failed} ${copy.actingRetry}`;
    await waitFor(() => booted.statusText() === failed);

    expect(booted.statusText()).toBe(failed);
    expect(booted.pendingOperations()).toBe(0);
    expect(booted.sessions.records()[0].status).toBe("active");
    expect(booted.iconOf()).toBeDefined();
    expect(booted.tabsCreated).toEqual([]);
  }, 30_000);
});

describe("a quiet sign-out stranded before its answer was read", () => {
  it("is settled from AWS's list when the list is next asked for", async () => {
    const booted = await boot({ logoutDropsSession: true });
    const record = booted.sessions.records()[0];
    // What the earlier worker left: logged out, saved, and never confirmed.
    const stamp = Date.now() - 1_000;
    (booted.store() as Record<string, unknown>)["lifecycle.pending"] = {
      schemaVersion: 1,
      items: [
        {
          schemaVersion: 1,
          operationId: "stranded-1",
          kind: "sign_out",
          configurationRevision: 4,
          targetProfileName: null,
          targetIdentitySlotKey: record.identitySlotKey,
          generationBefore: record.generation,
          activationEpochBefore: record.activationEpoch,
          userRequestedAt: stamp,
          expiresAt: stamp + 900_000,
          nativeTabId: null,
          state: "awaiting_user_action",
          failureCode: null,
          evidence: {
            snapshotObservedAt: stamp - 10,
            awsReportedCountBefore: 1,
            awsReportedCountAfter: null,
            targetPresentBefore: true,
            targetPresentAfter: null,
            dialogTargetVerifiedAt: stamp,
            nativeControlVerifiedAt: null,
            formVerifiedAt: null,
            consumedAt: null,
            resultObservedAt: null,
            resultIdentitySlotKey: null,
          },
        },
      ],
    };
    // AWS no longer holds it.
    SHARED_SESSION_LISTING.forget();
    (globalThis.fetch as unknown) = async () =>
      new Response(JSON.stringify({ sessions: [] }), { status: 200 });

    const view = await booted.ask("GET_SESSION_VIEW", {});

    const rows = view.sections?.find((s) => s.kind === "sessions")
      ?.rows as Array<{ status: string }>;
    expect(rows.filter((row) => row.status === "active")).toEqual([]);
    expect(booted.pendingOperations()).toBe(0);
  }, 30_000);
});

describe("a session AWS no longer lists when the popup opens", () => {
  it("is not offered among the open sessions", async () => {
    const booted = await boot({ logoutDropsSession: false });
    booted.aws.sessions = [];
    SHARED_SESSION_LISTING.forget();

    const view = await booted.ask("GET_SESSION_VIEW", {});
    const rows = view.sections?.find((s) => s.kind === "sessions")
      ?.rows as Array<{ status: string }>;

    expect(rows.filter((row) => row.status === "active")).toEqual([]);
  }, 30_000);
});
