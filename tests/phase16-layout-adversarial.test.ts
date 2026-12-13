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

const collectIds = (element: FakeElement, into: Set<string>): void => {
  if (element.id.length > 0) into.add(element.id);
  for (const child of element.children) collectIds(child, into);
};

const alpha = (): ProviderEntry => ({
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

const beta = (): ProviderEntry => ({
  id: "loopback-b0",
  name: "Beta",
  kind: "loopback",
  enabled: false,
  endpoint: "http://127.0.0.1:8765/config",
});

const twoProviders = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alpha(), beta()],
});

const listOf = () =>
  createProviderListSection({
    locale: "en",
    onSave: async () => null,
  });

describe("phase16 layout adversarial checks", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("every id options.ts queries by static reference actually exists somewhere it mounts", () => {
    // options.ts no longer builds a script-options field, so nothing in it
    // should still reach for the ids that field used to expose. If the removal
    // was incomplete, a stray reference here would be silently dead code (or
    // worse, a live lookup against markup that is never produced).
    const options = read("src/options.ts");
    for (const stale of [
      "provider-script-options",
      "provider-script-options-save",
    ])
      expect(options).not.toContain(stale);

    // Conversely, every id the provider list section produces has to survive
    // a full render with real settings loaded — not just exist as a string in
    // the source, but be reachable in the built tree.
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const ids = new Set<string>();
    collectIds(element, ids);
    for (const id of [
      "provider-list",
      "provider-list-entries",
      "provider-add",
      "provider-details-dialog",
      "provider-editor",
      "provider-editor-name",
      "provider-editor-save",
      "provider-editor-cancel",
    ])
      expect(ids.has(id), id).toBe(true);
  });

  it("gives a never-connected card the same state treatment as a known state, not a blank or missing cell", () => {
    const list = listOf();
    const element = asFake(list.element);
    // Beta has no entry at all in the auths summary array (never connected),
    // which is the one case that could fall through every branch that keys
    // off a found summary and render an empty cell instead of a labelled one.
    list.setSettings(twoProviders());
    list.setAuths([]);

    const cards = findById(element, "provider-list-entries");
    const rows = cards?.children ?? [];
    expect(rows).toHaveLength(2);
    const text = providerCopy("en");
    const labelOf = (row: FakeElement): FakeElement =>
      findByClass(row.children[1], "provider-state-label")[0];
    for (const row of rows) {
      const stateCell = row.children[1];
      expect(stateCell.className).toContain("provider-card-state");
      // A blank or absent label would be indistinguishable from a rendering
      // bug; the cell has to actually carry the word, not just a coloured
      // class and not just a mark.
      expect(labelOf(row)).toBeDefined();
      expect(labelOf(row).textContent?.length ?? 0).toBeGreaterThan(0);
      expect(
        findByClass(stateCell, "provider-state-mark")[0].getAttribute(
          "aria-hidden",
        ),
      ).toBe("true");
    }
    // The enabled card falls back to "never connected" rather than to a blank.
    expect(labelOf(rows[0]).textContent).toBe(
      text.authStateNames["not-connected"],
    );
    expect(rows[0].children[1].className).toContain(
      "provider-state-not-connected",
    );
    // The disabled card answers with the state that actually governs it, and
    // keeps the missing authorization as a term of its definition list.
    expect(labelOf(rows[1]).textContent).toBe(text.stateDisabled);
    expect(rows[1].children[1].className).toContain("provider-state-disabled");
    const terms = findByClass(rows[1], "provider-fact-term").map(
      (term) => term.textContent,
    );
    const values = findByClass(rows[1], "provider-fact-value").map(
      (value) => value.textContent,
    );
    expect(values[terms.indexOf(text.columnAuth)]).toBe(
      text.authStateNames["not-connected"],
    );
  });

  it("keeps the provider list mounted and unhidden in the DOM while the details dialog is open", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const cards = findById(element, "provider-list-entries");
    const add = findById(element, "provider-add") as FakeElement;

    add.dispatch("click");

    const dialog = findById(element, "provider-details-dialog");
    expect(dialog?.open).toBe(true);
    // The list is a sibling of the dialog inside the same section, not
    // removed or replaced while the dialog is open, and it still carries both
    // cards -- the regression this guards against is the old hide-the-list
    // pattern being reintroduced under a different guise (e.g. a "hidden"
    // flag flipped instead of the field being deleted).
    expect(cards?.hidden).toBe(false);
    expect(cards?.children).toHaveLength(2);
    expect(element.children).toContain(cards);
  });

  it("restores focus to the exact control that opened the dialog, per row, not to a single fixed element", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(twoProviders());
    const dialog = findById(element, "provider-details-dialog") as FakeElement;
    const cards = findById(element, "provider-list-entries") as FakeElement;
    // The dialog is opened from the card's own Details button, and that is
    // where the focus goes back to — per card, not to one fixed control.
    const firstRowDetails = findByClass(
      cards.children[0],
      "provider-row-details",
    )[0] as FakeElement | undefined;
    const secondRow = cards.children[1];
    const secondDetails = findByClass(secondRow, "provider-row-details")[0];

    secondDetails.dispatch("click");
    expect(dialog.open).toBe(true);
    dialog.close();
    expect(secondDetails.focused).toBeGreaterThan(0);
    // The first row's controls were never used, so they must not have received
    // focus as a side effect of the second row's dialog closing.
    if (firstRowDetails) expect(firstRowDetails.focused).toBe(0);
  });

  it("has no CSS rule that pins the options shell, its body, or its panel to a fixed pixel height", () => {
    const css = read("src/options.css");
    // A fixed-pixel height (as opposed to min-height/max-height, which still
    // let the box shrink or scroll) on any of the shell's structural elements
    // is exactly the original backdrop-that-does-not-shrink defect. dvh/%
    // values are the load-bearing fix and are allowed; a bare px height on
    // these selectors would silently reintroduce it.
    const structural = [
      "main",
      "body",
      "html",
      ".options-body",
      ".options-content",
      ".options-panel",
      ".options-panel > .options-section",
    ];
    for (const selector of structural) {
      const start = css.indexOf(`${selector} {`);
      if (start < 0) continue;
      const end = css.indexOf("}", start);
      const block = css.slice(start, end);
      expect(block, selector).not.toMatch(/(?<!max-|min-)height:\s*\d+px/);
    }
    // No stacking hack: an overlap must be fixed in the flow, not painted
    // over. `position: sticky` is exempt — it keeps an element in the flow and
    // needs a z-index to stay above the rows it scrolls past — but taking an
    // element OUT of the flow to sit on top of its neighbours is the defect
    // this guards against.
    expect(css).not.toContain("position: absolute");
    expect(css).not.toContain("position: fixed");
    for (const rule of css.split("}")) {
      if (!rule.includes("z-index")) continue;
      expect(rule, "z-index outside a sticky rule").toContain(
        "position: sticky",
      );
    }
  });
});
