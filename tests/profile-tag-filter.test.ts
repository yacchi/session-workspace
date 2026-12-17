import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createProfileListSection } from "../src/application/profile-list-section";
import { popupCopy } from "../src/application/popup-localization";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import type { SessionViewRow } from "../src/shared/session-view-messages";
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

const outsideAccount = (): ActiveConfiguration =>
  configuration({
    alpha: profile("alpha", [OPS]),
    zed1: profile("zed1"),
    zed2: profile("zed2"),
    zed3: { ...profile("zed3"), accountRef: "222222222222" },
  });

const sessionFields = {
  rowId: "console.aws.amazon.com|222222222222-one" as const,
  instance: {
    identitySlotKey: "console.aws.amazon.com|222222222222-one" as const,
    activationEpoch: 1,
  },
  parent: null as SessionViewRow["parent"],
  depth: 0,
  route: "reissue" as const,
  attribution: "resolved" as const,
  entryProfileName: null as string | null,
  resolution: "none" as SessionViewRow["resolution"],
  accountId: "222222222222" as string | null,
  principalLabel: "Role" as string | null,
  commands: [],
};

const sessionOf = (
  rowId: SessionViewRow["rowId"],
  profileName: string,
): SessionViewRow => ({
  ...sessionFields,
  rowId,
  profileName,
  entryProfileName: profileName,
  resolution: "confirmed-current",
  status: "active",
  expiresAt: null,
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

const sectionWith = (onClearTagFilter?: () => void) =>
  createProfileListSection({
    document,
    locale: () => "en",
    onSwitch: () => undefined,
    onClearTagFilter,
  });

const rowNames = (section: ReturnType<typeof sectionWith>): string[] =>
  fake(section.list)
    .querySelectorAll("button")
    .filter((button) => button.dataset.profileName !== undefined)
    .map((button) => button.dataset.profileName as string)
    .sort();

const noticesOf = (section: ReturnType<typeof sectionWith>): FakeElement[] =>
  fake(section.list)
    .querySelectorAll("button")
    .filter((button) => button.className.split(" ").includes("profile-notice"));

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

describe("Choosing a tag narrows the list", () => {
  it("keeps only the profiles that carry the selected tag", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter([OPS]);
    section.render();

    expect(rowNames(section)).toEqual(["alpha", "beta", "both"]);
  });

  it("keeps only the profiles that carry every selected tag, not those carrying any", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter([OPS, CUSTOMER]);
    section.render();

    expect(rowNames(section)).toEqual(["both"]);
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
    section.setTagFilter([OPS]);
    section.render();
    section.setTagFilter([]);
    section.render();

    expect(rowNames(section)).toEqual(["alpha", "beta", "plain"]);
  });

  it("narrows further by the search query, as a search does within the tag", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter([OPS]);
    section.setQuery("beta");
    section.render();

    expect(rowNames(section)).toEqual(["beta"]);
  });

  it("shows a search-only tag's profiles with an empty query, and keeps the other search-only ones hidden", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());

    expect(rowNames(section)).toEqual(["alpha", "beta", "plain"]);

    section.setTagFilter([CUSTOMER]);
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
    section.setTagFilter([CUSTOMER]);
    section.render();

    expect(rowNames(section)).toEqual(["both", "cfg"]);
  });

  it("shows the one line, not the search line, when no profile carries the selected tag", () => {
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

    section.setTagFilter(["vault"]);
    section.render();

    expect(rowNames(section)).toEqual([]);
    const notices = noticesOf(section);
    expect(notices).toHaveLength(1);
    expect(notices[0].textContent).toBe(copy.noProfileWithAllTags);
  });
});

describe("The open sessions while tags are selected", () => {
  it("keeps the open-sessions group shown while a tag is selected", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setSessions([
      sessionOf("console.aws.amazon.com|222222222222-a", "plain"),
    ]);
    section.setTagFilter([OPS]);
    section.render();

    const sessionRows = fake(section.list)
      .querySelectorAll("button")
      .filter((button) => button.className.split(" ").includes("session-row"));
    expect(sessionRows).toHaveLength(1);
    expect(sessionRows[0].dataset.profileName).toBe("plain");
  });
});

describe("The one notice line", () => {
  it("puts the notice last, after the session rows, and keeps it out of the keyboard selection", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(
      configuration({
        alpha: profile("alpha", [OPS]),
        cfg: profile("cfg", [CUSTOMER]),
      }),
    );
    section.setSessions([
      sessionOf("console.aws.amazon.com|222222222222-c", "cfg"),
    ]);
    section.setTagFilter([OPS, CUSTOMER]);
    section.render();

    const buttons = fake(section.list).querySelectorAll("button");
    expect(buttons[0].className).toContain("session-row");
    const notice = buttons[buttons.length - 1];
    expect(notice.className).toContain("profile-notice");
    expect(notice.textContent).toBe(copy.noProfileWithAllTags);
    expect(notice.dataset.profileName).toBeUndefined();
    expect(notice.id).toBe("");

    expect(section.moveSelection(5)).toBe("profile-row-0");
    expect(notice.className).not.toContain("selected");
  });

  it("is not reachable by the keyboard when it is the only row", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(configuration({ cfg: profile("cfg", [CUSTOMER]) }));
    section.setTagFilter([OPS]);
    section.render();

    expect(noticesOf(section)).toHaveLength(1);
    expect(section.moveSelection(1)).toBeNull();
    expect(section.activateSelected()).toBe(false);
  });

  it("counts only the profiles inside the dead-end account when it says how many match outside the tags", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(outsideAccount());
    section.setTagFilter([OPS]);
    section.setQuery("zed");
    section.render();

    expect(rowNames(section)).toEqual([]);
    expect(noticesOf(section)[0].textContent).toBe(copy.matchesOutsideTags(3));

    section.setDeadEnd("111111111111", true);
    section.render();

    expect(noticesOf(section)[0].textContent).toBe(copy.matchesOutsideTags(2));
  });

  it("is not drawn while a profile row is shown, when the query matches nothing, or when no tag is selected", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(outsideAccount());
    section.setTagFilter([OPS]);
    section.setQuery("alp");
    section.render();

    expect(rowNames(section)).toEqual(["alpha"]);
    expect(noticesOf(section)).toEqual([]);

    section.setQuery("qqqq");
    section.render();

    expect(noticesOf(section)).toEqual([]);
    expect(section.list.textContent).toBe(copy.noMatchingProfiles);

    section.setTagFilter([]);
    section.render();

    expect(noticesOf(section)).toEqual([]);
    expect(section.list.textContent).toBe(copy.noMatchingProfiles);
  });

  it("calls the clear callback when pressed and leaves the filter to the caller", () => {
    const clears: string[] = [];
    const section = sectionWith(() => clears.push("clear"));
    section.setTagRules(rules);
    section.setActive(configuration({ cfg: profile("cfg", [CUSTOMER]) }));
    section.setTagFilter([OPS]);
    section.render();

    noticesOf(section)[0].dispatch("click");

    expect(clears).toEqual(["clear"]);
    section.render();
    expect(noticesOf(section)).toHaveLength(1);
  });
});

describe("What the right column says about tags", () => {
  it("draws no tag in any row, with or without a selection", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setTagFilter([OPS]);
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
