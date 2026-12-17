import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import {
  HELP_ANIMATIONS,
  createOptionsDetail,
} from "../src/application/options-detail";
import { createConsoleSettingsSection } from "../src/application/console-settings-section";
import { createProviderListSection } from "../src/application/provider-list-section";
import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
} from "../src/domain/console-enhancements";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const assetPath = (file: string): string => resolve(root, "public/help", file);
const readAsset = (file: string): string =>
  readFileSync(assetPath(file), "utf8");

const ELEMENTS: readonly string[] = [
  "svg",
  "rect",
  "circle",
  "ellipse",
  "path",
  "line",
  "polyline",
  "polygon",
  "g",
  "defs",
  "use",
  "style",
];
const PALETTE: readonly string[] = [
  "#8a8f98",
  "#c0392b",
  "#d68910",
  "#1e8449",
  "#1a73e8",
];
const XMLNS = 'xmlns="http://www.w3.org/2000/svg"';

const attribute = (tag: string, name: string): string | undefined =>
  tag.match(new RegExp(`\\s${name}\\s*=\\s*["']([^"']*)["']`))?.[1];

const expectSharedFormat = (text: string): void => {
  expect(Buffer.byteLength(text, "utf8")).toBeLessThanOrEqual(6144);

  const svgTag = text.match(/<svg\b[^>]*>/)?.[0] ?? "";
  for (const attr of [
    XMLNS,
    'viewBox="0 0 320 160"',
    'width="320"',
    'height="160"',
  ])
    expect(svgTag).toContain(attr);

  const elements = [...text.matchAll(/<([A-Za-z][\w:.-]*)/g)].map((m) => m[1]);
  expect(elements.filter((tag) => !ELEMENTS.includes(tag))).toEqual([]);

  expect(text.replace(XMLNS, "")).not.toMatch(/https?:/);
  expect(text).not.toMatch(/\son[a-z]+\s*=/i);
  expect(text).not.toMatch(/url\(\s*(?!["']?#)/);

  const hrefs = [...text.matchAll(/\bhref\s*=\s*["']([^"']*)["']/g)].map(
    (m) => m[1],
  );
  expect(hrefs.filter((href) => !href.startsWith("#"))).toEqual([]);

  const fullCanvas = [...text.matchAll(/<rect\b[^>]*>/g)]
    .map((m) => m[0])
    .filter(
      (tag) =>
        ["320", "100%"].includes(attribute(tag, "width") ?? "") &&
        ["160", "100%"].includes(attribute(tag, "height") ?? ""),
    );
  expect(fullCanvas).toEqual([]);

  const colours = [
    ...text.matchAll(
      /(?:fill|stroke|stop-color)\s*[:=]\s*["']?\s*(#[0-9a-fA-F]{3,8})\b/g,
    ),
  ].map((m) => m[1].toLowerCase());
  expect(colours.filter((colour) => !PALETTE.includes(colour))).toEqual([]);
};

describe.each(HELP_ANIMATIONS)("help animation %s", (name) => {
  const animated = `${name}.svg`;
  const still = `${name}-still.svg`;

  it("ships an animation file and a still frame", () => {
    expect(existsSync(assetPath(animated))).toBe(true);
    expect(existsSync(assetPath(still))).toBe(true);
  });

  it("animates with a looping CSS keyframe animation", () => {
    const text = readAsset(animated);
    expectSharedFormat(text);
    expect(text.match(/<style\b/g)?.length).toBe(1);
    expect(text).toContain("@keyframes");
    expect(text).toMatch(/\banimation(?:-name)?\s*:/);
    expect(text).toContain("infinite");
  });

  it("holds a still frame with no animation", () => {
    const text = readAsset(still);
    expectSharedFormat(text);
    expect(text).not.toContain("@keyframes");
    expect(text).not.toMatch(/\banimation[\w-]*\s*:/);
    expect(text).not.toMatch(/<(?:animate|set)/);
  });
});

describe("options detail help animations", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  const tagNames = (node: FakeElement): string[] =>
    node.children.map((child) => child.tagName);

  it("adds nothing until the disclosure is first opened", () => {
    const detail = createOptionsDetail(["tag-listing", "tag-color"]);
    detail.setText("Details", "Body");
    const element = detail.element as unknown as FakeElement;
    expect(tagNames(element)).toEqual(["summary", "p"]);

    element.dispatch("toggle");
    expect(tagNames(element)).toEqual(["summary", "p"]);
  });

  it("adds one picture per animation on first opening, source before img", () => {
    const detail = createOptionsDetail(["tag-listing", "tag-color"]);
    detail.setText("Details", "Body");
    const element = detail.element as unknown as FakeElement;

    element.open = true;
    element.dispatch("toggle");
    expect(tagNames(element)).toEqual(["summary", "p", "picture", "picture"]);

    for (const [index, name] of (
      ["tag-listing", "tag-color"] as const
    ).entries()) {
      const picture = element.children[index + 2];
      expect(picture.className).toBe("options-detail-animation");
      expect(tagNames(picture)).toEqual(["source", "img"]);
      const [source, img] = picture.children;
      expect(source.getAttribute("media")).toBe(
        "(prefers-reduced-motion: reduce)",
      );
      expect(source.getAttribute("srcset")).toBe(`/help/${name}-still.svg`);
      expect(img.getAttribute("src")).toBe(`/help/${name}.svg`);
      expect(img.getAttribute("alt")).toBe("");
      expect(img.getAttribute("width")).toBe("320");
      expect(img.getAttribute("height")).toBe("160");
    }
  });

  it("does not add pictures again when reopened", () => {
    const detail = createOptionsDetail(["tag-listing", "tag-color"]);
    detail.setText("Details", "Body");
    const element = detail.element as unknown as FakeElement;

    element.open = true;
    element.dispatch("toggle");
    element.open = false;
    element.dispatch("toggle");
    element.open = true;
    element.dispatch("toggle");
    expect(tagNames(element)).toEqual(["summary", "p", "picture", "picture"]);
  });
});

const findField = (
  node: FakeElement,
  htmlFor: string,
): FakeElement | undefined => {
  if (
    node.children.some(
      (child) => child.tagName === "label" && child.htmlFor === htmlFor,
    )
  )
    return node;
  for (const child of node.children) {
    const found = findField(child, htmlFor);
    if (found) return found;
  }
  return undefined;
};

const fieldDetails = (node: FakeElement, htmlFor: string): FakeElement => {
  const details = findField(node, htmlFor)?.children.find(
    (child) => child.tagName === "details",
  );
  if (!details) throw new Error(`no disclosure for ${htmlFor}`);
  return details;
};

const openDetails = (details: FakeElement): void => {
  details.open = true;
  details.dispatch("toggle");
};

const imageSources = (details: FakeElement): (string | null)[] =>
  details.querySelectorAll("img").map((img) => img.getAttribute("src"));

describe("help animations are wired to their settings", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it.each(CONSOLE_ENHANCEMENTS)(
    "console setting %s shows only its own animation",
    (name) => {
      const section = createConsoleSettingsSection({
        locale: "en",
        consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
        renewalNoticeSeconds: DEFAULT_UI_SETTINGS.renewalNoticeSeconds,
        onConsoleEnhancementsChange: () => undefined,
        onRenewalNoticeSecondsChange: () => undefined,
      });
      const details = fieldDetails(
        section.element as unknown as FakeElement,
        `options-console-${name}`,
      );
      openDetails(details);
      expect(imageSources(details)).toEqual(
        name === "tabGrouping" ? ["/help/tab-grouping.svg"] : [],
      );
    },
  );

  it("auto-refresh interval shows the auto-fetch animation", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const details = fieldDetails(
      list.element as unknown as FakeElement,
      "options-auto-refresh",
    );
    openDetails(details);
    expect(imageSources(details)).toEqual(["/help/auto-fetch.svg"]);
  });
});
