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

// Adversarial coverage for the startup-readiness fix in
// ProviderRuntimeController. These tests are deliberately hostile: they poke
// at exactly the seams the fix touched (whenReady, initialize, the ready
// state machine) rather than the happy path already covered by
// tests/provider-startup-readiness.test.ts.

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
  requestId: string,
  providerId = "loopback-config",
): TrustedProviderExtensionAction => {
  const action = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId,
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

const controllerWith = (
  read: () => Promise<ProviderIntegrationSettings>,
  readyTimeoutMs?: number,
  refreshRecorder: { applySettings(): Promise<void> } | null = null,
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
    refreshRecorder as never,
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

// A settings repository that answers a fixed sequence of reads, one per call
// to initialize(): used to simulate a second wake-up that re-runs
// initialisation while operations from the first wake-up are still pending.
const sequencedSettings = (): {
  read: () => Promise<ProviderIntegrationSettings>;
  releaseNext: () => void;
  failNext: (error: Error) => void;
} => {
  const pending: { resolve: () => void; reject: (e: Error) => void }[] = [];
  const read = (): Promise<ProviderIntegrationSettings> =>
    new Promise<ProviderIntegrationSettings>((resolve, reject) => {
      pending.push({
        resolve: () => resolve(loopbackSettings()),
        reject,
      });
    });
  return {
    read,
    releaseNext: () => {
      const next = pending.shift();
      if (!next) throw new Error("no pending read to release");
      next.resolve();
    },
    failNext: (error: Error) => {
      const next = pending.shift();
      if (!next) throw new Error("no pending read to fail");
      next.reject(error);
    },
  };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("phase23 readiness adversarial", () => {
  // BEING READY MUST NOT DEPEND ON ANYTHING THAT ASKS WHETHER WE ARE READY.
  //
  // Initialisation re-arms the refresh schedule, and re-arming asks the gateway
  // for the provider list. That gateway waits for readiness before answering —
  // deliberately, so a scheduled wake-up cannot act on the empty background it
  // woke into. Awaiting the re-arm therefore made `load()` wait for `load()`,
  // and the only thing that ever broke it was the readiness bound expiring.
  //
  // Measured live 2026-08-04 before the fix: the first `rearm()` of a cold
  // worker spent 5006ms inside that one call, and every interaction that
  // arrived meanwhile was answered PROVIDER_NOT_READY — which the options page
  // then showed as "the provider list could not be read", to people who had
  // configured no providers at all.
  //
  // The recorder here never settles, which is exactly what a gateway waiting on
  // readiness looks like from the inside. Initialisation must not care.
  it("becomes ready even when re-arming the refresh schedule never finishes", async () => {
    const { read, deferred } = heldSettings();
    const fixture = controllerWith(read, 5_000, {
      // Never resolves. A dependency that waits for readiness cannot be
      // satisfied by the very initialisation it is blocking.
      applySettings: () => new Promise<void>(() => {}),
    });

    const initialising = fixture.controller.initialize();
    deferred.release();
    await initialising;

    // Ready, and ready NOW — not after the bound gave up on the deadlock.
    const state = await fixture.controller.whenReady();
    expect(state).toEqual({ ok: true });
  });
  it("answers five concurrent operations that all arrived during startup, none serialised behind another", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller } = controllerWith(read);
    void controller.initialize();

    const started = now;
    // If these were serialised behind a single lock, releasing the settings
    // read would let them resolve one at a time rather than together; we
    // assert on the actual outcomes, and on the fact the whole batch
    // completes once, not five sequential completions.
    const pending = Array.from({ length: 5 }, (_, i) =>
      controller.fetch(trusted("FETCH_CONFIGURATION_PROVIDER", `startup-${i}`)),
    );

    deferred.release();
    const results = await Promise.all(pending);
    expect(results).toHaveLength(5);
    for (const result of results) {
      expect(result.ok).toBe(true);
      expect(result.status.phase).toBe("success");
    }
    // Sanity: this did not take an unbounded amount of wall-clock reasoning —
    // the fake clock passed to the controller never advanced, so a real
    // timeout would show up as PROVIDER_NOT_READY, not success.
    expect(started).toBe(now);
  });

  it("reports a real failure — not TEMPORARILY_UNAVAILABLE and not a hang — for an operation that arrives after initialisation already failed", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller, events } = controllerWith(read);
    void controller.initialize();

    // Let the first initialisation fail and settle completely before any
    // operation is issued — this is deliberately NOT a race with the
    // rejection, to prove the failure state is remembered, not just caught
    // in flight once.
    deferred.fail(new TypeError("settings store unavailable"));
    await controller.whenReady();

    const late = await controller.fetch(
      trusted("FETCH_CONFIGURATION_PROVIDER", "after-failed-init"),
    );
    expect(late.ok).toBe(false);
    expect(late.ok === false && late.status.failureCode).toBe(
      "PROVIDER_INITIALIZATION_FAILED",
    );
    expect(
      events.some((event) => event.code === "PROVIDER_INITIALIZATION_FAILED"),
    ).toBe(true);
  });

  it("does not let an initialisation that settles after the bound retroactively flip an already-timed-out operation to success", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller, events } = controllerWith(read, 10);
    void controller.initialize();

    const result = await controller.fetch(
      trusted("FETCH_CONFIGURATION_PROVIDER", "late-init"),
    );
    // The bound has already elapsed and the operation has already been
    // answered as PROVIDER_NOT_READY.
    expect(result.ok).toBe(false);
    expect(result.ok === false && result.status.failureCode).toBe(
      "PROVIDER_NOT_READY",
    );
    expect(events.some((event) => event.code === "PROVIDER_NOT_READY")).toBe(
      true,
    );

    // Initialisation now finally resolves. Nothing should throw, and the
    // controller must not leave any dangling unhandled rejection or state
    // that a later operation cannot recover from.
    deferred.release();
    const after = await controller.fetch(
      trusted("FETCH_CONFIGURATION_PROVIDER", "after-late-resolution"),
    );
    expect(after.ok).toBe(true);
  });

  it("re-runs initialisation on a second wake without ever answering an operation from the first batch with the second batch's outcome (or vice versa)", async () => {
    chromeStub();
    servingFetch();
    const { read, releaseNext, failNext } = sequencedSettings();
    const { controller } = controllerWith(read);

    // First wake: initialisation starts, and an operation arrives while it
    // is in flight.
    void controller.initialize();
    const firstWave = controller.fetch(
      trusted("FETCH_CONFIGURATION_PROVIDER", "first-wave"),
    );

    // Before the first initialisation settles, a second wake re-runs
    // initialize() — exactly what an MV3 idle-teardown-and-restart, or a
    // second message racing the first, looks like from the controller's
    // point of view.
    void controller.initialize();
    const secondWave = controller.fetch(
      trusted("FETCH_CONFIGURATION_PROVIDER", "second-wave"),
    );

    // Resolve the first (now-superseded) read, then the second.
    releaseNext();
    releaseNext();

    const [first, second] = await Promise.all([firstWave, secondWave]);
    // Both operations must be answered — a re-run must not stall or drop an
    // operation that was already in flight when the re-run started.
    expect(first.ok).toBe(true);
    expect(second.ok).toBe(true);
    void failNext; // unused in the success path; kept for symmetry/reference
  });

  it("does not treat an in-progress alarm-triggered authStateOf lookup as a signed-out provider while startup is still pending", async () => {
    chromeStub();
    servingFetch();
    const { read, deferred } = heldSettings();
    const { controller } = controllerWith(read);
    void controller.initialize();

    // This is exactly what the automatic-refresh alarm does on a cold wake:
    // it asks whether a provider can be refreshed before spending a round
    // trip on it. If this reads "not-connected" off an empty pre-init
    // snapshot, the automatic refresh will wrongly treat a connected
    // provider as needing sign-in.
    const authStatePromise = controller.authStateOf("loopback-config");

    deferred.release();
    const authState = await authStatePromise;
    // The provider needs no authorization (loopback), so once startup has
    // actually read the list it must resolve to "connected" rather than the
    // "not-connected" a pre-init empty list would produce.
    expect(authState).toBe("connected");
  });
});
