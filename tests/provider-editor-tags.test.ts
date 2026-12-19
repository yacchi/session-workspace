import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { HostPermissionLedger } from "../src/application/host-permission-ledger";
import { createProviderListSection } from "../src/application/provider-list-section";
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

const SESSION_TAGS = [
  "[sso-session example]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_tags = team-a, ops",
  "",
  "[profile solo]",
  "region = us-east-1",
].join("\n");

const SESSION_BAD_TAG = [
  "[sso-session example]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_tags = BAD!",
  "",
  "[profile solo]",
  "region = us-east-1",
].join("\n");

const SESSION_SOURCES = DECLARING.replace(
  "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
  "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole\nsws_sources = identity-center, s3",
);

const SESSION_UNUSABLE = [
  "[sso-session example]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_tags = team-a",
  "sws_sources = bogus",
  "",
  "[profile solo]",
  "region = us-east-1",
].join("\n");

const NO_SESSIONS = "[profile solo]\nregion = us-east-1";

const PENDING_TAGS_ONLY = [
  "[sso-session team]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = us-east-1",
  "sws_tags = team-a",
  "",
  "[profile solo]",
  "region = us-east-1",
].join("\n");

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;
type LoopbackProviderEntry = Extract<ProviderEntry, { kind: "loopback" }>;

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

const LOOPBACK: LoopbackProviderEntry = {
  id: "loopback-entry",
  name: "Local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8001/config",
};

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

const findWhere = (
  element: FakeElement,
  predicate: (candidate: FakeElement) => boolean,
): FakeElement | null => {
  for (const child of element.children) {
    if (predicate(child)) {
      return child;
    }
    const hit = findWhere(child, predicate);
    if (hit) {
      return hit;
    }
  }
  return null;
};

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = findWhere(element, (candidate) => candidate.id === id);
  if (!found) {
    throw new Error(`missing element #${id}`);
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
  configuration: string | null,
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
  list.setManualConfiguration(
    configuration === null ? null : parseIni(configuration, "tolerant"),
  );
  list.setSettings({
    ...defaultProviderIntegrationSettings(),
    providers,
  });
  return { element, saved };
};

const openAdd = (configuration: string | null): Harness => {
  const ui = harness([], configuration);
  byId(ui.element, "provider-add").dispatch("click");
  return ui;
};

const openExisting = (
  entry: ProviderEntry,
  configuration: string | null,
): Harness => {
  const ui = harness([entry], configuration);
  const details = findWhere(ui.element, (candidate) =>
    candidate.className.split(/\s+/).includes("provider-row-details"),
  );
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

const summaryValue = (element: FakeElement, label: string): string | null => {
  const summary = byId(element, "provider-details-summary");
  const terms = summary.children.filter((child) => child.tagName === "dt");
  const index = terms.findIndex((term) => term.textContent === label);
  if (index < 0) {
    return null;
  }
  return (
    summary.children.filter((child) => child.tagName === "dd")[index]
      ?.textContent ?? null
  );
};

beforeEach(() => {
  installFakeDocument();
  (globalThis as { chrome?: unknown }).chrome = {
    permissions: {
      request: async () => true,
    },
  };
});

afterEach(() => {
  removeFakeDocument();
  delete (globalThis as { chrome?: unknown }).chrome;
});

describe("the provider editor has no Tags field", () => {
  it("shows no tags field for a new provider or an existing one", () => {
    const added = openAdd(NO_SESSIONS);
    expect(
      findWhere(
        added.element,
        (candidate) =>
          candidate.id === "provider-editor-tags" ||
          candidate.id === "provider-editor-tags-ini",
      ),
    ).toBeNull();

    const existing = openExisting(LOOPBACK, NO_SESSIONS);
    expect(
      findWhere(
        existing.element,
        (candidate) =>
          candidate.id === "provider-editor-tags" ||
          candidate.id === "provider-editor-tags-ini",
      ),
    ).toBeNull();
  });

  it("closes an untouched editor without asking, and asks once the name changes", () => {
    const { element } = openExisting(LOOPBACK, NO_SESSIONS);
    byId(element, "provider-editor-cancel").dispatch("click");

    expect(byId(element, "provider-discard-dialog").open).not.toBe(true);

    const changed = openExisting(LOOPBACK, NO_SESSIONS);
    byId(changed.element, "provider-editor-name").value = "Renamed";
    byId(changed.element, "provider-editor-cancel").dispatch("click");

    expect(byId(changed.element, "provider-discard-dialog").open).toBe(true);
  });

  it("saves a loopback provider with neither tags nor sessionTags", async () => {
    const { element, saved } = openExisting(LOOPBACK, NO_SESSIONS);
    await save(element);

    expect(saved).toHaveLength(1);
    const stored = saved[0].find((entry) => entry.id === LOOPBACK.id);
    expect(stored).toBeDefined();
    expect("tags" in stored!).toBe(false);
    expect("sessionTags" in stored!).toBe(false);
  });
});

describe("the session note on a linked provider", () => {
  it("names the declared sources in the note", () => {
    const { element } = openExisting(ENTRY, SESSION_SOURCES);

    const note = byId(element, "provider-editor-ini-s3");
    expect(note.textContent).toContain(copy.iniS3Declared("example"));
    expect(note.hidden).toBe(false);
  });

  it("does not repeat the declared note for a session that declares only tags", () => {
    const { element } = openExisting(ENTRY, SESSION_TAGS);

    expect(byId(element, "provider-editor-ini-s3").textContent).not.toContain(
      copy.iniS3Declared("example"),
    );
  });

  it("locks both source toggles to the declared sources", () => {
    const { element } = openExisting(ENTRY, SESSION_SOURCES);

    const identityCenter = byId(
      element,
      "provider-editor-source-identity-center",
    );
    const s3 = byId(element, "provider-editor-source-s3");
    expect(identityCenter.checked).toBe(true);
    expect(identityCenter.disabled).toBe(true);
    expect(s3.checked).toBe(true);
    expect(s3.disabled).toBe(true);
  });

  it("names an invalid tag in the session note", () => {
    const { element } = openExisting(ENTRY, SESSION_BAD_TAG);

    expect(byId(element, "provider-editor-ini-s3").textContent).toContain(
      copy.iniTagsInvalid("example", "bad!"),
    );
  });

  it("keeps the session's tags when saved while the config file is off", async () => {
    const { element, saved } = openExisting(
      { ...ENTRY, sessionTags: ["team-a", "ops"] },
      null,
    );
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({
        id: ENTRY.id,
        derivedFrom: "example",
        sessionTags: ["team-a", "ops"],
      }),
    );
  });

  it("keeps an empty sessionTags list when saved while the config file is off", async () => {
    const { element, saved } = openExisting(
      { ...ENTRY, sessionTags: [] },
      null,
    );
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({
        id: ENTRY.id,
        derivedFrom: "example",
        sessionTags: [],
      }),
    );
  });

  it("gives a new provider chosen from a session the session's tags and no tags key", async () => {
    const { element, saved } = openAdd(SESSION_UNUSABLE);
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({
        name: "example",
        derivedFrom: "example",
        sessionTags: ["team-a"],
        sources: ["identity-center"],
      }),
    );
    const stored = saved[0].find((entry) => entry.name === "example");
    expect(stored).toBeDefined();
    expect("tags" in stored!).toBe(false);
  });

  it("tells a waiting row whose session has only tags that it is not an S3 source", () => {
    const { element } = harness([], PENDING_TAGS_ONLY);
    const row = findWhere(
      element,
      (candidate) => candidate.dataset.pendingSession === "team",
    );

    expect(row).not.toBeNull();
    expect(row?.children.at(-1)?.textContent).toBe(
      copy.pendingHelpIdentityCenter,
    );
  });

  it("keeps the S3 wording for a waiting row whose session declares S3", () => {
    const { element } = harness([], DECLARING);
    const row = findWhere(
      element,
      (candidate) => candidate.dataset.pendingSession === "example",
    );

    expect(row?.children.at(-1)?.textContent).toBe(copy.pendingHelp);
  });
});

describe("the provider tags shown in the details", () => {
  const openDetails = (element: FakeElement): void => {
    findWhere(element, (candidate) =>
      candidate.className.split(/\s+/).includes("provider-row-details"),
    )?.dispatch("click");
  };

  it("shows the provider name tag for a provider without session tags", () => {
    const { element } = harness([LOOPBACK], NO_SESSIONS);
    openDetails(element);

    expect(summaryValue(element, copy.providerTags)).toBe("local");
  });

  it("shows the session's tags for a linked provider", () => {
    const { element } = harness(
      [{ ...ENTRY, sessionTags: ["team-a", "ops"] }],
      SESSION_TAGS,
    );
    openDetails(element);

    expect(summaryValue(element, copy.providerTags)).toBe("team-a, ops");
  });

  it("shows no tags row when the name has nothing usable for a tag", () => {
    const { element } = harness([{ ...LOOPBACK, name: "!!!" }], NO_SESSIONS);
    openDetails(element);

    expect(summaryValue(element, copy.providerTags)).toBeNull();
  });
});
