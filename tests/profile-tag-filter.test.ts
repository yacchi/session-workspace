import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createProfileListSection } from "../src/application/profile-list-section";
import { createProfileTagFilter } from "../src/application/profile-filter-bar";
import { popupCopy } from "../src/application/popup-localization";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import type { TagRule } from "../src/domain/ui-settings";

const copy = popupCopy("en");

const OPS = "ops-team";
const CUSTOMER = "customer-config";

const rules: TagRule[] = [
  { tag: OPS, listed: "always" },
  { tag: CUSTOMER, listed: "search" },
];

const profile = (name: string, tags: string[] = []) => ({
  profileName: name,
  accountRef: "111111111111",
  roleName: `role-${name}`,
  displayName: null,
  sourceProfileName: null,
  sourceIdentityMatcher: null,
  identityCenter: false,
  identityCenterBase: null,
  roleSessionName: null,
  targetRoleName: null,
  region: null,
  color: null,
  image: null,
  arwAutoRenew: false,
  arwSource: null,
  arwPriority: null,
  tags,
  accountName: null,
  usable: true,
  diagnostics: [],
});

const configuration = (
  profiles: Record<string, ReturnType<typeof profile>>,
): ActiveConfiguration =>
  ({
    schemaVersion: 1,
    rawIni: "",
    revision: 1,
    diagnostics: [],
    graph: {
      profilesByName: profiles,
      entryProfileNames: Object.keys(profiles),
      dependencyGraph: {
        nodeNames: Object.keys(profiles),
        edges: [],
        chainsByProfile: {},
        descendantsByProfile: {},
        cyclicProfileNames: [],
      },
      diagnostics: [],
    },
  }) as unknown as ActiveConfiguration;

const fleet = (): ActiveConfiguration =>
  configuration({
    plain: profile("plain"),
    alpha: profile("alpha", [OPS]),
    beta: profile("beta", [OPS]),
    cfg: profile("cfg", [CUSTOMER]),
    both: profile("both", [OPS, CUSTOMER]),
  });

const fake = (element: unknown): FakeElement =>
  element as unknown as FakeElement;

const textOf = (element: unknown): string => {
  const node = fake(element);
  return [
    node.textContent ?? "",
    ...node.children.map((child) => textOf(child)),
  ].join(" ");
};

const rowText = (element: unknown): string => {
  const node = fake(element);
  return [node.textContent ?? "", ...node.children.map(rowText)].join("");
};

const sectionWith = () =>
  createProfileListSection({
    document,
    locale: () => "en",
    onSwitch: () => undefined,
  });

const rowNames = (section: ReturnType<typeof sectionWith>): string[] =>
  fake(section.list)
    .querySelectorAll("button")
    .filter((button) => button.dataset.profileName !== undefined)
    .map((button) => button.dataset.profileName as string)
    .sort();

const tagFilterWith = (onSelect: (tag: string | null) => void = () => {}) =>
  createProfileTagFilter({
    document,
    locale: () => "en",
    onSelect,
  });

const chipsOf = (filter: ReturnType<typeof tagFilterWith>): FakeElement[] =>
  fake(filter.element).querySelectorAll("button");

const titleOf = (filter: ReturnType<typeof tagFilterWith>): FakeElement => {
  const title = fake(filter.element).children.find(
    (child) =>
      child.id === fake(filter.element).getAttribute("aria-labelledby"),
  );
  if (!title) throw new Error("no title");
  return title;
};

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

describe("Choosing a tag narrows the list", () => {
  it("keeps only the profiles that carry the selected tag", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter(OPS);
    section.render();

    expect(rowNames(section)).toEqual(["alpha", "beta", "both"]);
  });

  it("finds a profile by a tag that lies past the first 120 characters of its tags", () => {
    const tags = Array.from(
      { length: 15 },
      (_, index) => `t${String(index + 1).padStart(2, "0")}${"a".repeat(27)}`,
    );
    tags.push("q".repeat(30));
    const section = sectionWith();
    section.setActive(
      configuration({ wide: profile("wide", tags), other: profile("other") }),
    );
    section.setQuery("qqqqq");
    section.render();

    expect(rowNames(section)).toEqual(["wide"]);
  });

  it("goes back to the whole list when the selection is cleared", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter(OPS);
    section.render();
    section.setTagFilter(null);
    section.render();

    expect(rowNames(section)).toEqual(["alpha", "beta", "plain"]);
  });

  it("narrows further by the search query, as a search does within the tag", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter(OPS);
    section.setQuery("beta");
    section.render();

    expect(rowNames(section)).toEqual(["beta"]);
  });

  it("shows a search-only tag's profiles with an empty query, and keeps the other search-only ones hidden", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());

    expect(rowNames(section)).toEqual(["alpha", "beta", "plain"]);

    section.setTagFilter(CUSTOMER);
    section.render();

    expect(rowNames(section)).toEqual(["both", "cfg"]);
  });

  it("shows a profile that carries the selected tag and another search-only tag", () => {
    const section = sectionWith();
    section.setTagRules([
      { tag: OPS, listed: "search" },
      { tag: CUSTOMER, listed: "search" },
    ]);
    section.setActive(fleet());
    section.setTagFilter(CUSTOMER);
    section.render();

    expect(rowNames(section)).toEqual(["both", "cfg"]);
  });

  it("says no matches, not the search line, when the selected tag matches nothing", () => {
    const section = sectionWith();
    section.setTagRules([
      { tag: CUSTOMER, listed: "search" },
      { tag: "vault", listed: "always" },
    ]);
    section.setActive(
      configuration({
        cfg: profile("cfg", [CUSTOMER]),
      }),
    );

    expect(section.list.textContent).toBe(copy.hiddenUntilSearch(1));

    section.setTagFilter("vault");
    section.render();

    expect(rowNames(section)).toEqual([]);
    expect(section.list.textContent).toBe(copy.noMatchingProfiles);
  });
});

describe("The tag chips in the left column", () => {
  it("toggles a tag: a press selects it and a second press on it clears it", () => {
    const selections: Array<string | null> = [];
    const filter = tagFilterWith((tag) => selections.push(tag));
    filter.setRules(rules);

    chipFor(filter, OPS).dispatch("click");
    filter.setSelected(OPS);
    chipFor(filter, OPS).dispatch("click");

    expect(selections).toEqual([OPS, null]);
  });

  it("marks only the selected tag as pressed, and is made of buttons", () => {
    const filter = tagFilterWith();
    filter.setRules(rules);
    filter.setSelected(OPS);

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

  it("is headed by a visible title that names the group, in the reader's language", () => {
    let locale: "en" | "ja" = "en";
    const filter = createProfileTagFilter({
      document,
      locale: () => locale,
      onSelect: () => undefined,
    });
    filter.setRules(rules);

    expect(titleOf(filter).textContent).toBe(copy.tagFilterLabel);

    locale = "ja";
    filter.applyLocale();

    expect(titleOf(filter).textContent).toBe(popupCopy("ja").tagFilterLabel);
    expect(chipsOf(filter).map((chip) => chip.textContent)).toEqual([
      OPS,
      CUSTOMER,
    ]);
  });
});

describe("What the right column says about tags", () => {
  it("draws no tag in any row, with or without a selection", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter(OPS);
    section.render();

    const rows = fake(section.list)
      .querySelectorAll("button")
      .filter((button) => button.dataset.profileName !== undefined);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(rowText(row)).not.toContain(OPS);
      expect(rowText(row)).not.toContain(CUSTOMER);
    }
    expect(textOf(section.list)).not.toContain(OPS);
    expect(textOf(section.list)).not.toContain(CUSTOMER);
  });
});
