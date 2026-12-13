import { popupCopy } from "./popup-localization";
import type { LifecycleLocale } from "./lifecycle-view-controller";
import { consoleUrlWithoutSlot } from "../domain/session";

export interface ShareConsoleUrlDeps {
  document: Document;
  locale: () => LifecycleLocale;
  readActiveTabUrl: () => Promise<string | null>;
  writeClipboard: (text: string) => Promise<void>;
}

export interface ShareConsoleUrlControl {
  element: HTMLElement;
  applyLocale(): void;
  refresh(): Promise<void>;
}

export const createShareConsoleUrlControl = (
  deps: ShareConsoleUrlDeps,
): ShareConsoleUrlControl => {
  const { document } = deps;
  const copy = () => popupCopy(deps.locale());

  const element = document.createElement("div");
  element.className = "popup-share-url";
  element.hidden = true;
  const button = document.createElement("button");
  button.type = "button";
  button.id = "popup-share-console-url";
  const status = document.createElement("p");
  status.setAttribute("role", "status");
  element.append(status, button);

  let shareable: string | null = null;

  const applyLocale = (): void => {
    button.textContent = copy().shareConsoleUrl;
  };
  applyLocale();

  button.addEventListener("click", () => {
    void (async () => {
      if (!shareable) return;
      const text = copy();
      button.disabled = true;
      try {
        await deps.writeClipboard(shareable);
        status.textContent = text.shareConsoleUrlCopied;
        status.setAttribute("role", "status");
      } catch {
        status.textContent = text.shareConsoleUrlFailure(shareable);
        status.setAttribute("role", "alert");
      } finally {
        button.disabled = false;
      }
    })();
  });

  return {
    element,
    applyLocale,
    async refresh() {
      const url = await deps.readActiveTabUrl().catch(() => null);
      shareable = url === null ? null : consoleUrlWithoutSlot(url);
      element.hidden = shareable === null;
      status.textContent = "";
      status.setAttribute("role", "status");
    },
  };
};
