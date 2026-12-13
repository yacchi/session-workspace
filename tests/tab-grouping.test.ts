import { describe, expect, it } from "vitest";

import {
  placeOpenTabs,
  placeTabInGroup,
  TAB_GROUP_ID_NONE,
  type TabGroupBrowser,
} from "../src/background/tab-groups";
import {
  accountNameFor,
  MAX_TAB_GROUP_TITLE,
  TAB_GROUP_COLORS,
  tabGroupAction,
  tabGroupColorFor,
  uniqueTabGroupTitles,
} from "../src/domain/tab-grouping";

// SAYING WHICH TAB IS WHICH ACCOUNT, on the tab strip.
//
// The measurements this rests on are in
// `spec/observations/2026-08-24-tab-groups.md`, taken 2026-08-24 in a browser
// with no AWS session at all — tab groups have nothing to do with AWS.

const account = (
  over: Partial<Parameters<typeof accountNameFor>[0]> = {},
): Parameters<typeof accountNameFor>[0] => ({
  namesWritten: [],
  accountAlias: null,
  ...over,
});

describe("What an account is called", () => {
  // THE ACCOUNT, AND ONLY THE ACCOUNT.
  //
  // Not a shortage of options — a deliberate narrowing, for one invariant:
  // the number of groups can never exceed the number of accounts open. A
  // per-profile name makes the ceiling the number of PROFILES, and tab groups
  // are a thing that goes wrong by multiplying.
  it("takes what the operator calls the account", () => {
    expect(accountNameFor(account({ namesWritten: ["Acme-Sandbox"] }))).toBe(
      "Acme-Sandbox",
    );
  });

  // FIRST, because in an Organization it is usually the only name there is:
  // AWS's alias is empty for a member account.
  it("prefers the operator's word to AWS's", () => {
    expect(
      accountNameFor(
        account({ namesWritten: ["Acme-Sandbox"], accountAlias: "acme-sbx" }),
      ),
    ).toBe("Acme-Sandbox");
  });

  it("falls back to the alias when nobody wrote a name", () => {
    expect(accountNameFor(account({ accountAlias: "acme-sbx" }))).toBe(
      "acme-sbx",
    );
  });

  it("takes one name written on some of the account's profiles", () => {
    expect(
      accountNameFor(
        account({ namesWritten: [null, "Acme-Sandbox", null, "Acme-Sandbox"] }),
      ),
    ).toBe("Acme-Sandbox");
  });

  // DISAGREEMENT IS NOT A TIE TO BREAK. Picking one would name the group after
  // whichever profile came first, which is a per-profile name in disguise.
  it("names nothing when the account's profiles disagree", () => {
    expect(
      accountNameFor(
        account({
          namesWritten: ["Acme-Sandbox", "Sandbox"],
          accountAlias: "acme-sbx",
        }),
      ),
    ).toBeNull();
  });

  it("names nothing when there is no name anywhere", () => {
    expect(accountNameFor(account())).toBeNull();
    expect(accountNameFor(account({ accountAlias: "   " }))).toBeNull();
    expect(accountNameFor(account({ namesWritten: ["  "] }))).toBeNull();
  });
});

describe("Turning account names into labels", () => {
  const titles = (...names: string[]) => uniqueTabGroupTitles(names);

  // WHAT DISTINGUISHES NOTHING CAN GO. An affix every name shares separates
  // none of them, so removing it cannot change which account a label means —
  // and it is applied identically to every name, so distinctness survives by
  // construction.
  it("drops a prefix every name shares", () => {
    const map = titles("Acme-Sandbox", "Acme-Production", "Acme-Staging");

    expect(map.get("Acme-Sandbox")).toBe("Sandbox");
    expect(map.get("Acme-Production")).toBe("Production");
  });

  it("drops a shared suffix too", () => {
    const map = titles("Acme-Sandbox-Account", "Acme-Production-Account");

    expect(map.get("Acme-Sandbox-Account")).toBe("Sandbox");
    expect(map.get("Acme-Production-Account")).toBe("Production");
  });

  // NOTHING ELSE IS DROPPED, and this is the case that decided it.
  // "Org-Northwind" is unique, short, and a different organisation from
  // "Org-NorthwindTradingCompany". No rule reading the characters can tell that
  // from a name where the same cut would be harmless, so no rule tries.
  it("leaves a name whole when no affix is shared by all of them", () => {
    const map = titles(
      "Org-NorthwindTradingCompany",
      "Org-Riverside",
      "Acme-Reporting",
    );

    expect(map.get("Org-NorthwindTradingCompany")).toBe(
      "Org-NorthwindTradingCompany",
    );
    expect(map.get("Acme-Reporting")).toBe("Acme-Reporting");
  });

  // Measured: the 91 real account names this was built against fall into four
  // families with different prefixes, so no affix is common to all of them and
  // every name is shown whole. That is the right answer, not a missed
  // opportunity.
  it("drops nothing when the names come from several families", () => {
    const names = [
      "Acme-Reporting",
      "Org-Riverside",
      "Beta-Audit",
      "Gamma-Master",
    ];
    const map = titles(...names);

    for (const name of names) expect(map.get(name)).toBe(name);
  });

  // Prefix and suffix are tried together, then each alone: losing one must not
  // cost the other. Here the shared suffix would swallow "Prod" whole, so only
  // the prefix goes.
  it("keeps the affix it can when it cannot have both", () => {
    const map = titles("Acme-Prod", "Acme-Staging-Prod");

    expect(map.get("Acme-Prod")).toBe("Prod");
    expect(map.get("Acme-Staging-Prod")).toBe("Staging-Prod");
  });

  // Never so much that a name disappears into the affix.
  it("keeps a name that is the whole of another's prefix", () => {
    const map = titles("acme", "acme-sandbox");

    expect(map.get("acme")).toBe("acme");
    expect(map.get("acme-sandbox")).toBe("acme-sandbox");
  });

  it("keeps every account distinct", () => {
    const names = ["Acme-A", "Acme-AB", "Acme-B", "Beta"];

    expect(new Set(titles(...names).values()).size).toBe(names.length);
  });

  // THE BACKSTOP. Chrome imposes no limit and does not truncate — a
  // 4096-character title was stored and read back intact, measured
  // 2026-08-24 — so this is only for a name nobody meant as a label.
  //
  // And it CUTS, marking that it cut. "Org-Northwind" reads as a complete name
  // and is therefore a lie; "Org-NorthwindConsulti…" reads as a name that
  // continues, which is true.
  it("cuts only what nobody meant as a label, and says it was cut", () => {
    const long = `Acme${"Verylongword".repeat(6)}`;
    const title = titles(long, "Beta").get(long)!;

    expect(title).toHaveLength(MAX_TAB_GROUP_TITLE);
    expect(title.endsWith("…")).toBe(true);
  });

  // A cut can collide where the names did not, and the affix removal cannot
  // save it: the affix has to be common to EVERY name, so a third name that
  // shares nothing leaves the long pair intact. Distinctness is the first
  // requirement and shortness the last, so the whole name goes on the chip.
  it("gives up the cut rather than the distinction", () => {
    const base = "Acme".padEnd(MAX_TAB_GROUP_TITLE + 8, "x");
    const map = titles(`${base}One`, `${base}Two`, "Beta");

    expect(map.get(`${base}Two`)).toBe(`${base}Two`);
    expect(new Set(map.values()).size).toBe(3);
  });

  it("ignores blank names rather than making a group with no title", () => {
    expect([...titles("  ", "Acme").keys()]).toEqual(["Acme"]);
  });
});

describe("The colour", () => {
  // Derived, so the same account is the same colour in every window and across
  // restarts without anything being stored — which matters because a group's
  // id is only "unique within a browser session".
  it("is the same every time for the same name", () => {
    expect(tabGroupColorFor("acme-sandbox")).toBe(
      tabGroupColorFor("acme-sandbox"),
    );
  });

  it("is one Chrome will accept", () => {
    for (const name of ["acme", "prod", "ci", "", "とても長い日本語の名前"])
      expect(TAB_GROUP_COLORS).toContain(tabGroupColorFor(name));
  });

  it("spreads a handful of names over more than one colour", () => {
    const names = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"];
    expect(new Set(names.map(tabGroupColorFor)).size).toBeGreaterThan(1);
  });
});

describe("Whether to touch the tab's group at all", () => {
  it("joins a tab that is in no group", () => {
    expect(tabGroupAction({ currentTitle: null, wantedTitle: "sandbox" })).toBe(
      "join",
    );
  });

  // The reader filed it somewhere of their own. This feature is not entitled
  // to overrule that, and moving it would be a change they did not ask for on
  // a part of the browser they arranged themselves.
  it("leaves a tab the reader put somewhere else alone", () => {
    expect(
      tabGroupAction({
        currentTitle: "mine",
        wantedTitle: "sandbox",
        ours: new Set(["sandbox", "prod"]),
      }),
    ).toBe("leave-alone");
  });

  // A SESSION THAT MOVED ACCOUNTS TAKES ITS TAB WITH IT.
  //
  // The tab stays where this feature last put it, which was right for the
  // session that used to be there and is a lie about the one there now — 実測
  // 2026-08-25, the same slot showing in two account groups at once. Only a
  // group this feature named is moved out of, and half-filed is the state
  // worth avoiding: either these groups mean the account or they mean nothing.
  it("moves a tab out of a group this feature made when the account changed", () => {
    expect(
      tabGroupAction({
        currentTitle: "prod",
        wantedTitle: "sandbox",
        ours: new Set(["sandbox", "prod"]),
      }),
    ).toBe("join");
  });

  // Ours is decided by NAME, and a name this feature does not use is not one.
  it("does not claim a group it would never have named", () => {
    expect(
      tabGroupAction({
        currentTitle: "prod",
        wantedTitle: "sandbox",
        ours: new Set(["sandbox"]),
      }),
    ).toBe("leave-alone");
  });

  // Told nothing about which groups are ours, it moves nothing: the caller that
  // does not know cannot be the one that decides to rearrange the strip.
  it("moves nothing when it is not told what it made", () => {
    expect(
      tabGroupAction({ currentTitle: "prod", wantedTitle: "sandbox" }),
    ).toBe("leave-alone");
  });

  it("does nothing when it is already there", () => {
    expect(
      tabGroupAction({ currentTitle: "sandbox", wantedTitle: "sandbox" }),
    ).toBe("leave-alone");
  });

  it("does nothing when there is nowhere to put it", () => {
    expect(tabGroupAction({ currentTitle: null, wantedTitle: null })).toBe(
      "leave-alone",
    );
  });
});

const fakeBrowser = (
  over: Partial<{
    tab: { windowId: number; groupId: number } | null;
    groupTitle: string | null;
    existing: ReadonlyArray<{ id: number }>;
    newGroupId: number | null;
  }> = {},
) => {
  const calls: string[] = [];
  const queries: Array<{ title: string; windowId: number }> = [];
  const grouped: Array<{ tabId: number; groupId?: number; windowId?: number }> =
    [];
  const updated: Array<{ groupId: number; title: string }> = [];
  const browser: TabGroupBrowser = {
    async getTab() {
      calls.push("getTab");
      return over.tab === undefined
        ? { windowId: 7, groupId: TAB_GROUP_ID_NONE }
        : over.tab;
    },
    async getGroup() {
      calls.push("getGroup");
      return over.groupTitle === undefined
        ? null
        : { title: over.groupTitle ?? undefined };
    },
    async queryGroups(query) {
      queries.push(query);
      return over.existing ?? [];
    },
    async group(input) {
      grouped.push(input);
      return over.newGroupId === undefined ? 99 : over.newGroupId;
    },
    async updateGroup(groupId, properties) {
      updated.push({ groupId, title: properties.title });
    },
  };
  return { browser, calls, queries, grouped, updated };
};

// WHY A TAB IS NOT IN ITS GROUP, which used to be eight situations arriving as
// the same nothing: the switch is off, the session cannot be named, the account
// has no name, the tab is in a group already, Chrome refused. A reader looking
// at an ungrouped tab had nothing to read — asked directly on 2026-08-25, and
// the answer was that it is in no log at all.
describe("Why a tab was not filed", () => {
  it("tells the reasons apart instead of returning the same nothing", async () => {
    expect(
      await placeTabInGroup(fakeBrowser({ tab: null }).browser, 1, "Sandbox"),
    ).toEqual({ placed: false, reason: "tab-gone" });

    // Already in one: including the wanted group, where there is nothing to do,
    // and any other, because a group the reader made is theirs.
    expect(
      await placeTabInGroup(
        fakeBrowser({ tab: { windowId: 7, groupId: 3 }, groupTitle: "Theirs" })
          .browser,
        1,
        "Sandbox",
      ),
    ).toEqual({ placed: false, reason: "in-another-group" });

    // And the commonest outcome of all, which is nothing being wrong: the tab
    // is where it belongs. Told apart because only one of the two is what a
    // reader means when they say a tab did not join its group.
    expect(
      await placeTabInGroup(
        fakeBrowser({ tab: { windowId: 7, groupId: 3 }, groupTitle: "Sandbox" })
          .browser,
        1,
        "Sandbox",
      ),
    ).toEqual({ placed: false, reason: "already-filed" });

    // Chrome refused the call.
    expect(
      await placeTabInGroup(
        fakeBrowser({ newGroupId: null }).browser,
        1,
        "Sandbox",
      ),
    ).toEqual({ placed: false, reason: "refused" });
  });

  // And the one that succeeded says whether it MADE the group, which is the
  // only case that names one.
  it("says whether the group was made or joined", async () => {
    expect(await placeTabInGroup(fakeBrowser().browser, 1, "Sandbox")).toEqual({
      placed: true,
      created: true,
      moved: false,
    });
  });

  // AND WHETHER IT TOOK THE TAB OUT OF SOMETHING, which is the only placement
  // the reader sees happen to a tab they were already looking at.
  it("says when a tab was taken out of a group this feature made", async () => {
    const f = fakeBrowser({
      tab: { windowId: 7, groupId: 3 },
      groupTitle: "Prod",
      existing: [{ id: 5 }],
    });

    expect(
      await placeTabInGroup(
        f.browser,
        1,
        "Sandbox",
        new Set(["Sandbox", "Prod"]),
      ),
    ).toEqual({ placed: true, created: false, moved: true });

    expect(f.grouped).toEqual([{ tabId: 1, groupId: 5 }]);
  });
});

describe("Placing a tab", () => {
  it("creates the group and names it when there is none in this window", async () => {
    const f = fakeBrowser();

    expect(await placeTabInGroup(f.browser, 1, "sandbox")).toMatchObject({
      placed: true,
    });

    expect(f.grouped).toEqual([{ tabId: 1, windowId: 7 }]);
    expect(f.updated).toEqual([{ groupId: 99, title: "sandbox" }]);
  });

  // PER WINDOW. A group cannot span windows, so the same name is a different
  // group in each. Querying without the window would find one somewhere else
  // and the join would be refused.
  it("looks for the group in the tab's own window", async () => {
    const f = fakeBrowser({
      tab: { windowId: 42, groupId: TAB_GROUP_ID_NONE },
    });

    await placeTabInGroup(f.browser, 1, "sandbox");

    expect(f.queries).toEqual([{ title: "sandbox", windowId: 42 }]);
  });

  it("joins the group that is already in this window", async () => {
    const f = fakeBrowser({ existing: [{ id: 5 }] });

    expect(await placeTabInGroup(f.browser, 1, "sandbox")).toMatchObject({
      placed: true,
    });

    expect(f.grouped).toEqual([{ tabId: 1, groupId: 5 }]);
    // NOT renamed. It may be one the reader made, and on a saved group the
    // rename can be refused outright.
    expect(f.updated).toEqual([]);
  });

  // A saved group is not returned by `tabGroups.query` but is still on the
  // reader's bookmarks bar — an extension that only queries makes a second
  // group of the same name. The TAB knows which group it is in, and the tab is
  // the thing being placed.
  it("believes the tab over the group list", async () => {
    const f = fakeBrowser({
      tab: { windowId: 7, groupId: 3 },
      groupTitle: "sandbox",
      existing: [],
    });

    expect(await placeTabInGroup(f.browser, 1, "sandbox")).toMatchObject({
      placed: false,
    });

    expect(f.queries).toEqual([]);
    expect(f.grouped).toEqual([]);
  });

  it("does nothing when there is no name for the group", async () => {
    const f = fakeBrowser();

    expect(await placeTabInGroup(f.browser, 1, null)).toMatchObject({
      placed: false,
    });

    expect(f.calls).toEqual([]);
  });

  it("does nothing when the tab is gone", async () => {
    const f = fakeBrowser({ tab: null });

    expect(await placeTabInGroup(f.browser, 1, "sandbox")).toMatchObject({
      placed: false,
    });

    expect(f.grouped).toEqual([]);
  });

  // Chrome answering nothing is not a reason to name a group that may not
  // exist.
  it("names nothing when the group could not be created", async () => {
    const f = fakeBrowser({ newGroupId: null });

    expect(await placeTabInGroup(f.browser, 1, "sandbox")).toMatchObject({
      placed: false,
    });

    expect(f.updated).toEqual([]);
  });
});

// TABS THAT WERE ALREADY OPEN.
//
// Grouping ran on a tab load and nowhere else, so turning the switch on filed
// nothing until every tab happened to be reloaded, and a browser that already
// had Console tabs open kept them ungrouped for as long as they stayed open.
// Both reported 2026-08-24; the tabs and their sessions were there all along,
// and nothing looked.
describe("Filing the tabs that are already open", () => {
  const browserFor = () => {
    const grouped: Array<{ tabId: number; title: string }> = [];
    let nextGroup = 100;
    const titles = new Map<number, string>();
    return {
      grouped,
      browser: {
        getTab: async () => ({ windowId: 1, groupId: TAB_GROUP_ID_NONE }),
        getGroup: async (groupId: number) => ({ title: titles.get(groupId) }),
        queryGroups: async () => [],
        group: async ({ tabId }: { tabId: number }) => {
          nextGroup += 1;
          grouped.push({ tabId, title: "" });
          return nextGroup;
        },
        updateGroup: async (groupId: number, properties: { title: string }) => {
          titles.set(groupId, properties.title);
          const last = grouped.at(-1);
          if (last) last.title = properties.title;
        },
      },
    };
  };

  it("files every tab the title function claims, and leaves the rest alone", async () => {
    const { browser, grouped } = browserFor();

    await placeOpenTabs(
      browser as never,
      [
        { id: 1, url: "https://acme.console.aws.amazon.com/" },
        { id: 2, url: "https://example.test/" },
        { id: 3, url: "https://beta.console.aws.amazon.com/" },
        { url: "https://no-id.console.aws.amazon.com/" },
      ],
      async (url) =>
        url.includes("acme")
          ? { title: "Acme", ours: new Set(["Acme"]) }
          : null,
    );

    expect(grouped).toEqual([{ tabId: 1, title: "Acme" }]);
  });

  // A sweep must never take a group apart: somebody who grouped their own tabs
  // did not ask this extension to undo it.
  it("ungroups nothing", async () => {
    const { browser, grouped } = browserFor();

    await placeOpenTabs(
      browser as never,
      [{ id: 1, url: "https://acme.console.aws.amazon.com/" }],
      async () => null,
    );

    expect(grouped).toEqual([]);
  });
});
