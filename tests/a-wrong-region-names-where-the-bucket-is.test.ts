import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import { createProviderListSection } from "../src/application/provider-list-section";
import { failureText, providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  PROVIDER_SETTINGS_BUDGET_BYTES,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

const CONFIGURATION = [
  "[sso-session oregon]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-west-2",
  "",
  "[sso-session tokyo]",
  "sso_start_url = https://sso.example.com/start",
  "sso_region = ap-northeast-1",
  "",
  "[profile reader]",
  "sso_session = oregon",
  "sso_account_id = 210987654321",
  "sso_role_name = ExampleRole",
  "",
  "[profile tokyo-reader]",
  "sso_session = tokyo",
  "sso_account_id = 210987654321",
  "sso_role_name = ExampleRole",
].join("\n");

const URI = "s3://sanitized-config-bucket/config/aws.ini";
const EU_URL =
  "https://sanitized-config-bucket.s3.eu-west-1.amazonaws.com/config/aws.ini";
const GLOBAL_URL =
  "https://sanitized-config-bucket.s3.amazonaws.com/config/aws.ini";
const WEST = "https://sanitized-config-bucket.s3.us-west-2.amazonaws.com/*";
const EU = "https://sanitized-config-bucket.s3.eu-west-1.amazonaws.com/*";
const CENTRAL =
  "https://sanitized-config-bucket.s3.eu-central-1.amazonaws.com/*";

const STORED: ProviderEntry = {
  id: "s3-stored00",
  name: "Stored",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  bucket: "sanitized-config-bucket",
  key: "config/aws.ini",
  region: "eu-central-1",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: { accountId: "210987654321", rolePatterns: ["ExampleRole"] },
  derivedFrom: null,
};

let requests: string[][] = [];
let removed: string[] = [];
let fetches = 0;
let allow = true;
let answer: () => Promise<Response> = async () =>
  new Response(null, { status: 403 });
const originalFetch = globalThis.fetch;

const ledger: HostPermissionLedger = {
  granted: async () => (allow ? requests.flat() : []),
  remove: async (origin) => {
    removed.push(origin);
    return true;
  },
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

const textOf = (node: FakeElement): string =>
  [node.textContent ?? "", ...node.children.map(textOf)].join("\n");

const settled = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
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

const pickSession = (element: FakeElement, sessionName: string): void => {
  const session = byId(element, "provider-editor-ic-session");
  session.value = sessionName;
  session.dispatch("change");
};

interface Harness {
  list: ReturnType<typeof createProviderListSection>;
  element: FakeElement;
  saved: ProviderEntry[][];
}

const harness = (providers: ProviderEntry[] = [], refuse = false): Harness => {
  const saved: ProviderEntry[][] = [];
  const list = createProviderListSection({
    locale: "en",
    hostPermissions: ledger,
    onSave: async (next) => {
      saved.push(next);
      return refuse
        ? null
        : { ...defaultProviderIntegrationSettings(), providers: next };
    },
  });
  const element = asFake(list.element);
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers,
  });
  return { list, element, saved };
};

const openAdd = (providers: ProviderEntry[] = [], refuse = false): Harness => {
  const ui = harness(providers, refuse);
  ui.list.setManualConfiguration(parseIni(CONFIGURATION, "tolerant"));
  byId(ui.element, "provider-add").dispatch("click");
  return ui;
};

const openExisting = (entry: ProviderEntry, refuse = false): Harness => {
  const ui = harness([entry], refuse);
  const details = findByClass(ui.element, "provider-row-details")[0];
  if (!details) {
    throw new Error("the row has no details control");
  }
  details.dispatch("click");
  byId(ui.element, "provider-details-edit").dispatch("click");
  return ui;
};

const region = (element: FakeElement): FakeElement =>
  byId(element, "provider-editor-s3-region");
const typedHidden = (field: FakeElement): boolean =>
  field.parent?.parent?.hidden === true;
const shownRegion = (element: FakeElement): string => {
  const field = region(element);
  return field.value || String(field.placeholder ?? "");
};

const typeUri = (element: FakeElement, uri: string): void => {
  const field = byId(element, "provider-editor-s3-uri");
  field.value = uri;
  field.dispatch("input");
};

const fillNew = (element: FakeElement, uri: string): void => {
  pickSession(element, "oregon");
  byId(element, "provider-editor-name").value = "Config";
  const s3Source = byId(element, "provider-editor-source-s3");
  s3Source.checked = true;
  s3Source.dispatch("change");
  byId(element, "provider-editor-ic-fetch-account").value = "210987654321";
  byId(element, "provider-editor-ic-fetch-role").value = "ExampleRole";
  typeUri(element, uri);
};

const save = async (element: FakeElement): Promise<void> => {
  byId(element, "provider-editor-save").dispatch("click");
  await settled();
  await settled();
};

const dialogOpen = (element: FakeElement): boolean =>
  byId(element, "provider-details-dialog").open;

beforeEach(() => {
  installFakeDocument();
  requests = [];
  removed = [];
  fetches = 0;
  allow = true;
  answer = async () => new Response(null, { status: 403 });
  (globalThis as { chrome?: unknown }).chrome = {
    permissions: {
      request: async ({ origins }: { origins?: string[] }) => {
        requests.push(origins ?? []);
        return allow;
      },
    },
  };
  globalThis.fetch = (async () => {
    fetches += 1;
    return answer();
  }) as typeof fetch;
});

afterEach(() => {
  removeFakeDocument();
  delete (globalThis as { chrome?: unknown }).chrome;
  globalThis.fetch = originalFetch;
});

describe("the bucket region field", () => {
  it("follows the chosen session until the user types a region", () => {
    const { element } = openAdd();
    pickSession(element, "tokyo");
    expect(shownRegion(element)).toBe("ap-northeast-1");
    pickSession(element, "oregon");
    expect(shownRegion(element)).toBe("us-west-2");
    region(element).value = "eu-west-1";
    pickSession(element, "tokyo");
    expect(shownRegion(element)).toBe("eu-west-1");
    region(element).value = "";
    pickSession(element, "oregon");
    expect(shownRegion(element)).toBe("us-west-2");
  });

  it("takes the region of a regional URL and keeps it for an s3:// URI", () => {
    const { element } = openAdd();
    pickSession(element, "oregon");
    typeUri(element, EU_URL);
    expect(shownRegion(element)).toBe("eu-west-1");
    typeUri(element, URI);
    expect(shownRegion(element)).toBe("eu-west-1");
    typeUri(element, GLOBAL_URL);
    expect(shownRegion(element)).toBe("eu-west-1");
  });

  it("leaves the field empty and shows the session's region as its placeholder, so every suggestion is offered", () => {
    const { element } = openAdd();
    pickSession(element, "tokyo");
    expect(region(element).value).toBe("");
    expect(region(element).placeholder).toBe("ap-northeast-1");
    expect(region(openExisting(STORED).element).value).toBe("eu-central-1");
  });

  it("offers the known regions and a typed region, and shows the typed field only for the latter", () => {
    const { element } = openAdd();
    pickSession(element, "tokyo");
    const choice = byId(element, "provider-editor-s3-region-choice");
    const field = byId(element, "provider-editor-s3-region");
    expect(choice.value).toBe("");
    expect(typedHidden(field)).toBe(true);
    choice.value = "eu-west-1";
    choice.dispatch("change");
    expect(field.value).toBe("eu-west-1");
    choice.value = "other";
    choice.dispatch("change");
    expect(typedHidden(field)).toBe(false);
    field.value = "xx-future-1";
    expect(shownRegion(element)).toBe("xx-future-1");
    expect(
      typedHidden(
        region(openExisting({ ...STORED, region: "xx-future-1" }).element),
      ),
    ).toBe(false);
  });

  it("shows an existing entry's stored region, not its session's", () => {
    expect(shownRegion(openExisting(STORED).element)).toBe("eu-central-1");
    const withoutS3 = openExisting({
      ...STORED,
      sources: ["identity-center"],
      bucket: "",
      key: "",
      region: "",
    });
    expect(shownRegion(withoutS3.element)).toBe("us-east-1");
  });

  it("asks before discarding an unsaved region change", () => {
    const { element } = openExisting(STORED);
    region(element).value = "eu-west-1";
    byId(element, "provider-editor-cancel").dispatch("click");
    expect(byId(element, "provider-discard-dialog").open).toBe(true);
  });

  it("is disabled while the S3 source is off", () => {
    const { element } = openAdd();
    expect(region(element).disabled).toBe(true);
    const s3Source = byId(element, "provider-editor-source-s3");
    s3Source.checked = true;
    s3Source.dispatch("change");
    expect(region(element).disabled).toBe(false);
  });
});

describe("saving an S3 location", () => {
  it("names where the bucket is when the region is wrong", async () => {
    answer = async () =>
      new Response(null, {
        status: 301,
        headers: { "x-amz-bucket-region": "ap-northeast-1" },
      });
    const { element, saved } = openAdd();
    fillNew(element, URI);
    await save(element);
    expect(saved).toEqual([]);
    expect(dialogOpen(element)).toBe(true);
    expect(
      byId(element, "provider-editor-s3-region-choice-error").textContent,
    ).toBe(copy.bucketRegionElsewhere("ap-northeast-1"));
    expect(
      byId(element, "provider-editor-s3-region-choice").getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");
    expect(shownRegion(element)).toBe("us-west-2");
    expect(requests).toEqual([[WEST]]);
    expect(removed).toEqual([WEST]);
  });

  it("clears the region refusal when the region is edited", async () => {
    answer = async () =>
      new Response(null, {
        status: 301,
        headers: { "x-amz-bucket-region": "ap-northeast-1" },
      });
    const { element } = openAdd();
    fillNew(element, URI);
    await save(element);
    const refusal = copy.bucketRegionElsewhere("ap-northeast-1");
    expect(textOf(byId(element, "provider-list-status"))).toContain(refusal);

    region(element).value = "ap-northeast-1";
    region(element).dispatch("input");

    expect(byId(element, "provider-editor-s3-region-error").textContent).toBe(
      "",
    );
    expect(region(element).attributes.has("aria-invalid")).toBe(false);
    expect(textOf(element)).not.toContain(refusal);
    expect(byId(element, "provider-list-status").hidden).toBe(true);
  });

  it("clears the region refusal when the S3 URI is edited", async () => {
    answer = async () =>
      new Response(null, {
        status: 301,
        headers: { "x-amz-bucket-region": "ap-northeast-1" },
      });
    const { element } = openAdd();
    fillNew(element, URI);
    await save(element);
    const refusal = copy.bucketRegionElsewhere("ap-northeast-1");
    expect(textOf(byId(element, "provider-list-status"))).toContain(refusal);

    typeUri(element, "s3://sanitized-config-bucket/config/other.ini");

    expect(byId(element, "provider-editor-s3-region-error").textContent).toBe(
      "",
    );
    expect(region(element).attributes.has("aria-invalid")).toBe(false);
    expect(textOf(element)).not.toContain(refusal);
    expect(byId(element, "provider-list-status").hidden).toBe(true);
  });

  it("keeps a later failure when the region is edited", async () => {
    answer = async () =>
      new Response(null, {
        status: 301,
        headers: { "x-amz-bucket-region": "ap-northeast-1" },
      });
    const { element } = openAdd();
    fillNew(element, URI);
    await save(element);
    const refusal = copy.bucketRegionElsewhere("ap-northeast-1");
    expect(textOf(byId(element, "provider-list-status"))).toContain(refusal);

    answer = async () => {
      throw new TypeError("Failed to fetch");
    };
    await save(element);
    expect(textOf(byId(element, "provider-list-status"))).toContain(
      copy.bucketRegionUnverified,
    );

    region(element).value = "ap-northeast-1";
    region(element).dispatch("input");

    expect(textOf(byId(element, "provider-list-status"))).toContain(
      copy.bucketRegionUnverified,
    );
  });

  it("saves the chosen region when the bucket is there", async () => {
    const { element, saved } = openAdd();
    fillNew(element, URI);
    await save(element);
    expect(requests).toEqual([[WEST]]);
    expect(saved.at(-1)?.[0]).toMatchObject({
      bucket: "sanitized-config-bucket",
      key: "config/aws.ini",
      region: "us-west-2",
      sources: ["identity-center", "s3"],
    });
    expect(removed).toEqual([]);
  });

  it("uses the URL's region over the field", async () => {
    const { element, saved } = openAdd();
    fillNew(element, EU_URL);
    region(element).value = "us-west-2";
    await save(element);
    expect(requests).toEqual([[EU]]);
    expect(saved.at(-1)?.[0]).toMatchObject({ region: "eu-west-1" });
  });

  it("never saves a region it could not confirm", async () => {
    answer = async () => {
      throw new TypeError("Failed to fetch");
    };
    const { element, saved } = openAdd();
    fillNew(element, URI);
    await save(element);
    expect(saved).toEqual([]);
    expect(dialogOpen(element)).toBe(true);
    expect(textOf(element)).toContain(copy.bucketRegionUnverified);
    expect(byId(element, "provider-editor-s3-region-error").textContent).toBe(
      "",
    );
    expect(region(element).attributes.has("aria-invalid")).toBe(false);
    expect(removed).toEqual([WEST]);
  });

  it("stops without checking when the permission is denied", async () => {
    allow = false;
    const { element, saved } = openAdd();
    fillNew(element, URI);
    await save(element);
    expect(textOf(element)).toContain(failureText(copy, "PERMISSION_DENIED"));
    expect(fetches).toBe(0);
    expect(removed).toEqual([]);
    expect(saved).toEqual([]);
  });

  it("rejects the name, location, region and size before asking", async () => {
    const expectNothingAsked = (saved: ProviderEntry[][]): void => {
      expect(requests).toEqual([]);
      expect(fetches).toBe(0);
      expect(saved).toEqual([]);
    };

    const unnamed = openAdd();
    fillNew(unnamed.element, URI);
    byId(unnamed.element, "provider-editor-name").value = "";
    await save(unnamed.element);
    expect(
      byId(unnamed.element, "provider-editor-name").getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");
    expectNothingAsked(unnamed.saved);

    const global = openAdd();
    fillNew(global.element, GLOBAL_URL);
    await save(global.element);
    expect(
      byId(global.element, "provider-editor-s3-uri").getAttribute(
        "aria-invalid",
      ),
    ).toBe("true");
    expectNothingAsked(global.saved);

    for (const value of ["us-gov-west-1", "tokyo"]) {
      const wrong = openAdd();
      fillNew(wrong.element, URI);
      const choice = byId(wrong.element, "provider-editor-s3-region-choice");
      choice.value = "other";
      choice.dispatch("change");
      region(wrong.element).value = value;
      await save(wrong.element);
      expect(region(wrong.element).getAttribute("aria-invalid")).toBe("true");
      expectNothingAsked(wrong.saved);
    }

    const large = openAdd([
      {
        id: "loopback-big",
        name: "n".repeat(PROVIDER_SETTINGS_BUDGET_BYTES),
        kind: "loopback",
        enabled: true,
        endpoint: "http://127.0.0.1:8080/",
      },
    ]);
    fillNew(large.element, URI);
    await save(large.element);
    expect(textOf(large.element)).toContain(copy.providerTooLarge);
    expectNothingAsked(large.saved);
  });

  it("returns the origin after a refused save unless a provider needs it", async () => {
    const fresh = openAdd([], true);
    fillNew(fresh.element, URI);
    await save(fresh.element);
    expect(removed).toEqual([WEST]);

    requests = [];
    removed = [];
    const stored = openExisting(STORED, true);
    await save(stored.element);
    expect(requests).toEqual([[CENTRAL]]);
    expect(removed).toEqual([]);
  });

  it("asks for nothing while the S3 source is off", async () => {
    const fresh = openAdd();
    pickSession(fresh.element, "oregon");
    byId(fresh.element, "provider-editor-name").value = "Config";
    expect(shownRegion(fresh.element)).toBe("us-west-2");
    await save(fresh.element);
    expect(requests).toEqual([]);
    expect(fetches).toBe(0);
    expect(fresh.saved.at(-1)?.[0]).toMatchObject({
      bucket: "",
      key: "",
      region: "",
    });

    const stored = openExisting(STORED);
    const s3Source = byId(stored.element, "provider-editor-source-s3");
    s3Source.checked = false;
    s3Source.dispatch("change");
    await save(stored.element);
    expect(requests).toEqual([]);
    expect(stored.saved.at(-1)?.[0]).toMatchObject({
      bucket: "sanitized-config-bucket",
      key: "config/aws.ini",
      region: "eu-central-1",
    });
  });
});
