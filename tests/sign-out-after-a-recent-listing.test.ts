import { afterEach, describe, expect, it, vi } from "vitest";
import { ConfigurationService } from "../src/application/configuration-service";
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
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import type { AwsSessionRecord } from "../src/domain/session";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { SESSION_VIEW_PROTOCOL_VERSION } from "../src/shared/session-view-messages";
import { REGULAR_WINDOW_ID, windowsStub } from "./verified-windows";

// A SIGN-OUT PRESSED SOON AFTER THE POPUP OPENED, through the real router,
// coordinator and lifecycle browser, with the real shared listing between
// them. The popup's own reads fill the listing's burst cache, so the press
// lands inside it; AWS then drops the session, and whatever reads the list
// next must not be handed the answer from before.

class MemoryArea {
  failWrites = false;
  value: Record<string, unknown> = {};
  async get(key?: string): Promise<Record<string, unknown>> {
    if (key === undefined) return structuredClone(this.value);
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    if (this.failWrites) throw new Error("STORE_UNAVAILABLE");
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
const listedSession = {
  differentiator: DIFFERENTIATOR,
  principal_arn: "arn:aws:sts::222222222222:assumed-role/Role/reader",
  account_alias: "",
  expiry: Math.floor(Date.now() / 1000) + 3600,
  session_id: "s-1",
  auth_time: Math.floor(Date.now() / 1000) - 60,
};

afterEach(() => {
  SHARED_SESSION_LISTING.forget();
  vi.unstubAllGlobals();
  vi.resetModules();
});

const boot = async () => {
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
  // What AWS holds. The logout request is what empties it.
  const aws = { sessions: [listedSession] as unknown[] };
  const fetched: number[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    if (String(url).endsWith("/v1/logout")) {
      aws.sessions = [];
      return new Response(null, { status: 200 });
    }
    fetched.push(Date.now());
    return new Response(JSON.stringify({ sessions: aws.sessions }), {
      status: 200,
    });
  });
  const diagnostics: string[] = [];
  const details: Array<Record<string, string | number>> = [];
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
    undefined,
    (code, detail) => {
      diagnostics.push(code);
      details.push(detail);
    },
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
        onMessage: {
          addListener: (listener: Listener) => listeners.push(listener),
        },
      },
      storage: {
        local: {
          get: async (key?: unknown) =>
            key === "settings.ui"
              ? { "settings.ui": { ...DEFAULT_UI_SETTINGS } }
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
        // The logout is a request; a tab here would be a regression.
        create: async () => {
          throw new Error("no tab expected");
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
  const ask = (type: string, payload: unknown) =>
    new Promise<{ ok?: boolean; sections?: Array<Record<string, unknown>> }>(
      (resolve) => {
        listeners[0](
          {
            protocolVersion: SESSION_VIEW_PROTOCOL_VERSION,
            requestId: crypto.randomUUID(),
            windowId: REGULAR_WINDOW_ID,
            type,
            payload,
          },
          popupSender,
          resolve as (response: unknown) => void,
        );
      },
    );
  return {
    sessions,
    configuration,
    ask,
    diagnostics,
    details,
    aws,
    fetched,
    failStoreWrites: () => {
      local.failWrites = true;
    },
  };
};

const pressSignOut = async (
  boot_: Awaited<ReturnType<typeof boot>>,
  actionId?: string,
) => {
  const { sessions, configuration, ask } = boot_;
  // The popup's open: the list is read once and remembered.
  await sessions.serialize(() =>
    observeSessionListing(sessions, configuration),
  );
  const record = sessions.records()[0] as AwsSessionRecord;
  record.matchedProfileName = "working";
  record.matchConfidence = "confirmed";
  record.originalProvenance = "managed_role";
  const view = await ask("GET_SESSION_VIEW", {});
  const row = (
    view.sections?.find((s) => s.kind === "sessions")?.rows as Array<{
      instance: unknown;
      parent: unknown;
      commands: Array<{ kind: string; actionId: string }>;
    }>
  )[0];
  const command = row.commands.find((c) => c.kind === "START_SIGN_OUT")!;
  return ask("RUN_SESSION_VIEW_COMMAND", {
    actionId: actionId ?? command.actionId,
    kind: "START_SIGN_OUT",
    target: row.instance,
    source: row.parent,
  });
};

describe("a row from the sessions the worker already holds", () => {
  type Row = {
    instance: unknown;
    parent: unknown;
    commands: Array<{ kind: string; actionId: string }>;
  };
  type Answer = { ok?: boolean; sections?: Array<Record<string, unknown>> };
  const rowOf = (answer: Answer): Row =>
    (answer.sections?.find((s) => s.kind === "sessions")?.rows as Row[])[0];
  const runOf = (row: Row) => ({
    actionId: row.commands.find((c) => c.kind === "START_SIGN_OUT")!.actionId,
    kind: "START_SIGN_OUT",
    target: row.instance,
    source: row.parent,
  });
  const holding = async () => {
    const booted = await boot();
    const { sessions, configuration } = booted;
    await sessions.serialize(() =>
      observeSessionListing(sessions, configuration),
    );
    const record = sessions.records()[0] as AwsSessionRecord;
    record.matchedProfileName = "working";
    record.matchConfidence = "confirmed";
    record.originalProvenance = "managed_role";
    SHARED_SESSION_LISTING.forget();
    const answerAws = globalThis.fetch;
    let release: () => void = () => undefined;
    const gate = new Promise<void>((done) => {
      release = done;
    });
    vi.stubGlobal("fetch", async (url: string) => {
      await gate;
      return answerAws(url);
    });
    return { ...booted, release };
  };

  it("is answered while AWS is being asked, and its token outlives that answer", async () => {
    const { ask, release, diagnostics } = await holding();
    const observed = ask("GET_SESSION_VIEW", {});
    const held = rowOf(await ask("GET_SESSION_VIEW", { step: "held" }));
    release();
    const later = rowOf(await observed);
    expect(runOf(later)).toEqual(runOf(held));

    expect((await ask("RUN_SESSION_VIEW_COMMAND", runOf(held))).ok).toBe(true);
    expect((await ask("RUN_SESSION_VIEW_COMMAND", runOf(held))).ok).toBe(false);
    expect(diagnostics).toEqual(["SESSION_VIEW_COMMAND_REFUSED"]);
  }, 30_000);

  it("loses its token when the session in the slot was replaced", async () => {
    const { ask, release, sessions } = await holding();
    const held = rowOf(await ask("GET_SESSION_VIEW", { step: "held" }));
    const [record] = sessions.records();
    sessions.confirmInPlaceReentry(
      {
        identitySlotKey: record.identitySlotKey,
        activationEpoch: record.activationEpoch,
      },
      record.generation,
      { requestedAt: Date.now(), observedAt: Date.now() + 1 },
    );
    release();
    const later = rowOf(await ask("GET_SESSION_VIEW", {}));

    expect(runOf(later).actionId).not.toBe(runOf(held).actionId);
    expect((await ask("RUN_SESSION_VIEW_COMMAND", runOf(held))).ok).toBe(false);
  }, 30_000);
});

describe("a sign-out pressed while the popup's own list read is still remembered", () => {
  it("is carried out, and the next list read is taken after the logout", async () => {
    const booted = await boot();
    const answer = await pressSignOut(booted);

    expect(answer.ok).toBe(true);
    expect(booted.diagnostics).toEqual([]);
    // Inside the burst window: without the invalidation this is the
    // remembered list that still holds the session AWS has dropped.
    expect(await SHARED_SESSION_LISTING.read()).toEqual({
      kind: "listed",
      sessions: [],
    });
  }, 30_000);

  it("leaves a note with the reason when the press is refused", async () => {
    const booted = await boot();
    const answer = await pressSignOut(booted, "not-a-token");

    expect(answer.ok).toBe(false);
    expect(booted.diagnostics).toEqual(["SESSION_VIEW_COMMAND_REFUSED"]);
    expect(booted.details).toEqual([
      { kind: "START_SIGN_OUT", code: "unknown-token" },
    ]);
  }, 30_000);

  it("leaves a note with the reason when the act fails after it began", async () => {
    const booted = await boot();
    booted.failStoreWrites();
    const answer = await pressSignOut(booted);

    expect(answer.ok).toBe(false);
    expect(booted.diagnostics).toContain("SESSION_VIEW_COMMAND_FAILED");
    expect(JSON.stringify(booted.details)).not.toContain("token-");
  }, 30_000);
});
