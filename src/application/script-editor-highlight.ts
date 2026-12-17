import { scanScript } from "../domain/script-highlight";
import { attachEditorOverlay } from "./editor-overlay";

export const paintScript = (target: Element, source: string): void => {
  target.replaceChildren(
    ...scanScript(source).map((token) => {
      const span = document.createElement("span");
      span.className = `script-token-${token.kind}`;
      span.textContent = token.text;
      return span;
    }),
    document.createTextNode("\n"),
  );
};

export interface HighlightedScriptEditor {
  refresh(): void;
}

export const attachScriptHighlight = (
  textarea: HTMLTextAreaElement,
): HighlightedScriptEditor =>
  attachEditorOverlay(
    textarea,
    {
      frame: "script-editor",
      layer: "script-editor-layer",
      input: "script-editor-input",
    },
    paintScript,
  );
