import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import {
  createProfileListSection,
  type ProfileListSection,
  type ProfileListSectionDeps,
} from "../src/application/profile-list-section";
import { popupCopy } from "../src/application/popup-localization";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import type { ResolvedRoleProfile } from "../src/domain/configuration";
import type { SessionViewRow } from "../src/shared/session-view-messages";

const copy = popupCopy("en");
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

const names100 = Array.from(
  { length: 100 },
  (_, index) => `p${String(index).padStart(3, "0")}`,
);
const viewportWithLayout = () =>
  Object.assign(new FakeElement("div"), { clientHeight: 400, scrollTop: 0 });
const sectionWith = (
  viewport?: FakeElement,
  extra: Partial<ProfileListSectionDeps> = {},
) =>
  createProfileListSection({
    document,
    locale: () => "en",
    onSwitch: () => undefined,
    viewport: viewport as unknown as HTMLElement,
    ...extra,
  });
const listOf = (section: ProfileListSection) =>
  section.list as unknown as FakeElement;
const rowsOf = (section: ProfileListSection) =>
  listOf(section)
    .querySelectorAll("button")
    .filter((button) => button.dataset.profileName !== undefined);
const idsOf = (section: ProfileListSection) =>
  rowsOf(section).map((button) => button.id);
const ids = (start: number, end: number) =>
  Array.from(
    { length: end - start },
    (_, index) => `profile-row-${start + index}`,
  );
const scroll = (
  viewport: ReturnType<typeof viewportWithLayout>,
  scrollTop: number,
) => {
  viewport.scrollTop = scrollTop;
  viewport.dispatch("scroll");
};

beforeEach(installFakeDocument);
afterEach(() => {
  vi.restoreAllMocks();
  removeFakeDocument();
});

describe("Profile list windows", () => {
  it.each(["absent", "without layout"])(
    "shows an initial window when the viewport is %s",
    (kind) => {
      const section = sectionWith(
        kind === "absent" ? undefined : new FakeElement("div"),
      );
      section.setActive(configuration(names100));

      expect(listOf(section).children).toHaveLength(40);
      expect(idsOf(section)).toEqual(ids(0, 40));
      expect(
        listOf(section).children.map((item) =>
          item.style.properties.get("height"),
        ),
      ).toEqual(Array(40).fill("40px"));
      expect(listOf(section).style.properties.get("padding-top")).toBe("0px");
      expect(listOf(section).style.properties.get("padding-bottom")).toBe(
        "2400px",
      );
    },
  );

  it("draws the scrolled window with stable row ids and full list spacing", () => {
    const viewport = viewportWithLayout();
    const section = sectionWith(viewport);
    section.setActive(configuration(names100));

    expect(listOf(section).children).toHaveLength(18);
    expect(listOf(section).style.properties.get("padding-bottom")).toBe(
      "3280px",
    );
    scroll(viewport, 2000);

    expect(listOf(section).children).toHaveLength(26);
    expect(idsOf(section)).toEqual(ids(42, 68));
    expect(rowsOf(section).map((button) => button.dataset.profileName)).toEqual(
      names100.slice(42, 68),
    );
    expect(listOf(section).style.properties.get("padding-top")).toBe("1680px");
    expect(listOf(section).style.properties.get("padding-bottom")).toBe(
      "1280px",
    );
  });

  it("scrolls the last rendered rows without applying a pending query", () => {
    const viewport = viewportWithLayout();
    const section = sectionWith(viewport);
    section.setActive(configuration(names100));
    section.setQuery("p001");
    scroll(viewport, 2000);

    expect(rowsOf(section).map((button) => button.dataset.profileName)).toEqual(
      names100.slice(42, 68),
    );
    expect(viewport.scrollTop).toBe(2000);
  });

  it("reveals keyboard selection before painting and keeps it drawn on scroll", () => {
    const viewport = viewportWithLayout();
    const section = sectionWith(viewport);
    section.setActive(configuration(names100));

    expect(section.moveSelection(1)).toBe("profile-row-0");
    expect(section.moveSelection(30)).toBe("profile-row-30");
    expect(viewport.scrollTop).toBe(840);
    expect(idsOf(section)).toEqual(ids(13, 39));
    expect(
      rowsOf(section)
        .find((button) => button.id === "profile-row-30")
        ?.getAttribute("aria-selected"),
    ).toBe("true");

    scroll(viewport, 3600);
    expect(idsOf(section)).toEqual(ids(30, 100));
    expect(listOf(section).style.properties.get("padding-top")).toBe("1200px");
    expect(listOf(section).style.properties.get("padding-bottom")).toBe("0px");
  });

  it("includes group headings in spacing but not in row ids", () => {
    const current = Array.from(
      { length: 30 },
      (_, index) => `c${String(index).padStart(2, "0")}`,
    );
    const other = Array.from(
      { length: 30 },
      (_, index) => `o${String(index).padStart(2, "0")}`,
    );
    const names = [...current, ...other];
    const active = configuration(names, {
      profiles: Object.fromEntries(
        names.map((name) => [
          name,
          profile(name, {
            accountRef: name.startsWith("c") ? "111111111111" : "222222222222",
          }),
        ]),
      ),
    });
    const section = sectionWith();
    section.setCurrentAccount("111111111111");
    section.setActive(active);

    for (const position of [0, 31]) {
      const heading = listOf(section).children[position];
      expect(heading.className).toBe("profile-group");
      expect(heading.style.properties.get("height")).toBe("30px");
    }
    expect(
      rowsOf(section).find((button) => button.dataset.profileName === "o00")
        ?.id,
    ).toBe("profile-row-30");
    expect(listOf(section).style.properties.get("padding-bottom")).toBe(
      "880px",
    );

    const viewport = viewportWithLayout();
    viewport.scrollTop = 2060;
    const scrolled = sectionWith(viewport);
    scrolled.setCurrentAccount("111111111111");
    scrolled.setActive(active);

    expect(listOf(scrolled).children[0].children[0].dataset.profileName).toBe(
      "o12",
    );
    expect(idsOf(scrolled)).toEqual(ids(42, 60));
    expect(listOf(scrolled).style.properties.get("padding-top")).toBe("1740px");
    expect(listOf(scrolled).style.properties.get("padding-bottom")).toBe("0px");
  });

  it("resets scroll for a changed query but preserves it for the same query", () => {
    const viewport = viewportWithLayout();
    const section = sectionWith(viewport);
    section.setActive(configuration(names100));
    viewport.scrollTop = 2000;
    section.setQuery("p0");
    section.render();
    expect(viewport.scrollTop).toBe(0);

    viewport.scrollTop = 120;
    section.setQuery("p0");
    section.render();
    expect(viewport.scrollTop).toBe(120);
  });

  it.each(["no match", "no configuration"])(
    "removes list spacing when showing %s",
    (absence) => {
      const viewport = viewportWithLayout();
      const section = sectionWith(viewport);
      section.setActive(configuration(names100));
      scroll(viewport, 2000);
      if (absence === "no match") {
        section.setQuery("zzzz");
        section.render();
      } else {
        section.setActive(null);
      }

      expect(section.list.textContent).toBe(
        absence === "no match"
          ? copy.noMatchingProfiles
          : copy.pasteConfiguration,
      );
      expect(listOf(section).style.properties.has("padding-top")).toBe(false);
      expect(listOf(section).style.properties.has("padding-bottom")).toBe(
        false,
      );
      scroll(viewport, 120);
      expect(listOf(section).children).toHaveLength(0);
      expect(listOf(section).style.properties.has("padding-top")).toBe(false);
    },
  );

  it("keeps one scroll listener across renders", () => {
    const viewport = viewportWithLayout();
    const section = sectionWith(viewport);
    section.setActive(configuration(names100));
    section.render();
    section.render();

    expect(viewport.listeners.get("scroll")).toHaveLength(1);
  });

  it("keeps session depth and sign-out actions in painted rows", () => {
    const onSignOut = vi.fn();
    const section = sectionWith(undefined, { onSignOut });
    section.setActive(configuration(["alpha", "beta"]));
    const child = session({
      rowId: slot("child"),
      profileName: "beta",
      entryProfileName: "beta",
      resolution: "confirmed-current",
      parent: { identitySlotKey: slot("parent"), activationEpoch: 1 },
      depth: 1,
      commands: [{ kind: "START_SIGN_OUT", actionId: "sign-out-token" }],
    });
    section.setSessions([
      child,
      session({
        rowId: slot("parent"),
        profileName: "alpha",
        entryProfileName: "alpha",
        resolution: "confirmed-current",
      }),
    ]);
    section.render();

    const item = listOf(section).children[1];
    expect(
      (item.style as unknown as CSSStyleDeclaration).marginInlineStart,
    ).toBe("0.9rem");
    expect(item.style.properties.get("height")).toBe("40px");
    const signOut = item.children.find(
      (button) => button.className === "session-sign-out",
    );
    expect(signOut).toBeDefined();
    signOut?.dispatch("click");
    expect(onSignOut).toHaveBeenCalledWith(child, child.commands[0]);
  });

  it("keeps the rows in view, the selection and the focus when sessions arrive", () => {
    const viewport = viewportWithLayout();
    const section = sectionWith(viewport);
    section.setActive(configuration(names100));
    section.moveSelection(1);
    section.moveSelection(54);
    scroll(viewport, 2000);
    rowsOf(section)
      .find((button) => button.dataset.profileName === "p052")!
      .focus();

    section.setSessions([
      session({ rowId: slot("a"), profileName: "p090" }),
      session({ rowId: slot("b"), profileName: "p054" }),
    ]);
    section.render();

    expect(viewport.scrollTop).toBe(2000 + 30 + 30 + 80);
    expect(
      rowsOf(section).find(
        (button) => button.getAttribute("aria-selected") === "true",
      )?.dataset.profileName,
    ).toBe("p054");
    expect(section.selectedRowId()).toBe("profile-row-1");
    const focused = document.activeElement as unknown as FakeElement;
    expect(focused.dataset.profileName).toBe("p052");
    expect(rowsOf(section)).toContain(focused);
  });

  it("keeps the selected row when a new configuration still has it", () => {
    const section = sectionWith();
    section.setActive(configuration(["alpha", "beta"]));
    section.moveSelection(1);
    section.setActive(configuration(["aaa", "alpha", "beta"]));
    expect(section.selectedRowId()).toBe("profile-row-1");
    section.setActive(configuration(["aaa", "beta"]));
    expect(section.selectedRowId()).toBeNull();
  });

  it("leaves the drawn rows alone for an equal answer and still presses its token", () => {
    const onSignOut = vi.fn();
    const section = sectionWith(undefined, { onSignOut });
    const row = (actionId: string) =>
      session({
        rowId: slot("a"),
        profileName: "alpha",
        commands: [{ kind: "START_SIGN_OUT", actionId }],
      });
    section.setActive(configuration(["alpha", "beta"]));
    section.setSessions([row("first")]);
    section.render();
    const before = [...listOf(section).children];
    section.setSessions([row("second")]);
    section.render();

    expect(listOf(section).children).toEqual(before);
    expect(listOf(section).children[1]).toBe(before[1]);
    before[1].children
      .find((button) => button.className === "session-sign-out")!
      .dispatch("click");
    expect(onSignOut).toHaveBeenCalledWith(
      row("second"),
      row("second").commands[0],
    );
  });

  it("restores focus on scroll without reviving focus after the row leaves", () => {
    const viewport = viewportWithLayout();
    const section = sectionWith(viewport);
    section.setActive(configuration(names100));
    const original = rowsOf(section)[5];
    original.focus();
    const focus = vi.spyOn(FakeElement.prototype, "focus");
    scroll(viewport, 120);

    const replacement = rowsOf(section)[5];
    expect(replacement).not.toBe(original);
    expect(replacement.dataset.profileName).toBe("p005");
    expect(document.activeElement).toBe(replacement);
    expect(focus).toHaveBeenLastCalledWith({ preventScroll: true });

    scroll(viewport, 2000);
    viewport.scrollTop = 0;
    section.render();
    expect(rowsOf(section)[5].dataset.profileName).toBe("p005");
    expect(rowsOf(section)[5].focused).toBe(0);
  });
});

describe("pressing a row that has just moved", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const opened = () => {
    const switched: string[] = [];
    const section = sectionWith(viewportWithLayout(), {
      onSwitch: (name) => switched.push(name),
    });
    section.setActive(configuration(["first", "second", "third"]));
    const press = (name: string, detail: number) =>
      rowsOf(section)
        .find((button) => button.dataset.profileName === name)!
        .dispatch("click", { detail });
    const sessionsArrive = () => {
      section.setSessions([session({ profileName: "third" })]);
      section.render();
    };
    return { switched, press, sessionsArrive };
  };

  it("takes a press on a row that stayed where it was", () => {
    const { switched, press } = opened();
    press("first", 1);
    expect(switched).toEqual(["first"]);
  });

  it("ignores a pointer press until the moved row has been in place", () => {
    const { switched, press, sessionsArrive } = opened();
    sessionsArrive();
    press("first", 1);
    expect(switched).toEqual([]);

    vi.advanceTimersByTime(500);
    press("first", 1);
    expect(switched).toEqual(["first"]);
  });

  it("takes the keyboard, which follows the row and not the place", () => {
    const { switched, press, sessionsArrive } = opened();
    sessionsArrive();
    press("first", 0);
    expect(switched).toEqual(["first"]);
  });
});
