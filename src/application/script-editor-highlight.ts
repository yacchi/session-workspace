import { scanScript } from "../domain/script-highlight";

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
): HighlightedScriptEditor => {
  const parent = textarea.parentElement;
  if (!parent) return { refresh: () => undefined };

  const frame = document.createElement("div");
  frame.className = "script-editor";
  const layer = document.createElement("pre");
  layer.className = "script-editor-layer";
  layer.setAttribute("aria-hidden", "true");

  parent.insertBefore(frame, textarea);
  frame.append(layer, textarea);
  textarea.classList.add("script-editor-input");

  const refresh = (): void => {
    paintScript(layer, textarea.value);
  };

  textarea.addEventListener("input", refresh);
  textarea.addEventListener("scroll", () => {
    layer.scrollTop = textarea.scrollTop;
    layer.scrollLeft = textarea.scrollLeft;
  });
  refresh();
  return { refresh };
};
