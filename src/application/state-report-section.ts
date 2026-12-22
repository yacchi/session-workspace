import type { Locale } from "../domain/locale";
import { renderStateReport, type StateReport } from "../domain/state-report";
import { createGuideLink } from "./guide-link";
import { providerCopy } from "./provider-ui";

export interface StateReportSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  refresh(): Promise<void>;
}

export const createStateReportSection = (options: {
  locale: Locale;
  collect: () => Promise<StateReport>;
  writeClipboard: (value: string) => Promise<void>;
  saveFile?: (name: string, value: string) => void;
  whenTheReaderReturns?: (comeBack: () => void) => void;
}): StateReportSection => {
  let locale = options.locale;
  const copy = () => providerCopy(locale);

  const section = document.createElement("section");
  section.id = "state-report";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "state-report-title");
  const title = document.createElement("h2");
  title.id = "state-report-title";
  const intro = document.createElement("p");
  intro.className = "options-intro";
  const guide = createGuideLink(locale, "help#report-problem");
  const titleRow = document.createElement("div");
  titleRow.className = "options-row";
  titleRow.append(title, guide.element);
  section.append(titleRow, intro);

  const actions = document.createElement("div");
  actions.className = "options-actions";
  const copyButton = document.createElement("button");
  copyButton.id = "state-report-copy";
  copyButton.type = "button";
  const refreshButton = document.createElement("button");
  refreshButton.id = "state-report-refresh";
  refreshButton.type = "button";
  const saveButton = document.createElement("button");
  saveButton.id = "state-report-save";
  saveButton.type = "button";
  saveButton.hidden = options.saveFile === undefined;
  actions.append(copyButton, saveButton, refreshButton);
  section.append(actions);

  const status = document.createElement("p");
  status.id = "state-report-status";
  status.setAttribute("role", "status");
  section.append(status);

  const output = document.createElement("textarea");
  output.id = "state-report-text";
  output.className = "options-editor";
  output.readOnly = true;
  output.spellcheck = false;
  section.append(output);

  const read = async (): Promise<void> => {
    try {
      output.value = renderStateReport(await options.collect());
      status.textContent = "";
    } catch {
      output.value = "";
      status.textContent = copy().stateReportFailed;
    }
  };

  let reading: Promise<void> | null = null;
  const refresh = (): Promise<void> => {
    if (!reading)
      reading = read().finally(() => {
        reading = null;
      });
    return reading;
  };

  const applyLocale = (): void => {
    const text = copy();
    title.textContent = text.stateReportTitle;
    guide.setLocale(locale);
    intro.textContent = text.stateReportIntro;
    copyButton.textContent = text.stateReportCopy;
    saveButton.textContent = text.stateReportSave;
    refreshButton.textContent = text.stateReportRefresh;
    output.setAttribute("aria-label", text.stateReportTitle);
  };
  applyLocale();

  copyButton.addEventListener("click", () => {
    void (async () => {
      await refresh();
      if (!output.value) return;
      try {
        await options.writeClipboard(output.value);
        status.textContent = copy().stateReportCopied;
      } catch {
        status.textContent = copy().stateReportCopyFailed;
      }
    })();
  });
  saveButton.addEventListener("click", () => {
    void (async () => {
      await refresh();
      if (!output.value) return;
      const name = `arw-state-${new Date().toISOString().replace(/[:.]/g, "-")}.txt`;
      options.saveFile?.(name, output.value);
      try {
        await options.writeClipboard(name);
        status.textContent = copy().stateReportSavedNameCopied(name);
      } catch {
        status.textContent = copy().stateReportSaved(name);
      }
    })();
  });
  refreshButton.addEventListener("click", () => {
    void refresh();
  });
  options.whenTheReaderReturns?.(() => {
    void refresh();
  });

  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      applyLocale();
    },
    refresh,
  };
};
