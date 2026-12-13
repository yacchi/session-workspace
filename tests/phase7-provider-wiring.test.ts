import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { AwsCredentialDeployment } from "../src/domain/identity-center-authorization";
import {
  deriveProviderAuthState,
  type ProviderAuthRuntime,
  sanitizeProviderFailureCode,
} from "../src/domain/configuration-provider";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import { defaultProviderIntegrationSettings } from "../src/domain/provider-integration";
import type { S3ProviderSettings } from "../src/domain/s3-configuration";
import {
  identityCenterPermissionOrigins,
  requestExactS3ProviderPermissions,
  requiredProviderOriginsForDeployment,
  type OptionalHostPermissionGateway,
} from "../src/application/s3-host-permission";
import {
  validateProviderAuthSummary,
  validateProviderIntegrationRequest,
  validateProviderIntegrationResponse,
} from "../src/shared/provider-integration-messages";
import {
  validateProviderExtensionAction,
  type TrustedProviderExtensionAction,
} from "../src/shared/provider-messages";

const now = 1_753_574_400_000;

const s3Settings = (): S3ProviderSettings => ({
  schemaVersion: 1,
  providerId: "s3-config",
  region: "ap-northeast-1",
  bucket: "sanitized-config-bucket",
  key: "workspace/config.ini",
  expectedETag: null,
  expectedVersionId: null,
  expectedSchema: null,
});

const identityCenterDeployment = (): AwsCredentialDeployment => ({
  kind: "identity-center",
  startUrl: "https://sanitized.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
});

const authRuntime = (expiresAt: number): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "s3-config",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now - 60_000,
  expiresAt,
});

const trustedConnect = (): TrustedProviderExtensionAction => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "test-extension" } },
  });
  const action = validateProviderExtensionAction(
    {
      protocolVersion: 1,
      requestId: "connect-identity-center-1",
      type: "CONNECT_CONFIGURATION_PROVIDER",
      payload: { providerId: "s3-config" },
    },
    {
      id: "test-extension",
      url: "chrome-extension://test-extension/popup.html",
    },
  );
  if (!action) throw new Error("Trusted action unavailable");
  return action;
};

const permissions = (
  granted = true,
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

describe("Phase 7 Identity Center host permissions", () => {
  it("adds only the exact OIDC and SSO portal origins for the configured region", () => {
    expect(identityCenterPermissionOrigins(identityCenterDeployment())).toEqual(
      [
        "https://oidc.ap-northeast-1.amazonaws.com/*",
        "https://portal.sso.ap-northeast-1.amazonaws.com/*",
        "https://sts.ap-northeast-1.amazonaws.com/*",
        "https://sts.amazonaws.com/*",
        "http://127.0.0.1/*",
      ],
    );
    expect(
      requiredProviderOriginsForDeployment(
        s3Settings(),
        identityCenterDeployment(),
      ),
    ).toEqual([
      "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
      "https://oidc.ap-northeast-1.amazonaws.com/*",
      "https://portal.sso.ap-northeast-1.amazonaws.com/*",
      "https://sts.ap-northeast-1.amazonaws.com/*",
      "https://sts.amazonaws.com/*",
      "http://127.0.0.1/*",
    ]);
    for (const deployment of [
      null,
      undefined,
      { ...identityCenterDeployment(), oidcRegion: "not a region" },
      { ...identityCenterDeployment(), extra: true },
    ])
      expect(
        identityCenterPermissionOrigins(
          deployment as AwsCredentialDeployment | null,
        ),
      ).toEqual([]);
    expect(requiredProviderOriginsForDeployment(s3Settings())).toEqual([
      "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
    ]);
  });

  it("requests the missing Identity Center origins from a trusted connect gesture", async () => {
    const gateway = permissions(false);
    await expect(
      requestExactS3ProviderPermissions(
        s3Settings(),
        trustedConnect(),
        true,
        gateway,
        identityCenterDeployment(),
      ),
    ).resolves.toEqual({ ok: false, code: "PERMISSION_DENIED" });
    expect(gateway.requested).toEqual([
      [
        "https://sanitized-config-bucket.s3.ap-northeast-1.amazonaws.com/*",
        "https://oidc.ap-northeast-1.amazonaws.com/*",
        "https://portal.sso.ap-northeast-1.amazonaws.com/*",
        "https://sts.ap-northeast-1.amazonaws.com/*",
        "https://sts.amazonaws.com/*",
        "http://127.0.0.1/*",
      ],
    ]);
    const granted = permissions();
    await expect(
      requestExactS3ProviderPermissions(
        s3Settings(),
        trustedConnect(),
        true,
        granted,
        identityCenterDeployment(),
      ),
    ).resolves.toEqual({
      ok: true,
      origins: requiredProviderOriginsForDeployment(
        s3Settings(),
        identityCenterDeployment(),
      ),
    });
    expect(granted.requested).toEqual([]);
  });

  it("keeps the manifest optional pattern sufficient for both Identity Center hosts", () => {
    const manifest = JSON.parse(
      readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"),
    ) as { optional_host_permissions: string[] };
    const pattern =
      /^(?:https:\/\/[a-z0-9.-]+\.amazonaws\.com|http:\/\/127\.0\.0\.1)\/\*$/;
    for (const origin of identityCenterPermissionOrigins(
      identityCenterDeployment(),
    ))
      expect(pattern.test(origin)).toBe(true);
    expect(manifest.optional_host_permissions).toContain(
      "https://*.amazonaws.com/*",
    );
  });
});

describe("Phase 7 provider auth state derivation", () => {
  it("separates never-connected, connected, and expired at the expiry boundary", () => {
    expect(deriveProviderAuthState(null, now, "s3-config")).toBe(
      "not-connected",
    );
    expect(
      deriveProviderAuthState(authRuntime(now + 1), now, "s3-config"),
    ).toBe("connected");
    expect(deriveProviderAuthState(authRuntime(now), now, "s3-config")).toBe(
      "expired",
    );
    expect(
      deriveProviderAuthState(authRuntime(now - 1), now, "s3-config"),
    ).toBe("expired");
  });

  it("treats runtimes of other providers and malformed runtimes as never connected", () => {
    expect(
      deriveProviderAuthState(
        { ...authRuntime(now + 60_000), providerId: "loopback-config" },
        now,
        "s3-config",
      ),
    ).toBe("not-connected");
    for (const invalid of [
      undefined,
      {},
      { ...authRuntime(now + 60_000), extra: true },
      { ...authRuntime(now + 60_000), expiresAt: -1 },
    ])
      expect(deriveProviderAuthState(invalid, now, "s3-config")).toBe(
        "not-connected",
      );
    expect(deriveProviderAuthState(authRuntime(now + 1), 0, "s3-config")).toBe(
      "not-connected",
    );
    expect(deriveProviderAuthState(authRuntime(now + 1), now)).toBe(
      "connected",
    );
  });

  it("accepts a secret-free portal session record until its end", () => {
    const portalRuntime = (expiresAt: number): ProviderAuthRuntime => ({
      ...authRuntime(expiresAt),
      opaqueToken: null,
      proofKey: null,
      authorizationState: null,
    });
    expect(
      deriveProviderAuthState(portalRuntime(now + 60_000), now, "s3-config"),
    ).toBe("connected");
    expect(deriveProviderAuthState(portalRuntime(now), now, "s3-config")).toBe(
      "expired",
    );
  });

  it.each([
    "PORTAL_SIGN_IN_TIMEOUT",
    "PORTAL_WINDOW_REFUSED",
    "PORTAL_API_BROKEN",
  ])("passes the portal failure code %s through", (code) => {
    expect(sanitizeProviderFailureCode(code)).toBe(code);
  });

  it("maps an unknown failure code to PROVIDER_FAILED", () => {
    expect(sanitizeProviderFailureCode("NOT_A_FAILURE_CODE")).toBe(
      "PROVIDER_FAILED",
    );
  });
});

describe("Phase 7 diagnostics and auth summary messages", () => {
  const diagnosticsRequest = (type: string) => ({
    protocolVersion: 1,
    requestId: "provider-diagnostics-1",
    type,
    payload: {},
  });

  it("accepts only empty-payload diagnostics requests", () => {
    for (const type of [
      "GET_PROVIDER_DIAGNOSTICS",
      "CLEAR_PROVIDER_DIAGNOSTICS",
    ]) {
      expect(
        validateProviderIntegrationRequest(diagnosticsRequest(type)),
      ).toEqual(diagnosticsRequest(type));
      for (const malformed of [
        { ...diagnosticsRequest(type), payload: { providerId: "s3-config" } },
        { ...diagnosticsRequest(type), payload: [] },
        { ...diagnosticsRequest(type), payload: null },
        { ...diagnosticsRequest(type), extra: true },
        { ...diagnosticsRequest(type), protocolVersion: 2 },
        { ...diagnosticsRequest(type), requestId: "x".repeat(101) },
        { ...diagnosticsRequest(type), requestId: "bad id" },
      ])
        expect(validateProviderIntegrationRequest(malformed)).toBeNull();
    }
    expect(
      validateProviderIntegrationRequest(
        diagnosticsRequest("CLEAR_PROVIDER_STATUS"),
      ),
    ).toBeNull();
  });

  it("validates the diagnostics ring and auth summary carried on a response", () => {
    const event: ProviderDiagnosticEvent = {
      at: now,
      providerId: "s3-config",
      area: "auth",
      level: "error",
      code: "AUTH_FAILED",
      detail: "attempt=2 endpoint=oidc:createToken",
    };
    const response = {
      protocolVersion: 1,
      requestId: "provider-diagnostics-1",
      ok: true,
      code: null,
      status: null,
      settings: defaultProviderIntegrationSettings(),
      auth: null,
      diagnostics: [event],
    };
    expect(
      validateProviderIntegrationResponse(response, response.requestId),
    ).toEqual(response);
    for (const diagnostics of [
      [{ ...event, level: "debug" }],
      [{ ...event, providerId: "S3-Config" }],
      [{ ...event, code: "lowercase" }],
      [{ ...event, at: 0 }],
      [{ ...event, detail: "x".repeat(201) }],
      [{ ...event, extra: true }],
      Array.from({ length: 51 }, () => event),
      "not-an-array",
    ])
      expect(
        validateProviderIntegrationResponse(
          { ...response, diagnostics },
          response.requestId,
        ),
      ).toBeNull();
    expect(
      validateProviderIntegrationResponse(
        { ...response, diagnostics: undefined },
        response.requestId,
      ),
    ).not.toBeNull();
  });

  it("bounds the awaiting-approval summary the popup renders", () => {
    const summary = {
      schemaVersion: 1,
      providerId: "s3-config",
      method: "identity-center",
      phase: "awaiting-approval",
      approval: {
        deadline: now + 600_000,
      },
      authState: "not-connected",
      expiresAt: null,
      failureCode: null,
    };
    expect(validateProviderAuthSummary(summary)).toBe(true);
    for (const invalid of [
      { ...summary, approval: null },
      { ...summary, authState: "pending" },
      { ...summary, method: "saml" },
      { ...summary, phase: "polling" },
      { ...summary, failureCode: "lower_case" },
      { ...summary, expiresAt: 0 },
      { ...summary, extra: true },
      {
        ...summary,
        approval: {
          ...summary.approval,
          authorizeUrl: "https://oidc.ap-northeast-1.amazonaws.com/authorize",
        },
      },
      {
        ...summary,
        approval: { ...summary.approval, state: "example-state" },
      },
      {
        ...summary,
        approval: { ...summary.approval, deadline: -1 },
      },
      { ...summary, approval: {} },
    ])
      expect(validateProviderAuthSummary(invalid)).toBe(false);
    expect(
      validateProviderAuthSummary({
        ...summary,
        phase: "success",
        approval: null,
        authState: "connected",
        expiresAt: now + 3_600_000,
      }),
    ).toBe(true);
  });

  it("keeps the saved Identity Center deployment inside the settings message", () => {
    const settings = {
      ...defaultProviderIntegrationSettings(),
      providers: [
        {
          id: "s3-config",
          name: "sanitized-config-bucket/workspace/config.ini",
          kind: "s3" as const,
          enabled: true,
          sources: ["s3" as const],
          region: "ap-northeast-1",
          bucket: "sanitized-config-bucket",
          key: "workspace/config.ini",
          awsDeployment: identityCenterDeployment(),
          fetchIdentity: {
            kind: "assignment" as const,
            accountId: "000000000000",
            roleName: "SanitizedRole",
          },
          derivedFrom: null,
        },
      ],
    };
    const request = {
      protocolVersion: 1,
      requestId: "save-provider-1",
      type: "SAVE_PROVIDER_SETTINGS",
      payload: { settings },
    };
    expect(validateProviderIntegrationRequest(request)).toEqual(request);
    for (const awsDeployment of [
      { ...identityCenterDeployment(), accountId: "00000000000" },
      { ...identityCenterDeployment(), oidcRegion: "AP-NORTHEAST-1" },
      { ...identityCenterDeployment(), startUrl: "http://start.example.test/" },
      { ...identityCenterDeployment(), roleName: "role name" },
      { ...identityCenterDeployment(), clientId: "extra" },
    ])
      expect(
        validateProviderIntegrationRequest({
          ...request,
          payload: {
            settings: {
              ...settings,
              providers: [{ ...settings.providers[0], awsDeployment }],
            },
          },
        }),
      ).toBeNull();
  });
});

describe("Phase 7 background and popup wiring", () => {
  it("routes Identity Center deployments to the authorization provider and closes the approval window", () => {
    const controller = readFileSync(
      new URL(
        "../src/background/provider-runtime-controller.ts",
        import.meta.url,
      ),
      "utf8",
    );
    expect(controller).toContain("new IdentityCenterAuthorizationProvider(");
    expect(controller).toContain("new FetchIdentityCenterProtocolTransport()");
    expect(controller).toContain("this.approvalBrowser.closeApproval()");
    expect(controller).toContain("chrome.windows.remove(windowId)");
    // The approval surface is the AWS page in its own window; no tab is
    // created or torn down for it any more.
    expect(controller).not.toContain("chrome.tabs.");
  });

  it("renders provider diagnostics without dynamic innerHTML", () => {
    const panel = readFileSync(
      new URL("../src/application/provider-status-panel.ts", import.meta.url),
      "utf8",
    );
    const copy = readFileSync(
      new URL("../src/application/provider-ui.ts", import.meta.url),
      "utf8",
    );
    const popup = readFileSync(
      new URL("../src/popup.ts", import.meta.url),
      "utf8",
    );
    const options = readFileSync(
      new URL("../src/options.ts", import.meta.url),
      "utf8",
    );
    expect(panel).toContain('"GET_PROVIDER_DIAGNOSTICS"');
    expect(panel).toContain('"CLEAR_PROVIDER_DIAGNOSTICS"');
    expect(panel).toContain("provider-diagnostics");
    // The diagnostics log belongs to the options page now; the popup keeps
    // only the status line and the one-click actions.
    expect(options).toContain("createProviderDiagnosticsSection(");
    expect(popup).not.toContain("includeDiagnostics");
    expect(popup).not.toContain("createProviderDiagnosticsSection");
    for (const source of [panel, copy, popup, options])
      expect(source).not.toMatch(/innerHTML/);
  });
});
