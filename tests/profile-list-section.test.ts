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

// The list the popup exists for, built and driven rather than read as text.
//
// It used to be two hundred lines in the middle of popup.ts, wired to six
// module-level variables, so every claim about it had to be made by asserting
// that the file contained some particular line. Those assertions passed while
// the list was wrong — a source string cannot tell you what a lapsed session
// does to the rows on screen — and broke the moment the code moved without any
// behaviour changing at all.

const copy = popupCopy("en");
// The fields a row carries as a SESSION rather than as a profile. Fixed here
// because these cases are about the profile list, not about which slot a
// session is in — a test that spells them out per row would be saying something
// it does not mean.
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
    revision?: number;
  } = {},
): ActiveConfiguration =>
  ({
    schemaVersion: 1,
    rawIni: "",
    revision: overrides.revision ?? 3,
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

const sectionWith = (
  extra: { onEnterSession?: (identitySlotKey: string) => void } = {},
) => {
  const switched: string[] = [];
  const section = createProfileListSection({
    document,
    locale: () => "en",
    onSwitch: (name) => switched.push(name),
    ...extra,
  });
  return { section, switched };
};

const fake = (element: unknown): FakeElement =>
  element as unknown as FakeElement;

// textContent on the fake is what was assigned to that element, so the text a
// reader actually sees is the whole subtree joined.
const textOf = (element: unknown): string => {
  const node = fake(element);
  return [
    node.textContent ?? "",
    ...node.children.map((child) => textOf(child)),
  ].join(" ");
};

// A row is text and marks over the characters the reader typed, so its words
// are spread across children and joined with nothing between them.
const rowText = (element: unknown): string => {
  const node = fake(element);
  return [node.textContent ?? "", ...node.children.map(rowText)].join("");
};

// The row AND its gutter. The branch line is drawn beside the card rather than
// inside it — see `.session-item` — so a test that only reads the button would
// be looking at the wrong half of the row.
const itemFor = (
  section: ReturnType<typeof sectionWith>["section"],
  name: string,
): string => {
  const item = fake(section.list).children.find((child) =>
    rowText(child).includes(name),
  );
  if (!item) throw new Error(`no item for ${name}`);
  return rowText(item);
};

const rows = (section: ReturnType<typeof sectionWith>["section"]) =>
  fake(section.list)
    .querySelectorAll("button")
    .filter((button) => button.dataset.profileName !== undefined);

const rowNames = (section: ReturnType<typeof sectionWith>["section"]) =>
  rows(section).map((button) => button.dataset.profileName);

// The row the list marks as selected, as a screen reader is told it.
const selectedName = (
  section: ReturnType<typeof sectionWith>["section"],
): string | null =>
  fake(section.list)
    .querySelectorAll("button")
    .find((button) => button.getAttribute("aria-selected") === "true")?.dataset
    .profileName ?? null;

const clickRow = (
  section: ReturnType<typeof sectionWith>["section"],
  name: string,
): FakeElement => {
  const button = rows(section).find(
    (candidate) => candidate.dataset.profileName === name,
  );
  if (!button) throw new Error(`no row for ${name}`);
  button.dispatch("click");
  return button;
};

describe("What the list says when it has nothing to show", () => {
  it("does not claim there is no configuration before it has asked", () => {
    const { section } = sectionWith();

    section.render();

    expect(section.list.textContent).toBe(copy.configurationLoading);
    expect(rowNames(section)).toEqual([]);
  });

  // The whole reason this list holds two pieces of state. "Paste a
  // configuration in" and "wait and reopen" are opposite instructions, and the
  // second is the only correct one after a failed read.
  it("says it could not read, with the code, when the read failed", () => {
    const { section } = sectionWith();

    section.setUnreadable("CONFIGURATION_UNREADABLE");

    expect(section.list.textContent).toContain(copy.configurationUnreadable);
    expect(section.list.textContent).toContain("CONFIGURATION_UNREADABLE");
  });

  // A read that ARRIVED and answered "there is none" is a fact about this
  // machine, not a read still in flight. This is the one case where telling the
  // reader to paste a configuration in is right — and the popup used to render
  // it as a permanent "loading", because a null answer was stored as unread.
  it("says there is none only when the answer really was none", () => {
    const { section } = sectionWith();

    section.setActive(null);

    expect(section.list.textContent).toBe(copy.pasteConfiguration);
  });

  // An expired Identity Center session means the configuration cannot be
  // REFRESHED, not that the roles in it stopped existing. A list that empties
  // itself here takes away the only thing this window does, at exactly the
  // moment the user is most likely to be reaching for it.
  it("keeps every row when a later read fails", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));

    section.setUnreadable("CONFIGURATION_UNREADABLE");

    expect(rowNames(section)).toEqual(["alpha", "beta"]);
  });
});

describe("The rows", () => {
  // There is no heading over the list: in a window whose entire purpose is this
  // list, a heading says "list" to somebody already looking at one, and costs a
  // line the list would otherwise have. The name still has to exist for anyone
  // not looking at it, which is what makes dropping the heading affordable.
  it("carries an accessible name even though nothing on screen says one", () => {
    const { section } = sectionWith();

    section.setActive(configuration(["alpha"]));

    expect(fake(section.list).getAttribute("aria-label")).toBe(
      copy.initialSelection,
    );
    expect(fake(section.list).getAttribute("aria-live")).toBe("polite");
  });

  it("offers one button per entry profile, each naming the switch it starts", () => {
    const { section } = sectionWith();

    section.setActive(configuration(["alpha"]));

    const [button] = rows(section);
    expect(button.getAttribute("aria-label")).toBe(copy.switchProfile("alpha"));
    // ONE label. The role used to be printed beside the profile name, and in
    // any generated configuration the profile name already ends in the role:
    // "team-admin · AdministratorAccess". The row says
    // display_name when the configuration sets one, and the profile name when
    // it does not — the role and the account stay searchable either way.
    expect(rowText(button)).toBe("alpha");
  });

  // Clicking a row IS the switch, as in AESR. Selecting it is the side effect.
  it("starts the switch on click, and selects the row it started", () => {
    const { section, switched } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));

    clickRow(section, "beta");

    expect(switched).toEqual(["beta"]);
    expect(selectedName(section)).toBe("beta");
    const beta = rows(section).find(
      (button) => button.dataset.profileName === "beta",
    );
    expect(beta?.getAttribute("aria-pressed")).toBe("true");
  });

  // The row is rebuilt by the render the click triggers, so focus has to be put
  // back on the row that REPLACED it, or a keyboard user is returned to the top
  // of the document mid-switch. The replacement is a different element, which is
  // why this checks where focus ended up rather than that focus was called.
  it("puts focus on the row that replaced the one clicked from the keyboard", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    const before = rows(section).find(
      (button) => button.dataset.profileName === "beta",
    );
    before?.focus();

    before?.dispatch("click");

    const focused = (
      document as unknown as { activeElement: FakeElement | null }
    ).activeElement;
    expect(focused?.dataset.profileName).toBe("beta");
    expect(focused).not.toBe(before);
    expect(rows(section)).toContain(focused);
  });

  // A click with the pointer leaves focus where the browser put it. Stealing it
  // back would be the surface deciding it knows better than the input device.
  it("does not move focus when the click did not come from the row", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));

    clickRow(section, "alpha");

    expect(rows(section)[0].focused).toBe(0);
  });

  it("shows only the rows the query matches, by name, role, or account", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));

    section.setQuery("role-be");
    section.render();

    expect(rowNames(section)).toEqual(["beta"]);
  });

  it("finds a row from letters that are not next to each other", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["acme-sandbox-admin", "billing"]));

    section.setQuery("asa");
    section.render();

    expect(rowNames(section)).toEqual(["acme-sandbox-admin"]);
  });

  // The words are two things the reader knows about one row, not a phrase. The
  // substring this replaced could only find them in the order they happened to
  // be joined in.
  it("finds a row from words typed in either order", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["prod-workload", "dev-workload"]));

    section.setQuery("workload prod");
    section.render();

    expect(rowNames(section)).toEqual(["prod-workload"]);
  });

  // The reason the query gets to decide the order at all: filtering alone
  // leaves the row the reader meant somewhere in a list of forty.
  // TYPE, THEN ENTER.
  //
  // The popup opens with the caret in the search box, and the whole reason it
  // does is to reach one role out of hundreds without touching the mouse. That
  // only works if narrowing the list leaves something for Enter to act on.
  //
  // It did not: `activateSelected` read a selection that had never been set and
  // returned false, so Enter did nothing at all and looked broken. Reported
  // from real use 2026-08-04.
  it("selects the best match while a query is narrowing the list, so Enter has something to press", () => {
    const { section, switched } = sectionWith();
    section.setActive(configuration(["alpha-pair-of-doors", "zeta-prod"]));

    section.setQuery("prod");
    section.render();

    expect(selectedName(section)).toBe("zeta-prod");
    expect(section.activateSelected()).toBe(true);
    expect(switched).toEqual(["zeta-prod"]);
  });

  // ...and not while the box is empty. The top row is then whatever sorted
  // first, and a stray Enter would open an AWS session nobody named.
  it("selects nothing while the search box is empty", () => {
    const { section, switched } = sectionWith();
    section.setActive(configuration(["alpha-pair-of-doors", "zeta-prod"]));

    section.setQuery("");
    section.render();

    expect(selectedName(section)).toBeNull();
    expect(section.activateSelected()).toBe(false);
    expect(switched).toEqual([]);
  });

  it("puts the closest match first, ahead of the order it would be in", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha-pair-of-doors", "zeta-prod"]));

    section.setQuery("prod");
    section.render();

    expect(rowNames(section)).toEqual(["zeta-prod", "alpha-pair-of-doors"]);
  });

  // ...and the reason it does not get to decide all of it: between rows the
  // query cannot tell apart, the order the reader chose is still the answer.
  it("keeps the chosen order between rows that match equally well", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["prod-b", "prod-a"]));

    section.setQuery("prod");
    section.render();

    expect(rowNames(section)).toEqual(["prod-a", "prod-b"]);
  });

  it("marks the characters the reader typed, so the order can be read", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["sandbox"]));

    section.setQuery("sbx");
    section.render();

    const marks = rows(section)[0]
      .children.filter((child) => child.className === "match")
      .map((child) => child.textContent);
    expect(marks).toEqual(["s", "b", "x"]);
  });

  // An IME is a mode that persists across windows, so the popup opens in it. It
  // cannot be turned off from an extension — so what it produced is read back
  // as the keys that produced it.
  it("finds the row when the IME was left on", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["sandbox", "billing"]));

    section.setQuery("さんｄぼｘ");
    section.render();

    expect(rowNames(section)).toEqual(["sandbox"]);
  });

  // Nothing matched is not the same as nothing configured, and the advice for
  // it — change what you typed — is different again.
  it("says nothing matched rather than repeating that there is no configuration", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));

    section.setQuery("nothing like this");
    section.render();

    expect(section.list.textContent).toBe(copy.noMatchingProfiles);
    expect(selectedName(section)).toBeNull();
  });

  it("orders by the preference it was given, and keeps that order stable", () => {
    const { section } = sectionWith();
    section.setActive(
      configuration(["alpha", "beta", "gamma"], {
        profiles: {
          alpha: profile("alpha", { arwPriority: 1 }),
          beta: profile("beta", { arwPriority: 9 }),
          gamma: profile("gamma"),
        },
      }),
    );

    section.setOrder("priority");
    section.render();

    // Ranked first, highest first; unranked below everything ranked.
    expect(rowNames(section)).toEqual(["beta", "alpha", "gamma"]);
  });

  it("orders by how often each profile was actually used", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));

    section.setUsage({
      schemaVersion: 1,
      countsByProfile: { beta: 4, alpha: 1 },
    });
    section.setOrder("usage");
    section.render();

    expect(rowNames(section)).toEqual(["beta", "alpha"]);
  });
});

// There is no mode badge and no revision line here. Neither is something the
// reader chooses or can act on from this window, and announcing either on every
// open spends the popup's scarcest space on somebody trying to reach a role.
// Both are stated on the options page: tests/phase18-effective-configuration.
// THE ROW THE READER IS STANDING ON.
//
// "In use" is true of every open session; only one of them is the page they are
// looking at, and while they are in the popup that is the more useful of the
// two. The same fact the session fold marks its own row with — handed up rather
// than worked out again, so the two lists cannot disagree. 構成 B, 2026-08-25.
describe("Which session the reader is looking at", () => {
  it("says so on the row, and says nothing weaker on the others", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.setSessions([
      {
        ...sessionFields,
        rowId: "console.aws.amazon.com|222222222222-a",
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
      {
        ...sessionFields,
        rowId: "console.aws.amazon.com|222222222222-b",
        profileName: "beta",
        entryProfileName: "beta",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
    ]);

    // The SLOT, not the profile. One profile can hold several sessions, and a
    // mark placed by name lights up every row of that role.
    section.setHere("console.aws.amazon.com|222222222222-b");

    const text = textOf(section.list);
    expect(text).toContain("The tab you are on");
  });
});

describe("What the list deliberately does not say", () => {
  it("hands back only the list", () => {
    const { section } = sectionWith();

    expect(Object.keys(section).sort()).toEqual([
      // Moving and activating a selection, because the keys that do it are
      // pressed in the search box: the list is the only thing that knows which
      // row is next, and the search box is where the focus is.
      "activateSelected",
      "hookInput",
      "list",
      "moveSelection",
      "render",
      "selectedRowId",
      "setActive",
      // Which account is on screen. Its roles are offered first, and that is a
      // fact about the tab, so it is told to the list rather than looked up by
      // it.
      "setCurrentAccount",
      "setDeadEnd",
      // WHICH SESSION THE READER IS LOOKING AT. Told to the list for the same
      // reason as the two around it: the block that knows is elsewhere on the
      // page, and two answers to "where am I" would be two things on screen to
      // reconcile.
      "setHere",
      "setOrder",
      "setQuery",
      // Which sessions are running, told to the list for the same reason: the
      // block that asks the lifecycle question is elsewhere on the page, and
      // asking it twice would give two answers to show at once.
      "setSessions",
      "setTagFilter",
      "setTagRules",
      "setUnreadable",
      "setUsage",
      "setVisibleProfiles",
    ]);
  });

  it("never states the revision it is showing", () => {
    const { section } = sectionWith();

    section.setActive(configuration(["alpha"], { revision: 12 }));

    expect(textOf(section.list)).not.toContain("12");
  });
});

// The popup opens with the caret in the search box, and exists to reach one
// role out of hundreds. Typing narrows the list; the row that is left should be
// one key away, not a reach for the mouse.
describe("Reaching a row from the keyboard", () => {
  it("walks the rows that are actually shown, and stops at the ends", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta", "gamma"]));

    expect(selectedName(section)).toBeNull();
    section.moveSelection(1);
    expect(selectedName(section)).toBe("alpha");
    section.moveSelection(1);
    expect(selectedName(section)).toBe("beta");
    section.moveSelection(-1);
    expect(selectedName(section)).toBe("alpha");
    // Not a wrap: a list of hundreds that jumps end to end reads as a glitch.
    section.moveSelection(-1);
    expect(selectedName(section)).toBe("alpha");
  });

  it("walks only what the filter left", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta", "gamma"]));
    section.setQuery("bet");
    section.render();

    section.moveSelection(1);
    expect(selectedName(section)).toBe("beta");
    section.moveSelection(1);
    expect(selectedName(section)).toBe("beta");
  });

  it("switches to the selected row, and says when there is nothing to switch to", () => {
    const { section, switched } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));

    // Nothing selected yet: the key is left alone rather than swallowed into
    // silence.
    expect(section.activateSelected()).toBe(false);
    expect(switched).toEqual([]);

    section.moveSelection(1);
    expect(section.activateSelected()).toBe(true);
    expect(switched).toEqual(["alpha"]);
  });
});

// GOING UP AND DOWN INSIDE ONE ACCOUNT.
//
// ReadOnly to Admin and back is the most frequent switch there is, and it was
// the one buried alphabetically among hundreds of rows. The account the reader
// is looking at gets a group of its own at the top.
describe("The account already on screen", () => {
  const spread = () =>
    configuration(["here-admin", "far-admin", "here-readonly"], {
      profiles: {
        "here-admin": profile("here-admin", { accountRef: "222222222222" }),
        "far-admin": profile("far-admin", { accountRef: "333333333333" }),
        "here-readonly": profile("here-readonly", {
          accountRef: "222222222222",
        }),
      },
    });

  it("puts its roles first, under a heading naming it", () => {
    const { section } = sectionWith();
    section.setActive(spread());
    section.setCurrentAccount("222222222222");
    section.render();

    expect(rowNames(section)).toEqual([
      "here-admin",
      "here-readonly",
      "far-admin",
    ]);
    const headings = fake(section.list)
      .querySelectorAll("li")
      .filter((item) => item.className === "profile-group")
      .map((item) => item.textContent);
    expect(headings).toEqual([
      copy.currentAccountGroup("222222222222"),
      copy.otherAccountsGroup,
    ]);
  });

  it("groups nothing when the tab is not a Console session", () => {
    const { section } = sectionWith();
    section.setActive(spread());
    section.setCurrentAccount(null);
    section.render();

    expect(rowNames(section)).toEqual([
      "far-admin",
      "here-admin",
      "here-readonly",
    ]);
    expect(
      fake(section.list)
        .querySelectorAll("li")
        .filter((item) => item.className === "profile-group"),
    ).toHaveLength(0);
  });

  // With a query the top of the list belongs to the score. A heading in the
  // middle of search results would claim an order the score does not have.
  it("stops grouping while something is typed", () => {
    const { section } = sectionWith();
    section.setActive(spread());
    section.setCurrentAccount("222222222222");
    section.setQuery("admin");
    section.render();

    expect(
      fake(section.list)
        .querySelectorAll("li")
        .filter((item) => item.className === "profile-group"),
    ).toHaveLength(0);
  });

  // The heading is not a row: nothing may land on it, and the keys that walk
  // the list must not stop there.
  it("never offers the heading as something to switch to", () => {
    const { section } = sectionWith();
    section.setActive(spread());
    section.setCurrentAccount("222222222222");
    section.render();

    // `moveSelection` answers with the row's id, for the search box to point
    // at; what it selected is read off the row it marked.
    const walked: (string | null)[] = [];
    for (let step = 0; step < 3; step += 1) {
      section.moveSelection(1);
      walked.push(selectedName(section));
    }
    expect(walked).toEqual(["here-admin", "here-readonly", "far-admin"]);
  });
});

// Going back to a session that already exists costs nothing, and finding it by
// scrolling past three hundred rows is the reason a second one gets made. The
// sessions come first — above the current account, because a reader holding
// four roles wants all four together and three of them are elsewhere.
describe("Where the sessions already open appear in the list", () => {
  const spreadAcross = () =>
    configuration(["here-admin", "far-admin", "far-readonly"], {
      profiles: {
        "here-admin": profile("here-admin", { accountRef: "222222222222" }),
        "far-admin": profile("far-admin", { accountRef: "333333333333" }),
        "far-readonly": profile("far-readonly", { accountRef: "333333333333" }),
      },
    });

  it("puts what is running above the account the reader is looking at", () => {
    const { section } = sectionWith();
    section.setActive(spreadAcross());
    section.setCurrentAccount("222222222222");
    section.setSessions([
      {
        ...sessionFields,
        profileName: "far-readonly",
        entryProfileName: "far-readonly",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
    ]);
    section.render();

    expect(rowNames(section)).toEqual([
      "far-readonly",
      "here-admin",
      "far-admin",
    ]);
  });

  // The headings name the groups that were drawn. An empty group is not drawn
  // at all, so a title can never stand over rows that belong to another one.
  it("names each group it drew, and draws none that is empty", () => {
    const { section } = sectionWith();
    section.setActive(spreadAcross());
    section.setCurrentAccount(null);
    section.setSessions([
      {
        ...sessionFields,
        profileName: "far-admin",
        entryProfileName: "far-admin",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
    ]);
    section.render();

    const headings = fake(section.list)
      .querySelectorAll("li")
      .filter((item) => item.className === "profile-group")
      .map((item) => item.textContent);
    expect(headings).toEqual([
      copy.runningSessionsGroup,
      copy.otherAccountsGroup,
    ]);
  });

  // With a query the top of the list belongs to the query — the same rule the
  // account grouping already follows, for the same reason.
  it("groups nothing while something is typed", () => {
    const { section } = sectionWith();
    section.setActive(spreadAcross());
    section.setCurrentAccount("222222222222");
    section.setSessions([
      {
        ...sessionFields,
        profileName: "far-readonly",
        entryProfileName: "far-readonly",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
    ]);
    section.setQuery("admin");
    section.render();

    expect(
      fake(section.list)
        .querySelectorAll("li")
        .filter((item) => item.className === "profile-group"),
    ).toHaveLength(0);
  });
});

// A row is pressed to MAKE a session. Somebody who cannot see that they already
// have one, with forty minutes left on it, presses the row again for nothing —
// and the answer was two clicks away inside a fold at the bottom of the window.
describe("What a row says about the session it already has", () => {
  // Half a minute past the mark. The span is floored, so an expiry exactly n
  // minutes out reads as n-1 the moment any time at all passes between building
  // the fixture and rendering it — which it did, intermittently.
  const at = (minutes: number) => Date.now() + minutes * 60_000 + 30_000;

  it("says how much longer the running session has", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.setSessions([
      {
        ...sessionFields,
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: at(42),
      },
    ]);
    section.render();

    const [alpha, beta] = rows(section);
    // FIXED WIDTH, in both languages. The name is the only field on a row that
    // may shrink, so the countdown must never take a character it does not
    // need — a row that wraps to two lines because the number grew is a row
    // nobody can scan past.
    expect(rowText(alpha)).toContain("0:42");
    // The row without a session says nothing at all, rather than "0:00" or a
    // dash: there is no session here to have a length.
    expect(rowText(beta)).not.toContain(":");
  });

  // A session whose expiry this extension counted for itself is not an expiry
  // AWS agreed to. Showing it would put a guess on screen in the one place the
  // reader would read it as an answer.
  it("stays silent when nothing published an expiry", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));
    section.setSessions([
      {
        ...sessionFields,
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
    ]);
    section.render();

    expect(rowText(rows(section)[0])).not.toContain("left");
  });

  // Expired and inactive sessions are not running, and a countdown on one would
  // say the opposite of what the lifecycle block says about it.
  it("counts down only for what is running", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.setSessions([
      {
        ...sessionFields,
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
        status: "expired",
        expiresAt: at(42),
      },
      {
        ...sessionFields,
        profileName: "beta",
        entryProfileName: "beta",
        resolution: "confirmed-current",
        status: "inactive",
        expiresAt: at(42),
      },
    ]);
    section.render();

    for (const row of rows(section)) expect(rowText(row)).not.toContain("left");
  });

  // The same decision the configuration itself gets: an answer that could not
  // be read is not an answer of "none", and clearing the rows would state the
  // opposite of what happened.
  it("keeps what it last knew when the answer could not be read", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));
    section.setSessions([
      {
        ...sessionFields,
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: at(42),
      },
    ]);
    section.render();

    section.setSessions(null);
    section.render();

    expect(rowText(rows(section)[0])).toContain("0:42");
  });

  // Rows are rebuilt from scratch on every render, and a session that has since
  // been signed out must not survive in one of them.
  it("drops a session the next answer no longer lists", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));
    section.setSessions([
      {
        ...sessionFields,
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: at(42),
      },
    ]);
    section.render();

    section.setSessions([]);
    section.render();

    expect(rowText(rows(section)[0])).not.toContain("left");
  });
});

// "IN USE" WAS TRUE OF EVERY ROW UNDER THE HEADING, which is what the heading
// already says. It was added on 2026-08-21 for a reader who could not tell
// which role they were in — and the mark that answers THAT question is "the tab
// you are on", which is about one row and stays.
//
// The rest of the list cannot say it any more either: a profile with a session
// is not drawn there at all. It is a row of its own above, as the session.
describe("Saying which row the reader is already in", () => {
  it("marks the tab in front, and says nothing on the others", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.setSessions([
      {
        ...sessionFields,
        rowId: "console.aws.amazon.com|222222222222-a",
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
      {
        ...sessionFields,
        rowId: "console.aws.amazon.com|222222222222-b",
        profileName: "beta",
        entryProfileName: "beta",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
    ]);
    section.setHere("console.aws.amazon.com|222222222222-b");
    section.render();

    const [alpha, beta] = rows(section);
    expect(rowText(alpha)).not.toContain(copy.sessionHere);
    expect(rowText(beta)).toContain(copy.sessionHere);
  });

  // A word, never colour alone: the mark has to survive a monochrome display,
  // a high-contrast theme and a colour-blind reader.
  it("says it in words", () => {
    expect(copy.sessionHere.trim().length).toBeGreaterThan(0);
  });
});

// THE LIST OF OPEN SESSIONS IS A LIST OF SESSIONS.
//
// This extension is built on the multi-session Console, where AWS shows the
// reader its own panel of sessions. A window that puts something else under
// that heading is counted against that panel, and any difference in the count
// reads as the extension having lost track — 実測 2026-08-25: AWS showed three,
// this showed two, and the one missing was the basis, an IAM user no profile
// names.
//
// A profile is the way IN to a session. It is not the session.
describe("The sessions at the top of the list", () => {
  const slot = (name: string) =>
    `console.aws.amazon.com|222222222222-${name}` as const;
  const session = (
    over: Partial<SessionViewRow> & Pick<SessionViewRow, "profileName">,
  ): SessionViewRow => ({
    ...sessionFields,
    status: "active" as const,
    expiresAt: null,
    ...over,
  });

  it("draws a row for a session no profile names", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));
    section.setSessions([
      session({
        rowId: slot("a"),
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
      }),
      session({
        rowId: slot("basis"),
        profileName: null,
        entryProfileName: null,
        resolution: "none",
        accountId: "222222222222",
        principalLabel: "someone",
      }),
    ]);
    section.render();

    // Named by what AWS calls it, because the configuration cannot.
    expect(textOf(section.list)).toContain("222222222222 / someone");
  });

  // A ROW THE READER CAN SEE AND NOT REACH LOOKS LIKE A REFUSAL. Going to a
  // session is not a switch — no profile is named and nothing is granted — so
  // the slot is enough, and every row under this heading is pressable.
  it("goes to a session it cannot name, rather than refusing it", () => {
    const entered: string[] = [];
    const { section, switched } = sectionWith({
      onEnterSession: (key: string) => entered.push(key),
    });
    section.setActive(configuration(["alpha"]));
    section.setSessions([session({ rowId: slot("basis"), profileName: null })]);
    section.render();

    const [row] = fake(section.list).querySelectorAll("button");
    expect(row.disabled).toBeFalsy();
    row.dispatch("click");

    expect(entered).toEqual([slot("basis")]);
    // And it is NOT a switch: nothing was asked to grant anything.
    expect(switched).toEqual([]);
  });

  // One profile, two slots, two rows. AWS counts them as two and so does this.
  it("draws one row per session, not one per profile", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));
    section.setSessions([
      session({ rowId: slot("one"), profileName: "alpha" }),
      session({ rowId: slot("two"), profileName: "alpha" }),
    ]);
    section.render();

    expect(rowNames(section).filter((name) => name === "alpha")).toHaveLength(
      2,
    );
  });

  // A profile with a session is not offered again below: the row above IS that
  // session, and a second row would be offering to make what they already have.
  it("keeps a profile out of the account groups once it has a session", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.setCurrentAccount("222222222222");
    section.setSessions([
      session({ rowId: slot("one"), profileName: "alpha" }),
    ]);
    section.render();

    expect(rowNames(section).filter((name) => name === "alpha")).toHaveLength(
      1,
    );
  });

  // NEAREST THE WAY IN FIRST, so a row is indented under the one it came from
  // and not under whichever session happened to sort above it.
  it("puts a session under the one it was taken from", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.setSessions([
      session({
        rowId: slot("child"),
        profileName: "beta",
        entryProfileName: "beta",
        resolution: "confirmed-current",
        parent: { identitySlotKey: slot("parent"), activationEpoch: 1 },
        depth: 1,
      }),
      session({
        rowId: slot("parent"),
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
      }),
    ]);
    section.render();

    expect(rowNames(section)).toEqual(["alpha", "beta"]);
    expect(itemFor(section, "beta")).toContain("└");
  });

  // A PARENT THAT IS GONE DOES NOT MOVE THE CHILD.
  //
  // The depth is counted over every session this browser has held, so signing
  // one out cannot re-indent the tree under it. What changes is the line: a
  // dash instead of a corner, because there is no row above to join to.
  //
  // The alternative — keeping the closed session as a row — grows the list by
  // everything that ever ended.
  it("keeps the depth and drops the corner when the parent is closed", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["beta"]));
    section.setSessions([
      session({
        rowId: slot("child"),
        profileName: "beta",
        entryProfileName: "beta",
        resolution: "confirmed-current",
        parent: { identitySlotKey: slot("gone"), activationEpoch: 1 },
        depth: 1,
      }),
    ]);
    section.render();

    const text = itemFor(section, "beta");
    expect(text).toContain("╴");
    expect(text).not.toContain("└");
  });
});

// ORDER IS INFORMATION, so there is exactly one place it is decided.
//
// It is decided in `sessionTreeOf`, off a number written once when the record
// was created, and the answer arrives already in it. This list used to sort
// again on arrival; a second ordering can only ever disagree with the first,
// and the reader is the one who finds out which — 実測 2026-08-25, twice: "the
// order of the open sessions is odd", and "the order changes when I open
// Sandbox".
describe("The order the sessions are in", () => {
  const slot = (name: string) =>
    `console.aws.amazon.com|222222222222-${name}` as const;
  const session = (
    over: Partial<SessionViewRow> & Pick<SessionViewRow, "profileName">,
  ): SessionViewRow => ({
    ...sessionFields,
    status: "active" as const,
    expiresAt: null,
    ...over,
  });

  it("is the order the answer came in, and no other", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha"]));
    section.setSessions([
      session({
        rowId: slot("c"),
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
      }),
      session({
        rowId: slot("a"),
        profileName: null,
        entryProfileName: null,
        resolution: "none",
        accountId: "333333333333",
        principalLabel: "someone",
      }),
      session({
        rowId: slot("b"),
        profileName: null,
        entryProfileName: null,
        resolution: "none",
        accountId: "111111111111",
        principalLabel: "someone",
      }),
    ]);
    section.render();

    // Neither the label nor the account decides anything here. Both were tried
    // and both moved rows under the reader's cursor, because both are things
    // this extension is still making up its mind about while the list is open.
    const shown = fake(section.list)
      .querySelectorAll("button")
      .filter((button) => button.className.includes("session-row"))
      .map((button) => rowText(button));
    expect(shown[0]).toContain("alpha");
    expect(shown[1]).toContain("333333333333");
    expect(shown[2]).toContain("111111111111");
  });

  // Children stay under the session they were taken from whatever the sort
  // says: the tree is the stronger fact, and the order applies within it.
  it("keeps a child under its parent rather than sorting it away", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.setSessions([
      session({ rowId: slot("zzz"), profileName: "alpha" }),
      session({
        rowId: slot("aaa"),
        profileName: "beta",
        entryProfileName: "beta",
        resolution: "confirmed-current",
        parent: { identitySlotKey: slot("zzz"), activationEpoch: 1 },
        depth: 1,
      }),
    ]);
    section.render();

    expect(rowNames(section)).toEqual(["alpha", "beta"]);
  });
});

// AND THE ORDER SURVIVES THE SESSION BEING NAMED.
//
// A session arrives unnamed, so its label is its principal; the confirmation
// names it and the label becomes the profile's. Sorting by that made rows swap
// places the moment a name landed — 実測 2026-08-25, "the order changes when I
// open Sandbox".
describe("The order while a session is still settling", () => {
  const slot = (name: string) =>
    `console.aws.amazon.com|222222222222-${name}` as const;
  const session = (
    over: Partial<SessionViewRow> & Pick<SessionViewRow, "profileName">,
  ): SessionViewRow => ({
    ...sessionFields,
    status: "active" as const,
    expiresAt: null,
    ...over,
  });

  it("does not move a row when the name lands on it", () => {
    const { section } = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    const unnamed = [
      session({
        rowId: slot("a"),
        profileName: null,
        entryProfileName: null,
        resolution: "none",
        principalLabel: "ZebraRole",
      }),
      session({
        rowId: slot("b"),
        profileName: null,
        entryProfileName: null,
        resolution: "none",
        principalLabel: "AardvarkRole",
      }),
    ];
    section.setSessions(unnamed);
    section.render();
    const sessionRowIds = () =>
      fake(section.list)
        .querySelectorAll("button")
        .filter((button) => button.className.includes("session-row"))
        .map((button) => button.id);
    const before = sessionRowIds();

    // The same two sessions, now named — and named so that the labels would
    // sort the other way round if the label were the key.
    section.setSessions([
      { ...unnamed[0], profileName: "alpha" },
      { ...unnamed[1], profileName: "beta" },
    ]);
    section.render();

    expect(sessionRowIds()).toEqual(before);
  });
});

// ONE PROFILE, TWO SESSIONS, ONE TAB IN FRONT.
//
// The mark used to be placed by profile name, so both rows of a role said "the
// tab you are on" — 実測 2026-08-25, and one of them was not the tab at all.
it("marks only the session the tab is actually on", () => {
  const { section } = sectionWith();
  section.setActive(configuration(["alpha"]));
  section.setSessions([
    {
      ...sessionFields,
      rowId: "console.aws.amazon.com|222222222222-one",
      profileName: "alpha",
      entryProfileName: "alpha",
      resolution: "confirmed-current",
      status: "active",
      expiresAt: null,
    },
    {
      ...sessionFields,
      rowId: "console.aws.amazon.com|222222222222-two",
      profileName: "alpha",
      entryProfileName: "alpha",
      resolution: "confirmed-current",
      status: "active",
      expiresAt: null,
    },
  ]);
  section.setHere("console.aws.amazon.com|222222222222-two");
  section.render();

  const marked = rows(section).filter((row) =>
    rowText(row).includes(copy.sessionHere),
  );
  expect(marked).toHaveLength(1);
});

// SIGNING A SESSION OUT FROM ITS ROW, which used to be a card in the popup's
// fold. The icon is a button of its own beside the row, so pressing it is
// never also the switch, and a keyboard reaches each separately.
describe("The sign-out at the right of an open session's row", () => {
  const signOutCommand = {
    kind: "START_SIGN_OUT" as const,
    actionId: "sign-out-token",
  };
  const runningWith = (commands: SessionViewRow["commands"]) => {
    const signedOut: Array<{ slot: string; actionId: string }> = [];
    const switched: string[] = [];
    const section = createProfileListSection({
      document,
      locale: () => "ja",
      onSwitch: (name) => switched.push(name),
      onSignOut: (row, command) =>
        signedOut.push({ slot: row.rowId, actionId: command.actionId }),
    });
    section.setActive(configuration(["working"]));
    section.setSessions([
      {
        ...sessionFields,
        profileName: "working",
        entryProfileName: "working",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: Date.now() + 30 * 60 * 1000,
        commands,
      },
    ]);
    section.render();
    const item = fake(section.list).children.find(
      (child) => child.className === "session-item",
    )!;
    const all: FakeElement[] = [];
    const walk = (node: FakeElement): void => {
      all.push(node);
      node.children.forEach(walk);
    };
    walk(item);
    return {
      item,
      icon: all.find((node) => node.className === "session-sign-out") ?? null,
      row: all.find((node) => node.className.includes("session-row"))!,
      signedOut,
      switched,
    };
  };

  it("sends the sign-out for that row's session, and does not switch", () => {
    const { icon, signedOut, switched } = runningWith([signOutCommand]);
    let stopped = 0;

    icon!.dispatch("click", { stopPropagation: () => (stopped += 1) });

    expect(signedOut).toEqual([
      { slot: sessionFields.rowId, actionId: "sign-out-token" },
    ]);
    expect(switched).toEqual([]);
    expect(stopped).toBe(1);
  });

  it("is a button beside the row's button, never inside it", () => {
    const { item, icon, row } = runningWith([signOutCommand]);

    expect(icon?.tagName).toBe("button");
    expect(item.children).toContain(icon);
    expect(row.querySelectorAll("button")).toHaveLength(0);
    // The row's own press is still the switch.
    expect(row.tagName).toBe("button");
  });

  // Named for assistive technology in the lifecycle block's own words, and
  // with no tooltip: the glyph is what a sighted reader goes by.
  it("says what it does to a screen reader, and carries no tooltip", () => {
    const { icon } = runningWith([signOutCommand]);

    expect(icon?.getAttribute("aria-label")).toBe("ロールからサインアウト");
    expect(icon?.getAttribute("title")).toBeNull();
    expect((icon as unknown as { title?: string }).title ?? "").toBe("");
  });

  // Offered only where the answer handed over a token for it — the basis and
  // every session nothing says is a role get none.
  it("is absent from a row the answer offered no sign-out on", () => {
    expect(runningWith([]).icon).toBeNull();
  });
});

describe("Tags whose rule lists them only in search", () => {
  const tagged = () =>
    configuration(["plain", "here-config", "far-config", "far-other"], {
      profiles: {
        plain: profile("plain", { accountRef: "333333333333" }),
        "here-config": profile("here-config", {
          accountRef: "222222222222",
          tags: ["customer-config"],
        }),
        "far-config": profile("far-config", {
          accountRef: "333333333333",
          tags: ["customer-config"],
        }),
        "far-other": profile("far-other", {
          accountRef: "444444444444",
          tags: ["ops", "customer-config"],
        }),
      },
    });
  const rules = [
    { tag: "ops", listed: "always" as const },
    { tag: "customer-config", listed: "search" as const },
  ];

  it("leaves those profiles out while the search box is empty", () => {
    const { section } = sectionWith();
    section.setTagRules(rules);
    section.setActive(tagged());

    expect(rowNames(section)).toEqual(["plain"]);
  });

  it("hides nothing without a search rule", () => {
    const { section } = sectionWith();
    section.setTagRules([{ tag: "customer-config", listed: "always" }]);
    section.setActive(tagged());

    expect(rowNames(section).sort()).toEqual([
      "far-config",
      "far-other",
      "here-config",
      "plain",
    ]);
  });

  it("finds them by their tag once something is typed", () => {
    const { section } = sectionWith();
    section.setTagRules(rules);
    section.setActive(tagged());
    section.setQuery("customer-config");
    section.render();

    expect(rowNames(section).sort()).toEqual([
      "far-config",
      "far-other",
      "here-config",
    ]);
  });

  it("still offers them in the group of the account on screen", () => {
    const { section } = sectionWith();
    section.setTagRules(rules);
    section.setActive(tagged());
    section.setCurrentAccount("222222222222");
    section.render();

    expect(rowNames(section)).toEqual(["here-config", "plain"]);
  });

  it("still shows an open session of one", () => {
    const { section } = sectionWith();
    section.setTagRules(rules);
    section.setActive(tagged());
    section.setSessions([
      {
        ...sessionFields,
        profileName: "far-config",
        entryProfileName: "far-config",
        resolution: "confirmed-current",
        status: "active",
        expiresAt: null,
      },
    ]);
    section.render();

    expect(rowNames(section)).toEqual(["far-config", "plain"]);
  });

  it("says how many a search would show when nothing else is left", () => {
    const { section } = sectionWith();
    section.setTagRules(rules);
    section.setActive(
      configuration(["far-config", "far-other"], {
        profiles: {
          "far-config": profile("far-config", { tags: ["customer-config"] }),
          "far-other": profile("far-other", { tags: ["customer-config"] }),
        },
      }),
    );

    expect(rowNames(section)).toEqual([]);
    expect(section.list.textContent).toBe(copy.hiddenUntilSearch(2));
  });

  it("says nothing about hidden profiles while any row is shown", () => {
    const { section } = sectionWith();
    section.setTagRules(rules);
    section.setActive(tagged());

    expect(textOf(section.list)).not.toContain(copy.hiddenUntilSearch(3));
  });
});
