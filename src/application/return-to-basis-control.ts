import { popupCopy } from "./popup-localization";
import type { LifecycleLocale } from "./lifecycle-view-controller";

export interface ReturnToBasisControlDeps {
  document: Document;
  locale: () => LifecycleLocale;
  returnToBasis: () => Promise<{ ok: true } | { ok: false; code: string }>;
}

export interface ReturnToBasisControl {
  element: HTMLElement;
  render(available: boolean): void;
  applyLocale(): void;
}

export const createReturnToBasisControl = (
  deps: ReturnToBasisControlDeps,
): ReturnToBasisControl => {
  const { document } = deps;
  const copy = () => popupCopy(deps.locale());
  const host = document.createElement("div");
  host.className = "popup-return-to-basis-host";
  host.hidden = true;

  const render = (available: boolean): void => {
    host.replaceChildren();
    host.hidden = !available;
    if (!available) return;
    const text = copy();
    const back = document.createElement("button");
    back.type = "button";
    back.id = "popup-return-to-basis";
    back.className = "popup-return-to-basis";
    back.textContent = text.returnToBasis;
    back.title = text.returnToBasisHelp;
    back.addEventListener("click", () => void run(back));
    host.append(back);
  };

  async function run(button: HTMLButtonElement): Promise<void> {
    const text = copy();
    button.disabled = true;
    const response = await deps.returnToBasis().catch(() => null);
    if (response?.ok) return;
    const failure = document.createElement("p");
    failure.className = "popup-return-to-basis-failure";
    failure.setAttribute("role", "alert");
    failure.textContent = text.returnToBasisFailure;
    host.replaceChildren(failure, button);
    button.disabled = false;
  }

  return {
    element: host,
    render,
    applyLocale: () => {
      if (!host.hidden) render(true);
    },
  };
};
