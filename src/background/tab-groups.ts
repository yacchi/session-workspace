import {
  tabGroupAction,
  type TabGroupOutcome,
  tabGroupColorFor,
  type TabGroupColor,
} from "../domain/tab-grouping";

export interface TabGroupBrowser {
  getTab(tabId: number): Promise<{ windowId: number; groupId: number } | null>;
  getGroup(groupId: number): Promise<{ title?: string } | null>;
  queryGroups(query: {
    title: string;
    windowId: number;
  }): Promise<ReadonlyArray<{ id: number }>>;
  group(input: {
    tabId: number;
    groupId?: number;
    windowId?: number;
  }): Promise<number | null>;
  updateGroup(
    groupId: number,
    properties: { title: string; color: TabGroupColor },
  ): Promise<void>;
}

export const TAB_GROUP_ID_NONE = -1;

export const placeTabInGroup = async (
  browser: TabGroupBrowser,
  tabId: number,
  wantedTitle: string | null,
  ours: ReadonlySet<string> = new Set(),
): Promise<TabGroupOutcome> => {
  if (wantedTitle === null) return { placed: false, reason: "session-unnamed" };
  const tab = await browser.getTab(tabId);
  if (!tab) return { placed: false, reason: "tab-gone" };
  const currentTitle =
    tab.groupId === TAB_GROUP_ID_NONE
      ? null
      : ((await browser.getGroup(tab.groupId))?.title ?? null);
  if (tabGroupAction({ currentTitle, wantedTitle, ours }) === "leave-alone")
    return {
      placed: false,
      reason:
        currentTitle === wantedTitle ? "already-filed" : "in-another-group",
    };
  const existing = (
    await browser.queryGroups({ title: wantedTitle, windowId: tab.windowId })
  )[0];
  const groupId = await browser.group(
    existing
      ? { tabId, groupId: existing.id }
      : { tabId, windowId: tab.windowId },
  );
  if (groupId === null) return { placed: false, reason: "refused" };
  const moved = currentTitle !== null;
  if (!existing)
    await browser.updateGroup(groupId, {
      title: wantedTitle,
      color: tabGroupColorFor(wantedTitle),
    });
  return { placed: true, created: !existing, moved };
};

export const placeOpenTabs = async (
  browser: TabGroupBrowser,
  tabs: ReadonlyArray<{ id?: number; url?: string }>,
  titleOf: (
    url: string,
  ) => Promise<{ title: string; ours: ReadonlySet<string> } | null>,
): Promise<void> => {
  for (const tab of tabs) {
    if (typeof tab.id !== "number" || typeof tab.url !== "string") continue;
    const wanted = await titleOf(tab.url);
    if (wanted === null) continue;
    await placeTabInGroup(browser, tab.id, wanted.title, wanted.ours);
  }
};

export const chromeTabGroupBrowser = (): TabGroupBrowser => ({
  async getTab(tabId) {
    try {
      const tab = await chrome.tabs.get(tabId);
      return typeof tab.windowId === "number"
        ? { windowId: tab.windowId, groupId: tab.groupId ?? TAB_GROUP_ID_NONE }
        : null;
    } catch {
      return null;
    }
  },
  async getGroup(groupId) {
    try {
      return await chrome.tabGroups.get(groupId);
    } catch {
      return null;
    }
  },
  async queryGroups(query) {
    try {
      return await chrome.tabGroups.query(query);
    } catch {
      return [];
    }
  },
  async group(input) {
    try {
      return await chrome.tabs.group(
        input.groupId === undefined
          ? {
              tabIds: [input.tabId],
              createProperties: { windowId: input.windowId! },
            }
          : { tabIds: [input.tabId], groupId: input.groupId },
      );
    } catch {
      return null;
    }
  },
  async updateGroup(groupId, properties) {
    try {
      await chrome.tabGroups.update(groupId, properties);
    } catch {
      return;
    }
  },
});
