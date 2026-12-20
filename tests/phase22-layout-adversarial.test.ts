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

const runningOf = (row: FakeElement): FakeElement =>
  findByClass(row, "provider-state-running")[0];

const buttonIn = (row: FakeElement, name: string): FakeElement =>
  findByClass(row, name)[0];

const listOf = () =>
  createProviderListSection({ locale: "en", onSave: async () => null });

const s3Provider = (
  id: string,
  name: string,
  overrides: Partial<Extract<ProviderEntry, { kind: "s3" }>> = {},
): ProviderEntry => ({
  id,
  name,
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: `${id}-bucket`,
  key: `${id}/config.json`,
  awsDeployment: {
    kind: "identity-center",
    startUrl: `https://${id}.awsapps.com/start`,
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    accountId: "000000000000",
    rolePatterns: [`${id}Role`],
  },
  derivedFrom: null,
  ...overrides,
});

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

// A name and a target each long enough, together, to have been the case that
// forced the old row into truncation or overlap: neither may be cut to make
// the other fit.
const veryLongName =
  "Production Identity Center Provider For The Central Platform Team Fleet";
const veryLongBucket =
  "a-configuration-bucket-name-that-is-deliberately-long-enough-to-collide-with-the-name-column";
const veryLongKey =
  "deeply/nested/path/segments/that/keep/going/for/a/while/before/config.json";

describe("phase22 layout adversarial: overlap-free rendering of extreme content", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("keeps a very long name and a very long target both whole, with no rule that could cut or overlap them", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(
      settingsOf([
        s3Provider("s3-huge0000", veryLongName, {
          bucket: veryLongBucket,
          key: veryLongKey,
        }),
      ]),
    );
    const [row] = rowsOf(element);

    // Neither value was shortened by the renderer itself.
    expect(row.children[0].textContent).toBe(veryLongName);
    const target = findByClass(row, "provider-target")[0];
    expect(target.textContent).toBe(`s3://${veryLongBucket}/${veryLongKey}`);

    // Nothing in the stylesheet gives either value a way to silently disappear
    // (clipping) or a fixed box that would force it to sit on top of its
    // neighbour (a hard pixel/ch width on the name column, or nowrap on a
    // value long enough to need more than one line).
    const sheet = css();
    for (const selector of [".provider-card-name", ".provider-target"]) {
      const at = sheet.indexOf(`${selector} {`);
      expect(at, selector).toBeGreaterThan(-1);
      const body = sheet.slice(at, sheet.indexOf("}", at));
      expect(body).not.toContain("text-overflow");
      expect(body).not.toContain("overflow: hidden");
      expect(body).not.toContain("white-space: nowrap");
    }
    // The name declares its own wrap; the target inherits its wrap from the
    // fact-value cell it sits inside, so that ancestor has to carry it.
    const nameBody = sheet.slice(
      sheet.indexOf(".provider-card-name {"),
      sheet.indexOf("}", sheet.indexOf(".provider-card-name {")),
    );
    expect(nameBody).toContain("overflow-wrap: anywhere");
    const factValueBody = sheet.slice(
      sheet.indexOf(".provider-fact-value {"),
      sheet.indexOf("}", sheet.indexOf(".provider-fact-value {")),
    );
    expect(factValueBody).toContain("overflow-wrap: anywhere");
    // The card's own grid gives the name column a flexible share (1fr) rather
    // than a width computed from its content, which is what would make a long
    // name and the fixed-width columns beside it fight over the same pixels.
    const cardsBody = sheet.slice(
      sheet.indexOf(".provider-cards {"),
      sheet.indexOf("}", sheet.indexOf(".provider-cards {")),
    );
    expect(cardsBody).toMatch(
      /grid-template-columns:\s*max-content\s+minmax\([^)]*1fr\)/,
    );
  });

  it("marks exactly one running card out of five, leaving the other four idle in every signal", () => {
    const list = listOf();
    const element = asFake(list.element);
    const providers = [0, 1, 2, 3, 4].map((index) =>
      s3Provider(`s3-multi${index}0`, `Provider ${index}`),
    );
    list.setSettings(settingsOf(providers));
    const rows = rowsOf(element);
    expect(rows).toHaveLength(5);

    // Only the third provider's Connect is pressed.
    buttonIn(rows[2], "provider-row-connect").dispatch("click");
    list.setBusy(true);

    rows.forEach((row, index) => {
      if (index === 2) {
        expect(runningOf(row).hidden).toBe(false);
        expect(row.getAttribute("aria-busy")).toBe("true");
        expect(row.classList.contains("provider-row-running")).toBe(true);
      } else {
        // Every other card is idle by every signal at once: the mark, the
        // aria-busy attribute and the running class all agree, for all four
        // of them, not just the one adjacent to the running row.
        expect(runningOf(row).hidden, `row ${index} running mark`).toBe(true);
        expect(row.getAttribute("aria-busy"), `row ${index} aria-busy`).toBe(
          null,
        );
        expect(
          row.classList.contains("provider-row-running"),
          `row ${index} running class`,
        ).toBe(false);
      }
    });
  });

  it("states a provider's last fetch as explicitly never, not as a blank or omitted term", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsOf([s3Provider("s3-fresh000", "Fresh")]));
    // No setRefreshes call at all: this provider has no fetch history.
    const [row] = rowsOf(element);

    const facts = findByClass(row, "provider-card-facts")[0];
    const terms = findByClass(facts, "provider-fact-term").map(
      (term) => term.textContent,
    );
    const values = findByClass(facts, "provider-fact-value").map(
      (value) => value.textContent,
    );
    const text = providerCopy("en");
    const termIndex = terms.indexOf(text.lastFetch);
    expect(termIndex).toBeGreaterThanOrEqual(0);
    // The value is the explicit "never fetched" copy, present exactly once,
    // and it is not empty, not "undefined", and not the term repeated back.
    expect(values[termIndex]).toBe(text.lastFetchNever);
    expect(values[termIndex]?.length ?? 0).toBeGreaterThan(0);
    expect(terms.filter((term) => term === text.lastFetch)).toHaveLength(1);
  });

  it("keeps assistive-technology structure identical across a list of one and a list of many", () => {
    const assertStructure = (element: FakeElement, count: number): void => {
      const cards = findById(element, "provider-list-entries") as FakeElement;
      expect(cards.getAttribute("role")).toBe("list");
      const rows = cards.children;
      expect(rows).toHaveLength(count);
      const seenLabels = new Set<string>();
      for (const row of rows) {
        expect(row.getAttribute("role")).toBe("listitem");
        expect(row.children[0].tagName).toBe("h3");
        const facts = findByClass(row, "provider-card-facts")[0];
        expect(facts.tagName).toBe("dl");
        const terms = findByClass(facts, "provider-fact-term");
        const values = findByClass(facts, "provider-fact-value");
        // Every term has exactly one matching value: a dl that lost its pairing
        // would announce a value with no term or a term with nothing after it.
        expect(values).toHaveLength(terms.length);
        // Every actionable button in this card carries an accessible name that
        // names its own provider, and that name is not reused by another card
        // in the same list -- a collision would make two different providers'
        // controls indistinguishable to assistive technology.
        for (const name of ["provider-row-connect", "provider-row-details"]) {
          const button = buttonIn(row, name);
          const label = button.getAttribute("aria-label");
          expect(label, `${name} aria-label`).toBeTruthy();
          expect(seenLabels.has(label as string), label ?? "").toBe(false);
          seenLabels.add(label as string);
        }
      }
    };

    const single = listOf();
    single.setSettings(
      settingsOf([s3Provider("s3-single00", "Only Provider")]),
    );
    assertStructure(asFake(single.element), 1);

    const many = listOf();
    const providers = Array.from({ length: 12 }, (_, index) =>
      s3Provider(
        `s3-many${String(index).padStart(4, "0")}`,
        `Provider ${index}`,
      ),
    );
    many.setSettings(settingsOf(providers));
    assertStructure(asFake(many.element), 12);
  });
});
