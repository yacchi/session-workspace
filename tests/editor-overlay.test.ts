import { afterEach, describe, expect, it } from "vitest";
import { attachEditorOverlay } from "../src/application/editor-overlay";
import { attachScriptHighlight } from "../src/application/script-editor-highlight";
import { FakeElement } from "./fake-dom";

class OverlayElement extends FakeElement {
  parentElement: OverlayElement | null | undefined = undefined;
  scrollTop = 0;
  scrollLeft = 0;

  override append(...nodes: OverlayElement[]): void {
    for (const node of nodes) {
      const previous = node.parentElement;
      if (previous)
        previous.children.splice(previous.children.indexOf(node), 1);
      node.parentElement = this;
    }
    super.append(...nodes);
  }

  insertBefore(node: OverlayElement, reference: OverlayElement): void {
    const previous = node.parentElement;
    if (previous) previous.children.splice(previous.children.indexOf(node), 1);
    node.parentElement = this;
    this.children.splice(this.children.indexOf(reference), 0, node);
  }
}

const textNode = (text: string): OverlayElement => {
  const node = new OverlayElement("#text");
  node.textContent = text;
  return node;
};

const installDocument = (): void => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      createElement: (tag: string) => new OverlayElement(tag),
      createTextNode: textNode,
    },
  });
};

const setup = (): {
  parent: OverlayElement;
  before: OverlayElement;
  textarea: OverlayElement;
  after: OverlayElement;
} => {
  const parent = new OverlayElement("div");
  const before = new OverlayElement("label");
  const textarea = new OverlayElement("textarea");
  const after = new OverlayElement("p");
  parent.append(before, textarea, after);
  textarea.value = "";
  return { parent, before, textarea, after };
};

const classes = { frame: "frame", layer: "layer", input: "input" };

const asTextarea = (element: OverlayElement): HTMLTextAreaElement =>
  element as unknown as HTMLTextAreaElement;

const frameOf = (parent: FakeElement): OverlayElement =>
  parent.children[1] as OverlayElement;

const layerOf = (frame: FakeElement): OverlayElement =>
  frame.children[0] as OverlayElement;

afterEach(() => {
  Reflect.deleteProperty(globalThis, "document");
});

describe("attachEditorOverlay", () => {
  it("moves the textarea into a frame inserted where it was", () => {
    installDocument();
    const { parent, before, textarea, after } = setup();

    attachEditorOverlay(asTextarea(textarea), classes, () => undefined);

    const frame = frameOf(parent);
    expect(parent.children).toEqual([before, frame, after]);
    expect(frame.children[1]).toBe(textarea);
    expect(layerOf(frame).tagName).toBe("pre");
    expect(textarea.parentElement).toBe(frame);
  });

  it("applies the class names from the classes argument", () => {
    installDocument();
    const { parent, textarea } = setup();

    attachEditorOverlay(asTextarea(textarea), classes, () => undefined);

    const frame = frameOf(parent);
    const layer = layerOf(frame);
    expect(frame.className).toBe("frame");
    expect(layer.className).toBe("layer");
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(textarea.classList.contains("input")).toBe(true);
  });

  it("paints on attach, on input and on refresh with the current value", () => {
    installDocument();
    const { textarea } = setup();
    const painted: string[] = [];
    const paint = (_layer: HTMLElement, value: string): void => {
      painted.push(value);
    };

    textarea.value = "first";
    const overlay = attachEditorOverlay(asTextarea(textarea), classes, paint);
    expect(painted).toEqual(["first"]);

    textarea.value = "second";
    textarea.dispatch("input");
    expect(painted).toEqual(["first", "second"]);

    textarea.value = "third";
    overlay.refresh();
    expect(painted).toEqual(["first", "second", "third"]);
  });

  it("copies scroll position to the layer when the textarea scrolls", () => {
    installDocument();
    const { parent, textarea } = setup();
    attachEditorOverlay(asTextarea(textarea), classes, () => undefined);
    const layer = layerOf(frameOf(parent));

    textarea.scrollTop = 30;
    textarea.scrollLeft = 7;
    textarea.dispatch("scroll");

    expect(layer.scrollTop).toBe(30);
    expect(layer.scrollLeft).toBe(7);
  });

  it("copies scroll position to the layer on refresh", () => {
    installDocument();
    const { parent, textarea } = setup();
    const overlay = attachEditorOverlay(
      asTextarea(textarea),
      classes,
      () => undefined,
    );
    const layer = layerOf(frameOf(parent));

    textarea.scrollTop = 12;
    overlay.refresh();

    expect(layer.scrollTop).toBe(12);
  });

  it("does nothing when the textarea has no parent element", () => {
    const created: string[] = [];
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value: {
        createElement: (tag: string) => {
          created.push(tag);
          return new OverlayElement(tag);
        },
      },
    });
    const paints: string[] = [];
    const orphan = new OverlayElement("textarea");
    orphan.value = "orphan";

    const overlay = attachEditorOverlay(asTextarea(orphan), classes, () => {
      paints.push("painted");
    });
    overlay.refresh();

    expect(paints).toEqual([]);
    expect(created).toEqual([]);
    expect(orphan.listeners.size).toBe(0);
    expect(orphan.classList.contains("input")).toBe(false);
  });

  it("treats a null parent element as no parent", () => {
    installDocument();
    const orphan = new OverlayElement("textarea");
    orphan.parentElement = null;
    const paints: string[] = [];

    const overlay = attachEditorOverlay(asTextarea(orphan), classes, () => {
      paints.push("painted");
    });
    overlay.refresh();

    expect(paints).toEqual([]);
    expect(orphan.listeners.size).toBe(0);
  });
});

describe("attachScriptHighlight", () => {
  it("uses the script editor class names and paints the script tokens", () => {
    installDocument();
    const { parent, textarea } = setup();
    textarea.value = "x";

    attachScriptHighlight(asTextarea(textarea));

    const frame = frameOf(parent);
    const layer = layerOf(frame);
    expect(frame.className).toBe("script-editor");
    expect(layer.className).toBe("script-editor-layer");
    expect(textarea.classList.contains("script-editor-input")).toBe(true);
    expect(layer.children[layer.children.length - 1].textContent).toBe("\n");
  });
});
