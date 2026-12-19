import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { describeIniS3Problems } from "../src/application/ini-session-problems";
import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { applyDeclaredS3Source } from "../src/domain/derived-identity-center-providers";
import { parseIni } from "../src/domain/ini";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import { exactS3PermissionOrigin } from "../src/domain/s3-configuration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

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

const INVALID = DECLARING.replace(
  "s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini",
  "not-an-address",
);

const PLAIN = [
  "[sso-session plain]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "",
  "[profile plain]",
  "sso_session = plain",
  "sso_account_id = 210987654321",
  "sso_role_name = ReadOnly",
].join("\n");

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const ENTRY: S3ProviderEntry = {
  id: "s3-entry000",
  name: "Production",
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
  derivedFrom: "example",
};

const S3_ENTRY: S3ProviderEntry = {
  ...ENTRY,
  sources: ["identity-center", "s3"],
  bucket: "example-config-bucket",
  key: "users/{sso_attr:localpart}/roles.ini",
  region: "us-east-1",
  fetchIdentity: { accountId: "210987654321", rolePatterns: ["ExampleRole"] },
};

let requests: string[][] = [];
let answer: () => Promise<Response> = async () =>
  new Response(null, { status: 403 });
const originalFetch = globalThis.fetch;

const ledger: HostPermissionLedger = {
  granted: async () => requests.flat(),
  remove: async () => true,
  optionalPatterns: () => [
    "https://*.amazonaws.com/*",
    "http://127.0.0.1/*",
    "https://*.app.aws/*",
  ],
  watch: () => undefined,
};

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) {
    return element;
  }
  for (const child of element.children) {
    const hit = findById(child, id);
    if (hit) {
      return hit;
    }
  }
  return null;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = findById(element, id);
  if (!found) {
    throw new Error(`missing element #${id}`);
  }
  return found;
};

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

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

interface Harness {
  element: FakeElement;
  saved: ProviderEntry[][];
}

const harness = (
  providers: ProviderEntry[],
  configuration: string,
): Harness => {
  const saved: ProviderEntry[][] = [];
  const list = createProviderListSection({
    locale: "en",
    hostPermissions: ledger,
    permissions: { contains: async () => true, request: async () => true },
    onSave: async (next) => {
      saved.push(next);
      return { ...defaultProviderIntegrationSettings(), providers: next };
    },
  });
  const element = asFake(list.element);
  list.setManualConfiguration(parseIni(configuration, "tolerant"));
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers,
  });
  return { element, saved };
};

const openAdd = (configuration: string): Harness => {
  const ui = harness([], configuration);
  byId(ui.element, "provider-add").dispatch("click");
  return ui;
};

const openExisting = (entry: ProviderEntry, configuration: string): Harness => {
  const ui = harness([entry], configuration);
  const details = findByClass(ui.element, "provider-row-details")[0];
  if (!details) {
    throw new Error("the row has no details control");
  }
  details.dispatch("click");
  byId(ui.element, "provider-details-edit").dispatch("click");
  return ui;
};

const save = async (element: FakeElement): Promise<void> => {
  byId(element, "provider-editor-save").dispatch("click");
  await settled();
  await settled();
};

const s3Source = (element: FakeElement): FakeElement =>
  byId(element, "provider-editor-source-s3");

const note = (element: FakeElement): FakeElement =>
  byId(element, "provider-editor-ini-s3");

beforeEach(() => {
  installFakeDocument();
  requests = [];
  answer = async () => new Response(null, { status: 403 });
  (globalThis as { chrome?: unknown }).chrome = {
    permissions: {
      request: async ({ origins }: { origins?: string[] }) => {
        requests.push(origins ?? []);
        return true;
      },
    },
  };
  globalThis.fetch = (async () => answer()) as typeof fetch;
});

afterEach(() => {
  removeFakeDocument();
  delete (globalThis as { chrome?: unknown }).chrome;
  globalThis.fetch = originalFetch;
});

describe("a connection added from the manual configuration", () => {
  it("saves the session it was chosen from, named after it", async () => {
    const { element, saved } = openAdd(PLAIN);
    expect(byId(element, "provider-editor-name").parent?.parent?.hidden).toBe(
      true,
    );
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({ name: "plain", derivedFrom: "plain" }),
    );
  });

  it("is never locked, even when its session declares an S3 source", () => {
    const { element } = openAdd(DECLARING);

    expect(s3Source(element).disabled).toBe(false);
    expect(note(element).hidden).toBe(true);
  });
});

describe("an entry whose S3 source an [sso-session] declares", () => {
  it("locks the S3 fields to the declaration and says where it comes from", () => {
    const { element } = openExisting(ENTRY, DECLARING);

    expect(s3Source(element).checked).toBe(true);
    expect(s3Source(element).disabled).toBe(true);
    expect(byId(element, "provider-editor-s3-uri").value).toBe(
      "s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini",
    );
    expect(byId(element, "provider-editor-s3-uri").disabled).toBe(true);
    expect(byId(element, "provider-editor-s3-region").placeholder).toBe(
      "us-east-1",
    );
    expect(byId(element, "provider-editor-s3-region").disabled).toBe(true);
    expect(byId(element, "provider-editor-ic-fetch-account").value).toBe(
      "210987654321",
    );
    expect(byId(element, "provider-editor-ic-fetch-role").value).toBe(
      "ExampleRole",
    );
    expect(byId(element, "provider-editor-ic-fetch-role").disabled).toBe(true);
    expect(note(element).hidden).toBe(false);
    expect(note(element).textContent).toBe(copy.iniS3Declared("example"));
  });

  it("saves the declared source, and asks for the declared bucket only", async () => {
    answer = async () => new Response(null, { status: 200 });
    const { element, saved } = openExisting(ENTRY, DECLARING);
    await save(element);

    expect(requests).toEqual([
      [
        exactS3PermissionOrigin({
          bucket: "example-config-bucket",
          region: "us-east-1",
        }),
      ],
    ]);
    expect(saved).toHaveLength(1);
    const stored = saved[0].find(
      (entry): entry is S3ProviderEntry =>
        entry.kind === "s3" && entry.id === ENTRY.id,
    );
    expect(stored).toMatchObject({
      name: "Production",
      kind: "s3",
      sources: ["identity-center", "s3"],
      bucket: "example-config-bucket",
      key: "users/{sso_attr:localpart}/roles.ini",
      region: "us-east-1",
      fetchIdentity: {
        accountId: "210987654321",
        rolePatterns: ["ExampleRole"],
      },
      derivedFrom: "example",
    });
    const declaration = identityCenterConnectionsOfIni(
      parseIni(DECLARING, "tolerant"),
    ).find((connection) => connection.sessionName === "example")?.s3;
    expect(declaration).toBeDefined();
    expect(applyDeclaredS3Source(stored!, declaration!)).toEqual(stored);
  });

  it("leaves the S3 fields editable and says what is wrong when the declaration is invalid", () => {
    const { element } = openExisting(S3_ENTRY, INVALID);

    expect(s3Source(element).disabled).toBe(false);
    expect(byId(element, "provider-editor-s3-uri").disabled).toBe(false);
    expect(byId(element, "provider-editor-s3-region").disabled).toBe(false);
    expect(byId(element, "provider-editor-ic-fetch-role").disabled).toBe(false);
    expect(note(element).hidden).toBe(false);
    expect(note(element).textContent).toBe(
      describeIniS3Problems(copy, [
        { sessionName: "example", problem: "url-invalid" },
      ]),
    );
  });

  it("keeps an entry without derivedFrom editable, with no note", () => {
    const { element } = openExisting(
      { ...S3_ENTRY, derivedFrom: null },
      DECLARING,
    );

    expect(byId(element, "provider-editor-s3-uri").disabled).toBe(false);
    expect(byId(element, "provider-editor-ic-fetch-role").disabled).toBe(false);
    expect(note(element).hidden).toBe(true);
  });

  it("keeps the derivedFrom an entry already has when no session of that name is declared", async () => {
    const { element, saved } = openExisting(
      { ...ENTRY, derivedFrom: "kept" },
      DECLARING,
    );
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({ id: ENTRY.id, derivedFrom: "kept" }),
    );
  });
});
