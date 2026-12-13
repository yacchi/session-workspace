import { readFileSync } from "node:fs";
import { resolve } from "node:path";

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

const root = resolve(import.meta.dirname, "..");
const css = (): string =>
  readFileSync(resolve(root, "src/options.css"), "utf8");

const ruleOf = (sheet: string, selector: string): string => {
  const at = sheet.indexOf(`${selector} {`);
  expect(at, `${selector} must exist in options.css`).toBeGreaterThan(-1);
  return sheet.slice(at + selector.length, sheet.indexOf("}", at));
};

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

const manyLoopbacks = (count: number): ProviderEntry[] =>
  Array.from({ length: count }, (_, index) =>
    loopback(`loopback-${index}`, `Provider ${index}`),
  );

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

describe("phase23/24 polish adversarial: card measure at scale", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("caps the list at the same measure with a single card as with many, rather than each card stretching on its own", () => {
    const single = listOf();
    const many = listOf();
    installFakeDocument();
    const singleElement = asFake(single.element);
    single.setSettings(settingsOf([loopback("loopback-solo", "Solo")]));
    const manyElement = asFake(many.element);
    many.setSettings(settingsOf(manyLoopbacks(8)));

    expect(rowsOf(singleElement)).toHaveLength(1);
    expect(rowsOf(manyElement)).toHaveLength(8);

    // The measure that bounds the list is a single rule that applies
    // regardless of row count: it is not computed from how many cards there
    // are, so both counts must be governed by the identical CSS cap.
    const sheet = css();
    const cards = ruleOf(sheet, ".provider-cards");
    expect(cards).toContain("max-width:");
    // Nothing about the per-card rule reintroduces a stretch that the list
    // rule caps: the row itself must not assert its own full width.
    const card = ruleOf(sheet, ".provider-card");
    expect(card).not.toMatch(/(?<![-a-z])width:\s*100%/);
  });

  it("describes a very wide viewport by a bounded measure in the CSS, never by binding the card to 100vw or a fixed pixel band", () => {
    const sheet = css();
    const cards = ruleOf(sheet, ".provider-cards");
    // No viewport-unit or large fixed-pixel escape hatch that would let the
    // list re-stretch to the edges on a very wide monitor.
    expect(cards).not.toMatch(/\d+vw/);
    expect(cards).not.toMatch(/width:\s*100%/);
    // The cap itself is expressed in a font-relative unit (ch/rem/em), so it
    // reads as a measure meant for text, not a breakpoint tuned to one
    // display.
    expect(cards).toMatch(/max-width:\s*[\d.]+(ch|rem|em)/);

    // Every column beyond the name is max-content, so widening the viewport
    // grows only the slack in the first column, never the state/action columns
    // toward the far edge.
    expect(cards).toMatch(
      /grid-template-columns:\s*minmax\([^)]*\)\s+max-content\s+max-content\s*;/,
    );
  });
});
