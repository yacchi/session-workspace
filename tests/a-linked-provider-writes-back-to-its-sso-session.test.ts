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
} from "../src/domain/provider-integration";
import { exactS3PermissionOrigin } from "../src/domain/s3-configuration";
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

const CORP_SOURCES = CORP.replace(
  "sso_region = us-east-1",
  "sso_region = us-east-1\nsws_sources = identity-center",
);

const DECLARING = [
  "[sso-session example]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_s3_url = s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini",
  "sws_s3_region = us-east-1",
  "sws_s3_profile = default",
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
  list: ProviderListSection;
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
  const list = createProviderListSection({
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
  return { element, list, saved, writes, events };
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

describe("the editor of a linked provider", () => {
  it("has no Tags field and says an edit is written to the session", () => {
    const { element } = openExisting(LINKED, CORP);

    expect(findById(element, "provider-editor-tags")).toBeNull();
    expect(findById(element, "provider-editor-tags-ini")).toBeNull();
    expect(field(element, "ini-s3").textContent).toBe(
      copy.iniWriteBack("corp"),
    );
  });

  it("shows the provider's own S3 fields instead of the declared ones", () => {
    const { element } = openExisting(ENTRY, DECLARING);

    expect(field(element, "source-s3").checked).toBe(false);
    expect(field(element, "source-s3").disabled).toBe(false);
    expect(field(element, "s3-uri").value).toBe("");
    expect(field(element, "ic-fetch-profile").disabled).toBe(false);
    expect(field(element, "ini-s3").textContent).toBe(
      copy.iniWriteBack("example"),
    );
  });

  it.each([
    [
      "no write-back handler is given",
      { appliedText: CORP_SOURCES, onManualWriteBack: null },
      false,
    ],
    ["the configuration was set without its text", {}, true],
  ])(
    "stays locked as before when %s",
    (_label, settings: HarnessOptions, withoutText) => {
      const ui = harness([LINKED], CORP_SOURCES, settings);
      if (withoutText) {
        ui.list.setManualConfiguration(parseIni(CORP_SOURCES, "tolerant"));
      }
      openRow(ui, LINKED.id);

      expect(field(ui.element, "source-s3").disabled).toBe(true);
      expect(field(ui.element, "ini-s3").textContent).toBe(
        copy.iniS3Declared("corp"),
      );
    },
  );
});

describe("saving a linked provider", () => {
  it("keeps the session's sws_tags line and takes its tags", async () => {
    const ui = openExisting(LINKED, CORP);
    await save(ui.element);

    expect(ui.events).toEqual(["save", "write"]);
    expect(savedEntry(ui, LINKED.id)).toMatchObject({
      derivedFrom: "corp",
      sessionTags: ["home"],
    });
    expect(ui.writes).toEqual([CORP]);
  });

  it("renames the session along with the provider", async () => {
    const ui = openExisting(LINKED, CORP);
    type(ui.element, "name", "main");
    await save(ui.element);

    expect(savedEntry(ui, LINKED.id)).toMatchObject({
      name: "main",
      derivedFrom: "main",
      sessionTags: ["home"],
    });
    expect(ui.writes).toEqual([
      CORP.replace("[sso-session corp]", "[sso-session main]").replace(
        "sso_session = corp",
        "sso_session = main",
      ),
    ]);
  });

  it("keeps an empty sws_tags line when renamed", async () => {
    const EMPTY = CORP.replace("sws_tags = home", "sws_tags =");
    const ui = openExisting({ ...LINKED, sessionTags: [] }, EMPTY);
    type(ui.element, "name", "main");
    await save(ui.element);

    expect(savedEntry(ui, LINKED.id)).toMatchObject({
      name: "main",
      derivedFrom: "main",
      sessionTags: [],
    });
    expect(ui.writes).toEqual([
      EMPTY.replace("[sso-session corp]", "[sso-session main]").replace(
        "sso_session = corp",
        "sso_session = main",
      ),
    ]);
  });

  it("refuses a name another provider is linked by", async () => {
    const ui = openExisting(LINKED, CORP, {}, [
      { ...LINKED, id: "s3-other0000", name: "Other", derivedFrom: "main" },
    ]);
    type(ui.element, "name", "main");
    await save(ui.element);

    nothingHappened(ui);
    expect(field(ui.element, "name-error").textContent).toBe(
      copy.iniSessionNameTaken("main"),
    );
  });

  it("refuses a name another session already has", async () => {
    const configuration = [
      CORP,
      "",
      "[sso-session main]",
      "sso_start_url = https://example.awsapps.com/start",
      "sso_region = us-east-1",
    ].join("\n");
    const ui = openExisting(LINKED, configuration);
    type(ui.element, "name", "main");
    await save(ui.element);

    nothingHappened(ui);
    expect(field(ui.element, "name-error").textContent).toBe(
      copy.iniSessionNameTaken("main"),
    );
  });

  it("refuses a name no session can have", async () => {
    const ui = openExisting(LINKED, CORP);
    type(ui.element, "name", "a]b");
    await save(ui.element);

    nothingHappened(ui);
    expect(field(ui.element, "name-error").textContent).toBe(
      copy.iniSessionNameUnusable,
    );
  });

  it("refuses an edit the session cannot hold", async () => {
    const ui = openExisting(LINKED, CORP);
    const s3 = field(ui.element, "source-s3");
    s3.checked = true;
    s3.dispatch("change");
    type(ui.element, "s3-uri", "s3://example-config-bucket/users/roles.ini");
    type(ui.element, "ic-fetch-profile", "nowhere");
    await save(ui.element);

    nothingHappened(ui);
    expect(rowStatus(ui.element, LINKED.id)).toBe(
      copy.iniWriteBackRefused("corp"),
    );
  });

  it("writes nothing when the providers were not saved", async () => {
    const ui = openExisting(LINKED, CORP, { refuseSave: true });
    await save(ui.element);

    expect(ui.saved).toHaveLength(1);
    expect(ui.writes).toEqual([]);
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
      const ui = openExisting(LINKED, CORP, { onManualWriteBack });
      await save(ui.element);

      expect(ui.saved).toHaveLength(1);
      expect(rowStatus(ui.element, LINKED.id)).toBe(
        copy.iniWriteBackFailed("corp"),
      );
    },
  );

  it("keeps the rows busy until the session is written", async () => {
    let finish: (applied: boolean) => void = () => undefined;
    const writes: string[] = [];
    const ui = openExisting(LINKED, CORP, {
      onManualWriteBack: (text) => {
        writes.push(text);
        return new Promise<boolean>((resolve) => {
          finish = resolve;
        });
      },
    });
    await save(ui.element);

    expect(rowDetails(ui.element, LINKED.id).disabled).toBe(true);
    expect(writes).toHaveLength(1);

    finish(true);
    await settled();

    expect(rowDetails(ui.element, LINKED.id).disabled).toBe(false);
  });
});

describe("a linked provider removed from the list", () => {
  it("removes its session from the config file after saving the list", async () => {
    const CORP_WITHOUT_SESSION = [
      "[profile dev]",
      "sso_session = corp",
      "sso_account_id = 210987654321",
      "sso_role_name = ReadOnly",
    ].join("\n");
    const ui = harness([LINKED], CORP);
    rowDetails(ui.element, LINKED.id).dispatch("click");
    byId(ui.element, "provider-details-remove").dispatch("click");
    byId(ui.element, "provider-remove-confirm").dispatch("click");
    await settled();
    await settled();

    expect(ui.events).toEqual(["save", "write"]);
    expect(ui.saved).toEqual([[]]);
    expect(ui.writes).toEqual([CORP_WITHOUT_SESSION]);
  });
});

describe("an unlinked provider renamed to a session of its IAM Identity Center", () => {
  it("is linked on save and asks for the declared bucket only", async () => {
    const ui = openExisting(
      {
        ...ENTRY,
        derivedFrom: null,
        sources: ["identity-center", "s3"],
        bucket: "example-other-bucket",
        key: "roles.ini",
        region: "us-east-1",
        fetchIdentity: { kind: "profile", profileName: "default" },
      },
      DECLARING,
    );
    type(ui.element, "name", "example");
    await save(ui.element);

    expect(requests).toEqual([
      [
        exactS3PermissionOrigin({
          bucket: "example-config-bucket",
          region: "us-east-1",
        }),
      ],
    ]);
    expect(savedEntry(ui, ENTRY.id)).toMatchObject({
      derivedFrom: "example",
      bucket: "example-config-bucket",
    });
    expect(ui.writes).toEqual([]);
  });
});
