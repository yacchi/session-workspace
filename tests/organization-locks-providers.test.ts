import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { organizationCopy } from "../src/application/organization-copy";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../src/domain/organization-record";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

class TreeNode extends FakeElement {
  parent: TreeNode | null = null;
  override append(...nodes: FakeElement[]): void {
    super.append(...nodes);
    for (const node of nodes) if (node instanceof TreeNode) node.parent = this;
  }
  remove(): void {
    const index = this.parent?.children.indexOf(this) ?? -1;
    if (index >= 0) this.parent?.children.splice(index, 1);
    this.parent = null;
  }
}

const asFake = (element: unknown): FakeElement => element as FakeElement;

const findById = (element: FakeElement, id: string): FakeElement | null => {
  if (element.id === id) return element;
  for (const child of element.children) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
};

const findByClass = (element: FakeElement, name: string): FakeElement[] => {
  const found: FakeElement[] = [];
  for (const child of element.children) {
    if (child.className.split(/\s+/).includes(name)) found.push(child);
    found.push(...findByClass(child, name));
  }
  return found;
};

const directBadgesOf = (element: FakeElement): FakeElement[] =>
  element.children.filter((child) =>
    child.classList.contains("organization-badge"),
  );

const badgesOf = directBadgesOf;

const rowBadgesOf = (row: FakeElement): FakeElement[] =>
  row.children.flatMap((child) => [
    ...(child.classList.contains("organization-badge") ? [child] : []),
    ...rowBadgesOf(child),
  ]);

const alpha = (id: string, name: string): ProviderEntry => ({
  id,
  name,
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "teams/platform/role-workspace.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    accountId: "111122223333",
    rolePatterns: ["ConfigReader"],
  },
  derivedFrom: null,
});

const beta = (): ProviderEntry => ({
  id: "loopback-b0",
  name: "Beta",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8765/config",
});

const three = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [
    alpha("s3-org-main", "Main"),
    alpha("s3-org-team", "Team"),
    beta(),
  ],
});

const marks = (): OrganizationMarks => ({
  settings: new Set(["detectOpenPortals"]),
  consoleEnhancements: new Set(),
  tagRules: new Map(),
  providers: new Map([
    ["s3-org-main", "fixed"],
    ["s3-org-team", "recommended"],
  ]),
});

const listOf = () =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
  });

const rowOf = (element: FakeElement, providerId: string): FakeElement => {
  const row = findById(element, "provider-list-entries")?.children.find(
    (child) => child.dataset.providerId === providerId,
  );
  if (!row) throw new Error(`no row for ${providerId}`);
  return row;
};

const buttonIn = (row: FakeElement, name: string): FakeElement =>
  findByClass(row, name)[0];

const openDetails = (element: FakeElement, providerId: string): void => {
  buttonIn(rowOf(element, providerId), "provider-row-details").dispatch(
    "click",
  );
};

const detailsControls = (element: FakeElement): FakeElement[] =>
  [
    "provider-details-edit",
    "provider-details-enabled",
    "provider-details-remove",
  ].map((id) => {
    const control = findById(element, id);
    if (!control) throw new Error(`missing ${id}`);
    return control;
  });

describe("Organization marks in the provider list", () => {
  beforeEach(() => {
    installFakeDocument();
    (
      document as unknown as { createElement: (tag: string) => TreeNode }
    ).createElement = (tag) => new TreeNode(tag);
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("badges administered rows and keeps their connect and fetch actions usable", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(three());
    list.setAdministered(marks());

    for (const id of ["s3-org-main", "s3-org-team"]) {
      const row = rowOf(element, id);
      expect(row.classList.contains("organization-item")).toBe(true);
      const labels = rowBadgesOf(row).map((badge) => badge.textContent);
      expect(labels).toEqual(["From your organization"]);
    }
    const plain = rowOf(element, "loopback-b0");
    expect(plain.classList.contains("organization-item")).toBe(false);
    expect(rowBadgesOf(plain)).toHaveLength(0);

    for (const id of ["s3-org-main", "s3-org-team"])
      expect(
        buttonIn(rowOf(element, id), "provider-row-connect").disabled,
      ).toBe(false);
    expect(findById(element, "provider-refresh-all")?.disabled).toBe(false);
  });

  it("locks the open portal detection switch with one badge", () => {
    const list = listOf();
    list.setSettings(three());
    list.setAdministered(marks());

    const select = findById(
      asFake(list.settingsElement),
      "options-detect-open-portals",
    );
    if (!select) throw new Error("missing open portal detection switch");
    expect(select.disabled).toBe(true);
    const field = (select as TreeNode).parent;
    expect(field?.classList.contains("organization-administered")).toBe(true);
    expect(
      badgesOf(field as FakeElement).map((badge) => badge.textContent),
    ).toEqual(["Set by your administrator"]);
  });

  it("locks a fixed provider's edit controls but not a recommended one's", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(three());
    list.setAdministered(marks());

    openDetails(element, "s3-org-main");
    for (const control of detailsControls(element))
      expect(control.disabled, control.id).toBe(true);
    expect(findById(element, "provider-details-disconnect")?.disabled).toBe(
      false,
    );
    expect(
      badgesOf(findById(element, "provider-details-summary") as FakeElement),
    ).toHaveLength(1);

    openDetails(element, "s3-org-team");
    for (const control of detailsControls(element))
      expect(control.disabled, control.id).toBe(false);
    expect(
      badgesOf(findById(element, "provider-details-summary") as FakeElement),
    ).toHaveLength(1);

    openDetails(element, "loopback-b0");
    for (const control of detailsControls(element))
      expect(control.disabled, control.id).toBe(false);
    expect(
      badgesOf(findById(element, "provider-details-summary") as FakeElement),
    ).toHaveLength(0);
  });

  it("keeps a fixed provider locked when the busy state ends", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(three());
    list.setAdministered(marks());
    openDetails(element, "s3-org-main");

    list.setBusy(true);
    list.setBusy(false);

    for (const control of detailsControls(element))
      expect(control.disabled, control.id).toBe(true);
    expect(findById(element, "provider-details-disconnect")?.disabled).toBe(
      false,
    );
    for (const id of ["s3-org-main", "s3-org-team", "loopback-b0"])
      expect(
        buttonIn(rowOf(element, id), "provider-row-connect").disabled,
      ).toBe(false);
  });

  it("follows the provider id when the list is reordered", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setAdministered(marks());
    list.setSettings({
      ...three(),
      providers: [
        beta(),
        alpha("s3-org-team", "Team"),
        alpha("s3-org-main", "Main"),
      ],
    });

    expect(rowBadgesOf(rowOf(element, "loopback-b0"))).toHaveLength(0);
    expect(rowBadgesOf(rowOf(element, "s3-org-team"))).toHaveLength(1);
    expect(rowBadgesOf(rowOf(element, "s3-org-main"))).toHaveLength(1);
    expect(
      rowOf(element, "s3-org-main").classList.contains("organization-item"),
    ).toBe(true);
  });

  it("keeps marks across re-renders and never duplicates a badge", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(three());
    list.setAdministered(marks());
    list.setAdministered(marks());
    list.setAuths([]);
    list.setSettings(three());

    expect(rowBadgesOf(rowOf(element, "s3-org-main"))).toHaveLength(1);
    const field = (
      findById(
        asFake(list.settingsElement),
        "options-detect-open-portals",
      ) as TreeNode
    ).parent as FakeElement;
    expect(badgesOf(field)).toHaveLength(1);
  });

  it("clears every mark with the empty record", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(three());
    list.setAdministered(marks());
    openDetails(element, "s3-org-main");
    list.setAdministered(NO_ORGANIZATION_MARKS);

    for (const id of ["s3-org-main", "s3-org-team", "loopback-b0"]) {
      const row = rowOf(element, id);
      expect(row.classList.contains("organization-item")).toBe(false);
      expect(rowBadgesOf(row)).toHaveLength(0);
    }
    const select = findById(
      asFake(list.settingsElement),
      "options-detect-open-portals",
    );
    expect(select?.disabled).toBe(false);
    const field = (select as TreeNode).parent as FakeElement;
    expect(field.classList.contains("organization-administered")).toBe(false);
    expect(badgesOf(field)).toHaveLength(0);
    for (const control of detailsControls(element))
      expect(control.disabled, control.id).toBe(false);
  });

  it("re-labels the badges when the locale changes", () => {
    const list = listOf();
    list.setSettings(three());
    list.setAdministered(marks());
    list.setLocale("ja");

    const field = (
      findById(
        asFake(list.settingsElement),
        "options-detect-open-portals",
      ) as TreeNode
    ).parent as FakeElement;
    expect(badgesOf(field).map((badge) => badge.textContent)).toEqual([
      organizationCopy("ja").administered,
    ]);
  });

  it("keeps the busy lock when the marks are cleared mid-busy", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(three());
    list.setAdministered(marks());
    openDetails(element, "s3-org-main");

    list.setBusy(true);
    list.setAdministered(NO_ORGANIZATION_MARKS);

    for (const control of detailsControls(element))
      expect(control.disabled, control.id).toBe(true);
  });
});
