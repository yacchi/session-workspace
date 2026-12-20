import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { failureText, providerCopy } from "../src/application/provider-ui";
import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import type { ConnectAttempt } from "../src/application/pending-provider-connect";
import type { OptionalHostPermissionGateway } from "../src/application/s3-host-permission";
import { parseIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  MAX_PROVIDER_ENTRIES,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const asFake = (element: unknown): FakeElement => element as FakeElement;

const walk = (
  node: FakeElement,
  match: (element: FakeElement) => boolean,
): FakeElement[] => {
  const hits = match(node) ? [node] : [];
  for (const child of node.children) hits.push(...walk(child, match));
  return hits;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const [found] = walk(element, (node) => node.id === id);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

const withClass = (element: FakeElement, className: string): FakeElement[] =>
  walk(element, (node) => node.className.split(/\s+/).includes(className));

const pendingRows = (element: FakeElement): FakeElement[] =>
  walk(element, (node) => node.dataset.pendingSession !== undefined);

const storedRow = (element: FakeElement, providerId: string): FakeElement[] =>
  walk(element, (node) => node.dataset.providerId === providerId);

const flush = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

const manualWithPendingSession = parseIni(`[sso-session corp]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini
sws_s3_region = us-east-1
sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole

[profile prod]
sso_session = corp
sso_account_id = 210987654321
sso_role_name = Admin
`);

const otherStartUrlEntry = (index: number): ProviderEntry => ({
  id: `s3-entry00${index}`,
  name: `Other ${index}`,
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://other.example.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    accountId: "111111111111",
    rolePatterns: ["Admin"],
  },
  derivedFrom: null,
});

const emptySettings = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [],
});

const hostPermissions: HostPermissionLedger = {
  granted: async () => [],
  remove: async () => true,
  optionalPatterns: () => [],
  watch: () => undefined,
};

interface Harness {
  element: FakeElement;
  list: ReturnType<typeof createProviderListSection>;
  requested: string[][];
  saves: ProviderEntry[][];
  selected: string[];
  connected: string[];
  setGrant(value: boolean): void;
}

const harness = (
  options: { attempt?: ConnectAttempt; withoutConnect?: boolean } = {},
): Harness => {
  const attempt: ConnectAttempt = options.attempt ?? {
    ok: true,
    text: "",
    alert: false,
  };
  const requested: string[][] = [];
  const saves: ProviderEntry[][] = [];
  const selected: string[] = [];
  const connected: string[] = [];
  let grant = true;
  const permissions: OptionalHostPermissionGateway = {
    contains: async () => true,
    request: (origins) => {
      requested.push(origins);
      return Promise.resolve(grant);
    },
  };
  const list = createProviderListSection({
    locale: "en",
    permissions,
    hostPermissions,
    onSave: async (providers) => {
      saves.push(providers);
      return { ...emptySettings(), providers };
    },
    onSelect: (id) => {
      selected.push(id);
    },
    ...(options.withoutConnect
      ? {}
      : {
          onConnectGranted: async (id: string): Promise<ConnectAttempt> => {
            connected.push(id);
            return attempt;
          },
        }),
  });
  return {
    element: asFake(list.element),
    list,
    requested,
    saves,
    selected,
    connected,
    setGrant: (value) => {
      grant = value;
    },
  };
};

const connectButtonOf = (row: FakeElement): FakeElement => {
  const [button] = withClass(row, "provider-row-connect");
  if (!button) throw new Error("the pending row has no Connect button");
  return button;
};

describe("a pasted sso-session is listed until it is connected", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("asks for the permission inside the click, before any await", () => {
    const view = harness();
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");

    expect(view.requested).toHaveLength(1);
  });

  it("drops the pending row when the manual configuration no longer declares it", () => {
    const view = harness();
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);
    expect(pendingRows(view.element)).toHaveLength(1);

    view.list.setManualConfiguration(null);

    expect(pendingRows(view.element)).toHaveLength(0);
  });

  it("replaces the pending row with a stored row once the provider is saved", async () => {
    const view = harness();
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();

    expect(view.saves).toHaveLength(1);
    const [saved] = view.saves[0]!;
    expect(saved).toMatchObject({
      kind: "s3",
      derivedFrom: "corp",
      enabled: true,
    });
    expect(view.selected).toEqual([saved!.id]);
    expect(view.connected).toEqual([saved!.id]);
    expect(pendingRows(view.element)).toHaveLength(0);
    expect(storedRow(view.element, saved!.id)).toHaveLength(1);
  });

  it("shows no pending row while the settings are loading or unreadable", () => {
    const view = harness();
    view.list.setManualConfiguration(manualWithPendingSession);

    view.list.setSettings(null);
    expect(pendingRows(view.element)).toHaveLength(0);

    view.list.setUnreadable("X");
    expect(pendingRows(view.element)).toHaveLength(0);
  });

  it("keeps the list visible and the empty text hidden when only pending rows exist", () => {
    const view = harness();
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    expect(byId(view.element, "provider-list-entries").hidden).toBe(false);
    expect(byId(view.element, "provider-list-empty").hidden).toBe(true);
  });

  it("reports a denied permission as an alert and saves nothing", async () => {
    const view = harness();
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);
    view.setGrant(false);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();

    expect(view.saves).toHaveLength(0);
    const status = byId(view.element, "provider-list-status");
    expect(status.getAttribute("role")).toBe("alert");
    const [text] = withClass(status, "provider-list-status-text");
    expect(text?.textContent).toBe(
      failureText(providerCopy("en"), "PERMISSION_DENIED"),
    );
  });

  it("refuses a full provider list before asking for any permission", async () => {
    const view = harness();
    const full = Array.from({ length: MAX_PROVIDER_ENTRIES }, (_, index) =>
      otherStartUrlEntry(index),
    );
    view.list.setSettings({ ...emptySettings(), providers: full });
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();

    expect(view.requested).toHaveLength(0);
    expect(view.saves).toHaveLength(0);
    const status = byId(view.element, "provider-list-status");
    expect(status.getAttribute("role")).toBe("alert");
    const [text] = withClass(status, "provider-list-status-text");
    expect(text?.textContent).toBe(
      providerCopy("en").providerListFull(MAX_PROVIDER_ENTRIES),
    );
  });

  it("rolls a cancelled sign-in back and shows its text in the list status", async () => {
    const view = harness({
      attempt: { ok: false, text: providerCopy("en").cancelled, alert: false },
    });
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();

    expect(view.saves).toHaveLength(2);
    expect(view.saves[1]).toEqual([]);
    expect(view.connected).toHaveLength(1);
    expect(storedRow(view.element, view.saves[0]![0]!.id)).toHaveLength(0);
    expect(pendingRows(view.element)).toHaveLength(1);
    const status = byId(view.element, "provider-list-status");
    expect(status.hidden).toBe(false);
    expect(status.getAttribute("role")).toBe("status");
    const [text] = withClass(status, "provider-list-status-text");
    expect(text?.textContent).toBe(providerCopy("en").cancelled);
  });

  it("rolls a timed-out sign-in back and shows its failure as an alert", async () => {
    const view = harness({
      attempt: {
        ok: false,
        text: failureText(providerCopy("en"), "TIMEOUT"),
        alert: true,
      },
    });
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();

    expect(view.saves).toHaveLength(2);
    expect(view.saves[1]).toEqual([]);
    expect(storedRow(view.element, view.saves[0]![0]!.id)).toHaveLength(0);
    expect(pendingRows(view.element)).toHaveLength(1);
    const status = byId(view.element, "provider-list-status");
    expect(status.getAttribute("role")).toBe("alert");
    const [text] = withClass(status, "provider-list-status-text");
    expect(text?.textContent).toBe(failureText(providerCopy("en"), "TIMEOUT"));
  });

  it("drops the rolled-back pending row when the manual configuration is removed", async () => {
    const view = harness({
      attempt: { ok: false, text: providerCopy("en").cancelled, alert: false },
    });
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();
    view.list.setManualConfiguration(null);

    expect(pendingRows(view.element)).toHaveLength(0);
    expect(storedRow(view.element, view.saves[0]![0]!.id)).toHaveLength(0);
  });

  it("keeps a connected provider saved when the manual configuration is removed", async () => {
    const view = harness();
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();
    expect(view.saves).toHaveLength(1);
    expect(storedRow(view.element, view.saves[0]![0]!.id)).toHaveLength(1);
    expect(pendingRows(view.element)).toHaveLength(0);

    view.list.setManualConfiguration(null);

    expect(storedRow(view.element, view.saves[0]![0]!.id)).toHaveLength(1);
  });

  it("rolls back when no connect handler is given", async () => {
    const view = harness({ withoutConnect: true });
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();

    expect(view.saves).toHaveLength(2);
    expect(view.saves[1]).toEqual([]);
    expect(pendingRows(view.element)).toHaveLength(1);
    expect(storedRow(view.element, view.saves[0]![0]!.id)).toHaveLength(0);
  });

  it("rolls back without overwriting the list status when the attempt has no text", async () => {
    const view = harness({ attempt: { ok: false, text: "", alert: false } });
    view.list.setSettings(emptySettings());
    view.list.setManualConfiguration(manualWithPendingSession);
    view.list.setStatus("before");

    connectButtonOf(pendingRows(view.element)[0]!).dispatch("click");
    await flush();

    expect(view.saves[1]).toEqual([]);
    const status = byId(view.element, "provider-list-status");
    const [text] = withClass(status, "provider-list-status-text");
    expect(text?.textContent).toBe("before");
  });
});
