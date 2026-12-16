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
  "sws_s3_profile = default",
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
  "sws_s3_profile = default",
  "sws_s3_profile = default\nsws_sources = identity-center, s3",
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

const parentOf = (
  root: FakeElement,
  target: FakeElement,
): FakeElement | null => {
  for (const child of root.children) {
    if (child === target) {
      return root;
    }
    const hit = parentOf(child, target);
    if (hit) {
      return hit;
    }
  }
  return null;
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

const tagsInput = (element: FakeElement): FakeElement =>
  byId(element, "provider-editor-tags");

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

describe("the Tags field on a loopback or S3 provider", () => {
  it("trims and lowercases the tags and drops repeats", async () => {
    const { element, saved } = openExisting(LOOPBACK, NO_SESSIONS);
    tagsInput(element).value = " Prod , prod ";
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({ id: LOOPBACK.id, tags: ["prod"] }),
    );
  });

  it("blocks the save on an invalid tag and names the field", async () => {
    const { element, saved } = openExisting(LOOPBACK, NO_SESSIONS);
    tagsInput(element).value = "Prod!";
    await save(element);

    expect(saved).toHaveLength(0);
    expect(byId(element, "provider-editor-tags-error").textContent).toBe(
      copy.tagAddInvalid,
    );
    expect(tagsInput(element).getAttribute("aria-invalid")).toBe("true");
  });

  it("blocks the save on a seventeenth distinct tag", async () => {
    const { element, saved } = openExisting(LOOPBACK, NO_SESSIONS);
    tagsInput(element).value = Array.from(
      { length: 17 },
      (_, index) => `t${index + 1}`,
    ).join(", ");
    await save(element);

    expect(saved).toHaveLength(0);
    expect(byId(element, "provider-editor-tags-error").textContent).toBe(
      copy.providerTagsTooMany(16),
    );
  });

  it("removes the tags key when the field is cleared", async () => {
    const { element, saved } = openExisting(
      { ...LOOPBACK, tags: ["prod"] },
      NO_SESSIONS,
    );
    tagsInput(element).value = "";
    await save(element);

    expect(saved).toHaveLength(1);
    const stored = saved[0].find((entry) => entry.id === LOOPBACK.id);
    expect(stored).toBeDefined();
    expect("tags" in stored!).toBe(false);
  });

  it("asks before discarding an unsaved change to the Tags value", () => {
    const { element } = openExisting(LOOPBACK, NO_SESSIONS);
    tagsInput(element).value = "other";
    byId(element, "provider-editor-cancel").dispatch("click");

    expect(byId(element, "provider-discard-dialog").open).toBe(true);
  });
});

describe("the Tags field for each kind of provider", () => {
  it("is hidden for the AWS projects kind, and the projects kind saves no tags", async () => {
    const { element, saved } = openAdd(NO_SESSIONS);
    byId(element, "provider-editor-kind").value = "project";
    byId(element, "provider-editor-kind").dispatch("change");
    const label = parentOf(element, tagsInput(element));
    const field = label === null ? null : parentOf(element, label);

    expect(field?.hidden).toBe(true);
    tagsInput(element).value = "prod";
    await save(element);

    const stored = saved.at(-1)?.find((entry) => entry.kind === "project");
    expect(stored).toBeDefined();
    expect("tags" in stored!).toBe(false);
  });
});

describe("the Tags declared by an [sso-session]", () => {
  it("locks the Tags field to the declared tags and says where they come from", async () => {
    const { element, saved } = openExisting(ENTRY, SESSION_TAGS);

    expect(tagsInput(element).disabled).toBe(true);
    expect(tagsInput(element).value).toBe("team-a, ops");
    expect(byId(element, "provider-editor-tags-ini").textContent).toBe(
      copy.iniS3Declared("example"),
    );

    tagsInput(element).value = "other";
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({ id: ENTRY.id, tags: ["team-a", "ops"] }),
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

  it("gives a new provider chosen from that session the session's tags", async () => {
    const { element, saved } = openAdd(SESSION_UNUSABLE);
    byId(element, "provider-editor-name").value = "Team";
    await save(element);

    expect(saved).toHaveLength(1);
    expect(saved[0]).toContainEqual(
      expect.objectContaining({
        name: "Team",
        derivedFrom: "example",
        tags: ["team-a"],
        sources: ["identity-center"],
      }),
    );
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

describe("the Tags shown in the details", () => {
  it("lists an entry's tags in its summary", () => {
    const { element } = harness([{ ...LOOPBACK, tags: ["prod"] }], NO_SESSIONS);
    findWhere(element, (candidate) =>
      candidate.className.split(/\s+/).includes("provider-row-details"),
    )?.dispatch("click");
    const summary = byId(element, "provider-details-summary");
    const terms = summary.children.filter((child) => child.tagName === "dt");
    const index = terms.findIndex(
      (term) => term.textContent === copy.providerTags,
    );

    expect(index).toBeGreaterThanOrEqual(0);
    expect(
      summary.children.filter((child) => child.tagName === "dd")[index]
        ?.textContent,
    ).toBe("prod");
  });
});
