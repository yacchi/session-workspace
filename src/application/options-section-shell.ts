import {
  DEFAULT_OPTIONS_SECTION,
  OPTIONS_SECTION_IDS,
  type OptionsSectionId,
} from "../domain/options-section";

export interface OptionsSectionLabels {
  menu: string;
  sections: Record<OptionsSectionId, string>;
  proposalMark: string;
}

export interface OptionsSectionShell {
  element: HTMLDivElement;
  side: HTMLDivElement;
  menu: HTMLDivElement;
  panelOf(section: OptionsSectionId): HTMLElement;
  tabOf(section: OptionsSectionId): HTMLButtonElement;
  select(section: OptionsSectionId, options?: { focus?: boolean }): void;
  selected(): OptionsSectionId;
  setLabels(labels: OptionsSectionLabels): void;
  setMark(section: OptionsSectionId, on: boolean): void;
  setAvailable(section: OptionsSectionId, available: boolean): void;
}

const tabId = (section: OptionsSectionId): string => `options-tab-${section}`;
const panelId = (section: OptionsSectionId): string =>
  `options-panel-${section}`;

export const createOptionsSectionShell = (options: {
  labels: OptionsSectionLabels;
  onSelect?: (section: OptionsSectionId) => void;
}): OptionsSectionShell => {
  let labels = options.labels;
  let current: OptionsSectionId = DEFAULT_OPTIONS_SECTION;
  const marked = new Set<OptionsSectionId>();
  const unavailable = new Set<OptionsSectionId>();
  const availableSections = (): OptionsSectionId[] =>
    OPTIONS_SECTION_IDS.filter((section) => !unavailable.has(section));

  const element = document.createElement("div");
  element.className = "options-body";

  const side = document.createElement("div");
  side.className = "options-side";

  const menu = document.createElement("div");
  menu.id = "options-menu";
  menu.className = "options-menu";
  menu.setAttribute("role", "tablist");
  menu.setAttribute("aria-orientation", "vertical");
  menu.setAttribute("aria-label", labels.menu);

  const content = document.createElement("div");
  content.id = "options-content";
  content.className = "options-content";

  const tabs = new Map<OptionsSectionId, HTMLButtonElement>();
  const panels = new Map<OptionsSectionId, HTMLElement>();

  const paintTab = (section: OptionsSectionId): void => {
    const tab = tabs.get(section);
    if (!tab) return;
    const text = labels.sections[section];
    if (!marked.has(section)) {
      tab.replaceChildren();
      tab.textContent = text;
      tab.removeAttribute("aria-label");
      return;
    }
    const label = document.createElement("span");
    label.className = "options-menu-label";
    label.textContent = text;
    const mark = document.createElement("span");
    mark.className = "options-menu-mark";
    mark.setAttribute("aria-hidden", "true");
    tab.replaceChildren(label, mark);
    tab.setAttribute("aria-label", `${text}: ${labels.proposalMark}`);
  };

  const applySelection = (focus: boolean): void => {
    for (const section of OPTIONS_SECTION_IDS) {
      const tab = tabs.get(section);
      const panel = panels.get(section);
      if (!tab || !panel) continue;
      const active = section === current;
      tab.setAttribute("aria-selected", active ? "true" : "false");
      tab.setAttribute("tabindex", active ? "0" : "-1");
      panel.hidden = !active;
    }
    if (focus) tabs.get(current)?.focus();
  };

  const select = (
    section: OptionsSectionId,
    selectOptions?: { focus?: boolean },
  ): void => {
    const target = unavailable.has(section) ? DEFAULT_OPTIONS_SECTION : section;
    const changed = target !== current;
    current = target;
    marked.delete(target);
    paintTab(target);
    applySelection(selectOptions?.focus ?? false);
    if (changed) options.onSelect?.(target);
  };

  const move = (from: OptionsSectionId, step: number): void => {
    const sections = availableSections();
    const index = sections.indexOf(from);
    const count = sections.length;
    const next = sections[(index + step + count) % count];
    select(next, { focus: true });
  };

  for (const section of OPTIONS_SECTION_IDS) {
    const tab = document.createElement("button");
    tab.id = tabId(section);
    tab.type = "button";
    tab.className = "options-menu-item";
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-controls", panelId(section));
    tab.addEventListener("click", () => {
      select(section);
    });
    tab.addEventListener("keydown", (event: KeyboardEvent) => {
      switch (event.key) {
        case "ArrowDown":
        case "ArrowRight":
          move(section, 1);
          break;
        case "ArrowUp":
        case "ArrowLeft":
          move(section, -1);
          break;
        case "Home":
          select(availableSections()[0], { focus: true });
          break;
        case "End":
          select(availableSections().at(-1)!, { focus: true });
          break;
        default:
          return;
      }
      event.preventDefault();
    });
    tabs.set(section, tab);
    paintTab(section);
    menu.append(tab);

    const panel = document.createElement("section");
    panel.id = panelId(section);
    panel.className = "options-panel";
    panel.setAttribute("role", "tabpanel");
    panel.setAttribute("aria-labelledby", tabId(section));
    panel.setAttribute("tabindex", "0");
    panels.set(section, panel);
    content.append(panel);
  }

  side.append(menu);
  element.append(side, content);
  applySelection(false);

  return {
    element,
    side,
    menu,
    panelOf: (section) => panels.get(section)!,
    tabOf: (section) => tabs.get(section)!,
    select,
    selected: () => current,
    setLabels: (next) => {
      labels = next;
      menu.setAttribute("aria-label", labels.menu);
      for (const section of OPTIONS_SECTION_IDS) paintTab(section);
    },
    setMark: (section, on) => {
      if (on && section === current) return;
      if (on) marked.add(section);
      else marked.delete(section);
      paintTab(section);
    },
    setAvailable: (section, available) => {
      if (available === !unavailable.has(section)) return;
      if (available) unavailable.delete(section);
      else unavailable.add(section);
      tabs.get(section)!.hidden = !available;
      if (!available && section === current) select(DEFAULT_OPTIONS_SECTION);
    },
  };
};
