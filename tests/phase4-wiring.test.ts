import { describe, expect, it, vi } from "vitest";

import { probeLifecycleTabs } from "../src/background/lifecycle-observation";
import { querySupportedTabs } from "../src/background/message-router";

const url = (slot: string): string =>
  `https://${slot}.us-east-1.console.aws.amazon.com/console/home`;

const setup = (expired: Map<number, unknown>) => {
  const browser = {
    tabUrl: vi.fn(async (tabId: number) =>
      expired.has(tabId) ? url(tabId === 1 ? "role-a" : "role-b") : null,
    ),
    observeExpired: vi.fn(
      async (tabId: number) => (expired.get(tabId) ?? null) as never,
    ),
  };
  const lifecycle = {
    observeExpired: vi.fn(async () => undefined),
    observeRecoveredTab: vi.fn(async () => undefined),
  };
  return { browser, lifecycle };
};

describe("Phase 4 production lifecycle probing", () => {
  it("probes an expired dialog even when ordinary menu observation is unavailable", async () => {
    const key = "console.aws.amazon.com|role-a" as const;
    const h = setup(
      new Map([
        [
          1,
          {
            expired: true,
            observedAt: 10,
            identitySlotKey: key,
            cause: "expired",
          },
        ],
      ]),
    );
    await probeLifecycleTabs([1], h.browser, h.lifecycle);
    expect(h.browser.observeExpired).toHaveBeenCalledWith(1);
    expect(h.lifecycle.observeExpired).toHaveBeenCalledWith(
      1,
      url("role-a"),
      10,
      "expired",
    );
  });

  it("probes every startup Console tab and skips lookalikes, sign-in, and noncommercial URLs", async () => {
    const key = "console.aws.amazon.com|role-a" as const;
    const h = setup(
      new Map([[1, { expired: true, observedAt: 10, identitySlotKey: key }]]),
    );
    await probeLifecycleTabs([1, 2, 3, 4], h.browser, h.lifecycle);
    expect(h.browser.tabUrl).toHaveBeenCalledTimes(4);
    expect(h.browser.observeExpired).toHaveBeenCalledTimes(1);
  });

  it("enumerates only supported commercial Console tabs for startup probing", async () => {
    vi.stubGlobal("chrome", {
      tabs: {
        query: vi.fn(async () => [
          { id: 1, url: url("role-a"), incognito: false },
          {
            id: 2,
            url: "https://signin.aws.amazon.com/switchrole",
            incognito: false,
          },
          {
            id: 3,
            url: "https://role.us-gov-west-1.console.amazonaws-us-gov.com/",
            incognito: false,
          },
          {
            id: 4,
            url: "https://role.console.aws.amazon.com.evil.example/",
            incognito: false,
          },
          {
            id: 5,
            url: "https://role.us-east-1.console.aws.amazon.com/",
            incognito: false,
          },
        ]),
      },
    });
    await expect(querySupportedTabs()).resolves.toEqual([
      { id: 1, url: url("role-a") },
      { id: 5, url: "https://role.us-east-1.console.aws.amazon.com/" },
    ]);
    vi.unstubAllGlobals();
  });

  // The workspace follows a reader ACROSS their normal windows, so this is not
  // narrowed to one window — it is narrowed to one realm. A private window's
  // Console is one the worker's own `fetch` cannot reach, and the tab that
  // answered without saying which it is in has said nothing.
  it("keeps the Console tabs of the regular realm and no others", async () => {
    vi.stubGlobal("chrome", {
      tabs: {
        query: vi.fn(async () => [
          { id: 1, url: url("role-a"), incognito: false },
          { id: 2, url: url("role-b"), incognito: true },
          { id: 3, url: url("role-c") },
          { id: 4, url: url("role-d"), incognito: "false" },
          { id: 5, url: url("role-e"), incognito: false },
        ]),
      },
    });
    await expect(querySupportedTabs()).resolves.toEqual([
      { id: 1, url: url("role-a") },
      { id: 5, url: url("role-e") },
    ]);
    vi.unstubAllGlobals();
  });

  // AND IT IS STILL EVERY NORMAL WINDOW. Narrowing to the window that asked
  // would have been the easy way to keep the private one out, and it would have
  // changed what the fold is for: a reader with the Console open in two ordinary
  // windows is holding those sessions in both.
  it("keeps the regular realm's Console tabs whichever window they are in", async () => {
    vi.stubGlobal("chrome", {
      tabs: {
        query: vi.fn(async () => [
          { id: 1, url: url("role-a"), windowId: 11, incognito: false },
          { id: 2, url: url("role-b"), windowId: 21, incognito: false },
        ]),
      },
    });
    await expect(querySupportedTabs()).resolves.toEqual([
      { id: 1, url: url("role-a") },
      { id: 2, url: url("role-b") },
    ]);
    vi.unstubAllGlobals();
  });

  it("clears only safely matched recovered state", async () => {
    const h = setup(new Map([[1, { expired: false }]]));
    await probeLifecycleTabs([1], h.browser, h.lifecycle, () => 20);
    expect(h.lifecycle.observeRecoveredTab).toHaveBeenCalledWith(
      1,
      20,
      url("role-a"),
    );
  });

  it("fails closed for null, ambiguous, and mismatched evidence", async () => {
    const h = setup(
      new Map([
        [1, null],
        [
          2,
          {
            expired: true,
            observedAt: 10,
            identitySlotKey: "console.aws.amazon.com|other",
          },
        ],
      ]),
    );
    await probeLifecycleTabs([1, 2], h.browser, h.lifecycle);
    expect(h.lifecycle.observeExpired).not.toHaveBeenCalled();
    expect(h.lifecycle.observeRecoveredTab).not.toHaveBeenCalled();
  });

  it("deduplicates duplicate tabs before joining existing coordinator recovery", async () => {
    const key = "console.aws.amazon.com|role-a" as const;
    const h = setup(
      new Map([[1, { expired: true, observedAt: 10, identitySlotKey: key }]]),
    );
    await probeLifecycleTabs([1, 1], h.browser, h.lifecycle);
    expect(h.lifecycle.observeExpired).toHaveBeenCalledTimes(1);
  });
});
