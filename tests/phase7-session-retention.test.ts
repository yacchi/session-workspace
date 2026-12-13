import { afterEach, describe, expect, it } from "vitest";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import {
  sameAwsCredentialDeployment,
  type AwsCredentialDeployment,
} from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type {
  ProviderAuthRuntime,
  ProviderBootstrapSettings,
} from "../src/domain/configuration-provider";

const now = 1_753_574_400_000;

const identityCenterDeployment = (): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: "https://sanitized.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
});

const s3Settings = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [
    {
      id: "s3-config",
      name: "sanitized-config-bucket/workspace/config.ini",
      kind: "s3",
      sources: ["s3"],
      enabled: true,
      region: "ap-northeast-1",
      bucket: "sanitized-config-bucket",
      key: "workspace/config.ini",
      awsDeployment: identityCenterDeployment(),
      fetchIdentity: {
        kind: "assignment",
        accountId: "000000000000",
        roleName: "SanitizedRole",
      },
      derivedFrom: null,
    },
  ],
});

const persistedRuntime = (): ProviderAuthRuntime =>
  ({
    schemaVersion: 1,
    providerId: "s3-config",
    authorizationState: null,
    opaqueToken: null,
    proofKey: null,
    issuedAt: now,
    expiresAt: now + 3_600_000,
  }) as ProviderAuthRuntime;

const chromeStub = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: {
        contains: async () => true,
        request: async () => true,
      },
      tabs: {
        create: async () => ({ id: 1 }),
        remove: async () => undefined,
      },
    },
  });
};

// The providers open their transports at construction time, so the controller
// tests need a fetch that exists and never reaches the network.
const offlineFetch = (): void => {
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () => {
      throw new Error("network disabled in tests");
    },
  });
};

const controllerWith = (settings: ProviderIntegrationSettings) => {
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
  let stored = structuredClone(settings);
  let bootstrap: ProviderBootstrapSettings = {
    schemaVersion: 1,
    selectedProviderId: settings.providers[0]?.id ?? null,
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
    {
      async read() {
        return structuredClone(stored);
      },
      async write(value) {
        stored = structuredClone(value);
      },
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
        return [];
      },
      async write() {},
      async clear() {},
    },
    () => now,
  );
  return {
    controller,
    events,
    getRuntime: () => runtime,
    getStored: () => stored,
    setRuntime: (value: ProviderAuthRuntime | null) => {
      runtime = value;
    },
  };
};

const saveAgainst = async (
  next: (base: ProviderIntegrationSettings) => ProviderIntegrationSettings,
) => {
  const fixture = controllerWith(s3Settings());
  await fixture.controller.initialize();
  const runtime = persistedRuntime();
  fixture.setRuntime(runtime);
  const settings = next(s3Settings());
  expect(validateProviderIntegrationSettings(settings)).toBe(true);
  await fixture.controller.saveSettings(settings);
  return { ...fixture, runtime, settings };
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("sameAwsCredentialDeployment", () => {
  it("compares field by field and is key-order independent", () => {
    const reordered = {
      oidcRegion: "ap-northeast-1",
      startUrl: "https://sanitized.awsapps.com/start",
      kind: "identity-center",
    } as AwsCredentialDeployment;
    expect(
      sameAwsCredentialDeployment(identityCenterDeployment(), reordered),
    ).toBe(true);
    expect(sameAwsCredentialDeployment(null, null)).toBe(true);
    expect(sameAwsCredentialDeployment(identityCenterDeployment(), null)).toBe(
      false,
    );
    for (const field of ["startUrl", "oidcRegion"] as const)
      expect(
        sameAwsCredentialDeployment(identityCenterDeployment(), {
          ...identityCenterDeployment(),
          [field]:
            field === "startUrl" ? "https://other.awsapps.com/start" : "",
        }),
      ).toBe(false);
  });
});

describe("Phase 7 settings saves keep the authenticated session", () => {
  const clearEvents = (events: ProviderDiagnosticEvent[]) =>
    events.filter(
      (event) => event.code === "RUNTIME_CLEAR_ON_DEPLOYMENT_CHANGE",
    );

  it("keeps the stored runtime when the settings are unchanged", async () => {
    chromeStub();
    offlineFetch();
    const fixture = await saveAgainst((base) => base);
    expect(fixture.getRuntime()).toBe(fixture.runtime);
    expect(clearEvents(fixture.events)).toEqual([]);
  });

  it.each([
    [
      "s3 key",
      (base: ProviderIntegrationSettings) => ({
        ...base,
        providers: [{ ...base.providers[0], key: "workspace/other.ini" }],
      }),
    ],
    [
      "s3 bucket",
      (base: ProviderIntegrationSettings) => ({
        ...base,
        providers: [{ ...base.providers[0], bucket: "sanitized-other-bucket" }],
      }),
    ],
    [
      "display name",
      (base: ProviderIntegrationSettings) => ({
        ...base,
        providers: [{ ...base.providers[0], name: "Renamed" }],
      }),
    ],
    [
      "fetch identity accountId",
      (base: ProviderIntegrationSettings) => ({
        ...base,
        providers: [
          {
            ...base.providers[0],
            fetchIdentity: {
              kind: "assignment" as const,
              accountId: "000000000001",
              roleName: "SanitizedRole",
            },
          },
        ],
      }),
    ],
    [
      "fetch identity roleName",
      (base: ProviderIntegrationSettings) => ({
        ...base,
        providers: [
          {
            ...base.providers[0],
            fetchIdentity: {
              kind: "assignment" as const,
              accountId: "000000000000",
              roleName: "OtherRole",
            },
          },
        ],
      }),
    ],
  ])("keeps the stored runtime when only the %s changes", async (_, next) => {
    chromeStub();
    offlineFetch();
    const fixture = await saveAgainst(next);
    expect(fixture.getRuntime()).toBe(fixture.runtime);
    expect(clearEvents(fixture.events)).toEqual([]);
  });

  it("rebuilds the providers from the new settings while preserving the runtime", async () => {
    chromeStub();
    offlineFetch();
    const fixture = await saveAgainst((base) => ({
      ...base,
      providers: [{ ...base.providers[0], key: "workspace/other.ini" }],
    }));
    const saved = fixture.controller.publicSettings()?.providers[0];
    expect(saved?.kind === "s3" ? saved.key : null).toBe("workspace/other.ini");
    const stored = fixture.getStored().providers[0];
    expect(stored?.kind === "s3" ? stored.key : null).toBe(
      "workspace/other.ini",
    );
    expect(fixture.getRuntime()).toBe(fixture.runtime);
    await expect(fixture.controller.authSummary()).resolves.toMatchObject({
      providerId: "s3-config",
      method: "identity-center",
      authState: "connected",
    });
  });

  it.each([
    [
      "startUrl",
      (entry: Extract<ProviderEntry, { kind: "s3" }>) => ({
        awsDeployment: {
          ...entry.awsDeployment,
          startUrl: "https://other.awsapps.com/start",
        },
      }),
    ],
    [
      "oidcRegion",
      (entry: Extract<ProviderEntry, { kind: "s3" }>) => ({
        awsDeployment: { ...entry.awsDeployment, oidcRegion: "us-east-1" },
      }),
    ],
  ])("clears the stored runtime when the %s changes", async (_, patch) => {
    chromeStub();
    offlineFetch();
    const fixture = await saveAgainst((base) => ({
      ...base,
      providers: [
        {
          ...base.providers[0],
          ...patch(base.providers[0] as Extract<ProviderEntry, { kind: "s3" }>),
        },
      ],
    }));
    expect(fixture.getRuntime()).toBeNull();
    expect(clearEvents(fixture.events)).toEqual([
      {
        at: now,
        providerId: "s3-config",
        area: "auth",
        level: "info",
        code: "RUNTIME_CLEAR_ON_DEPLOYMENT_CHANGE",
        detail: "status=deployment-changed",
      },
    ]);
  });

  it("clears the stored runtime when the entry becomes a loopback provider", async () => {
    chromeStub();
    offlineFetch();
    const fixture = await saveAgainst((base) => ({
      ...base,
      providers: [
        {
          id: base.providers[0].id,
          name: base.providers[0].name,
          kind: "loopback" as const,
          enabled: true,
          endpoint: "http://127.0.0.1:8765/config",
        },
      ],
    }));
    expect(fixture.getRuntime()).toBeNull();
    expect(clearEvents(fixture.events)).toHaveLength(1);
    expect(clearEvents(fixture.events)[0]?.detail).toBe(
      "status=deployment-changed",
    );
  });

  it("clears the stored runtime when the provider is removed from the list", async () => {
    chromeStub();
    offlineFetch();
    const fixture = await saveAgainst((base) => ({
      ...base,
      providers: [],
    }));
    expect(fixture.getRuntime()).toBeNull();
    expect(clearEvents(fixture.events)).toEqual([
      {
        at: now,
        providerId: "s3-config",
        area: "auth",
        level: "info",
        code: "RUNTIME_CLEAR_ON_DEPLOYMENT_CHANGE",
        detail: "status=provider-removed",
      },
    ]);
  });
});
