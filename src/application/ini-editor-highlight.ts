import {
  iniSectionBlocks,
  scanIniLines,
  type IniLine,
} from "../domain/ini-lines";
import { attachEditorOverlay, type EditorOverlay } from "./editor-overlay";

export interface IniHighlightPorts {
  isLinked: (section: NonNullable<IniLine["section"]>) => boolean;
  mark: () => string;
}

const plainSegment = (lines: string[]): Node =>
  document.createTextNode(lines.join("\n") + "\n");

const linkedSegment = (lines: string[], mark: string): HTMLElement => {
  const span = document.createElement("span");
  span.className = "ini-linked";
  const text = document.createElement("span");
  text.className = "ini-linked-text";
  text.textContent = lines.join("\n") + "\n";
  const label = document.createElement("span");
  label.className = "ini-linked-mark";
  label.textContent = mark;
  span.append(text, label);
  return span;
};

export const paintIniLinked = (
  target: HTMLElement,
  source: string,
  ports: IniHighlightPorts,
): void => {
  const lines = source.split("\n");
  const blocks = iniSectionBlocks(scanIniLines(source));
  const segments: Node[] = [];
  let next = 0;

  for (const block of blocks) {
    if (!ports.isLinked(block.section)) continue;
    if (block.header > next)
      segments.push(plainSegment(lines.slice(next, block.header)));
    segments.push(
      linkedSegment(lines.slice(block.header, block.end + 1), ports.mark()),
    );
    next = block.end + 1;
  }

  if (lines.length > next) segments.push(plainSegment(lines.slice(next)));
  target.replaceChildren(...segments);
};

export const attachIniHighlight = (
  textarea: HTMLTextAreaElement,
  ports: IniHighlightPorts,
): EditorOverlay =>
  attachEditorOverlay(
    textarea,
    {
      frame: "ini-editor",
      layer: "ini-editor-layer",
      input: "ini-editor-input",
    },
    (layer, value) => paintIniLinked(layer, value, ports),
  );
