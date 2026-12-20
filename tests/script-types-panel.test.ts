import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createScriptTypesPanel } from "../src/application/script-types-panel";
import { providerCopy } from "../src/application/provider-ui";
import {
  scriptTypesPathOf,
  scriptTypesSourceOf,
} from "../src/domain/script-types";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

// WHAT THE EDITOR CANNOT SAY, THE PANEL BESIDE IT DOES.
//
// The script is handed to `new Function` as it stands, so it cannot carry a
// type annotation and the question "what do I return?" had no answer on screen.
// The answer is the shipped `.d.ts`, verbatim — and verbatim is the whole
// point: a paraphrase written for this panel is a second copy of a vocabulary
// that already needs a test to keep it honest.

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const textOf = (element: FakeElement): string =>
  element.children.length === 0
    ? (element.textContent ?? "")
    : element.children.map(textOf).join("");

const panelOf = (locale: "en" | "ja" = "en") =>
  createScriptTypesPanel({ locale }) as unknown as {
    element: FakeElement;
    setLocale: (locale: "en" | "ja") => void;
    followHeightOf: (editor: unknown) => void;
  };

const sourceOf = (panel: { element: FakeElement }): FakeElement =>
  panel.element.querySelectorAll("pre")[0];

describe("The type reference beside the script editor", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  it("shows the shipped declaration file and not a copy of it", () => {
    const source = sourceOf(panelOf());

    expect(source).toBeDefined();
    // Character for character. A reference that drops a line is a reference
    // that answers a question wrongly rather than not at all.
    expect(textOf(source)).toBe(`${scriptTypesSourceOf("en")}\n`);
    expect(scriptTypesSourceOf("en")).toBe(read(scriptTypesPathOf("en")));
  });

  // THE ROW IS AS TALL AS THE EDITOR, NOT AS TALL AS THE TYPES.
  //
  // Measured 2026-08-07 on the first build: a 551px editor beside a 4128px
  // column of types, which pushed the save button four screens below the box it
  // belongs to. The fix is a box that states its own height and scrolls the
  // text inside it, so losing either half brings the four screens back.
  it("puts the text in a box that states its height rather than taking it", () => {
    const panel = panelOf();
    const frame = panel.element.children.at(-1)!;
    const css = read("src/options.css");

    expect(frame.className).toBe("script-types-frame");
    expect(frame.children).toContain(sourceOf(panel));
    expect(sourceOf(panel).className).toBe("script-types-source");
    expect(css).toMatch(
      /\.script-types-frame \{[^}]*height: 60vh;[^}]*overflow: auto;/,
    );
    // And nothing in the text's own rule may give it a height again.
    expect(css).not.toMatch(/\.script-types-source \{[^}]*(?<!min-)height:/);
  });

  // The height is the editor's, which only the running page knows: the reader
  // drags the editor's handle and the reference has to end where it ends.
  it("matches the editor beside it, and lets go once they have stacked", () => {
    const panel = panelOf();
    const frame = panel.element.children.at(-1)! as FakeElement & {
      getBoundingClientRect: () => Record<string, number>;
    };
    frame.getBoundingClientRect = () => ({ left: 600, top: 100 });

    panel.followHeightOf({
      getBoundingClientRect: () => ({ right: 560, bottom: 700, height: 600 }),
    });
    expect(frame.style.properties.get("height")).toBe("600px");

    // An editor of no height is one the browser has not laid out yet — the
    // section is hidden until its tab is picked — and copying that leaves a
    // reference of no height that nothing later corrects.
    panel.followHeightOf({
      getBoundingClientRect: () => ({ right: 560, bottom: 0, height: 0 }),
    });
    expect(frame.style.properties.has("height")).toBe(false);

    // Stacked: the reference starts where the editor does, so there is nothing
    // beside it to match and the stylesheet's own height is what applies.
    frame.getBoundingClientRect = () => ({ left: 100, top: 800 });
    panel.followHeightOf({
      getBoundingClientRect: () => ({ right: 900, bottom: 700, height: 600 }),
    });
    expect(frame.style.properties.has("height")).toBe(false);
  });

  it("colours it with the same scanner the editor uses", () => {
    const source = sourceOf(panelOf());
    const kinds = new Set(
      source.children.map((child) => child.className).filter(Boolean),
    );

    expect(kinds.has("script-token-comment")).toBe(true);
    expect(kinds.has("script-token-keyword")).toBe(true);
  });

  it("says where the file is, so it can be copied next to a script", () => {
    const text = panelOf()
      .element.children.map((child) => child.textContent ?? "")
      .join(" ");

    expect(text).toContain(scriptTypesPathOf("en"));
  });

  // THE REFERENCE IS TRANSLATED, NOT JUST ITS HEADING.
  //
  // A page set to Japanese that answers "what do I return?" in English answers
  // it to somebody who did not ask in English. Both files are shipped, so the
  // switch is the whole text — and the path shown has to switch with it, or the
  // `/// <reference>` line the header tells the reader to write points at a
  // file they never opened.
  it("switches the whole reference with the page's language", () => {
    const panel = panelOf("en");

    panel.setLocale("ja");

    expect(textOf(sourceOf(panel))).toBe(`${scriptTypesSourceOf("ja")}\n`);
    const textsIn = (node: FakeElement): string[] => [
      node.textContent ?? "",
      ...node.children.flatMap(textsIn),
    ];
    const around = panel.element.children.flatMap(textsIn).join(" ");
    expect(around).toContain(providerCopy("ja").scriptTypesTitle);
    expect(around).toContain(scriptTypesPathOf("ja"));
    expect(around).not.toContain(scriptTypesPathOf("en"));

    // The same element throughout: a reference rebuilt on every language change
    // is one that loses the reader's place in two hundred lines of types.
    const source = sourceOf(panel);
    panel.setLocale("en");
    expect(sourceOf(panel)).toBe(source);
    expect(textOf(sourceOf(panel))).toBe(`${scriptTypesSourceOf("en")}\n`);
  });
});
