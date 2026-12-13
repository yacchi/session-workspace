import { popupCopy } from "./popup-localization";
import type { LifecycleLocale } from "./lifecycle-view-controller";
import type { TagRule } from "../domain/ui-settings";
import {
  DEFAULT_PROFILE_ORDER,
  PROFILE_ORDERS,
  validateProfileOrder,
  type ProfileOrder,
} from "../domain/profile-order";

export interface ProfileFilterBarDeps {
  document: Document;
  locale: () => LifecycleLocale;
  onQuery: (query: string) => void;
  onOrder: (order: ProfileOrder) => void;
  onNavigate?: (key: "up" | "down" | "enter") => boolean;
}

export interface ProfileFilterBar {
  element: HTMLElement;
  applyLocale(): void;
  setOrder(order: ProfileOrder): void;
  focus(): void;
  setActiveRow(rowId: string | null): void;
}

export const createProfileFilterBar = (
  deps: ProfileFilterBarDeps,
): ProfileFilterBar => {
  const { document } = deps;
  const copy = () => popupCopy(deps.locale());

  const element = document.createElement("div");
  element.className = "popup-filter";

  const searchLabel = document.createElement("label");
  searchLabel.htmlFor = "search";
  searchLabel.className = "visually-hidden";
  element.append(searchLabel);
  const search = document.createElement("input");
  search.id = "search";
  search.type = "search";
  search.autocomplete = "off";
  search.setAttribute("role", "combobox");
  search.setAttribute("aria-expanded", "true");
  search.setAttribute("aria-controls", "profiles");
  search.addEventListener("keydown", (event: KeyboardEvent) => {
    if (event.isComposing) return;
    const key =
      event.key === "ArrowDown"
        ? ("down" as const)
        : event.key === "ArrowUp"
          ? ("up" as const)
          : event.key === "Enter"
            ? ("enter" as const)
            : null;
    if (key === null) return;
    if (deps.onNavigate?.(key)) event.preventDefault();
  });
  element.append(search);

  const orderLabel = document.createElement("label");
  orderLabel.htmlFor = "profile-order";
  orderLabel.className = "profile-order-label visually-hidden";
  const orderCaption = document.createElement("span");
  orderLabel.append(orderCaption);
  const orderSelect = document.createElement("select");
  orderSelect.id = "profile-order";
  orderSelect.className = "popup-order";
  for (const value of PROFILE_ORDERS) orderSelect.append(new Option("", value));
  element.append(orderLabel, orderSelect);

  search.addEventListener("input", () => {
    deps.onQuery(search.value);
  });
  orderSelect.addEventListener("change", () => {
    if (!validateProfileOrder(orderSelect.value)) return;
    deps.onOrder(orderSelect.value);
  });

  const applyLocale = (): void => {
    const text = copy();
    searchLabel.textContent = text.searchProfiles;
    search.placeholder = text.searchPlaceholder;
    orderCaption.textContent = text.profileOrderLabel;
    for (const option of Array.from(orderSelect.options))
      option.textContent = text.profileOrderNames[option.value] ?? option.value;
  };
  applyLocale();

  return {
    element,
    applyLocale,
    setOrder(order) {
      orderSelect.value = validateProfileOrder(order)
        ? order
        : DEFAULT_PROFILE_ORDER;
    },
    setActiveRow(rowId) {
      if (rowId === null) search.removeAttribute("aria-activedescendant");
      else search.setAttribute("aria-activedescendant", rowId);
    },
    focus() {
      search.focus();
    },
  };
};

export interface ProfileTagFilterDeps {
  document: Document;
  locale: () => LifecycleLocale;
  onSelect: (tag: string | null) => void;
}

export interface ProfileTagFilter {
  element: HTMLElement;
  applyLocale(): void;
  setRules(rules: readonly TagRule[]): void;
  setSelected(tag: string | null): void;
}

export const createProfileTagFilter = (
  deps: ProfileTagFilterDeps,
): ProfileTagFilter => {
  const { document } = deps;
  const copy = () => popupCopy(deps.locale());

  const element = document.createElement("section");
  element.className = "popup-tags";
  element.hidden = true;
  element.setAttribute("role", "group");
  element.setAttribute("aria-labelledby", "popup-tags-title");
  const title = document.createElement("p");
  title.id = "popup-tags-title";
  title.className = "popup-tags-title";
  const list = document.createElement("div");
  list.className = "popup-tags-list";
  element.append(title, list);

  let selected: string | null = null;
  let chips: HTMLButtonElement[] = [];

  const paint = (): void => {
    for (const chip of chips)
      chip.setAttribute("aria-pressed", String(chip.dataset.tag === selected));
  };

  const applyLocale = (): void => {
    title.textContent = copy().tagFilterLabel;
  };
  applyLocale();

  return {
    element,
    applyLocale,
    setRules(rules) {
      chips = rules.map((rule) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "popup-tag";
        chip.dataset.tag = rule.tag;
        chip.textContent = rule.tag;
        chip.addEventListener("click", () => {
          deps.onSelect(selected === rule.tag ? null : rule.tag);
        });
        return chip;
      });
      list.replaceChildren(...chips);
      element.hidden = chips.length === 0;
      paint();
    },
    setSelected(tag) {
      selected = tag;
      paint();
    },
  };
};
