import { guard } from "../report-failure";
import type { Locale } from "../../domain/locale";
import {
  resumePromptCopyEn,
  type ResumePromptCopy,
} from "../../locales/en/resume-prompt";
import { resumePromptCopyJa } from "../../locales/ja/resume-prompt";
import { resumePromptCopyZhCN } from "../../locales/zh-CN/resume-prompt";
import { resumePromptCopyZhTW } from "../../locales/zh-TW/resume-prompt";
import { resumePromptCopyKo } from "../../locales/ko/resume-prompt";
import { resumePromptCopyDe } from "../../locales/de/resume-prompt";
import { resumePromptCopyFr } from "../../locales/fr/resume-prompt";
import { resumePromptCopyEs } from "../../locales/es/resume-prompt";
import { resumePromptCopyPtBR } from "../../locales/pt-BR/resume-prompt";

const ELEMENT_ID = "arw-resume-prompt";
const STYLE_ID = "arw-resume-prompt-style";
const SPINNER_CLASS = "arw-resume-spinner";
const SPINNER_CSS = [
  "display:inline-block",
  "flex:none",
  "box-sizing:border-box",
  "width:14px",
  "height:14px",
  "border:2px solid rgba(255,255,255,.35)",
  "border-top-color:#ff9900",
  "border-radius:50%",
].join(";");
const SPINNER_HIDDEN_CSS = "display:none";
const SPINNER_STYLE = [
  "@keyframes arw-resume-spin{to{transform:rotate(360deg)}}",
  `#${ELEMENT_ID} .${SPINNER_CLASS}{animation:arw-resume-spin .9s linear infinite}`,
  `@media (prefers-reduced-motion:reduce){#${ELEMENT_ID} .${SPINNER_CLASS}{animation:none}}`,
].join("");

let lastDrawn: unknown = null;

export interface ResumePromptDocument {
  getElementById(id: string): { remove(): void } | null;
  createElement(tag: string): ResumePromptElement;
  body: { append(node: unknown): void } | null;
  documentElement: { append(node: unknown): void };
}
export interface ResumePromptElement {
  id: string;
  type?: string;
  disabled?: boolean;
  textContent: string | null;
  style: { cssText: string };
  remove(): void;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: () => void): void;
  append(node: unknown): void;
}

const RESUME_PROMPT_COPY: Record<Locale, ResumePromptCopy> = {
  en: resumePromptCopyEn,
  ja: resumePromptCopyJa,
  "zh-CN": resumePromptCopyZhCN,
  "zh-TW": resumePromptCopyZhTW,
  ko: resumePromptCopyKo,
  de: resumePromptCopyDe,
  fr: resumePromptCopyFr,
  es: resumePromptCopyEs,
  "pt-BR": resumePromptCopyPtBR,
};

interface ResumeAction {
  label: string;
  pressed: string;
  onPress: () => void;
}

const ensureSpinnerStyle = (document: ResumePromptDocument): void => {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement("style");
  style.id = STYLE_ID;
  style.textContent = SPINNER_STYLE;
  document.documentElement.append(style);
};

const render = (
  document: ResumePromptDocument,
  line: string,
  action: ResumeAction | null,
  busy = false,
): void => {
  try {
    document.getElementById(ELEMENT_ID)?.remove();
    const host = document.createElement("div");
    host.id = ELEMENT_ID;
    host.setAttribute("role", "alert");
    if (busy) {
      host.setAttribute("aria-busy", "true");
      ensureSpinnerStyle(document);
    }
    host.style.cssText = [
      "position:fixed",
      "z-index:2147483647",
      "bottom:16px",
      "inset-inline-end:16px",
      "max-width:min(360px,calc(100vw - 32px))",
      "padding:12px 14px",
      "border-radius:6px",
      "background:#232f3e",
      "color:#fff",
      "font:13px/1.45 system-ui,sans-serif",
      "box-shadow:0 2px 8px rgba(0,0,0,.35)",
      "display:flex",
      "gap:10px",
      "align-items:center",
    ].join(";");

    const sentence = document.createElement("span");
    sentence.textContent = line;
    host.append(sentence);
    const spinner = document.createElement("span");
    spinner.setAttribute("class", SPINNER_CLASS);
    spinner.style.cssText = busy ? SPINNER_CSS : SPINNER_HIDDEN_CSS;
    host.append(spinner);

    if (action === null) {
      (document.body ?? document.documentElement).append(host);
      lastDrawn = host;
      return;
    }
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = action.label;
    button.style.cssText = [
      "flex:none",
      "padding:6px 10px",
      "border:0",
      "border-radius:4px",
      "background:#ff9900",
      "color:#111",
      "font:600 13px/1 system-ui,sans-serif",
      "cursor:pointer",
    ].join(";");
    button.addEventListener("click", () => {
      if (button.disabled === true) return;
      button.disabled = true;
      button.style.cssText += ";opacity:.6;cursor:default";
      sentence.textContent = action.pressed;
      host.setAttribute("aria-busy", "true");
      spinner.style.cssText = SPINNER_CSS;
      ensureSpinnerStyle(document);
      guard("console-resume-press", action.onPress);
    });
    host.append(button);

    (document.body ?? document.documentElement).append(host);
    lastDrawn = host;
  } catch {
    return;
  }
};

export const standingResumePrompt = (
  document: ResumePromptDocument,
): { remove(): void } | null => {
  try {
    return document.getElementById(ELEMENT_ID);
  } catch {
    return null;
  }
};

const replaceStanding = (
  document: ResumePromptDocument,
  line: string,
  action: ResumeAction | null,
): void => {
  try {
    if (!document.getElementById(ELEMENT_ID)) return;
  } catch {
    return;
  }
  render(document, line, action);
};

export const showResumePrompt = (
  document: ResumePromptDocument,
  profileName: string,
  locale: Locale,
  onResume: (() => void) | null,
): void => {
  const copy = RESUME_PROMPT_COPY[locale];
  render(
    document,
    copy.offerLine(profileName),
    onResume === null
      ? null
      : {
          label: copy.offerAction,
          pressed: copy.pressed,
          onPress: onResume,
        },
  );
};

export const showSourceLapsedNotice = (
  document: ResumePromptDocument,
  sourceProfileName: string | null,
  locale: Locale,
): void => {
  const copy = RESUME_PROMPT_COPY[locale];
  render(
    document,
    sourceProfileName === null
      ? copy.sourceLapsed
      : copy.sourceLapsedNamed(sourceProfileName),
    null,
  );
};

export const showResumeResumed = (
  document: ResumePromptDocument,
  locale: Locale,
  onReload: () => void,
): void => {
  const copy = RESUME_PROMPT_COPY[locale];
  replaceStanding(document, copy.resumed, {
    label: copy.reload,
    pressed: copy.reloading,
    onPress: onReload,
  });
};

export const showResumeUnderWay = (
  document: ResumePromptDocument,
  locale: Locale,
): void => {
  replaceStanding(document, RESUME_PROMPT_COPY[locale].underWay, null);
};

const renderOverPressed = (
  document: ResumePromptDocument,
  line: string,
  pressed: { remove(): void } | null,
  busy = false,
): void => {
  if (pressed === null) return;
  if (standingResumePrompt(document) !== pressed) return;
  render(document, line, null, busy);
};

export const showResumeReloading = (
  document: ResumePromptDocument,
  locale: Locale,
  pressed: { remove(): void } | null,
): void => {
  renderOverPressed(
    document,
    RESUME_PROMPT_COPY[locale].reloading,
    pressed,
    true,
  );
};

export const showResumeAwaitingSignIn = (
  document: ResumePromptDocument,
  locale: Locale,
  pressed: { remove(): void } | null,
): void => {
  renderOverPressed(
    document,
    RESUME_PROMPT_COPY[locale].awaitingSignIn,
    pressed,
  );
};

export const showResumeFailed = (
  document: ResumePromptDocument,
  locale: Locale,
  onRetry: (() => void) | null,
): void => {
  const copy = RESUME_PROMPT_COPY[locale];
  replaceStanding(
    document,
    onRetry === null ? copy.usePopup : copy.failed,
    onRetry === null
      ? null
      : { label: copy.retry, pressed: copy.pressed, onPress: onRetry },
  );
};

export const showResumeStale = (
  document: ResumePromptDocument,
  locale: Locale,
): void => {
  replaceStanding(document, RESUME_PROMPT_COPY[locale].stale, null);
};

export const takeOverResumePress = (
  document: ResumePromptDocument,
  locale: Locale,
): boolean => {
  const standing = standingResumePrompt(document);
  if (standing === null || standing === lastDrawn) return false;
  render(document, RESUME_PROMPT_COPY[locale].pressed, null, true);
  return true;
};

export const removeResumePrompt = (document: ResumePromptDocument): void => {
  try {
    document.getElementById(ELEMENT_ID)?.remove();
  } catch {
    return;
  }
};
