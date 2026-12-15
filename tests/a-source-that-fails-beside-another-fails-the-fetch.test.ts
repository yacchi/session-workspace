import { describe, expect, it, vi } from "vitest";
import { ConfigurationProviderCoordinator } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  ConnectionConfigurationProvider,
  type ProviderSourceFetcher,
} from "../src/application/connection-configuration-provider";
import {
  PROVIDER_SCHEMA_VERSION,
  sha256Hex,
  type ConfigCandidate,
  type ProviderAuthRuntime,
  type ProviderFetchResult,
  type ProviderSourceIdentity,
} from "../src/domain/configuration-provider";
import type {
  ProviderAuthRuntimeRepository,
  ProviderAuthRuntimeStore,
} from "../src/infrastructure/provider-auth-runtime-repository";
import {
  validateProviderExtensionAction,
  type ProviderActionType,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";
import { passThroughScript } from "./pass-through-script";

const now = 2_000;
const providerId = "test-provider";
const usableIni =
  "[safe]\naws_account_id=000000000000\nrole_name=SanitizedRole";
const unusableIni = "[broken]\naws_account_id=000000000000";

const storedRuntime: ProviderAuthRuntime = {
  schemaVersion: 1,
  providerId,
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: 1_000,
  expiresAt: 10_000,
};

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

const identityOf = (
  sourceKind: "s3" | "identity-center",
): ProviderSourceIdentity =>
  sourceKind === "s3"
    ? {
        kind: "s3",
        region: "ap-northeast-1",
        bucket: "example-bucket",
        key: "workspace/config.ini",
      }
    : {
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start",
        region: "ap-northeast-1",
      };

const candidateOf = async (
  sourceKind: "s3" | "identity-center",
  sourceText: string,
): Promise<ConfigCandidate> => ({
  schemaVersion: PROVIDER_SCHEMA_VERSION,
  providerId,
  candidateId: `${sourceKind}-${sourceText.length}`,
  sourceText,
  digestSha256: await sha256Hex(sourceText),
  providerRevision: `revision-${sourceText.length}`,
  fetchedAt: 1_753_574_400_000,
  sourceIdentity: identityOf(sourceKind),
});

const sourceFetcher = (
  sourceKind: "s3" | "identity-center",
  outcome: () => Promise<ProviderFetchResult>,
): ProviderSourceFetcher => ({ sourceKind, fetch: () => outcome() });

const answering = (
  sourceKind: "s3" | "identity-center",
  sourceText: string,
): ProviderSourceFetcher =>
  sourceFetcher(sourceKind, async () => ({
    kind: "candidate",
    candidate: await candidateOf(sourceKind, sourceText),
  }));

const failing = (
  sourceKind: "s3" | "identity-center",
  code: string,
): ProviderSourceFetcher =>
  sourceFetcher(sourceKind, async () => ({ kind: "failed", code }));

const authorization = {
  connect: async () => ({ kind: "connected" as const, authRuntime: null }),
  disconnect: async () => undefined,
};

const fetchWith = async (sources: ProviderSourceFetcher[]) => {
  let active: ActiveConfiguration | null = null;
  let clears = 0;
  const onActivated = vi.fn();
  const repository: ProviderAuthRuntimeRepository = {
    read: async () => storedRuntime,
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
  const service = new ConfigurationService({
    read: async () => (active ? structuredClone(active) : null),
    write: async (value) => {
      active = structuredClone(value);
    },
  });
  const coordinator = new ConfigurationProviderCoordinator(
    [
      new ConnectionConfigurationProvider(
        providerId,
        "Example",
        sources,
        authorization,
      ),
    ],
    service,
    {
      read: async () => ({
        schemaVersion: 1 as const,
        selectedProviderId: providerId,
      }),
      write: vi.fn(async () => undefined),
    },
    store,
    () => now,
    onActivated,
    passThroughScript(),
  );
  const result = await coordinator.fetchAndActivate(
    trustedAction("FETCH_CONFIGURATION_PROVIDER"),
  );
  return {
    result,
    onActivated,
    clears: () => clears,
    activeIni: async () => (await service.getActive())?.rawIni ?? null,
  };
};

describe("a source that fails beside another fails the fetch", () => {
  it("fails the fetch with the identity-center code while activating the s3 candidate", async () => {
    const { result, onActivated, clears, activeIni } = await fetchWith([
      failing("identity-center", "TIMEOUT"),
      answering("s3", usableIni),
    ]);

    expect(result).toMatchObject({
      ok: false,
      status: {
        phase: "failure",
        operation: "fetch",
        failureCode: "TIMEOUT",
      },
      activation: { ok: true },
    });
    expect(await activeIni()).toContain("[safe]");
    expect(onActivated).toHaveBeenCalledTimes(1);
    expect(clears()).toBe(0);
  });

  it("fails the fetch with the s3 code while activating the identity-center candidate", async () => {
    const { result, onActivated, clears, activeIni } = await fetchWith([
      failing("s3", "STATUS_REJECTED"),
      answering("identity-center", usableIni),
    ]);

    expect(result).toMatchObject({
      ok: false,
      status: {
        phase: "failure",
        operation: "fetch",
        failureCode: "STATUS_REJECTED",
      },
      activation: { ok: true },
    });
    expect(await activeIni()).toContain("[safe]");
    expect(onActivated).toHaveBeenCalledTimes(1);
    expect(clears()).toBe(0);
  });

  it("reports an unrecognised source code as the sanitized provider failure", async () => {
    const { result, activeIni } = await fetchWith([
      failing("identity-center", "NOT_A_PUBLIC_CODE"),
      answering("s3", usableIni),
    ]);

    expect(result).toMatchObject({
      ok: false,
      status: { phase: "failure", failureCode: "PROVIDER_FAILED" },
      activation: { ok: true },
    });
    expect(await activeIni()).toContain("[safe]");
  });

  it("reports a rejected candidate and does not call onActivated when the partial activation fails", async () => {
    const { result, onActivated, clears, activeIni } = await fetchWith([
      failing("identity-center", "TIMEOUT"),
      answering("s3", unusableIni),
    ]);

    expect(result).toMatchObject({
      ok: false,
      status: { phase: "failure", failureCode: "CANDIDATE_INVALID" },
      activation: { ok: false },
    });
    expect(await activeIni()).toBeNull();
    expect(onActivated).not.toHaveBeenCalled();
    expect(clears()).toBe(0);
  });

  it("succeeds when every source answers", async () => {
    const { result, onActivated, clears, activeIni } = await fetchWith([
      answering("identity-center", usableIni),
      answering("s3", usableIni),
    ]);

    expect(result).toMatchObject({
      ok: true,
      status: { phase: "success", operation: "fetch", failureCode: null },
    });
    expect(await activeIni()).toContain("[safe]");
    expect(onActivated).toHaveBeenCalledTimes(1);
    expect(clears()).toBe(0);
  });
});
