import { readSettingsLocale } from "../application/settings-locale";
import { deadEndOf } from "../domain/dead-end";

export interface BadgeAction {
  getBadgeText(details: { tabId: number }): Promise<string>;
  setBadgeText(details: { tabId: number; text: string }): Promise<void>;
  setBadgeBackgroundColor(details: {
    tabId: number;
    color: string;
  }): Promise<void>;
  setTitle(details: { tabId: number; title: string }): Promise<void>;
}

const DEAD_END_BADGE_TEXT = "→";
const DEAD_END_BADGE_COLOR = "#d13212";
const DEAD_END_TITLE = {
  ja: "このリンクを開くロールを選べます",
  en: "Choose a role to open this link",
} as const;

const clearBadge = async (
  action: BadgeAction,
  tabId: number,
): Promise<void> => {
  await action.setBadgeText({ tabId, text: "" });
  await action.setTitle({ tabId, title: "" });
};

export const reflectDeadEndBadge = async (
  action: BadgeAction,
  tabId: number,
  url: string | undefined,
): Promise<void> => {
  const isDeadEnd = url !== undefined && deadEndOf(url) !== null;
  try {
    if (isDeadEnd) {
      await action.setBadgeBackgroundColor({
        tabId,
        color: DEAD_END_BADGE_COLOR,
      });
      await action.setBadgeText({ tabId, text: DEAD_END_BADGE_TEXT });
      await action.setTitle({
        tabId,
        title: DEAD_END_TITLE[await readSettingsLocale()],
      });
      return;
    }
    await clearBadge(action, tabId);
  } catch {
    return;
  }
};

export const clearShownDeadEndBadge = async (
  action: BadgeAction,
  tabId: number,
): Promise<void> => {
  try {
    const text = await action.getBadgeText({ tabId });
    if (text === "") return;
    await clearBadge(action, tabId);
  } catch {
    return;
  }
};

export const reflectAllDeadEndBadges = async (
  action: BadgeAction,
  tabs: ReadonlyArray<{ id?: number; url?: string }>,
): Promise<void> => {
  await Promise.all(
    tabs.map((tab) =>
      typeof tab.id === "number"
        ? reflectDeadEndBadge(action, tab.id, tab.url)
        : Promise.resolve(),
    ),
  );
};
