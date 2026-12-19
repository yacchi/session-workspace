import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import type { ConnectAttempt } from "../src/application/pending-provider-connect";
import {
  createProviderListSection,
  type ProviderListSection,
} from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

const PORTAL = [
  "[sso-session team]",
  "sso_start_url = https://ssoins-example000000000.portal.us-east-1.app.aws",
  "sso_region = us-east-1",
].join("\n");

const NO_SESSION = "[profile default]\nregion = us-east-1";

const LINKED: ProviderEntry = {
  id: "s3-team00000",
  name: "team",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://ssoins-example000000000.portal.us-east-1.app.aws",
    oidcRegion: "us-east-1",
    method: "portal-session",
  },
  fetchIdentity: null,
  derivedFrom: "team",
};

const ledger: HostPermissionLedger = {
  granted: async () => [],
  remove: async () => true,
  optionalPatterns: () => ["https://*.amazonaws.com/*", "https://*.app.aws/*"],
  watch: () => undefined,
};

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const hit = findById(child, id);
    if (hit) return hit;
  }
  return null;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = findById(element, id);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

const fieldHidden = (control: FakeElement): boolean =>
  control.parent?.parent?.hidden === true;

const settled = async (): Promise<void> => {
  for (let i = 0; i < 4; i++)
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
};

interface Harness {
  list: ProviderListSection;
  element: FakeElement;
  saved: ProviderEntry[][];
  requests: string[][];
  connects: string[];
  accountLists: string[];
}

const harness = (
  configuration: string,
  providers: ProviderEntry[] = [],
  attempt: ConnectAttempt = { ok: true, text: "", alert: false },
): Harness => {
  const saved: ProviderEntry[][] = [];
  const requests: string[][] = [];
  const connects: string[] = [];
  const accountLists: string[] = [];
  const list = createProviderListSection({
    locale: "en",
    hostPermissions: ledger,
    permissions: {
      contains: async () => false,
      request: async (origins) => {
        requests.push(origins);
        return true;
      },
    },
    onSave: async (next) => {
      saved.push(next);
      return { ...defaultProviderIntegrationSettings(), providers: next };
    },
    onConnectGranted: async (providerId) => {
      connects.push(providerId);
      return attempt;
    },
    onListAssignedAccounts: async (providerId) => {
      accountLists.push(providerId);
      return [{ accountId: "210987654321", accountName: "example" }];
    },
  });
  list.setManualConfiguration(
    parseIni(configuration, "tolerant", { allowNoProfiles: true }),
  );
  list.setSettings({ ...defaultProviderIntegrationSettings(), providers });
  return {
    list,
    element: asFake(list.element),
    saved,
    requests,
    connects,
    accountLists,
  };
};

const openAdd = (configuration: string, attempt?: ConnectAttempt): Harness => {
  const ui = harness(configuration, [], attempt);
  byId(ui.element, "provider-add").dispatch("click");
  return ui;
};

const checkS3 = (element: FakeElement, uri: string): void => {
  const toggle = byId(element, "provider-editor-source-s3");
  toggle.checked = true;
  toggle.dispatch("change");
  const field = byId(element, "provider-editor-s3-uri");
  field.value = uri;
  field.dispatch("input");
};

beforeEach(() => {
  installFakeDocument();
});

afterEach(() => {
  removeFakeDocument();
});

describe("adding an Identity Center provider", () => {
  it("shows only the no-session message and cannot save when no sso-session is left", () => {
    const { element } = openAdd(NO_SESSION);

    expect(byId(element, "provider-editor-no-session").hidden).toBe(false);
    expect(byId(element, "provider-editor-no-session").textContent).toBe(
      copy.identityCenterNoSession,
    );
    expect(fieldHidden(byId(element, "provider-editor-ic-session"))).toBe(true);
    expect(fieldHidden(byId(element, "provider-editor-ic-method"))).toBe(true);
    expect(byId(element, "provider-editor-sources").hidden).toBe(true);
    expect(fieldHidden(byId(element, "provider-editor-name"))).toBe(true);
    expect(byId(element, "provider-editor-save").disabled).toBe(true);

    const kind = byId(element, "provider-editor-kind");
    kind.value = "loopback";
    kind.dispatch("change");
    expect(byId(element, "provider-editor-no-session").hidden).toBe(true);
    expect(fieldHidden(byId(element, "provider-editor-name"))).toBe(false);
    expect(byId(element, "provider-editor-save").disabled).toBe(false);
    expect(byId(element, "provider-editor-save").textContent).toBe(copy.save);
  });

  it("asks for the permissions within the click, then saves and connects once", async () => {
    const { element, saved, requests, connects } = openAdd(PORTAL);
    expect(byId(element, "provider-editor-save").textContent).toBe(
      copy.saveAndConnect,
    );

    byId(element, "provider-editor-save").dispatch("click");
    expect(requests).toHaveLength(1);
    await settled();

    expect(saved).toHaveLength(1);
    expect(saved[0][0]).toMatchObject({
      name: "team",
      derivedFrom: "team",
      sources: ["identity-center"],
    });
    expect(connects).toEqual([saved[0][0].id]);
    expect(byId(element, "provider-details-dialog").open).toBe(false);
  });

  it("saves Identity Center only and keeps the S3 choice open when the account and permission set are not chosen yet", async () => {
    const ui = openAdd(PORTAL);
    checkS3(ui.element, "s3://example-config-bucket/config.ini");
    expect(byId(ui.element, "provider-editor-list-after-connect").hidden).toBe(
      false,
    );

    byId(ui.element, "provider-editor-save").dispatch("click");
    await settled();

    expect(ui.saved).toHaveLength(1);
    const added = ui.saved[0][0];
    expect(added).toMatchObject({
      sources: ["identity-center"],
      bucket: "",
      fetchIdentity: null,
    });
    expect(ui.connects).toEqual([added.id]);
    expect(byId(ui.element, "provider-details-dialog").open).toBe(true);
    expect(byId(ui.element, "provider-editor").hidden).toBe(false);
    expect(byId(ui.element, "provider-editor-source-s3").checked).toBe(true);
    expect(byId(ui.element, "provider-editor-s3-uri").value).toBe(
      "s3://example-config-bucket/config.ini",
    );
    expect(byId(ui.element, "provider-editor-save").textContent).toBe(
      copy.save,
    );

    ui.list.setAuths([
      {
        schemaVersion: 1,
        providerId: added.id,
        method: "identity-center",
        phase: null,
        approval: null,
        authState: "connected",
        expiresAt: null,
        failureCode: null,
      },
    ]);
    await settled();
    expect(ui.accountLists).toEqual([added.id]);
    expect(
      fieldHidden(byId(ui.element, "provider-editor-ic-fetch-account-choice")),
    ).toBe(false);
    expect(byId(ui.element, "provider-editor-list-after-connect").hidden).toBe(
      true,
    );
  });

  it("keeps the saved provider and reports a failed connect", async () => {
    const failure = { ok: false, text: "Sign-in was cancelled.", alert: true };
    const ui = openAdd(PORTAL, failure);
    checkS3(ui.element, "s3://example-config-bucket/config.ini");

    byId(ui.element, "provider-editor-save").dispatch("click");
    await settled();

    expect(ui.saved).toHaveLength(1);
    expect(ui.connects).toHaveLength(1);
    expect(byId(ui.element, "provider-details-dialog").open).toBe(true);
    const lines: string[] = [];
    const walk = (node: FakeElement): void => {
      if (node.className === "provider-row-status" && !node.hidden)
        lines.push(node.textContent ?? "");
      node.children.forEach(walk);
    };
    walk(ui.element);
    expect(lines).toEqual([failure.text]);
  });

  it("shows the name of an existing Identity Center provider as read-only", () => {
    const ui = harness(PORTAL, [LINKED]);
    const details = ui.element.children
      .flatMap(function all(node: FakeElement): FakeElement[] {
        return [node, ...node.children.flatMap(all)];
      })
      .find((node) => node.className === "provider-row-details");
    details?.dispatch("click");
    byId(ui.element, "provider-details-edit").dispatch("click");

    const name = byId(ui.element, "provider-editor-name") as FakeElement & {
      readOnly?: boolean;
    };
    expect(fieldHidden(name)).toBe(false);
    expect(name.value).toBe("team");
    expect(name.readOnly).toBe(true);
  });
});
