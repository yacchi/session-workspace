import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import {
  defaultProviderIntegrationSettings,
  providerEntryTarget,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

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

// Two providers sharing the same display name, distinguished only by id: the
// operator sees "Alpha" and "Alpha" in the table, and only the id in
// dataset.providerId tells them (and the code) apart.
const sameNameAlpha = (): ProviderEntry => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "workspace/config.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://alpha.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000000",
    roleName: "AlphaRole",
  },
  derivedFrom: null,
});

const sameNameAlphaSecond = (): ProviderEntry => ({
  id: "loopback-a1",
  name: "Alpha",
  kind: "loopback",
  // Enabled, because this suite presses Connect: only an enabled connection
  // has one to press.
  enabled: true,
  endpoint: "http://127.0.0.1:8765/config",
});

const longTargetProvider = (): ProviderEntry => ({
  id: "s3-longtarget",
  name: "LongTarget",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "a-very-long-bucket-name-that-goes-on-and-on-and-on-for-a-while",
  key: "workspace/deeply/nested/path/segments/that/keep/going/and/going/and/going/config-file-with-a-very-long-name.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://alpha.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000000",
    roleName: "AlphaRole",
  },
  derivedFrom: null,
});

const beta = (): ProviderEntry => ({
  id: "loopback-b0",
  name: "Beta",
  kind: "loopback",
  // Enabled, because this suite presses Connect: only an enabled connection
  // has one to press.
  enabled: true,
  endpoint: "http://127.0.0.1:8765/config",
});

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

describe("phase17 provider table UX adversarial checks", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("removes the right provider when two rows share the same display name", async () => {
    const saved: ProviderEntry[][] = [];
    const list = createProviderListSection({
      locale: "en",
      onSave: async (providers) => {
        saved.push(providers);
        return settingsOf(providers);
      },
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([sameNameAlpha(), sameNameAlphaSecond()]));

    const rows = findById(element, "provider-list-entries")
      ?.children as FakeElement[];
    expect(rows).toHaveLength(2);
    // Both cards read "Alpha" in their heading.
    expect(rows[0].children[0].textContent).toBe("Alpha");
    expect(rows[1].children[0].textContent).toBe("Alpha");

    // Open the second row's details and choose Remove there — the second
    // row's provider is loopback-a1, not s3-alpha000.
    const secondRow = rows[1];
    expect(secondRow.dataset.providerId).toBe("loopback-a1");
    findByClass(secondRow, "provider-row-details")[0].dispatch("click");
    findById(element, "provider-details-remove")?.dispatch("click");

    // The confirmation must name the provider being removed, and its
    // accessible name must disambiguate the two "Alpha" rows by more than the
    // bare word "Remove".
    const dialog = findById(element, "provider-remove-dialog");
    expect(dialog?.open).toBe(true);
    const confirmButton = findById(element, "provider-remove-confirm");
    expect(confirmButton?.getAttribute("aria-label")).toContain("Alpha");

    confirmButton?.dispatch("click");
    await Promise.resolve();
    await Promise.resolve();

    expect(saved).toHaveLength(1);
    const remainingIds = saved[0].map((entry) => entry.id);
    // The second "Alpha" (loopback-a1) is gone; the first (s3-alpha000)
    // survives.
    expect(remainingIds).toEqual(["s3-alpha000"]);
  });

  it("removes nothing when the removal confirmation is dismissed", async () => {
    const saved: ProviderEntry[][] = [];
    const list = createProviderListSection({
      locale: "en",
      onSave: async (providers) => {
        saved.push(providers);
        return settingsOf(providers);
      },
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([sameNameAlpha(), beta()]));

    const rows = findById(element, "provider-list-entries")
      ?.children as FakeElement[];
    const firstRow = rows[0];
    const details = findByClass(firstRow, "provider-row-details")[0];
    const reach = (): void => {
      details.dispatch("click");
      findById(element, "provider-details-remove")?.dispatch("click");
    };
    reach();

    const dialog = findById(element, "provider-remove-dialog");
    expect(dialog?.open).toBe(true);

    // Dismiss via Cancel.
    const cancel = findById(element, "provider-remove-cancel");
    cancel?.dispatch("click");

    expect(dialog?.open).toBe(false);
    expect(saved).toHaveLength(0);

    // Dismiss again, this time via the dialog's own "close" event — the path
    // taken by Escape and the backdrop, which never touch Cancel or Confirm.
    reach();
    expect(dialog?.open).toBe(true);
    dialog?.close();

    expect(saved).toHaveLength(0);

    // The rows are exactly as they were: nothing was removed by either
    // dismissal path.
    const rowsAfter = findById(element, "provider-list-entries")
      ?.children as FakeElement[];
    expect(rowsAfter).toHaveLength(2);
  });

  it("shows the whole target on the card rather than a clipped line", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([longTargetProvider()]));

    const rows = findById(element, "provider-list-entries")
      ?.children as FakeElement[];
    const facts = findByClass(rows[0], "provider-card-facts")[0];
    const targetSpan = findByClass(facts, "provider-target")[0];
    expect(targetSpan).toBeDefined();
    const fullValue = providerEntryTarget(longTargetProvider());
    // The card has the width the row never had, so the whole value is on
    // screen: no clipped line, and therefore no title to recover it from.
    expect(targetSpan.textContent).toBe(fullValue);
    expect(targetSpan.getAttribute("title")).toBeNull();
  });

  it("reaches every action, including Remove, through the DOM's normal focus order", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([sameNameAlpha()]));

    const rows = findById(element, "provider-list-entries")
      ?.children as FakeElement[];
    const row = rows[0];
    const actionsCell = row.children[2];
    expect(actionsCell.className).toContain("provider-row-primary");

    // Every action on the card is a plain, undisabled button: Connect and the
    // one that opens the details, with nothing hidden between them. Fetching
    // is not in the row at all — it acts on the whole list.
    const connect = findByClass(actionsCell, "provider-row-connect")[0];
    expect(findByClass(actionsCell, "provider-row-fetch")).toHaveLength(0);
    const details = findByClass(actionsCell, "provider-row-details")[0];
    for (const control of [connect, details]) {
      expect(control.tagName).toBe("button");
      expect(control.type).toBe("button");
      expect(control.disabled).toBe(false);
    }

    // Everything heavier lives in the dialog that button opens, in the
    // document's own tab order — no floating popover a screen reader could
    // fail to associate with anything.
    details.dispatch("click");
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    expect(dialog.open).toBe(true);
    const disconnect = findById(
      element,
      "provider-details-disconnect",
    ) as FakeElement;
    const remove = findById(element, "provider-details-remove") as FakeElement;
    for (const control of [disconnect, remove]) {
      expect(control.tagName).toBe("button");
      expect(control.disabled).toBe(false);
      expect(control.getAttribute("aria-label")).toContain("Alpha");
    }
    // Remove carries the destructive marker, but it is a real, focusable
    // button like every other action — not an inert label or a mouse-only
    // affordance.
    expect(remove.className).toContain("provider-danger");

    // Escape closes the dialog and returns focus to the button that opened
    // it, so the keyboard user is never stranded past a closed dialog.
    const before = details.focused;
    dialog.close();
    expect(dialog.open).toBe(false);
    expect(details.focused).toBeGreaterThan(before);
  });

  it("attaches the status line to the row of the provider it reports on, not to a bystander row", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([sameNameAlpha(), beta()]));

    const rows = findById(element, "provider-list-entries")
      ?.children as FakeElement[];
    const alphaRow = rows[0];
    const betaRow = rows[1];

    // Connect is pressed on the Beta row; the resulting status must render
    // inside Beta's row, never inside Alpha's, even though Alpha comes first
    // in the table and both providers exist simultaneously.
    const betaConnect = findByClass(betaRow, "provider-row-connect")[0];
    betaConnect.dispatch("click");
    list.setStatus("Fetching…", false);

    const alphaStatus = findByClass(alphaRow, "provider-row-status")[0];
    const betaStatus = findByClass(betaRow, "provider-row-status")[0];
    expect(betaStatus.hidden).toBe(false);
    expect(betaStatus.textContent).toBe("Fetching…");
    // The bystander row's status line stays empty and hidden.
    expect(alphaStatus.hidden).toBe(true);
    expect(alphaStatus.textContent ?? "").toBe("");

    // A failure reported against Alpha instead moves the message to Alpha's
    // row and clears Beta's.
    const alphaConnect = findByClass(alphaRow, "provider-row-connect")[0];
    alphaConnect.dispatch("click");
    list.setStatus("Connect failed (DENIED)", true);

    expect(alphaStatus.hidden).toBe(false);
    expect(alphaStatus.textContent).toBe("Connect failed (DENIED)");
    expect(alphaStatus.classList.contains("failed")).toBe(true);
    expect(betaStatus.hidden).toBe(true);
    expect(betaStatus.textContent ?? "").toBe("");
  });
});
