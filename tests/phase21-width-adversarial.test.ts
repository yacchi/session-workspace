import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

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

const longName =
  "a-provider-name-that-is-genuinely-long-enough-to-matter-in-a-real-fleet";

const longStatus =
  "The refresh failed because the assumed role's trust policy no longer permits this account to call sts:AssumeRole, and the operator must update the trust relationship before retrying.";

const withLongNameAndStatus = (): ProviderEntry => ({
  id: "s3-longone0",
  name: longName,
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "bucket",
  key: "key.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://longone.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000000",
    roleName: "LongOneRole",
  },
  derivedFrom: null,
});

const settingsWithLongRow = (): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers: [withLongNameAndStatus()],
});

const listOf = () =>
  createProviderListSection({ locale: "en", onSave: async () => null });

// A plausible "normal" browser window for a laptop is roughly 100ch wide at
// the table's own font-size (13px monospace-equivalent estimate). Any set of
// declared column min-widths that sums past that is a regression back to a
// table that cannot fit without a horizontal scrollbar.
const PLAUSIBLE_WINDOW_CH = 100;

describe("phase21 width adversarial: the lists claim no width of their own", () => {
  it("declares no min-width on a provider card column that a plausible window cannot pay for", () => {
    const sheet = css();
    // Every rule whose selector mentions .provider-card, in isolation, so a
    // min-width hidden in a compound selector cannot escape the scan.
    const ruleRegex = /([^{}]*\.provider-card[^{}]*)\{([^}]*)\}/g;
    let totalCh = 0;
    const offenders: string[] = [];
    for (const match of sheet.matchAll(ruleRegex)) {
      const [, selector, body] = match;
      for (const found of body.matchAll(/min-width:\s*(\d+(?:\.\d+)?)ch/g)) {
        totalCh += Number(found[1]);
        offenders.push(`${selector.trim()} -> ${found[0]}`);
      }
      for (const found of body.matchAll(/minmax\(\s*(\d+(?:\.\d+)?)ch/g)) {
        totalCh += Number(found[1]);
        offenders.push(`${selector.trim()} -> ${found[0]}`);
      }
    }
    expect(
      totalCh,
      `declared minimums summed to ${totalCh}ch from: ${offenders.join(", ")}`,
    ).toBeLessThan(PLAUSIBLE_WINDOW_CH);
  });

  it("never sets a fixed pixel width on the page shell or its panels", () => {
    const sheet = css();
    for (const selector of [
      "main",
      ".options-body",
      ".options-content",
      ".options-panel",
      ".options-menu",
    ]) {
      const at = sheet.indexOf(`${selector} {`);
      expect(at, `${selector} must exist in options.css`).toBeGreaterThan(-1);
      const body = sheet.slice(at + selector.length, sheet.indexOf("}", at));
      // A fixed width (not min-width, not max-width:100%, not width:auto) is
      // the content cap moved rather than removed: it reintroduces a hard
      // ceiling on the shell even though the top-level cap was deleted.
      const fixedWidth = /(?<![-a-z])width:\s*\d/.exec(body);
      expect(
        fixedWidth,
        `${selector} declares a fixed width: ${fixedWidth?.[0]}`,
      ).toBeNull();
    }
  });

  it("gives neither list a width that stops it growing with the window", () => {
    const sheet = css();
    for (const selector of [".provider-cards", ".data-table"]) {
      const at = sheet.indexOf(`${selector} {`);
      expect(at, `${selector} must exist in options.css`).toBeGreaterThan(-1);
      const body = sheet.slice(at + selector.length, sheet.indexOf("}", at));
      expect(/(?<![-a-z])width:\s*\d+(?:px|ch|rem|em)/.exec(body)).toBeNull();
    }
    // The effective configuration is a table of a thousand profiles and takes
    // every pixel it is given. The provider list is a handful of cards and
    // stops at a measure instead — a deliberate cap on one list, not the page
    // cap coming back, and it is pinned in options-table-width.test.ts.
    const table = sheet.slice(
      sheet.indexOf(".data-table {"),
      sheet.indexOf("}", sheet.indexOf(".data-table {")),
    );
    expect(table).not.toContain("max-width");
  });
});

describe("phase21 width adversarial: a card with both a long name and a long status", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("keeps the full name, the full target and the full status sentence on the card", () => {
    const list = listOf();
    const element = asFake(list.element);
    list.setSettings(settingsWithLongRow());
    const [row] = rowsOf(element);
    findByClass(row, "provider-row-connect")[0].dispatch("click");
    list.setStatus(longStatus, true);

    // The name is present in full -- no clipping applied to the heading.
    expect(row.children[0].textContent).toBe(longName);

    // The status line carries the whole sentence, not an ellipsis-truncated
    // fragment: overflow-based solutions cut the text, wrapping rules do not.
    const [statusLine] = findByClass(row, "provider-row-status");
    expect(statusLine.textContent).toBe(longStatus);

    const sheet = css();
    const statusRule = sheet.slice(
      sheet.indexOf(".provider-row-status {"),
      sheet.indexOf("}", sheet.indexOf(".provider-row-status {")),
    );
    expect(statusRule).toContain("white-space: normal");
    expect(statusRule).not.toContain("text-overflow");
    expect(statusRule).not.toContain("nowrap");

    // The name may stay on one line, but it must not also clip: this card is
    // the adversarial case where a long label, a long value and a long
    // sentence land together, and none of them may be cut to make room.
    for (const selector of [
      ".provider-card-name",
      ".provider-fact-value",
      ".provider-target",
    ]) {
      const rule = sheet.slice(
        sheet.indexOf(`${selector} {`),
        sheet.indexOf("}", sheet.indexOf(`${selector} {`)),
      );
      expect(rule, selector).not.toContain("text-overflow");
      expect(rule, selector).not.toContain("overflow: hidden");
    }
  });
});

describe("phase21 width adversarial: prose keeps a readable measure without reintroducing a page cap", () => {
  it("every prose selector's max-width is expressed in a character- or font-relative unit, never px", () => {
    const sheet = css();
    const at = sheet.indexOf(".options-intro,");
    expect(at).toBeGreaterThan(-1);
    const body = sheet.slice(at, sheet.indexOf("{", at));
    // Ensures the selector list under test is the one this test believes it
    // is, then reads its declaration block.
    const openBrace = sheet.indexOf("{", at);
    const closeBrace = sheet.indexOf("}", openBrace);
    const decl = sheet.slice(openBrace, closeBrace);
    const measures = [...decl.matchAll(/max-width:\s*([\d.]+)(\w+)/g)];
    expect(
      measures.length,
      "prose rule must declare at least one max-width",
    ).toBeGreaterThan(0);
    for (const [, , unit] of measures) {
      expect(["ch", "rem", "em"]).toContain(unit);
    }
    void body;
  });

  it("does not reintroduce the page cap as a wrapper around the prose or the tables", () => {
    const sheet = css();
    // A wrapper with the same numeric ceiling the top-level cap used to carry
    // (1200px, or an equivalent large fixed max-width applied broadly) would
    // be the cap moved rather than removed.
    const suspicious = /max-width:\s*1200px/;
    expect(suspicious.test(sheet)).toBe(false);
    // No selector outside the named prose list and the clipped-cell selectors
    // may declare a max-width in px at all, since every legitimate remaining
    // max-width in this sheet is either the prose measure (ch) or a clipped
    // table cell (ch).
    const maxWidthPxRules = [...sheet.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(
      ([, , body]) => /max-width:\s*\d+px/.test(body),
    );
    expect(maxWidthPxRules.map(([, selector]) => selector.trim())).toEqual([]);
  });
});
