import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createProfileTagFilter } from "../src/application/profile-filter-bar";
import { popupCopy } from "../src/application/popup-localization";
import type { TagRule } from "../src/domain/ui-settings";

const copy = popupCopy("en");

const OPS = "ops-team";
const CUSTOMER = "customer-config";
const THIRD = "third-tag";

const rules: TagRule[] = [
  { tag: OPS, listed: "always" },
  { tag: CUSTOMER, listed: "search" },
  { tag: THIRD, listed: "always" },
];

const fake = (element: unknown): FakeElement =>
  element as unknown as FakeElement;

const tagFilterWith = (
  onSelect: (tags: readonly string[]) => void = () => {},
) =>
  createProfileTagFilter({
    document,
    locale: () => "en",
    onSelect,
  });

const chipsOf = (filter: ReturnType<typeof tagFilterWith>): FakeElement[] =>
  fake(filter.element).querySelectorAll("button");

const chipFor = (
  filter: ReturnType<typeof tagFilterWith>,
  tag: string,
): FakeElement => {
  const chip = chipsOf(filter).find((item) => item.dataset.tag === tag);
  if (!chip) throw new Error(`no chip for ${tag}`);
  return chip;
};

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

describe("The tag chips in the left column", () => {
  it("toggles a tag: a press selects it and a second press on it clears it", () => {
    const selections: string[][] = [];
    const filter = tagFilterWith((tags) => selections.push([...tags]));
    filter.setRules(rules);

    chipFor(filter, OPS).dispatch("click");
    filter.setSelected([OPS]);
    chipFor(filter, OPS).dispatch("click");

    expect(selections).toEqual([[OPS], []]);
  });

  it("marks only the selected tags as pressed, and is made of buttons", () => {
    const filter = tagFilterWith();
    filter.setRules(rules);
    filter.setSelected([OPS]);

    expect(chipFor(filter, OPS).tagName).toBe("button");
    expect(chipFor(filter, OPS).getAttribute("aria-pressed")).toBe("true");
    expect(chipFor(filter, CUSTOMER).getAttribute("aria-pressed")).toBe(
      "false",
    );
  });

  it("shows only the tags that have a rule, in the order of the rules", () => {
    const filter = tagFilterWith();
    filter.setRules([
      { tag: CUSTOMER, listed: "search" },
      { tag: OPS, listed: "always" },
    ]);

    expect(chipsOf(filter).map((chip) => chip.textContent)).toEqual([
      CUSTOMER,
      OPS,
    ]);
  });

  it("takes no space in the column until there is a rule, and again once the last rule is gone", () => {
    const filter = tagFilterWith();

    expect(filter.element.hidden).toBe(true);

    filter.setRules(rules);

    expect(filter.element.hidden).toBe(false);

    filter.setRules([]);

    expect(chipsOf(filter)).toEqual([]);
    expect(filter.element.hidden).toBe(true);
  });

  it("names the group for assistive technology in the reader's language, without a visible title", () => {
    let locale: "en" | "ja" = "en";
    const filter = createProfileTagFilter({
      document,
      locale: () => locale,
      onSelect: () => undefined,
    });
    filter.setRules(rules);

    expect(filter.element.getAttribute("aria-label")).toBe(copy.tagFilterLabel);
    expect(fake(filter.element).children).toHaveLength(1);

    locale = "ja";
    filter.applyLocale();

    expect(filter.element.getAttribute("aria-label")).toBe(
      popupCopy("ja").tagFilterLabel,
    );
    expect(chipsOf(filter).map((chip) => chip.textContent)).toEqual([
      OPS,
      CUSTOMER,
      THIRD,
    ]);
  });
});

describe("Selecting several tag chips", () => {
  it("adds a pressed tag to the selection instead of replacing it", () => {
    const selections: string[][] = [];
    const filter = tagFilterWith((tags) => selections.push([...tags]));
    filter.setRules(rules);
    filter.setSelected([OPS]);

    chipFor(filter, CUSTOMER).dispatch("click");

    expect(selections).toEqual([[OPS, CUSTOMER]]);
  });

  it("removes a pressed tag from the selection and keeps the others", () => {
    const selections: string[][] = [];
    const filter = tagFilterWith((tags) => selections.push([...tags]));
    filter.setRules(rules);
    filter.setSelected([OPS, CUSTOMER]);

    chipFor(filter, OPS).dispatch("click");

    expect(selections).toEqual([[CUSTOMER]]);
  });

  it("emits the selection in the order of the rules, not the order it was selected", () => {
    const selections: string[][] = [];
    const filter = tagFilterWith((tags) => selections.push([...tags]));
    filter.setRules(rules);
    filter.setSelected([CUSTOMER]);

    chipFor(filter, OPS).dispatch("click");

    expect(selections).toEqual([[OPS, CUSTOMER]]);

    const reversed = tagFilterWith((tags) => selections.push([...tags]));
    reversed.setRules([...rules].reverse());
    reversed.setSelected([CUSTOMER]);

    chipFor(reversed, OPS).dispatch("click");

    expect(selections).toEqual([
      [OPS, CUSTOMER],
      [CUSTOMER, OPS],
    ]);
  });

  it("keeps the pressed state until the caller answers, even when two chips are pressed in a row", () => {
    const selections: string[][] = [];
    const filter = tagFilterWith((tags) => selections.push([...tags]));
    filter.setRules(rules);
    filter.setSelected([OPS, CUSTOMER]);

    chipFor(filter, OPS).dispatch("click");
    chipFor(filter, CUSTOMER).dispatch("click");

    expect(selections).toEqual([[CUSTOMER], [OPS]]);
    expect(chipFor(filter, OPS).getAttribute("aria-pressed")).toBe("true");
    expect(chipFor(filter, CUSTOMER).getAttribute("aria-pressed")).toBe("true");
  });

  it("ignores a selected tag that has no rule", () => {
    const selections: string[][] = [];
    const filter = tagFilterWith((tags) => selections.push([...tags]));
    filter.setRules(rules);
    filter.setSelected([OPS, "no-such-tag"]);

    expect(chipFor(filter, OPS).getAttribute("aria-pressed")).toBe("true");
    expect(chipFor(filter, CUSTOMER).getAttribute("aria-pressed")).toBe(
      "false",
    );

    chipFor(filter, CUSTOMER).dispatch("click");

    expect(selections).toEqual([[OPS, CUSTOMER]]);
  });
});
