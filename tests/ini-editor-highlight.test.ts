import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fc from "fast-check";

import {
  attachIniHighlight,
  paintIniLinked,
  type IniHighlightPorts,
} from "../src/application/ini-editor-highlight";
import type { IniSectionType } from "../src/domain/ini";
import {
  iniSectionBlocks,
  scanIniLines,
  type IniLine,
} from "../src/domain/ini-lines";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

type Section = NonNullable<IniLine["section"]>;

const root = resolve(import.meta.dirname, "..");
const optionsCss = readFileSync(resolve(root, "src/options.css"), "utf8");

const normalize = (text: string): string => text.replace(/\s+/g, " ").trim();

const childrenOf = (node: unknown): FakeElement[] =>
  (node as FakeElement).children;

const newTarget = (): HTMLElement =>
  document.createElement("pre") as unknown as HTMLElement;

const typesLinked =
  (types: ReadonlyArray<IniSectionType | null>) =>
  (section: Section): boolean =>
    types.includes(section.type);

const ports = (
  isLinked: (section: Section) => boolean,
  mark: () => string = () => "Synced",
): IniHighlightPorts => ({ isLinked, mark });

const paint = (
  source: string,
  isLinked: (section: Section) => boolean,
  mark?: () => string,
): FakeElement[] => {
  const target = newTarget();
  paintIniLinked(target, source, ports(isLinked, mark));
  return childrenOf(target);
};

const isText = (node: FakeElement): boolean => node.tagName === "#text";

const linkedIn = (layer: unknown): number =>
  childrenOf(layer).filter((node) => node.className === "ini-linked").length;

const linkedText = (node: FakeElement): FakeElement => childrenOf(node)[0];

beforeEach(() => {
  installFakeDocument();
});

afterEach(() => {
  removeFakeDocument();
});

describe("paintIniLinked", () => {
  const corpLinked = (section: Section): boolean =>
    section.type === "sso-session" && section.name === "corp";

  it("tints the linked section and leaves the rest as one plain run", () => {
    const source =
      "[sso-session corp]\nsso_start_url = https://example\n\n[profile dev]\nregion = us-east-1\n";
    const nodes = paint(source, corpLinked);

    expect(nodes).toHaveLength(2);
    const [linked, plain] = nodes;
    expect(linked.tagName).toBe("span");
    expect(linked.className).toBe("ini-linked");
    expect(childrenOf(linked).map((child) => child.className)).toEqual([
      "ini-linked-text",
      "ini-linked-mark",
    ]);
    expect(linkedText(linked).textContent).toBe(
      "[sso-session corp]\nsso_start_url = https://example\n",
    );
    expect(childrenOf(linked)[1].textContent).toBe("Synced");
    expect(isText(plain)).toBe(true);
    expect(plain.textContent).toBe("\n[profile dev]\nregion = us-east-1\n\n");
  });

  it("paints the whole source as one plain run when nothing is linked", () => {
    const source =
      "[sso-session corp]\nsso_start_url = https://example\n\n[profile dev]\nregion = us-east-1\n";
    const nodes = paint(source, () => false);

    expect(nodes).toHaveLength(1);
    expect(isText(nodes[0])).toBe(true);
    expect(nodes[0].textContent).toBe(source + "\n");
  });

  it("paints an empty source as a single newline", () => {
    const nodes = paint("", () => true);

    expect(nodes).toHaveLength(1);
    expect(isText(nodes[0])).toBe(true);
    expect(nodes[0].textContent).toBe("\n");
  });

  it("keeps the raw BOM and carriage returns of linked lines", () => {
    const source = "\uFEFF[sws-settings]\r\nregion = us-east-1\r\n";
    const nodes = paint(source, typesLinked(["sws-settings"]));

    expect(nodes).toHaveLength(2);
    expect(linkedText(nodes[0]).textContent).toBe(
      "\uFEFF[sws-settings]\r\nregion = us-east-1\r\n",
    );
    expect(nodes[1].textContent).toBe("\n");
  });

  it("leaves a comment after the last key outside the linked section", () => {
    const nodes = paint(
      "[sws-tag Prod]\n# note\nk = v\n# after",
      typesLinked(["sws-tag"]),
    );

    expect(nodes).toHaveLength(2);
    expect(nodes[0].className).toBe("ini-linked");
    expect(linkedText(nodes[0]).textContent).toBe(
      "[sws-tag Prod]\n# note\nk = v\n",
    );
    expect(nodes[1].textContent).toBe("# after\n");
  });

  it("paints two adjacent linked sections with no text node between or after them", () => {
    const nodes = paint(
      "[sso-session a]\nk = v\n[sso-session b]",
      typesLinked(["sso-session"]),
    );

    expect(nodes.map((node) => node.className)).toEqual([
      "ini-linked",
      "ini-linked",
    ]);
    expect(linkedText(nodes[0]).textContent).toBe("[sso-session a]\nk = v\n");
    expect(linkedText(nodes[1]).textContent).toBe("[sso-session b]\n");
  });

  it("places a linked section after a plain run", () => {
    const nodes = paint("k = v\n[sws-tag x]", typesLinked(["sws-tag"]));

    expect(nodes).toHaveLength(2);
    expect(isText(nodes[0])).toBe(true);
    expect(nodes[0].textContent).toBe("k = v\n");
    expect(nodes[1].className).toBe("ini-linked");
    expect(linkedText(nodes[1]).textContent).toBe("[sws-tag x]\n");
  });

  it("reads the mark at paint time, so a repaint shows the current mark", () => {
    let mark = "Synced";
    const target = newTarget();
    const source = "[sws-settings]\nregion = us-east-1\n";
    const isLinked = typesLinked(["sws-settings"]);

    paintIniLinked(
      target,
      source,
      ports(isLinked, () => mark),
    );
    expect(childrenOf(childrenOf(target)[0])[1].textContent).toBe("Synced");

    mark = "同期";
    paintIniLinked(
      target,
      source,
      ports(isLinked, () => mark),
    );
    expect(childrenOf(childrenOf(target)[0])[1].textContent).toBe("同期");
  });

  it("keeps the source text intact and the segments well formed for any mix of lines", () => {
    const lines = [
      "[sso-session corp]",
      "[sws-tag Prod]",
      "[sws-settings]",
      "[profile dev]",
      "[bad",
      "region = us-east-1",
      "region = us-east-1\r",
      "  continued",
      "# note",
      "",
      "junk",
      "\uFEFF[sws-tag x]",
    ];
    const linkable: ReadonlyArray<IniSectionType | null> = [
      "sso-session",
      "sws-tag",
      "sws-settings",
      null,
    ];

    fc.assert(
      fc.property(
        fc.array(fc.constantFrom(...lines)),
        fc.subarray([...linkable]),
        (picked, types) => {
          const source = picked.join("\n");
          const isLinked = typesLinked(types);
          const nodes = paint(source, isLinked);

          const painted = nodes
            .map((node) =>
              isText(node) ? node.textContent : linkedText(node).textContent,
            )
            .join("");
          expect(painted).toBe(source + "\n");

          for (const node of nodes) {
            const text = isText(node)
              ? node.textContent
              : linkedText(node).textContent;
            expect(text).not.toBe("");
            expect(text?.endsWith("\n")).toBe(true);
            if (!isText(node)) {
              expect(childrenOf(node).map((child) => child.className)).toEqual([
                "ini-linked-text",
                "ini-linked-mark",
              ]);
            }
          }

          nodes.forEach((node, index) => {
            if (index === 0 || !isText(node)) return;
            expect(isText(nodes[index - 1])).toBe(false);
          });

          const linkedBlocks = iniSectionBlocks(scanIniLines(source)).filter(
            (block) => isLinked(block.section),
          );
          expect(
            nodes.filter((node) => node.className === "ini-linked"),
          ).toHaveLength(linkedBlocks.length);
        },
      ),
    );
  });
});

describe("attachIniHighlight", () => {
  const mountTextarea = (value: string) => {
    const inserted: FakeElement[] = [];
    const parent = {
      insertBefore: (node: FakeElement) => {
        inserted.push(node);
      },
    };
    const textarea = Object.assign(new FakeElement("textarea"), {
      parentElement: parent,
      scrollTop: 0,
      scrollLeft: 0,
      value,
    });
    return { textarea: textarea as unknown as HTMLTextAreaElement, inserted };
  };

  it("wraps the textarea in the frame, paints the layer and repaints on input and refresh", () => {
    const source = "[sws-tag Prod]\nk = v\n";
    const { textarea, inserted } = mountTextarea(source);
    const overlay = attachIniHighlight(
      textarea,
      ports(typesLinked(["sws-tag"])),
    );

    const frame = inserted[0];
    expect(frame.className).toBe("ini-editor");
    const layer = childrenOf(frame)[0];
    expect(layer.className).toBe("ini-editor-layer");
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(childrenOf(frame)[1]).toBe(textarea as unknown as FakeElement);
    expect(
      (textarea as unknown as FakeElement).classList.contains(
        "ini-editor-input",
      ),
    ).toBe(true);
    expect(linkedIn(layer)).toBe(1);

    textarea.value = "k = v\n";
    (textarea as unknown as FakeElement).dispatch("input");
    expect(linkedIn(layer)).toBe(0);

    textarea.value = source;
    overlay.refresh();
    expect(linkedIn(layer)).toBe(1);
  });
});

describe("the options stylesheet for the INI editor", () => {
  const rules = optionsCss.replace(/\/\*[\s\S]*?\*\//g, "");
  const flat = normalize(rules);

  const bodyOf = (selector: string): string => {
    const found = rules
      .split("}")
      .map((rule) => rule.split("{"))
      .find(([head = ""]) => normalize(head) === selector);
    expect(found, selector).toBeDefined();
    return normalize(found?.[1] ?? "");
  };

  it("lets the frame own the height and the vertical resize", () => {
    const frame = bodyOf(".ini-editor");
    expect(frame).toContain("display: grid;");
    expect(frame).toContain("overflow: hidden;");
    expect(frame).toContain("resize: vertical;");
    expect(frame).toContain("flex: 1 1 auto;");
    expect(frame).toMatch(/min-height: \d+px;/);
    expect(flat).toMatch(
      /@media \(max-width: 720px\) \{ \.ini-editor \{ min-height: 260px; \} \}/,
    );
  });

  it("keeps the paint layer as a zero-height, transparent-text layer that takes no pointer input", () => {
    const layer = bodyOf(".ini-editor > .ini-editor-layer");
    expect(layer).toContain("height: 0;");
    expect(layer).toContain("min-height: 100%;");
    expect(layer).toContain("box-sizing: border-box;");
    expect(layer).toContain("pointer-events: none;");
    expect(layer).toContain("color: transparent;");
  });

  it("leaves the textarea's own text visible and cancels its resize", () => {
    const input = bodyOf(".ini-editor > .ini-editor-input");
    expect(input).toContain("resize: none;");
    expect(input).toContain("background: transparent;");
    expect(input).not.toContain("color: transparent;");
  });

  it("tints linked sections and stacks their text and mark in one cell", () => {
    expect(bodyOf(".ini-linked")).toContain("display: grid;");
    expect(bodyOf(".ini-linked")).toContain(
      "background: var(--arw-accent-soft);",
    );
    expect(
      bodyOf(".ini-linked > .ini-linked-text, .ini-linked > .ini-linked-mark"),
    ).toContain("grid-area: 1 / 1;");
  });

  it("keeps the mark on one 18px line at the top right of the section", () => {
    const mark = bodyOf(".ini-linked > .ini-linked-mark");
    expect(mark).toContain("justify-self: end;");
    expect(mark).toContain("line-height: 18px;");
    expect(mark).toContain("color: var(--arw-accent);");
  });

  it("never positions the editor elements absolutely", () => {
    expect(flat).not.toContain("position: absolute");
  });
});
