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
import { createGuideLink } from "./guide-link";
import {
  createOptionsHelp,
  type HelpAnimation,
  type OptionsHelp,
} from "./options-help";
import { providerCopy } from "./provider-ui";

const ENHANCEMENT_ANIMATIONS: Partial<
  Record<ConsoleEnhancement, HelpAnimation>
> = {
  tabGrouping: "tab-grouping",
  resumePrompt: "resume",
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
  const guide = createGuideLink(locale, "settings#console");
  const titleRow = document.createElement("div");
  titleRow.className = "options-row";
  titleRow.append(title, guide.element);
  section.append(titleRow);

  const boxes = new Map<ConsoleEnhancement, HTMLInputElement>();
  const captions = new Map<ConsoleEnhancement, HTMLSpanElement>();
  const labels = new Map<ConsoleEnhancement, HTMLLabelElement>();
  const optionsHelps = new Map<ConsoleEnhancement, OptionsHelp>();
  for (const name of CONSOLE_ENHANCEMENTS) {
    const field = document.createElement("div");
    field.className = "options-field options-check options-row";
    const label = document.createElement("label");
    label.htmlFor = `options-console-${name}`;
    const box = document.createElement("input");
    box.id = label.htmlFor;
    box.type = "checkbox";
    box.checked = enhancements[name];
    const caption = document.createElement("span");
    const helpId = `options-help-console-${name}`;
    box.setAttribute("aria-describedby", `${helpId}-text`);
    box.addEventListener("change", () => {
      enhancements = { ...enhancements, [name]: box.checked };
      options.onConsoleEnhancementsChange(enhancements);
    });
    boxes.set(name, box);
    labels.set(name, label);
    captions.set(name, caption);
    label.append(box, caption);
    const animation = ENHANCEMENT_ANIMATIONS[name];
    const optionsHelp = createOptionsHelp(
      helpId,
      animation === undefined ? [] : [animation],
    );
    optionsHelps.set(name, optionsHelp);
    field.append(label, optionsHelp.element);
    section.append(field);
  }

  const applyLocale = (): void => {
    const text = providerCopy(locale);
    title.textContent = text.sectionConsole;
    guide.setLocale(locale);
    for (const name of CONSOLE_ENHANCEMENTS) {
      const caption = captions.get(name);
      if (caption) caption.textContent = text.consoleEnhancementNames[name];
      optionsHelps
        .get(name)
        ?.setText(
          text.helpButtonLabel(text.consoleEnhancementNames[name]),
          text.consoleEnhancementHelp[name],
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
