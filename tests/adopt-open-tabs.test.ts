import { describe, expect, it, vi } from "vitest";

import { adoptOpenTabs } from "../src/background/adopt-open-tabs";

// A declared content script reaches the tabs that LOAD after it is declared,
// and no others. Every Console tab open when this extension was installed,
// updated, enabled or reloaded therefore holds a session nothing can ask
// about — measured 2026-08-24 on a real tab, which answered before an
// extension reload and not after, without navigating.
//
// It reads as two separate features being broken: the tab is missing from the
// popup's session list, and it is never filed into a tab group. One cause.

const tabsFor = (
  entries: ReadonlyArray<{
    id?: number;
    url?: string;
    listening?: boolean;
    frozen?: boolean;
  }>,
) => {
  const injected: number[] = [];
  const refuse = new Set<number>();
  return {
    injected,
    refuse,
    port: {
      query: async () =>
        entries.map(({ id, url, frozen }) => ({
          id,
          url,
          frozen,
          incognito: false,
        })),
      ping: async (tabId: number) => {
        const found = entries.find((entry) => entry.id === tabId);
        if (!found?.listening) throw new Error("no receiving end");
        return undefined;
      },
      inject: async (tabId: number) => {
        if (refuse.has(tabId)) throw new Error("refused");
        injected.push(tabId);
      },
    },
  };
};

const isConsole = (url: string) => {
  try {
    return new URL(url).hostname.endsWith(".console.aws.amazon.com");
  } catch {
    return false;
  }
};

describe("Adopting the Console tabs that were already open", () => {
  it("gives the script to the tabs nobody is listening in", async () => {
    const tabs = tabsFor([
      { id: 1, url: "https://a.console.aws.amazon.com/", listening: false },
      { id: 2, url: "https://b.console.aws.amazon.com/", listening: true },
      { id: 3, url: "https://example.test/", listening: false },
      { url: "https://c.console.aws.amazon.com/" },
    ]);

    const adopted = await adoptOpenTabs(tabs.port, isConsole, "cs.js");

    expect(adopted).toEqual([1]);
    expect(tabs.injected).toEqual([1]);
  });

  // A SECOND COPY ANSWERS TWICE. The script registers listeners when it runs,
  // so injecting into a tab that already has one turns every request into two
  // replies — which is why the ping comes first and its answer is discarded.
  it("asks before injecting, and a reply of undefined still counts", async () => {
    const tabs = tabsFor([
      { id: 7, url: "https://a.console.aws.amazon.com/", listening: true },
    ]);

    expect(await adoptOpenTabs(tabs.port, isConsole, "cs.js")).toEqual([]);
    expect(tabs.injected).toEqual([]);
  });

  // One tab that cannot be adopted — it navigated away, or the permission is
  // not there despite the URL — is not a reason to abandon the rest.
  it("keeps going when a tab refuses", async () => {
    const tabs = tabsFor([
      { id: 1, url: "https://a.console.aws.amazon.com/", listening: false },
      { id: 2, url: "https://b.console.aws.amazon.com/", listening: false },
    ]);
    tabs.refuse.add(1);

    expect(await adoptOpenTabs(tabs.port, isConsole, "cs.js")).toEqual([2]);
  });

  it("reaches the other tabs when one never answers", async () => {
    vi.useFakeTimers();
    try {
      const tabs = tabsFor([
        { id: 1, url: "https://a.console.aws.amazon.com/" },
        { id: 2, url: "https://b.console.aws.amazon.com/" },
      ]);
      const inject = tabs.port.inject;
      tabs.port.inject = (tabId) =>
        tabId === 1 ? new Promise(() => undefined) : inject(tabId);

      const adopted = adoptOpenTabs(tabs.port, isConsole, "cs.js");
      await vi.advanceTimersByTimeAsync(5_000);

      expect(await adopted).toEqual([2]);
    } finally {
      vi.useRealTimers();
    }
  });

  it("leaves a frozen tab alone, so that thawing does not run two copies", async () => {
    const tabs = tabsFor([
      { id: 1, url: "https://a.console.aws.amazon.com/", frozen: true },
      { id: 2, url: "https://b.console.aws.amazon.com/" },
    ]);

    expect(await adoptOpenTabs(tabs.port, isConsole, "cs.js")).toEqual([2]);
    expect(tabs.injected).toEqual([2]);
  });
});
