import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { createProfileListSection } from "../src/application/profile-list-section";
import { popupCopy } from "../src/application/popup-localization";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import type { ResolvedRoleProfile } from "../src/domain/configuration";
import type { SessionViewRow } from "../src/shared/session-view-messages";

const copy = popupCopy("en");

const profile = (
  name: string,
  overrides: Partial<ResolvedRoleProfile> = {},
): ResolvedRoleProfile => ({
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
  colorTag: null,
  priorityTag: null,
  tags: [],
  accountName: null,
  usable: true,
  diagnostics: [],
  ...overrides,
});

const configuration = (
  names: string[],
  overrides: {
    profiles?: Record<string, ResolvedRoleProfile>;
  } = {},
): ActiveConfiguration =>
  ({
    schemaVersion: 1,
    rawIni: "",
    revision: 3,
    diagnostics: [],
    graph: {
      profilesByName:
        overrides.profiles ??
        Object.fromEntries(names.map((name) => [name, profile(name)])),
      entryProfileNames: names,
      dependencyGraph: {
        nodeNames: names,
        edges: [],
        chainsByProfile: {},
        descendantsByProfile: {},
        cyclicProfileNames: [],
      },
      diagnostics: [],
    },
  }) as ActiveConfiguration;

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

const sectionWith = () => {
  const switched: string[] = [];
  const section = createProfileListSection({
    document,
    locale: () => "en",
    onSwitch: (name) => switched.push(name),
  });
  return { section, switched };
};

const fake = (element: unknown): FakeElement =>
  element as unknown as FakeElement;

const textOf = (element: unknown): string => {
  const node = fake(element);
  return [
    node.textContent ?? "",
    ...node.children.map((child) => textOf(child)),
  ].join(" ");
};

const rows = (section: ReturnType<typeof sectionWith>["section"]) =>
  fake(section.list)
    .querySelectorAll("button")
    .filter((button) => button.dataset.profileName !== undefined);

const rowNames = (section: ReturnType<typeof sectionWith>["section"]) =>
  rows(section).map((button) => button.dataset.profileName);

const session = (overrides: Partial<SessionViewRow> = {}): SessionViewRow => ({
  rowId: "console.aws.amazon.com|222222222222-one" as const,
  instance: {
    identitySlotKey: "console.aws.amazon.com|222222222222-one" as const,
    activationEpoch: 1,
  },
  parent: null,
  depth: 0,
  route: "reissue",
  status: "active",
  attribution: "resolved",
  profileName: null,
  entryProfileName: "a",
  resolution: "none",
  accountId: "222222222222",
  principalLabel: "Role",
  expiresAt: null,
  commands: [],
  ...overrides,
});

describe("visible profile rendering", () => {
  it("uses the hook order and removes duplicate or unknown names", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["a", "b", "c"]));
    section.setVisibleProfiles(["c", "x", "a", "c"]);
    section.render();

    expect(rowNames(section)).toEqual(["c", "a"]);

    section.setVisibleProfiles(null);
    section.render();
    expect(rowNames(section)).toEqual(["a", "b", "c"]);
  });

  it("keeps hook results in one group while preserving sessions first", () => {
    const { section } = sectionWith();
    const profiles = {
      a: profile("a", { accountRef: "111111111111" }),
      b: profile("b", { accountRef: "222222222222" }),
    };
    section.setCurrentAccount("111111111111");
    section.setActive(configuration(["a", "b"], { profiles }));
    section.setVisibleProfiles(["b", "a"]);
    section.setSessions([session({ entryProfileName: "a" })]);
    section.render();

    expect(rowNames(section)).toEqual(["a", "b"]);
    expect(textOf(section.list)).not.toContain(
      copy.currentAccountGroup("111111111111"),
    );
    expect(textOf(section.list)).not.toContain(copy.otherAccountsGroup);
  });

  it("lists a hook result carrying a search-only tag without a search", () => {
    const { section } = sectionWith();
    section.setTagRules([{ tag: "rare", listed: "search" }]);
    section.setActive(
      configuration(["a", "b"], {
        profiles: {
          a: profile("a"),
          b: profile("b", { tags: ["rare"] }),
        },
      }),
    );
    section.setVisibleProfiles(["b"]);
    section.render();

    expect(rowNames(section)).toEqual(["b"]);
    expect(textOf(section.list)).not.toContain(copy.hiddenUntilSearch(1));
  });

  it("does not apply the tag selection to a hook result, but still applies the search text", () => {
    const { section } = sectionWith();
    section.setTagRules([{ tag: "prod", listed: "always" }]);
    section.setTagFilter(["prod"]);
    section.setActive(
      configuration(["alpha", "beta"], {
        profiles: {
          alpha: profile("alpha"),
          beta: profile("beta", { tags: ["prod"] }),
        },
      }),
    );
    section.setVisibleProfiles(["alpha", "beta"]);
    section.render();

    expect(rowNames(section)).toEqual(["alpha", "beta"]);

    section.setQuery("alp");
    section.render();
    expect(rowNames(section)).toEqual(["alpha"]);
  });

  it("says nothing about the selected tags when the hook returns nothing", () => {
    const { section } = sectionWith();
    section.setTagRules([{ tag: "prod", listed: "always" }]);
    section.setTagFilter(["prod"]);
    section.setActive(configuration(["a"]));
    section.setVisibleProfiles([]);
    section.render();

    const text = textOf(section.list);
    expect(rowNames(section)).toEqual([]);
    expect(text).toContain(copy.noMatchingProfiles);
    expect(text).not.toContain(copy.noProfileWithAllTags);
  });

  it("shows pending only after a configuration exists", () => {
    const { section } = sectionWith();
    section.setVisibleProfiles("pending");
    section.setActive(configuration(["a"]));

    expect(textOf(section.list)).toContain(copy.configurationLoading);
    expect(rowNames(section)).toEqual([]);

    section.setActive(null);
    expect(textOf(section.list)).toContain(copy.pasteConfiguration);

    section.setUnreadable("CONFIGURATION_UNREADABLE");
    expect(textOf(section.list)).toContain(copy.configurationUnreadable);
  });
});

describe("visible profile hook input", () => {
  it("returns ordered listed profiles and excludes missing profiles", () => {
    const { section } = sectionWith();
    expect(section.hookInput()).toBeNull();
    section.setOrder("priority");
    section.setActive(
      configuration(["a", "missing", "c"], {
        profiles: {
          a: profile("a", { arwPriority: null }),
          c: profile("c", { arwPriority: 1 }),
        },
      }),
    );

    const input = section.hookInput();
    expect(input?.profiles.map((item) => item.name)).toEqual(["c", "a"]);
    expect(input?.profiles[0]).toMatchObject({
      name: "c",
      label: "c",
      accountRef: "111111111111",
    });
  });

  it("passes reachable entry names and active sessions to the hook", () => {
    const { section } = sectionWith();
    const active = session({
      rowId: "console.aws.amazon.com|222222222222-active" as const,
      instance: {
        identitySlotKey: "console.aws.amazon.com|222222222222-active" as const,
        activationEpoch: 1,
      },
      profileName: null,
      entryProfileName: "a",
      expiresAt: 123,
    });
    section.setActive(configuration(["a", "b"]));
    section.setSessions([
      active,
      session({ status: "expired", entryProfileName: "b" }),
      session({ status: "inactive", entryProfileName: "a" }),
    ]);

    expect(section.hookInput()?.context.enterable).toEqual(["a", "b"]);
    expect(section.hookInput()?.context.sessions).toEqual([
      { profileName: "a", accountId: "222222222222", expiresAt: 123 },
    ]);
  });

  it("passes the selected tags in chip order, the order and the tag rules as plain data", () => {
    const { section } = sectionWith();
    section.setOrder("usage");
    section.setTagRules([
      { tag: "prod", listed: "always", color: "#cc0000", priority: 5 },
      { tag: "rare", listed: "search" },
    ]);
    section.setTagFilter(["rare", "prod"]);
    section.setActive(configuration(["a"]));

    const context = section.hookInput()?.context;
    expect(context?.tags).toEqual(["prod", "rare"]);
    expect(context?.order).toBe("usage");
    expect(context?.tagRules).toEqual([
      { tag: "prod", listed: "always" },
      { tag: "rare", listed: "search" },
    ]);
    expect(Array.isArray(context?.tags)).toBe(true);
    expect(Array.isArray(context?.tagRules)).toBe(true);
    expect(structuredClone(context)).toEqual(context);
  });

  it("describes current account and session profile independently", () => {
    const { section } = sectionWith();
    const active = session({
      rowId: "console.aws.amazon.com|222222222222-active" as const,
      instance: {
        identitySlotKey: "console.aws.amazon.com|222222222222-active" as const,
        activationEpoch: 1,
      },
      profileName: null,
      entryProfileName: "a",
    });
    section.setActive(configuration(["a"]));
    section.setSessions([active]);

    expect(section.hookInput()?.context.current).toBeNull();

    section.setCurrentAccount("111111111111");
    expect(section.hookInput()?.context.current).toEqual({
      accountId: "111111111111",
      profileName: null,
    });

    section.setCurrentAccount(null);
    section.setHere(active.rowId);
    expect(section.hookInput()?.context.current).toEqual({
      accountId: null,
      profileName: "a",
    });
  });
});
