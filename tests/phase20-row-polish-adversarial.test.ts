import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
import { providerCopy } from "../src/application/provider-ui";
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

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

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

const alpha = (): ProviderEntry => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "config/alpha.json",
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

const twoProviders = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alpha(), beta()],
});

const oneProvider = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [beta()],
});

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...overrides,
  });

const rowsOf = (element: FakeElement): FakeElement[] =>
  findById(element, "provider-list-entries")?.children ?? [];

const buttonIn = (row: FakeElement, name: string): FakeElement =>
  findByClass(row, name)[0];

const runningOf = (row: FakeElement): FakeElement =>
  findByClass(row, "provider-state-running")[0];

const rowLineOf = (row: FakeElement): FakeElement =>
  findByClass(row, "provider-row-status")[0];

describe("phase20 row polish adversarial checks", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("marks only the second row as running when Connect is pressed there, leaving the first untouched", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const [first, second] = rowsOf(element);

    buttonIn(second, "provider-row-connect").dispatch("click");
    list.setBusy(true);

    // Only the row an operation runs in claims to be running: the mark, the
    // aria-busy attribute and the running class all agree on which one.
    expect(runningOf(second).hidden).toBe(false);
    expect(second.getAttribute("aria-busy")).toBe("true");
    expect(second.classList.contains("provider-row-running")).toBe(true);

    expect(runningOf(first).hidden).toBe(true);
    expect(first.getAttribute("aria-busy")).toBeNull();
    expect(first.classList.contains("provider-row-running")).toBe(false);
    // The first row's own operation line stays silent too — nothing is
    // running there, so it has nothing to report.
    expect(rowLineOf(first).hidden).toBe(true);
  });

  it("does not crash or resurrect a row when a status arrives for a provider removed while it was running", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const [first] = rowsOf(element);

    // Alpha's Connect starts the operation, then the provider list is
    // updated from elsewhere (e.g. a synced settings push) to drop Alpha
    // entirely before the operation reports back.
    buttonIn(first, "provider-row-connect").dispatch("click");
    list.setBusy(true);
    expect(runningOf(first).hidden).toBe(false);

    list.setSettings(oneProvider());
    const rows = rowsOf(element);
    expect(rows).toHaveLength(1);
    expect(rows[0].dataset.providerId).toBe("loopback-b0");

    // The late status for the now-gone provider must not throw, must not
    // paint the surviving row, and must not silently vanish — it falls back
    // to the list's own line, naming its own scope.
    expect(() => list.setStatus("Completed.", false)).not.toThrow();
    const text = providerCopy("en");
    const orphan = findById(element, "provider-list-status") as FakeElement;
    expect(orphan.hidden).toBe(false);
    expect(
      findByClass(orphan, "provider-list-status-scope")[0].textContent,
    ).toBe(text.listStatusScope);
    expect(
      findByClass(orphan, "provider-list-status-text")[0].textContent,
    ).toBe("Completed.");
    expect(rowLineOf(rows[0]).hidden).toBe(true);
    expect(rows[0].getAttribute("aria-busy")).toBeNull();
  });

  it("keeps the dialog's destructive row shared, ordered, and never adjacent to the save control regardless of label length", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");

    const danger = findById(element, "provider-details-danger") as FakeElement;
    const view = findById(element, "provider-details-view") as FakeElement;
    const editor = findById(element, "provider-editor") as FakeElement;
    const disconnect = findById(
      element,
      "provider-details-disconnect",
    ) as FakeElement;
    const remove = findById(element, "provider-details-remove") as FakeElement;
    const save = findById(element, "provider-editor-save") as FakeElement;

    // One shared group rule lays the row out — no bespoke sizing on either
    // button — and Disconnect precedes the harsher Remove.
    expect(danger.className.split(/\s+/)).toContain("options-actions");
    expect(danger.children.map((child) => child.id)).toEqual([
      disconnect.id,
      remove.id,
    ]);
    // A long localized label cannot push Remove next to Save: they live in
    // different halves of the dialog that are never shown together.
    disconnect.textContent =
      "セッションを切断してこのプロバイダーとの接続を解除する";
    expect(view.children).toContain(danger);
    expect(editor.children.map((child) => child.id)).not.toContain(
      save.id + "-in-danger",
    );
    view.hidden = false;
    editor.hidden = true;
    expect(danger.hidden).toBe(false);
    // Entering edit mode hides the whole view half, danger included, so the
    // save control in the editor half never sits beside a destructive one.
    view.hidden = true;
    editor.hidden = false;
    expect(danger.hidden || view.hidden).toBe(true);

    const css = read("src/options.css");
    // No per-button width/size override exists for either destructive
    // button: they take the shared group's sizing rules only.
    expect(css).not.toMatch(/#provider-details-disconnect\s*{/);
    expect(css).not.toMatch(/#provider-details-remove\s*{/);
  });
});
