import type { Locale } from "../domain/locale";
import { guideCopyEn, type GuideCopy } from "../locales/en/guide";
import { guideCopyJa } from "../locales/ja/guide";
import { guideCopyZhCN } from "../locales/zh-CN/guide";
import { guideCopyZhTW } from "../locales/zh-TW/guide";
import { guideCopyKo } from "../locales/ko/guide";
import { guideCopyDe } from "../locales/de/guide";
import { guideCopyFr } from "../locales/fr/guide";
import { guideCopyEs } from "../locales/es/guide";
import { guideCopyPtBR } from "../locales/pt-BR/guide";

export const GUIDE_BASE_URL = "https://yacchi.github.io/session-workspace";
export const REPORT_PROBLEM_URL =
  "https://session-workspace.dmgw.net/report.html";

export type GuideTarget =
  | "providers"
  | "providers#identity-center"
  | "providers#native-local-service"
  | "providers#aws-projects-builder-id"
  | "customize#tag-rules"
  | "customize#script"
  | "customize#effective-configuration"
  | "ai#what-is-sent"
  | "admin#member-view"
  | "help#stays-on-loading"
  | "help#report-problem"
  | "privacy"
  | "settings#sync"
  | "settings#same-account"
  | "settings#console"
  | "settings#appearance";

const GUIDE_LANGUAGE_PATH: Readonly<Record<Locale, string>> = {
  en: "",
  ja: "ja/",
  "zh-CN": "zh-CN/",
  "zh-TW": "zh-TW/",
  ko: "ko/",
  de: "de/",
  fr: "fr/",
  es: "es/",
  "pt-BR": "pt-BR/",
};

const GUIDE_COPY: Readonly<Record<Locale, GuideCopy>> = {
  en: guideCopyEn,
  ja: guideCopyJa,
  "zh-CN": guideCopyZhCN,
  "zh-TW": guideCopyZhTW,
  ko: guideCopyKo,
  de: guideCopyDe,
  fr: guideCopyFr,
  es: guideCopyEs,
  "pt-BR": guideCopyPtBR,
};

export const guideUrl = (locale: Locale, target: GuideTarget): string => {
  const [page, anchor] = target.split("#");
  const fragment = anchor === undefined ? "" : `#${anchor}`;
  return `${GUIDE_BASE_URL}/${GUIDE_LANGUAGE_PATH[locale]}${page}.html${fragment}`;
};

export interface GuideLink {
  readonly element: HTMLAnchorElement;
  setLocale(locale: Locale): void;
  setTarget(target: GuideTarget): void;
}

export const createGuideLink = (
  locale: Locale,
  target: GuideTarget,
): GuideLink => {
  let currentLocale = locale;
  let currentTarget = target;
  const element = document.createElement("a");
  element.className = "guide-link";
  element.target = "_blank";
  element.rel = "noopener noreferrer";
  const paint = (): void => {
    element.href = guideUrl(currentLocale, currentTarget);
    element.textContent = GUIDE_COPY[currentLocale].learnMore;
  };
  paint();
  return {
    element,
    setLocale: (next) => {
      currentLocale = next;
      paint();
    },
    setTarget: (next) => {
      currentTarget = next;
      paint();
    },
  };
};
