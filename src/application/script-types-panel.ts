import { scriptTypesPathOf, scriptTypesSourceOf } from "../domain/script-types";
import { createOptionsHelp } from "./options-help";
import { providerCopy } from "./provider-ui";
import type { Locale } from "../domain/locale";
import { paintScript } from "./script-editor-highlight";

export interface ScriptTypesPanel {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  followHeightOf(editor: HTMLElement): void;
  remeasure(): void;
}

export const createScriptTypesPanel = (options: {
  locale: Locale;
}): ScriptTypesPanel => {
  const element = document.createElement("aside");
  element.id = "options-script-types";
  element.className = "script-types";

  const title = document.createElement("h3");
  title.id = "options-script-types-title";
  element.setAttribute("aria-labelledby", title.id);
  const help = createOptionsHelp("options-help-script-types", []);
  const titleRow = document.createElement("div");
  titleRow.className = "options-help-row";
  titleRow.append(title, help.element);
  const file = document.createElement("p");
  file.className = "field-help script-types-file";

  const frame = document.createElement("div");
  frame.className = "script-types-frame";
  frame.tabIndex = 0;
  const source = document.createElement("pre");
  source.className = "script-types-source";
  frame.append(source);

  element.append(titleRow, file, frame);

  let heightObserver: ResizeObserver | null = null;
  let syncHeight: () => void = () => undefined;

  const followHeightOf = (editor: HTMLElement): void => {
    const sync = (): void => {
      const editorBox = editor.getBoundingClientRect();
      const frameBox = frame.getBoundingClientRect();
      if (editorBox.height === 0 || frameBox.left < editorBox.right) {
        frame.style.removeProperty("height");
        return;
      }
      frame.style.setProperty(
        "height",
        `${Math.max(0, Math.round(editorBox.bottom - frameBox.top))}px`,
      );
    };
    syncHeight = sync;
    sync();
    if (typeof ResizeObserver === "undefined") return;
    heightObserver?.disconnect();
    heightObserver = new ResizeObserver(sync);
    heightObserver.observe(editor);
  };

  const setLocale = (locale: Locale): void => {
    const text = providerCopy(locale);
    title.textContent = text.scriptTypesTitle;
    help.setText(
      text.helpButtonLabel(text.scriptTypesTitle),
      text.scriptTypesHelp,
    );
    file.textContent = text.scriptTypesFile(scriptTypesPathOf(locale));
    paintScript(source, scriptTypesSourceOf(locale));
  };
  setLocale(options.locale);

  return {
    element,
    setLocale,
    followHeightOf,
    remeasure: () => {
      syncHeight();
    },
  };
};
