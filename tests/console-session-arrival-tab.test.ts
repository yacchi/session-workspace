import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChromeElevationBrowser } from "../src/background/message-router";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";

// ENTERING A SLOT MUST NOT SPEND THE READER'S TAB.
//
// Arriving at a session the browser already holds is a navigation: the tab's
// hostname gains the slot's label and keeps its path. That much is measured
// behaviour and is not what this file is about.
//
// What this file pins is WHERE it lands. The navigation used to be applied to
// the tab the path was borrowed from, on the reasoning that arriving should
// keep what the reader was reading. It kept the page and spent the tab — pick a
// role while reading something and the something is gone, with nothing asked
// first. And it made one gesture behave two ways: entering a slot the browser
// already held replaced a tab, entering one it had to create opened a tab, and
// which you got depended on state you cannot see.
//
// Reported from real use as the first genuinely destructive behaviour anyone
// had hit. No test covered it, which is why it survived.

const SLOT_A =
  "https://210987654321-aaaaaaaa.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:";

const WINDOW = 4;
const ASKED = verifiedRegularWindow({
  verified: true,
  realm: "regular",
  windowId: WINDOW,
});

// What the popup sends, minus the parts none of this reads.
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
      differentiator: "210987654321-bbbbbbbb",
      principal_arn:
        "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
      account_alias: "example-alias",
      expiry: 1_785_581_159,
      auth_time: 1_785_577_559,
      session_id: "e44c3e3f",
    },
  ],
};

const created: chrome.tabs.CreateProperties[] = [];
const updated: Array<[number, chrome.tabs.UpdateProperties]> = [];

beforeEach(() => {
  created.length = 0;
  updated.length = 0;
  vi.stubGlobal(
    "fetch",
    async () => new Response(JSON.stringify(listed), { status: 200 }),
  );
  vi.stubGlobal("chrome", {
    runtime: { id: "ext", lastError: undefined },
    tabs: {
      query: async (q: chrome.tabs.QueryInfo) =>
        q.active
          ? [{ id: 1, url: SLOT_A, windowId: WINDOW, incognito: false }]
          : [
              {
                id: 1,
                url: SLOT_A,
                active: true,
                windowId: WINDOW,
                incognito: false,
              },
            ],
      create: async (props: chrome.tabs.CreateProperties) => {
        created.push(props);
        return { id: 99 };
      },
      update: async (id: number, props: chrome.tabs.UpdateProperties) => {
        updated.push([id, props]);
        return { id };
      },
      sendMessage: async () => undefined,
    },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("arriving at a session the browser already holds", () => {
  it("opens a new tab and leaves the reader's tab alone", async () => {
    const browser = new ChromeElevationBrowser();

    const result = await browser.arriveAtConsoleSession(press);

    expect(result).toMatchObject({ ok: true, openedTab: true });
    // The tab the reader was on is untouched. This is the whole point.
    expect(updated).toEqual([]);
    expect(created).toHaveLength(1);
  });

  it("carries the borrowed path to the other slot, and opens beside its source", async () => {
    const browser = new ChromeElevationBrowser();

    await browser.arriveAtConsoleSession(press);

    const [props] = created;
    // Same page, other identity: only the hostname's slot label changes.
    expect(props.url).toBe(
      "https://210987654321-bbbbbbbb.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:",
    );
    // Beside the tab whose path it borrowed, not at the end of the window.
    expect(props.openerTabId).toBe(1);
    expect(props.active).toBe(true);
  });
});
