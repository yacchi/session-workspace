export interface EditorOverlayClasses {
  frame: string;
  layer: string;
  input: string;
}

export interface EditorOverlay {
  refresh(): void;
}

export const attachEditorOverlay = (
  textarea: HTMLTextAreaElement,
  classes: EditorOverlayClasses,
  paint: (layer: HTMLElement, value: string) => void,
): EditorOverlay => {
  const parent = textarea.parentElement;
  if (!parent) return { refresh: () => undefined };

  const frame = document.createElement("div");
  frame.className = classes.frame;
  const layer = document.createElement("pre");
  layer.className = classes.layer;
  layer.setAttribute("aria-hidden", "true");

  parent.insertBefore(frame, textarea);
  frame.append(layer, textarea);
  textarea.classList.add(classes.input);

  const copyScroll = (): void => {
    layer.scrollTop = textarea.scrollTop;
    layer.scrollLeft = textarea.scrollLeft;
  };

  const refresh = (): void => {
    paint(layer, textarea.value);
    copyScroll();
  };

  textarea.addEventListener("input", refresh);
  textarea.addEventListener("scroll", copyScroll);
  refresh();
  return { refresh };
};
