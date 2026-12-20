import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createProviderListSection } from "../src/application/provider-list-section";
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

// Loopback providers throughout: an S3 commit resolves a bucket region and
// requests a host permission over the network, neither of which the polish
// under test here has anything to do with.
const loopback = (
  id: string,
  name: string,
  overrides: Partial<Extract<ProviderEntry, { kind: "loopback" }>> = {},
): ProviderEntry => ({
  id,
  name,
  kind: "loopback",
  enabled: true,
  endpoint: `http://127.0.0.1:8001/${id}`,
  ...overrides,
});

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const listOf = (
  overrides: Partial<Parameters<typeof createProviderListSection>[0]> = {},
) =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
    ...overrides,
  });

describe("phase23/24 polish adversarial: the close control", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("returns focus to the very same opener whether the dialog is left by the control or by Escape", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(
      settingsOf([
        loopback("loopback-a1", "Alpha"),
        loopback("loopback-b2", "Beta"),
      ]),
    );
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const close = findById(element, "provider-details-close") as FakeElement;
    const secondOpener = buttonIn(rowsOf(element)[1], "provider-row-details");

    // Open from the second card's details control, then leave by clicking the
    // close control.
    secondOpener.dispatch("click");
    close.dispatch("click");
    expect(dialog.open).toBe(false);
    expect(secondOpener.focused).toBe(1);

    // Open the very same dialog again from the very same opener, but this time
    // leave the way a real browser leaves it on Escape: the native <dialog>
    // closes itself and fires "close" without any button ever being clicked.
    // Both exits must land focus on the identical element, not merely "an"
    // element.
    secondOpener.dispatch("click");
    dialog.close();
    expect(dialog.open).toBe(false);
    expect(secondOpener.focused).toBe(2);

    // The first card's opener was never touched by either exit.
    const firstOpener = buttonIn(rowsOf(element)[0], "provider-row-details");
    expect(firstOpener.focused).toBe(0);
  });

  it("is a distinct control from the save button and the removal button, and never saves or removes on its own", async () => {
    const onSave = vi.fn(async (providers: ProviderEntry[]) =>
      settingsOf(providers),
    );
    const list = listOf({ onSave });
    const element = asFake(list.element);
    list.setSettings(settingsOf([loopback("loopback-a1", "Alpha")]));
    const close = findById(element, "provider-details-close") as FakeElement;
    const save = findById(element, "provider-editor-save") as FakeElement;
    const remove = findById(element, "provider-details-remove") as FakeElement;

    // Three physically distinct controls.
    expect(close).not.toBe(save);
    expect(close).not.toBe(remove);
    expect(close.id).not.toBe(save.id);
    expect(close.id).not.toBe(remove.id);

    // Open the details, enter edit, change nothing, and close: no save call,
    // and the provider is still there afterward.
    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    close.dispatch("click");
    expect(onSave).not.toHaveBeenCalled();
    expect(rowsOf(element)).toHaveLength(1);

    // Wording and class must not read as a commit or a removal either.
    const text = close.children[1].textContent ?? "";
    expect(text.toLowerCase()).not.toMatch(/save|remove|delete|disconnect/);
    expect(close.className.split(/\s+/)).not.toContain("provider-danger");
  });
});
