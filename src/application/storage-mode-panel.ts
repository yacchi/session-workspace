import {
  MAX_READY_INI_BYTES,
  MAX_SOURCE_DATA_BYTES,
} from "../domain/configuration-provider";
import type { Locale } from "../domain/locale";
import type { StorageMode, SyncBudgetReport } from "../domain/sync-storage";
import type { ScriptCacheStatus } from "./cached-source-script";
import type { StorageModeSwitchReport } from "./storage-mode-service";
import {
  formatStorageBytes,
  heldLocallyDetail,
  providerCopy,
  storageItemLabel,
  storageStateLabel,
} from "./provider-ui";

export interface StorageModePanelOptions {
  locale: Locale;
  loadBudget: () => Promise<SyncBudgetReport>;
  onSwitch: (mode: StorageMode) => Promise<StorageModeSwitchReport | null>;
  loadScriptCache?: () => Promise<ScriptCacheStatus>;
}

export interface StorageModePanel {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  refresh(): Promise<void>;
  notifyRemoteChange(): Promise<void>;
}

const STORAGE_MODES: StorageMode[] = ["local", "sync"];

export const createStorageModePanel = (
  options: StorageModePanelOptions,
): StorageModePanel => {
  let locale = options.locale;
  const copy = () => providerCopy(locale);
  let report: SyncBudgetReport | null = null;
  let cache: ScriptCacheStatus | null = null;
  const when = (at: number): string => new Date(at).toLocaleString(locale);

  const section = document.createElement("section");
  section.id = "storage-mode";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "storage-mode-title");

  const title = document.createElement("h2");
  title.id = "storage-mode-title";
  const intro = document.createElement("p");
  intro.className = "options-intro";
  const syncedNote = document.createElement("p");
  syncedNote.id = "storage-synced-note";
  syncedNote.className = "field-help";
  const notSyncedNote = document.createElement("p");
  notSyncedNote.id = "storage-not-synced-note";
  notSyncedNote.className = "field-help";
  section.append(title, intro, syncedNote, notSyncedNote);

  const modeField = document.createElement("div");
  modeField.className = "options-field";
  const modeLabel = document.createElement("label");
  modeLabel.htmlFor = "storage-mode-select";
  const modeCaption = document.createElement("span");
  const modeSelect = document.createElement("select");
  modeSelect.id = "storage-mode-select";
  const modeOptions = STORAGE_MODES.map((mode) => {
    const option = document.createElement("option");
    option.value = mode;
    modeSelect.append(option);
    return [mode, option] as const;
  });
  modeLabel.append(modeCaption, modeSelect);
  const modeHelp = document.createElement("p");
  modeHelp.id = "storage-mode-help";
  modeHelp.className = "field-help";
  modeSelect.setAttribute("aria-describedby", modeHelp.id);
  modeField.append(modeLabel, modeHelp);
  section.append(modeField);

  const actions = document.createElement("div");
  actions.className = "options-actions";
  const apply = document.createElement("button");
  apply.id = "storage-mode-apply";
  apply.type = "button";
  actions.append(apply);
  section.append(actions);

  const status = document.createElement("p");
  status.id = "storage-mode-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");
  section.append(status);

  const warning = document.createElement("p");
  warning.id = "storage-mode-warning";
  warning.className = "field-error";
  warning.setAttribute("role", "alert");
  section.append(warning);

  const budgetTitle = document.createElement("h3");
  budgetTitle.id = "storage-budget-title";
  const table = document.createElement("table");
  table.id = "storage-budget";
  table.setAttribute("aria-labelledby", budgetTitle.id);
  const head = document.createElement("thead");
  const headRow = document.createElement("tr");
  const itemHeading = document.createElement("th");
  const sizeHeading = document.createElement("th");
  const stateHeading = document.createElement("th");
  for (const cell of [itemHeading, sizeHeading, stateHeading])
    cell.setAttribute("scope", "col");
  headRow.append(itemHeading, sizeHeading, stateHeading);
  head.append(headRow);
  const body = document.createElement("tbody");
  table.append(head, body);
  const total = document.createElement("p");
  total.id = "storage-budget-total";
  section.append(budgetTitle, table, total);

  const localTitle = document.createElement("h3");
  localTitle.id = "storage-local-title";
  const localTable = document.createElement("table");
  localTable.id = "storage-local";
  localTable.setAttribute("aria-labelledby", localTitle.id);
  const localHead = document.createElement("thead");
  const localHeadRow = document.createElement("tr");
  const localItemHeading = document.createElement("th");
  const localSizeHeading = document.createElement("th");
  const localStateHeading = document.createElement("th");
  for (const cell of [localItemHeading, localSizeHeading, localStateHeading])
    cell.setAttribute("scope", "col");
  localHeadRow.append(localItemHeading, localSizeHeading, localStateHeading);
  localHead.append(localHeadRow);
  const localBody = document.createElement("tbody");
  localTable.append(localHead, localBody);
  const lastRunNote = document.createElement("p");
  lastRunNote.id = "storage-last-run";
  const staleNote = document.createElement("p");
  staleNote.id = "storage-cache-stale";
  staleNote.className = "field-error";
  staleNote.setAttribute("role", "alert");
  section.append(localTitle, localTable, lastRunNote, staleNote);

  const renderLocal = (): void => {
    const text = copy();
    localBody.replaceChildren();
    if (!cache) return;
    const rows: Array<[string, number, number]> = [
      [text.storageLocalSource, cache.sourceBytes, MAX_SOURCE_DATA_BYTES],
      [text.storageLocalCache, cache.cachedBytes, MAX_READY_INI_BYTES],
    ];
    for (const [label, bytes, maximum] of rows) {
      const row = document.createElement("tr");
      const name = document.createElement("th");
      name.setAttribute("scope", "row");
      name.textContent = label;
      const size = document.createElement("td");
      size.textContent = `${formatStorageBytes(bytes)} / ${formatStorageBytes(maximum)}`;
      const state = document.createElement("td");
      state.textContent = storageStateLabel(
        text,
        bytes > 0 ? "local-mode" : "absent",
      );
      row.append(name, size, state);
      localBody.append(row);
    }
    lastRunNote.textContent =
      cache.runAt === null
        ? text.storageNeverRun
        : text.storageLastRun(when(cache.runAt));
    staleNote.textContent =
      cache.staleSince === null
        ? ""
        : text.storageCacheStale(
            cache.lastFailureCode ?? "SCRIPT_FAILED",
            when(cache.staleSince),
          );
  };

  const consumersOf = (current: SyncBudgetReport): string => {
    const text = copy();
    const filling = current.items
      .filter((item) => item.state === "synced" && item.compressedBytes > 0)
      .sort((left, right) => right.compressedBytes - left.compressedBytes)
      .map((item) =>
        text.storageQuotaConsumer(
          storageItemLabel(text, item.key),
          formatStorageBytes(item.compressedBytes),
        ),
      );
    return filling.length > 0
      ? filling.join(", ")
      : text.storageQuotaNothingStored;
  };

  const renderBudget = (): void => {
    const text = copy();
    body.replaceChildren();
    if (!report) return;
    const shown = report;
    for (const item of shown.items) {
      const row = document.createElement("tr");
      const name = document.createElement("th");
      name.setAttribute("scope", "row");
      name.textContent = storageItemLabel(text, item.key);
      const refusedByTotal = item.state === "quota-exceeded";
      const size = document.createElement("td");
      size.textContent = formatStorageBytes(item.compressedBytes);
      const state = document.createElement("td");
      state.textContent = refusedByTotal
        ? text.storageQuotaRefused(
            formatStorageBytes(shown.usedBytes),
            formatStorageBytes(shown.totalBudgetBytes),
            consumersOf(shown),
          )
        : storageStateLabel(text, item.state);
      row.append(name, size, state);
      body.append(row);
    }
    total.textContent = text.storageBudgetTotal(
      formatStorageBytes(report.usedBytes),
      formatStorageBytes(report.totalBudgetBytes),
    );
    const held = heldLocallyDetail(text, report.items);
    const updateRequired = report.items.some(
      (item) => item.state === "update-required",
    );
    warning.textContent = [
      held.length > 0 ? text.storageHeldLocally(held) : "",
      updateRequired ? storageStateLabel(text, "update-required") : "",
    ]
      .filter((line) => line.length > 0)
      .join(" ");
  };

  const applyLocale = (): void => {
    const text = copy();
    title.textContent = text.sectionStorage;
    intro.textContent = text.storageIntro;
    syncedNote.textContent = text.storageSynced;
    notSyncedNote.textContent = text.storageNotSynced;
    modeCaption.textContent = text.storageMode;
    modeHelp.textContent = text.storageModeHelp;
    apply.textContent = text.storageApply;
    budgetTitle.textContent = text.storageBudgetTitle;
    itemHeading.textContent = text.storageBudgetItem;
    sizeHeading.textContent = text.storageBudgetSize;
    stateHeading.textContent = text.storageBudgetState;
    localTitle.textContent = text.storageLocalTitle;
    localItemHeading.textContent = text.storageBudgetItem;
    localSizeHeading.textContent = text.storageBudgetSize;
    localStateHeading.textContent = text.storageBudgetState;
    for (const [mode, option] of modeOptions)
      option.textContent = text.storageModeNames[mode];
    renderBudget();
    renderLocal();
  };

  const refresh = async (): Promise<void> => {
    report = await options.loadBudget();
    cache = (await options.loadScriptCache?.()) ?? null;
    modeSelect.value = report.mode;
    renderBudget();
    renderLocal();
  };

  const runSwitch = async (): Promise<void> => {
    const text = copy();
    apply.disabled = true;
    status.setAttribute("role", "status");
    try {
      const result = await options.onSwitch(modeSelect.value as StorageMode);
      if (!result) throw new Error("STORAGE_MODE_SWITCH_FAILED");
      status.textContent =
        result.mode === "sync"
          ? text.storageSwitchedToSync
          : text.storageSwitchedToLocal;
    } catch {
      status.textContent = text.storageSwitchFailed;
      status.setAttribute("role", "alert");
    } finally {
      apply.disabled = false;
      await refresh();
    }
  };

  apply.addEventListener("click", () => {
    void runSwitch();
  });

  applyLocale();

  return {
    element: section,
    setLocale: (next: Locale) => {
      locale = next;
      applyLocale();
    },
    refresh,
    notifyRemoteChange: async () => {
      status.textContent = copy().storageRemoteChanged;
      status.setAttribute("role", "status");
      await refresh();
    },
  };
};
