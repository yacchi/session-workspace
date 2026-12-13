import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve, join, extname } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { createThemeController } from "../src/application/theme-controller";
import { THEME_ATTRIBUTE } from "../src/domain/theme";
import {
  observeThemePreference,
  readThemePreference,
} from "../src/infrastructure/theme-preference-source";
import { readableForeground } from "../src/domain/color-contrast";
import { ConsoleHeaderTint } from "../src/content/console/console-header-tint";
import type {
  ConsoleDocument,
  ConsoleElement,
} from "../src/content/console/console-dom-adapter";
import type { SessionDisplayLabel } from "../src/application/session-label-service";
import type { IdentitySlotKey } from "../src/domain/session";
import { FakeElement } from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// ---------------------------------------------------------------------------
// 1. Flash of the wrong theme on open.
//
// The popup and options pages are only ever painted correctly on first frame
// if the theme attribute is stamped SYNCHRONOUSLY, before the browser's first
// paint -- which means from an inline, blocking script that runs while the
// document is still being parsed (or from the stylesheet's own media query,
// for the "system"/never-pinned case). A `<script type="module">`, wherever it
// is placed in the document, is deferred by the HTML spec: it executes after
// the document has finished parsing, which is not guaranteed to be before the
// first paint. A user who pinned "dark" while their OS is in light mode (or
// vice versa) can therefore see one frame in the wrong theme before the
// module script runs and corrects the attribute -- exactly the flash the
// architecture's own comments claim cannot happen.
describe("theme adversarial: first paint", () => {
  it("stamps the theme attribute from a blocking script -- not a deferred module, and never inline", () => {
    for (const page of ["popup.html", "options.html"]) {
      const html = read(page);

      // An inline script cannot be used at all: Manifest V3 refuses any
      // extension_pages CSP beyond plain 'self', so an inline stamp makes the
      // whole extension fail to load. The stamp is a same-origin classic
      // script instead -- still parser-blocking, so it runs before the first
      // paint, unlike `defer` or `type="module"` which the HTML spec defers.
      expect(/<script(?![^>]+\bsrc=)[^>]*>/i.test(html), page).toBe(false);

      const tag = /<script([^>]*)\bsrc="\/theme-init\.js"([^>]*)>/i.exec(html);
      expect(
        tag,
        `${page}: no pre-paint theme stamp. A pinned theme that disagrees ` +
          `with the OS preference would flash the wrong colours for a frame.`,
      ).not.toBeNull();
      const attributes = `${tag![1]}${tag![2]}`;
      expect(attributes, page).not.toMatch(
        /\btype="module"|\bdefer\b|\basync\b/,
      );
    }
  });
});

// ---------------------------------------------------------------------------
// 2. A stored theme value that is not one of the three, delivered through the
//    live paths a surface actually uses (a storage-change event, and the
//    direct async read), not just the pure validator in isolation.
describe("theme adversarial: corrupted stored preference", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "chrome");
  });

  it("falls back to system rather than applying a garbage value delivered via chrome.storage.onChanged", () => {
    type StorageListener = (
      changes: Record<string, { newValue?: unknown }>,
      area: string,
    ) => void;
    const listeners: StorageListener[] = [];
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        storage: {
          onChanged: {
            addListener: (listener: StorageListener) => {
              listeners.push(listener);
            },
          },
        },
      },
    });

    const element = new FakeElement("html");
    const controller = createThemeController({
      root: element,
      media: null,
      mirror: null,
      initial: "dark",
    });
    observeThemePreference((preference) => controller.set(preference));

    // Not a validation-function unit test: a real storage event, carrying a
    // value that was never one of the three (a stray boolean, a typo'd
    // string, and a value dropped entirely).
    for (const poison of ["sepia", 42, true, null, undefined]) {
      for (const listener of listeners) {
        listener({ "settings.ui": { newValue: { theme: poison } } }, "local");
      }
      expect(
        element.getAttribute(THEME_ATTRIBUTE),
        `poisoned value: ${JSON.stringify(poison)}`,
      ).toBe("system");
      expect(controller.preference()).toBe("system");
    }
  });

  it("falls back to system when the async read itself returns an unrecognised value", async () => {
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        storage: {
          local: {
            // Not even wrapped in a plausible settings record: a raw string
            // sitting where the object should be.
            get: async (key: string) => ({ [key]: "sepia" }),
          },
        },
      },
    });
    expect(await readThemePreference()).toBe("system");
  });
});

// ---------------------------------------------------------------------------
// 3. Every stylesheet in the repository, discovered by walking the tree
//    rather than by naming files -- so a new surface someone adds later is
//    caught even though nobody remembered to add it to a hand-maintained
//    list. Only src/theme.css, the single declared source of both palettes,
//    may mention prefers-color-scheme, the theme attribute, or a literal
//    colour; every other stylesheet may reference colour only through the
//    shared --arw- custom properties.
const SKIP_DIRS = new Set(["node_modules", "dist", ".git", ".jj"]);
const findCssFiles = (dir: string, out: string[] = []): string[] => {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    const stats = statSync(full);
    if (stats.isDirectory()) findCssFiles(full, out);
    else if (extname(entry) === ".css") out.push(full);
  }
  return out;
};

describe("theme adversarial: no scattered dark styling", () => {
  it("keeps every stylesheet in the repo, found by walking the tree, keyed on the shared custom properties alone", () => {
    const cssFiles = findCssFiles(join(root, "src"));
    // The walk itself must find more than the three files the original test
    // hand-lists -- otherwise this is exercising nothing extra.
    expect(cssFiles.length).toBeGreaterThanOrEqual(3);

    const themeCssPath = join(root, "src", "theme.css");
    for (const file of cssFiles) {
      if (file === themeCssPath) continue;
      const relative = file.slice(root.length + 1);
      const rules = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
      expect(rules, relative).not.toContain("prefers-color-scheme");
      expect(rules, relative).not.toContain("data-arw-theme");
      expect(rules.match(/#[0-9a-f]{3,8}\b/gi), relative).toBeNull();
      expect(rules.match(/\brgba?\(/g), relative).toBeNull();
      expect(rules.match(/\bhsla?\(/g), relative).toBeNull();
      expect(rules.match(/[\s:](?:white|black)\s*[;}]/g), relative).toBeNull();
    }
  });
});

// ---------------------------------------------------------------------------
// 4. System mode reacting to a media-query change.
//
// The design keeps the root attribute holding the PREFERENCE ("system"), not
// the resolution, so the stylesheet's own `prefers-color-scheme` media query
// is what repaints colours when the OS flips -- no JS re-stamp should ever be
// needed or allowed to overwrite that attribute with a resolved value. A
// regression that "helpfully" rewrites the attribute to "dark"/"light" on a
// media change would silently defeat the media query for the rest of the
// session (the CSS's `:not([data-arw-theme="light"])` guard would now match
// the pinned literal, not the live preference), so both the attribute AND the
// JS-observable resolution are checked after the OS flips.
describe("theme adversarial: system mode follows the OS live", () => {
  it("keeps the root attribute on the preference (not the resolution) and still notifies observers when the OS flips, with no addEventListener at all", () => {
    const element = new FakeElement("html");
    type ChangeListener = (event: { matches: boolean }) => void;
    const listeners: ChangeListener[] = [];
    const media = {
      matches: false, // OS starts in light.
      addEventListener: (type: "change", listener: ChangeListener) => {
        expect(type).toBe("change");
        listeners.push(listener);
      },
    };

    const controller = createThemeController({
      root: element,
      media,
      mirror: null,
      initial: "system",
    });
    expect(controller.resolved()).toBe("light");
    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("system");

    const seen: string[] = [];
    controller.observe((theme) => seen.push(theme));

    // The OS flips to dark without the user touching the extension at all.
    media.matches = true;
    for (const listener of listeners) listener({ matches: true });

    expect(controller.resolved()).toBe("dark");
    expect(seen).toEqual(["dark"]);
    // The attribute must still say "system": overwriting it with "dark" would
    // pin the surface and break the very media query this relies on for the
    // NEXT flip (and for every other surface that shares the CSS but has no
    // listener of its own, such as an injected console tab that has not yet
    // heard from chrome.storage).
    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("system");

    // Flipping back must also be observed, not just the first transition.
    media.matches = false;
    for (const listener of listeners) listener({ matches: false });
    expect(controller.resolved()).toBe("light");
    expect(seen).toEqual(["dark", "light"]);
    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("system");
  });

  it("does not throw, and still resolves correctly, in an environment whose MediaQueryList has no addEventListener", () => {
    // Older/degraded environments may expose `matches` without the modern
    // listener API. The controller must still resolve "system" against the
    // snapshot it was given rather than crash on a missing method.
    const element = new FakeElement("html");
    const media = { matches: true }; // no addEventListener at all
    expect(() =>
      createThemeController({
        root: element,
        media,
        mirror: null,
        initial: "system",
      }),
    ).not.toThrow();
    const controller = createThemeController({
      root: element,
      media,
      mirror: null,
      initial: "system",
    });
    expect(controller.resolved()).toBe("dark");
    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("system");
  });
});

// ---------------------------------------------------------------------------
// 5. A very dark user-configured profile colour must still yield a legible,
//    non-inverted foreground -- exercised through the ACTUAL console header
//    tinting code path (not the pure contrast-ratio helper in isolation), and
//    checked under BOTH a light-painted and a dark-painted root, since the
//    tint is applied to a page (the AWS console) that is themed independently
//    of the extension's own surfaces.
const consoleKey = "console.aws.amazon.com|opaque" as IdentitySlotKey;
class TintTargetFake implements ConsoleElement {
  textContent: string | null = "";
  attrs = new Map<string, string>();
  properties = new Map<string, string>();
  readonly style = {
    setProperty: (name: string, value: string) => {
      this.properties.set(name, value);
    },
    removeProperty: (name: string) => {
      this.properties.delete(name);
    },
  };
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
  }
  querySelector() {
    return null;
  }
  querySelectorAll() {
    return [];
  }
  append() {}
  remove() {}
  contains(child: ConsoleElement): boolean {
    return (this as ConsoleElement) === child;
  }
}
const consoleDocumentFake = (
  header: ConsoleElement,
  rootThemeAttribute: string,
): ConsoleDocument => {
  const rootElement = new TintTargetFake();
  rootElement.setAttribute(THEME_ATTRIBUTE, rootThemeAttribute);
  return {
    documentElement:
      rootElement as unknown as ConsoleDocument["documentElement"],
    location: {
      href: "https://opaque.us-east-1.console.aws.amazon.com/",
    } as Location,
    querySelector: (selector) =>
      selector === "#awsc-nav-header" ? header : null,
    querySelectorAll: () => [],
    createElement: () => new TintTargetFake(),
  };
};

describe("theme adversarial: dark, user-configured profile colours stay legible", () => {
  const READABLE = 4.5;
  const luminance = (hex: string): number => {
    const n = parseInt(hex.slice(1), 16);
    const c = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return (
      0.2126 * c((n >> 16) & 0xff) +
      0.7152 * c((n >> 8) & 0xff) +
      0.0722 * c(n & 0xff)
    );
  };
  const contrast = (a: string, b: string): number => {
    const la = luminance(a);
    const lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  };

  it.each(["#010203", "#000000", "#0a0e12"])(
    "keeps a near-black configured colour (%s) unaltered as the background and legible in its foreground, under both a light- and a dark-painted root",
    (colour) => {
      const label: SessionDisplayLabel = {
        identitySlotKey: consoleKey,
        profileName: "prod",
        matchKind: "confirmed",
        color: colour,
        emphasis: "current",
        configurationRevision: 1,
      };

      for (const rootTheme of ["light", "dark"]) {
        const header = new TintTargetFake();
        const document = consoleDocumentFake(header, rootTheme);
        const tint = new ConsoleHeaderTint(
          document as unknown as ConsoleDocument,
        );

        expect(tint.apply(label)).toBe(true);

        // The configured colour itself must never be dimmed, brightened or
        // inverted for the sake of the theme: it is the operator's choice,
        // not a derived value.
        expect(header.properties.get("background-color"), rootTheme).toBe(
          colour,
        );
        expect(header.properties.get("--arw-console-tint"), rootTheme).toBe(
          colour,
        );

        // What IS derived -- the text placed on it -- must stay legible
        // regardless of which theme the surrounding root is painted in,
        // since readableForeground is a function of the colour alone.
        const foreground = header.properties.get("color");
        expect(foreground, rootTheme).toBe(readableForeground(colour));
        expect(
          contrast(colour, foreground as string),
          rootTheme,
        ).toBeGreaterThanOrEqual(READABLE);
      }
    },
  );
});
