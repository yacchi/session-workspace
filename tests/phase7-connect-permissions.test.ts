import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it } from "vitest";
import {
  connectPermissionOrigins,
  ensureConnectPermissions,
  permissionOriginHosts,
} from "../src/application/provider-connect-permissions";
import {
  identityCenterPermissionOrigins,
  requiredProviderOriginsForDeployment,
  type OptionalHostPermissionGateway,
} from "../src/application/s3-host-permission";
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
        accountId: "000000000000",
        rolePatterns: ["SanitizedRole"],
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

const expectedS3Origins = [
  "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
  "https://oidc.ap-northeast-1.amazonaws.com/*",
  "https://portal.sso.ap-northeast-1.amazonaws.com/*",
  "https://sts.ap-northeast-1.amazonaws.com/*",
  "https://sts.amazonaws.com/*",
  "http://127.0.0.1/*",
];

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
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: { id: "test-extension" },
      permissions: {
        contains: async ({ origins }: { origins: string[] }) => {
          void origins;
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
  return requested;
};

const trustedConnect = (providerId: string): TrustedProviderExtensionAction => {
  const action = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: "connect-permission-1",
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
  return {
    controller,
    events,
    getRuntime: () => runtime,
    setRuntime: (value: ProviderAuthRuntime | null) => {
      runtime = value;
    },
  };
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

describe("Phase 7 popup-side connect permissions", () => {
  it("derives the full origin set from the saved public settings", () => {
    expect(connectPermissionOrigins(s3Settings(), "s3-config")).toEqual(
      expectedS3Origins,
    );
    expect(connectPermissionOrigins(s3Settings(), "s3-elsewhere")).toEqual([]);
    expect(
      connectPermissionOrigins(loopbackSettings(), "loopback-config"),
    ).toEqual(["http://127.0.0.1:8765/*"]);
    expect(connectPermissionOrigins(s3Settings(), "manual")).toEqual([]);
    expect(connectPermissionOrigins(null, "s3-config")).toEqual([]);
    expect(
      connectPermissionOrigins(
        defaultProviderIntegrationSettings(),
        "s3-config",
      ),
    ).toEqual([]);
  });

  it("reduces origins to bare hosts for diagnostics", () => {
    expect(permissionOriginHosts(expectedS3Origins)).toEqual([
      "sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com",
      "oidc.ap-northeast-1.amazonaws.com",
      "portal.sso.ap-northeast-1.amazonaws.com",
      "sts.ap-northeast-1.amazonaws.com",
      "sts.amazonaws.com",
      "127.0.0.1",
    ]);
    expect(permissionOriginHosts(["not-an-origin", "<all_urls>"])).toEqual([]);
  });

  // It asks for the WHOLE set, every time, and asks nothing first.
  //
  // This used to narrow the set with `permissions.contains` and request only
  // what was missing. Chrome allows `permissions.request` only while a user
  // gesture is active, and the gesture does not survive the `await` on
  // `contains` — so the request threw, the throw was caught as a denial, and
  // Connect did nothing at all. Re-requesting a granted origin is not a second
  // prompt: Chrome answers true without asking.
  it("requests the whole origin set inside the click and reports denial", async () => {
    const denied = gateway(false);
    await expect(
      ensureConnectPermissions(expectedS3Origins, denied),
    ).resolves.toEqual({ ok: false, code: "PERMISSION_DENIED" });
    expect(denied.requested).toEqual([expectedS3Origins]);

    const allGranted = gateway(true);
    await expect(
      ensureConnectPermissions(expectedS3Origins, allGranted),
    ).resolves.toEqual({ ok: true, requested: expectedS3Origins });
    expect(allGranted.requested).toEqual([expectedS3Origins]);

    await expect(ensureConnectPermissions([], gateway(false))).resolves.toEqual(
      {
        ok: true,
        requested: [],
      },
    );
  });

  it("wires the permission request into the Connect click, before the message", () => {
    const panel = readFileSync(
      new URL("../src/application/provider-status-panel.ts", import.meta.url),
      "utf8",
    );
    expect(panel).toMatch(
      /connectPermissionOrigins\(\s*savedProviderSettings\(\),/,
    );
    // The permission prompt is the first thing the connect path does, and the
    // click handler reaches it synchronously through connect(), so the
    // transient user activation still covers chrome.permissions.request.
    // The permission prompt stays the first AWAIT on this path: the guard above
    // it is synchronous, so the transient user activation still covers
    // chrome.permissions.request. It reports rather than returning in silence.
    expect(panel).toMatch(
      /const connect = async \(\): Promise<void> => \{[^;]*?if \(selectedProviderId\(\) === null\) \{[\s\S]*?PROVIDER_NOT_SELECTED[\s\S]*?\}\s*if \(!\(await grantConnectPermissions\(\)\)\) return;/,
    );
    expect(panel).toMatch(
      /connectProvider\.addEventListener\("click",[\s\S]*?await connect\(\);/,
    );
    expect(panel).toContain("failureText(copy(), result.code)");
  });

  it("keeps the permission prompt before the first await of the options save click", () => {
    const section = readFileSync(
      new URL("../src/application/provider-list-section.ts", import.meta.url),
      "utf8",
    );
    const ui = readFileSync(
      new URL("../src/application/provider-ui.ts", import.meta.url),
      "utf8",
    );
    expect(section).toMatch(
      /const planEditor = \(deferS3: boolean\): EditorPlan \| null => \{(?:(?!\bawait\b)[\s\S])*?providerSettingsFitSyncBudget(?:(?!\bawait\b)[\s\S])*?\n {2}\};/,
    );
    expect(section).toMatch(
      /const commitEditor = async \(\): Promise<void> => \{(?:(?!\bawait\b)[\s\S])*?planEditor\(false\)(?:(?!\bawait\b)[\s\S])*?\bawait grantS3Location\(/,
    );
    expect(section).toMatch(
      /const saveAndConnect = \(\): void => \{(?:(?!\bawait\b)[\s\S])*?planEditor\(deferS3\)(?:(?!\bawait\b)[\s\S])*?ensureConnectPermissions\(/,
    );
    expect(section).toContain('saveEntry.addEventListener("click"');
    expect(section).not.toContain("resolveS3BucketRegion");
    expect(ui).not.toContain("resolveS3BucketRegion");
    expect(ui).toContain("chrome.permissions.request(");
    expect(
      readFileSync(
        new URL("../src/background/service-worker.ts", import.meta.url),
        "utf8",
      ),
    ).not.toContain("permissions.request");
  });
});

describe("Phase 7 background permission gate diagnostics", () => {
  it("emits a permission diagnostic per missing host when the gate denies", async () => {
    chromeStub(false);
    offlineFetch();
    const { controller, events } = controllerWith(s3Settings());
    await controller.initialize();
    const result = await controller.connect(trustedConnect("s3-config"));
    expect(result?.ok).toBe(false);
    expect(
      events.map((event) => ({
        at: event.at,
        providerId: event.providerId,
        area: event.area,
        level: event.level,
        code: event.code,
        detail: event.detail,
      })),
    ).toEqual(
      [
        "sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com",
        "oidc.ap-northeast-1.amazonaws.com",
        "portal.sso.ap-northeast-1.amazonaws.com",
        "sts.ap-northeast-1.amazonaws.com",
        "sts.amazonaws.com",
        "127.0.0.1",
      ].map((host) => ({
        at: now,
        providerId: "s3-config",
        area: "permission",
        level: "error",
        code: "PERMISSION_DENIED",
        detail: `host=${host}`,
      })),
    );
  });

  it("verifies without prompting when every origin is already granted", async () => {
    const requested = chromeStub(true);
    offlineFetch();
    const { controller, events } = controllerWith(s3Settings());
    await controller.initialize();
    await controller.connect(trustedConnect("s3-config"));
    expect(requested).toEqual([]);
    expect(events[0]).toMatchObject({
      area: "permission",
      level: "info",
      code: "PERMISSION_VERIFIED",
    });
  });

  it("emits a permission diagnostic for a denied loopback connect", async () => {
    chromeStub(false);
    offlineFetch();
    const { controller, events } = controllerWith(loopbackSettings());
    await controller.initialize();
    const result = await controller.connect(trustedConnect("loopback-config"));
    expect(result?.ok).toBe(false);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      providerId: "loopback-config",
      area: "permission",
      level: "error",
      code: "PERMISSION_DENIED",
      detail: "host=127.0.0.1:8765",
    });
  });
});

describe("Phase 7 auth runtime survives service worker restarts", () => {
  it("initialize preserves a persisted auth runtime", async () => {
    chromeStub(true);
    offlineFetch();
    const fixture = controllerWith(s3Settings());
    const persisted = {
      schemaVersion: 1,
      providerId: "s3-config",
      authorizationState: null,
      opaqueToken: null,
      proofKey: null,
      issuedAt: now,
      expiresAt: now + 3_600_000,
    } as ProviderAuthRuntime;
    fixture.setRuntime(persisted);
    await fixture.controller.initialize();
    expect(fixture.getRuntime()).toBe(persisted);
  });
});

// A CONNECTION MUST ASK FOR EVERY HOST IT WILL TALK TO, in the one click that
// can ask: Chrome grants optional origins only while a user gesture is live,
// and the background handling a message has none. STS was left out while two
// of this connection's own flows assume a role — issuing a session for a
// profile that names `role_arn`, and reading the S3 object as a role reached
// from the sign-in. 実測 2026-08-21: granted false, and the request blocked
// before it left the browser.
describe("The hosts a connection asks for", () => {
  it("includes both STS endpoints, so the fallback has somewhere to fall", () => {
    const origins = identityCenterPermissionOrigins({
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    });

    expect(origins).toContain("https://sts.ap-northeast-1.amazonaws.com/*");
    // The global host is the one a regional outage falls back to. Asking for
    // the regional one alone would leave the fallback blocked, which is not a
    // fallback.
    expect(origins).toContain("https://sts.amazonaws.com/*");
    // Connect must request loopback access so the permanent redirect capture
    // rule can receive the authorization callback.
    expect(origins[origins.length - 1]).toBe("http://127.0.0.1/*");
  });

  it("asks only for the portal origin and the STS endpoints for a portal deployment", () => {
    const origins = identityCenterPermissionOrigins({
      kind: "identity-center",
      startUrl:
        "https://ssoins-example000000000.portal.us-east-1.app.aws/start",
      oidcRegion: "us-east-1",
      method: "portal-session",
    });

    expect(origins).toEqual([
      "https://ssoins-example000000000.portal.us-east-1.app.aws/*",
      "https://sts.us-east-1.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
    ]);
    for (const origin of origins) {
      expect(origin).not.toContain("oidc.");
      expect(origin).not.toContain("portal.sso.");
      expect(origin).not.toContain("127.0.0.1");
      expect(origin).not.toContain("//*");
    }
  });

  it("keeps the OIDC origins for a portal-shaped start URL without the method", () => {
    expect(
      identityCenterPermissionOrigins({
        kind: "identity-center",
        startUrl:
          "https://ssoins-example000000000.portal.us-east-1.app.aws/start",
        oidcRegion: "us-east-1",
      }),
    ).toEqual([
      "https://oidc.us-east-1.amazonaws.com/*",
      "https://portal.sso.us-east-1.amazonaws.com/*",
      "https://sts.us-east-1.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
      "http://127.0.0.1/*",
    ]);
  });

  it("asks for the portal origin, not the OIDC hosts, in the provider's required origins", () => {
    const origins = requiredProviderOriginsForDeployment(
      {
        schemaVersion: 1,
        providerId: "s3-config",
        region: "ap-northeast-1",
        bucket: "sanitized-config-bucket",
        key: "workspace/config.ini",
        expectedETag: null,
        expectedVersionId: null,
        expectedSchema: null,
      },
      {
        kind: "identity-center",
        startUrl:
          "https://ssoins-example000000000.portal.us-east-1.app.aws/start",
        oidcRegion: "us-east-1",
        method: "portal-session",
      },
    );

    expect(origins).toContain(
      "https://ssoins-example000000000.portal.us-east-1.app.aws/*",
    );
    expect(origins).not.toContain("https://oidc.us-east-1.amazonaws.com/*");
    expect(origins).not.toContain(
      "https://portal.sso.us-east-1.amazonaws.com/*",
    );
    expect(origins).not.toContain("http://127.0.0.1/*");
  });

  it("asks for nothing when a portal method is paired with an awsapps.com start URL", () => {
    expect(
      identityCenterPermissionOrigins({
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start",
        oidcRegion: "us-east-1",
        method: "portal-session",
      }),
    ).toEqual([]);
  });
});
