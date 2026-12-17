import { afterEach, describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { ProviderAuthRuntime } from "../src/domain/configuration-provider";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { ProviderBootstrapSettings } from "../src/domain/configuration-provider";

const now = 1_753_574_400_000;

const deployment = (
  overrides: Partial<AwsCredentialDeployment> = {},
): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: "https://example.awsapps.com/start",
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
  bucket: "example-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment(),
  fetchIdentity: {
    kind: "assignment",
    accountId: "210987654321",
    roleName: "ReadOnly",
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
  bucket: "example-config-bucket",
  key: "workspace/config.json",
  awsDeployment: deployment({
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  }),
  fetchIdentity: {
    kind: "assignment",
    accountId: "210987654321",
    roleName: "ReadOnly",
  },
  derivedFrom: null,
});

const linkedAlpha = (
  sessionTags?: string[],
): Extract<ProviderEntry, { kind: "s3" }> => ({
  ...alpha(),
  derivedFrom: "alpha-session",
  ...(sessionTags === undefined ? {} : { sessionTags }),
});

const settingsWith = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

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

const offlineFetch = (): void => {
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async () => {
      throw new Error("network disabled in tests");
    },
  });
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

const controllerFor = (settings: ProviderIntegrationSettings) => {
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
  const counter = { reapplies: 0 };
  const script: ProviderSourceScriptGateway = {
    async compose() {
      return { ok: true, rawIni: "[profile alpha]" };
    },
    async resolveStored() {
      counter.reapplies += 1;
      return { ok: true, rawIni: "[profile alpha]" };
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
  return { controller, counter };
};

const saveAfterInitialize = async (
  initial: ProviderIntegrationSettings,
  next: ProviderIntegrationSettings,
): Promise<number> => {
  chromeStub();
  offlineFetch();
  const fixture = controllerFor(initial);
  await fixture.controller.initialize();
  fixture.counter.reapplies = 0;
  await fixture.controller.saveSettings(next);
  return fixture.counter.reapplies;
};

describe("provider tags reapply the stored script", () => {
  it("re-runs once when session tags are added to an enabled provider", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([linkedAlpha(), beta()]),
        settingsWith([linkedAlpha(["prod"]), beta()]),
      ),
    ).toBe(1);
  });

  it("re-runs once when the session tags change or are reordered", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([linkedAlpha(["prod"]), beta()]),
        settingsWith([linkedAlpha(["prod", "ops"]), beta()]),
      ),
    ).toBe(1);
    expect(
      await saveAfterInitialize(
        settingsWith([linkedAlpha(["a", "b"]), beta()]),
        settingsWith([linkedAlpha(["b", "a"]), beta()]),
      ),
    ).toBe(1);
  });

  it("re-runs once when all session tags are removed, leaving no provider tag", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([linkedAlpha(["prod"]), beta()]),
        settingsWith([linkedAlpha([]), beta()]),
      ),
    ).toBe(1);
  });

  it("does not re-run when only the session tags of a disabled provider change", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([{ ...linkedAlpha(["x"]), enabled: false }, beta()]),
        settingsWith([{ ...linkedAlpha(["y"]), enabled: false }, beta()]),
      ),
    ).toBe(0);
  });

  it("re-runs once when an enabled unlinked provider is renamed", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([alpha(), beta()]),
        settingsWith([{ ...alpha(), name: "Alpha renamed" }, beta()]),
      ),
    ).toBe(1);
  });

  it("does not re-run when a disabled provider is renamed", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([{ ...alpha(), enabled: false }, beta()]),
        settingsWith([
          { ...alpha(), enabled: false, name: "Alpha renamed" },
          beta(),
        ]),
      ),
    ).toBe(0);
  });

  it("re-runs once when a provider is enabled or disabled", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([{ ...alpha(), enabled: false }, beta()]),
        settingsWith([alpha(), beta()]),
      ),
    ).toBe(1);
    expect(
      await saveAfterInitialize(
        settingsWith([alpha(), beta()]),
        settingsWith([{ ...alpha(), enabled: false }, beta()]),
      ),
    ).toBe(1);
  });

  it("does not re-run when the saved settings are unchanged", async () => {
    expect(
      await saveAfterInitialize(
        settingsWith([linkedAlpha(["prod"]), beta()]),
        settingsWith([linkedAlpha(["prod"]), beta()]),
      ),
    ).toBe(0);
  });
});
