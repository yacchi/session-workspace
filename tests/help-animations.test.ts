import { existsSync, readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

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

const STILL_SUFFIX = "-still.svg";
const files = (): string[] => readdirSync(resolve(root, "public/help")).sort();
const ANIMATION_NAMES: string[] = files()
  .filter((file) => file.endsWith(".svg") && !file.endsWith(STILL_SUFFIX))
  .map((file) => file.slice(0, -".svg".length));

describe("public/help", () => {
  it("holds exactly a name.svg and a name-still.svg for each animation, and at least one", () => {
    expect(ANIMATION_NAMES.length).toBeGreaterThan(0);
    expect(files()).toEqual(
      ANIMATION_NAMES.flatMap((name) => [
        `${name}.svg`,
        `${name}${STILL_SUFFIX}`,
      ]).sort(),
    );
  });
});

describe.each(ANIMATION_NAMES)("help animation %s", (name) => {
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
