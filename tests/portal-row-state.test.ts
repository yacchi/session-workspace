import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { failureText, providerCopy } from "../src/application/provider-ui";
import type { Locale } from "../src/domain/locale";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type {
  ProviderAuthSummary,
  ProviderRefreshSummary,
} from "../src/shared/provider-integration-messages";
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

const DAY_MS = 86_400_000;

const portal = (): ProviderEntry => ({
  id: "s3-portal0",
  name: "Portal",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "us-east-1",
  bucket: "portal-config-bucket",
  key: "config.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://ssoins-example000000000.portal.us-east-1.app.aws",
    oidcRegion: "us-east-1",
    method: "portal-session",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "210987654321",
    roleName: "ExampleRole",
  },
  derivedFrom: null,
});

const oidc = (): ProviderEntry => ({
  id: "s3-oidc00",
  name: "Oidc",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "us-east-1",
  bucket: "portal-config-bucket",
  key: "config.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "123456789012",
    roleName: "ExampleRole",
  },
  derivedFrom: null,
});

const loopback = (): ProviderEntry => ({
  id: "loopback-b0",
  name: "Loopback",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8765/config",
});

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const authOf = (
  providerId: string,
  overrides: Partial<ProviderAuthSummary> = {},
): ProviderAuthSummary => ({
  schemaVersion: 1,
  providerId,
  method: "identity-center",
  phase: null,
  approval: null,
  authState: "connected",
  expiresAt: null,
  failureCode: null,
  originsGranted: true,
  ...overrides,
});

const refreshOf = (
  providerId: string,
  lastFailureCode: string | null,
): ProviderRefreshSummary => ({
  schemaVersion: 1,
  providerId,
  lastAttemptAt: 1,
  lastOutcome: "failed",
  lastSuccessAt: null,
  lastFailureCode,
});

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
  locale: Locale = "en",
) =>
  createProviderListSection({
    locale,
    onSave: async () => null,
    ...overrides,
  });

const rowOf = (element: FakeElement, providerId: string): FakeElement => {
  const row = findById(element, "provider-list-entries")?.children.find(
    (child) => child.dataset.providerId === providerId,
  );
  if (!row) throw new Error(`no row for ${providerId}`);
  return row;
};

const primaryClasses = (row: FakeElement): string[] =>
  findByClass(row, "provider-row-primary")[0].children.map(
    (child) => child.className,
  );

const switchButtonIn = (row: FakeElement): FakeElement | undefined =>
  findByClass(row, "provider-row-switch-oidc")[0];

const factsOf = (row: FakeElement): Array<{ dt: string; dd: string }> => {
  const children = findByClass(row, "provider-card-facts")[0].children;
  const pairs: Array<{ dt: string; dd: string }> = [];
  for (let index = 0; index < children.length; index += 2)
    pairs.push({
      dt: children[index].textContent ?? "",
      dd: children[index + 1].textContent ?? "",
    });
  return pairs;
};

const termsOf = (row: FakeElement): string[] =>
  factsOf(row).map((fact) => fact.dt);

const statusLineOf = (row: FakeElement): FakeElement =>
  findByClass(row, "provider-row-status")[0];

const flush = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

describe("Portal session rows show the remaining session and the OIDC switch", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("shows the portal session's remaining days when the deadline is in sight", () => {
    const copy = providerCopy("en");
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([
      authOf("s3-portal0", {
        expiresAt: Date.now() + 3 * DAY_MS + 3_600_000,
      }),
    ]);
    const row = rowOf(element, "s3-portal0");

    const remaining = factsOf(row).find(
      (fact) => fact.dt === copy.portalSessionRemaining,
    );
    expect(remaining?.dd).toBe("3 days");
    expect(termsOf(row)).not.toContain(copy.sessionRemaining);

    const jaList = listOf({}, "ja");
    jaList.setSettings(settingsOf([portal()]));
    jaList.setAuths([
      authOf("s3-portal0", {
        expiresAt: Date.now() + 3 * DAY_MS + 3_600_000,
      }),
    ]);
    const jaRow = rowOf(asFake(jaList.element), "s3-portal0");
    expect(factsOf(jaRow).map((fact) => fact.dd)).toContain("3日");
  });

  it("shows no remaining fact for a portal session whose deadline is not in sight", () => {
    const copy = providerCopy("en");
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([
      authOf("s3-portal0", { expiresAt: Date.now() + 40 * DAY_MS }),
    ]);
    const terms = termsOf(rowOf(element, "s3-portal0"));

    expect(terms).not.toContain(copy.portalSessionRemaining);
    expect(terms).not.toContain(copy.sessionRemaining);
  });

  it("shows no remaining fact for a portal entry that is not connected", () => {
    const copy = providerCopy("en");
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([
      authOf("s3-portal0", { authState: "not-connected", expiresAt: null }),
    ]);

    expect(termsOf(rowOf(element, "s3-portal0"))).not.toContain(
      copy.portalSessionRemaining,
    );
  });

  it("shows the remaining time on a connected OIDC row whatever its length", () => {
    const copy = providerCopy("en");
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([oidc()]));
    list.setAuths([
      authOf("s3-oidc00", { expiresAt: Date.now() + 3 * DAY_MS }),
    ]);
    const terms = termsOf(rowOf(element, "s3-oidc00"));

    expect(terms).toContain(copy.sessionRemaining);
    expect(terms).not.toContain(copy.portalSessionRemaining);

    const longList = listOf();
    const longElement = asFake(longList.element);
    longList.setSettings(settingsOf([oidc()]));
    longList.setAuths([
      authOf("s3-oidc00", { expiresAt: Date.now() + 40 * DAY_MS }),
    ]);
    expect(termsOf(rowOf(longElement, "s3-oidc00"))).toContain(
      copy.sessionRemaining,
    );
  });

  it("shows no remaining fact for an OIDC entry that is not connected", () => {
    const copy = providerCopy("en");
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([oidc()]));
    list.setAuths([
      authOf("s3-oidc00", { authState: "not-connected", expiresAt: null }),
    ]);

    expect(termsOf(rowOf(element, "s3-oidc00"))).not.toContain(
      copy.sessionRemaining,
    );
  });

  it("shows the notice and the switch button when the auth failure is PORTAL_API_BROKEN", () => {
    const copy = providerCopy("en");
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([authOf("s3-portal0", { failureCode: "PORTAL_API_BROKEN" })]);
    const row = rowOf(element, "s3-portal0");

    expect(primaryClasses(row)).toEqual([
      "provider-row-connect",
      "provider-row-details",
      "provider-row-switch-oidc",
    ]);
    const button = switchButtonIn(row);
    expect(button?.tagName).toBe("button");
    expect(button?.textContent).toBe(copy.portalSwitchToOidc);
    expect(button?.attributes.get("aria-label")).toBe(
      `${copy.portalSwitchToOidc}: Portal`,
    );

    const notice = findByClass(row, "provider-portal-broken")[0];
    expect(notice?.textContent).toBe(copy.portalBroken);
  });

  it("shows the notice and the switch button when only the refresh failure is PORTAL_API_BROKEN", () => {
    const copy = providerCopy("en");
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([authOf("s3-portal0", { failureCode: null })]);
    list.setRefreshes([refreshOf("s3-portal0", "PORTAL_API_BROKEN")]);
    const row = rowOf(element, "s3-portal0");

    expect(switchButtonIn(row)?.textContent).toBe(copy.portalSwitchToOidc);
    expect(findByClass(row, "provider-portal-broken")[0]?.textContent).toBe(
      copy.portalBroken,
    );
  });

  it.each(["PORTAL_SIGN_IN_TIMEOUT", "TIMEOUT"])(
    "shows neither notice nor button for a portal entry failing with %s",
    (failureCode) => {
      const list = listOf();
      const element = asFake(list.element);
      list.setSettings(settingsOf([portal()]));
      list.setAuths([authOf("s3-portal0", { failureCode })]);
      const row = rowOf(element, "s3-portal0");

      expect(switchButtonIn(row)).toBeUndefined();
      expect(findByClass(row, "provider-portal-broken")).toHaveLength(0);
    },
  );

  it.each([
    ["an OIDC entry", oidc()],
    ["a loopback entry", loopback()],
  ])(
    "shows neither notice nor button for %s with PORTAL_API_BROKEN",
    (_label, entry) => {
      const list = listOf();
      const element = asFake(list.element);
      list.setSettings(settingsOf([entry]));
      list.setAuths([authOf(entry.id, { failureCode: "PORTAL_API_BROKEN" })]);
      const row = rowOf(element, entry.id);

      expect(switchButtonIn(row)).toBeUndefined();
      expect(findByClass(row, "provider-portal-broken")).toHaveLength(0);
    },
  );

  it("switches only the method of the pressed entry, and confirms it", async () => {
    const copy = providerCopy("en");
    const saved: ProviderEntry[][] = [];
    const list = listOf({
      onSave: async (providers) => {
        saved.push(providers);
        return settingsOf(providers);
      },
    });
    const element = asFake(list.element);
    const original = portal();
    list.setSettings(settingsOf([original, oidc()]));
    list.setAuths([authOf("s3-portal0", { failureCode: "PORTAL_API_BROKEN" })]);
    const row = rowOf(element, "s3-portal0");

    switchButtonIn(row)?.dispatch("click");
    await flush();

    expect(saved).toHaveLength(1);
    const [switched, untouched] = saved[0];
    expect(switched).toEqual({
      ...original,
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://ssoins-example000000000.portal.us-east-1.app.aws",
        oidcRegion: "us-east-1",
      },
    });
    if (switched.kind !== "s3") throw new Error("expected an s3 entry");
    expect("method" in switched.awsDeployment).toBe(false);
    expect(untouched).toEqual(oidc());

    const status = statusLineOf(rowOf(element, "s3-portal0"));
    expect(status.textContent).toBe(copy.portalSwitchedToOidc);
    expect(status.attributes.get("role")).toBe("status");
    expect(switchButtonIn(rowOf(element, "s3-portal0"))).toBeUndefined();
  });

  it("does not save anything until the switch button is pressed", async () => {
    let calls = 0;
    const list = listOf({
      onSave: async (providers) => {
        calls += 1;
        return settingsOf(providers);
      },
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([authOf("s3-portal0", { failureCode: "PORTAL_API_BROKEN" })]);
    rowOf(element, "s3-portal0");
    await flush();

    expect(calls).toBe(0);
  });

  it("keeps the broken state and reports the refusal when the save is refused", async () => {
    const copy = providerCopy("en");
    const list = listOf({ onSave: async () => null });
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([authOf("s3-portal0", { failureCode: "PORTAL_API_BROKEN" })]);
    const row = rowOf(element, "s3-portal0");

    switchButtonIn(row)?.dispatch("click");
    await flush();

    const status = statusLineOf(rowOf(element, "s3-portal0"));
    expect(status.textContent).toBe(failureText(copy, "PROVIDER_SAVE_REFUSED"));
    expect(status.attributes.get("role")).toBe("alert");
    const current = rowOf(element, "s3-portal0");
    expect(switchButtonIn(current)).toBeDefined();
    expect(findByClass(current, "provider-portal-broken")[0]?.textContent).toBe(
      copy.portalBroken,
    );
  });

  it("disables the switch button while the list is busy", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([portal()]));
    list.setAuths([authOf("s3-portal0", { failureCode: "PORTAL_API_BROKEN" })]);
    list.setBusy(true);

    expect(switchButtonIn(rowOf(element, "s3-portal0"))?.disabled).toBe(true);
  });
});
