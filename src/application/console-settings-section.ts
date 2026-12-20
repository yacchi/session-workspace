import {
  CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancement,
  type ConsoleEnhancements,
} from "../domain/console-enhancements";
import {
  NO_ORGANIZATION_MARKS,
  type OrganizationMarks,
} from "../domain/organization-record";
import type { Locale } from "../domain/locale";
import { markAdministered, organizationCopy } from "./organization-copy";
import { createOptionsDetail } from "./options-detail";
import {
  createOptionsHelp,
  type HelpAnimation,
  type OptionsHelp,
} from "./options-help";
import { providerCopy, type ProviderCopy } from "./provider-ui";

const ENHANCEMENT_HELP: Partial<
  Record<
    ConsoleEnhancement,
    { animation: HelpAnimation; body: (text: ProviderCopy) => string }
  >
> = {
  tabGrouping: {
    animation: "tab-grouping",
    body: (text) => text.consoleEnhancementDetail.tabGrouping ?? "",
  },
  resumePrompt: {
    animation: "resume",
    body: (text) => text.featureHelp.resume,
  },
};

export interface ConsoleSettingsSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setConsoleEnhancements(value: ConsoleEnhancements): void;
  setAdministered(marks: OrganizationMarks): void;
}

export const createConsoleSettingsSection = (options: {
  locale: Locale;
  consoleEnhancements: ConsoleEnhancements;
  onConsoleEnhancementsChange: (value: ConsoleEnhancements) => void;
}): ConsoleSettingsSection => {
  let locale = options.locale;
  let enhancements: ConsoleEnhancements = { ...options.consoleEnhancements };
  let marks: OrganizationMarks = NO_ORGANIZATION_MARKS;

  const section = document.createElement("section");
  section.id = "options-console";
  section.className = "options-section";
  section.setAttribute("aria-labelledby", "options-console-title");

  const title = document.createElement("h2");
  title.id = "options-console-title";
  const intro = document.createElement("p");
  intro.className = "options-intro";
  section.append(title, intro);

  const boxes = new Map<ConsoleEnhancement, HTMLInputElement>();
  const captions = new Map<ConsoleEnhancement, HTMLSpanElement>();
  const helps = new Map<ConsoleEnhancement, HTMLElement>();
  const labels = new Map<ConsoleEnhancement, HTMLLabelElement>();
  const details = new Map<
    ConsoleEnhancement,
    ReturnType<typeof createOptionsDetail>
  >();
  const optionsHelps = new Map<ConsoleEnhancement, OptionsHelp>();
  for (const name of CONSOLE_ENHANCEMENTS) {
    const field = document.createElement("div");
    field.className = "options-field options-check";
    const label = document.createElement("label");
    label.htmlFor = `options-console-${name}`;
    const box = document.createElement("input");
    box.id = label.htmlFor;
    box.type = "checkbox";
    box.checked = enhancements[name];
    const caption = document.createElement("span");
    const help = document.createElement("p");
    help.id = `${label.htmlFor}-help`;
    help.className = "field-help";
    box.setAttribute("aria-describedby", help.id);
    box.addEventListener("change", () => {
      enhancements = { ...enhancements, [name]: box.checked };
      options.onConsoleEnhancementsChange(enhancements);
    });
    boxes.set(name, box);
    labels.set(name, label);
    captions.set(name, caption);
    helps.set(name, help);
    label.append(box, caption);
    const entry = ENHANCEMENT_HELP[name];
    if (entry) {
      const optionsHelp = createOptionsHelp(`options-help-console-${name}`, [
        entry.animation,
      ]);
      optionsHelps.set(name, optionsHelp);
      field.append(label, optionsHelp.element, help);
    } else {
      const detail = createOptionsDetail();
      details.set(name, detail);
      field.append(label, help, detail.element);
    }
    section.append(field);
  }

  const applyLocale = (): void => {
    const text = providerCopy(locale);
    title.textContent = text.sectionConsole;
    intro.textContent = text.consoleEnhancementsHelp;
    for (const name of CONSOLE_ENHANCEMENTS) {
      const caption = captions.get(name);
      if (caption) caption.textContent = text.consoleEnhancementNames[name];
      const help = helps.get(name);
      if (help) help.textContent = text.consoleEnhancementHelp[name];
      const detail = details.get(name);
      if (detail)
        detail.setText(
          text.detailsSummary,
          text.consoleEnhancementDetail[name] ?? "",
        );
      const optionsHelp = optionsHelps.get(name);
      const entry = ENHANCEMENT_HELP[name];
      if (optionsHelp && entry)
        optionsHelp.setText(
          text.helpButtonLabel(text.consoleEnhancementNames[name]),
          entry.body(text),
        );
    }
  };
  const applyMarks = (): void => {
    const text = organizationCopy(locale).administered;
    for (const name of CONSOLE_ENHANCEMENTS) {
      const label = labels.get(name);
      const box = boxes.get(name);
      if (label && box)
        markAdministered(
          label,
          [box],
          marks.consoleEnhancements.has(name) ? text : null,
        );
    }
  };

  applyLocale();

  return {
    element: section,
    setLocale: (next) => {
      locale = next;
      applyLocale();
      applyMarks();
    },
    setConsoleEnhancements: (value) => {
      enhancements = { ...value };
      for (const name of CONSOLE_ENHANCEMENTS) {
        const box = boxes.get(name);
        if (box) box.checked = enhancements[name];
      }
    },
    setAdministered: (next) => {
      marks = next;
      applyMarks();
    },
  };
};
