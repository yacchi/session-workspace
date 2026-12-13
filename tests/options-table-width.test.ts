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
// The declarations are what these tests are about; the comment above them is
// prose and must not be able to satisfy an assertion.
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

const longTarget =
  "s3://a-very-long-configuration-bucket-name/deeply/nested/path/to/the/effective/configuration.json";

const alpha = (): ProviderEntry => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "a-very-long-configuration-bucket-name",
  key: "deeply/nested/path/to/the/effective/configuration.json",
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

const oneProvider = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [alpha()],
});

const listOf = () =>
  createProviderListSection({ locale: "en", onSave: async () => null });

const rowsOf = (element: FakeElement): FakeElement[] =>
  findById(element, "provider-list-entries")?.children ?? [];

describe("the lists take the width the window gives them", () => {
  it("keeps the effective configuration's table a table, so it fills its box", () => {
    const sheet = css();
    // display: block on a <table> hands the rows to an anonymous, shrink-to-fit
    // table wrapper: the widened window gained space the table never used.
    const table = ruleOf(sheet, ".data-table");
    expect(table).toContain("display: table");
    expect(table).toContain("width: 100%");
    expect(table).not.toContain("display: block");
  });

  it("has no rule that forces every cell of that table onto one line", () => {
    const sheet = css();
    // The blanket nowrap is what made the row demand its full text as width.
    // Wrapping is the default now; only named columns opt out.
    const cells = ruleOf(sheet, ".data-table th,\n.data-table td");
    expect(cells).not.toContain("nowrap");
    expect(cells).toContain("white-space: normal");
  });

  it("keeps each column heading on one line, so a short column is not squeezed into two", () => {
    expect(ruleOf(css(), ".data-table th")).toContain("white-space: nowrap");
  });

  it("lets only the long columns break anywhere, so the short ones are not squeezed mid-word", () => {
    const sheet = css();
    const short = ruleOf(
      sheet,
      ".data-table td.effective-col-color,\n.data-table td.effective-col-tags,\n.data-table td.effective-col-renew,\n.data-table td.effective-col-uses",
    );
    expect(short).toContain("overflow-wrap: normal");
    expect(ruleOf(sheet, ".data-table td.effective-col-color")).toContain(
      "white-space: nowrap",
    );
  });

  it("lets the provider list grow with the panel up to a readable measure, never to a width of its own", () => {
    const sheet = css();
    const cards = ruleOf(sheet, ".provider-cards");
    // The first column takes whatever is left, so the list fills the panel it
    // is given; the others are as wide as what they hold.
    expect(cards).toContain("display: grid");
    expect(cards).toMatch(/grid-template-columns:[^;]*1fr/);
    // No width of its own: a fixed width would stop the list following a
    // narrow panel, which is what the block-level table used to do.
    expect(cards).not.toMatch(/(?<![-a-z])width:\s*\d/);
    // A maximum is a different thing from a width. The list stops at a
    // readable measure rather than running to the edge of a maximized tab,
    // which is what left a lane of empty space between a provider and its own
    // controls. It is expressed in a font-relative unit, so it follows the
    // text size rather than a guess about the display.
    const measure = /max-width:\s*([\d.]+)(ch|rem|em)/.exec(cards);
    expect(
      measure,
      ".provider-cards must cap itself at a measure",
    ).not.toBeNull();
  });

  it("keeps one attribute readable straight down the list", () => {
    const sheet = css();
    // subgrid is what makes the kind, the state and the buttons land at the
    // same x on every card: the one thing a table was actually buying here.
    expect(ruleOf(sheet, ".provider-card")).toContain(
      "grid-template-columns: subgrid",
    );
  });

  it("keeps the storage mode dropdown as wide as its own options", () => {
    const sheet = css();
    const select = ruleOf(
      sheet,
      "#options-appearance select,\n#options-session select,\n#options-console select,\n#provider-list #options-auto-refresh,\n#storage-mode select",
    );
    expect(select).toContain("width: auto");
    // It may not exceed its box on a narrow window, but it never claims the
    // whole width of a wide one.
    expect(select).toContain("max-width: 100%");
    expect(select).not.toMatch(/(?<![-a-z])width:\s*100%/);
  });

  it("adds no second scroller to reach any of it", () => {
    const sheet = css();
    for (const selector of [".data-table", ".provider-cards", ".provider-card"])
      expect(ruleOf(sheet, selector)).not.toContain("overflow");
  });
});

describe("the provider card shows every value it has, whole", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("renders the full information of a provider without clipping any of it", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(oneProvider());
    const [row] = rowsOf(element);

    // Name, state and the actions on the first line.
    expect(row.children[0].className).toContain("provider-card-name");
    expect(row.children[0].textContent).toBe("Alpha");
    expect(row.children[1].className).toContain("provider-card-state");
    expect(row.children[2].className).toContain("provider-row-primary");

    // Everything else on the second, each value under the term it belongs to.
    const facts = findByClass(row, "provider-card-facts")[0];
    const terms = findByClass(facts, "provider-fact-term").map(
      (term) => term.textContent,
    );
    const text = providerCopy("en");
    // The interval is not among them any more: it is one setting for the whole
    // extension and lives in the General section. The kind IS among them: it is
    // an attribute of the provider like the others, announced with its term.
    // The sources a provider reads are a fact of the provider like its kind and
    // its target: a connection that reads two things contributes twice, and the
    // card is where that is said.
    expect(terms).toEqual([
      text.columnKind,
      text.columnSources,
      text.columnTarget,
      text.lastFetch,
    ]);
    expect(findByClass(facts, "provider-fact-value")[0].textContent).toBe(
      text.kindNames.s3,
    );

    // The target is shown whole: no ellipsis in the text and no rule cutting
    // it off at the edge of a column.
    const target = findByClass(row, "provider-target")[0];
    expect(target.textContent).toBe(longTarget);
    expect(target.textContent).not.toContain("\u2026");
    const clip = ruleOf(css(), ".provider-target");
    expect(clip).not.toContain("text-overflow");
    expect(clip).not.toContain("white-space: nowrap");
    expect(ruleOf(css(), ".provider-fact-value")).toContain(
      "overflow-wrap: anywhere",
    );
  });

  it("conveys the structure to a reader that cannot see the columns", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(oneProvider());
    const cards = findById(element, "provider-list-entries") as FakeElement;
    // A list item laid out as a grid loses its implicit role in more than one
    // engine, so both roles are stated rather than left to the tag name.
    expect(cards.tagName).toBe("ul");
    expect(cards.getAttribute("role")).toBe("list");
    const [row] = rowsOf(element);
    expect(row.tagName).toBe("li");
    expect(row.getAttribute("role")).toBe("listitem");
    // The provider's name is the card's heading, so the list is navigable by
    // heading and every value under it is announced as belonging to it.
    expect(row.children[0].tagName).toBe("h3");
    // And the values are a definition list, not a run of loose lines.
    const facts = findByClass(row, "provider-card-facts")[0];
    expect(facts.tagName).toBe("dl");
    expect(facts.children[0].tagName).toBe("dt");
    expect(facts.children[1].tagName).toBe("dd");
  });
});

describe("the page uses the window while its prose keeps a measure", () => {
  it("caps no content width on the page itself", () => {
    const main = ruleOf(css(), "main");
    // A cap here would have paid for readable prose with a scrollbar under
    // the two lists that want every pixel.
    expect(main).not.toContain("max-width");
    expect(main).not.toContain("margin: 0 auto");
  });

  it("gives the explanatory prose a readable measure of its own", () => {
    const sheet = css();
    const prose = ruleOf(sheet, ".options-intro,\n.field-help");
    // `em`, not `ch`. A `ch` is the width of "0", so a measure in `ch` is a
    // measure in LATIN characters: the rule that held ~80 characters of English
    // wrapped Japanese at ~40 and stranded the last two on a line of their own.
    const measure = /max-width:\s*(\d+)em/.exec(prose);
    expect(
      measure,
      "prose must cap its measure in a unit that is not script-specific",
    ).not.toBeNull();
    expect(prose).not.toMatch(/max-width:\s*\d+ch/);
    expect(Number(measure?.[1])).toBeLessThanOrEqual(50);
  });
});
