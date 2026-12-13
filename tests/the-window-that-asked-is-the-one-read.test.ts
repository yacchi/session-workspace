import { describe, expect, it, vi } from "vitest";

import { verifiedRegularWindow } from "../src/domain/browsing-realm";
import {
  CONSOLE_HOME_URL,
  SESSIONS_LIST_URL,
} from "../src/domain/console-federation";

// WHICH WINDOW'S PAGE A GRANTED SESSION LANDS ON.
//
// The destination used to be read with `lastFocusedWindow: true`, while the
// window the request was VERIFIED in had already been established at the
// message boundary. Two rules for one question, and they disagree the moment
// anything else takes focus after the popup opens or while the issue is in
// flight: the intent was expressed in window A and the location came from an
// unrelated window B. Not a permission fault — B is refused if it is the other
// jar — a CAUSALITY one, and with several regular windows open it did not even
// fail closed.
//
// Every test below therefore pins BOTH directions. Refusals alone would be
// satisfied by an implementation that answered `home` to everything, which
// breaks the whole reason anybody presses a role from the page they are
// reading; so each one also says that B's page was not the answer.

const TOKYO = "ap-northeast-1";
const ASKED = 3;
const OTHER = 4;

const pageOf = (marker: string): string =>
  `https://${TOKYO}.console.aws.amazon.com/${marker}/home?region=${TOKYO}`;

const IN_ASKED = pageOf("asked-window");
const IN_OTHER = pageOf("other-window");
const HOME = `${CONSOLE_HOME_URL}?region=${TOKYO}`;

type FakeTab = {
  id: number;
  windowId: number;
  url?: string;
  incognito?: boolean;
};

type World = {
  // Read afresh on every query, so a test can say what the browser looks like
  // at the moment of the act rather than at the moment of the press.
  tabs: () => FakeTab[];
  // The browser changing under the act, after it has started and before the
  // destination is read. Nothing carried from the press can know about this;
  // only a read at action time does.
  duringAct?: () => void;
  // The windows Chrome still knows. `chrome.tabs.query` rejects for any other,
  // which is how a window closed since the press arrives here.
  windows?: number[];
  // Whichever window took the focus. Never the one that asked — an
  // implementation that reads this is reading the wrong window, and that is
  // exactly what these tests are here to catch.
  lastFocused?: number;
  unreadable?: boolean;
};

const issueDestination = async (world: World): Promise<string> => {
  const windows = world.windows ?? [ASKED, OTHER];
  let destination = "";
  const LOGIN_URL = "https://signin.aws.amazon.com/federation?Action=login";
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url === SESSIONS_LIST_URL) {
      return new Response(JSON.stringify({ sessions: [] }), { status: 200 });
    }
    if (url === LOGIN_URL) {
      return new Response(null, { status: 200 });
    }
    throw new Error(`unexpected fetch: ${url}`);
  });
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", lastError: undefined },
    tabs: {
      query: async (asked: {
        windowId?: number;
        active?: boolean;
        lastFocusedWindow?: boolean;
      }) => {
        if (world.unreadable) {
          throw new Error("tabs cannot be read");
        }
        world.duringAct?.();
        const tabs = world.tabs();
        if (asked.lastFocusedWindow === true) {
          return tabs.filter(
            (tab) => tab.windowId === (world.lastFocused ?? OTHER),
          );
        }
        if (typeof asked.windowId === "number") {
          if (!windows.includes(asked.windowId)) {
            throw new Error("No window with that id");
          }
          return tabs.filter((tab) => tab.windowId === asked.windowId);
        }
        return tabs;
      },
      create: async ({ url }: { url: string }) => ({ id: 42, url }),
    },
  });
  const { ChromeElevationBrowser } = await import(
    "../src/background/message-router"
  );
  const browser = new ChromeElevationBrowser({
    append: async () => undefined,
  } as never);
  browser.enableSessionIssuing({
    base: { read: async () => null, write: async () => undefined },
    issuer: async () => ({
      kind: "issuer",
      providerId: "p1",
      issuer: {
        issue: async (request) => {
          destination = (await (await request)?.destination) ?? "";
          return {
            ok: true,
            loginUrl: LOGIN_URL,
            expiresAt: 1,
          } as never;
        },
      },
    }),
  });
  await browser.issueConsoleSession({
    transitionId: "t1",
    targetProfileName: "team-admin",
    accountRef: "111111111111",
    roleName: "AdministratorAccess",
    displayName: null,
    color: null,
    identityCenterBase: null,
    roleSessionName: null,
    region: TOKYO,
    sourceWindow: verifiedRegularWindow({
      verified: true,
      realm: "regular",
      windowId: ASKED,
    }),
  });
  vi.unstubAllGlobals();
  return destination;
};

const regular = (id: number, windowId: number, url: string): FakeTab => ({
  id,
  windowId,
  url,
  incognito: false,
});

// The window that asked and a window that did not, always both, because a
// single-window world cannot tell the two rules apart at all.
const twoWindows = (askedPage = IN_ASKED): FakeTab[] => [
  regular(1, ASKED, askedPage),
  regular(2, OTHER, IN_OTHER),
];

describe("Where an issued session lands when more than one window is open", () => {
  // THE CENTRAL ONE. Window B is the last-focused window when the issue runs,
  // and the answer is still A's page: the person pressed a role in A.
  //
  // An implementation that keeps `lastFocusedWindow: true` answers `IN_OTHER`
  // here — verified by making that change and watching this fail.
  it("takes the page of the window that asked, not of the focused one", async () => {
    expect(
      await issueDestination({ tabs: () => twoWindows(), lastFocused: OTHER }),
    ).toBe(IN_ASKED);
  });

  // The location is read at ACTION time, not carried from the press: a tab
  // navigated or switched to in the meantime is still the page the person is
  // on. Within the same window, that is the contract.
  it("takes the page the asking window is on now, not the one it was on", async () => {
    let page = IN_ASKED;
    const destination = await issueDestination({
      tabs: () => [regular(1, ASKED, page), regular(2, OTHER, IN_OTHER)],
      duringAct: () => {
        page = pageOf("moved-to");
      },
      lastFocused: OTHER,
    });

    expect(destination).toBe(pageOf("moved-to"));
    expect(destination).not.toContain("other-window");
  });

  // Everything below cannot answer with exactly one readable regular-realm tab
  // OF THE ASKING WINDOW, and every one of them falls to the region's home.
  // Falling to the home is not a refusal: the session is still issued.
  it.each([
    [
      "the asking window is gone",
      { tabs: () => [regular(2, OTHER, IN_OTHER)], windows: [OTHER] },
    ],
    ["nothing active is there", { tabs: (): FakeTab[] => [] }],
    [
      "more than one tab answers for it",
      {
        tabs: () => [
          regular(1, ASKED, IN_ASKED),
          regular(6, ASKED, pageOf("second-active")),
        ],
      },
    ],
    [
      "its page is the other jar's",
      {
        tabs: () => [
          { id: 1, windowId: ASKED, url: IN_ASKED, incognito: true },
          regular(2, OTHER, IN_OTHER),
        ],
      },
    ],
    [
      "its page has no URL to read",
      {
        tabs: () => [
          { id: 1, windowId: ASKED, incognito: false },
          regular(2, OTHER, IN_OTHER),
        ],
      },
    ],
    [
      // Chrome answering about some other window is not an answer about this
      // one. Nothing in the query promises it, and taking it on trust is the
      // same mistake in a smaller place.
      "the tab it answers with belongs to another window",
      { tabs: () => [regular(1, OTHER, IN_OTHER)] },
    ],
    ["the tabs cannot be read at all", { tabs: () => [], unreadable: true }],
  ])("falls to the region's home when %s", async (_case, world: World) => {
    const destination = await issueDestination({
      lastFocused: OTHER,
      ...world,
    });

    expect(destination).toBe(HOME);
    // The half a refusal-only test would never notice: the fall-back must not
    // quietly become "some other window's page".
    expect(destination).not.toContain("other-window");
  });
});
