import { afterEach, describe, expect, it, vi } from "vitest";

import { ChromeElevationBrowser } from "../src/background/message-router";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";

// THE THIRD TRANSPORT, and the one most journeys actually take.
//
// Picking a profile the browser ALREADY holds a session for goes through
// neither the issue nor the direct switch: it enters the existing slot.
//
// WHEN THE SESSION HAS A TAB, that tab is the answer: it is brought forward as
// it is, page and region untouched, and nothing is opened. Opening another one
// on every press only piled up tabs of one session; a second tab of it is the
// Console's own logo or the browser's duplicate.
//
// WHEN IT HAS NONE, a tab is opened, and where it lands is the rule below. That
// path used to build its destination by swapping the slot label on a borrowed
// page — `withSessionDifferentiator(tab.url, …)` — which never touched
// `region`. 実測: a Sydney CloudWatch page, a profile configured for Tokyo, and
// the landing was `<slot>.ap-southeast-2…?region=ap-southeast-2`. The ruling:
// the current profile answers WHICH ROUTE the person just chose — region
// included — and the page of the window that asked supplies the service intent.
//
// Pinned in the direction that says the LOCATION SURVIVED and the REGION
// CHANGED. An implementation that answered the region's home to everything
// would pass a suite of refusals.

const TOKYO = "ap-northeast-1";
const SYDNEY = "ap-southeast-2";

const ACCOUNT = "111111111111";
const ROLE = "WorkingRole";
const TARGET_SLOT = `${ACCOUNT}-target`;
const OTHER_SLOT = `${ACCOUNT}-other`;

// The window the press came from, and one that merely has focus. B is what
// `lastFocusedWindow: true` answers, and it holds a deep page of ANOTHER slot:
// a page that is not the window that asked must not supply the destination.
const WINDOW_A = 11;
const WINDOW_B = 22;
const ASKED = verifiedRegularWindow({
  verified: true,
  realm: "regular",
  windowId: WINDOW_A,
});

const B_PAGE = `https://${OTHER_SLOT}.${SYDNEY}.console.aws.amazon.com/s3/buckets?region=${SYDNEY}`;
const targetPage = (region: string, path = "/ec2/home") =>
  `https://${TARGET_SLOT}.${region}.console.aws.amazon.com${path}?region=${region}`;

const listing = {
  read: async () =>
    ({
      kind: "listed" as const,
      sessions: [
        {
          differentiator: TARGET_SLOT,
          principalArn: `arn:aws:sts::${ACCOUNT}:assumed-role/${ROLE}/someone`,
          accountAlias: null,
          expiresAt: 1,
          sessionId: null,
          authenticatedAt: null,
        },
      ],
    }) as const,
};

type Opened = { url?: string; openerTabId?: number; windowId?: number };
type Tab = {
  id: number;
  url: string;
  active: boolean;
  windowId: number;
  incognito: boolean;
  lastAccessed?: number;
};

const enter = async (options: {
  // The active page of the window that asked. `null` for a window whose active
  // tab cannot be read at all.
  source: string | null;
  region: string | null;
  // Every other tab, beside window A's active one and window B's page.
  others?: Tab[];
  intoTab?: number;
  // Tabs that close before they can be selected.
  closed?: number[];
}): Promise<{
  created: Opened[];
  updated: { id: number; props: chrome.tabs.UpdateProperties }[];
  focused: number[];
  result: Awaited<ReturnType<ChromeElevationBrowser["arriveAtConsoleSession"]>>;
}> => {
  const created: Opened[] = [];
  const updated: { id: number; props: chrome.tabs.UpdateProperties }[] = [];
  const focused: number[] = [];
  const tabs: Tab[] = [
    ...(options.source === null
      ? []
      : [
          {
            id: 1,
            url: options.source,
            active: true,
            windowId: WINDOW_A,
            incognito: false,
          },
        ]),
    { id: 2, url: B_PAGE, active: true, windowId: WINDOW_B, incognito: false },
    ...(options.others ?? []),
  ];
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", lastError: undefined },
    tabs: {
      query: async (asked: chrome.tabs.QueryInfo) =>
        tabs.filter(
          (tab) =>
            (asked.windowId === undefined || tab.windowId === asked.windowId) &&
            (asked.lastFocusedWindow !== true || tab.windowId === WINDOW_B) &&
            (asked.active !== true || tab.active),
        ),
      create: async (props: Opened) => {
        created.push(props);
        return { id: 99 };
      },
      update: async (id: number, props: chrome.tabs.UpdateProperties) => {
        if (options.closed?.includes(id)) throw new Error("No tab with id");
        updated.push({ id, props });
        return { id };
      },
    },
    windows: {
      update: async (id: number) => {
        focused.push(id);
        return { id };
      },
    },
  });
  const result = await new ChromeElevationBrowser(
    { append: async () => undefined } as never,
    () => 1_700_000_000_000,
    undefined,
    listing,
  ).arriveAtConsoleSession({
    transitionId: "t1",
    targetProfileName: "working",
    accountRef: ACCOUNT,
    roleName: ROLE,
    displayName: null,
    color: null,
    region: options.region,
    sourceWindow: ASKED,
    ...(options.intoTab === undefined ? {} : { intoTab: options.intoTab }),
  });
  return { created, updated, focused, result };
};

const landedOn = async (options: {
  source: string | null;
  region: string | null;
}): Promise<string | undefined> => (await enter(options)).created[0]?.url;

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Entering a session the browser already holds", () => {
  it("takes the page of the window that asked and the region of the profile", async () => {
    const { created, updated } = await enter({
      source: `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/cloudwatch/home?region=${SYDNEY}#logsV2:log-groups`,
      region: TOKYO,
    });

    // The service intent is window A's, the region is the profile's, and the
    // slot is the one AWS already holds. An implementation that searched every
    // window's tabs — or asked for `lastFocusedWindow` — answers window B's S3
    // page here, on `ap-southeast-2`.
    expect(created).toEqual([
      {
        url: `https://${TARGET_SLOT}.${TOKYO}.console.aws.amazon.com/cloudwatch/home?region=${TOKYO}#logsV2:log-groups`,
        active: true,
        openerTabId: 1,
      },
    ]);
    // Nobody's page is navigated. Arriving opens a tab of its own, in the
    // window that asked.
    expect(updated).toEqual([]);
  });

  it("goes the other way round just as readily", async () => {
    expect(
      await landedOn({
        source: `https://aaaaaaaa.${TOKYO}.console.aws.amazon.com/ec2/home?region=${TOKYO}#Instances:`,
        region: SYDNEY,
      }),
    ).toBe(
      `https://${TARGET_SLOT}.${SYDNEY}.console.aws.amazon.com/ec2/home?region=${SYDNEY}#Instances:`,
    );
  });

  // A global service is reached on any regional origin: AWS redirects to its
  // canonical host and ignores the leftover parameter. Nothing here has a
  // service table, and this is the case that would need one.
  it("carries a global service's page without a service table", async () => {
    expect(
      await landedOn({
        source: `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/costmanagement/home?region=${SYDNEY}#/cost-explorer`,
        region: TOKYO,
      }),
    ).toBe(
      `https://${TARGET_SLOT}.${TOKYO}.console.aws.amazon.com/costmanagement/home?region=${TOKYO}#/cost-explorer`,
    );
  });

  // No parameter to replace: the origin decides, and AWS adds the parameter
  // itself. Adding one here would be inventing state the page did not have.
  it("leaves a page with no region parameter without one", async () => {
    expect(
      await landedOn({
        source: `https://aaaaaaaa.${SYDNEY}.console.aws.amazon.com/ec2/home#Instances:`,
        region: TOKYO,
      }),
    ).toBe(
      `https://${TARGET_SLOT}.${TOKYO}.console.aws.amazon.com/ec2/home#Instances:`,
    );
  });
});

describe("Entering a session that already has a tab", () => {
  // The reader is looking at the session already. Its region is not the
  // profile's, and that is still the answer: it is on screen, so nothing about
  // it is a state the reader cannot see.
  it("stays on the reader's own tab, whatever region it is on", async () => {
    const { created, updated, focused, result } = await enter({
      source: targetPage(SYDNEY),
      region: TOKYO,
    });

    expect(result).toMatchObject({ ok: true, tabId: 1, openedTab: false });
    expect(created).toEqual([]);
    expect(updated).toEqual([{ id: 1, props: { active: true } }]);
    expect(focused).toEqual([]);
  });

  it("brings forward a tab of the session in the window that asked", async () => {
    const { created, updated, focused, result } = await enter({
      source: `https://${OTHER_SLOT}.${TOKYO}.console.aws.amazon.com/ec2/home`,
      region: TOKYO,
      others: [
        // Used more recently, but in another window: the window that asked
        // comes first.
        {
          id: 3,
          url: targetPage(TOKYO),
          active: false,
          windowId: WINDOW_B,
          incognito: false,
          lastAccessed: 300,
        },
        {
          id: 4,
          url: targetPage(SYDNEY, "/s3/home"),
          active: false,
          windowId: WINDOW_A,
          incognito: false,
          lastAccessed: 100,
        },
        {
          id: 5,
          url: targetPage(SYDNEY, "/lambda/home"),
          active: false,
          windowId: WINDOW_A,
          incognito: false,
          lastAccessed: 200,
        },
      ],
    });

    expect(result).toMatchObject({ ok: true, tabId: 5, openedTab: false });
    // Selected, not navigated: no `url` in what was asked of the tab.
    expect(updated).toEqual([{ id: 5, props: { active: true } }]);
    expect(created).toEqual([]);
    expect(focused).toEqual([]);
  });

  it("goes to another window for it, and brings that window forward", async () => {
    const { created, updated, focused, result } = await enter({
      source: `https://${OTHER_SLOT}.${TOKYO}.console.aws.amazon.com/ec2/home`,
      region: TOKYO,
      others: [
        {
          id: 3,
          url: targetPage(SYDNEY),
          active: false,
          windowId: WINDOW_B,
          incognito: false,
        },
        // The other jar's tab of the same slot is a session this extension
        // cannot see, in a window it must not act on.
        {
          id: 6,
          url: targetPage(TOKYO),
          active: false,
          windowId: WINDOW_A,
          incognito: true,
          lastAccessed: 999,
        },
      ],
    });

    expect(result).toMatchObject({ ok: true, tabId: 3, openedTab: false });
    expect(updated).toEqual([{ id: 3, props: { active: true } }]);
    expect(focused).toEqual([WINDOW_B]);
    expect(created).toEqual([]);
  });

  it("opens one after all when the tab closed before it could be selected", async () => {
    const { created, result } = await enter({
      source: `https://${OTHER_SLOT}.${TOKYO}.console.aws.amazon.com/ec2/home?region=${TOKYO}`,
      region: TOKYO,
      others: [
        {
          id: 3,
          url: targetPage(SYDNEY),
          active: false,
          windowId: WINDOW_B,
          incognito: false,
        },
      ],
      closed: [3],
    });

    expect(result).toMatchObject({ ok: true, tabId: 99, openedTab: true });
    expect(created).toEqual([
      { url: targetPage(TOKYO), active: true, openerTabId: 1 },
    ]);
  });

  // A move takes the page the reader chose to take along; a tab the session
  // already has elsewhere does not change where that page goes.
  it("still moves the reader's page when it is a move", async () => {
    const { created, updated, result } = await enter({
      source: `https://${OTHER_SLOT}.${TOKYO}.console.aws.amazon.com/ec2/home?region=${TOKYO}`,
      region: TOKYO,
      intoTab: 1,
      others: [
        {
          id: 3,
          url: targetPage(SYDNEY),
          active: false,
          windowId: WINDOW_B,
          incognito: false,
        },
      ],
    });

    expect(result).toMatchObject({ ok: true, tabId: 1, openedTab: false });
    expect(updated).toEqual([{ id: 1, props: { url: targetPage(TOKYO) } }]);
    expect(created).toEqual([]);
  });
});

// A DESTINATION IS NOT A REASON TO REFUSE AN ENTRY. Where the page cannot be
// taken, the region's home is — with the slot on it, because nothing is being
// granted here and AWS writes no prefix of its own.
//
// AND WITH A REGION IN THE HOST. `{slot}.console.aws.amazon.com` does not
// resolve; 実測 2026-11-06 it was ERR_NAME_NOT_RESOLVED for a reader who had
// closed the session's tab and pressed the role again.
describe("Entering a session with no page worth keeping", () => {
  const home = `https://${TARGET_SLOT}.${TOKYO}.console.aws.amazon.com/console/home?region=${TOKYO}`;

  it("lands on the target region's home for a page that is not the Console", async () => {
    expect(
      await landedOn({ source: "https://example.invalid/ec2", region: TOKYO }),
    ).toBe(home);
  });

  it("lands there for a page that is not a URL at all", async () => {
    expect(await landedOn({ source: "not a url", region: TOKYO })).toBe(home);
  });

  it("lands there when the window's active tab cannot be read", async () => {
    const { created } = await enter({ source: null, region: TOKYO });
    // No tab to open beside, so the window that asked is named instead. Window
    // B's tab is right there and is still not borrowed.
    expect(created).toEqual([{ url: home, active: true, windowId: WINDOW_A }]);
  });

  it("still names a region when none was configured", async () => {
    expect(await landedOn({ source: null, region: null })).toBe(
      `https://${TARGET_SLOT}.us-east-1.console.aws.amazon.com/console/home`,
    );
  });
});
