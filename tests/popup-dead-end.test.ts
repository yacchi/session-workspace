import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";
import { deadEndOf } from "../src/domain/dead-end";
import {
  createProfileListSection,
  accountFilterOf,
  accountIsConfigured,
} from "../src/application/profile-list-section";
import { deadEndNotice } from "../src/application/popup-localization";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import type { TagRule } from "../src/domain/ui-settings";
import type { SessionViewRow } from "../src/shared/session-view-messages";

const REDIRECT =
  "https://210987654321.ap-northeast-1.console.aws.amazon.com/systems-manager/parameters/x/y/description?region=ap-northeast-1";

const signin = (path: string, params: Record<string, string>): string => {
  const query = new URLSearchParams(params).toString();
  return `https://signin.aws.amazon.com${path}?${query}`;
};

const withAccount = () =>
  deadEndOf(
    signin("/sessions/selector", {
      login_hint: "210987654321",
      redirect_uri: REDIRECT,
    }),
  );

const withoutAccount = () =>
  deadEndOf(
    signin("/oauth", {
      redirect_uri:
        "https://ap-northeast-1.console.aws.amazon.com/systems-manager/parameters/x/y/description?region=ap-northeast-1",
    }),
  );

describe("the destination notice", () => {
  it("names the account as 4-4-4 and shows only the destination path", () => {
    const dead = withAccount();
    if (dead === null) throw new Error("expected a dead end");

    expect(deadEndNotice("en", dead)).toEqual({
      choose: "Choose a role on the right to open this link",
      account: "2109-8765-4321",
      path: "/systems-manager/parameters/x/y/description",
    });
    expect(deadEndNotice("ja", dead)).toEqual({
      choose: "このリンクを開くロールを右から選んでください",
      account: "2109-8765-4321",
      path: "/systems-manager/parameters/x/y/description",
    });
  });

  it("has no account when the dead end has none", () => {
    const dead = withoutAccount();
    if (dead === null) throw new Error("expected a dead end");
    expect(dead.accountId).toBeNull();

    expect(deadEndNotice("en", dead).account).toBeNull();
    expect(deadEndNotice("ja", dead).account).toBeNull();
    expect(deadEndNotice("en", dead).path).toBe(
      "/systems-manager/parameters/x/y/description",
    );
  });

  it("never carries the query or the host", () => {
    const dead = withAccount();
    if (dead === null) throw new Error("expected a dead end");
    const { path } = deadEndNotice("en", dead);

    expect(path).not.toContain("region=");
    expect(path).not.toContain("console.aws.amazon.com");
  });
});

describe("accountFilterOf", () => {
  const profilesByName = {
    a: { accountRef: "111111111111" },
    b: { accountRef: "222222222222" },
  };

  it("applies no filter when there is no account", () => {
    expect(accountFilterOf(profilesByName, null)).toBeNull();
  });

  it("applies no filter when no profile belongs to the account", () => {
    expect(accountFilterOf(profilesByName, "333333333333")).toBeNull();
  });

  it("keeps the account when a profile belongs to it", () => {
    expect(accountFilterOf(profilesByName, "222222222222")).toBe(
      "222222222222",
    );
  });
});

describe("accountIsConfigured", () => {
  const profilesByName = { a: { accountRef: "111111111111" } };

  it("offers a link only when one of the profiles can open its account", () => {
    expect(accountIsConfigured(profilesByName, "111111111111")).toBe(true);
    expect(accountIsConfigured(profilesByName, "333333333333")).toBe(false);
  });

  it("offers a link that names no account", () => {
    expect(accountIsConfigured(profilesByName, null)).toBe(true);
  });
});

const TAG = "ops-team";

const rules: TagRule[] = [{ tag: TAG, listed: "always" }];

const profile = (name: string, accountRef: string, tags: string[] = []) => ({
  profileName: name,
  accountRef,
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
  arwSource: null,
  arwPriority: null,
  tags,
  accountName: null,
  usable: true,
  diagnostics: [],
});

const fleet = (): ActiveConfiguration =>
  ({
    schemaVersion: 1,
    rawIni: "",
    revision: 1,
    diagnostics: [],
    graph: {
      profilesByName: {
        one: profile("one", "111111111111"),
        two: profile("two", "222222222222"),
        three: profile("three", "222222222222", [TAG]),
        four: profile("four", "333333333333", [TAG]),
      },
      entryProfileNames: ["one", "two", "three", "four"],
      dependencyGraph: {
        nodeNames: ["one", "two", "three", "four"],
        edges: [],
        chainsByProfile: {},
        descendantsByProfile: {},
        cyclicProfileNames: [],
      },
      diagnostics: [],
    },
  }) as unknown as ActiveConfiguration;

const runningRow = (profileName: string, accountId: string): SessionViewRow =>
  ({
    rowId: `console.aws.amazon.com|${accountId}-${profileName}`,
    instance: {
      identitySlotKey: `console.aws.amazon.com|${accountId}-${profileName}`,
      activationEpoch: 1,
    },
    parent: null,
    depth: 0,
    route: "reissue",
    attribution: "resolved",
    entryProfileName: profileName,
    profileName,
    resolution: "confirmed-current",
    accountId,
    principalLabel: "Role",
    commands: [],
    status: "active",
    expiresAt: null,
  }) as SessionViewRow;

const fake = (element: unknown): FakeElement =>
  element as unknown as FakeElement;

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

const sessionItems = (section: ReturnType<typeof sectionWith>): number =>
  fake(section.list)
    .querySelectorAll("li")
    .filter((item) => item.className === "session-item").length;

const headingsOf = (section: ReturnType<typeof sectionWith>): string[] =>
  fake(section.list)
    .querySelectorAll("li")
    .filter((item) => item.className === "profile-group")
    .map((item) => item.textContent ?? "");

beforeEach(installFakeDocument);
afterEach(removeFakeDocument);

describe("the account filter in the role list", () => {
  it("keeps only the roles of the account", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setDeadEnd("222222222222", true);
    section.render();

    expect(rowNames(section)).toEqual(["three", "two"]);
  });

  it("shows everything when the account is null", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setDeadEnd(null, true);
    section.render();

    expect(rowNames(section)).toEqual(["four", "one", "three", "two"]);
  });

  it("shows everything when no role belongs to the account", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setDeadEnd("999999999999", true);
    section.render();

    expect(rowNames(section)).toEqual(["four", "one", "three", "two"]);
  });

  it("combines with the tag filter as an AND", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setDeadEnd("222222222222", true);
    section.setTagFilter([TAG]);
    section.render();

    expect(rowNames(section)).toEqual(["three"]);
  });

  it("goes back to the whole list when the dead end is left", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setDeadEnd("222222222222", true);
    section.render();
    section.setDeadEnd(null, false);
    section.render();

    expect(rowNames(section)).toEqual(["four", "one", "three", "two"]);
  });
});

describe("the dead-end state of the role list", () => {
  it("hides the running sessions and keeps their roles as rows", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setSessions([runningRow("one", "111111111111")]);
    section.setDeadEnd(null, true);
    section.render();

    expect(sessionItems(section)).toBe(0);
    expect(rowNames(section)).toEqual(["four", "one", "three", "two"]);
  });

  it("draws no heading over the linked account's roles alone", () => {
    const section = sectionWith();
    section.setTagRules(rules);
    section.setActive(fleet());
    section.setSessions([runningRow("one", "111111111111")]);
    section.setDeadEnd("222222222222", true);
    section.render();

    expect(headingsOf(section)).toEqual([]);
    expect(rowNames(section)).toEqual(["three", "two"]);
    expect(sessionItems(section)).toBe(0);
  });
});
