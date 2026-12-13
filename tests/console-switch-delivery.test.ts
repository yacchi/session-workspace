import { afterEach, describe, expect, it, vi } from "vitest";

import {
  ChromeElevationBrowser,
  ChromeLifecycleBrowser,
  CONSOLE_TAB_READY_INTERVAL_MS,
} from "../src/background/message-router";
import {
  SINGLE_CONSOLE_SESSION_KEY,
  type AwsSessionRecord,
} from "../src/domain/session";

// WHAT USED TO BE HERE, and why nothing replaced it.
//
// This file held the single-session delivery path: a Console tab open BEFORE
// the extension was installed still shows its page, but its content script
// belongs to the previous extension context and no longer listens, so
// `chrome.tabs.sendMessage` rejects and the switch refuses. Reloading the tab
// was free in that flow — the post was about to replace the page anyway — so
// the extension reloaded it once and posted again.
//
// All of that was machinery for a switch made BY the page, which only
// single-session needs, and single-session is gone
// (`spec/single-session-の畳み方.md`). A multi-session switch is a request from
// the worker: no content script, no reload, nothing in a tab to be stale.
//
// What is left is the two refusals that took its place, pinned here so the
// removal is visible at the path where the behaviour used to live rather than
// only in a diff nobody reads again.

const payload = {
  transitionId: "t1",
  targetProfileName: "org-alpha-admin",
  accountRef: "222222222222",
  roleName: "AdministratorAccess",
  displayName: null,
  color: null,
  region: null,
};

const stubTabs = () => {
  const calls: string[] = [];
  let reloaded = false;
  vi.stubGlobal("chrome", {
    tabs: {
      sendMessage: async (
        _tabId: number,
        message: { requestId: string; type: string },
      ) => {
        calls.push(message.type);
        return {
          protocolVersion: 1,
          requestId: message.requestId,
          ok: true,
          submittedAt: 1_700_000_000_000,
          tokenSource: "prism",
        };
      },
      query: async () => [],
      reload: async () => {
        reloaded = true;
      },
    },
    runtime: { id: "test-extension" },
  });
  vi.stubGlobal("crypto", { randomUUID: () => "request-1" });
  return {
    calls,
    get reloaded() {
      return reloaded;
    },
  };
};

const singleSession = { read: async () => ({ kind: "absent" as const }) };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("A switch asked for on a single-session Console", () => {
  it("is refused, and nothing is asked of the page", async () => {
    const tabs = stubTabs();
    const browser = new ChromeElevationBrowser(
      undefined,
      () => 1_700_000_000_000,
      undefined,
      singleSession,
    );

    await expect(browser.submitConsoleSwitch(7, payload)).resolves.toEqual({
      ok: false,
      code: "MULTI_SESSION_DISABLED",
    });
    // The whole point of the removal: the page is not involved at all, so it is
    // neither messaged nor reloaded.
    expect(tabs.calls).toEqual([]);
    expect(tabs.reloaded).toBe(false);
  });
});

// Leaving the role on a single-session Console was the Console's own
// switchback, posted from the page. It is gone with the rest, and there is
// nothing to put in its place: the basis of a single session is not a session
// the browser HOLDS, it is what that one session used to be.
describe("Leaving the role on a single-session Console", () => {
  const target = {
    identitySlotKey: SINGLE_CONSOLE_SESSION_KEY,
    tabIds: [7],
  } as unknown as AwsSessionRecord;

  it("says it cannot, rather than posting from the page", async () => {
    const tabs = stubTabs();
    const browser = new ChromeLifecycleBrowser(
      () => 1_700_000_000_000,
      singleSession,
    );

    await expect(browser.signOutQuietly(target)).resolves.toBeNull();
    expect(tabs.calls).toEqual([]);
  });
});

// Still used, by the one caller left: waiting for a content script to answer
// before a switch is anchored to its tab. The interval is what makes that wait
// bounded — a zero interval would busy-spin a service worker Chrome is free to
// kill — so it keeps its guard even though the reload-and-retry it was written
// for has gone.
describe("Waiting for a content script", () => {
  it("polls on a bounded interval", () => {
    expect(CONSOLE_TAB_READY_INTERVAL_MS).toBeGreaterThan(0);
  });
});
