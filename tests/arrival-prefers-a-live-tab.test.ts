import { afterEach, describe, expect, it, vi } from "vitest";
import { ChromeElevationBrowser } from "../src/background/message-router";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";

// When the browser already holds the session, arrival activates an open tab of
// that slot. A tab still rendering AWS's expired page under the lapsed session
// must not be the one activated while a live tab of the same slot exists:
// activating does not reload, so the reader would keep seeing the expired page.

const SLOT_URL =
  "https://bbbbbbbb.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:";
const SOURCE_WINDOW = 4;
const OTHER_WINDOW = 7;
const ASKED = verifiedRegularWindow({
  verified: true,
  realm: "regular",
  windowId: SOURCE_WINDOW,
});

const press = {
  transitionId: "t",
  targetProfileName: "target",
  accountRef: "210987654321",
  roleName: "ReadOnlyAccess",
  displayName: null,
  color: null,
  region: "ap-northeast-1",
  sourceWindow: ASKED,
} as const;

const listed = {
  sessions: [
    {
      differentiator: "bbbbbbbb",
      principal_arn:
        "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
      account_alias: null,
      expiry: 1_785_581_159,
      auth_time: 1_785_577_559,
      session_id: "e44c3e3f",
    },
  ],
};

type Observation = "expired" | "live" | "unobservable" | "throws" | "frozen";

interface FakeTab {
  id: number;
  windowId: number;
  lastAccessed: number;
  observation: Observation;
}

const setup = (tabs: FakeTab[], sourceTabId: number) => {
  const updated: Array<[number, chrome.tabs.UpdateProperties]> = [];
  const reloaded: number[] = [];
  const created: chrome.tabs.CreateProperties[] = [];
  const toTab = (tab: FakeTab) => ({
    id: tab.id,
    url: SLOT_URL,
    windowId: tab.windowId,
    lastAccessed: tab.lastAccessed,
    active: tab.id === sourceTabId,
    incognito: false,
    frozen: tab.observation === "frozen",
  });
  vi.stubGlobal(
    "fetch",
    async () => new Response(JSON.stringify(listed), { status: 200 }),
  );
  vi.stubGlobal("chrome", {
    runtime: { id: "ext", lastError: undefined },
    tabs: {
      query: async (query: chrome.tabs.QueryInfo) =>
        query.active
          ? tabs.filter((tab) => tab.id === sourceTabId).map(toTab)
          : tabs.map(toTab),
      create: async (props: chrome.tabs.CreateProperties) => {
        created.push(props);
        return { id: 99 };
      },
      update: async (id: number, props: chrome.tabs.UpdateProperties) => {
        updated.push([id, props]);
        return { id };
      },
      reload: async (id: number) => {
        reloaded.push(id);
      },
      sendMessage: async (tabId: number, message: { requestId: string }) => {
        const tab = tabs.find((candidate) => candidate.id === tabId);
        if (!tab || tab.observation === "throws")
          throw new Error("no content script");
        if (tab.observation === "frozen") return new Promise(() => undefined);
        if (tab.observation === "unobservable") return undefined;
        return {
          protocolVersion: 1,
          requestId: message.requestId,
          ok: true,
          result:
            tab.observation === "expired"
              ? {
                  kind: "expired",
                  observedAt: 1_000,
                  identitySlotKey: "console.aws.amazon.com|bbbbbbbb",
                  cause: "expired",
                }
              : { kind: "not_expired" },
        };
      },
    },
    windows: { update: async () => ({}) },
  });
  return { updated, reloaded, created };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("arriving at a session whose slot is already open in tabs", () => {
  it("prefers a live tab over an expired source tab in another window", async () => {
    const { updated, reloaded, created } = setup(
      [
        {
          id: 1,
          windowId: SOURCE_WINDOW,
          lastAccessed: 100,
          observation: "expired",
        },
        {
          id: 2,
          windowId: OTHER_WINDOW,
          lastAccessed: 1,
          observation: "live",
        },
      ],
      1,
    );

    const result = await new ChromeElevationBrowser().arriveAtConsoleSession(
      press,
    );

    expect(result).toMatchObject({ ok: true, tabId: 2, openedTab: false });
    expect(updated).toEqual([[2, { active: true }]]);
    expect(reloaded).toEqual([]);
    expect(created).toEqual([]);
  });

  it("treats an unobservable tab as live", async () => {
    const { updated } = setup(
      [
        {
          id: 1,
          windowId: SOURCE_WINDOW,
          lastAccessed: 100,
          observation: "expired",
        },
        {
          id: 2,
          windowId: OTHER_WINDOW,
          lastAccessed: 1,
          observation: "unobservable",
        },
      ],
      1,
    );

    const result = await new ChromeElevationBrowser().arriveAtConsoleSession(
      press,
    );

    expect(result).toMatchObject({ ok: true, tabId: 2 });
    expect(updated).toEqual([[2, { active: true }]]);
  });

  it("a tab whose observation throws counts as live and does not fail the landing", async () => {
    const { updated } = setup(
      [
        {
          id: 1,
          windowId: SOURCE_WINDOW,
          lastAccessed: 100,
          observation: "expired",
        },
        {
          id: 2,
          windowId: OTHER_WINDOW,
          lastAccessed: 1,
          observation: "throws",
        },
        {
          id: 3,
          windowId: OTHER_WINDOW,
          lastAccessed: 2,
          observation: "live",
        },
      ],
      1,
    );

    const result = await new ChromeElevationBrowser().arriveAtConsoleSession(
      press,
    );

    expect(result).toMatchObject({ ok: true, tabId: 3 });
    expect(updated).toEqual([[3, { active: true }]]);
  });

  it("keeps the rank and lastAccessed order within the live group", async () => {
    const { updated } = setup(
      [
        {
          id: 1,
          windowId: SOURCE_WINDOW,
          lastAccessed: 100,
          observation: "expired",
        },
        {
          id: 2,
          windowId: OTHER_WINDOW,
          lastAccessed: 1,
          observation: "live",
        },
        {
          id: 3,
          windowId: OTHER_WINDOW,
          lastAccessed: 5,
          observation: "live",
        },
      ],
      1,
    );

    const result = await new ChromeElevationBrowser().arriveAtConsoleSession(
      press,
    );

    expect(result).toMatchObject({ ok: true, tabId: 3 });
    expect(updated).toEqual([[3, { active: true }]]);
  });

  it("chooses by the existing order when every candidate is expired", async () => {
    const { updated, reloaded } = setup(
      [
        {
          id: 1,
          windowId: SOURCE_WINDOW,
          lastAccessed: 100,
          observation: "expired",
        },
        {
          id: 2,
          windowId: OTHER_WINDOW,
          lastAccessed: 1000,
          observation: "expired",
        },
      ],
      1,
    );

    const result = await new ChromeElevationBrowser().arriveAtConsoleSession(
      press,
    );

    expect(result).toMatchObject({ ok: true, tabId: 1 });
    expect(updated).toEqual([[1, { active: true }]]);
    expect(reloaded).toEqual([]);
  });

  it("shows a frozen tab without waiting for it to answer", async () => {
    const { updated } = setup(
      [
        {
          id: 2,
          windowId: OTHER_WINDOW,
          lastAccessed: 1,
          observation: "frozen",
        },
      ],
      1,
    );

    const result = await new ChromeElevationBrowser().arriveAtConsoleSession(
      press,
    );

    expect(result).toMatchObject({ ok: true, tabId: 2, openedTab: false });
    expect(updated).toEqual([[2, { active: true }]]);
  });
});
