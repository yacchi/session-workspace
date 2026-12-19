import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import { parseIni } from "../src/domain/ini";
import type { Locale } from "../src/domain/locale";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const DECLARING = [
  "[sso-session example]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_s3_url = s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini",
  "sws_s3_region = us-east-1",
  "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
  "",
  "[profile default]",
  "sso_session = example",
  "sso_account_id = 210987654321",
  "sso_role_name = ReadOnly",
].join("\n");

const OTHER_IDC = [
  "[sso-session corp]",
  "sso_start_url = https://other.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_sources = identity-center",
  "",
  "[profile corp]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = ReadOnly",
].join("\n");

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const s3Entry = (
  overrides: Partial<S3ProviderEntry> & Pick<S3ProviderEntry, "name">,
): S3ProviderEntry => ({
  id: "s3-entry000",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
  ...overrides,
});

const LINKED_ENTRY = s3Entry({
  id: "s3-linked00",
  name: "Production",
  derivedFrom: "example",
});

const ENTRY = s3Entry({ id: "s3-corp00000", name: "corp" });

const ledger: HostPermissionLedger = {
  granted: async () => [],
  remove: async () => true,
  optionalPatterns: () => [
    "https://*.amazonaws.com/*",
    "http://127.0.0.1/*",
    "https://*.app.aws/*",
  ],
  watch: () => undefined,
};

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findByClass = (element: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of element.children) {
    if (child.className.split(/\s+/).includes(name)) {
      found.push(child);
    }
    found.push(...findByClass(child, name));
  }
  return found;
};

const rowFor = (element: FakeElement, providerId: string): FakeElement => {
  const row = findByClass(element, "provider-card").find(
    (card) => card.dataset.providerId === providerId,
  );
  if (!row) {
    throw new Error(`missing row for ${providerId}`);
  }
  return row;
};

const noticeOf = (row: FakeElement): FakeElement[] =>
  findByClass(row, "provider-ini-notice");

type ProviderList = ReturnType<typeof createProviderListSection>;

interface Harness {
  element: FakeElement;
  list: ProviderList;
}

const harness = (
  providers: ProviderEntry[],
  configuration: string | null,
  locale: Locale = "en",
): Harness => {
  const list = createProviderListSection({
    locale,
    hostPermissions: ledger,
    onSave: async (next) => ({
      ...defaultProviderIntegrationSettings(),
      providers: next,
    }),
  });
  list.setManualConfiguration(
    configuration === null ? null : parseIni(configuration, "tolerant"),
  );
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers,
  });
  return { element: asFake(list.element), list };
};

beforeEach(() => {
  installFakeDocument();
});

afterEach(() => {
  removeFakeDocument();
});

describe("a provider row says why it is not linked", () => {
  it("names the session when the manual configuration has it for another IAM Identity Center", () => {
    const ui = harness([ENTRY], OTHER_IDC);
    const notice = noticeOf(rowFor(ui.element, ENTRY.id));
    expect(notice).toHaveLength(1);
    expect(notice[0]?.textContent).toBe(
      providerCopy("en").iniNoticeOtherIdentityCenter("corp"),
    );
  });

  it("names the declaring session when its name differs from the provider", () => {
    const ui = harness([s3Entry({ name: "Production" })], DECLARING);
    const notice = noticeOf(rowFor(ui.element, "s3-entry000"));
    expect(notice).toHaveLength(1);
    expect(notice[0]?.textContent).toBe(
      providerCopy("en").iniNoticeNameDiffers("example"),
    );
  });

  it("shows no notice on a row that is linked to its session", () => {
    const ui = harness([LINKED_ENTRY], DECLARING);
    expect(noticeOf(rowFor(ui.element, LINKED_ENTRY.id))).toHaveLength(0);
  });

  it("shows no notice when a provider has the same name and IAM Identity Center as its session", () => {
    const ui = harness([s3Entry({ name: "example" })], DECLARING);
    expect(noticeOf(rowFor(ui.element, "s3-entry000"))).toHaveLength(0);
  });

  it("shows no notice when there is no manual configuration", () => {
    const ui = harness([ENTRY], null);
    expect(noticeOf(rowFor(ui.element, ENTRY.id))).toHaveLength(0);
  });

  it("removes the notice once the manual configuration is cleared", () => {
    const ui = harness([ENTRY], OTHER_IDC);
    expect(noticeOf(rowFor(ui.element, ENTRY.id))).toHaveLength(1);
    ui.list.setManualConfiguration(null);
    expect(noticeOf(rowFor(ui.element, ENTRY.id))).toHaveLength(0);
  });

  it("shows no notice on a loopback row", () => {
    const loopback: ProviderEntry = {
      id: "loopback-corp0",
      name: "corp",
      kind: "loopback",
      enabled: true,
      endpoint: "http://127.0.0.1:47123/",
    };
    const ui = harness([loopback], OTHER_IDC);
    expect(noticeOf(rowFor(ui.element, loopback.id))).toHaveLength(0);
  });

  it("shows no notice on a waiting-to-connect row", () => {
    const ui = harness([], DECLARING);
    const pending = findByClass(ui.element, "provider-card").find(
      (card) => card.dataset.pendingSession === "example",
    );
    expect(pending).toBeDefined();
    expect(noticeOf(pending as FakeElement)).toHaveLength(0);
  });

  it("places the notice before the row status line", () => {
    const ui = harness([ENTRY], OTHER_IDC);
    const children = rowFor(ui.element, ENTRY.id).children;
    const classes = children.map((child) => child.className);
    expect(classes.slice(-3)).toEqual([
      "provider-card-facts",
      "provider-ini-notice",
      "provider-row-status",
    ]);
  });

  it("writes the notice in Japanese for a Japanese list", () => {
    const ui = harness([s3Entry({ name: "Production" })], DECLARING, "ja");
    const notice = noticeOf(rowFor(ui.element, "s3-entry000"));
    expect(notice[0]?.textContent).toBe(
      providerCopy("ja").iniNoticeNameDiffers("example"),
    );
  });

  it("switches the notice language when the locale changes", () => {
    const ui = harness([s3Entry({ name: "Production" })], DECLARING);
    ui.list.setLocale("ja");
    const notice = noticeOf(rowFor(ui.element, "s3-entry000"));
    expect(notice[0]?.textContent).toBe(
      providerCopy("ja").iniNoticeNameDiffers("example"),
    );
  });
});
