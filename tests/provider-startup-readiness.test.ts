import { readFileSync } from "node:fs";

import { afterEach, describe, expect, it } from "vitest";

import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type {
  ProviderAuthRuntime,
  ProviderBootstrapSettings,
} from "../src/domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  validateProviderExtensionAction,
  type ProviderActionType,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";

const now = 1_753_574_400_000;
const endpoint = "http://127.0.0.1:8765/config";
const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";

const loopbackSettings = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [
    {
      id: "loopback-config",
      name: endpoint,
      kind: "loopback",
      enabled: true,
      endpoint,
    },
  ],
});

const chromeStub = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: {
        contains: async () => true,
        request: async () => true,
      },
      tabs: { create: async () => ({ id: 1 }), remove: async () => undefined },
    },
  });
};

// The loopback endpoint answers with the INI the provider expects, so a fetch
// that actually reached the coordinator is visibly different from one that
// gave up on a background that had not finished starting.
const servingFetch = (): void => {
  const body = new TextEncoder().encode(goodIni);
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () =>
      ({
        status: 200,
        type: "cors",
        redirected: false,
        url: endpoint,
        headers: new Headers({
          "content-type": "text/plain; charset=utf-8",
          "content-length": String(body.byteLength),
        }),
        body: new ReadableStream<Uint8Array>({
          start(controller) {
            controller.enqueue(body);
            controller.close();
          },
        }),
      }) as Response,
  });
};

const trusted = (
  type: ProviderActionType,
  providerId = "loopback-config",
): TrustedProviderExtensionAction => {
  const action = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: `${type.toLowerCase()}-startup`,
      type,
      payload: { providerId },
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/popup.html",
    },
  );
  if (!action) throw new Error("Trusted action unavailable");
  return action;
};

interface Deferred {
  release: () => void;
  fail: (error: Error) => void;
}

// A settings repository whose read is held open, so an operation can be issued
// while the background is provably still starting.
const controllerWith = (
  read: () => Promise<ProviderIntegrationSettings>,
  readyTimeoutMs?: number,
) => {
  const events: ProviderDiagnosticEvent[] = [];
  let active: ActiveConfiguration | null = null;
  const configuration: ConfigurationRepository = {
    async read() {
      return active;
    },
    async write(value) {
      active = value;
    },
  };
  let bootstrap: ProviderBootstrapSettings = {
    schemaVersion: 1,
    selectedProviderId: null,
  };
  let runtime: ProviderAuthRuntime | null = null;
  // Every payload goes through the script now, so a runtime whose gateway
  // cannot compose can activate nothing at all. These tests are about startup
  // ordering, not about transforming, so the gateway hands back what it is
  // given.
  const script: ProviderSourceScriptGateway = {
    async compose(candidates) {
      return {
        ok: true,
        rawIni: candidates.map((candidate) => candidate.sourceText).join("\n"),
      };
    },
  };
  const controller = new ProviderRuntimeController(
    new ConfigurationService(configuration),
    { read, async write() {} },
    {
      async read() {
        return bootstrap;
      },
      async write(value) {
        bootstrap = value;
      },
    },
    {
      for: () => ({
        async read() {
          return runtime;
        },
        async write(value: ProviderAuthRuntime) {
          runtime = value;
        },
        async clear() {
          runtime = null;
        },
        async readLastFailure() {
          return null;
        },
        async writeLastFailure() {},
      }),
      async clear() {
        runtime = null;
      },
    },
    script,
    undefined,
    undefined,
    {
      async read() {
        return [...events];
      },
      async append(event) {
        events.push(event);
      },
      async clear() {
        events.length = 0;
      },
    },
    {
      async read() {
        return [];
      },
      async write() {},
      async clear() {},
    },
    () => now,
    undefined,
    undefined,
    readyTimeoutMs,
  );
  return { controller, events };
};

const heldSettings = (): {
  read: () => Promise<ProviderIntegrationSettings>;
  deferred: Deferred;
} => {
  let release = (): void => {};
  let fail: (error: Error) => void = () => {};
  const held = new Promise<ProviderIntegrationSettings>((resolve, reject) => {
    release = () => resolve(loopbackSettings());
    fail = (error: Error) => reject(error);
  });
  return { read: () => held, deferred: { release, fail } };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("service worker startup readiness", () => {
  it("answers a Fetch that arrived before initialisation finished, instead of reporting a fault that does not exist", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller } = controllerWith(read);
    // Exactly the shape of a woken MV3 worker: the top level starts the
    // initialisation without waiting, and the message that woke it arrives
    // while that initialisation is still in flight.
    void controller.initialize();
    const pending = controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER"));

    deferred.release();
    const result = await pending;
    expect(result.ok).toBe(true);
    expect(result.status.phase).toBe("success");
  });

  it("lets several operations that arrived during startup all complete, rather than queueing them behind one another", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller } = controllerWith(read);
    void controller.initialize();
    const pending = [
      controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER")),
      controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER")),
      controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER")),
    ];

    deferred.release();
    const results = await Promise.all(pending);
    expect(results.map((result) => result.ok)).toEqual([true, true, true]);
  });

  it("reports an initialisation that actually failed as a failure, with a diagnostic, instead of waiting it out", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller, events } = controllerWith(read);
    void controller.initialize();
    const pending = controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER"));

    deferred.fail(new RangeError("stored settings unreadable"));
    const result = await pending;
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.status.failureCode).toBe(
      "PROVIDER_INITIALIZATION_FAILED",
    );
    // A failure the user can act on: the reason it could not start is in the
    // ring, and the operation names the startup it failed in.
    expect(
      events.some(
        (event) =>
          event.code === "PROVIDER_INITIALIZATION_FAILED" &&
          event.area === "storage" &&
          event.detail?.includes("RangeError"),
      ),
    ).toBe(true);
    expect(
      events.some(
        (event) =>
          event.code === "PROVIDER_INITIALIZATION_FAILED" &&
          event.area === "fetch" &&
          event.detail?.includes("startup"),
      ),
    ).toBe(true);
  });

  it("bounds the wait, so an initialisation that never settles is reported rather than held open forever", async () => {
    chromeStub();
    servingFetch();
    // A repository that never answers at all: the operation still gets an
    // answer, and gets it as a failure of its own.
    const { controller, events } = controllerWith(
      () => new Promise<ProviderIntegrationSettings>(() => {}),
      20,
    );
    void controller.initialize();

    const result = await controller.fetch(
      trusted("FETCH_CONFIGURATION_PROVIDER"),
    );
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.status.failureCode).toBe(
      "PROVIDER_NOT_READY",
    );
    expect(events.some((event) => event.code === "PROVIDER_NOT_READY")).toBe(
      true,
    );
  });

  it("never turns a startup into TEMPORARILY_UNAVAILABLE on any operation, and never answers one with nothing at all", async () => {
    chromeStub();
    servingFetch();
    const { controller } = controllerWith(
      () => new Promise<ProviderIntegrationSettings>(() => {}),
      20,
    );
    void controller.initialize();

    const results = await Promise.all([
      controller.connect(trusted("CONNECT_CONFIGURATION_PROVIDER")),
      controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER")),
      controller.disconnect(trusted("DISCONNECT_CONFIGURATION_PROVIDER")),
      controller.cancel(trusted("CANCEL_CONFIGURATION_PROVIDER")),
    ]);
    for (const result of results) {
      // Every operation answers with a result, so the router has no null left
      // to translate into a transient unavailability.
      expect(result.ok).toBe(false);
      expect(result.ok === false && result.status.failureCode).toBe(
        "PROVIDER_NOT_READY",
      );
    }
  });

  it("waits for a prerequisite handed to initialize, so an operation racing a start-up migration is not fast-failed", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller } = controllerWith(read);
    let startMigration = (): void => {};
    const migration = new Promise<void>((resolve) => {
      startMigration = resolve;
    });
    // The background's real shape: a migration has to finish before the list
    // is read, and the message that woke the worker arrives before either.
    void controller.initialize(migration);
    const pending = controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER"));

    startMigration();
    deferred.release();
    const result = await pending;
    expect(result.ok).toBe(true);
  });

  it("still starts when the prerequisite fails, because an upgrade step is not the runtime", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller } = controllerWith(read);
    void controller.initialize(
      Promise.reject(new Error("migration unavailable")),
    );
    const pending = controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER"));

    deferred.release();
    expect((await pending).ok).toBe(true);
  });

  it("starts the runtime before it registers the listener that has to wait for it", () => {
    const source = readFileSync(
      new URL("../src/background/service-worker.ts", import.meta.url),
      "utf8",
    );
    expect(source).toMatch(/^void providerRuntime\.initialize\(/m);
    expect(source).not.toMatch(/\.then\([^)]*providerRuntime\.initialize/);
    expect(source.indexOf("providerRuntime.initialize(")).toBeLessThan(
      source.indexOf("registerMessageRouter("),
    );
  });

  it("waits before answering what is configured, so a woken background never reports an empty list as the truth", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller } = controllerWith(read);
    void controller.initialize();
    const summaries = controller.authSummaries();
    const refreshes = controller.refreshSummaries();

    deferred.release();
    expect((await summaries).map((summary) => summary.providerId)).toEqual([
      "loopback-config",
    ]);
    expect((await refreshes).map((summary) => summary.providerId)).toEqual([
      "loopback-config",
    ]);
  });
});
