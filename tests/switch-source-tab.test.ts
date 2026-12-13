import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ChromeElevationBrowser } from "../src/background/message-router";
import { extractIdentitySlotKey } from "../src/domain/session";

// WHICH page the switch is posted from.
//
// A switch is made from a SESSION, not from a window. Posted from whatever page
// happened to be in front, somebody already in a switched role posted the next
// switch from THAT role — an identity the target profile does not name as its
// source — and AWS answered by leaving them exactly where they were: a tab
// opened, reloaded, and nothing had changed.

const base = "https://aaaaaaaa.ap-northeast-1.console.aws.amazon.com/console";
const switched = "https://bbbbbbbb.ap-northeast-1.console.aws.amazon.com/ec2";
const baseKey = extractIdentitySlotKey(base);
const switchedKey = extractIdentitySlotKey(switched);

const created: string[] = [];

const silentListing = {
  read: async () => ({ kind: "unavailable" as const }),
};

const stubTabs = (options: { all: string[]; active: string | null }): void => {
  created.length = 0;
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension", lastError: undefined },
    tabs: {
      query: async (query: { active?: boolean }) =>
        query.active
          ? options.active === null
            ? []
            : [
                {
                  id: options.all.indexOf(options.active) + 1,
                  url: options.active,
                  incognito: false,
                },
              ]
          : options.all.map((url, index) => ({
              id: index + 1,
              url,
              incognito: false,
            })),
      create: async ({ url }: { url: string }) => {
        created.push(url);
        return { id: 1000 };
      },
      // The readiness poll: a live content script answers at once.
      sendMessage: async (_tabId: number, message: { requestId?: string }) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: true,
        result: { kind: "unsupported", code: "INCOMPATIBLE_STRUCTURE" },
      }),
    },
  });
};

// Which tab the switch will be posted into: an existing one by id, or a newly
// created one by the URL it was created at.
const chosen = async (
  sourceIdentitySlotKey: Parameters<
    ChromeElevationBrowser["resolveConsoleTab"]
  >[0],
  preferredSourceSlotKey: Parameters<
    ChromeElevationBrowser["resolveConsoleTab"]
  >[1] = null,
) =>
  new ChromeElevationBrowser(
    undefined,
    undefined,
    undefined,
    // AWS said nothing, so these cases are decided by the tabs — which is what
    // they are about. A browser left to ask for itself would reach the network.
    silentListing,
  ).resolveConsoleTab(sourceIdentitySlotKey, preferredSourceSlotKey);

beforeEach(() => {
  expect(baseKey).not.toBeNull();
  expect(switchedKey).not.toBeNull();
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("The page a switch is posted from", () => {
  // That identity's page, REUSED. It used to be copied into a tab opened for
  // the purpose, on the theory that a page left open carried a stale session
  // differentiator. The theory was never tested and is wrong — a slot's
  // differentiator is fixed for as long as the slot exists — and what the copy
  // reliably did was open a second tab on every switch.
  it("is the page of the identity the profile assumes FROM, not the one in front", async () => {
    stubTabs({ all: [switched, base], active: switched });

    expect(await chosen(baseKey)).toMatchObject({ tabId: 2, opened: false });
    expect(created).toEqual([]);
  });

  // No page of that identity is open, and every page that IS open carries a
  // slot label — so this browser is running multi-session Consoles.
  //
  // Both fallbacks that would be right for a single-session Console are wrong
  // here, and both were measured wrong rather than reasoned wrong:
  //
  //  - the Console home is not a Console on such a browser. The unprefixed URL
  //    lands on AWS's session chooser.
  //  - another slot cannot stand in. A slot that is not the one being switched
  //    FROM does not refuse the request — it never answers it, at 12s or at
  //    30s — so guessing does not fail, it hangs, and the switch ends as
  //    "no destination" with nothing naming the cause.
  //
  // A refusal that names the thing the user can act on beats either.
  it("refuses rather than guessing, when only other sessions are open", async () => {
    stubTabs({ all: [switched], active: switched });

    expect(await chosen(baseKey)).toEqual({
      refusedBecause: "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    });
    expect(created).toEqual([]);
  });

  // An AESR-shaped profile assumes straight from the signed-in user and names
  // no source identity. Then whatever Console page is in front is the only
  // guess available, and it is still made.
  it("keeps the page in front when the profile names no source identity", async () => {
    stubTabs({ all: [switched, base], active: switched });

    expect(await chosen(null)).toMatchObject({ tabId: 1, opened: false });
    expect(created).toEqual([]);
  });

  // But a profile that DOES say which session it assumes from is not a guess,
  // and it wins over the page in front. This is the whole of "switching from a
  // role to another role of the same account leaves you in the first one": the
  // page in front was the role being left, and a multi-session Console answers
  // a switch from no slot but the one it is made FROM.
  it("posts from the session the profile names, over the page in front", async () => {
    stubTabs({ all: [switched, base], active: switched });

    expect(await chosen(null, baseKey)).toMatchObject({ tabId: 2 });
    expect(created).toEqual([]);
  });

  // But the guess is not blind when there is something to know. A multi-session
  // Console answers a switch only from the slot it is made FROM; asked from
  // another it does not refuse, it never answers — 12s, 30s, still pending. So
  // a session the extension has seen signed in AS ITSELF is asked first, even
  // when a switched-into one is the page in front.
  it("prefers a session that signed in as itself over the page in front", async () => {
    stubTabs({ all: [switched, base], active: switched });
    const withBasis = new ChromeElevationBrowser(
      undefined,
      undefined,
      () => [baseKey as NonNullable<typeof baseKey>],
      silentListing,
    );

    expect(await withBasis.resolveConsoleTab(null)).toMatchObject({ tabId: 2 });
    expect(created).toEqual([]);
  });

  // AWS still HOLDS the session, and the browser has no Console page at all.
  //
  // This used to be refused, and the refusal was about the wrong thing: a
  // multi-session switch is a POST that names its own session in the path, so
  // it needs no page to be made from. What it needed was a tab id for the
  // transition to name — a Console page borrowed as an anchor — and with none
  // to borrow, a switch that would have worked did not happen.
  //
  // So the anchor is MADE, empty. Empty rather than the Console home, because
  // the unprefixed URL on such a browser is AWS's session chooser, and nobody
  // asked to be shown one. The granted session navigates into it.
  it("makes an empty anchor when the session is held but no Console page is open", async () => {
    stubTabs({ all: [], active: null });
    const holding = new ChromeElevationBrowser(
      undefined,
      undefined,
      undefined,
      {
        read: async () => ({
          kind: "listed" as const,
          sessions: [
            {
              differentiator: baseKey!.split("|")[1],
              accountId: "111111111111",
              displayName: null,
            },
          ],
        }),
      } as never,
    );

    expect(await holding.resolveConsoleTab(baseKey)).toMatchObject({
      tabId: 1000,
      opened: true,
      postToSlotKey: baseKey,
    });
    expect(created).toEqual(["about:blank"]);
  });

  // Nothing open of that identity, and every page that IS open belongs to some
  // other slot. The Console home would not help: on a multi-session browser the
  // unprefixed URL is AWS's session chooser, not a Console. Refusing names the
  // thing the user can act on instead of opening a page that cannot switch.
  it("refuses rather than opening a chooser, when only other sessions are open", async () => {
    stubTabs({ all: [switched], active: switched });

    expect(await chosen(baseKey)).toEqual({
      refusedBecause: "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    });
    expect(created).toEqual([]);
  });

  // With nothing open at all there is no evidence of multi-session, so the
  // Console home is still the honest starting point.
  it("starts from the Console home when nothing is open", async () => {
    stubTabs({ all: [], active: null });

    expect(await chosen(null)).toMatchObject({ opened: true });
    expect(created).toHaveLength(1);
    expect(extractIdentitySlotKey(created[0])).toBeNull();
  });
});
