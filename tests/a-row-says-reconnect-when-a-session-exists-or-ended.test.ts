import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const entry = (enabled = true): ProviderEntry => ({
  id: "s3-abcd",
  name: "corp",
  kind: "s3",
  enabled,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: null,
  derivedFrom: "corp",
});

const findByClass = (
  element: FakeElement,
  className: string,
): FakeElement[] => {
  const found: FakeElement[] = [];
  if (element.className?.split(/\s+/).includes(className)) found.push(element);
  for (const child of element.children) {
    found.push(...findByClass(child, className));
  }
  return found;
};

const auth = (authState: "connected" | "expired", originsGranted = true) => ({
  schemaVersion: 1 as const,
  method: "identity-center" as const,
  providerId: "s3-abcd",
  authState,
  expiresAt: authState === "connected" ? Date.now() + 60_000 : null,
  phase: null,
  failureCode: null,
  approval: null,
  originsGranted,
});

const settings = (enabled = true) => ({
  ...defaultProviderIntegrationSettings(),
  providers: [entry(enabled)],
});

describe("a provider action names the repair it performs", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  it("says Connect for an enabled provider with no session", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    list.setSettings(settings());

    const button = findByClass(
      list.element as unknown as FakeElement,
      "provider-row-connect",
    )[0];
    expect(button?.textContent).toBe("Connect");
    expect(button?.dataset.rowState).toBe("not-connected");
  });

  it.each([
    ["connected", true, "connected"],
    ["expired", true, "expired"],
    ["connected", false, "unreachable"],
  ] as const)(
    "says Reconnect for %s with originsGranted=%s and rowState %s",
    (authState, originsGranted, rowState) => {
      const list = createProviderListSection({
        locale: "en",
        onSave: async () => null,
      });
      list.setSettings(settings());
      list.setAuths([auth(authState, originsGranted)]);

      const button = findByClass(
        list.element as unknown as FakeElement,
        "provider-row-connect",
      )[0];
      expect(button?.textContent).toBe("Reconnect");
      expect(button?.dataset.rowState).toBe(rowState);
      expect(button?.getAttribute("aria-label")).toBe("Reconnect: corp");
    },
  );

  it("uses the Japanese reconnect copy for an expired session", () => {
    const list = createProviderListSection({
      locale: "ja",
      onSave: async () => null,
    });
    list.setSettings(settings());
    list.setAuths([auth("expired")]);

    const button = findByClass(
      list.element as unknown as FakeElement,
      "provider-row-connect",
    )[0];
    expect(button?.textContent).toBe(providerCopy("ja").reconnect);
  });

  it("keeps Turn on for a disabled provider", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    list.setSettings(settings(false));

    const button = findByClass(
      list.element as unknown as FakeElement,
      "provider-row-enable",
    )[0];
    expect(button?.textContent).toBe("Turn on");
  });
});
