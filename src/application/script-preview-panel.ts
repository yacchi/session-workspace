import type { EffectiveConfiguration } from "../domain/effective-configuration";
import {
  createEffectiveProfileTable,
  type EffectiveProfileTable,
} from "./effective-configuration-section";
import { providerCopy } from "./provider-ui";
import type { Locale } from "../domain/locale";
import type { ScriptPreviewResult } from "./script-preview";

export interface ScriptPreviewOutcome {
  result: ScriptPreviewResult;
  view: EffectiveConfiguration | null;
}

export interface ScriptPreviewPanel {
  readonly element: HTMLElement;
  readonly runButton: HTMLButtonElement;
  setLocale(locale: Locale): void;
  setBusy(busy: boolean): void;
  run(): Promise<void>;
}

export const createScriptPreviewPanel = (options: {
  locale: Locale;
  sourceLabel: (sourceId: string) => string;
  run: () => Promise<ScriptPreviewOutcome>;
}): ScriptPreviewPanel => {
  let locale = options.locale;
  const copy = () => providerCopy(locale);
  let outcome: ScriptPreviewOutcome | null = null;

  const element = document.createElement("div");
  element.className = "script-preview-panel";

  const runButton = document.createElement("button");
  runButton.id = "provider-script-try";
  runButton.type = "button";
  const heading = document.createElement("h3");
  heading.id = "provider-script-try-title";
  heading.hidden = true;

  const status = document.createElement("p");
  status.id = "provider-script-try-status";
  status.className = "options-status";
  status.setAttribute("role", "status");
  status.setAttribute("aria-live", "polite");

  const notSaved = document.createElement("p");
  notSaved.id = "provider-script-try-notice";
  notSaved.className = "script-preview-notice";
  notSaved.hidden = true;

  const failure = document.createElement("div");
  failure.id = "provider-script-try-failure";
  failure.className = "script-preview-failure";
  failure.setAttribute("role", "alert");
  failure.hidden = true;
  const failureReason = document.createElement("p");
  failureReason.id = "provider-script-try-reason";
  failureReason.className = "script-preview-reason";
  const failureDetail = document.createElement("pre");
  failureDetail.id = "provider-script-try-detail";
  failureDetail.className = "script-preview-detail";
  failure.append(failureReason, failureDetail);

  const sources = document.createElement("p");
  sources.id = "provider-script-try-sources";
  sources.className = "field-help";

  const table: EffectiveProfileTable = createEffectiveProfileTable({
    locale,
    idPrefix: "provider-script-try",
    sourceLabel: options.sourceLabel,
    firstRows: 25,
    noProfilesLabel: () => copy().previewNoProfiles,
  });
  table.element.hidden = true;

  element.append(heading, status, notSaved, failure, sources, table.element);

  const paint = (): void => {
    const text = copy();
    runButton.textContent = text.previewRun;
    heading.textContent = text.previewResultsTitle;
    const current = outcome;
    heading.hidden = current === null;
    if (!current) {
      notSaved.hidden = true;
      failure.hidden = true;
      sources.textContent = "";
      table.element.hidden = true;
      return;
    }
    notSaved.hidden = false;
    notSaved.textContent = text.previewNotSaved;
    if (current.result.ok) {
      failure.hidden = true;
      failureReason.textContent = "";
      failureDetail.textContent = "";
      sources.textContent = text.previewSources(
        current.result.sources
          .map((source) => options.sourceLabel(source.providerId))
          .join(", "),
      );
      table.element.hidden = false;
      table.render(current.view);
      return;
    }
    failure.hidden = false;
    failureReason.textContent = text.previewReason(
      current.result.code,
      text.scriptFailureNames[current.result.code] ?? "",
    );
    failureDetail.textContent = current.result.detail
      ? text.previewDetail(current.result.detail)
      : text.previewNoDetail;
    sources.textContent = "";
    table.element.hidden = true;
  };

  const setBusy = (busy: boolean): void => {
    runButton.disabled = busy;
    if (busy) status.textContent = copy().previewRunning;
  };

  const run = async (): Promise<void> => {
    setBusy(true);
    status.setAttribute("role", "status");
    try {
      outcome = await options.run();
      status.textContent = outcome.result.ok
        ? copy().previewSucceeded
        : copy().previewFailed;
      status.setAttribute("role", outcome.result.ok ? "status" : "alert");
    } catch {
      outcome = {
        result: {
          ok: false,
          code: "SCRIPT_SANDBOX_UNAVAILABLE",
          detail: null,
        },
        view: null,
      };
      status.textContent = copy().previewFailed;
      status.setAttribute("role", "alert");
    } finally {
      runButton.disabled = false;
      paint();
    }
  };

  runButton.addEventListener("click", () => {
    void run();
  });

  paint();

  return {
    element,
    runButton,
    setLocale: (next) => {
      locale = next;
      table.setLocale(next);
      paint();
    },
    setBusy,
    run,
  };
};
