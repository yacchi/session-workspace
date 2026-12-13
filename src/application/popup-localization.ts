import { groupedAccountId } from "../domain/account-id";
import type { DeadEnd } from "../domain/dead-end";
import type { Locale } from "../domain/locale";
import type { PopupCopy } from "../locales/en/popup";
import { popupCopyEn } from "../locales/en/popup";
import { popupCopyJa } from "../locales/ja/popup";
import { popupCopyZhCN } from "../locales/zh-CN/popup";
import { popupCopyZhTW } from "../locales/zh-TW/popup";
import { popupCopyKo } from "../locales/ko/popup";
import { popupCopyDe } from "../locales/de/popup";
import { popupCopyFr } from "../locales/fr/popup";
import { popupCopyEs } from "../locales/es/popup";
import { popupCopyPtBR } from "../locales/pt-BR/popup";

const POPUP_COPY: Record<Locale, PopupCopy> = {
  en: popupCopyEn,
  ja: popupCopyJa,
  "zh-CN": popupCopyZhCN,
  "zh-TW": popupCopyZhTW,
  ko: popupCopyKo,
  de: popupCopyDe,
  fr: popupCopyFr,
  es: popupCopyEs,
  "pt-BR": popupCopyPtBR,
};

export const popupCopy = (locale: Locale): PopupCopy => POPUP_COPY[locale];

export const deadEndNotice = (locale: Locale, deadEnd: DeadEnd) => ({
  choose: popupCopy(locale).deadEndChooseRole,
  account:
    deadEnd.accountId === null ? null : groupedAccountId(deadEnd.accountId),
  path: new URL(deadEnd.destination).pathname,
});
