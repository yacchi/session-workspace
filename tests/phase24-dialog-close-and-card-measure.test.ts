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
const css = (): string =>
  readFileSync(resolve(root, "src/options.css"), "utf8");

// The body of the first rule whose selector list starts with the given text.
// Only declarations may satisfy an assertion; the prose above a rule may not.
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

// Loopback providers throughout: committing an S3 edit resolves a bucket
// region and requests a host permission over the network, and none of what is
// under test here depends on either.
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

describe("phase24: the details dialog says how to leave it", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("puts a labelled close control in the dialog header, beside the title", () => {
    const list = listOf();
    const element = asFake(list.element);
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const header = findByClass(dialog, "provider-details-header")[0];
    const close = findById(element, "provider-details-close") as FakeElement;
    const text = providerCopy("en");

    // The header is the first thing in the dialog, and it holds the title and
    // the way out — where a dialog conventionally puts one.
    expect(dialog.children[0]).toBe(header);
    expect(header.children[0].id).toBe("provider-details-title");
    expect(header.children.at(-1)).toBe(close);
    expect(close.tagName).toBe("button");
    expect(close.type).toBe("button");

    // It is visible, and it says a word rather than resting on a glyph: the
    // mark beside the word is decoration and is hidden from assistive
    // technology, so the accessible name is the word itself.
    expect(close.hidden).toBe(false);
    const [mark, label] = close.children;
    expect(mark.getAttribute("aria-hidden")).toBe("true");
    expect(label.textContent).toBe(text.detailsClose);
    expect(text.detailsClose.length).toBeGreaterThan(0);
    expect(providerCopy("ja").detailsClose).not.toBe(text.detailsClose);
  });

  it("closes the dialog on that control and returns focus to the card it was opened from", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([loopback("loopback-a1", "Alpha")]));
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const close = findById(element, "provider-details-close") as FakeElement;
    const details = buttonIn(rowsOf(element)[0], "provider-row-details");

    details.dispatch("click");
    expect(dialog.open).toBe(true);
    expect(dialog.modal).toBe(true);

    close.dispatch("click");
    expect(dialog.open).toBe(false);
    // Exactly where Escape leaves it: on the control that opened the dialog.
    expect(details.focused).toBe(1);
  });

  it("returns focus to Add when the dialog it closes was opened to add a provider", () => {
    const list = listOf();
    const element = asFake(list.element);
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const add = findById(element, "provider-add") as FakeElement;
    const close = findById(element, "provider-details-close") as FakeElement;

    add.dispatch("click");
    close.dispatch("click");
    expect(dialog.open).toBe(false);
    expect(add.focused).toBe(1);
  });

  it("asks before dropping an unsaved edit, exactly as Escape does", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([loopback("loopback-a1", "Alpha")]));
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const close = findById(element, "provider-details-close") as FakeElement;
    const discard = findById(element, "provider-discard-dialog") as FakeElement;
    const name = findById(element, "provider-editor-name") as FakeElement;

    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    (findById(element, "provider-details-edit") as FakeElement).dispatch(
      "click",
    );
    name.value = "Alpha renamed";

    close.dispatch("click");
    // Nothing was closed and nothing was dropped: the question is on screen.
    expect(discard.open).toBe(true);
    expect(dialog.open).toBe(true);
    expect(name.value).toBe("Alpha renamed");

    // Keeping the edit dismisses the question and leaves the draft standing.
    (findById(element, "provider-discard-keep") as FakeElement).dispatch(
      "click",
    );
    expect(discard.open).toBe(false);
    expect(dialog.open).toBe(true);
    expect(name.value).toBe("Alpha renamed");
  });

  it("leaves an untouched edit without a question", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([loopback("loopback-a1", "Alpha")]));
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const close = findById(element, "provider-details-close") as FakeElement;
    const discard = findById(element, "provider-discard-dialog") as FakeElement;

    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    (findById(element, "provider-details-edit") as FakeElement).dispatch(
      "click",
    );
    close.dispatch("click");
    expect(discard.open).toBe(false);
    expect(dialog.open).toBe(false);
  });

  it("keeps the way out reachable while an operation is running behind the dialog", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([loopback("loopback-a1", "Alpha")]));
    const close = findById(element, "provider-details-close") as FakeElement;

    buttonIn(rowsOf(element)[0], "provider-row-details").dispatch("click");
    list.setBusy(true);
    // Everything that changes the provider is disabled; the exit is not.
    expect(
      (findById(element, "provider-details-edit") as FakeElement).disabled,
    ).toBe(true);
    expect(close.disabled).toBe(false);
  });

  it("styles the close control as neither destructive nor affirming", () => {
    const list = listOf();
    const element = asFake(list.element);
    const close = findById(element, "provider-details-close") as FakeElement;
    // Not the destructive class the removal and the discard confirmations use.
    expect(close.className.split(/\s+/)).not.toContain("provider-danger");
    expect(
      (findById(element, "provider-details-remove") as FakeElement).className,
    ).toContain("provider-danger");

    const sheet = css();
    const rule = ruleOf(sheet, ".provider-details-close");
    // Not the filled accent of the page's affirming buttons either: it sits on
    // the surface colour, outlined, in the ordinary text colour.
    expect(rule).toContain("background: var(--arw-surface)");
    expect(rule).not.toContain("--arw-accent-surface");
    expect(rule).not.toContain("--arw-danger");
    // Its class sets a display value, so it has to answer the hidden attribute.
    expect(sheet).toContain(".provider-details-close[hidden] {");
    expect(sheet).toContain(".provider-details-header[hidden] {");
    expect(ruleOf(sheet, ".provider-details-header[hidden]")).toContain(
      "display: none",
    );
  });
});

describe("phase24: the provider card holds together at any width", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("stops the card content at a readable measure instead of the window edge", () => {
    const sheet = css();
    const cards = ruleOf(sheet, ".provider-cards");
    // A maximum in a font-relative unit: on a maximized tab the four columns
    // stay inside one column of content rather than spreading, and the unit
    // follows the text size rather than a guess about the display.
    const measure = /max-width:\s*([\d.]+)(ch|rem|em)/.exec(cards);
    expect(measure, "the list must cap itself at a measure").not.toBeNull();
    // A cap, not a width: a narrow panel still gets the whole of it.
    expect(cards).not.toMatch(/(?<![-a-z])width:\s*\d/);
    // The cap is a measure and not a disguised page cap: it is well under the
    // width of the maximized tab it was drawn against.
    expect(Number(measure?.[1] ?? 0)).toBeLessThanOrEqual(120);
    expect(Number(measure?.[1] ?? 0)).toBeGreaterThanOrEqual(48);
  });

  it("groups a card's actions with the state they act on rather than with the far edge", () => {
    const sheet = css();
    const actions = ruleOf(sheet, ".provider-card .provider-row-primary");
    // flex-end pushed a narrower pair of buttons away from its own provider,
    // which is the travel the card was accused of.
    expect(actions).not.toContain("flex-end");
    expect(actions).toContain("justify-content: flex-start");
  });

  it("keeps the alignment down the list and adds no scroller of its own", () => {
    const sheet = css();
    // subgrid is what puts the kind, the state and the buttons at the same x
    // on every card; capping the measure must not have cost that.
    expect(ruleOf(sheet, ".provider-card")).toContain(
      "grid-template-columns: subgrid",
    );
    expect(ruleOf(sheet, ".provider-cards")).toMatch(
      /grid-template-columns:[^;]*1fr/,
    );
    for (const selector of [".provider-cards", ".provider-card"])
      expect(ruleOf(sheet, selector)).not.toContain("overflow");
    // The narrow window still stacks each card rather than holding four
    // columns it has no room for.
    expect(sheet).toContain("@media (max-width: 720px)");
  });

  it("keeps the running mark, the per-provider status and the list structure through it all", async () => {
    const list = listOf({
      onRefreshProvider: async (providerId) => ({
        ok: providerId !== "loopback-b2",
        text: `result for ${providerId}`,
      }),
    });
    const element = asFake(list.element);
    list.setSettings(
      settingsOf([
        loopback("loopback-a1", "Alpha"),
        loopback("loopback-b2", "Beta"),
      ]),
    );
    const rows = rowsOf(element);
    expect(rows).toHaveLength(2);

    // The list semantics, the per-provider heading and the fact list all
    // survive the reworked card.
    const cards = findById(element, "provider-list-entries") as FakeElement;
    expect(cards.getAttribute("role")).toBe("list");
    for (const row of rows) {
      expect(row.getAttribute("role")).toBe("listitem");
      expect(row.children[0].tagName).toBe("h3");
      expect(findByClass(row, "provider-card-facts")[0].tagName).toBe("dl");
    }

    // A Connect on the second provider marks that card and no other.
    buttonIn(rows[1], "provider-row-connect").dispatch("click");
    list.setBusy(true);
    expect(findByClass(rows[1], "provider-state-running")[0].hidden).toBe(
      false,
    );
    expect(rows[1].getAttribute("aria-busy")).toBe("true");
    expect(findByClass(rows[0], "provider-state-running")[0].hidden).toBe(true);
    expect(rows[0].getAttribute("aria-busy")).toBe(null);
    list.setBusy(false);

    // And a run over both attributes each outcome to the card it came from.
    (findById(element, "provider-refresh-all") as FakeElement).dispatch(
      "click",
    );
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
    const statusOf = (row: FakeElement): FakeElement =>
      findByClass(row, "provider-row-status")[0];
    expect(statusOf(rows[0]).textContent).toBe("result for loopback-a1");
    expect(statusOf(rows[0]).getAttribute("role")).toBe("status");
    expect(statusOf(rows[1]).textContent).toBe("result for loopback-b2");
    expect(statusOf(rows[1]).getAttribute("role")).toBe("alert");
  });
});
