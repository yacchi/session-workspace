import type { Locale } from "../domain/locale";
import {
  ChromeStoragePendingUpdateRepository,
  watchPendingUpdate,
} from "../infrastructure/pending-update-repository";
import {
  updateNoticeCopyEn,
  type UpdateNoticeCopy,
} from "../locales/en/update-notice";
import { updateNoticeCopyJa } from "../locales/ja/update-notice";
import { updateNoticeCopyZhCN } from "../locales/zh-CN/update-notice";
import { updateNoticeCopyZhTW } from "../locales/zh-TW/update-notice";
import { updateNoticeCopyKo } from "../locales/ko/update-notice";
import { updateNoticeCopyDe } from "../locales/de/update-notice";
import { updateNoticeCopyFr } from "../locales/fr/update-notice";
import { updateNoticeCopyEs } from "../locales/es/update-notice";
import { updateNoticeCopyPtBR } from "../locales/pt-BR/update-notice";

const UPDATE_NOTICE_COPY: Record<Locale, UpdateNoticeCopy> = {
  en: updateNoticeCopyEn,
  ja: updateNoticeCopyJa,
  "zh-CN": updateNoticeCopyZhCN,
  "zh-TW": updateNoticeCopyZhTW,
  ko: updateNoticeCopyKo,
  de: updateNoticeCopyDe,
  fr: updateNoticeCopyFr,
  es: updateNoticeCopyEs,
  "pt-BR": updateNoticeCopyPtBR,
};

export const updateNoticeCopy = (locale: Locale): UpdateNoticeCopy =>
  UPDATE_NOTICE_COPY[locale];

const PAGES_WITH_WORK = ["/options.html", "/setup.html"];

const bringForward = async (
  page: chrome.runtime.ExtensionContext,
): Promise<void> => {
  await chrome.tabs.update(page.tabId, { active: true });
  await chrome.windows.update(page.windowId, { focused: true });
};

export const applyPendingUpdate = async (): Promise<void> => {
  let page: chrome.runtime.ExtensionContext | undefined;
  try {
    const contexts = await chrome.runtime.getContexts({
      contextTypes: ["TAB"],
    });
    page = contexts.find(
      (context) =>
        context.documentUrl !== undefined &&
        PAGES_WITH_WORK.includes(new URL(context.documentUrl).pathname),
    );
  } catch {
    await chrome.runtime.openOptionsPage();
    return;
  }
  if (page === undefined) {
    chrome.runtime.reload();
    return;
  }
  await bringForward(page).catch(() => undefined);
};

type Outcome = "upToDate" | "downloading" | "throttled" | "failed";

export interface UpdateNoticeSection {
  readonly element: HTMLElement;
  load(): Promise<void>;
  render(): void;
}

export const createUpdateNoticeSection = (options: {
  document: Document;
  locale: () => Locale;
}): UpdateNoticeSection => {
  const { document } = options;
  const element = document.createElement("div");
  element.className = "update-notice";
  const readyLine = document.createElement("p");
  const saveLine = document.createElement("p");
  const resultLine = document.createElement("p");
  resultLine.setAttribute("role", "status");
  const button = document.createElement("button");
  button.type = "button";
  element.append(readyLine, saveLine, resultLine, button);

  let pending: string | null = null;
  let outcome: Outcome | null = null;
  let checking = false;
  let watched = false;

  const render = (): void => {
    const text = updateNoticeCopy(options.locale());
    readyLine.hidden = pending === null;
    readyLine.textContent = pending === null ? "" : text.ready(pending);
    saveLine.hidden = pending === null;
    saveLine.textContent = text.saveFirst;
    const result = pending === null ? outcome : null;
    resultLine.hidden = result === null;
    resultLine.textContent = result === null ? "" : text[result];
    button.textContent = pending === null ? text.check : text.update;
    button.disabled = checking && pending === null;
  };

  const check = async (): Promise<void> => {
    checking = true;
    render();
    try {
      const result = await chrome.runtime.requestUpdateCheck();
      outcome =
        result.status === "no_update"
          ? "upToDate"
          : result.status === "update_available"
            ? "downloading"
            : "throttled";
    } catch {
      outcome = "failed";
    }
    checking = false;
    render();
  };

  const apply = (version: string | null): void => {
    pending = version;
    render();
  };

  button.addEventListener("click", () => {
    if (pending !== null) {
      chrome.runtime.reload();
      return;
    }
    void check();
  });

  watchPendingUpdate((version) => {
    watched = true;
    apply(version);
  });
  render();

  return {
    element,
    load: async () => {
      const version = await new ChromeStoragePendingUpdateRepository().read();
      if (!watched) apply(version);
    },
    render,
  };
};
