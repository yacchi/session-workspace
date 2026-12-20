import {
  EFFECTIVE_COLUMNS,
  filterEffectiveProfiles,
  sortEffectiveProfiles,
  type EffectiveColumn,
  type SortDirection,
  type EffectiveConfiguration,
  type EffectiveOrigin,
  type EffectiveProfile,
} from "../domain/effective-configuration";
import {
  EFFECTIVE_COLUMN_WIDTH_STEP_PX,
  MIN_EFFECTIVE_COLUMN_WIDTH_PX,
  withEffectiveColumnWidth,
  withoutEffectiveColumnWidth,
  type EffectiveColumnWidths,
} from "../domain/effective-column-widths";
import { describeAbsence, failedRead } from "../domain/read-state";
import {
  ChromeStorageEffectiveColumnWidthsRepository,
  type EffectiveColumnWidthsRepository,
} from "../infrastructure/effective-column-widths-repository";
import type { Locale } from "../domain/locale";
import type { TagRule } from "../domain/ui-settings";
import { createProfileTagFilter } from "./profile-filter-bar";
import { createGuideLink } from "./guide-link";
import {
  formatConfigurationDiagnostic,
  providerCopy,
  type ProviderCopy,
} from "./provider-ui";

export interface EffectiveProfileTable {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  render(view: EffectiveConfiguration | null): void;
  setColumns(columns: readonly EffectiveColumn[]): void;
  setTagRules(rules: readonly TagRule[]): void;
}

export interface EffectiveProfileTableOptions {
  locale: Locale;
  idPrefix: string;
  sourceLabel: (sourceId: string) => string;
  columns?: readonly EffectiveColumn[];
  onColumnsChange?: (columns: readonly EffectiveColumn[]) => void;
  firstRows?: number;
  noProfilesLabel?: () => string;
  columnWidths?: EffectiveColumnWidthsRepository;
  measureNoWrapWidth?: (cells: readonly HTMLElement[]) => number;
}

const measureInProbe = (
  host: HTMLElement,
  cells: readonly HTMLElement[],
): number => {
  const probe = document.createElement("table");
  probe.className = "data-table effective-table";
  probe.setAttribute("aria-hidden", "true");
  for (const [name, value] of [
    ["position", "absolute"],
    ["visibility", "hidden"],
    ["left", "-99999px"],
    ["top", "0"],
    ["width", "max-content"],
    ["table-layout", "auto"],
  ])
    probe.style.setProperty(name, value);
  const probeHead = document.createElement("thead");
  const probeBody = document.createElement("tbody");
  probe.append(probeHead, probeBody);
  const clones = cells.map((cell) => {
    const clone = cell.cloneNode(true) as HTMLElement;
    clone.hidden = false;
    clone.style.removeProperty("width");
    clone.style.setProperty("white-space", "nowrap");
    const row = document.createElement("tr");
    row.append(clone);
    (cell.tagName === "TH" ? probeHead : probeBody).append(row);
    return clone;
  });
  host.append(probe);
  const widest = Math.max(
    0,
    ...clones.map((clone) => clone.getBoundingClientRect().width),
  );
  probe.remove();
  return Math.ceil(widest);
};

const describeOrigin = (
  copy: ProviderCopy,
  origin: EffectiveOrigin,
  sourceLabel: (sourceId: string) => string,
): string => {
  if (origin.kind === "derived") return copy.effectiveOriginDerived;
  const names = origin.sourceIds.map(sourceLabel);
  if (origin.kind === "multiple")
    return copy.effectiveOriginMultiple(names.join(", "));
  return names[0] ?? copy.effectiveOriginDerived;
};

export const createEffectiveProfileTable = (
  options: EffectiveProfileTableOptions,
): EffectiveProfileTable => {
  let locale = options.locale;
  const copy = (): ProviderCopy => providerCopy(locale);
  let view: EffectiveConfiguration | null = null;
  let query = "";
  let selectedTags: readonly string[] = [];
  let tagCount = 0;
  let showingAll = false;
  let widths: EffectiveColumnWidths = {};
  let widthsChosen = false;
  const widthStore =
    options.columnWidths ?? new ChromeStorageEffectiveColumnWidthsRepository();

  const element = document.createElement("div");
  element.className = "effective-block";

  const summary = document.createElement("p");
  summary.id = `${options.idPrefix}-summary`;
  summary.className = "effective-summary";
  summary.setAttribute("role", "status");
  summary.setAttribute("aria-live", "polite");

  const warning = document.createElement("p");
  warning.id = `${options.idPrefix}-warning`;
  warning.className = "field-error";

  const toolbar = document.createElement("div");
  toolbar.className = "effective-toolbar";
  const filterField = document.createElement("div");
  filterField.className = "effective-filter";
  const filterLabel = document.createElement("label");
  filterLabel.htmlFor = `${options.idPrefix}-filter`;
  filterLabel.className = "visually-hidden";
  const filterInput = document.createElement("input");
  filterInput.id = `${options.idPrefix}-filter`;
  filterInput.type = "search";
  filterInput.autocomplete = "off";
  filterField.append(filterLabel, filterInput);

  const tagChips = createProfileTagFilter({
    document,
    locale: () => locale,
    onSelect: (tags) => {
      selectedTags = tags;
      tagChips.setSelected(tags);
      showingAll = false;
      paint();
    },
  });
  tagChips.element.classList.add("effective-tags");

  let visible: readonly EffectiveColumn[] =
    options.columns ?? EFFECTIVE_COLUMNS;
  const chooser = document.createElement("details");
  chooser.className = "effective-columns";
  const chooserSummary = document.createElement("summary");
  chooser.append(chooserSummary);
  const chooserBoxes = new Map<EffectiveColumn, HTMLInputElement>();
  const chooserCaptions = new Map<EffectiveColumn, HTMLSpanElement>();
  for (const column of EFFECTIVE_COLUMNS) {
    const field = document.createElement("label");
    field.className = "effective-columns-option";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.id = `${options.idPrefix}-column-${column}`;
    box.checked = visible.includes(column);
    box.disabled = column === "profile";
    const caption = document.createElement("span");
    box.addEventListener("change", () => {
      visible = EFFECTIVE_COLUMNS.filter((name) =>
        name === "profile" ? true : (chooserBoxes.get(name)?.checked ?? false),
      );
      options.onColumnsChange?.(visible);
      applyColumns();
      if (!visible.includes(sortColumn)) paint();
    });
    chooserBoxes.set(column, box);
    chooserCaptions.set(column, caption);
    field.append(box, caption);
    chooser.append(field);
  }

  const resetWidths = document.createElement("button");
  resetWidths.type = "button";
  resetWidths.id = `${options.idPrefix}-reset-widths`;
  resetWidths.className = "effective-reset-widths";
  resetWidths.hidden = true;
  resetWidths.addEventListener("click", () => {
    commitWidths({});
  });

  const applyColumns = (): void => {
    for (const [index, column] of EFFECTIVE_COLUMNS.entries()) {
      const off = !visible.includes(column);
      table.classList.toggle(`hide-${column}`, off);
      headings[index].hidden = off;
    }
  };

  const table = document.createElement("table");
  table.id = `${options.idPrefix}-table`;
  table.className = "data-table effective-table";
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  const headings = EFFECTIVE_COLUMNS.map(() => document.createElement("th"));
  let sortColumn: EffectiveColumn = "profile";
  let sortDirection: SortDirection = "asc";
  const measureNoWrapWidth =
    options.measureNoWrapWidth ??
    ((cells: readonly HTMLElement[]): number => measureInProbe(element, cells));
  const resizers = EFFECTIVE_COLUMNS.map((column, index) => {
    const handle = document.createElement("span");
    handle.className = "data-table-resize";
    handle.setAttribute("role", "separator");
    handle.setAttribute("aria-orientation", "vertical");
    handle.setAttribute("tabindex", "0");
    let drag: { startX: number; startWidth: number; moved: boolean } | null =
      null;
    handle.addEventListener("pointerdown", (event) => {
      drag = {
        startX: event.clientX,
        startWidth: currentWidth(index),
        moved: false,
      };
      handle.setPointerCapture?.(event.pointerId);
    });
    handle.addEventListener("pointermove", (event) => {
      if (drag === null) return;
      drag.moved = true;
      previewWidths(
        withEffectiveColumnWidth(
          widths,
          column,
          drag.startWidth + event.clientX - drag.startX,
        ),
      );
    });
    const endDrag = (): void => {
      const finished = drag;
      drag = null;
      if (finished?.moved) void widthStore.write(widths);
    };
    handle.addEventListener("pointerup", endDrag);
    handle.addEventListener("pointercancel", endDrag);
    handle.addEventListener("dblclick", () => {
      commitWidths(withEffectiveColumnWidth(widths, column, fitWidth(index)));
    });
    handle.addEventListener("keydown", (event) => {
      if (event.key === "Delete" || event.key === "Backspace") {
        event.preventDefault();
        commitWidths(withoutEffectiveColumnWidth(widths, column));
        return;
      }
      const step =
        event.key === "ArrowLeft"
          ? -EFFECTIVE_COLUMN_WIDTH_STEP_PX
          : event.key === "ArrowRight"
            ? EFFECTIVE_COLUMN_WIDTH_STEP_PX
            : null;
      if (step === null) return;
      event.preventDefault();
      commitWidths(
        withEffectiveColumnWidth(widths, column, currentWidth(index) + step),
      );
    });
    return handle;
  });
  const sortButtons = EFFECTIVE_COLUMNS.map((column, index) => {
    const heading = headings[index];
    heading.setAttribute("scope", "col");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "data-table-sort";
    button.dataset.column = column;
    button.addEventListener("click", () => {
      sortDirection =
        sortColumn === column && sortDirection === "asc" ? "desc" : "asc";
      sortColumn = column;
      paint();
    });
    const headContent = document.createElement("span");
    headContent.className = "data-table-head";
    headContent.append(button, resizers[index]);
    heading.append(headContent);
    headRow.append(heading);
    return button;
  });

  const fitWidth = (index: number): number => {
    const cells: HTMLElement[] = [headings[index]];
    for (const profile of view?.profiles ?? [])
      cells.push(rowOf(profile).children[index] as HTMLElement);
    return measureNoWrapWidth(cells);
  };

  const currentWidth = (index: number): number => {
    const stored = widths[EFFECTIVE_COLUMNS[index]];
    if (stored !== undefined) return stored;
    const measured = headings[index].offsetWidth;
    return measured > 0 ? measured : MIN_EFFECTIVE_COLUMN_WIDTH_PX;
  };

  const applyWidths = (): void => {
    resetWidths.hidden = Object.keys(widths).length === 0;
    for (const [index, column] of EFFECTIVE_COLUMNS.entries()) {
      const stored = widths[column];
      if (stored === undefined) headings[index].style.removeProperty("width");
      else headings[index].style.setProperty("width", `${stored}px`);
      resizers[index].setAttribute(
        "aria-valuenow",
        String(currentWidth(index)),
      );
    }
  };

  const previewWidths = (next: EffectiveColumnWidths): void => {
    widths = next;
    widthsChosen = true;
    applyWidths();
  };

  const commitWidths = (next: EffectiveColumnWidths): void => {
    previewWidths(next);
    void widthStore.write(widths);
  };
  head.append(headRow);
  const body = document.createElement("tbody");
  body.id = `${options.idPrefix}-rows`;
  table.append(head, body);

  const showAll = document.createElement("button");
  showAll.type = "button";
  showAll.id = `${options.idPrefix}-show-all`;
  showAll.className = "effective-show-all";
  showAll.hidden = true;
  showAll.addEventListener("click", () => {
    showingAll = true;
    paint();
  });

  const emptyLine = document.createElement("p");
  emptyLine.id = `${options.idPrefix}-empty`;
  emptyLine.className = "field-help";

  const diagnosticsTitle = document.createElement("h3");
  diagnosticsTitle.id = `${options.idPrefix}-diagnostics-title`;
  const diagnosticsList = document.createElement("ul");
  diagnosticsList.id = `${options.idPrefix}-diagnostics`;
  diagnosticsList.className = "diagnostics-log";

  toolbar.append(filterField, summary, chooser, resetWidths);
  element.append(
    toolbar,
    tagChips.element,
    warning,
    table,
    showAll,
    emptyLine,
    diagnosticsTitle,
    diagnosticsList,
  );

  const reasonsCell = (profile: EffectiveProfile): HTMLTableCellElement => {
    const text = copy();
    const cell = document.createElement("td");
    cell.className = "effective-wrap-cell effective-usable-cell";
    const state = document.createElement("span");
    state.className = profile.usable
      ? "effective-state effective-state-usable"
      : "effective-state effective-state-unusable";
    state.textContent = profile.usable
      ? text.effectiveUsable
      : profile.role === "base"
        ? text.effectiveBase
        : text.effectiveUnusable;
    cell.append(state);
    if (profile.reasons.length > 0) {
      const reasons = document.createElement("ul");
      reasons.className = "effective-reasons";
      for (const reason of profile.reasons) {
        const item = document.createElement("li");
        item.textContent = formatConfigurationDiagnostic(locale, reason);
        reasons.append(item);
      }
      cell.append(reasons);
    }
    return cell;
  };

  const rowOf = (profile: EffectiveProfile): HTMLTableRowElement => {
    const text = copy();
    const row = document.createElement("tr");

    const nameCell = document.createElement("td");
    nameCell.className = "effective-wrap-cell";
    const name = document.createElement("strong");
    name.textContent = profile.profileName;
    nameCell.append(name);
    if (profile.sourceProfileName) {
      const chained = document.createElement("span");
      chained.className = "effective-secondary";
      chained.textContent = text.effectiveSourceProfile(
        profile.sourceProfileName,
      );
      nameCell.append(chained);
    }
    const displayCell = document.createElement("td");
    displayCell.className = "effective-wrap-cell";
    if (profile.displayName) displayCell.textContent = profile.displayName;
    else {
      const none = document.createElement("span");
      none.className = "effective-secondary";
      none.textContent = text.effectiveNoDisplayName;
      displayCell.append(none);
    }

    const targetCell = document.createElement("td");
    targetCell.className = "effective-wrap-cell";
    const target = document.createElement("span");
    target.textContent =
      [profile.accountRef, profile.roleName].filter(Boolean).join(" / ") || "—";
    targetCell.append(target);
    if (profile.region) {
      const region = document.createElement("span");
      region.className = "effective-secondary";
      region.textContent = profile.region;
      targetCell.append(region);
    }

    const accountCell = document.createElement("td");
    accountCell.className = "effective-wrap-cell";
    const accountName = document.createElement("span");
    if (!profile.accountName) accountName.className = "effective-secondary";
    accountName.textContent =
      profile.accountName ?? text.effectiveNoAccountName;
    accountCell.append(accountName);

    const colorCell = document.createElement("td");
    if (profile.color) {
      const swatch = document.createElement("span");
      swatch.className = "effective-swatch";
      swatch.style.setProperty("background-color", profile.color);
      const value = document.createElement("span");
      value.textContent = profile.color;
      const origin = document.createElement("span");
      origin.className = "effective-secondary";
      origin.textContent =
        profile.colorOrigin.kind === "tag"
          ? text.effectiveFromTag(profile.colorOrigin.tag)
          : text.effectiveColorOwn;
      colorCell.append(swatch, value, origin);
    } else {
      const none = document.createElement("span");
      none.className = "effective-secondary";
      none.textContent = text.effectiveNoColor;
      colorCell.append(none);
    }

    const tagsCell = document.createElement("td");
    tagsCell.className = "effective-wrap-cell";
    tagsCell.textContent = profile.tags.join(", ");
    if (profile.priority !== null)
      tagsCell.title = text.effectivePriority(
        String(profile.priority),
        profile.priorityOrigin.kind === "tag"
          ? profile.priorityOrigin.tag
          : null,
      );

    const originCell = document.createElement("td");
    originCell.className = "effective-wrap-cell effective-origin-cell";
    originCell.textContent = describeOrigin(
      text,
      profile.origin,
      options.sourceLabel,
    );

    const usesCell = document.createElement("td");
    usesCell.className = "effective-wrap-cell";
    usesCell.textContent = String(profile.uses);

    const cells = [
      nameCell,
      displayCell,
      targetCell,
      accountCell,
      colorCell,
      tagsCell,
      originCell,
      usesCell,
      reasonsCell(profile),
    ];
    for (const [index, column] of EFFECTIVE_COLUMNS.entries())
      cells[index].classList.add(`effective-col-${column}`);
    row.append(...cells);
    return row;
  };

  const paint = (): void => {
    const text = copy();
    filterLabel.textContent = text.effectiveFilter;
    filterInput.placeholder = text.effectiveFilterPlaceholder;
    const columnNames = [
      text.columnProfile,
      text.columnDisplay,
      text.columnAccountRole,
      text.columnAccountName,
      text.columnColor,
      text.columnTags,
      text.columnOrigin,
      text.columnUses,
      text.columnUsable,
    ];
    chooserSummary.textContent = text.effectiveColumnsSummary ?? "";
    resetWidths.textContent = text.effectiveResetWidths;
    for (const [index, column] of EFFECTIVE_COLUMNS.entries()) {
      const caption = chooserCaptions.get(column);
      if (caption) caption.textContent = columnNames[index];
      const box = chooserBoxes.get(column);
      if (box) box.checked = visible.includes(column);
    }
    applyColumns();
    if (!visible.includes(sortColumn)) sortColumn = "profile";
    for (const [index, button] of sortButtons.entries()) {
      button.textContent = columnNames[index];
      if (sortButtons[index].dataset.column === "uses")
        button.title = text.columnUsesHelp;
      const active = sortButtons[index].dataset.column === sortColumn;
      headings[index].setAttribute(
        "aria-sort",
        active
          ? sortDirection === "asc"
            ? "ascending"
            : "descending"
          : "none",
      );
      button.setAttribute(
        "aria-label",
        text.effectiveSortBy(columnNames[index]),
      );
      resizers[index].setAttribute(
        "aria-label",
        text.effectiveResizeColumn(columnNames[index]),
      );
    }
    diagnosticsTitle.textContent = text.effectiveDiagnosticsTitle;

    const current = view;
    if (!current) {
      summary.textContent = text.effectiveEmpty;
      warning.textContent = "";
      filterField.hidden = true;
      tagChips.element.hidden = true;
      table.hidden = true;
      emptyLine.textContent = "";
      diagnosticsTitle.hidden = true;
      diagnosticsList.hidden = true;
      diagnosticsList.replaceChildren();
      body.replaceChildren();
      return;
    }
    filterField.hidden = false;
    tagChips.element.hidden = tagCount === 0;
    table.hidden = false;

    const filtered = sortEffectiveProfiles(
      filterEffectiveProfiles(current.profiles, query, selectedTags),
      sortColumn,
      sortDirection,
    );
    const cap = options.firstRows;
    const capped = cap !== undefined && !showingAll && filtered.length > cap;
    const drawn = capped ? filtered.slice(0, cap) : filtered;
    body.replaceChildren(...drawn.map(rowOf));
    showAll.hidden = !capped;
    if (capped)
      showAll.textContent = text.effectiveShowAll(
        String(drawn.length),
        String(filtered.length),
      );

    const parts = [
      text.effectiveSummary(
        String(current.usableCount),
        String(current.profiles.length),
      ),
    ];
    if (current.revision !== null)
      parts.push(text.effectiveRevision(String(current.revision)));
    summary.textContent = parts.join(" · ");
    warning.textContent =
      current.profiles.length > 0 && !current.switchable
        ? text.effectiveNotSwitchable
        : "";
    emptyLine.textContent =
      filtered.length > 0
        ? ""
        : current.profiles.length > 0
          ? text.effectiveFilterEmpty
          : (options.noProfilesLabel?.() ?? text.effectiveNoProfiles);
    diagnosticsTitle.hidden = current.diagnostics.length === 0;
    diagnosticsList.hidden = current.diagnostics.length === 0;
    diagnosticsList.replaceChildren(
      ...current.diagnostics.map((item) => {
        const entry = document.createElement("li");
        entry.textContent = formatConfigurationDiagnostic(locale, item);
        return entry;
      }),
    );
  };

  filterInput.addEventListener("input", () => {
    query = filterInput.value;
    paint();
  });

  paint();
  applyWidths();
  void widthStore.read().then((stored) => {
    if (widthsChosen) return;
    widths = stored;
    applyWidths();
  });

  const setColumns = (next: readonly EffectiveColumn[]): void => {
    visible = EFFECTIVE_COLUMNS.filter(
      (column) => column === "profile" || next.includes(column),
    );
    paint();
  };

  const setTagRules = (rules: readonly TagRule[]): void => {
    tagCount = rules.length;
    tagChips.setRules(rules);
    selectedTags = selectedTags.filter((tag) =>
      rules.some((rule) => rule.tag === tag),
    );
    tagChips.setSelected(selectedTags);
    paint();
  };

  return {
    setColumns,
    setTagRules,
    element,
    setLocale: (next) => {
      locale = next;
      tagChips.applyLocale();
      paint();
    },
    render: (next) => {
      view = next;
      showingAll = false;
      paint();
    },
  };
};

export interface EffectiveConfigurationSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  refresh(): Promise<void>;
  setColumns(columns: readonly EffectiveColumn[]): void;
  setTagRules(rules: readonly TagRule[]): void;
}

export const createEffectiveConfigurationSection = (options: {
  locale: Locale;
  sourceLabel: (sourceId: string) => string;
  load: () => Promise<EffectiveConfiguration | null>;
  columns?: readonly EffectiveColumn[];
  onColumnsChange?: (columns: readonly EffectiveColumn[]) => void;
}): EffectiveConfigurationSection => {
  let locale = options.locale;
  const copy = (): ProviderCopy => providerCopy(locale);

  const section = document.createElement("section");
  section.id = "effective-configuration";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "effective-configuration-title");
  const title = document.createElement("h2");
  title.id = "effective-configuration-title";
  const guide = createGuideLink(locale, "customize#effective-configuration");
  const titleRow = document.createElement("div");
  titleRow.className = "options-row effective-title-row";
  const refreshButton = document.createElement("button");
  refreshButton.id = "effective-configuration-refresh";
  refreshButton.type = "button";
  refreshButton.className = "effective-refresh";
  titleRow.append(title, guide.element, refreshButton);
  const intro = document.createElement("p");
  intro.className = "options-intro effective-intro";
  const status = document.createElement("p");
  status.id = "effective-configuration-status";
  status.className = "options-status";
  status.setAttribute("role", "status");

  const table = createEffectiveProfileTable({
    locale,
    idPrefix: "effective-configuration",
    columns: options.columns,
    onColumnsChange: options.onColumnsChange,
    sourceLabel: options.sourceLabel,
  });

  section.append(titleRow, intro, status, table.element);

  const applyLocale = (): void => {
    const text = copy();
    title.textContent = text.sectionEffective;
    intro.textContent = text.effectiveIntro;
    guide.setLocale(locale);
    refreshButton.textContent = text.effectiveRefresh;
    table.setLocale(locale);
  };

  let latest = 0;
  const refresh = async (): Promise<void> => {
    const mine = ++latest;
    refreshButton.disabled = true;
    status.textContent = "";
    try {
      const view = await options.load();
      if (mine === latest) table.render(view);
    } catch {
      if (mine !== latest) return;
      const absence = describeAbsence(
        failedRead<EffectiveConfiguration>(
          "EFFECTIVE_CONFIGURATION_UNREADABLE",
        ),
        {
          loading: copy().loading,
          unreadable: copy().effectiveFailed,
          empty: copy().effectiveEmpty,
        },
        (value) => value.profiles.length === 0,
      );
      status.textContent = absence?.text ?? "";
      status.setAttribute("role", "alert");
    } finally {
      if (mine === latest) refreshButton.disabled = false;
    }
  };

  refreshButton.addEventListener("click", () => {
    void refresh();
  });

  applyLocale();

  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      applyLocale();
    },
    refresh,
    setColumns: (columns) => table.setColumns(columns),
    setTagRules: (rules) => table.setTagRules(rules),
  };
};
