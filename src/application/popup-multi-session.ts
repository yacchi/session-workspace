import type { Locale } from "../domain/locale";
import type { SessionResponse } from "../shared/messages";
import { popupCopy } from "./popup-localization";

export interface PopupMultiSession {
  readonly element: HTMLElement;
  show(off: boolean): void;
  render(): void;
}

export const createPopupMultiSession = (options: {
  document: Document;
  locale: () => Locale;
  enable: () => Promise<SessionResponse>;
}): PopupMultiSession => {
  const element = options.document.createElement("p");
  element.id = "popup-multi-session";
  element.className = "popup-status-line problem";
  element.setAttribute("role", "status");
  const label = options.document.createElement("span");
  const button = options.document.createElement("button");
  button.type = "button";
  button.className = "popup-status-update";
  element.append(label, button);
  let off = false;
  let failed = false;

  const render = (): void => {
    const copy = popupCopy(options.locale());
    label.textContent = failed
      ? copy.nativeEnableFallback
      : copy.multiSessionOff;
    button.textContent = copy.turnOn;
    element.hidden = !off;
  };
  const press = async (): Promise<void> => {
    button.disabled = true;
    const response = await options.enable().catch(() => null);
    off = !(response?.ok === true && response.multiSessionOff === false);
    failed = off;
    button.disabled = false;
    render();
  };
  button.addEventListener("click", () => void press());
  render();

  return {
    element,
    render,
    show: (next) => {
      off = next;
      failed = false;
      render();
    },
  };
};
