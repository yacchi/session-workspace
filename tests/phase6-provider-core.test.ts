import { passThroughScript } from "./pass-through-script";
import { describe, expect, it, vi } from "vitest";
import {
  candidateDigestMatches,
  deriveProviderAuthState,
  emptyProviderBootstrapSettings,
  sha256Hex,
  validateConfigCandidate,
  validateProviderAuthRuntime,
  validateProviderBootstrapSettings,
  type ConfigurationProvider,
  type ProviderAuthRuntime,
  type ProviderFetchResult,
} from "../src/domain/configuration-provider";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ManualConfigurationProvider } from "../src/application/manual-configuration-provider";
import { ConfigurationProviderCoordinator } from "../src/application/configuration-provider-coordinator";
import { ChromeStorageProviderBootstrapRepository } from "../src/infrastructure/provider-bootstrap-repository";
import {
  SplitProviderAuthRuntimeRepository,
  singleProviderAuthRuntimeStore,
} from "../src/infrastructure/provider-auth-runtime-repository";
import {
  validateProviderActionRequest,
  validateProviderExtensionAction,
  type ProviderActionType,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";

class MemoryArea {
  value: Record<string, unknown> = {};

  async get(key: string) {
    return { [key]: structuredClone(this.value[key]) };
  }

  async set(value: Record<string, unknown>) {
    Object.assign(this.value, structuredClone(value));
  }

  async remove(key: string) {
    delete this.value[key];
  }
}

const activeRepository = (): ConfigurationRepository & {
  value: ActiveConfiguration | null;
  writes: number;
} => {
  const result = {
    value: null as ActiveConfiguration | null,
    writes: 0,
    read: vi.fn(async () =>
      result.value ? structuredClone(result.value) : null,
    ),
    write: vi.fn(async (value: ActiveConfiguration) => {
      result.value = structuredClone(value);
      result.writes += 1;
    }),
  };
  return result;
};

const goodIni = "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
const badIni = "[broken]\nrole_name=";

const authRuntime = (
  overrides: Partial<ProviderAuthRuntime> = {},
): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "test-provider",
  authorizationState: "sanitized-state",
  opaqueToken: null,
  proofKey: null,
  issuedAt: 1_000,
  expiresAt: 10_000,
  ...overrides,
});

const installChrome = () => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "test-extension" } },
  });
};

const action = (
  type: ProviderActionType,
  providerId = "manual",
  page: "popup" | "options" = "popup",
): TrustedProviderExtensionAction => {
  installChrome();
  const request = {
    protocolVersion: 1 as const,
    requestId: `${type.toLowerCase()}-1`,
    type,
    payload: { providerId },
  };
  const validated = validateProviderExtensionAction(request, {
    id: "test-extension",
    url: `chrome-extension://test-extension/${page}.html`,
  });
  if (!validated) throw new Error("Expected trusted provider action");
  return validated;
};

const repositories = () => {
  const localArea = new MemoryArea();
  const sessionArea = new MemoryArea();
  return {
    localArea,
    sessionArea,
    bootstrap: new ChromeStorageProviderBootstrapRepository(
      localArea as unknown as chrome.storage.StorageArea,
    ),
    auth: new SplitProviderAuthRuntimeRepository(sessionArea, localArea),
  };
};

describe("Phase 6 Unit P strict provider state", () => {
  it("round-trips only strict local bootstrap settings without credential fields", async () => {
    const { localArea, bootstrap } = repositories();
    const settings = {
      schemaVersion: 1 as const,
      selectedProviderId: "manual",
    };
    expect(validateProviderBootstrapSettings(settings)).toBe(true);
    await bootstrap.write(settings);
    expect(await bootstrap.read()).toEqual(
      JSON.parse(JSON.stringify(settings)),
    );
    expect(JSON.stringify(localArea.value)).not.toMatch(
      /token|proof|secret|credential|authorization/i,
    );
    expect(
      validateProviderBootstrapSettings({
        ...settings,
        opaqueToken: "sanitized",
      }),
    ).toBe(false);
    localArea.value["configuration.provider.bootstrap"] = {
      ...settings,
      extra: true,
    };
    expect(await bootstrap.read()).toEqual(emptyProviderBootstrapSettings());
  });

  it("keeps AWS credentials session-only and clears malformed state on read", async () => {
    const { localArea, sessionArea, auth } = repositories();
    const runtime = authRuntime();
    expect(validateProviderAuthRuntime(runtime)).toBe(true);
    await auth.write(runtime);
    expect(await auth.read()).toEqual(JSON.parse(JSON.stringify(runtime)));
    expect(JSON.stringify(sessionArea.value)).toContain("sanitized-state");
    expect(localArea.value).toEqual({});

    sessionArea.value["configuration.provider.auth"] = {
      ...runtime,
      expiresAt: runtime.issuedAt,
    };
    expect(await auth.read()).toBeNull();
    expect(sessionArea.value).toEqual({});
    expect(localArea.value).toEqual({});
    await expect(
      auth.write({ ...runtime, extra: true } as ProviderAuthRuntime),
    ).rejects.toThrow("Invalid provider auth runtime");
  });

  it("rejects an auth record that carries a token string and clears it on read", async () => {
    const tokenOverrides = [
      { opaqueToken: "sanitized-opaque-value" },
      { proofKey: "sanitized-proof-value" },
    ];
    for (const override of tokenOverrides) {
      const record = { ...authRuntime(), ...override };
      expect(validateProviderAuthRuntime(record)).toBe(false);
      expect(deriveProviderAuthState(record, 5_000)).toBe("not-connected");
      const { sessionArea, auth } = repositories();
      sessionArea.value["configuration.provider.auth"] = record;
      expect(await auth.read()).toBeNull();
      expect(sessionArea.value).toEqual({});
    }
    expect(deriveProviderAuthState(authRuntime(), 5_000)).toBe("connected");
  });

  it("keeps the last failure durable until a runtime is written again", async () => {
    const session = new MemoryArea();
    const local = new MemoryArea();
    const auth = new SplitProviderAuthRuntimeRepository(
      session,
      local,
      undefined,
      ".s3-config",
    );
    const failure = {
      schemaVersion: 1 as const,
      providerId: "s3-config",
      code: "AUTHORIZATION_EXPIRED",
      at: 123,
    };
    expect(await auth.readLastFailure()).toBeNull();
    await auth.writeLastFailure(failure);
    await expect(auth.readLastFailure()).resolves.toEqual(failure);
    local.value["configuration.provider.auth.lastFailure"] = {
      "s3-config": { ...failure, providerId: "other-provider" },
    };
    await expect(auth.readLastFailure()).resolves.toBeNull();
    local.value["configuration.provider.auth.lastFailure"] = {
      "s3-config": failure,
    };
    await expect(auth.readLastFailure()).resolves.toEqual(failure);
    await auth.clear();
    await expect(auth.readLastFailure()).resolves.toBeNull();
    await auth.writeLastFailure(failure);
    await auth.write(authRuntime({ providerId: "s3-config" }));
    await expect(auth.readLastFailure()).resolves.toBeNull();
    await auth.writeLastFailure(failure);
    local.value["configuration.provider.auth.lastFailure"] = {
      "s3-config": { ...failure, code: "bad" },
    };
    await expect(auth.readLastFailure()).resolves.toBeNull();
  });

  it("a browser restart leaves nothing to read", async () => {
    const localArea = new MemoryArea();
    const before = new SplitProviderAuthRuntimeRepository(
      new MemoryArea(),
      localArea,
    );
    await before.write(authRuntime());

    // A restart empties chrome.storage.session and keeps chrome.storage.local.
    const after = new SplitProviderAuthRuntimeRepository(
      new MemoryArea(),
      localArea,
    );
    expect(await after.read()).toBeNull();
    expect(localArea.value).toEqual({});
  });

  it("never reads the local area for a runtime, even when an old encrypted copy is there", async () => {
    const localArea = new MemoryArea();
    localArea.value = {
      "configuration.provider.auth.durable": "legacy-envelope",
    };
    const getSpy = vi.spyOn(localArea, "get");
    const auth = new SplitProviderAuthRuntimeRepository(
      new MemoryArea(),
      localArea,
    );

    expect(await auth.read()).toBeNull();
    expect(getSpy).not.toHaveBeenCalled();
    // The purge of the legacy key belongs to the sign-in history module, not here.
    expect(localArea.value).toHaveProperty(
      "configuration.provider.auth.durable",
    );
  });

  it("strictly validates bounded candidate metadata and its digest", async () => {
    const provider = new ManualConfigurationProvider(
      async () => goodIni,
      () => 2_000,
      () => "candidate-1",
    );
    const result = await provider.fetchCandidate();
    expect(result.kind).toBe("candidate");
    if (result.kind !== "candidate") return;
    expect(validateConfigCandidate(result.candidate)).toBe(true);
    expect(await candidateDigestMatches(result.candidate)).toBe(true);
    const roundTrip = JSON.parse(JSON.stringify(result.candidate));
    expect(validateConfigCandidate(roundTrip)).toBe(true);
    expect(
      validateConfigCandidate({ ...roundTrip, digestSha256: "0".repeat(63) }),
    ).toBe(false);
    expect(
      validateConfigCandidate({
        ...roundTrip,
        providerRevision: "x".repeat(201),
      }),
    ).toBe(false);
    expect(
      validateConfigCandidate({ ...roundTrip, credential: "sanitized" }),
    ).toBe(false);
  });
});

describe("Phase 6 Unit P explicit extension action seam", () => {
  it("accepts only exact popup/options actions and rejects content or malformed callers", () => {
    installChrome();
    const request = {
      protocolVersion: 1,
      requestId: "provider-action-1",
      type: "FETCH_CONFIGURATION_PROVIDER",
      payload: { providerId: "manual" },
    };
    expect(validateProviderActionRequest(request)).not.toBeNull();
    for (const page of ["popup", "options"] as const)
      expect(
        validateProviderExtensionAction(request, {
          id: "test-extension",
          url: `chrome-extension://test-extension/${page}.html`,
        }),
      ).not.toBeNull();
    expect(
      validateProviderExtensionAction(request, {
        id: "test-extension",
        url: "https://slot.console.aws.amazon.com/",
        tab: {
          id: 7,
          url: "https://slot.console.aws.amazon.com/",
        } as chrome.tabs.Tab,
      }),
    ).toBeNull();
    expect(
      validateProviderExtensionAction(
        { ...request, payload: { providerId: "manual", extra: true } },
        {
          id: "test-extension",
          url: "chrome-extension://test-extension/popup.html",
        },
      ),
    ).toBeNull();
  });
});

describe("Phase 6 Unit P provider activation coordinator", () => {
  it("keeps provider fetch side-effect-free until the existing atomic activation path runs", async () => {
    const active = activeRepository();
    const provider = new ManualConfigurationProvider(
      async () => goodIni,
      () => 2_000,
      () => "candidate-1",
    );
    const candidate = await provider.fetchCandidate();
    expect(candidate.kind).toBe("candidate");
    expect(active.writes).toBe(0);

    const state = repositories();
    const activated = vi.fn();
    const coordinator = new ConfigurationProviderCoordinator(
      [provider],
      new ConfigurationService(active),
      state.bootstrap,
      singleProviderAuthRuntimeStore(state.auth),
      () => 2_000,
      activated,
      passThroughScript(),
    );
    await expect(
      coordinator.connect(action("CONNECT_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: true,
      status: { phase: "success", operation: "connect" },
    });
    await expect(
      coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: true,
      status: {
        phase: "success",
        operation: "fetch",
        candidate: {
          providerId: "manual",
          candidateId: "candidate-1",
          digestSha256: await sha256Hex(goodIni),
        },
      },
    });
    expect(active.writes).toBe(1);
    expect(activated).toHaveBeenCalledTimes(1);
    expect(active.value?.rawIni).toBe(goodIni);
    expect(await state.bootstrap.read()).toEqual({
      schemaVersion: 1,
      selectedProviderId: "manual",
    });
  });

  it("preserves last-known-good active configuration on invalid, empty, and failed candidates", async () => {
    let nextIni: string | null = goodIni;
    const active = activeRepository();
    const provider = new ManualConfigurationProvider(
      async () => nextIni,
      () => 2_000,
      () => "candidate-1",
    );
    const state = repositories();
    const coordinator = new ConfigurationProviderCoordinator(
      [provider],
      new ConfigurationService(active),
      state.bootstrap,
      singleProviderAuthRuntimeStore(state.auth),
      () => 2_000,
      undefined,
      passThroughScript(),
    );
    await coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER"));
    const lastKnownGood = structuredClone(active.value);

    nextIni = null;
    await expect(
      coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: true,
      status: { phase: "empty", operation: "fetch" },
    });
    expect(active.value).toEqual(lastKnownGood);

    nextIni = badIni;
    await expect(
      coordinator.fetchAndActivate(action("FETCH_CONFIGURATION_PROVIDER")),
    ).resolves.toMatchObject({
      ok: false,
      status: {
        phase: "failure",
        operation: "fetch",
        failureCode: "CANDIDATE_INVALID",
      },
    });
    expect(active.value).toEqual(lastKnownGood);

    const failedProvider: ConfigurationProvider = {
      providerId: "failed-provider",
      connect: async () => ({ kind: "failed", code: "SENSITIVE detail" }),
      fetchCandidate: async () => ({
        kind: "failed",
        code: "SANITIZEDACCESS",
      }),
      disconnect: async () => undefined,
    };
    const failureCoordinator = new ConfigurationProviderCoordinator(
      [failedProvider],
      new ConfigurationService(active),
      state.bootstrap,
      singleProviderAuthRuntimeStore(state.auth),
      () => 2_000,
      undefined,
      passThroughScript(),
    );
    await expect(
      failureCoordinator.fetchAndActivate(
        action("FETCH_CONFIGURATION_PROVIDER", "failed-provider"),
      ),
    ).resolves.toMatchObject({
      ok: false,
      status: { phase: "failure", failureCode: "PROVIDER_FAILED" },
    });
    expect(active.value).toEqual(lastKnownGood);
  });

  it("exposes loading, success, empty, and failure terminal states without credential material", async () => {
    let release!: (result: ProviderFetchResult) => void;
    const pending = new Promise<ProviderFetchResult>((resolve) => {
      release = resolve;
    });
    const provider: ConfigurationProvider = {
      providerId: "test-provider",
      connect: async () => ({
        kind: "connected",
        authRuntime: authRuntime(),
      }),
      fetchCandidate: async () => pending,
      disconnect: async () => undefined,
    };
    const active = activeRepository();
    const state = repositories();
    const coordinator = new ConfigurationProviderCoordinator(
      [provider],
      new ConfigurationService(active),
      state.bootstrap,
      singleProviderAuthRuntimeStore(state.auth),
      () => 2_000,
      undefined,
      passThroughScript(),
    );
    await coordinator.connect(
      action("CONNECT_CONFIGURATION_PROVIDER", "test-provider"),
    );
    const fetch = coordinator.fetchAndActivate(
      action("FETCH_CONFIGURATION_PROVIDER", "test-provider"),
    );
    await Promise.resolve();
    expect(coordinator.status()).toMatchObject({
      phase: "loading",
      operation: "fetch",
    });
    expect(JSON.stringify(coordinator.status())).not.toMatch(
      /opaque|proof|secret|credential|authorization|SANITIZEDACCESS/i,
    );
    release({ kind: "empty" });
    await expect(fetch).resolves.toMatchObject({
      ok: true,
      status: { phase: "empty" },
    });

    const failure: ConfigurationProvider = {
      ...provider,
      providerId: "failure-provider",
      fetchCandidate: async () => ({ kind: "auth-failed" }),
    };
    const failed = new ConfigurationProviderCoordinator(
      [failure],
      new ConfigurationService(active),
      state.bootstrap,
      singleProviderAuthRuntimeStore(state.auth),
      () => 2_000,
      undefined,
      passThroughScript(),
    );
    await expect(
      failed.fetchAndActivate(
        action("FETCH_CONFIGURATION_PROVIDER", "failure-provider"),
      ),
    ).resolves.toMatchObject({
      ok: false,
      status: { phase: "failure", failureCode: "AUTH_FAILED" },
    });
    expect(await state.auth.read()).toBeNull();
  });

  it("clears auth on cancellation and disconnect while preserving active configuration", async () => {
    let release!: (result: ProviderFetchResult) => void;
    const pending = new Promise<ProviderFetchResult>((resolve) => {
      release = resolve;
    });
    const disconnect = vi.fn(async () => undefined);
    const provider: ConfigurationProvider = {
      providerId: "test-provider",
      connect: async () => ({
        kind: "connected",
        authRuntime: authRuntime(),
      }),
      fetchCandidate: async () => pending,
      disconnect,
    };
    const active = activeRepository();
    await new ConfigurationService(active).activateManual(goodIni);
    const lastKnownGood = structuredClone(active.value);
    const state = repositories();
    const coordinator = new ConfigurationProviderCoordinator(
      [provider],
      new ConfigurationService(active),
      state.bootstrap,
      singleProviderAuthRuntimeStore(state.auth),
      () => 2_000,
      undefined,
      passThroughScript(),
    );
    await coordinator.connect(
      action("CONNECT_CONFIGURATION_PROVIDER", "test-provider"),
    );
    const fetch = coordinator.fetchAndActivate(
      action("FETCH_CONFIGURATION_PROVIDER", "test-provider"),
    );
    await Promise.resolve();
    const cancellation = coordinator.cancel(
      action("CANCEL_CONFIGURATION_PROVIDER", "test-provider"),
    );
    release({
      kind: "candidate",
      candidate: {
        schemaVersion: 1,
        providerId: "test-provider",
        candidateId: "late-candidate",
        sourceText: goodIni,
        digestSha256: await sha256Hex(goodIni),
        providerRevision: null,
        fetchedAt: 2_000,
      },
    });
    await expect(fetch).resolves.toMatchObject({
      ok: true,
      status: { phase: "cancelled" },
    });
    await expect(cancellation).resolves.toMatchObject({
      ok: true,
      status: { phase: "cancelled" },
    });
    expect(await state.auth.read()).toBeNull();
    expect(active.value).toEqual(lastKnownGood);

    await coordinator.connect(
      action("CONNECT_CONFIGURATION_PROVIDER", "test-provider"),
    );
    await expect(
      coordinator.disconnect(
        action("DISCONNECT_CONFIGURATION_PROVIDER", "test-provider"),
      ),
    ).resolves.toMatchObject({
      ok: true,
      status: { phase: "success", operation: "disconnect" },
    });
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(await state.auth.read()).toBeNull();
    expect(await state.bootstrap.read()).toEqual(
      emptyProviderBootstrapSettings(),
    );
    expect(active.value).toEqual(lastKnownGood);
  });

  it("never gives one provider another provider's auth runtime during disconnect", async () => {
    const received = vi.fn(async () => undefined);
    const provider: ConfigurationProvider = {
      providerId: "provider-b",
      connect: async () => ({ kind: "connected", authRuntime: null }),
      fetchCandidate: async () => ({ kind: "empty" }),
      disconnect: received,
    };
    const active = activeRepository();
    const state = repositories();
    await state.auth.write(authRuntime({ providerId: "provider-a" }));
    const coordinator = new ConfigurationProviderCoordinator(
      [provider],
      new ConfigurationService(active),
      state.bootstrap,
      singleProviderAuthRuntimeStore(state.auth),
      () => 2_000,
      undefined,
      passThroughScript(),
    );
    await coordinator.disconnect(
      action("DISCONNECT_CONFIGURATION_PROVIDER", "provider-b"),
    );
    expect(received).toHaveBeenCalledWith(null);
    expect(await state.auth.read()).toBeNull();
  });
});
