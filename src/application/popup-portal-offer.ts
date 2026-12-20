import type { Locale } from "../domain/locale";
import {
  portalOfferLink,
  type PortalOffer,
} from "../domain/portal-tab-session";
import { popupCopy } from "./popup-localization";

export interface PopupPortalOffer {
  readonly element: HTMLButtonElement;
  load(): Promise<void>;
  render(): void;
}

export const createPopupPortalOffer = (options: {
  document: Document;
  locale: () => Locale;
  offer: () => Promise<PortalOffer | null>;
  open: (path: string) => void;
}): PopupPortalOffer => {
  const element = options.document.createElement("button");
  element.type = "button";
  element.id = "popup-portal-offer";
  element.className = "popup-portal-offer";
  let offered: PortalOffer | null = null;

  const render = (): void => {
    const text = popupCopy(options.locale()).portalOfferAdd;
    element.textContent = text;
    element.title = text;
    element.hidden = offered === null;
  };
  element.addEventListener("click", () => {
    if (offered !== null) options.open(portalOfferLink(offered.startUrl));
  });
  render();

  return {
    element,
    render,
    load: async () => {
      offered = await options.offer().catch(() => null);
      render();
    },
  };
};
