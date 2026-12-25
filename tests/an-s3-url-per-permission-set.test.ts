import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  fetchIdentitySignature,
  type FetchIdentityResolution,
} from "../src/domain/fetch-identity-pattern";
import {
  derivedProviderEntry,
  refreshDerivedProviders,
} from "../src/domain/derived-identity-center-providers";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import { parseIni } from "../src/domain/ini";
import {
  organizationProviderEntry,
  validateOrganizationDocument,
  type OrganizationProvider,
} from "../src/domain/organization-document";
import { providerIniExport } from "../src/domain/provider-ini-export";
import {
  defaultProviderIntegrationSettings,
  parseProviderIntegrationSettings,
  providerEntryTarget,
  validateProviderEntry,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import { writeProviderEditBack } from "../src/domain/provider-session-write-back";
import { formatS3Urls, parseS3Urls } from "../src/domain/s3-configuration";
import type { ProviderAuthSummary } from "../src/shared/provider-integration-messages";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

const USER = "users/{sso_attr:localpart}/roles";
const A = "groups/a/roles";
const B = "groups/b/roles";
const s3 = (key: string): string => `s3://example-bucket/${key}`;
const PATTERNS = ["User*", "GroupA", "GroupB"];

const session = (
  urls: string,
  roles = PATTERNS.join(", "),
  extra: string[] = [],
): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    `sws_s3_url = ${urls}`,
    "sws_s3_account_id = 111122223333",
    `sws_s3_role_name = ${roles}`,
    ...extra,
    "",
  ].join("\n");

const read = (text: string) =>
  parseIni(text, "tolerant", { allowNoProfiles: true });
const connectionOf = (text: string) => {
  const connection = identityCenterConnectionsOfIni(read(text))[0];
  if (connection === undefined) throw new Error("no connection");
  return connection;
};
const problemOf = (text: string) => {
  const declared = connectionOf(text).s3;
  return declared.kind === "invalid" ? declared.problem : declared.kind;
};
const keyOf = (text: string) => {
  const declared = connectionOf(text).s3;
  return declared.kind === "declared" ? declared.source.key : declared;
};

const LIST = session([USER, A, B].map(s3).join(", "));

const entry = (overrides: Partial<S3Entry> = {}): S3Entry => ({
  id: "s3-entry000",
  name: "corp",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-bucket",
  key: [USER, A, B],
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: { accountId: "111122223333", rolePatterns: [...PATTERNS] },
  derivedFrom: null,
  ...overrides,
});

describe("sws_s3_url with one URL per permission set", () => {
  it("keeps the URLs in the order of the patterns", () => {
    expect(keyOf(LIST)).toEqual([USER, A, B]);
  });

  it("reads one URL for every pattern, and does not split a comma inside a key", () => {
    expect(keyOf(session(s3(A)))).toBe(A);
    expect(keyOf(session(s3("a,b.ini")))).toBe("a,b.ini");
    expect(
      keyOf(session(`${s3("a,b.ini")},${s3("c, d")}`, "GroupA, GroupB")),
    ).toEqual(["a,b.ini", "c, d"]);
  });

  it("holds identical URLs as one", () => {
    expect(keyOf(session([A, A, A].map(s3).join(", ")))).toBe(A);
  });

  it.each([
    ["fewer URLs", [USER, A].map(s3).join(", "), "url-count-differs"],
    ["more URLs", [USER, A, B, A].map(s3).join(", "), "url-count-differs"],
    ["a count hidden by equal URLs", `${s3(A)}, ${s3(A)}`, "url-count-differs"],
    ["a trailing comma", `${[USER, A, B].map(s3).join(", ")},`, "url-invalid"],
    ["an empty element", `${s3(USER)},, ${s3(A)}, ${s3(B)}`, "url-invalid"],
    [
      "another bucket",
      `${s3(USER)}, ${s3(A)}, s3://other-bucket/x`,
      "urls-differ",
    ],
    [
      "another region",
      ["us-east-1", "us-west-2", "us-east-1"]
        .map((region) => `https://example-bucket.s3.${region}.amazonaws.com/x`)
        .join(", "),
      "urls-differ",
    ],
    [
      "an unknown variable in a later URL",
      `${s3(USER)}, ${s3(A)}, ${s3("{nope}")}`,
      "key-variable-invalid",
    ],
  ])("refuses %s", (_, urls, problem) => {
    expect(problemOf(session(urls))).toBe(problem);
  });

  it("round-trips keys that end in a comma or contain a separator", () => {
    const keys = ["a,", "b,s3://x", "c, ", "d%2C"];
    expect(
      parseS3Urls(formatS3Urls({ bucket: "example-bucket", key: keys })),
    ).toMatchObject({ ok: true, keys });
  });

  it("exports the list and reads back an equal provider", () => {
    const made = derivedProviderEntry(connectionOf(LIST), []);
    const again = derivedProviderEntry(
      connectionOf(providerIniExport([made], null)),
      [],
    );
    expect({ ...again, id: made.id }).toEqual(made);
  });

  it("writes every URL back when only a later one changed", () => {
    const current = entry({ derivedFrom: "corp" });
    const result = writeProviderEditBack(LIST, current, {
      ...current,
      key: [USER, A, "groups/b/moved"],
    });
    expect(result.ok && keyOf(result.text)).toEqual([
      USER,
      A,
      "groups/b/moved",
    ]);
    const untouched = writeProviderEditBack(LIST, current, {
      ...current,
      enabled: false,
    });
    expect(untouched.ok && untouched.text).toBe(LIST);
  });

  it("updates a linked provider when a later URL changes", () => {
    const settings = {
      ...defaultProviderIntegrationSettings(),
      providers: [entry({ derivedFrom: "corp" })],
    };
    expect(refreshDerivedProviders(settings, read(LIST)).updated).toEqual([]);
    expect(
      refreshDerivedProviders(
        settings,
        read(LIST.replace("groups/b", "groups/c")),
      ).updated,
    ).toEqual(["s3-entry000"]);
  });
});

describe("a stored S3 key", () => {
  it("loads unchanged as one key or one key per pattern", () => {
    for (const key of [A, [USER, A, B]]) {
      const settings = {
        schemaVersion: 2,
        providers: [entry({ key })],
      };
      expect(parseProviderIntegrationSettings(settings)).toEqual(settings);
    }
  });

  it("is refused when the counts differ", () => {
    expect(validateProviderEntry(entry({ key: [USER, A] }))).toBe(false);
    expect(validateProviderEntry(entry({ fetchIdentity: null }))).toBe(false);
    expect(validateProviderEntry(entry({ key: [A, A, A] }))).toBe(false);
  });

  it("names every URL in its target", () => {
    expect(providerEntryTarget(entry())).not.toBe(
      providerEntryTarget(entry({ key: [USER, B, A] })),
    );
  });

  it("in an organization document must match the patterns before equal keys collapse", () => {
    const provider = (key: string[]): OrganizationProvider => {
      const { name, kind, sources, region, bucket, awsDeployment } = entry();
      return {
        id: "roles",
        strength: "fixed",
        name,
        kind,
        sources,
        region,
        bucket,
        key,
        awsDeployment,
        fetchIdentity: entry().fetchIdentity,
      };
    };
    const valid = (key: string[]) =>
      validateOrganizationDocument({ version: 1, providers: [provider(key)] });
    expect(valid([USER, A, B])).toBe(true);
    expect(valid([A, A, A])).toBe(true);
    expect(organizationProviderEntry(provider([A, A, A])).key).toBe(A);
    expect(valid([A, A])).toBe(false);
    expect(valid([])).toBe(false);
  });
});

describe("the provider editor", () => {
  const copy = providerCopy("en");
  const originalFetch = globalThis.fetch;
  beforeEach(() => {
    installFakeDocument();
    (globalThis as { chrome?: unknown }).chrome = {
      permissions: { request: async () => true },
    };
    globalThis.fetch = async () => new Response(null, { status: 403 });
  });
  afterEach(() => {
    removeFakeDocument();
    delete (globalThis as { chrome?: unknown }).chrome;
    globalThis.fetch = originalFetch;
  });

  const all = (element: FakeElement): FakeElement[] => [
    element,
    ...element.children.flatMap(all),
  ];

  const open = (
    stored: S3Entry,
    options: { ini?: string; resolution?: FetchIdentityResolution } = {},
  ) => {
    const saved: S3Entry[] = [];
    const list = createProviderListSection({
      locale: "en",
      onSave: async (next) => {
        saved.push(next[0] as S3Entry);
        return { ...defaultProviderIntegrationSettings(), providers: next };
      },
      onListAssignedRoles: async () => ["UserExample", "GroupA"],
    });
    const element = list.element as unknown as FakeElement;
    if (options.ini !== undefined)
      list.setManualConfiguration(read(options.ini));
    list.setSettings({
      ...defaultProviderIntegrationSettings(),
      providers: [stored],
    });
    const auth: ProviderAuthSummary = {
      schemaVersion: 1,
      providerId: stored.id,
      method: "identity-center",
      phase: null,
      approval: null,
      authState: "connected",
      expiresAt: null,
      failureCode: null,
      originsGranted: true,
      signedIn: {
        email: null,
        name: null,
        identityStoreUserId: null,
        awsAccessAttributes: { localpart: "example" },
      },
      fetchIdentity: options.resolution ?? null,
    };
    list.setAuths([auth]);
    const byId = (id: string): FakeElement => {
      const found = all(element).find((node) => node.id === id);
      if (!found) throw new Error(`missing element #${id}`);
      return found;
    };
    all(element)
      .find((node) => node.className === "provider-row-details")
      ?.dispatch("click");
    byId("provider-details-edit").dispatch("click");
    const row = (index: number, part: string) =>
      byId(`provider-editor-s3-row-${index}${part}`);
    const type = (control: FakeElement, value: string): void => {
      control.value = value;
      control.dispatch("input");
    };
    const check = (id: string, checked: boolean): void => {
      byId(id).checked = checked;
      byId(id).dispatch("change");
    };
    const save = async (): Promise<void> => {
      byId("provider-editor-save").dispatch("click");
      for (let turn = 0; turn < 3; turn += 1)
        await new Promise((resolve) => setTimeout(resolve, 0));
    };
    const target = (): string =>
      all(element)
        .filter((node) => node.className.includes("provider-details-target"))
        .flatMap(all)
        .map((node) => node.textContent ?? "")
        .join("");
    return { saved, byId, row, type, check, save, target };
  };

  const resolved = (
    roleName: string,
    pattern: string,
    patterns = PATTERNS,
  ): FetchIdentityResolution => ({
    signature: fetchIdentitySignature("111122223333", patterns),
    accountId: "111122223333",
    outcome: { kind: "resolved", roleName, pattern },
  });

  it("keeps one URL field for one URL, and saves rows as pairs", async () => {
    const ui = open(
      entry({
        key: A,
        fetchIdentity: {
          accountId: "111122223333",
          rolePatterns: ["User*", "GroupA"],
        },
      }),
    );
    expect(ui.byId("provider-editor-s3-per-role").checked).toBe(false);
    expect(ui.byId("provider-editor-s3-rows").hidden).toBe(true);

    ui.check("provider-editor-s3-per-role", true);
    expect(ui.row(2, "-role").value).toBe("GroupA");
    ui.type(ui.row(1, "-uri"), s3(USER));
    ui.byId("provider-editor-s3-row-add").dispatch("click");
    ui.type(ui.row(3, "-role"), "GroupB");
    ui.type(ui.row(3, "-uri"), s3(B));
    await ui.save();

    expect(ui.saved[0]).toEqual(entry());
  });

  it("opens a list as rows and removes a pattern with its own URL", async () => {
    const ui = open(entry());
    expect(ui.byId("provider-editor-s3-per-role").checked).toBe(true);
    ui.row(2, "-remove").dispatch("click");
    await ui.save();

    expect(ui.saved[0]?.key).toEqual([USER, B]);
    expect(ui.saved[0]?.fetchIdentity?.rolePatterns).toEqual([
      "User*",
      "GroupB",
    ]);
  });

  it("refuses an incomplete row and another bucket at that row", async () => {
    const ui = open(entry());
    ui.type(ui.row(2, "-uri"), "");
    await ui.save();
    expect(ui.row(2, "-uri").getAttribute("aria-invalid")).toBe("true");

    ui.type(ui.row(2, "-uri"), "s3://other-bucket/x");
    await ui.save();
    expect(ui.row(2, "-uri-error").textContent).toBe(copy.s3UrlsDiffer);

    ui.type(ui.row(2, "-uri"), s3(A));
    ui.type(ui.row(3, "-role"), "GroupB, GroupC");
    await ui.save();
    expect(ui.row(3, "-role").getAttribute("aria-invalid")).toBe("true");
    expect(ui.saved).toEqual([]);
  });

  it("fills the row last used from the assigned permission sets", async () => {
    const ui = open(entry());
    ui.row(2, "-role").dispatch("focus");
    const choice = ui.byId("provider-editor-ic-fetch-role-choice");
    choice.value = "UserExample";
    choice.dispatch("change");
    expect(ui.row(2, "-role").value).toBe("UserExample");
    expect(ui.row(1, "-role").value).toBe("User*");
  });

  it("adds a row for a picked permission set when no row was used", () => {
    const ui = open(entry());
    const choice = ui.byId("provider-editor-ic-fetch-role-choice");
    choice.value = "UserExample";
    choice.dispatch("change");
    expect(ui.row(3, "-role").value).toBe("GroupB");
    expect(ui.row(3, "-uri").value).toBe(s3(B));
    expect(ui.row(4, "-role").value).toBe("UserExample");
    expect(ui.row(4, "-uri").value).toBe("");
  });

  it("gives the rows back when separate URLs are turned off and on again", () => {
    const ui = open(entry());
    ui.check("provider-editor-s3-per-role", false);
    expect(ui.byId("provider-editor-ic-fetch-role").value).toBe(
      PATTERNS.join(", "),
    );
    ui.check("provider-editor-s3-per-role", true);
    expect(ui.row(3, "-uri").value).toBe(s3(B));
  });

  it("saves a valid provider when the S3 source is turned off", async () => {
    const ui = open(entry());
    ui.check("provider-editor-source-s3", false);
    expect(ui.byId("provider-editor-ic-fetch-role-choice").disabled).toBe(true);
    ui.type(ui.byId("provider-editor-ic-fetch-account"), "123456789012");
    await ui.save();
    expect(ui.saved).toHaveLength(1);
    expect(validateProviderEntry(ui.saved[0])).toBe(true);
    expect(ui.saved[0]?.key).toEqual([USER, A, B]);
    expect(ui.saved[0]?.fetchIdentity).toEqual({
      accountId: "123456789012",
      rolePatterns: PATTERNS,
    });
  });

  it("shows the list of an [sso-session] as locked rows", () => {
    const ui = open(entry({ key: A, derivedFrom: "corp" }), { ini: LIST });
    expect(ui.row(3, "-uri").value).toBe(s3(B));
    expect(ui.row(3, "-uri").disabled).toBe(true);
    expect(ui.byId("provider-editor-s3-row-add").disabled).toBe(true);
  });

  it("shows the S3 path of the chosen permission set, filled in", () => {
    const shown = open(entry(), {
      resolution: resolved("UserExample", "User*"),
    }).target();
    expect(shown).toContain(s3("users/example/roles"));
    expect(shown).not.toContain(s3(A));
  });

  it("shows every configured path before a choice, or when the choice is for other patterns", () => {
    for (const resolution of [
      undefined,
      resolved("GroupA", "GroupA", ["GroupA", "GroupB"]),
    ]) {
      const shown = open(entry(), { resolution }).target();
      for (const key of [USER, A, B]) expect(shown).toContain(s3(key));
    }
  });
});
