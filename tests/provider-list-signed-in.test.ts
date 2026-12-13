import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import type { SignedInUser } from "../src/domain/identity-center-authorization";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const idc: ProviderEntry = {
  id: "s3-abcd",
  name: "corp",
  kind: "s3",
  enabled: true,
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
};
const loopback: ProviderEntry = {
  id: "loopback-1",
  name: "local",
  kind: "loopback",
  enabled: true,
  sources: ["loopback"],
  endpoint: "http://127.0.0.1:8123/config",
} as unknown as ProviderEntry;

const texts = (element: FakeElement): string[] => [
  element.textContent ?? "",
  ...element.children.flatMap((child) => texts(child)),
];

const auth = (
  providerId: string,
  signedIn: SignedInUser | null | undefined,
  authState: "connected" | "expired" = "connected",
  method: "identity-center" | null = "identity-center",
) => ({
  schemaVersion: 1 as const,
  method,
  providerId,
  authState,
  expiresAt: authState === "connected" ? Date.now() + 60_000 : null,
  phase: null,
  failureCode: null,
  approval: null,
  originsGranted: true,
  ...(signedIn === undefined ? {} : { signedIn }),
});

const render = (
  locale: "en" | "ja",
  providers: ProviderEntry[],
  auths: ReturnType<typeof auth>[],
): string => {
  const list = createProviderListSection({ locale, onSave: async () => null });
  list.setSettings({ ...defaultProviderIntegrationSettings(), providers });
  list.setAuths(auths);
  return texts(list.element as unknown as FakeElement).join("\n");
};

const both: SignedInUser = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: null,
};

describe("the provider list says who is signed in", () => {
  beforeEach(() => installFakeDocument());
  afterEach(() => {
    removeFakeDocument();
    vi.unstubAllGlobals();
  });

  it("shows the name and the email, in each locale's form", () => {
    const en = render("en", [idc], [auth("s3-abcd", both)]);
    expect(en).toContain(providerCopy("en").signedInAs);
    expect(en).toContain("Example User (user@example.com)");
    const ja = render("ja", [idc], [auth("s3-abcd", both)]);
    expect(ja).toContain(providerCopy("ja").signedInAs);
    expect(ja).toContain("Example User（user@example.com）");
  });

  it("shows only the email when there is no name, and only the name when there is no email", () => {
    const onlyEmail = render(
      "en",
      [idc],
      [auth("s3-abcd", { ...both, name: null })],
    );
    expect(onlyEmail).toContain("user@example.com");
    expect(onlyEmail).not.toContain("user@example.com)");
    expect(onlyEmail).not.toContain("Example User");
    const onlyName = render(
      "en",
      [idc],
      [auth("s3-abcd", { ...both, email: null })],
    );
    expect(onlyName).toContain("Example User");
    expect(onlyName).not.toContain("user@example.com");
  });

  it("shows nothing when the identity is absent or the session is not connected", () => {
    const label = providerCopy("en").signedInAs;
    expect(render("en", [idc], [auth("s3-abcd", null)])).not.toContain(label);
    expect(render("en", [idc], [auth("s3-abcd", undefined)])).not.toContain(
      label,
    );
    expect(
      render("en", [idc], [auth("s3-abcd", both, "expired")]),
    ).not.toContain(label);
  });

  it("shows nothing for a provider without an Identity Center connection", () => {
    const shown = render(
      "en",
      [loopback],
      [auth("loopback-1", both, "connected", null)],
    );
    expect(shown).not.toContain(providerCopy("en").signedInAs);
    expect(shown).not.toContain("user@example.com");
  });
});
