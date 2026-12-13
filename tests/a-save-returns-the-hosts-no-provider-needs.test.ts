import { afterEach, describe, expect, it } from "vitest";

import {
  CachedSourceScript,
  type ScriptInputs,
  type ScriptRunner,
} from "../src/application/cached-source-script";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  enabledProviderSources,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import type { ProviderBootstrapSettings } from "../src/domain/configuration-provider";

const now = 1_753_574_400_000;

const deployment = (
  overrides: Partial<AwsCredentialDeployment> = {},
): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: "https://alpha.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
  ...overrides,
});

const alpha = (): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment(),
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000000",
    roleName: "AlphaRole",
  },
  derivedFrom: null,
});

const beta = (): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-beta0000",
  name: "Beta",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "us-east-1",
  bucket: "beta-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment({
    startUrl: "https://beta.awsapps.com/start",
    oidcRegion: "us-east-1",
  }),
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000001",
    roleName: "BetaRole",
  },
  derivedFrom: null,
});

const alphaOrigins = [
  "https://alpha-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
  "https://oidc.ap-northeast-1.amazonaws.com/*",
  "https://portal.sso.ap-northeast-1.amazonaws.com/*",
  "https://sts.ap-northeast-1.amazonaws.com/*",
  "https://sts.amazonaws.com/*",
  "http://127.0.0.1/*",
];

const betaOrigins = [
  "https://beta-config-bucket.s3.us-east-1.amazonaws.com/*",
  "https://oidc.us-east-1.amazonaws.com/*",
  "https://portal.sso.us-east-1.amazonaws.com/*",
  "https://sts.us-east-1.amazonaws.com/*",
  "https://sts.amazonaws.com/*",
  "http://127.0.0.1/*",
];

const GRANTED = [
  ...new Set([
    "https://*.console.aws.amazon.com/*",
    "https://*.signin.aws.amazon.com/*",
    ...alphaOrigins,
    ...betaOrigins,
  ]),
];

const chromeStub = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: { contains: async () => true, request: async () => true },
      tabs: { create: async () => ({ id: 1 }), remove: async () => undefined },
    },
  });
};

const ledgerChrome = (granted: string[], failGetAll = false) => {
  let current = [...granted];
  const removed: string[] = [];
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        getManifest: () => ({
          optional_host_permissions: [
            "https://*.amazonaws.com/*",
            "http://127.0.0.1/*",
            "https://*.app.aws/*",
          ],
        }),
      },
      permissions: {
        contains: async () => true,
        request: async () => true,
        getAll: async () => {
          if (failGetAll) throw new Error("getAll failed");
          return { origins: [...current] };
        },
        remove: async ({ origins }: { origins: string[] }) => {
          removed.push(...origins);
          current = current.filter((origin) => !origins.includes(origin));
          return true;
        },
      },
      tabs: { create: async () => ({ id: 1 }), remove: async () => undefined },
    },
  });
  return { removed };
};

const offlineFetch = (): void => {
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () => {
      throw new Error("network disabled in tests");
    },
  });
};

class MemoryArea {
  value: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(items));
  }
  async remove(key: string): Promise<void> {
    delete this.value[key];
  }
}

const controllerWith = (
  settings: ProviderIntegrationSettings,
  cacheArea: MemoryArea,
  failWrite = false,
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
  let stored = structuredClone(settings);
  let bootstrap: ProviderBootstrapSettings = {
    schemaVersion: 1,
    selectedProviderId: null,
  };
  const runtimes = new Map<string, ProviderAuthRuntime>();
  const repository = new ChromeStorageScriptCacheRepository(cacheArea);
  const runner: ScriptRunner = {
    async run(input) {
      return {
        ok: true,
        rawIni: input.sources
          .map((source) => `[profile ${source.providerId}]`)
          .join("\n"),
      };
    },
  };
  const inputs: ScriptInputs = {
    scriptSha256: async () => "a".repeat(64),
    providerSources: async () => enabledProviderSources(stored),
  };
  const script = new CachedSourceScript(
    runner,
    repository,
    inputs,
    undefined,
    () => now,
  );
  const controller = new ProviderRuntimeController(
    new ConfigurationService(configuration),
    {
      async read() {
        return structuredClone(stored);
      },
      async write(value) {
        if (failWrite) throw new Error("write failed");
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
      for: (providerId: string) => ({
        async read() {
          return runtimes.get(providerId) ?? null;
        },
        async write(value: ProviderAuthRuntime) {
          runtimes.set(providerId, value);
        },
        async clear() {
          runtimes.delete(providerId);
        },
        async readLastFailure() {
          return null;
        },
        async writeLastFailure() {},
      }),
      async clear(providerId: string) {
        runtimes.delete(providerId);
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
  return { controller, getStored: () => stored };
};

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const readyController = async (
  providers: ProviderEntry[],
  failWrite = false,
) => {
  const harness = controllerWith(
    settingsOf(providers),
    new MemoryArea(),
    failWrite,
  );
  await harness.controller.initialize();
  return harness;
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("a save returns the hosts no provider needs", () => {
  it("returns the origins only the removed provider needed and keeps the shared ones", async () => {
    const { removed } = ledgerChrome(GRANTED);
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);

    await controller.saveSettings(settingsOf([beta()]));

    expect(removed).toEqual([
      "https://alpha-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
      "https://oidc.ap-northeast-1.amazonaws.com/*",
      "https://portal.sso.ap-northeast-1.amazonaws.com/*",
      "https://sts.ap-northeast-1.amazonaws.com/*",
    ]);
  });

  it("keeps a regional host that a remaining provider still needs", async () => {
    const { removed } = ledgerChrome(GRANTED);
    offlineFetch();
    const beta2 = {
      ...beta(),
      awsDeployment: deployment({ startUrl: "https://beta.awsapps.com/start" }),
    };
    const { controller } = await readyController([alpha(), beta2]);

    await controller.saveSettings(settingsOf([beta2]));

    expect(removed).toEqual([
      "https://alpha-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
    ]);
  });

  it("returns nothing when a provider is only renamed", async () => {
    const { removed } = ledgerChrome(GRANTED);
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);

    await controller.saveSettings(
      settingsOf([{ ...alpha(), name: "Renamed" }, beta()]),
    );

    expect(removed).toEqual([]);
  });

  it("returns nothing when a provider is only disabled", async () => {
    const { removed } = ledgerChrome(GRANTED);
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);

    await controller.saveSettings(
      settingsOf([{ ...alpha(), enabled: false }, beta()]),
    );

    expect(removed).toEqual([]);
  });

  it("returns the old bucket origin when the S3 region of a provider changes", async () => {
    const { removed } = ledgerChrome(GRANTED);
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);

    await controller.saveSettings(
      settingsOf([{ ...alpha(), region: "us-west-2" }, beta()]),
    );

    expect(removed).toEqual([
      "https://alpha-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
    ]);
  });

  it("keeps the portal origin when a portal session becomes an oidc session", async () => {
    const portalStartUrl =
      "https://ssoins-example000000000.portal.ap-northeast-1.app.aws/start";
    const portal = {
      ...alpha(),
      awsDeployment: {
        kind: "identity-center",
        startUrl: portalStartUrl,
        oidcRegion: "ap-northeast-1",
        method: "portal-session",
      } as AwsCredentialDeployment,
    } as Extract<ProviderEntry, { kind: "s3" }>;
    const { removed } = ledgerChrome([
      ...GRANTED,
      "https://ssoins-example000000000.portal.ap-northeast-1.app.aws/*",
    ]);
    offlineFetch();
    const { controller } = await readyController([portal]);

    await controller.saveSettings(
      settingsOf([
        {
          ...portal,
          awsDeployment: {
            kind: "identity-center",
            startUrl: portalStartUrl,
            oidcRegion: "ap-northeast-1",
          },
        },
      ]),
    );

    expect(removed).toEqual([
      "https://ssoins-example000000000.portal.ap-northeast-1.app.aws/*",
    ]);
  });

  it("returns nothing when the settings write fails", async () => {
    const { removed } = ledgerChrome(GRANTED);
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()], true);

    await expect(controller.saveSettings(settingsOf([beta()]))).rejects.toThrow(
      "write failed",
    );
    expect(removed).toEqual([]);
  });

  it("returns nothing when settings are only loaded at initialization", async () => {
    const { removed } = ledgerChrome(GRANTED);
    offlineFetch();
    const harness = controllerWith(settingsOf([beta()]), new MemoryArea());

    await harness.controller.initialize();

    expect(removed).toEqual([]);
  });

  it("saves when the chrome stub has no permissions removal and reads no origins", async () => {
    chromeStub();
    offlineFetch();
    const { controller, getStored } = await readyController([alpha(), beta()]);

    await expect(
      controller.saveSettings(settingsOf([beta()])),
    ).resolves.toBeUndefined();
    expect(getStored().providers).toEqual([beta()]);
  });

  it("saves when reading the granted origins fails", async () => {
    const { removed } = ledgerChrome(GRANTED, true);
    offlineFetch();
    const { controller } = await readyController([alpha(), beta()]);

    await expect(
      controller.saveSettings(settingsOf([beta()])),
    ).resolves.toBeUndefined();
    expect(removed).toEqual([]);
  });
});
