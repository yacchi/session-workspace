import { isLocale, type Locale } from "../../domain/locale";
import { consoleSessionKey } from "../../domain/session";
import {
  standingResumePrompt,
  type ResumePromptDocument,
} from "./resume-prompt";

const EVENT = "arw-resume-handoff";
const SLOT = "data-arw-handoff-slot";
const LOCALE = "data-arw-handoff-locale";
const TAKEN = "data-arw-handoff-taken";

export interface HandoffDocument {
  documentElement: {
    getAttribute(name: string): string | null;
    setAttribute(name: string, value: string): void;
    removeAttribute(name: string): void;
  };
  addEventListener(
    type: string,
    listener: (event: {
      isTrusted: boolean;
      composedPath(): unknown[];
    }) => void,
    capture?: boolean,
  ): void;
  dispatchEvent(event: Event): boolean;
}

const clear = (document: HandoffDocument): void => {
  for (const name of [SLOT, LOCALE, TAKEN])
    document.documentElement.removeAttribute(name);
};

const clearQuietly = (document: HandoffDocument): void => {
  try {
    clear(document);
  } catch {
    return;
  }
};

export const handOffPress = (
  document: HandoffDocument,
  slotKey: string,
  locale: Locale,
): boolean => {
  try {
    clear(document);
    document.documentElement.setAttribute(SLOT, slotKey);
    document.documentElement.setAttribute(LOCALE, locale);
    document.dispatchEvent(new Event(EVENT));
    return document.documentElement.getAttribute(TAKEN) === "1";
  } catch {
    return false;
  } finally {
    clearQuietly(document);
  }
};

export const listenForResumeHandoff = (
  document: HandoffDocument &
    ResumePromptDocument & { location: { href: string } },
  contextAlive: () => boolean,
  take: (locale: Locale) => boolean,
): void => {
  let armed = false;
  document.addEventListener(
    "click",
    (event) => {
      if (event.isTrusted !== true) return;
      const standing = standingResumePrompt(document);
      if (standing === null) return;
      if (!event.composedPath().includes(standing)) return;
      armed = true;
      setTimeout(() => {
        armed = false;
      }, 0);
    },
    true,
  );
  document.addEventListener(EVENT, () => {
    if (!armed) return;
    const root = document.documentElement;
    if (root.getAttribute(TAKEN) !== null) return;
    const slot = root.getAttribute(SLOT);
    const locale = root.getAttribute(LOCALE);
    if (typeof slot !== "string") return;
    if (!isLocale(locale)) return;
    if (slot !== consoleSessionKey(document.location.href)) return;
    if (!contextAlive()) return;
    if (!take(locale)) return;
    armed = false;
    root.setAttribute(TAKEN, "1");
    root.removeAttribute(SLOT);
    root.removeAttribute(LOCALE);
  });
};
