import { afterEach, describe, expect, it, vi } from "vitest";

import { ChromeElevationBrowser } from "../src/background/message-router";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";
import type { IdentitySlotKey } from "../src/domain/session";

// THE SMALL ACTS OF MOVING BETWEEN ROLES OF ONE ACCOUNT.
//
// The reader was shown a session and agreed to give it up — that is what keeps
// the session count from growing, which is the whole request — and the pages
// they were reading go to the new session. The coordinator orders the acts;
// this is what each one actually does to the browser.
//
// What matters in every case below is the same: a move must not lose the
// reader's pages, and it must not report success it did not have.

const SLOT = "console.aws.amazon.com|222222222222-old" as IdentitySlotKey;
const OTHER = "https://999999999999-far.us-east-1.console.aws.amazon.com/ec2";
const MINE = "https://222222222222-old.us-east-1.console.aws.amazon.com/ec2";

// The window the press came from, as the router verified it. Going back to the
// basis reads its active tab, and nothing else, for the page to keep.
const WINDOW = 7;
const ASKED = verifiedRegularWindow({
  verified: true,
  realm: "regular",
  windowId: WINDOW,
});

const stub = (options: {
  tabs?: Array<{ id: number; url: string }>;
  queryThrows?: boolean;
  updateFailsFor?: number[];
}) => {
  const created: Array<{ url: string; active: boolean }> = [];
  const updated: Array<{ id: number; url: string }> = [];
  vi.stubGlobal("chrome", {
    runtime: { id: "test-extension" },
    tabs: {
      query: async () => {
        if (options.queryThrows) throw new Error("no tabs");
        return (options.tabs ?? []).map((tab) => ({
          windowId: WINDOW,
          ...tab,
          incognito: false,
        }));
      },
      create: async ({ url, active }: { url: string; active: boolean }) => {
        created.push({ url, active });
        return { id: 77 };
      },
      update: async (id: number, { url }: { url: string }) => {
        if (options.updateFailsFor?.includes(id))
          throw new Error("tab closed while the switch was in flight");
        updated.push({ id, url });
      },
    },
  });
  return { created, updated };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Reading the tabs of the session about to be given up", () => {
  it("takes the reader's pages of that slot and nobody else's", async () => {
    stub({
      tabs: [
        { id: 1, url: MINE },
        { id: 2, url: OTHER },
        { id: 3, url: `${MINE}#Instances:` },
      ],
    });

    await expect(
      new ChromeElevationBrowser().tabsOfSlot(SLOT),
    ).resolves.toEqual([
      { id: 1, url: MINE },
      { id: 3, url: `${MINE}#Instances:` },
    ]);
  });

  // No tab list is not a failed move. The reader ends up where they were, which
  // is exactly what having had no tabs open would have meant.
  it("answers with nothing when the tabs cannot be read at all", async () => {
    stub({ queryThrows: true });

    await expect(
      new ChromeElevationBrowser().tabsOfSlot(SLOT),
    ).resolves.toEqual([]);
  });
});

// THE POPUP ROW'S QUIET SIGN-OUT, act for act. Whether AWS let go of the
// session is the list's to say; what is pinned here is the act itself.
describe("Signing the given-up session out", () => {
  const forgetting = () => {
    const forgotten: number[] = [];
    const browser = new ChromeElevationBrowser(
      undefined,
      () => 1_700_000_000_000,
      undefined,
      {
        read: async () => ({ kind: "unavailable" as const }),
        forget: () => {
          forgotten.push(1);
        },
      },
    );
    return { browser, forgotten };
  };

  const logoutFetch = (answer: () => Response | Promise<Response>) => {
    const requests: Array<{
      url: string;
      credentials: unknown;
      redirect: unknown;
    }> = [];
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      requests.push({
        url,
        credentials: init?.credentials,
        redirect: init?.redirect,
      });
      return answer();
    });
    return requests;
  };

  it("is one credentialed request, opens no tab, and forgets the list", async () => {
    const { created } = stub({});
    const requests = logoutFetch(() => new Response(null, { status: 200 }));
    const { browser, forgotten } = forgetting();

    await expect(browser.signOutSlot(SLOT)).resolves.toBe(true);

    expect(requests).toEqual([
      {
        url: "https://signin.aws.amazon.com/sessions/222222222222-old/v1/logout",
        credentials: "include",
        // Following the redirect that signing out the last session answers
        // with fails the fetch after AWS has already signed it out.
        redirect: "manual",
      },
    ]);
    expect(created).toEqual([]);
    // The logout changed the list without a navigation, so the confirming
    // read must not be handed the answer from before it.
    expect(forgotten).toHaveLength(1);
  });

  // 実測 2026-11-08: the last session's logout answers with a redirect,
  // which an unfollowed fetch sees as `opaqueredirect`, status 0.
  it("takes the redirect the last session's logout answers with", async () => {
    stub({});
    logoutFetch(
      () =>
        ({
          ok: false,
          status: 0,
          type: "opaqueredirect",
        }) as unknown as Response,
    );
    await expect(forgetting().browser.signOutSlot(SLOT)).resolves.toBe(true);
  });

  it("says so rather than claiming a sign-out AWS refused or never answered", async () => {
    const { created } = stub({});
    logoutFetch(() => new Response(null, { status: 403 }));
    await expect(forgetting().browser.signOutSlot(SLOT)).resolves.toBe(false);

    logoutFetch(() => {
      throw new TypeError("Failed to fetch");
    });
    await expect(forgetting().browser.signOutSlot(SLOT)).resolves.toBe(false);
    expect(created).toEqual([]);
  });

  // A slot key with nothing to put in the URL cannot address a sign-out, and
  // guessing one would sign out somebody else's session.
  it("refuses a slot it cannot build a URL for", async () => {
    const { created } = stub({});
    const requests = logoutFetch(() => new Response(null, { status: 200 }));

    await expect(
      forgetting().browser.signOutSlot(
        "console.aws.amazon.com|" as IdentitySlotKey,
      ),
    ).resolves.toBe(false);
    expect(requests).toEqual([]);
    expect(created).toEqual([]);
  });
});

describe("Carrying the reader's pages to the new session", () => {
  it("re-addresses each page to the slot AWS granted, keeping its path", async () => {
    const { updated } = stub({});

    await expect(
      new ChromeElevationBrowser().carryTabs(
        [
          { id: 1, url: MINE },
          { id: 3, url: `${MINE}#Instances:` },
        ],
        "222222222222-new",
      ),
    ).resolves.toBe(2);

    expect(updated).toEqual([
      {
        id: 1,
        url: "https://222222222222-new.us-east-1.console.aws.amazon.com/ec2",
      },
      {
        id: 3,
        url: "https://222222222222-new.us-east-1.console.aws.amazon.com/ec2#Instances:",
      },
    ]);
  });

  // A tab closed while the switch was in flight is not a failed move: it
  // already happened, and the page it would have carried is not there to carry.
  it("counts the pages it moved, not the ones that had gone", async () => {
    const { updated } = stub({ updateFailsFor: [1] });

    await expect(
      new ChromeElevationBrowser().carryTabs(
        [
          { id: 1, url: MINE },
          { id: 3, url: `${MINE}#Instances:` },
        ],
        "222222222222-new",
      ),
    ).resolves.toBe(1);
    expect(updated.map((move) => move.id)).toEqual([3]);
  });
});

// GOING BACK TO THE BASIS — the identity a role was assumed from.
//
// On a multi-session Console the basis is a session the browser already HOLDS,
// so going there is a navigation: no request to be refused, no slot spent. The
// whole question is WHICH session it is, and the two sources that could answer
// disagree in a way that matters — the extension's record can be stale, and
// AWS's list cannot. So the record proposes and the list decides.
describe("Going back to the basis", () => {
  const basis = "console.aws.amazon.com|111111111111-base" as IdentitySlotKey;
  const listing = (differentiators: string[]) => ({
    read: async () =>
      ({
        kind: "listed" as const,
        sessions: differentiators.map((differentiator) => ({
          differentiator,
          principalArn: "arn:aws:iam::111111111111:user/who",
          accountAlias: null,
          expiresAt: 1,
          sessionId: null,
          authenticatedAt: null,
        })),
      }) as const,
  });
  const browserWith = (
    differentiators: string[],
    basisSlots: IdentitySlotKey[],
    notes: string[] = [],
  ) =>
    new ChromeElevationBrowser(
      {
        append: async (event: { code: string }) => {
          notes.push(event.code);
        },
      } as never,
      () => 1_700_000_000_000,
      () => basisSlots,
      listing(differentiators),
    );

  it("enters the one session the record and the list agree on", async () => {
    const { created } = stub({ tabs: [{ id: 1, url: MINE }] });

    const result = await browserWith(
      ["111111111111-base", "222222222222-old"],
      [basis],
    ).returnToBasis(ASKED);

    expect(result).toMatchObject({ ok: true, openedTab: true });
    // A TAB OF ITS OWN, borrowing the path and not the tab. Picking a role
    // while reading something used to spend the something — a half-written
    // form, a query that took a minute — and which behaviour the reader got
    // depended on state they cannot see.
    expect(created).toEqual([
      {
        url: "https://111111111111-base.us-east-1.console.aws.amazon.com/ec2",
        active: true,
      },
    ]);
  });

  // The record says there is a basis; AWS says that session is gone. The list
  // is the one that cannot be stale, so it wins and the reader is told.
  it("refuses when the recorded basis is not one AWS still holds", async () => {
    stub({ tabs: [{ id: 1, url: MINE }] });
    const notes: string[] = [];

    await expect(
      browserWith(["222222222222-old"], [basis], notes).returnToBasis(ASKED),
    ).resolves.toEqual({
      ok: false,
      code: "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    });
    expect(notes).toContain("CONSOLE_SWITCH_SOURCE_SESSION_UNAVAILABLE");
  });

  // Two basis sessions is a real state — two IAM users signed in at once — and
  // choosing between them is the reader's to do, not this adapter's.
  it("refuses rather than choosing between two basis sessions", async () => {
    stub({ tabs: [{ id: 1, url: MINE }] });
    const second =
      "console.aws.amazon.com|333333333333-base" as IdentitySlotKey;

    await expect(
      browserWith(
        ["111111111111-base", "333333333333-base"],
        [basis, second],
      ).returnToBasis(ASKED),
    ).resolves.toEqual({
      ok: false,
      code: "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    });
  });

  // A single-session Console's basis is not a session it holds — it is what its
  // one session used to be — and the way back to it went with the page-side
  // machinery. Refused by name rather than silently doing nothing.
  it("refuses on a Console with no multi-session", async () => {
    stub({ tabs: [] });

    await expect(
      new ChromeElevationBrowser(undefined, () => 1, undefined, {
        read: async () => ({ kind: "absent" as const }),
      }).returnToBasis(ASKED),
    ).resolves.toEqual({ ok: false, code: "MULTI_SESSION_DISABLED" });
  });

  // Nothing came back from AWS. Not "there is no basis" — "stop guessing".
  it("declines outright when AWS did not answer", async () => {
    stub({ tabs: [] });

    await expect(
      new ChromeElevationBrowser(undefined, () => 1, undefined, {
        read: async () => ({ kind: "unavailable" as const }),
      }).returnToBasis(ASKED),
    ).resolves.toBeNull();
  });
});

// THE WITNESS THAT SAYS AWS AND THE TABS DISAGREE.
//
// The list decides which Console this is; a tab's host prefix only gets to
// disagree. Now that the gate refuses every operation for
// MULTI_SESSION_DISABLED, this is the ONLY line that would say the refusal is
// wrong — that AWS answered 404 for a browser whose every tab carries a slot,
// so a multi-session reader is being turned away.
//
// Measured 2026-08-23 on a real browser in exactly that state: the line never
// appeared. This is that state, in a test.
describe("The list and the tabs disagreeing about which Console this is", () => {
  const slottedTabs = [
    { id: 1, url: MINE },
    {
      id: 2,
      url: "https://333333333333-two.us-east-1.console.aws.amazon.com/",
    },
  ];

  const noted = async (
    listing: { kind: "absent" } | { kind: "listed"; sessions: [] },
  ) => {
    stub({ tabs: slottedTabs });
    const codes: string[] = [];
    await new ChromeElevationBrowser(
      {
        append: async (event: { code: string }) => {
          codes.push(event.code);
        },
      } as never,
      () => 1_700_000_000_000,
      () => [],
      { read: async () => listing },
    ).returnToBasis(ASKED);
    return codes;
  };

  it("is written down when AWS says one session and the tabs are slotted", async () => {
    expect(await noted({ kind: "absent" })).toContain(
      "CONSOLE_KIND_DISAGREEMENT",
    );
  });

  it("says nothing when they agree", async () => {
    expect(await noted({ kind: "listed", sessions: [] })).not.toContain(
      "CONSOLE_KIND_DISAGREEMENT",
    );
  });
});

// PUTTING THE RESUME PROMPT ON THE RIGHT PAGES.
//
// The last seam in the lapse-and-resume path that a browser was needed for.
// The page module is tested, the press is tested at the router; this is the
// step between — which tabs are told, and what they are told.
describe("Offering the resume to the tabs that expired", () => {
  it("tells every tab of that slot, and no other", async () => {
    const sent: Array<{ tabId: number; type: string; payload: unknown }> = [];
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension" },
      tabs: {
        query: async () => [
          { id: 1, url: MINE, incognito: false },
          { id: 2, url: OTHER, incognito: false },
          { id: 3, url: `${MINE}#Instances:`, incognito: false },
        ],
        sendMessage: async (
          tabId: number,
          message: { type: string; payload: unknown },
        ) => {
          sent.push({ tabId, type: message.type, payload: message.payload });
        },
      },
    });
    vi.stubGlobal("crypto", { randomUUID: () => "request-1" });
    const { ChromeLifecycleBrowser } = await import(
      "../src/background/message-router"
    );

    await new ChromeLifecycleBrowser().offerResume(SLOT, "prod-admin", "ja");

    // A reader with the same role open twice should not have to hunt for the
    // one tab that happens to carry the offer.
    expect(sent.map((entry) => entry.tabId)).toEqual([1, 3]);
    expect(sent[0]).toMatchObject({
      type: "SHOW_CONSOLE_RESUME_PROMPT",
      payload: { profileName: "prod-admin", locale: "ja" },
    });
  });

  // A tab that will not take the message is not a reason to fail the others,
  // and not a reason to fail at all: the popup carries the same way back.
  it("carries on when a tab will not take it", async () => {
    const reached: number[] = [];
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension" },
      tabs: {
        query: async () => [
          { id: 1, url: MINE, incognito: false },
          { id: 3, url: MINE, incognito: false },
        ],
        sendMessage: async (tabId: number) => {
          if (tabId === 1) throw new Error("no receiving end");
          reached.push(tabId);
        },
      },
    });
    vi.stubGlobal("crypto", { randomUUID: () => "request-1" });
    const { ChromeLifecycleBrowser } = await import(
      "../src/background/message-router"
    );

    await expect(
      new ChromeLifecycleBrowser().offerResume(SLOT, "prod-admin", "en"),
    ).resolves.toBeUndefined();
    expect(reached).toEqual([3]);
  });

  it("says nothing when the tabs cannot be read", async () => {
    vi.stubGlobal("chrome", {
      runtime: { id: "test-extension" },
      tabs: {
        query: async () => {
          throw new Error("no tabs");
        },
        sendMessage: async () => {
          throw new Error("must not be reached");
        },
      },
    });
    const { ChromeLifecycleBrowser } = await import(
      "../src/background/message-router"
    );

    await expect(
      new ChromeLifecycleBrowser().offerResume(SLOT, "prod-admin", "en"),
    ).resolves.toBeUndefined();
  });
});
