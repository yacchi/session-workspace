import { afterEach, describe, expect, it, vi } from "vitest";

import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import {
  MAX_DIAGNOSTIC_MESSAGE_LENGTH,
  MAX_STORED_DIAGNOSTICS,
  capDiagnostics,
  diagnostic,
  validateDiagnostics,
  type Diagnostic,
} from "../src/domain/diagnostics";
import type {
  ProviderAuthRuntime,
  ProviderBootstrapSettings,
} from "../src/domain/configuration-provider";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import { ChromeSessionActivationDiagnosticsRepository } from "../src/infrastructure/activation-diagnostics-repository";
import { validateProviderIntegrationResponse } from "../src/shared/provider-integration-messages";
import {
  validateProviderExtensionAction,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";

const endpoint = "http://127.0.0.1:43123/config/aws-roles.ini";
const usableIni =
  "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
// Parses cleanly but cannot produce a switchable profile, which is exactly the
// shape that reached the user as "status=PROFILE_UNUSABLE,PROFILE_UNUSABLE".
const unusableIni = "[broken]\naws_account_id=000000000000";

const loopbackSettings = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [
    {
      id: "loopback-config",
      name: "local service",
      kind: "loopback",
      enabled: true,
      endpoint,
    },
  ],
});

const installChrome = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: {
        contains: async () => true,
        request: async () => true,
      },
    },
  });
};

const bytes = (value: string): Uint8Array =>
  new TextEncoder().encode(value) as Uint8Array;

const httpResponse = (body: string): Response => {
  const chunk = bytes(body);
  const headers = new Headers({
    "content-type": "text/plain; charset=utf-8",
    "content-length": String(chunk.byteLength),
  });
  return {
    status: 200,
    type: "cors",
    redirected: false,
    url: endpoint,
    headers,
    body: new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.close();
      },
    }),
  } as Response;
};

const fetchAction = (): TrustedProviderExtensionAction => {
  installChrome();
  const trusted = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: "fetch-configuration-provider-1",
      type: "FETCH_CONFIGURATION_PROVIDER",
      payload: { providerId: "loopback-config" },
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/popup.html",
    } as chrome.runtime.MessageSender,
  );
  if (!trusted) throw new Error("action fixture invalid");
  return trusted;
};

const controllerWith = () => {
  installChrome();
  let active: ActiveConfiguration | null = null;
  const configuration: ConfigurationRepository = {
    async read() {
      return active;
    },
    async write(value) {
      active = value;
    },
  };
  const settings = loopbackSettings();
  let bootstrap: ProviderBootstrapSettings = {
    schemaVersion: 1,
    selectedProviderId: settings.providers[0]?.id ?? null,
  };
  let runtime: ProviderAuthRuntime | null = null;
  const events: ProviderDiagnosticEvent[] = [];
  let rejections: Diagnostic[] = [];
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
    {
      async read() {
        return structuredClone(settings);
      },
      async write() {},
    },
    {
      async read() {
        return bootstrap;
      },
      async write(value) {
        bootstrap = value;
      },
    },
    {
      // One slot shared by every id: these harnesses configure a single
      // provider, so the store is the simplest thing that satisfies the port.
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
        return structuredClone(rejections);
      },
      async write(value) {
        rejections = structuredClone([...value]);
      },
      async clear() {
        rejections = [];
      },
    },
  );
  return { controller, events, getRejections: () => rejections };
};

const memoryStorage = (): chrome.storage.StorageArea => {
  const store = new Map<string, unknown>();
  return {
    async get(key: string) {
      return store.has(key) ? { [key]: store.get(key) } : {};
    },
    async set(items: Record<string, unknown>) {
      for (const [key, value] of Object.entries(items)) store.set(key, value);
    },
    async remove(key: string) {
      store.delete(key);
    },
  } as unknown as chrome.storage.StorageArea;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("stored configuration diagnostics", () => {
  it("caps the list, bounds every field, and drops entries it cannot repair", () => {
    const many = Array.from({ length: MAX_STORED_DIAGNOSTICS + 10 }, (_, i) =>
      diagnostic("PROFILE_UNUSABLE", `profile ${i} is unusable`, `p${i}`),
    );

    const capped = capDiagnostics(many);

    expect(capped).toHaveLength(MAX_STORED_DIAGNOSTICS);
    expect(capped[0].profile).toBe("p0");
    expect(validateDiagnostics(capped)).toBe(true);
    expect(validateDiagnostics(many)).toBe(false);

    const bounded = capDiagnostics([
      diagnostic("INVALID_VALUE", "x".repeat(1_000), "y".repeat(1_000), "key"),
      diagnostic("PROFILE_UNUSABLE", "keepscontrol chars out"),
      { severity: "error", code: "NOT_A_CODE", message: "dropped" } as never,
    ]);

    expect(bounded).toHaveLength(2);
    expect(bounded[0].message).toHaveLength(MAX_DIAGNOSTIC_MESSAGE_LENGTH);
    expect(bounded[0].profile).toHaveLength(200);
    expect(bounded[1].message).toBe("keepscontrol chars out");
    expect(validateDiagnostics(bounded)).toBe(true);
  });

  it("round-trips through session storage and discards a corrupted value", async () => {
    const area = memoryStorage();
    const repository = new ChromeSessionActivationDiagnosticsRepository(area);

    await repository.write([
      diagnostic("PROFILE_UNUSABLE", "team-admin is unusable", "team-admin"),
    ]);
    expect(await repository.read()).toEqual([
      {
        severity: "error",
        code: "PROFILE_UNUSABLE",
        profile: "team-admin",
        message: "team-admin is unusable",
      },
    ]);

    await repository.clear();
    expect(await repository.read()).toEqual([]);

    await area.set({
      "configuration.provider.activation-diagnostics": [{ nope: true }],
    });
    expect(await repository.read()).toEqual([]);
    // A corrupted value is not left behind to be re-read on every poll.
    expect(
      (await area.get("configuration.provider.activation-diagnostics"))[
        "configuration.provider.activation-diagnostics"
      ],
    ).toBeUndefined();

    // Writing an empty list clears rather than storing an empty array.
    await repository.write([
      diagnostic("PROFILE_UNUSABLE", "team-admin is unusable"),
    ]);
    await repository.write([]);
    expect(await repository.read()).toEqual([]);
  });

  it("carries the rejected diagnostics on the diagnostics response contract", () => {
    const base = {
      protocolVersion: 1,
      requestId: "r",
      ok: true,
      code: null,
      status: null,
      settings: null,
    };

    expect(
      validateProviderIntegrationResponse(
        {
          ...base,
          configurationDiagnostics: [
            diagnostic("PROFILE_UNUSABLE", "team-admin is unusable", "team"),
          ],
        },
        "r",
      )?.configurationDiagnostics,
    ).toHaveLength(1);
    expect(
      validateProviderIntegrationResponse(
        { ...base, configurationDiagnostics: [{ code: "PROFILE_UNUSABLE" }] },
        "r",
      ),
    ).toBeNull();
  });
});

describe("provider fetch rejection diagnostics", () => {
  it("persists why the activation was rejected and clears it on the next success", async () => {
    const fixture = controllerWith();
    await fixture.controller.initialize();

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => httpResponse(unusableIni)),
    );
    const rejected = await fixture.controller.fetch(fetchAction());

    expect(rejected?.ok).toBe(false);
    const stored = await fixture.controller.activationDiagnostics();
    expect(stored.length).toBeGreaterThan(0);
    expect(stored.map((entry) => entry.code)).toContain("PROFILE_UNUSABLE");
    // The profile the user could not identify from the ring summary.
    expect(stored.some((entry) => entry.profile === "broken")).toBe(true);
    expect(validateDiagnostics(stored)).toBe(true);
    // The ring keeps only the compact codes; the detail lives in the new store.
    expect(
      fixture.events.some((event) =>
        (event.detail ?? "").includes("PROFILE_UNUSABLE"),
      ),
    ).toBe(true);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () => httpResponse(usableIni)),
    );
    const accepted = await fixture.controller.fetch(fetchAction());

    expect(accepted?.ok).toBe(true);
    expect(await fixture.controller.activationDiagnostics()).toEqual([]);
  });

  it("clears the rejected diagnostics together with the provider ring", async () => {
    const fixture = controllerWith();
    await fixture.controller.initialize();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => httpResponse(unusableIni)),
    );
    await fixture.controller.fetch(fetchAction());
    expect(fixture.getRejections().length).toBeGreaterThan(0);

    await fixture.controller.clearDiagnostics();

    expect(fixture.getRejections()).toEqual([]);
    expect(fixture.events).toEqual([]);
  });
});
