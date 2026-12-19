import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import {
  createProviderListSection,
  type ProviderListSection,
} from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import { parseIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  withSessionTags,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const copy = providerCopy("en");

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const CORP = [
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start/",
  "sso_region = us-east-1",
  "sws_tags = home",
  "",
  "[profile dev]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = ReadOnly",
].join("\n");

const OTHER = "[profile default]\nregion = us-east-1";

const LINKED: S3ProviderEntry = {
  id: "s3-corp00000",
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
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: "corp",
  sessionTags: ["home"],
};

const LAB: S3ProviderEntry = withSessionTags(
  {
    ...LINKED,
    id: "s3-lab0000000",
    name: "lab",
    derivedFrom: null,
    awsDeployment: {
      kind: "identity-center",
      startUrl: "https://other.awsapps.com/start",
      oidcRegion: "eu-west-1",
    },
  },
  null,
);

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

const REPEATED = [
  CORP,
  "",
  "[sso-session corp]",
  "sso_start_url = https://example.awsapps.com/start/",
  "sso_region = us-east-1",
].join("\n");

let requests: string[][] = [];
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
  writes: string[];
  events: string[];
}

interface HarnessOptions {
  appliedText?: string | null;
  onManualWriteBack?: ((text: string) => Promise<boolean>) | null;
  refuseSave?: boolean;
}

const harness = (
  providers: ProviderEntry[],
  configuration: string,
  settings: HarnessOptions = {},
): Harness => {
  const saved: ProviderEntry[][] = [];
  const writes: string[] = [];
  const events: string[] = [];
  const appliedText =
    settings.appliedText === undefined ? configuration : settings.appliedText;
  const writeBack =
    settings.onManualWriteBack === undefined
      ? async (text: string): Promise<boolean> => {
          events.push("write");
          writes.push(text);
          list.setManualConfiguration(parseIni(text, "tolerant"), text);
          return true;
        }
      : settings.onManualWriteBack;
  const list: ProviderListSection = createProviderListSection({
    locale: "en",
    hostPermissions: ledger,
    onSave: async (next) => {
      events.push("save");
      saved.push(next);
      if (settings.refuseSave) {
        return null;
      }
      return { ...defaultProviderIntegrationSettings(), providers: next };
    },
    ...(writeBack === null ? {} : { onManualWriteBack: writeBack }),
  });
  const element = asFake(list.element);
  if (appliedText === null) {
    list.setManualConfiguration(parseIni(configuration, "tolerant"));
  } else {
    list.setManualConfiguration(
      parseIni(configuration, "tolerant"),
      appliedText,
    );
  }
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers,
  });
  return { element, saved, writes, events };
};

const rowOf = (element: FakeElement, providerId: string): FakeElement => {
  const row = findByClass(element, "provider-card").find(
    (card) => card.dataset.providerId === providerId,
  );
  if (!row) {
    throw new Error(`missing row ${providerId}`);
  }
  return row;
};

const rowDetails = (element: FakeElement, providerId: string): FakeElement => {
  const details = findByClass(
    rowOf(element, providerId),
    "provider-row-details",
  )[0];
  if (!details) {
    throw new Error("the row has no details control");
  }
  return details;
};

const rowStatus = (element: FakeElement, providerId: string): string =>
  findByClass(rowOf(element, providerId), "provider-row-status")[0]
    ?.textContent ?? "";

const openRow = (ui: Harness, providerId: string): Harness => {
  rowDetails(ui.element, providerId).dispatch("click");
  byId(ui.element, "provider-details-edit").dispatch("click");
  return ui;
};

const openExisting = (
  entry: ProviderEntry,
  configuration: string,
  settings: HarnessOptions = {},
  others: ProviderEntry[] = [],
): Harness =>
  openRow(harness([entry, ...others], configuration, settings), entry.id);

const field = (element: FakeElement, name: string): FakeElement =>
  byId(element, `provider-editor-${name}`);

const type = (element: FakeElement, name: string, value: string): void => {
  const input = field(element, name);
  input.value = value;
  input.dispatch("input");
};

const save = async (element: FakeElement): Promise<void> => {
  byId(element, "provider-editor-save").dispatch("click");
  await settled();
  await settled();
};

const savedEntry = (ui: Harness, id: string): ProviderEntry | undefined =>
  ui.saved.at(-1)?.find((entry) => entry.id === id);

const nothingHappened = (ui: Harness): void => {
  expect(ui.saved).toEqual([]);
  expect(ui.writes).toEqual([]);
  expect(requests).toEqual([]);
};

const removeProvider = async (
  ui: Harness,
  providerId: string,
): Promise<string> => {
  rowDetails(ui.element, providerId).dispatch("click");
  byId(ui.element, "provider-details-remove").dispatch("click");
  const message = byId(ui.element, "provider-remove-message").textContent ?? "";
  byId(ui.element, "provider-remove-confirm").dispatch("click");
  await settled();
  await settled();
  return message;
};

beforeEach(() => {
  installFakeDocument();
  requests = [];
  (globalThis as { chrome?: unknown }).chrome = {
    permissions: {
      request: async ({ origins }: { origins?: string[] }) => {
        requests.push(origins ?? []);
        return true;
      },
    },
  };
  globalThis.fetch = (async () =>
    new Response(null, { status: 403 })) as typeof fetch;
});

afterEach(() => {
  removeFakeDocument();
  delete (globalThis as { chrome?: unknown }).chrome;
  globalThis.fetch = originalFetch;
});

describe("a provider made on the page is written to the config file", () => {
  it("links an unlinked provider to a new session and writes it after the list is saved", async () => {
    const ui = openExisting(LAB, CORP);
    await save(ui.element);

    expect(ui.events).toEqual(["save", "write"]);
    expect(savedEntry(ui, LAB.id)).toMatchObject({ derivedFrom: "lab" });
    expect(savedEntry(ui, LAB.id)).not.toHaveProperty("sessionTags");
    expect(savedEntry(ui, LAB.id)).not.toHaveProperty("tags");
    expect(ui.writes).toEqual([
      `${CORP}\n\n[sso-session lab]\nsso_start_url = https://other.awsapps.com/start\nsso_region = eu-west-1\nsws_sources = identity-center\n`,
    ]);
  });

  it("writes a linked provider whose section was removed from the text back as a new section", async () => {
    const ui = openExisting(LINKED, OTHER);
    await save(ui.element);

    expect(ui.events).toEqual(["save", "write"]);
    expect(savedEntry(ui, LINKED.id)).toMatchObject({ derivedFrom: "corp" });
    expect(savedEntry(ui, LINKED.id)).not.toHaveProperty("sessionTags");
    expect(ui.writes).toEqual([
      `${OTHER}\n\n[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\nsws_sources = identity-center\n`,
    ]);
  });

  it("keeps a stale link unlinked when a session on the same IAM Identity Center declares the provider", async () => {
    const ui = openExisting(
      { ...ENTRY, derivedFrom: "gone", sessionTags: ["work"] },
      DECLARING,
    );
    await save(ui.element);

    expect(ui.events).toEqual(["save"]);
    expect(ui.writes).toEqual([]);
    expect(savedEntry(ui, ENTRY.id)).toMatchObject({ derivedFrom: null });
    expect(savedEntry(ui, ENTRY.id)).not.toHaveProperty("sessionTags");
  });

  it("refuses a name no session can have and saves nothing", async () => {
    const ui = openExisting(LAB, CORP);
    type(ui.element, "name", "a]b");
    await save(ui.element);

    nothingHappened(ui);
    expect(field(ui.element, "name-error").textContent).toBe(
      copy.iniSessionNameUnusable,
    );
  });

  it("refuses a name another session already has and saves nothing", async () => {
    const configuration = [
      CORP,
      "",
      "[sso-session lab]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = us-east-1",
    ].join("\n");
    const ui = openExisting(LAB, configuration);
    await save(ui.element);

    nothingHappened(ui);
    expect(field(ui.element, "name-error").textContent).toBe(
      copy.iniSessionNameTaken("lab"),
    );
  });

  it("refuses a section written twice and saves nothing", async () => {
    const ui = openExisting(LINKED, REPEATED);
    await save(ui.element);

    nothingHappened(ui);
    expect(rowStatus(ui.element, LINKED.id)).toBe(
      copy.iniWriteBackRefused("corp"),
    );
  });

  it.each<[string, HarnessOptions]>([
    [
      "no write-back handler is given",
      { appliedText: CORP, onManualWriteBack: null },
    ],
    ["the configuration was set without its text", { appliedText: null }],
  ])("does not touch the config file when %s", async (_label, settings) => {
    const ui = openExisting(LAB, CORP, settings);
    await save(ui.element);

    expect(ui.saved).toHaveLength(1);
    expect(ui.writes).toEqual([]);
    expect(savedEntry(ui, LAB.id)).toMatchObject({ derivedFrom: null });
  });

  it.each([
    ["resolves false", async () => false],
    [
      "rejects",
      async (): Promise<boolean> => {
        throw new Error("unavailable");
      },
    ],
  ])(
    "says the session was not written when the handler %s",
    async (_label, onManualWriteBack) => {
      const ui = openExisting(LAB, CORP, { onManualWriteBack });
      await save(ui.element);

      expect(ui.saved).toHaveLength(1);
      expect(rowStatus(ui.element, LAB.id)).toBe(
        copy.iniWriteBackFailed("lab"),
      );
      expect(byId(ui.element, "provider-add").disabled).toBe(false);
    },
  );

  it("asks to remove the session of a linked provider", async () => {
    const ui = harness([LINKED], CORP);
    const message = await removeProvider(ui, LINKED.id);

    expect(message).toContain(copy.providerRemoveSession("corp"));
    expect(ui.events).toEqual(["save", "write"]);
  });

  it.each<[string, ProviderEntry, string]>([
    ["an unlinked provider", LAB, CORP],
    [
      "a provider whose session is missing",
      { ...LINKED, derivedFrom: "gone" },
      OTHER,
    ],
  ])(
    "does not name a section or write the config file when removing %s",
    async (_label, entry, configuration) => {
      const ui = harness([entry], configuration);
      rowDetails(ui.element, entry.id).dispatch("click");
      byId(ui.element, "provider-details-remove").dispatch("click");
      const message = byId(ui.element, "provider-remove-message").textContent;
      expect(message).not.toContain("[sso-session");
      byId(ui.element, "provider-remove-confirm").dispatch("click");
      await settled();
      await settled();

      expect(ui.saved).toEqual([[]]);
      expect(ui.writes).toEqual([]);
    },
  );

  it("keeps a provider whose session is written twice and saves nothing", async () => {
    const ui = harness([LINKED], REPEATED);
    await removeProvider(ui, LINKED.id);

    expect(ui.saved).toEqual([]);
    expect(ui.writes).toEqual([]);
    expect(rowStatus(ui.element, LINKED.id)).toBe(
      copy.iniWriteBackRefused("corp"),
    );
    expect(() => rowOf(ui.element, LINKED.id)).not.toThrow();
  });

  it("says the session was not written when removing its section fails", async () => {
    const ui = harness([LINKED], CORP, {
      onManualWriteBack: async () => {
        throw new Error("unavailable");
      },
    });
    await removeProvider(ui, LINKED.id);

    expect(ui.saved).toEqual([[]]);
    const status = findByClass(
      byId(ui.element, "provider-list-status"),
      "provider-list-status-text",
    )[0];
    expect(status?.textContent).toBe(copy.iniWriteBackFailed("corp"));
    expect(byId(ui.element, "provider-add").disabled).toBe(false);
  });
});
