import { readSettingsLocale } from "../application/settings-locale";
import { deadEndOf } from "../domain/dead-end";
import type { Locale } from "../domain/locale";
import { portalStartUrlOf } from "../domain/portal-tab-session";
import {
  portalBadgeCopyEn,
  type PortalBadgeCopy,
} from "../locales/en/portal-badge";
import { portalBadgeCopyJa } from "../locales/ja/portal-badge";
import { portalBadgeCopyZhCN } from "../locales/zh-CN/portal-badge";
import { portalBadgeCopyZhTW } from "../locales/zh-TW/portal-badge";
import { portalBadgeCopyKo } from "../locales/ko/portal-badge";
import { portalBadgeCopyDe } from "../locales/de/portal-badge";
import { portalBadgeCopyFr } from "../locales/fr/portal-badge";
import { portalBadgeCopyEs } from "../locales/es/portal-badge";
import { portalBadgeCopyPtBR } from "../locales/pt-BR/portal-badge";
import {
  clearShownDeadEndBadge,
  reflectDeadEndBadge,
  type BadgeAction,
} from "./dead-end-badge";

const PORTAL_BADGE_TEXT = "+";
const PORTAL_BADGE_COLOR = "#0972d3";
const PORTAL_BADGE_COPY: Record<Locale, PortalBadgeCopy> = {
  en: portalBadgeCopyEn,
  ja: portalBadgeCopyJa,
  "zh-CN": portalBadgeCopyZhCN,
  "zh-TW": portalBadgeCopyZhTW,
  ko: portalBadgeCopyKo,
  de: portalBadgeCopyDe,
  fr: portalBadgeCopyFr,
  es: portalBadgeCopyEs,
  "pt-BR": portalBadgeCopyPtBR,
};

const showPortalBadge = async (
  action: BadgeAction,
  tabId: number,
  current: () => boolean,
): Promise<void> => {
  try {
    const title = PORTAL_BADGE_COPY[await readSettingsLocale()].title;
    if (!current()) return;
    await action.setBadgeBackgroundColor({ tabId, color: PORTAL_BADGE_COLOR });
    if (!current()) return;
    await action.setBadgeText({ tabId, text: PORTAL_BADGE_TEXT });
    if (!current()) return;
    await action.setTitle({ tabId, title });
  } catch {
    return;
  }
};

type BadgeTab = { id?: number; url?: string };

export interface TabBadges {
  reflect(tabId: number, url: string | undefined): Promise<void>;
  clearShown(tabId: number): Promise<void>;
  reflectAll(tabs: readonly BadgeTab[]): Promise<void>;
  reflectPortalTabs(tabs: readonly BadgeTab[]): Promise<void>;
}

export const createTabBadges = (
  action: BadgeAction,
  offersPortal: (url: string) => Promise<boolean>,
): TabBadges => {
  const generations = new Map<number, number>();
  const nextGeneration = (tabId: number): number => {
    const generation = (generations.get(tabId) ?? 0) + 1;
    generations.set(tabId, generation);
    return generation;
  };
  const reflect = async (
    tabId: number,
    url: string | undefined,
  ): Promise<void> => {
    const generation = nextGeneration(tabId);
    const offered =
      url !== undefined && deadEndOf(url) === null
        ? await offersPortal(url).catch(() => false)
        : false;
    const current = (): boolean => generations.get(tabId) === generation;
    if (!current()) return;
    if (offered) await showPortalBadge(action, tabId, current);
    else await reflectDeadEndBadge(action, tabId, url);
  };
  const reflectEach = (tabs: readonly BadgeTab[]): Promise<void> =>
    Promise.all(
      tabs.map((tab) =>
        typeof tab.id === "number"
          ? reflect(tab.id, tab.url)
          : Promise.resolve(),
      ),
    ).then(() => undefined);
  return {
    reflect,
    clearShown: async (tabId) => {
      nextGeneration(tabId);
      await clearShownDeadEndBadge(action, tabId);
    },
    reflectAll: reflectEach,
    reflectPortalTabs: (tabs) =>
      reflectEach(
        tabs.filter(
          (tab) =>
            typeof tab.url === "string" && portalStartUrlOf(tab.url) !== null,
        ),
      ),
  };
};
