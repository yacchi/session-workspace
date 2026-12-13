import { readSettingsLocale } from "../application/settings-locale";
import { deadEndOf } from "../domain/dead-end";
import type { Locale } from "../domain/locale";
import {
  deadEndBadgeCopyEn,
  type DeadEndBadgeCopy,
} from "../locales/en/dead-end-badge";
import { deadEndBadgeCopyJa } from "../locales/ja/dead-end-badge";
import { deadEndBadgeCopyZhCN } from "../locales/zh-CN/dead-end-badge";
import { deadEndBadgeCopyZhTW } from "../locales/zh-TW/dead-end-badge";
import { deadEndBadgeCopyKo } from "../locales/ko/dead-end-badge";
import { deadEndBadgeCopyDe } from "../locales/de/dead-end-badge";
import { deadEndBadgeCopyFr } from "../locales/fr/dead-end-badge";
import { deadEndBadgeCopyEs } from "../locales/es/dead-end-badge";
import { deadEndBadgeCopyPtBR } from "../locales/pt-BR/dead-end-badge";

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
const DEAD_END_BADGE_COPY: Record<Locale, DeadEndBadgeCopy> = {
  en: deadEndBadgeCopyEn,
  ja: deadEndBadgeCopyJa,
  "zh-CN": deadEndBadgeCopyZhCN,
  "zh-TW": deadEndBadgeCopyZhTW,
  ko: deadEndBadgeCopyKo,
  de: deadEndBadgeCopyDe,
  fr: deadEndBadgeCopyFr,
  es: deadEndBadgeCopyEs,
  "pt-BR": deadEndBadgeCopyPtBR,
};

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
        title: DEAD_END_BADGE_COPY[await readSettingsLocale()].title,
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
