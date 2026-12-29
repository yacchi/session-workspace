import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { organizationCopy } from "../src/application/organization-copy";
import { providerCopy } from "../src/application/provider-ui";
import { createOrganizationSetupView } from "../src/application/organization-setup-view";
import {
  planOrganizationSetup,
  planPortalSetup,
  type SetupPorts,
} from "../src/application/organization-setup-flow";
import {
  ChromeStorageManualIniRepository,
  type ManualIniRead,
} from "../src/infrastructure/manual-ini-repository";
import { MAX_SCRIPT_INPUT_BYTES } from "../src/domain/script";
import { portalSessionName } from "../src/domain/portal-tab-session";
import type { OrganizationLocation } from "../src/domain/organization-location";
import type { ProviderConnections } from "../src/application/organization-apply-connect";
import {
  organizationProviderEntry,
  type OrganizationProvider,
} from "../src/domain/organization-document";
import {
  EMPTY_ORGANIZATION_RECORD,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import {
  defaultProviderIntegrationSettings,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { sha256Hex } from "../src/domain/script";
import type { OrganizationResponse } from "../src/shared/organization-messages";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

const review = vi.hoisted(() => ({
  show: vi.fn(),
  clear: vi.fn(),
  setLocale: vi.fn(),
}));

vi.mock("../src/application/organization-review-view", async () => {
  const { FakeElement } = await import("./fake-dom");
  return {
    createOrganizationReviewView: () => ({
      element: new FakeElement("div"),
      ...review,
    }),
  };
});

const copy = organizationCopy("en");
const LOCATION: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};
const FRAGMENT =
  "#v=1&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1&sso_account_id=111122223333&sso_role_name=ConfigReader";

const newSettings = (): ProviderIntegrationSettings => {
  const plan = planOrganizationSetup(
    defaultProviderIntegrationSettings(),
    LOCATION,
  );
  if (plan.kind !== "new") throw new Error("fixture");
  return plan.settings;
};

const existingSettings = (): ProviderIntegrationSettings => {
  const plan = planOrganizationSetup(newSettings(), LOCATION);
  if (plan.kind !== "existing") throw new Error("fixture");
  return plan.settings;
};

const disabledSettings = (): ProviderIntegrationSettings => {
  const settings = existingSettings();
  return {
    ...settings,
    providers: settings.providers.map((entry) => ({
      ...entry,
      enabled: false,
    })),
  };
};

const makePorts = (
  settings: ProviderIntegrationSettings | null = defaultProviderIntegrationSettings(),
) => ({
  readProviders: vi.fn(async () => settings),
  saveProviders: vi.fn(async () => true),
  readConnections: vi.fn(async (): Promise<ProviderConnections | null> => null),
  connect: vi.fn(async () => true),
  requestOrigins: vi.fn<(origins: string[]) => Promise<boolean>>(
    async () => true,
  ),
  send: vi.fn(
    async (): Promise<OrganizationResponse | null> => ({
      protocolVersion: 1,
      requestId: "r",
      ok: true,
      code: null,
    }),
  ),
  readRecord: vi.fn(async () => EMPTY_ORGANIZATION_RECORD),
  watchRecord: vi.fn(),
  installedScriptSha256: vi.fn(async () => "abc" as string | null),
  readManualIni: vi.fn(
    async (): Promise<ManualIniRead> => ({ kind: "absent" }),
  ),
  writeManualIni: vi.fn(async () => true),
  openSetupLink: vi.fn(),
  openOptions: vi.fn(),
  close: vi.fn(),
});

type Ports = ReturnType<typeof makePorts>;

const mount = (ports: Ports, fragment = FRAGMENT) =>
  createOrganizationSetupView({
    locale: "en",
    fragment,
    ports: ports as unknown as SetupPorts,
  });

const byId = (root: FakeElement, id: string): FakeElement | undefined => {
  for (const child of root.children) {
    if (child.id === id) return child;
    const found = byId(child, id);
    if (found) return found;
  }
  return undefined;
};

const el = (view: { element: HTMLElement }, id: string): FakeElement => {
  const found = byId(view.element as unknown as FakeElement, id);
  if (!found) throw new Error(`missing ${id}`);
  return found;
};

const buttonLabels = (view: { element: HTMLElement }): string[] =>
  el(view, "organization-setup-actions").children.map(
    (child) => child.textContent ?? "",
  );

const message = (view: { element: HTMLElement }): string =>
  el(view, "organization-setup-message").textContent ?? "";

const flush = async (): Promise<void> => {
  for (let i = 0; i < 5; i++)
    await new Promise((resolve) => setTimeout(resolve, 0));
};

const recordFor = (
  overrides: Partial<OrganizationRecord> = {},
  location: OrganizationLocation = LOCATION,
): OrganizationRecord => ({
  ...EMPTY_ORGANIZATION_RECORD,
  setup: { providerId: "p1", location, approved: false },
  source: "setup",
  status: "awaiting-review",
  checkedAt: 1_234,
  document: { version: 1, script: { source: "x" } },
  ...overrides,
});

const approveAndWatch = async (ports: Ports) => {
  const view = mount(ports);
  await view.start();
  el(view, "organization-setup-approve").dispatch("click");
  await flush();
  const onRecord = ports.watchRecord.mock.calls[0][0] as (
    record: OrganizationRecord,
  ) => void;
  return { view, onRecord };
};

beforeEach(() => {
  installFakeDocument();
  vi.clearAllMocks();
});

afterEach(() => {
  removeFakeDocument();
});

describe("organization setup view", () => {
  it("shows only the link error and calls no port for an invalid or newer link", async () => {
    for (const [fragment, text] of [
      ["#v=1", copy.setup.invalid],
      ["#v=3&x=1", copy.setup.newer],
    ] as const) {
      const ports = makePorts();
      const view = mount(ports, fragment);
      await view.start();
      expect(message(view)).toBe(text);
      expect(buttonLabels(view)).toEqual([]);
      expect(ports.readProviders).not.toHaveBeenCalled();
      expect(el(view, "organization-setup-details").hidden).toBe(true);
    }
  });

  it("shows the link details", async () => {
    const view = mount(makePorts());
    await view.start();
    expect(el(view, "organization-setup-start-url").textContent).toBe(
      LOCATION.startUrl,
    );
    expect(el(view, "organization-setup-region").textContent).toBe("us-east-1");
    expect(el(view, "organization-setup-account").textContent).toBe(
      "111122223333",
    );
    expect(el(view, "organization-setup-role").textContent).toBe(
      "ConfigReader",
    );
    expect(el(view, "organization-setup-bucket").textContent).toBe(
      "s3://session-workspace-111122223333-us-east-1-an/organization.json",
    );
  });

  it("shows and asks for the bucket a link names, with its region", async () => {
    const ports = makePorts();
    const view = mount(
      ports,
      `${FRAGMENT.replace("v=1", "v=2")}&sws_s3_url=${encodeURIComponent("https://example-config.s3.us-west-2.amazonaws.com/aws/settings.json")}`,
    );
    await view.start();
    expect(el(view, "organization-setup-bucket").textContent).toBe(
      "s3://example-config/aws/settings.json (us-west-2)",
    );
    el(view, "organization-setup-approve").dispatch("click");
    expect(ports.requestOrigins).toHaveBeenCalledWith(
      expect.arrayContaining([
        "https://example-config.s3.us-west-2.amazonaws.com/*",
      ]),
    );
  });

  it("shows every permission set pattern of the link", async () => {
    const view = mount(
      makePorts(),
      FRAGMENT.replace(
        "sso_role_name=ConfigReader",
        "sso_role_name=User*,GroupReaders",
      ),
    );
    await view.start();
    expect(el(view, "organization-setup-role").textContent).toBe(
      "User*, GroupReaders",
    );
  });

  it("offers Approve for a new provider without saving or sending anything", async () => {
    const ports = makePorts();
    const view = mount(ports);
    await view.start();
    expect(buttonLabels(view)).toEqual([copy.setup.approve, copy.setup.cancel]);
    expect(el(view, "organization-setup-existing").hidden).toBe(false);
    expect(el(view, "organization-setup-existing").textContent).toBe(
      copy.setup.adding,
    );
    expect(ports.saveProviders).not.toHaveBeenCalled();
    expect(ports.send).not.toHaveBeenCalled();
    expect(ports.connect).not.toHaveBeenCalled();
    expect(ports.requestOrigins).not.toHaveBeenCalled();
    expect(ports.readRecord).not.toHaveBeenCalled();
    expect(ports.watchRecord).not.toHaveBeenCalled();
  });

  it("shows the existing-provider line when the start URL already has a provider", async () => {
    const view = mount(makePorts(existingSettings()));
    await view.start();
    expect(el(view, "organization-setup-existing").hidden).toBe(false);
    expect(buttonLabels(view)).toEqual([copy.setup.approve, copy.setup.cancel]);
  });

  it("explains a disabled provider and offers only Cancel", async () => {
    const view = mount(makePorts(disabledSettings()));
    await view.start();
    expect(message(view)).toBe(copy.setup.disabled);
    expect(buttonLabels(view)).toEqual([copy.setup.cancel]);
  });

  it("shows the failure text when the providers cannot be read", async () => {
    const ports = makePorts(null);
    const view = mount(ports);
    await view.start();
    expect(message(view)).toBe(copy.setup.failed);
    expect(buttonLabels(view)).toEqual([copy.setup.cancel]);
  });

  it("treats a rejected read as a failed read", async () => {
    const ports = makePorts();
    ports.readProviders.mockRejectedValueOnce(new Error("storage"));
    const view = mount(ports);
    await view.start();
    expect(message(view)).toBe(copy.setup.failed);
    expect(buttonLabels(view)).toEqual([copy.setup.cancel]);
  });

  it("records the refusal on Cancel, closes the page and does nothing else", async () => {
    const ports = makePorts();
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-cancel").dispatch("click");
    expect(el(view, "organization-setup-approve").disabled).toBe(true);
    await vi.waitFor(() => expect(ports.close).toHaveBeenCalledTimes(1));
    expect(ports.saveProviders).not.toHaveBeenCalled();
    expect(ports.send).toHaveBeenCalledTimes(1);
    expect(ports.send).toHaveBeenCalledWith(
      expect.objectContaining({ type: "ORGANIZATION_DECLINE" }),
    );
  });

  it("does not take Cancel after a failed approval for a refusal", async () => {
    const ports = makePorts();
    ports.requestOrigins.mockResolvedValueOnce(false);
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await vi.waitFor(() =>
      expect(message(view)).toBe(copy.setup.permissionDenied),
    );
    el(view, "organization-setup-cancel").dispatch("click");
    expect(ports.close).toHaveBeenCalledTimes(1);
    expect(ports.send).not.toHaveBeenCalled();
  });

  it("reports a declined permission, offers only Cancel and does not retry", async () => {
    const ports = makePorts();
    ports.requestOrigins.mockResolvedValueOnce(false);
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    expect(ports.requestOrigins).toHaveBeenCalledTimes(1);
    await flush();
    expect(message(view)).toBe(copy.setup.permissionDenied);
    expect(buttonLabels(view)).toEqual([copy.setup.cancel]);
    expect(ports.saveProviders).not.toHaveBeenCalled();
    expect(ports.send).not.toHaveBeenCalled();
    expect(ports.connect).not.toHaveBeenCalled();
  });

  it("starts the permission request synchronously and ignores a second Approve", async () => {
    const ports = makePorts();
    const view = mount(ports);
    await view.start();
    const approve = el(view, "organization-setup-approve");
    approve.dispatch("click");
    expect(ports.requestOrigins).toHaveBeenCalledTimes(1);
    approve.dispatch("click");
    await flush();
    expect(ports.requestOrigins).toHaveBeenCalledTimes(1);
  });

  it("signs in after a successful approval and connects only that provider on Sign in again", async () => {
    const ports = makePorts();
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(ports.saveProviders).toHaveBeenCalledTimes(1);
    expect(ports.connect).toHaveBeenCalledTimes(1);
    expect(message(view)).toBe(copy.setup.signingIn);
    expect(buttonLabels(view)).toEqual([copy.setup.signInAgain]);
    expect(ports.readRecord).toHaveBeenCalledTimes(1);
    expect(ports.watchRecord).toHaveBeenCalledTimes(1);

    const sent = ports.send.mock.calls.length;
    const saved = ports.saveProviders.mock.calls.length;
    el(view, "organization-setup-sign-in-again").dispatch("click");
    await flush();
    expect(ports.connect).toHaveBeenCalledTimes(2);
    expect(ports.send.mock.calls.length).toBe(sent);
    expect(ports.saveProviders.mock.calls.length).toBe(saved);
  });

  it("shows the review and applies with the shown record's checkedAt", async () => {
    const ports = makePorts();
    const { view, onRecord } = await approveAndWatch(ports);
    onRecord(recordFor());
    await flush();
    expect(review.show).toHaveBeenCalledWith({
      document: { version: 1, script: { source: "x" } },
      installedScriptSha256: "abc",
      scriptSha256: await sha256Hex("x"),
    });
    expect(el(view, "organization-setup-review").hidden).toBe(false);
    const textsOf = (node: FakeElement): (string | null)[] => [
      node.textContent,
      ...node.children.flatMap(textsOf),
    ];
    expect(
      textsOf(view.element as unknown as FakeElement).filter(
        (text) => text === copy.reviewIntro,
      ),
    ).toEqual([]);
    expect(buttonLabels(view)).toEqual([copy.apply]);
    el(view, "organization-setup-apply").dispatch("click");
    await flush();
    expect(ports.send).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "ORGANIZATION_APPROVE",
        payload: { checkedAt: 1_234 },
      }),
    );
  });

  it("asks for the applied providers' access within the Apply click, connects them and says when one is left unconnected", async () => {
    const provider: OrganizationProvider = {
      id: "roles",
      strength: "fixed",
      kind: "s3",
      name: "Roles",
      sources: ["identity-center"],
      region: "",
      bucket: "",
      key: "",
      awsDeployment: {
        kind: "identity-center",
        startUrl:
          "https://ssoins-example000000000.portal.ap-northeast-1.app.aws",
        oidcRegion: "ap-northeast-1",
      },
      fetchIdentity: null,
    };
    const entry = organizationProviderEntry(provider);
    const ports = makePorts();
    const { view, onRecord } = await approveAndWatch(ports);
    ports.readConnections.mockResolvedValue({
      settings: { schemaVersion: 2, providers: [entry] },
      auths: [],
    });
    ports.connect.mockResolvedValue(false);
    const record = recordFor({
      document: { version: 1, providers: [provider] },
    });
    onRecord(record);
    await flush();
    const requested = ports.requestOrigins.mock.calls.length;
    const connected = ports.connect.mock.calls.length;

    el(view, "organization-setup-apply").dispatch("click");
    expect(ports.requestOrigins.mock.calls.length).toBe(requested + 1);
    expect(ports.requestOrigins.mock.calls.at(-1)?.[0]).toContain(
      "https://ssoins-example000000000.portal.ap-northeast-1.app.aws/*",
    );
    await flush();
    expect(ports.connect.mock.calls.slice(connected)).toEqual([[entry.id]]);

    onRecord({ ...record, status: "applied" });
    await flush();
    expect(message(view)).toBe(copy.setup.applied);
    const note = el(view, "organization-setup-not-connected");
    expect(note.hidden).toBe(false);
    expect(note.textContent).toBe(copy.notConnected);
  });

  it("shows the reason and offers no button for an ambiguous permission set", async () => {
    const ports = makePorts();
    const { view, onRecord } = await approveAndWatch(ports);
    onRecord(recordFor({ status: "permission-set-ambiguous", document: null }));
    await flush();
    expect(message(view)).toBe(copy.status["permission-set-ambiguous"]);
    expect(buttonLabels(view)).toEqual([]);
    expect(review.show).not.toHaveBeenCalled();
  });

  it("ignores watched records for another location", async () => {
    const ports = makePorts();
    const { view, onRecord } = await approveAndWatch(ports);
    onRecord(
      recordFor(
        { status: "applied" },
        { ...LOCATION, accountId: "210987654321" },
      ),
    );
    onRecord(
      recordFor({ status: null }, { ...LOCATION, rolePatterns: ["Other"] }),
    );
    await flush();
    expect(message(view)).toBe(copy.setup.signingIn);
    expect(buttonLabels(view)).toEqual([copy.setup.signInAgain]);
  });

  it("offers Open the settings for an applied record", async () => {
    const ports = makePorts();
    const { view, onRecord } = await approveAndWatch(ports);
    onRecord(recordFor({ status: "applied" }));
    await flush();
    expect(message(view)).toBe(copy.setup.applied);
    el(view, "organization-setup-open-settings").dispatch("click");
    expect(ports.openOptions).toHaveBeenCalledTimes(1);
  });

  it("keeps a watched record over a later read result", async () => {
    const ports = makePorts();
    let resolveRead: (record: OrganizationRecord) => void = () => undefined;
    ports.readRecord.mockImplementationOnce(
      () =>
        new Promise<OrganizationRecord>((resolve) => (resolveRead = resolve)),
    );
    const { view, onRecord } = await approveAndWatch(ports);
    onRecord(recordFor({ status: "applied" }));
    await flush();
    resolveRead(recordFor({ status: "waiting-for-sign-in" }));
    await flush();
    expect(message(view)).toBe(copy.setup.applied);
  });

  it("re-renders from the latest record when Apply is refused", async () => {
    const ports = makePorts();
    const { view, onRecord } = await approveAndWatch(ports);
    let resolveSend: (value: OrganizationResponse) => void = () => undefined;
    ports.send.mockImplementationOnce(
      () => new Promise((resolve) => (resolveSend = resolve)),
    );
    onRecord(recordFor());
    await flush();
    el(view, "organization-setup-apply").dispatch("click");
    onRecord(recordFor({ checkedAt: 2_000 }));
    await flush();
    resolveSend({
      protocolVersion: 1,
      requestId: "r",
      ok: false,
      code: "STALE",
    });
    await flush();
    const apply = el(view, "organization-setup-apply");
    expect(apply.disabled).toBe(false);
    apply.dispatch("click");
    await flush();
    expect(ports.send).toHaveBeenLastCalledWith(
      expect.objectContaining({ payload: { checkedAt: 2_000 } }),
    );
  });

  it("never renders page text through innerHTML", async () => {
    const view = mount(makePorts());
    await view.start();
    const walk = (node: FakeElement): boolean =>
      "innerHTML" in node || node.children.some(walk);
    expect(walk(view.element as unknown as FakeElement)).toBe(false);
  });

  it("shows the failure text when the setup request is refused", async () => {
    const ports = makePorts();
    ports.send.mockResolvedValueOnce({
      protocolVersion: 1,
      requestId: "r",
      ok: false,
      code: "FAILED",
    });
    const view = mount(ports);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(message(view)).toBe(copy.setup.failed);
    expect(buttonLabels(view)).toEqual([copy.setup.cancel]);
    expect(ports.connect).not.toHaveBeenCalled();
  });
});

describe("portal only setup link", () => {
  const PORTAL =
    "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws";
  const PORTAL_FRAGMENT = `#v=2&sso_start_url=${encodeURIComponent(PORTAL)}`;

  it("shows the portal and asks for nothing before approve", async () => {
    const ports = makePorts();
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    expect(el(view, "organization-setup-start-url").textContent).toBe(PORTAL);
    expect(buttonLabels(view)).toEqual([copy.setup.approve, copy.setup.cancel]);
    expect(ports.requestOrigins).not.toHaveBeenCalled();
    expect(ports.saveProviders).not.toHaveBeenCalled();
    expect(ports.writeManualIni).not.toHaveBeenCalled();
    expect(ports.connect).not.toHaveBeenCalled();
  });

  it("asks to sign in when the portal was added but not connected yet", async () => {
    const ports = makePorts();
    ports.connect.mockResolvedValueOnce(false);
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(message(view)).toBe(copy.setup.portalAdded);
    expect(buttonLabels(view)).toEqual([copy.setup.signInAgain]);
  });

  it("uses the registered provider when its start URL differs only by a trailing slash", async () => {
    const created = planPortalSetup(
      defaultProviderIntegrationSettings(),
      { startUrl: PORTAL, region: "ap-northeast-1" },
      { kind: "absent" },
    );
    if (created.kind !== "new") throw new Error(created.kind);
    const [entry] = created.settings.providers;
    if (entry.kind !== "s3") throw new Error(entry.kind);
    const ports = makePorts({
      ...created.settings,
      providers: [
        {
          ...entry,
          awsDeployment: { ...entry.awsDeployment, startUrl: `${PORTAL}/` },
        },
      ],
    });
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(ports.saveProviders).not.toHaveBeenCalled();
    expect(ports.connect).toHaveBeenCalledWith(entry.id);
  });

  it("saves the provider and its sso-session, then connects, on approve", async () => {
    const ports = makePorts();
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(ports.requestOrigins).toHaveBeenCalledTimes(1);
    expect(ports.saveProviders).toHaveBeenCalledTimes(1);
    expect(ports.writeManualIni).toHaveBeenCalledWith(
      expect.stringContaining("[sso-session"),
    );
    expect(ports.connect).toHaveBeenCalledTimes(1);
    expect(message(view)).toBe(copy.setup.portalConnected);
    expect(buttonLabels(view)).toEqual([]);
  });
});

const savedSettings = (ports: Ports): ProviderIntegrationSettings =>
  (
    ports.saveProviders.mock.calls as unknown as [ProviderIntegrationSettings][]
  )[0][0];

describe("portal only setup link, values read after the page loaded", () => {
  const PORTAL =
    "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws";
  const OTHER_PORTAL =
    "https://ssoins-sanitizedportaly.portal.us-east-1.app.aws";
  const PORTAL_FRAGMENT = `#v=2&sso_start_url=${encodeURIComponent(PORTAL)}`;
  const KEY = "configuration.manualIni";

  const sequencedArea = (reads: (Record<string, unknown> | Error)[]) => {
    let call = 0;
    return {
      get: vi.fn(async () => {
        const next = reads[Math.min(call, reads.length - 1)];
        call += 1;
        if (next instanceof Error) throw next;
        return next;
      }),
      set: vi.fn(async () => undefined),
      remove: vi.fn(async () => undefined),
    };
  };

  const unreadable: [string, Record<string, unknown> | Error][] = [
    ["a storage error", new Error("storage")],
    ["a value that is not a string", { [KEY]: 42 }],
    [
      "a value over the size limit",
      { [KEY]: "x".repeat(MAX_SCRIPT_INPUT_BYTES + 1) },
    ],
  ];

  it.each(unreadable)(
    "refuses on approve for %s, writes nothing and does not connect",
    async (_name, second) => {
      const area = sequencedArea([{}, second]);
      const ports = makePorts();
      const repository = new ChromeStorageManualIniRepository(area);
      ports.readManualIni.mockImplementation(() => repository.readState());
      const view = mount(ports, PORTAL_FRAGMENT);
      await view.start();
      el(view, "organization-setup-approve").dispatch("click");
      await flush();
      expect(ports.saveProviders).not.toHaveBeenCalled();
      expect(ports.writeManualIni).not.toHaveBeenCalled();
      expect(ports.connect).not.toHaveBeenCalled();
      expect(message(view)).toBe(
        providerCopy("en").iniWriteBackRefused(
          portalSessionName(
            PORTAL,
            defaultProviderIntegrationSettings().providers,
            null,
          ),
        ),
      );
    },
  );

  it("keeps a provider that was added after the page loaded", async () => {
    const added = newSettings();
    const ports = makePorts(defaultProviderIntegrationSettings());
    ports.readProviders
      .mockResolvedValueOnce(defaultProviderIntegrationSettings())
      .mockResolvedValueOnce(added);
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    const saved = savedSettings(ports);
    expect(saved.providers.map((entry) => entry.id)).toEqual([
      added.providers[0].id,
      expect.any(String),
    ]);
    expect(ports.connect).toHaveBeenCalledTimes(1);
  });

  it("refuses with the disabled message when the provider was turned off after the page loaded", async () => {
    const created = planPortalSetup(
      defaultProviderIntegrationSettings(),
      { startUrl: PORTAL, region: "ap-northeast-1" },
      { kind: "absent" },
    );
    if (created.kind !== "new") throw new Error("fixture");
    const turnedOff: ProviderIntegrationSettings = {
      ...created.settings,
      providers: created.settings.providers.map((entry) => ({
        ...entry,
        enabled: false,
      })),
    };
    const ports = makePorts(defaultProviderIntegrationSettings());
    ports.readProviders
      .mockResolvedValueOnce(defaultProviderIntegrationSettings())
      .mockResolvedValueOnce(turnedOff);
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(message(view)).toBe(copy.setup.disabled);
    expect(ports.saveProviders).not.toHaveBeenCalled();
    expect(ports.connect).not.toHaveBeenCalled();
  });

  it("starts the portal permission request within the approve click", async () => {
    const ports = makePorts();
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    expect(ports.requestOrigins).toHaveBeenCalledTimes(1);
  });

  it("shows the offer of the link's own portal and not an undecided offer of another portal", async () => {
    const withOther = planPortalSetup(
      defaultProviderIntegrationSettings(),
      {
        startUrl: OTHER_PORTAL,
        region: "us-east-1",
      },
      { kind: "absent" },
    );
    if (withOther.kind !== "new") throw new Error("fixture");
    const location = (
      startUrl: string,
      region: string,
    ): OrganizationLocation => ({
      startUrl,
      region,
      accountId: "111122223333",
      rolePatterns: ["SessionWorkspaceReader"],
    });
    const ports = makePorts(withOther.settings);
    ports.readRecord.mockResolvedValue({
      ...EMPTY_ORGANIZATION_RECORD,
      discovered: [
        location(OTHER_PORTAL, "us-east-1"),
        location(PORTAL, "ap-northeast-1"),
      ],
    });
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    const offer = el(view, "organization-setup-portal-offer");
    expect(offer.hidden).toBe(false);
    expect(offer.children[1].textContent).toBe(
      copy.fromSetup("111122223333", PORTAL),
    );
  });

  const plannedFor = (
    text: string | null,
    portal = { startUrl: PORTAL, region: "ap-northeast-1" },
  ) =>
    planPortalSetup(
      defaultProviderIntegrationSettings(),
      portal,
      text === null ? { kind: "absent" } : { kind: "text", text },
    );

  it("writes the region of a start URL that does not name one", () => {
    const plan = plannedFor(null, {
      startUrl: "https://example.awsapps.com/start",
      region: "us-east-1",
    });
    if (plan.kind !== "new") throw new Error(plan.kind);
    expect(plan.save.manualWrite?.text).toMatch(/sso_region\s*=\s*us-east-1/);
  });

  it.each(["", "sws_sources = identity-center\n"])(
    "uses the sso-session the config file already has for the portal (%j)",
    (extra) => {
      const text = `[sso-session corp]\nsso_start_url = ${PORTAL}\n${extra}`;
      const plan = plannedFor(text);
      if (plan.kind !== "new") throw new Error(plan.kind);
      expect(plan.save.saved).toMatchObject({ derivedFrom: "corp" });
      const written = plan.save.manualWrite?.text ?? text;
      expect(written.match(/\[sso-session /g)).toHaveLength(1);
    },
  );

  it.each([
    "sws_sources = s3\nsws_s3_url = s3://example-config/roles.ini\nsws_s3_region = us-east-1\nsws_s3_account_id = 111122223333\nsws_s3_role_name = ConfigReader\n",
    "sws_sources = identity-centre, s3\n",
  ])(
    "leaves a session it cannot use for the portal as it was (%j)",
    (extra) => {
      const text = `[sso-session corp]\nsso_start_url = ${PORTAL}\n${extra}`;
      const plan = plannedFor(text);
      if (plan.kind !== "new") throw new Error(plan.kind);
      expect(plan.save.saved).toMatchObject({ sources: ["identity-center"] });
      expect(plan.save.manualWrite).toBeNull();
    },
  );

  it("uses the registered provider although the config file cannot be read", () => {
    const created = plannedFor(null);
    if (created.kind !== "new") throw new Error(created.kind);
    expect(
      planPortalSetup(
        created.settings,
        { startUrl: PORTAL, region: "ap-northeast-1" },
        { kind: "unreadable" },
      ),
    ).toMatchObject({ kind: "existing", providerId: created.save.saved.id });
  });

  const discoveredHere = {
    ...EMPTY_ORGANIZATION_RECORD,
    discovered: [
      {
        startUrl: PORTAL,
        region: "ap-northeast-1",
        accountId: "111122223333",
        rolePatterns: ["SessionWorkspaceReader"],
      },
    ],
  };

  it("keeps Sign in again for an earlier discovery until the sign-in succeeds", async () => {
    const ports = makePorts();
    ports.connect.mockResolvedValueOnce(false);
    ports.readRecord.mockResolvedValue(discoveredHere);
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(message(view)).toBe(copy.setup.portalAdded);
    el(view, "organization-setup-sign-in-again").dispatch("click");
    await flush();
    expect(message(view)).toBe(copy.setup.portalConnected);
    expect(buttonLabels(view)).not.toContain(copy.setup.signInAgain);
  });

  it("tells the member to sign in while the sign-in is still open", async () => {
    const ports = makePorts();
    ports.connect.mockReturnValueOnce(new Promise<boolean>(() => undefined));
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    expect(message(view)).toBe(copy.setup.portalAdded);
  });

  it("does not let an older read hide an offer that just arrived", async () => {
    const ports = makePorts();
    let answerRead: (record: typeof EMPTY_ORGANIZATION_RECORD) => void = () =>
      undefined;
    ports.readRecord.mockReturnValue(
      new Promise((resolve) => {
        answerRead = resolve;
      }),
    );
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    const calls = ports.watchRecord.mock.calls as unknown as [
      (record: typeof EMPTY_ORGANIZATION_RECORD) => void,
    ][];
    calls[calls.length - 1][0](discoveredHere);
    answerRead(EMPTY_ORGANIZATION_RECORD);
    await flush();
    expect(el(view, "organization-setup-portal-offer").hidden).toBe(false);
  });

  it.each([
    { source: "managed" as const },
    { policyLocation: discoveredHere.discovered[0] },
  ])(
    "offers nothing from the config file while a policy decides (%j)",
    async (policy) => {
      const text = `[sso-session corp]\nsso_start_url = ${PORTAL}\nsws_s3_account_id = 111122223333\nsws_s3_role_name = ConfigReader\n`;
      const ports = makePorts();
      ports.readManualIni.mockResolvedValue({ kind: "text", text });
      ports.readRecord.mockResolvedValue({
        ...EMPTY_ORGANIZATION_RECORD,
        ...policy,
      });
      const view = mount(ports, PORTAL_FRAGMENT);
      await view.start();
      el(view, "organization-setup-approve").dispatch("click");
      await flush();
      expect(el(view, "organization-setup-portal-offer").hidden).toBe(true);
    },
  );

  it("offers the organization settings the config file names for the portal", async () => {
    const text = `[sso-session corp]\nsso_start_url = ${PORTAL}\nsws_s3_account_id = 111122223333\nsws_s3_role_name = ConfigReader\n`;
    const ports = makePorts();
    ports.readManualIni.mockResolvedValue({ kind: "text", text });
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    const offer = el(view, "organization-setup-portal-offer");
    expect(offer.hidden).toBe(false);
    expect(offer.children[0].textContent).toBe(copy.iniOffer("corp"));
  });

  it("connects after a failed manual configuration write and keeps the write failure visible", async () => {
    const ports = makePorts();
    ports.writeManualIni.mockResolvedValueOnce(false);
    const view = mount(ports, PORTAL_FRAGMENT);
    await view.start();
    el(view, "organization-setup-approve").dispatch("click");
    await flush();
    const saved = savedSettings(ports);
    const name = saved.providers[saved.providers.length - 1].name;
    expect(ports.connect).toHaveBeenCalledTimes(1);
    expect(message(view)).toBe(copy.setup.portalConnected);
    expect(el(view, "organization-setup-write-failed").textContent).toBe(
      providerCopy("en").iniWriteBackFailed(name),
    );
  });
});
