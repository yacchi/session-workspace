import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createOrganizationReviewView } from "../src/application/organization-review-view";
import { organizationCopy } from "../src/application/organization-copy";
import { providerCopy } from "../src/application/provider-ui";
import type { OrganizationDocument } from "../src/domain/organization-document";
import type { Locale } from "../src/domain/locale";
import {
  type FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const byClass = (root: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of root.children) {
    if (child.className === name) found.push(child);
    found.push(...byClass(child, name));
  }
  return found;
};

const groupOf = (root: FakeElement, name: string): FakeElement | undefined =>
  root.children.find((child) => child.dataset.group === name);

const rowsOf = (root: FakeElement, group: string): FakeElement[] =>
  byClass(groupOf(root, group) as FakeElement, "organization-review-row");

const cellsOf = (row: FakeElement) => ({
  label: byClass(row, "organization-review-label")[0].textContent,
  value: byClass(row, "organization-review-value")[0].textContent,
  strength: byClass(row, "organization-review-strength")[0].textContent,
});

const fullDocument = (
  overrides: Partial<OrganizationDocument> = {},
): OrganizationDocument => ({
  version: 1,
  settings: {
    theme: { strength: "recommended", value: "dark" },
    autoRefreshIntervalMinutes: { strength: "fixed", value: 60 },
    renewBeforeMinutes: { strength: "fixed", value: 15 },
    consoleEnhancements: { tabGrouping: { strength: "fixed", value: true } },
  },
  tagRules: [
    {
      tag: "prod",
      listed: "always",
      color: "#d13212",
      priority: 5,
      strength: "fixed",
    },
  ],
  providers: [
    {
      id: "roles",
      strength: "recommended",
      kind: "s3",
      name: "Team roles",
      sources: ["identity-center", "s3"],
      region: "us-east-1",
      bucket: "example-config",
      key: "roles.ini",
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start",
        oidcRegion: "us-east-1",
      },
      fetchIdentity: {
        kind: "assignment",
        accountId: "111122223333",
        roleName: "ConfigReader",
      },
    },
  ],
  script: { source: "return input;" },
  ...overrides,
});

const createView = (locale: Locale = "en") =>
  createOrganizationReviewView({ locale });

const show = (
  view: ReturnType<typeof createView>,
  document: OrganizationDocument,
  installedScriptSha256: string | null = null,
  scriptSha256: string | null = null,
) => view.show({ document, installedScriptSha256, scriptSha256 });

describe("organization review view", () => {
  beforeEach(() => {
    installFakeDocument();
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("renders a settings row per specified setting in document order", () => {
    const view = createView();
    show(view, fullDocument());
    const root = view.element as unknown as FakeElement;

    const rows = rowsOf(root, "settings").map(cellsOf);
    expect(rows).toEqual([
      {
        label: providerCopy("en").themeLabel,
        value: providerCopy("en").themeNames.dark,
        strength: organizationCopy("en").recommended,
      },
      {
        label: providerCopy("en").autoRefreshLabel,
        value: providerCopy("en").autoRefreshNames["60"],
        strength: organizationCopy("en").fixed,
      },
      {
        label: providerCopy("en").renewBeforeMinutesLabel,
        value: "15",
        strength: organizationCopy("en").fixed,
      },
      {
        label: providerCopy("en").consoleEnhancementNames.tabGrouping,
        value: providerCopy("en").effectiveRenewOn,
        strength: organizationCopy("en").fixed,
      },
    ]);
  });

  it("prints a locale value as its name and the system choice as the browser match", () => {
    const view = createView();
    show(
      view,
      fullDocument({
        settings: {
          locale: { strength: "fixed", value: "ja" },
          sameAccountSwitching: { strength: "fixed", value: false },
        },
        tagRules: undefined,
        providers: undefined,
        script: undefined,
      }),
    );
    const root = view.element as unknown as FakeElement;
    const values = rowsOf(root, "settings").map((row) => cellsOf(row).value);
    expect(values).toEqual(["日本語", providerCopy("en").effectiveRenewOff]);

    show(
      view,
      fullDocument({
        settings: { locale: { strength: "fixed", value: "system" } },
        tagRules: undefined,
        providers: undefined,
        script: undefined,
      }),
    );
    expect(cellsOf(rowsOf(root, "settings")[0]).value).toBe(
      providerCopy("en").localeSystem,
    );
  });

  it("renders the tag swatch colour and priority beside the listing", () => {
    const view = createView();
    show(view, fullDocument());
    const root = view.element as unknown as FakeElement;
    const row = rowsOf(root, "tagRules")[0];

    expect(cellsOf(row)).toEqual({
      label: "prod",
      value: providerCopy("en").tagListingNames.always,
      strength: organizationCopy("en").fixed,
    });
    const swatch = byClass(row, "organization-review-swatch")[0];
    expect(swatch.style.properties.get("background-color")).toBe("#d13212");
    expect(byClass(row, "organization-review-priority")[0].textContent).toBe(
      `${providerCopy("en").tagRulePriority}: 5`,
    );
  });

  it("shows the provider target and strength", () => {
    const view = createView();
    show(view, fullDocument());
    const root = view.element as unknown as FakeElement;

    expect(cellsOf(rowsOf(root, "providers")[0])).toEqual({
      label: "Team roles",
      value:
        "https://example.awsapps.com/start · s3://example-config/roles.ini",
      strength: organizationCopy("en").recommended,
    });
  });

  it("sets document text verbatim and never through innerHTML", () => {
    const hostile = "<img src=x onerror=alert(1)>";
    const script = "<script>alert(1)</script>";
    const view = createView();
    show(
      view,
      fullDocument({
        tagRules: [{ tag: hostile, listed: "search", strength: "fixed" }],
        providers: [
          {
            ...fullDocument().providers![0],
            name: hostile,
          },
        ],
        script: { source: script },
      }),
    );
    const root = view.element as unknown as FakeElement;

    expect(cellsOf(rowsOf(root, "tagRules")[0]).label).toBe(hostile);
    expect(cellsOf(rowsOf(root, "providers")[0]).label).toBe(hostile);
    const code = byClass(root, "organization-review-script")[0].children[0];
    expect(code.textContent).toBe(script);
    const everyNode = [root, ...byClass(root, "organization-review-row")];
    for (const node of everyNode) expect("innerHTML" in node).toBe(false);
  });

  it("shows the full script source without truncation", () => {
    const source = "x".repeat(20_000);
    const view = createView();
    show(view, fullDocument({ script: { source } }));
    const root = view.element as unknown as FakeElement;

    const code = byClass(root, "organization-review-script")[0].children[0];
    expect(code.textContent).toBe(source);
  });

  it("reports the script as adopted only when the installed hash equals the offered one", () => {
    const view = createView();
    const root = view.element as unknown as FakeElement;
    const status = () =>
      byClass(root, "organization-review-script-status")[0].textContent;

    show(view, fullDocument(), "ab", "ab");
    expect(status()).toBe(organizationCopy("en").scriptAdopted);

    show(view, fullDocument(), null, "ab");
    expect(status()).toBe(organizationCopy("en").scriptOffered);

    show(view, fullDocument(), "cd", "ab");
    expect(status()).toBe(organizationCopy("en").scriptOffered);
  });

  it("renders only the groups the document has, and nothing for an empty one", () => {
    const view = createView();
    const root = view.element as unknown as FakeElement;

    show(view, { version: 1, settings: {}, tagRules: [], providers: [] });
    expect(root.children.length).toBe(0);

    show(view, {
      version: 1,
      tagRules: [{ tag: "dev", listed: "always", strength: "recommended" }],
    });
    expect(root.children.map((child) => child.dataset.group)).toEqual([
      undefined,
      "tagRules",
    ]);
  });

  it("re-renders in the new locale after show and renders nothing after clear", () => {
    const view = createView();
    const root = view.element as unknown as FakeElement;
    show(view, fullDocument());

    view.setLocale("ja");
    const settings = groupOf(root, "settings") as FakeElement;
    expect(byClass(settings, "organization-review-label")[0].textContent).toBe(
      providerCopy("ja").themeLabel,
    );
    expect(
      byClass(settings, "organization-review-strength")[0].textContent,
    ).toBe(organizationCopy("ja").recommended);
    view.clear();
    view.setLocale("de");
    expect(root.children.length).toBe(0);
  });

  it("does not duplicate rows when show is called twice", () => {
    const view = createView();
    const root = view.element as unknown as FakeElement;
    show(view, fullDocument());
    show(view, fullDocument());

    expect(rowsOf(root, "settings").length).toBe(4);
    expect(rowsOf(root, "tagRules").length).toBe(1);
    expect(rowsOf(root, "providers").length).toBe(1);
    expect(
      root.children.filter(
        (child) => child.className === "organization-review-intro",
      ).length,
    ).toBe(1);
  });
});
