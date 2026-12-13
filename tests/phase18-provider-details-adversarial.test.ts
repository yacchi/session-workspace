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

const rowsOf = (element: FakeElement): FakeElement[] =>
  findById(element, "provider-list-entries")?.children ?? [];

const buttonIn = (row: FakeElement, name: string): FakeElement =>
  findByClass(row, name)[0];

// Two providers that share a display name but not an id — the row shows the
// name, so the only thing standing between "edit Alpha" and "edit the other
// Alpha" is that the dialog keys off the id it was opened with, not the name
// it displays.
// Loopback providers, not S3: committing an S3 edit resolves the bucket
// region and requests a host permission over the network, which these tests
// have no business mocking. A loopback edit exercises the same "which id does
// the dialog act on" question without either dependency.
const alphaOne = (): ProviderEntry => ({
  id: "loopback-alpha-one",
  name: "Alpha",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:8001/config",
});

const alphaTwo = (): ProviderEntry => ({
  id: "loopback-alpha-two",
  name: "Alpha",
  kind: "loopback",
  enabled: false,
  endpoint: "http://127.0.0.1:8002/config",
});

const twoSameNameProviders = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alphaOne(), alphaTwo()],
});

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...overrides,
  });

describe("provider details dialog — adversarial", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("keys the dialog off the provider id, not its name: two providers named Alpha never cross-edit", async () => {
    const saved: ProviderEntry[][] = [];
    const list = listOf({
      onSave: async (providers) => {
        saved.push(providers);
        return { ...twoSameNameProviders(), providers };
      },
    });
    const element = asFake(list.element);
    list.setSettings(twoSameNameProviders());
    const [firstRow, secondRow] = rowsOf(element);

    // Open the second "Alpha" and change its endpoint.
    buttonIn(secondRow, "provider-row-details").dispatch("click");
    (findById(element, "provider-details-edit") as FakeElement).dispatch(
      "click",
    );
    const endpoint = findById(
      element,
      "provider-editor-endpoint",
    ) as FakeElement;
    expect(endpoint.value).toBe("http://127.0.0.1:8002/config");
    endpoint.value = "http://127.0.0.1:9999/config";
    (findById(element, "provider-editor-save") as FakeElement).dispatch(
      "click",
    );
    await Promise.resolve();
    await Promise.resolve();

    expect(saved).toHaveLength(1);
    const [one, two] = saved[0];
    // The first Alpha (a different id) must be untouched by an edit opened
    // from the second row.
    expect(one.id).toBe("loopback-alpha-one");
    expect(one.kind === "loopback" ? one.endpoint : null).toBe(
      "http://127.0.0.1:8001/config",
    );
    expect(two.id).toBe("loopback-alpha-two");
    expect(two.kind === "loopback" ? two.endpoint : null).toBe(
      "http://127.0.0.1:9999/config",
    );

    void firstRow;
  });

  it("reflects an auth state that changes while the details dialog is already open", () => {
    const list = listOf();
    const element = asFake(list.element);
    const text = providerCopy("en");
    list.setSettings(twoSameNameProviders());

    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    const summary = findById(
      element,
      "provider-details-summary",
    ) as FakeElement;
    const pairOf = (term: string): string | null => {
      for (let index = 0; index + 1 < summary.children.length; index += 2)
        if (summary.children[index].textContent === term)
          return summary.children[index + 1].textContent;
      return null;
    };
    expect(pairOf(text.columnAuth)).toBe(text.authStateNames["not-connected"]);

    // The dialog is still open when a fetch/connect elsewhere in the page
    // resolves and reports a new auth state for the very provider on screen.
    list.setAuths([
      {
        schemaVersion: 1,
        method: "identity-center",
        providerId: "loopback-alpha-one",
        authState: "connected",
        expiresAt: null,
        phase: null,
        failureCode: null,
        approval: null,
      },
    ]);

    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    expect(dialog.open).toBe(true);
    expect(pairOf(text.columnAuth)).toBe(text.authStateNames.connected);
  });

  it("leaves the underlying settings untouched when the details are closed without saving", () => {
    const saved: ProviderEntry[][] = [];
    const list = listOf({
      onSave: async (providers) => {
        saved.push(providers);
        return { ...twoSameNameProviders(), providers };
      },
    });
    const element = asFake(list.element);
    list.setSettings(twoSameNameProviders());

    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    (findById(element, "provider-details-edit") as FakeElement).dispatch(
      "click",
    );
    const nameInput = findById(element, "provider-editor-name") as FakeElement;
    nameInput.value = "Something else entirely";
    const endpoint = findById(
      element,
      "provider-editor-endpoint",
    ) as FakeElement;
    endpoint.value = "http://127.0.0.1:1234/other";

    // Escape ends here: the dialog's own "close" event fires without the form
    // ever being submitted.
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    dialog.close();

    expect(saved).toEqual([]);

    // Reopening the same row must show the original values, not whatever was
    // typed and abandoned.
    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    expect(
      (findById(element, "provider-editor-name") as FakeElement).value,
    ).toBe("Alpha");
    expect(
      (findById(element, "provider-editor-endpoint") as FakeElement).value,
    ).toBe("http://127.0.0.1:8001/config");
  });

  it("makes every details-dialog action reachable without a mouse: real <button> elements, none disabled by default", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoSameNameProviders());
    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");

    const editEntry = findById(element, "provider-details-edit");
    const saveEntry = findById(element, "provider-editor-save");
    const cancelEntry = findById(element, "provider-editor-cancel");
    const disconnect = findById(element, "provider-details-disconnect");
    const remove = findById(element, "provider-details-remove");

    for (const control of [
      editEntry,
      saveEntry,
      cancelEntry,
      disconnect,
      remove,
    ]) {
      expect(control, control?.id).not.toBeNull();
      const el = control as FakeElement;
      // A real button (not a div with a click handler) is what makes Tab and
      // Enter/Space work without any bespoke keyboard wiring.
      expect(el.tagName).toBe("button");
      expect(el.hidden).toBe(false);
      expect(el.disabled).toBe(false);
    }
  });

  it("does not let the removal confirmation be reached, nor a provider removed, by any path shorter than details -> remove -> confirm", () => {
    const saved: ProviderEntry[][] = [];
    const list = listOf({
      onSave: async (providers) => {
        saved.push(providers);
        return { ...twoSameNameProviders(), providers };
      },
    });
    const element = asFake(list.element);
    list.setSettings(twoSameNameProviders());
    const row = rowsOf(element)[0];

    // The row itself offers nothing destructive: Connect, Fetch, Details.
    for (const child of findByClass(row, "provider-row-primary")[0].children)
      expect(child.className).not.toMatch(/remove|danger|disconnect/);

    // Opening details alone does not remove anything, and neither does
    // dismissing it.
    buttonIn(row, "provider-row-details").dispatch("click");
    (findById(element, "provider-details-dialog") as FakeElement).close();
    expect(saved).toEqual([]);

    // Only details -> Remove -> Confirm writes the list without the entry.
    buttonIn(row, "provider-row-details").dispatch("click");
    (findById(element, "provider-details-remove") as FakeElement).dispatch(
      "click",
    );
    expect(saved).toEqual([]);
    (findById(element, "provider-remove-confirm") as FakeElement).dispatch(
      "click",
    );
    expect(saved).toHaveLength(1);
    expect(saved[0].map((entry) => entry.id)).not.toContain("s3-alpha-one");
  });
});
