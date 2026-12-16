import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import {
  copyProvidersAsIni,
  type ClipboardWrite,
} from "../src/application/ini-copy-view";
import { providerCopy } from "../src/application/provider-ui";
import type { SignedInUser } from "../src/domain/identity-center-authorization";
import { parseIni } from "../src/domain/ini";
import { providerIniExport } from "../src/domain/provider-ini-export";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const findByClass = (element: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of element.children) {
    if (child.className.split(/\s+/).includes(name)) found.push(child);
    found.push(...findByClass(child, name));
  }
  return found;
};

const rowsOf = (element: FakeElement): FakeElement[] =>
  findById(element, "provider-list-entries")?.children ?? [];

const detailsIn = (row: FakeElement): FakeElement =>
  findByClass(row, "provider-row-details")[0];

const textOf = (node: FakeElement): string =>
  (node.textContent ?? "") + node.children.map(textOf).join("");

const allText = (node: FakeElement): string[] => [
  textOf(node),
  ...node.children.flatMap((child) => allText(child)),
];

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const s3Entry = (
  method: "oidc" | "portal-session" = "oidc",
): ProviderEntry => ({
  id: "s3-abcd",
  name: "corp",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment:
    method === "portal-session"
      ? {
          kind: "identity-center",
          startUrl: "https://ssoins-example000000000.portal.us-east-1.app.aws",
          oidcRegion: "us-east-1",
          method: "portal-session",
        }
      : {
          kind: "identity-center",
          startUrl: "https://example.awsapps.com/start",
          oidcRegion: "ap-northeast-1",
        },
  fetchIdentity: null,
  derivedFrom: "corp",
});

const loopbackEntry: ProviderEntry = {
  id: "loopback-1",
  name: "local",
  kind: "loopback",
  enabled: true,
  sources: ["loopback"],
  endpoint: "http://127.0.0.1:8123/config",
} as unknown as ProviderEntry;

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

const fullUser: SignedInUser = {
  email: "user@example.com",
  name: "Example User",
  identityStoreUserId: null,
  subject: "user01",
  awsAccessAttributes: { costCenter: "1234" },
};

const emptyUser: SignedInUser = {
  email: null,
  name: "Example User",
  identityStoreUserId: null,
};

const openDetails = (
  entry: ProviderEntry,
  auths: ReturnType<typeof auth>[],
  writeClipboard?: ClipboardWrite,
  manual?: string,
): FakeElement => {
  const list = createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...(writeClipboard ? { writeClipboard } : {}),
  });
  const element = asFake(list.element);
  if (manual !== undefined) list.setManualConfiguration(parseIni(manual));
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers: [entry],
  });
  list.setAuths(auths);
  detailsIn(rowsOf(element)[0]).dispatch("click");
  return element;
};

describe("the S3 key variables of a connected S3 provider", () => {
  beforeEach(() => installFakeDocument());
  afterEach(() => removeFakeDocument());

  it.each(["oidc", "portal-session"] as const)(
    "lists the values the key would take, in order, for %s",
    (method) => {
      const element = openDetails(s3Entry(method), [auth("s3-abcd", fullUser)]);
      const list = findById(element, "provider-details-key-variables");
      expect(list).not.toBeNull();
      const items = list?.children.map(textOf) ?? [];
      expect(items).toEqual([
        "{sso_user_name}: user01",
        "{sso_email}: user@example.com",
        "{sso_attr:costCenter}: 1234",
      ]);
      expect(allText(element)).toContain(providerCopy("en").keyVariables);
      expect(allText(element)).toContain(providerCopy("en").keyVariablesHelp);
    },
  );

  it("shows nothing when the signed-in user has no value to offer", () => {
    const element = openDetails(s3Entry(), [auth("s3-abcd", emptyUser)]);
    expect(findById(element, "provider-details-key-variables")).toBeNull();
    expect(allText(element)).not.toContain(providerCopy("en").keyVariables);
  });

  it.each([
    ["an expired session", auth("s3-abcd", fullUser, "expired")],
    ["no signed-in user", auth("s3-abcd", null)],
    ["an absent signed-in user", auth("s3-abcd", undefined)],
  ])("shows nothing for %s", (_, state) => {
    const element = openDetails(s3Entry(), [state]);
    expect(findById(element, "provider-details-key-variables")).toBeNull();
    expect(allText(element)).not.toContain(providerCopy("en").keyVariables);
  });

  it("shows nothing for a loopback provider", () => {
    const element = openDetails(loopbackEntry, [
      auth("loopback-1", fullUser, "connected", null),
    ]);
    expect(findById(element, "provider-details-key-variables")).toBeNull();
    expect(allText(element)).not.toContain(providerCopy("en").keyVariables);
  });
});

describe("the resolved S3 key in an S3 provider's details", () => {
  beforeEach(() => installFakeDocument());
  afterEach(() => removeFakeDocument());

  const withKey = (key: string): ProviderEntry => {
    const entry = s3Entry();
    if (entry.kind !== "s3") throw new Error("not an S3 entry");
    return { ...entry, bucket: "example-bucket", key };
  };
  const rowText = (element: ReturnType<typeof openDetails>): string | null => {
    const row = findById(element, "provider-details-resolved-key");
    return row === null ? null : textOf(row);
  };

  it("shows the key with the signed-in values filled in", () => {
    const element = openDetails(withKey("users/{sso_user_name}/roles.ini"), [
      auth("s3-abcd", fullUser),
    ]);
    expect(rowText(element)).toContain(
      "s3://example-bucket/users/user01/roles.ini",
    );
  });

  it("says it cannot fill the key before a connection gives the values", () => {
    const element = openDetails(withKey("users/{sso_user_name}/roles.ini"), [
      auth("s3-abcd", null),
    ]);
    expect(rowText(element)).toContain(
      providerCopy("en").resolvedKeyUnavailable,
    );
    expect(rowText(element)).not.toContain("s3://");
  });

  it("does not add the row when the key has no variables", () => {
    const element = openDetails(withKey("roles.ini"), [
      auth("s3-abcd", fullUser),
    ]);
    expect(rowText(element)).toBeNull();
  });
});

describe("copying an S3 provider as INI from its details", () => {
  beforeEach(() => installFakeDocument());
  afterEach(() => removeFakeDocument());

  it("offers the button on an S3 provider, with its label and accessible name", () => {
    const element = openDetails(s3Entry(), []);
    const button = findById(element, "provider-details-copy-ini");
    expect(button?.hidden).toBe(false);
    expect(button?.textContent).toBe(providerCopy("en").copyAsIni);
    expect(button?.getAttribute("aria-label")).toBe(
      `${providerCopy("en").copyAsIni}: corp`,
    );
  });

  it("does not offer the button on a loopback provider", () => {
    const element = openDetails(loopbackEntry, []);
    expect(findById(element, "provider-details-copy-ini")?.hidden).toBe(true);
  });

  it("writes the INI text and reports the outcome on the row", async () => {
    const write = vi.fn<ClipboardWrite>(async () => {});
    const element = openDetails(s3Entry(), [], write);
    findById(element, "provider-details-copy-ini")?.dispatch("click");
    await settled();
    const outcome = await copyProvidersAsIni({
      entries: [s3Entry()],
      manual: null,
      copy: providerCopy("en"),
      write: async () => {},
    });
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenCalledWith(
      providerIniExport([s3Entry()], null).text,
    );
    const line = findByClass(rowsOf(element)[0], "provider-row-status")[0];
    expect(line.textContent).toBe(outcome.text);
    expect(line.getAttribute("role")).toBe(outcome.alert ? "alert" : "status");
  });

  it("writes the text of the manual configuration's session", async () => {
    const manual =
      "[sso-session example]\n" +
      "sso_start_url = https://example.awsapps.com/start\n" +
      "sso_region = us-east-1\n" +
      "\n" +
      "[profile example-profile]\n" +
      "sso_session = example\n";
    const write = vi.fn<ClipboardWrite>(async () => {});
    const element = openDetails(s3Entry(), [], write, manual);
    findById(element, "provider-details-copy-ini")?.dispatch("click");
    await settled();
    expect(write).toHaveBeenCalledWith(
      providerIniExport([s3Entry()], parseIni(manual)).text,
    );
  });

  it("reports a rejected clipboard write as an alert", async () => {
    const write = vi.fn<ClipboardWrite>(async () => {
      throw new Error("denied");
    });
    const element = openDetails(s3Entry(), [], write);
    findById(element, "provider-details-copy-ini")?.dispatch("click");
    await settled();
    const line = findByClass(rowsOf(element)[0], "provider-row-status")[0];
    expect(line.textContent).toBe(providerCopy("en").iniCopyFailed);
    expect(line.getAttribute("role")).toBe("alert");
  });
});
