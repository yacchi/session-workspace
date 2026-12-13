import { afterEach, describe, expect, it } from "vitest";
import {
  connectPermissionOrigins,
  permissionOriginHosts,
  ensureConnectPermissions,
} from "../src/application/provider-connect-permissions";
import {
  requestAndEnableLoopbackProvider,
  type OptionalLoopbackPermissionGateway,
} from "../src/application/loopback-host-permission";
import { requestExactS3ProviderPermissions } from "../src/application/s3-host-permission";
import type { OptionalHostPermissionGateway } from "../src/application/s3-host-permission";
import type { ProviderSourceScriptGateway } from "../src/application/configuration-provider-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { ProviderRuntimeController } from "../src/background/provider-runtime-controller";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import {
  defaultProviderIntegrationSettings,
  s3SettingsOf,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type {
  ProviderAuthRuntime,
  ProviderBootstrapSettings,
} from "../src/domain/configuration-provider";
import {
  validateProviderExtensionAction,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";

const now = 1_753_574_400_000;

const identityCenterDeployment = (): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: "https://sanitized.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
});

const s3Settings = (
  bucket = "sanitized-config-bucket",
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [
    {
      id: "s3-config",
      name: `${bucket}/workspace/config.ini`,
      kind: "s3",
      sources: ["s3"],
      enabled: true,
      region: "ap-northeast-1",
      bucket,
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

const loopbackSettings = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [
    {
      id: "loopback-config",
      name: "http://127.0.0.1:8765/config",
      kind: "loopback",
      enabled: true,
      endpoint: "http://127.0.0.1:8765/config",
    },
  ],
});

const gateway = (
  granted: boolean,
): OptionalHostPermissionGateway & {
  checked: string[][];
  requested: string[][];
} => ({
  checked: [],
  requested: [],
  async contains(origins: string[]) {
    this.checked.push(origins);
    return granted;
  },
  async request(origins: string[]) {
    this.requested.push(origins);
    return granted;
  },
});

const chromeStub = (granted: boolean) => {
  const requested: string[][] = [];
  const contained: string[][] = [];
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: {
        contains: async ({ origins }: { origins: string[] }) => {
          contained.push(origins);
          return granted;
        },
        request: async ({ origins }: { origins: string[] }) => {
          requested.push(origins);
          return granted;
        },
      },
      tabs: {
        create: async () => ({ id: 1 }),
        remove: async () => undefined,
      },
    },
  });
  return { requested, contained };
};

const trustedConnect = (providerId: string): TrustedProviderExtensionAction => {
  const action = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: "connect-permission-adversarial",
      type: "CONNECT_CONFIGURATION_PROVIDER",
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
        return [];
      },
      async write() {},
      async clear() {},
    },
    () => now,
  );
  return { controller, events };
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

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
  Reflect.deleteProperty(globalThis, "fetch");
});

describe("Phase 7 permission adversarial", () => {
  it("returns an empty origin list for an unlisted provider but the full set for identity-center", () => {
    expect(connectPermissionOrigins(s3Settings(), "s3-elsewhere")).toEqual([]);
    expect(connectPermissionOrigins(s3Settings(), "s3-config")).toEqual([
      "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
      "https://oidc.ap-northeast-1.amazonaws.com/*",
      "https://portal.sso.ap-northeast-1.amazonaws.com/*",
      "https://sts.ap-northeast-1.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
      "http://127.0.0.1/*",
    ]);
  });

  it("keeps bucket names containing dots intact as a single DNS-compatible host", () => {
    const origins = connectPermissionOrigins(
      s3Settings("sanitized.config.bucket"),
      "s3-config",
    );
    expect(origins[0]).toBe(
      "https://sanitized.config.bucket.s3.ap-northeast-1.amazonaws.com/*",
    );
  });

  // The popup helper asks for the whole set and checks nothing first. It used
  // to check, and that is what made Connect impossible: `permissions.request`
  // needs a live user gesture, and awaiting `contains` spends it. Re-requesting
  // a granted origin does not prompt, so there was nothing to save.
  //
  // The BACKGROUND gate is the one that must never request — it has no gesture
  // to spend and no business asking. That is the test below this one.
  it("asks for the whole set without a contains round trip first (popup helper)", async () => {
    const alreadyGranted = gateway(true);
    await ensureConnectPermissions(
      ["https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*"],
      alreadyGranted,
    );
    expect(alreadyGranted.checked).toEqual([]);
    expect(alreadyGranted.requested).toEqual([
      ["https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*"],
    ]);
  });

  it("never calls chrome.permissions.request for an already-granted loopback connect", async () => {
    const { requested, contained } = chromeStub(true);
    offlineFetch();
    const { controller } = controllerWith(loopbackSettings());
    await controller.initialize();
    const result = await controller.connect(trustedConnect("loopback-config"));
    expect(result?.ok).not.toBe(false);
    expect(contained.length).toBeGreaterThan(0);
    // The background gate must be contains-verification only: once the popup
    // has already secured the origin, the service worker must never call
    // chrome.permissions.request itself, since it has no user gesture there.
    expect(requested).toEqual([]);
  });

  it("rejects with ACTION_REJECTED (never PERMISSION_DENIED) and never touches the gateway without a user gesture", async () => {
    chromeStub(true);
    const untouchedS3 = gateway(true);
    const connectAction = trustedConnect("s3-config");
    await expect(
      requestExactS3ProviderPermissions(
        s3SettingsOf(
          s3Settings().providers[0] as Extract<ProviderEntry, { kind: "s3" }>,
        ),
        connectAction,
        false,
        untouchedS3,
        identityCenterDeployment(),
      ),
    ).resolves.toEqual({ ok: false, code: "ACTION_REJECTED" });
    expect(untouchedS3.checked).toEqual([]);
    expect(untouchedS3.requested).toEqual([]);

    const loopbackGateway: OptionalLoopbackPermissionGateway & {
      requested: unknown[];
    } = {
      requested: [],
      async contains() {
        return true;
      },
      async request(grant) {
        this.requested.push(grant);
        return true;
      },
    };
    await expect(
      requestAndEnableLoopbackProvider(
        (
          loopbackSettings().providers[0] as Extract<
            ProviderEntry,
            { kind: "loopback" }
          >
        ).endpoint,
        connectAction,
        false,
        loopbackGateway,
      ),
    ).resolves.toEqual({ ok: false, code: "ACTION_REJECTED" });
    expect(loopbackGateway.requested).toEqual([]);
  });

  it("emits a PERMISSION_DENIED diagnostic in the permission area for a denied loopback connect", async () => {
    chromeStub(false);
    offlineFetch();
    const { controller, events } = controllerWith(loopbackSettings());
    await controller.initialize();
    const result = await controller.connect(trustedConnect("loopback-config"));
    expect(result?.ok).toBe(false);
    expect(events.length).toBeGreaterThan(0);
    for (const event of events) {
      expect(event.area).toBe("permission");
      expect(event.code).toBe("PERMISSION_DENIED");
    }
  });
});

// The strategy that issues a Console session can only act if the runtime hands
// it an Identity Center session to issue from. It is registered beside the
// authorization, from the same provider entry, so "connected" and "can issue"
// are the same fact rather than two that can drift apart.
describe("The Identity Center session an issue is made from", () => {
  it("is offered by the runtime for a configured provider", async () => {
    const { controller } = controllerWith(s3Settings());
    await controller.initialize();

    expect(controller.consoleSessionIssuers()).not.toHaveLength(0);
  });

  it("is absent when no provider is configured", async () => {
    const { controller } = controllerWith(defaultProviderIntegrationSettings());
    await controller.initialize();

    expect(controller.consoleSessionIssuers()).toEqual([]);
  });
});

// A provider that reads only the Identity Center names no object, so it has no
// object origin to ask for. `exactS3PermissionOrigin` of an empty bucket is
// `https://.s3..amazonaws.com/*`, which `chrome.permissions.request` throws on
// — turning Connect into a denial with nothing said about why, and leaving
// that host in the diagnostics as the only trace.
describe("The origins of a provider that names no object", () => {
  const identityCenterOnly = (): ProviderIntegrationSettings => ({
    ...defaultProviderIntegrationSettings(),
    providers: [
      {
        id: "s3-config",
        name: "Example Org",
        kind: "s3",
        sources: ["identity-center"],
        enabled: true,
        region: "",
        bucket: "",
        key: "",
        awsDeployment: identityCenterDeployment(),
        // Nothing here is read with credentials, so there is no identity.
        fetchIdentity: null,
        derivedFrom: null,
      },
    ],
  });

  it("are the Identity Center hosts, and nothing shaped like a bucket", () => {
    const origins = connectPermissionOrigins(identityCenterOnly(), "s3-config");

    expect(origins.length).toBeGreaterThan(0);
    expect(origins.some((origin) => origin.includes(".s3."))).toBe(false);
    expect(permissionOriginHosts(origins)).not.toContain(".s3..amazonaws.com");
  });
});
