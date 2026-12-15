import type { ParsedIni } from "../domain/ini";
import type { Locale } from "../domain/locale";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../domain/organization-record";
import {
  planSettingsImport,
  type SettingsImportChange,
  type SettingsImportPatch,
  type SettingsImportPlan,
} from "../domain/settings-import";
import {
  readSettingsIni,
  type SettingsIniProblem,
} from "../domain/settings-ini";
import type { UiSettings } from "../domain/ui-settings";
import { organizationCopy } from "./organization-copy";
import { providerCopy } from "./provider-ui";
import {
  consoleEnhancementLabel,
  onOffText,
  settingLabel,
  settingValueText,
  tagRuleText,
} from "./setting-item-text";

export interface SettingsImportSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setManualConfiguration(parsed: ParsedIni | null): void;
  setAdministered(marks: OrganizationMarks): void;
  refresh(): Promise<void>;
}

const changeText = (locale: Locale, change: SettingsImportChange): string => {
  const copy = providerCopy(locale);
  if (change.kind === "tag")
    return copy.settingsImportChange(
      change.tag,
      change.before === null
        ? copy.settingsImportNone
        : tagRuleText(locale, change.before),
      tagRuleText(locale, change.after),
    );
  if (change.kind === "console")
    return copy.settingsImportChange(
      consoleEnhancementLabel(locale, change.name),
      onOffText(locale, change.before),
      onOffText(locale, change.after),
    );
  return copy.settingsImportChange(
    settingLabel(locale, change.key),
    settingValueText(locale, change.key, change.before),
    settingValueText(locale, change.key, change.after),
  );
};

const problemWhere = (problem: SettingsIniProblem): string =>
  problem.key === null
    ? `[${problem.section}]`
    : `[${problem.section}] ${problem.key}`;

export const createSettingsImportSection = (options: {
  locale: Locale;
  readSettings: () => Promise<UiSettings>;
  write: (patch: SettingsImportPatch) => Promise<boolean>;
  onImported: () => Promise<void>;
}): SettingsImportSection => {
  let locale = options.locale;
  let manual: ParsedIni | null = null;
  let marks: OrganizationMarks = NO_ORGANIZATION_MARKS;
  let plan: SettingsImportPlan | null = null;
  let generation = 0;
  let busy = false;
  let actionButton: HTMLButtonElement | null = null;

  const element = document.createElement("div");
  element.id = "settings-import";
  const block = document.createElement("div");
  block.className = "settings-import-block";
  block.hidden = true;
  const status = document.createElement("p");
  status.id = "settings-import-status";
  status.setAttribute("aria-live", "polite");
  element.append(block, status);

  const importNow = async (): Promise<void> => {
    if (busy) return;
    busy = true;
    if (actionButton !== null) actionButton.disabled = true;
    status.textContent = "";
    status.removeAttribute("role");

    let outcome: boolean | null = null;
    try {
      if (manual !== null) {
        const fresh = planSettingsImport(
          readSettingsIni(manual),
          await options.readSettings(),
          marks,
        );
        if (Object.keys(fresh.patch).length > 0)
          outcome = await options.write(fresh.patch);
      }
    } catch {
      outcome = false;
    }

    try {
      if (outcome === true) {
        status.textContent = providerCopy(locale).success;
        status.setAttribute("role", "status");
        await Promise.resolve()
          .then(options.onImported)
          .catch(() => undefined);
      } else if (outcome === false) {
        status.textContent = providerCopy(locale).failure;
        status.setAttribute("role", "alert");
      }
    } finally {
      busy = false;
      await refresh();
    }
  };

  const render = (): void => {
    const copy = providerCopy(locale);
    actionButton = null;
    if (
      plan === null ||
      (plan.changes.length === 0 && plan.problems.length === 0)
    ) {
      block.replaceChildren();
      block.hidden = true;
      return;
    }

    const title = document.createElement("h3");
    title.textContent = copy.settingsImportTitle;
    const intro = document.createElement("p");
    intro.className = "field-help";
    intro.textContent = copy.settingsImportIntro;

    const list = document.createElement("ul");
    list.className = "settings-import-changes";
    for (const change of plan.changes) {
      const item = document.createElement("li");
      item.textContent = changeText(locale, change);
      if (change.skipped === "fixed") {
        const note = document.createElement("span");
        note.className = "field-help";
        note.textContent = organizationCopy(locale).administered;
        item.append(note);
      }
      list.append(item);
    }

    const nodes: HTMLElement[] = [title, intro, list];

    const fullCount = plan.changes.filter(
      (change) => change.skipped === "full",
    ).length;
    if (fullCount > 0) {
      const full = document.createElement("p");
      full.className = "field-help";
      full.textContent = organizationCopy(locale).skipped(fullCount);
      nodes.push(full);
    }

    for (const problem of plan.problems) {
      const error = document.createElement("p");
      error.className = "field-error";
      error.textContent = copy.settingsImportProblem(problemWhere(problem));
      nodes.push(error);
    }

    if (Object.keys(plan.patch).length > 0) {
      const button = document.createElement("button");
      button.id = "settings-import-action";
      button.type = "button";
      button.textContent = copy.settingsImportAction;
      button.disabled = busy;
      button.addEventListener("click", () => {
        void importNow();
      });
      actionButton = button;
      nodes.push(button);
    }

    block.hidden = false;
    block.replaceChildren(...nodes);
  };

  const refresh = async (): Promise<void> => {
    const mine = ++generation;
    const current = manual;
    const currentMarks = marks;
    if (current === null) {
      plan = null;
      render();
      return;
    }
    let settings: UiSettings;
    try {
      settings = await options.readSettings();
    } catch {
      if (mine === generation) {
        plan = null;
        render();
      }
      return;
    }
    if (mine !== generation) return;
    plan = planSettingsImport(readSettingsIni(current), settings, currentMarks);
    render();
  };

  return {
    element,
    setLocale(next) {
      locale = next;
      render();
    },
    setManualConfiguration(parsed) {
      manual = parsed;
      void refresh();
    },
    setAdministered(next) {
      marks = next;
      void refresh();
    },
    refresh,
  };
};
