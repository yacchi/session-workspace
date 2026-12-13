import { guard } from "../report-failure";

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

const offerCopy = (locale: "en" | "ja", profileName: string) =>
  locale === "ja"
    ? {
        line: `${profileName} のセッションが期限切れです。`,
        action: "このロールで再開",
      }
    : {
        line: `The ${profileName} session has expired.`,
        action: "Resume this role",
      };

const sourceLapsedCopy = (
  locale: "en" | "ja",
  sourceProfileName: string | null,
): string => {
  if (sourceProfileName === null) {
    return locale === "ja"
      ? "手前のセッションも切れています。popup から開き直してください。"
      : "The session before it has also expired. Reopen it from the popup.";
  }
  return locale === "ja"
    ? `手前の ${sourceProfileName} も切れています。popup から ${sourceProfileName} を開き直してください。`
    : `The session before it, ${sourceProfileName}, has also expired. Reopen ${sourceProfileName} from the popup.`;
};

const outcomeCopy = (locale: "en" | "ja") =>
  locale === "ja"
    ? {
        pressed: "再開しています…",
        resumed: "再開しました。この画面は古いままです。",
        reload: "再読み込み",
        reloading: "再読み込みしています…",
        underWay: "再開の手続きを続けています。",
        awaitingSignIn:
          "Identity Center へのサインインが必要です。承認の画面を開きました。承認すると、このロールで再開します。",
        failed: "再開できませんでした。",
        retry: "もう一度試す",
        usePopup:
          "再開できませんでした。拡張機能のポップアップから操作してください。",
      }
    : {
        pressed: "Resuming…",
        resumed: "Resumed. This page is still showing the old session.",
        reload: "Reload this page",
        reloading: "Reloading…",
        underWay: "The resume is still going.",
        awaitingSignIn:
          "A sign-in to Identity Center is needed. An approval window has opened; approve it to resume this role.",
        failed: "Could not resume.",
        retry: "Try again",
        usePopup: "Could not resume. Use the extension's popup instead.",
      };

const staleCopy = (locale: "en" | "ja") =>
  locale === "ja"
    ? "拡張機能が更新されました。拡張機能のポップアップから再開してください。"
    : "The extension was updated. Resume from the extension's popup.";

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
  locale: "en" | "ja",
  onResume: (() => void) | null,
): void => {
  const offer = offerCopy(locale, profileName);
  render(
    document,
    offer.line,
    onResume === null
      ? null
      : {
          label: offer.action,
          pressed: outcomeCopy(locale).pressed,
          onPress: onResume,
        },
  );
};

export const showSourceLapsedNotice = (
  document: ResumePromptDocument,
  sourceProfileName: string | null,
  locale: "en" | "ja",
): void => {
  render(document, sourceLapsedCopy(locale, sourceProfileName), null);
};

export const showResumeResumed = (
  document: ResumePromptDocument,
  locale: "en" | "ja",
  onReload: () => void,
): void => {
  const text = outcomeCopy(locale);
  replaceStanding(document, text.resumed, {
    label: text.reload,
    pressed: text.reloading,
    onPress: onReload,
  });
};

export const showResumeUnderWay = (
  document: ResumePromptDocument,
  locale: "en" | "ja",
): void => {
  replaceStanding(document, outcomeCopy(locale).underWay, null);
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
  locale: "en" | "ja",
  pressed: { remove(): void } | null,
): void => {
  renderOverPressed(document, outcomeCopy(locale).reloading, pressed, true);
};

export const showResumeAwaitingSignIn = (
  document: ResumePromptDocument,
  locale: "en" | "ja",
  pressed: { remove(): void } | null,
): void => {
  renderOverPressed(document, outcomeCopy(locale).awaitingSignIn, pressed);
};

export const showResumeFailed = (
  document: ResumePromptDocument,
  locale: "en" | "ja",
  onRetry: (() => void) | null,
): void => {
  const text = outcomeCopy(locale);
  replaceStanding(
    document,
    onRetry === null ? text.usePopup : text.failed,
    onRetry === null
      ? null
      : { label: text.retry, pressed: text.pressed, onPress: onRetry },
  );
};

export const showResumeStale = (
  document: ResumePromptDocument,
  locale: "en" | "ja",
): void => {
  replaceStanding(document, staleCopy(locale), null);
};

export const takeOverResumePress = (
  document: ResumePromptDocument,
  locale: "en" | "ja",
): boolean => {
  const standing = standingResumePrompt(document);
  if (standing === null || standing === lastDrawn) return false;
  render(document, outcomeCopy(locale).pressed, null, true);
  return true;
};

export const removeResumePrompt = (document: ResumePromptDocument): void => {
  try {
    document.getElementById(ELEMENT_ID)?.remove();
  } catch {
    return;
  }
};
