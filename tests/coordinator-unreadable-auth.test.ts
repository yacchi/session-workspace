import { describe, expect, it, vi } from "vitest";
import {
  emptyProviderBootstrapSettings,
  type ConfigurationProvider,
  type ProviderAuthEnvelope,
  type ProviderAuthRuntime,
  type ProviderFetchResult,
} from "../src/domain/configuration-provider";
import {
  ProviderAuthReadError,
  type ProviderAuthRuntimeRepository,
  type ProviderAuthRuntimeStore,
} from "../src/infrastructure/provider-auth-runtime-repository";
import { ConfigurationProviderCoordinator } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  validateProviderExtensionAction,
  type ProviderActionType,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";
import { passThroughScript } from "./pass-through-script";

const now = 2_000;
const providerId = "test-provider";

type Stored = ProviderAuthRuntime | null | "unreadable";

const plainRuntime = (
  overrides: Partial<ProviderAuthRuntime> = {},
): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId,
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: 1_000,
  expiresAt: 10_000,
  ...overrides,
});

const trustedAction = (
  type: ProviderActionType,
  targetProviderId = providerId,
): TrustedProviderExtensionAction => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "test-extension" } },
  });
  const trusted = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: `${type.toLowerCase()}-1`,
      type,
      payload: { providerId: targetProviderId },
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/popup.html",
    },
  );
  if (!trusted) throw new Error("Expected trusted provider action");
  return trusted;
};

const fakeProvider = (outcome: ProviderFetchResult) => ({
  providerId,
  connect: async (): Promise<never> => {
    throw new Error("connect is not used here");
  },
  fetchCandidate: vi.fn(async (auth: ProviderAuthEnvelope | null) => {
    void auth;
    return outcome;
  }),
  disconnect: vi.fn(async (auth: ProviderAuthEnvelope | null) => {
    void auth;
  }),
});

const coordinatorFor = (
  provider: ConfigurationProvider,
  stored: Stored,
  bootstrap = {
    read: async () => ({
      schemaVersion: 1 as const,
      selectedProviderId: providerId,
    }),
    write: vi.fn(async () => undefined),
  },
) => {
  let clears = 0;
  let active: ActiveConfiguration | null = null;
  const repository: ProviderAuthRuntimeRepository = {
    read: async () => {
      if (stored === "unreadable")
        throw new ProviderAuthReadError("unreadable");
      return stored;
    },
    write: async () => undefined,
    clear: async () => {
      clears += 1;
    },
    readLastFailure: async () => null,
    writeLastFailure: async () => undefined,
  };
  const store: ProviderAuthRuntimeStore = {
    for: () => repository,
    clear: async () => {
      clears += 1;
    },
  };
  const coordinator = new ConfigurationProviderCoordinator(
    [provider],
    new ConfigurationService({
      read: async () => (active ? structuredClone(active) : null),
      write: async (value) => {
        active = structuredClone(value);
      },
    }),
    bootstrap,
    store,
    () => now,
    undefined,
    passThroughScript(),
  );
  return { coordinator, clears: () => clears, bootstrap };
};

describe("fetch with the stored record", () => {
  it.each([
    {
      name: "provider cancels",
      stored: plainRuntime(),
      outcome: { kind: "cancelled" } as const,
      phase: "cancelled",
      clears: 1,
      getsNull: false,
    },
    {
      name: "provider refuses auth",
      stored: plainRuntime(),
      outcome: { kind: "auth-failed" } as const,
      failureCode: "AUTH_FAILED",
      clears: 1,
      getsNull: false,
    },
    {
      name: "expired record, provider refuses auth",
      stored: plainRuntime({ expiresAt: 1_000 }),
      outcome: { kind: "auth-failed" } as const,
      failureCode: "AUTH_FAILED",
      clears: 1,
      getsNull: true,
    },
    {
      name: "record for another provider, provider refuses auth",
      stored: plainRuntime({ providerId: "other-provider" }),
      outcome: { kind: "auth-failed" } as const,
      failureCode: "AUTH_FAILED",
      clears: 1,
      getsNull: true,
    },
  ])(
    "$name",
    async ({ stored, outcome, phase, failureCode, clears, getsNull }) => {
      const provider = fakeProvider(outcome);
      const { coordinator, clears: count } = coordinatorFor(provider, stored);

      const result = await coordinator.fetchAndActivate(
        trustedAction("FETCH_CONFIGURATION_PROVIDER"),
      );

      if (phase) {
        expect(result).toMatchObject({ ok: true, status: { phase } });
      } else {
        expect(result).toMatchObject({
          ok: false,
          status: { phase: "failure", failureCode },
        });
      }
      if (clears === 0) {
        expect(count()).toBe(0);
      } else {
        expect(count()).toBeGreaterThanOrEqual(clears);
      }
      const passed = provider.fetchCandidate.mock.calls[0]?.[0] ?? null;
      expect(passed === null).toBe(getsNull);
    },
  );

  it("does not clear, call the provider, or reject when the read throws", async () => {
    const provider = fakeProvider({
      kind: "candidates",
      candidates: [],
      failures: [],
    });
    const { coordinator, clears } = coordinatorFor(provider, "unreadable");

    const result = await coordinator.fetchAndActivate(
      trustedAction("FETCH_CONFIGURATION_PROVIDER"),
    );

    expect(result).toMatchObject({
      ok: false,
      status: {
        phase: "failure",
        operation: "fetch",
        failureCode: "AUTH_UNREADABLE",
      },
    });
    expect(provider.fetchCandidate).not.toHaveBeenCalled();
    expect(clears()).toBe(0);
  });
});

describe("disconnect when the stored record cannot be read", () => {
  it("disconnects with no record, then clears and writes the empty bootstrap", async () => {
    const provider = fakeProvider({ kind: "empty" });
    const { coordinator, clears, bootstrap } = coordinatorFor(
      provider,
      "unreadable",
    );

    const result = await coordinator.disconnect(
      trustedAction("DISCONNECT_CONFIGURATION_PROVIDER"),
    );

    expect(result).toMatchObject({
      ok: true,
      status: { phase: "success", operation: "disconnect" },
    });
    expect(provider.disconnect).toHaveBeenCalledWith(null);
    expect(clears()).toBeGreaterThanOrEqual(1);
    expect(bootstrap.write).toHaveBeenCalledWith(
      emptyProviderBootstrapSettings(),
    );
  });
});
