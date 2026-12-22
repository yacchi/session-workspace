import type { Locale } from "../domain/locale";
import {
  renderStateReport,
  type StateReport,
  type StateReportNames,
} from "../domain/state-report";
import { createGuideLink, guideUrl } from "./guide-link";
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
  const problemLink = document.createElement("a");
  problemLink.id = "state-report-problem";
  problemLink.className = "guide-link";
  problemLink.target = "_blank";
  problemLink.rel = "noopener noreferrer";
  actions.append(copyButton, saveButton, refreshButton, problemLink);
  section.append(actions);

  const status = document.createElement("p");
  status.id = "state-report-status";
  status.setAttribute("role", "status");
  section.append(status);

  const namesField = document.createElement("div");
  namesField.className = "options-field options-check options-row";
  const namesLabel = document.createElement("label");
  namesLabel.htmlFor = "state-report-names";
  const namesBox = document.createElement("input");
  namesBox.id = namesLabel.htmlFor;
  namesBox.type = "checkbox";
  namesBox.checked = false;
  namesBox.autocomplete = "off";
  const namesCaption = document.createElement("span");
  namesLabel.append(namesBox, namesCaption);
  namesField.append(namesLabel);
  const namesHint = document.createElement("p");
  namesHint.id = "state-report-names-hint";
  namesHint.className = "options-intro";
  namesHint.hidden = true;
  namesBox.setAttribute("aria-describedby", namesHint.id);
  section.append(namesField, namesHint);

  const output = document.createElement("textarea");
  output.id = "state-report-text";
  output.className = "options-editor";
  output.readOnly = true;
  output.spellcheck = false;
  section.append(output);

  let latest: StateReport | null = null;
  const modeOf = (): StateReportNames =>
    namesBox.checked ? "included" : "anonymized";

  const read = async (): Promise<void> => {
    try {
      latest = await options.collect();
      output.value = renderStateReport(latest, modeOf());
      status.textContent = "";
    } catch {
      latest = null;
      output.value = "";
      status.textContent = copy().stateReportFailed;
    }
  };

  namesBox.addEventListener("change", () => {
    namesHint.hidden = !namesBox.checked;
    if (latest !== null) output.value = renderStateReport(latest, modeOf());
  });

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
    problemLink.textContent = text.stateReportProblem;
    problemLink.href = guideUrl(locale, "report");
    namesCaption.textContent = text.stateReportNames;
    namesHint.textContent = text.stateReportNamesHint;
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
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const name = namesBox.checked
        ? `arw-state-with-names-${stamp}.txt`
        : `arw-state-${stamp}.txt`;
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
