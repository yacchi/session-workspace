import { describe, expect, it } from "vitest";
import {
  validateAwsCredentialDeployment,
  type AwsCredentialDeployment,
} from "../src/domain/identity-center-authorization";
import {
  deriveProviderAuthState,
  type ProviderAuthRuntime,
} from "../src/domain/configuration-provider";
import {
  defaultProviderIntegrationSettings,
  validateProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { identityCenterPermissionOrigins } from "../src/application/s3-host-permission";
import { validateProviderIntegrationRequest } from "../src/shared/provider-integration-messages";
import { validateProviderExtensionSender } from "../src/shared/provider-messages";

const now = 1_753_574_400_000;

const validRuntime = (expiresAt: number): ProviderAuthRuntime => ({
  schemaVersion: 1,
  providerId: "s3-config",
  authorizationState: null,
  opaqueToken: null,
  proofKey: null,
  issuedAt: now - 60_000,
  expiresAt,
});

const identityCenterDeployment = (
  overrides: Partial<Record<string, unknown>> = {},
): Record<string, unknown> => ({
  kind: "identity-center",
  startUrl: "https://sanitized.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
  ...overrides,
});

describe("phase7 wire adversarial", () => {
  it("rejects GET_PROVIDER_DIAGNOSTICS carrying extra payload keys", () => {
    const forged = {
      protocolVersion: 1,
      requestId: "diag-1",
      type: "GET_PROVIDER_DIAGNOSTICS",
      payload: { includeSecrets: true },
    };
    expect(validateProviderIntegrationRequest(forged)).toBeNull();
  });

  it("rejects CLEAR_PROVIDER_DIAGNOSTICS carrying extra payload keys", () => {
    const forged = {
      protocolVersion: 1,
      requestId: "diag-2",
      type: "CLEAR_PROVIDER_DIAGNOSTICS",
      payload: { providerId: "s3-config" },
    };
    expect(validateProviderIntegrationRequest(forged)).toBeNull();
  });

  it("rejects a forged sender for provider-integration messages even with a matching extension id", () => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: { runtime: { id: "test-extension" } },
    });
    // A content script reports the HOST page as sender.url — Chrome never
    // lets it claim one of our extension URLs — so the URL is the real gate.
    const contentScriptSender: chrome.runtime.MessageSender = {
      id: "test-extension",
      url: "https://console.aws.amazon.com/console/home",
      tab: { id: 7 } as chrome.tabs.Tab,
    };
    expect(validateProviderExtensionSender(contentScriptSender)).toBe(false);

    const wrongUrlSender: chrome.runtime.MessageSender = {
      id: "test-extension",
      url: "chrome-extension://test-extension/injected.html",
    };
    expect(validateProviderExtensionSender(wrongUrlSender)).toBe(false);

    // The options page (options_ui open_in_tab) lives in a tab; rejecting a
    // tab context broke every message it sent.
    for (const page of ["options.html", "popup.html"])
      expect(
        validateProviderExtensionSender({
          id: "test-extension",
          url: `chrome-extension://test-extension/${page}`,
          tab: { id: 7 } as chrome.tabs.Tab,
        }),
      ).toBe(true);
  });

  it("treats authState as expired exactly at the expiresAt boundary (expiresAt === now)", () => {
    const runtime = validRuntime(now);
    expect(deriveProviderAuthState(runtime, now, "s3-config")).toBe("expired");
    // One millisecond earlier it must still read as connected.
    expect(deriveProviderAuthState(runtime, now - 1, "s3-config")).toBe(
      "connected",
    );
  });

  it("computes no identity-center permission origins for a region string that fails validation", () => {
    const malformedDeployment = identityCenterDeployment({
      oidcRegion: "AP-NORTHEAST-1; DROP TABLE",
    });
    expect(validateAwsCredentialDeployment(malformedDeployment)).toBe(false);
    expect(
      identityCenterPermissionOrigins(
        malformedDeployment as unknown as AwsCredentialDeployment,
      ),
    ).toEqual([]);
  });

  it("computes no identity-center permission origins for an empty region string", () => {
    const malformedDeployment = identityCenterDeployment({ oidcRegion: "" });
    expect(
      identityCenterPermissionOrigins(
        malformedDeployment as unknown as AwsCredentialDeployment,
      ),
    ).toEqual([]);
  });

  it("rejects save-settings payloads carrying an extra key on the identity-center deployment", () => {
    const mixedDeployment = identityCenterDeployment({
      clientId: "arn:aws:signin:::devtools/cross-device",
    });
    expect(validateAwsCredentialDeployment(mixedDeployment)).toBe(false);

    const settings = {
      ...defaultProviderIntegrationSettings(),
      providers: [
        {
          id: "s3-config",
          name: "config",
          kind: "s3" as const,
          enabled: true,
          region: "ap-northeast-1",
          bucket: "sanitized-config-bucket",
          key: "workspace/config.ini",
          awsDeployment: mixedDeployment,
          derivedFrom: null,
        },
      ],
    };
    expect(validateProviderIntegrationSettings(settings)).toBe(false);
  });

  it("rejects an s3 entry whose identity-center deployment is missing", () => {
    const entry = {
      id: "s3-config",
      name: "config",
      kind: "s3" as const,
      enabled: true,
      sources: ["s3" as const],
      region: "ap-northeast-1",
      bucket: "sanitized-config-bucket",
      key: "workspace/config.ini",
      fetchIdentity: {
        kind: "assignment" as const,
        accountId: "000000000000",
        roleName: "SanitizedRole",
      },
      derivedFrom: null,
    };
    expect(
      validateProviderIntegrationSettings({
        ...defaultProviderIntegrationSettings(),
        providers: [entry],
      }),
    ).toBe(false);
    expect(
      validateProviderIntegrationSettings({
        ...defaultProviderIntegrationSettings(),
        providers: [{ ...entry, awsDeployment: identityCenterDeployment() }],
      }),
    ).toBe(true);
  });
});
