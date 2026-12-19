import { execFileSync } from "node:child_process";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import { EFFECTIVE_COLUMNS } from "../src/domain/effective-configuration";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_THEME_PREFERENCE,
  THEME_ATTRIBUTE,
  THEME_PREFERENCES,
  resolveTheme,
  validateThemePreference,
} from "../src/domain/theme";
import {
  contrastRatio,
  mixColors,
  readableForeground,
} from "../src/domain/color-contrast";
import {
  THEME_MIRROR_KEY,
  createThemeController,
  mirroredThemePreference,
  type ThemeMediaQuery,
  type ThemeMirror,
} from "../src/application/theme-controller";
import { createThemeSelect } from "../src/application/theme-select";
import {
  parseUiSettings,
  DEFAULT_RENEW_BEFORE_MINUTES,
} from "../src/domain/ui-settings";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import {
  observeThemePreference,
  readThemePreference,
} from "../src/infrastructure/theme-preference-source";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const themeCss = read("src/theme.css");
const popupCss = read("src/popup.css");
const optionsCss = read("src/options.css");
const injectedCss = read("src/content/injected-surfaces.css");

// The declarations of one rule, keyed by property. The palette is flat and
// comment-only between rules, so the block is everything up to the next brace.
const tokensOf = (css: string, selector: string): Map<string, string> => {
  const start = css.indexOf(`${selector} {`);
  expect(start, `missing rule: ${selector}`).toBeGreaterThanOrEqual(0);
  const body = css.slice(start + selector.length + 2, css.indexOf("}", start));
  const found = new Map<string, string>();
  for (const line of body.split(";")) {
    const match = /^\s*(--[a-z0-9-]+)\s*:\s*([^;]+)$/.exec(
      line.replace(/\/\*[\s\S]*?\*\//g, ""),
    );
    if (match) found.set(match[1], match[2].trim());
  }
  return found;
};

const LIGHT = tokensOf(themeCss, ":root");
const DARK = tokensOf(themeCss, ':root[data-arw-theme="dark"]');
const SYSTEM_DARK = tokensOf(themeCss, ':root:not([data-arw-theme="light"])');

const token = (theme: Map<string, string>, name: string): string => {
  const value = theme.get(name);
  expect(value, `missing token: ${name}`).toBeDefined();
  return value as string;
};

// Colours an operator might actually configure, from the near-black to the
// near-white end: the point of the exercise is that NONE of them is dimmed or
// inverted, whichever theme is on.
const CONFIGURED_COLOURS = [
  "#b4341f",
  "#0a3d62",
  "#ffe680",
  "#000000",
  "#ffffff",
  "#1c6b3d",
  "#7d3c98",
];

const READABLE = 4.5;

describe("theme preference", () => {
  it("resolves the three settings: system follows the browser, light and dark pin", () => {
    expect(THEME_PREFERENCES).toEqual(["system", "light", "dark"]);
    expect(DEFAULT_THEME_PREFERENCE).toBe("system");

    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    // A pinned theme is not moved by the browser changing its mind.
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");

    expect(validateThemePreference("system")).toBe(true);
    expect(validateThemePreference("sepia")).toBe(false);
    expect(validateThemePreference(null)).toBe(false);
  });

  it("stamps the preference on the root element and restamps it on a change, with nothing re-rendered", () => {
    const element = new FakeElement("html");
    const media: ThemeMediaQuery & {
      listener?: (event: { matches: boolean }) => void;
    } = {
      matches: true,
      addEventListener(_type, listener) {
        media.listener = listener;
      },
    };
    const controller = createThemeController({
      root: element,
      media,
      mirror: null,
      initial: "system",
    });

    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("system");
    expect(controller.resolved()).toBe("dark");

    const seen: string[] = [];
    controller.observe((theme) => seen.push(theme));

    // Switching in an open surface is one attribute write: no reload, and
    // nothing in the page is rebuilt.
    controller.set("light");
    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("light");
    expect(controller.preference()).toBe("light");
    expect(controller.resolved()).toBe("light");

    // A pinned surface ignores the browser changing its mind.
    media.matches = false;
    media.listener?.({ matches: false });
    expect(controller.resolved()).toBe("light");

    controller.set("system");
    expect(controller.resolved()).toBe("light");
    media.matches = true;
    media.listener?.({ matches: true });
    expect(controller.resolved()).toBe("dark");
    expect(seen).toEqual(["light", "dark"]);
  });

  it("has the pinned theme available before the first paint, so a surface never opens in the wrong one", () => {
    const values = new Map<string, string>();
    const mirror: ThemeMirror = {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => {
        values.set(key, value);
      },
    };

    // Nothing pinned: the mirror is empty and the stylesheet's media query is
    // the one that paints the first frame.
    expect(mirroredThemePreference(mirror)).toBe("system");

    createThemeController({
      root: new FakeElement("html"),
      media: null,
      mirror,
    }).set("dark");
    expect(values.get(THEME_MIRROR_KEY)).toBe("dark");

    // The next surface reads it synchronously, before any storage round trip.
    const later = new FakeElement("html");
    createThemeController({ root: later, media: null, mirror });
    expect(later.getAttribute(THEME_ATTRIBUTE)).toBe("dark");

    // An unusable mirror is the documented default, never a throw.
    expect(
      mirroredThemePreference({
        getItem: () => {
          throw new Error("denied");
        },
        setItem: () => undefined,
      }),
    ).toBe("system");
    expect(mirroredThemePreference({ ...mirror, getItem: () => "sepia" })).toBe(
      "system",
    );
  });
});

describe("theme storage", () => {
  afterEach(() => {
    Reflect.deleteProperty(globalThis, "chrome");
  });

  it("keeps the preference in the UI settings, and upgrades a record written before it existed", async () => {
    const legacy = {
      schemaVersion: 1,
      lifecycleAutomationEnabled: true,
      locale: "ja",
    };
    // Not malformed: it is a complete record of what could be stored then, so
    // lifecycle automation must survive the upgrade untouched.
    expect(parseUiSettings(legacy)).toEqual({
      ...legacy,
      theme: "system",
      // Added later still: the same reading applies to every preference that
      // did not exist when the record was written.
      autoRefreshIntervalMinutes: 0,
      renewalNoticeSeconds: 8,
      profileOrder: "name",
      sameAccountSwitching: true,
      sameAccountEntry: "ask",
      effectiveColumns: EFFECTIVE_COLUMNS,
      consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
      renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
      tagRules: [],
      preferTagColor: false,
      detectOpenPortals: true,
    });
    expect(parseUiSettings({ ...legacy, theme: "sepia" })).toBeNull();

    const area = new Map<string, unknown>([["settings.ui", legacy]]);
    const repository = new ChromeStorageUiSettingsRepository({
      get: async (key: string) => ({ [key]: area.get(key) }),
      set: async (items: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(items)) area.set(key, value);
      },
      remove: async (key: string) => {
        area.delete(key);
      },
    } as unknown as chrome.storage.StorageArea);

    const first = await repository.read();
    expect(first.malformed).toBe(false);
    expect(first.settings.theme).toBe("system");

    await repository.write({ ...first.settings, theme: "dark" });
    expect((await repository.read()).settings).toEqual({
      schemaVersion: 1,
      lifecycleAutomationEnabled: true,
      locale: "ja",
      theme: "dark",
      autoRefreshIntervalMinutes: 0,
      renewalNoticeSeconds: 8,
      profileOrder: "name",
      sameAccountSwitching: true,
      sameAccountEntry: "ask",
      effectiveColumns: EFFECTIVE_COLUMNS,
      consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
      renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
      tagRules: [],
      preferTagColor: false,
      detectOpenPortals: true,
    });
  });

  it("moves an already open surface when the preference is changed on another one", async () => {
    type StorageListener = (
      changes: Record<string, { newValue?: unknown }>,
      area: string,
    ) => void;
    const listeners: StorageListener[] = [];
    const changed: StorageListener = (changes, area) => {
      for (const listener of listeners) listener(changes, area);
    };
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        storage: {
          local: {
            get: async (key: string) => ({
              [key]: {
                schemaVersion: 1,
                lifecycleAutomationEnabled: true,
                locale: "en",
                theme: "dark",
              },
            }),
          },
          onChanged: {
            addListener: (listener: StorageListener) => {
              listeners.push(listener);
            },
          },
        },
      },
    });

    // What a surface opened later reads: no message to the worker, and no
    // dependency on the sync stack.
    expect(await readThemePreference()).toBe("dark");

    const element = new FakeElement("html");
    const controller = createThemeController({
      root: element,
      media: null,
      mirror: null,
      initial: "system",
    });
    observeThemePreference((preference) => {
      controller.set(preference);
    });

    // The write another surface made, arriving as a storage change: the open
    // page follows it without a reload.
    changed({ "settings.ui": { newValue: { theme: "light" } } }, "local");
    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("light");

    // Another area, or another key, is not this page's business.
    changed({ "settings.ui": { newValue: { theme: "dark" } } }, "sync");
    changed({ "configuration.manualIni": { newValue: "x" } }, "local");
    expect(element.getAttribute(THEME_ATTRIBUTE)).toBe("light");
  });
});

describe("theme palette", () => {
  it("describes both themes in one place, keyed on the one root attribute", () => {
    // The system and the pinned dark rules must declare exactly the same
    // palette: they are two selectors onto one theme, not two themes.
    expect([...SYSTEM_DARK.entries()].sort()).toEqual(
      [...DARK.entries()].sort(),
    );
    expect([...DARK.keys()].sort()).toEqual([...LIGHT.keys()].sort());
    for (const name of LIGHT.keys())
      expect(token(DARK, name), name).not.toBe(token(LIGHT, name));

    // Injected verbatim into a page that is not ours, so it must declare
    // custom properties and nothing else -- not even color-scheme, which is
    // handed over as a property for a surface to apply to itself.
    for (const line of themeCss.replace(/\/\*[\s\S]*?\*\//g, "").split("\n")) {
      const declaration = /^\s*([a-z-]+)\s*:/.exec(line);
      if (declaration) expect(declaration[1].startsWith("--arw-")).toBe(true);
    }
  });

  it("defines dark styling nowhere but in the shared custom properties", () => {
    for (const [name, css] of [
      ["popup.css", popupCss],
      ["options.css", optionsCss],
      ["injected-surfaces.css", injectedCss],
    ] as const) {
      const rules = css.replace(/\/\*[\s\S]*?\*\//g, "");
      // No component may branch on the theme itself: not on the media query,
      // and not on the attribute the palette is keyed by.
      expect(rules, name).not.toContain("prefers-color-scheme");
      expect(rules, name).not.toContain("data-arw-theme");
      // ...and no component may name a colour, which is the only way a rule
      // could be right in one theme and wrong in the other.
      expect(rules.match(/#[0-9a-f]{3,8}\b/gi), name).toBeNull();
      expect(rules.match(/\brgba?\(/g), name).toBeNull();
      expect(rules.match(/[\s:](?:white|black)\s*[;}]/g), name).toBeNull();
    }

    // Every property a component reads is one the palette actually defines.
    const declared = new Set([
      ...LIGHT.keys(),
      // Set per element from validated configuration, not from the palette.
      "--arw-profile-color",
      "--arw-console-tint",
      "--arw-console-tint-foreground",
    ]);
    for (const css of [popupCss, optionsCss, injectedCss])
      for (const match of css.matchAll(/var\((--arw-[a-z0-9-]+)/g))
        expect(declared, match[1]).toContain(match[1]);
  });

  it("keeps text legible on both palettes", () => {
    for (const [name, palette] of [
      ["light", LIGHT],
      ["dark", DARK],
    ] as const) {
      const on = (foreground: string, background: string): number =>
        contrastRatio(token(palette, foreground), token(palette, background));
      expect(on("--arw-text", "--arw-canvas"), name).toBeGreaterThanOrEqual(
        READABLE,
      );
      expect(on("--arw-text", "--arw-surface"), name).toBeGreaterThanOrEqual(
        READABLE,
      );
      expect(
        on("--arw-text", "--arw-surface-sunken"),
        name,
      ).toBeGreaterThanOrEqual(READABLE);
      expect(
        on("--arw-text-muted", "--arw-canvas"),
        name,
      ).toBeGreaterThanOrEqual(READABLE);
      expect(
        on("--arw-text-muted", "--arw-surface"),
        name,
      ).toBeGreaterThanOrEqual(READABLE);
      // The auth-state indicators, the diagnostics list and the error styling.
      expect(on("--arw-accent", "--arw-surface"), name).toBeGreaterThanOrEqual(
        READABLE,
      );
      expect(on("--arw-success", "--arw-surface"), name).toBeGreaterThanOrEqual(
        READABLE,
      );
      expect(on("--arw-danger", "--arw-surface"), name).toBeGreaterThanOrEqual(
        READABLE,
      );
      expect(
        on("--arw-danger", "--arw-danger-soft"),
        name,
      ).toBeGreaterThanOrEqual(READABLE);
      expect(
        on("--arw-text", "--arw-danger-soft"),
        name,
      ).toBeGreaterThanOrEqual(READABLE);
      expect(
        on("--arw-text", "--arw-accent-soft"),
        name,
      ).toBeGreaterThanOrEqual(READABLE);
      expect(
        on("--arw-accent-on", "--arw-accent-surface"),
        name,
      ).toBeGreaterThanOrEqual(READABLE);
    }
  });

  it("keeps a configured profile colour recognisable and legible in both themes", () => {
    for (const [name, palette] of [
      ["light", LIGHT],
      ["dark", DARK],
    ] as const) {
      const base = token(palette, "--arw-tint-base");
      const text = token(palette, "--arw-text");
      for (const colour of CONFIGURED_COLOURS) {
        // The row tint: the hue is the operator's, the base under it is the
        // theme's, and the row's own text stays readable on the result.
        for (const strength of [0.14, 0.28]) {
          const tint = mixColors(colour, base, strength);
          expect(tint, colour).not.toBeNull();
          expect(
            contrastRatio(text, tint as string),
            `${name} ${colour} ${strength}`,
          ).toBeGreaterThanOrEqual(READABLE);
        }
        // Where the colour IS the background -- the console header tint --
        // the foreground is derived from it rather than assumed, so the colour
        // itself is never washed out or inverted.
        expect(
          contrastRatio(colour, readableForeground(colour)),
          `${name} ${colour}`,
        ).toBeGreaterThanOrEqual(READABLE);
      }
    }
  });
});

describe("themed surfaces", () => {
  afterEach(() => {
    removeFakeDocument();
  });

  it("themes every surface from the one attribute, with no per-surface palette", () => {
    // The extension pages: the palette is imported once and the popup sheet is
    // the base of the options sheet.
    expect(popupCss).toContain('@import "./theme.css";');
    expect(optionsCss).toContain('@import "./popup.css";');
    expect(popupCss).toContain("color-scheme: var(--arw-color-scheme)");

    // Both pages stamp the root element before they render anything.
    for (const page of ["src/popup.ts", "src/options.ts"]) {
      const source = read(page);
      expect(source, page).toContain("createThemeController({");
      expect(source, page).toContain("root: document.documentElement");
    }

    // The injected surfaces: the same palette file, injected verbatim next to
    // the rules for the elements the content scripts add.
    const injected = read("src/content/injected-theme.ts");
    expect(injected).toContain('import themeTokens from "../theme.css?raw"');
    expect(injected).toContain(
      'import injectedSurfaces from "./injected-surfaces.css?raw"',
    );
    for (const script of [
      "src/content/console/console-content-script.ts",
      "src/content/signin/switch-role-content-script.ts",
    ]) {
      expect(read(script), script).toContain("lazyInjectedTheme(document)");
      expect(read(script), script).not.toContain(
        "installInjectedTheme(document)",
      );
    }

    // Nothing may go back to painting an injected element inline: an inline
    // declaration can only ever name one of the two themes.
    expect(
      read("src/content/signin/switch-role-content-script.ts"),
    ).not.toContain("style.cssText");

    // The tint painting itself is exercised by running the decorator in
    // tests/phase9-console-color-adversarial.test.ts: the assertion here used
    // to be that the template literal appeared in the source, which proves only
    // that the string exists.
  });

  it("stamps the theme before the first paint, from a script the CSP admits", () => {
    const manifest = JSON.parse(read("public/manifest.json")) as {
      content_security_policy: { extension_pages: string };
    };
    const csp = manifest.content_security_policy.extension_pages;

    // Manifest V3 refuses any extension_pages CSP beyond plain 'self' — a
    // script hash is rejected outright and the extension will not load at all,
    // which is how an inline stamp was caught. The stamp therefore lives in a
    // file the extension serves to itself.
    expect(csp).toContain("script-src 'self'");
    expect(csp).not.toMatch(/sha256-|unsafe-inline|unsafe-eval/i);

    const source = read("public/theme-init.js");
    expect(source).toContain(THEME_MIRROR_KEY);
    expect(source).toContain(THEME_ATTRIBUTE);
    // It may only stamp a real preference; a garbage mirror is "system".
    for (const preference of THEME_PREFERENCES)
      expect(source).toContain(`"${preference}"`);

    for (const page of ["popup.html", "options.html"]) {
      const html = read(page);
      // No inline script may come back: it would load in dev and fail only
      // once packed.
      expect(/<script\b(?![^>]*\bsrc\s*=)/i.test(html), page).toBe(false);
      // Referenced without `type="module"`, so it runs while the document is
      // still parsing rather than being deferred past the first paint.
      const tag = /<script([^>]*)src="\/theme-init\.js"([^>]*)>/.exec(html);
      expect(tag, page).not.toBeNull();
      expect(`${tag![1]}${tag![2]}`, page).not.toContain("module");
    }
  });

  it("offers the three states in both languages and reports the pick", () => {
    installFakeDocument();
    const picked: string[] = [];
    const select = createThemeSelect({
      locale: "en",
      preference: "dark",
      onChange: (preference) => picked.push(preference),
    });

    const control = (select.element as unknown as FakeElement).children[0]
      .children[1];
    expect(control.tagName).toBe("select");
    expect(control.value).toBe("dark");
    expect(control.options.map((option) => option.value)).toEqual([
      "system",
      "light",
      "dark",
    ]);
    const english = control.options.map((option) => option.textContent);
    select.setLocale("ja");
    const japanese = control.options.map((option) => option.textContent);
    for (const [index, label] of english.entries()) {
      expect(label).toBeTruthy();
      expect(japanese[index]).toBeTruthy();
      expect(japanese[index]).not.toBe(label);
    }

    control.value = "light";
    control.dispatch("change");
    expect(picked).toEqual(["light"]);

    // A change made elsewhere is reflected without being echoed back.
    select.setPreference("system");
    expect(control.value).toBe("system");
    expect(picked).toEqual(["light"]);
  });
});

// THE ONE RULE THAT NAMES SOMEBODY ELSE'S MARKUP.
//
// Measured on the real Console (Japanese, four sessions, 1870px window): the
// account menu is 630px by AWS's own rule and needs 689px, so it scrolls
// sideways and its buttons go past the edge. Asking the browser for
// `max-content` answers 714px there — and a different number for anybody else,
// which is the point: the right width is what the names in it add up to.
//
// What this test defends is the SHAPE. A number written here would be right on
// one machine and wrong everywhere else, and would keep being wrong silently.
describe("The account menu relaxation", () => {
  const rules = injectedCss.replace(/\/\*[\s\S]*?\*\//g, "");
  const guarded = rules.slice(rules.indexOf("@media (min-width: 640px)"));
  const menuRules = guarded
    .split("}")
    .filter((block) => block.includes("[data-arw-menu-fit]"));

  it("takes its width from the content, never from a number", () => {
    const together = menuRules.join(" ");
    expect(together).toContain("width: max-content");
    // A pixel width is the failure this replaced: 696px was measured to work
    // on one machine, and means nothing on a machine with longer role names.
    expect(together).not.toMatch(/[^-]width:\s*\d+px/);
    expect(together).not.toContain("!important");
  });

  // MEASURED, AND THE REASON IT IS NOT THERE.
  //
  // `flex-wrap: wrap` was shipped here for one build as a fallback for the cap
  // binding. A flex container that may wrap resolves `max-content` differently,
  // so the columns stacked and the menu grew from 632px to 852px tall — while
  // the width and the scrollbar, the only things being watched, stayed put.
  it("does not let the row wrap, which would defeat max-content", () => {
    const together = menuRules.join(" ");
    expect(together).toContain("max-width: 96vw");
    expect(together).not.toContain("flex-wrap");
    // Not the media query's own min-width, which is a different question.
    expect(together).not.toContain("min-width: 0");
  });

  it("stays out of the width where AWS switches layouts", () => {
    // Measured 2026-08-05: the desktop account menu is there at 620px and gone
    // at 610px. Everything below the floor belongs to AWS.
    expect(rules).toContain("@media (min-width: 640px)");
    for (const block of menuRules)
      expect(block).toContain("[data-arw-menu-fit]");
  });
});

// A DIALOG THAT ASKS BEFORE DESTROYING SOMETHING HAS TO LOOK LIKE THE PRODUCT.
//
// It shipped 2026-08-04 with no rules at all: the markup carried class names
// that exist only in the options stylesheet, so in the popup it rendered as the
// browser's bare defaults. Reported from a screenshot, not caught here — this
// test is what would have caught it.
describe("The same-account dialog's styling", () => {
  it("is styled by the sheet the popup actually loads", () => {
    for (const selector of [
      ".same-account-dialog",
      ".same-account-dialog::backdrop",
      ".same-account-actions",
      // The classes borrowed from the options page: laid out here, or the
      // checkbox sits against its own caption again.
      ".same-account-dialog .options-check",
      ".same-account-dialog .field-help",
    ])
      expect(popupCss, selector).toContain(selector);
  });

  it("marks the destructive choice without naming a colour", () => {
    expect(popupCss).toContain(".same-account-actions .danger");
    const block = popupCss.slice(
      popupCss.indexOf(".same-account-actions .danger"),
    );
    expect(block.slice(0, block.indexOf("}"))).toContain("--arw-danger");
  });
});

// THE COLOURED COPY MUST NOT DECIDE THE EDITOR'S HEIGHT.
//
// Both layers were grid items in one cell, so the row was as tall as the taller
// of them — always the copy, which holds the whole script. Measured 2026-08-05:
// the frame stood 4410px while the textarea was 3059, and dragging the textarea
// to 200px left the copy at 4410, painted over what was under it.
describe("The script editor's two layers", () => {
  const rules = optionsCss.replace(/\/\*[\s\S]*?\*\//g, "");
  const block = (selector: string): string => {
    const at = rules.indexOf(`${selector} {`);
    expect(at, selector).toBeGreaterThanOrEqual(0);
    return rules.slice(at, rules.indexOf("}", at));
  };

  it("lets the textarea alone decide the height", () => {
    const layer = block(".script-editor > .script-editor-layer");
    // Zero height in the measurement, full height in the paint. Both layers
    // stay in the flow: fixing an overlap by lifting an element out of it is
    // what the layout guard in phase16 exists to refuse, and it is right to.
    expect(layer).toContain("height: 0");
    expect(layer).toContain("min-height: 100%");
    // Without this the 100% is the box PLUS its padding and border: measured as
    // an 18px overhang, the last coloured line sitting below the frame.
    expect(layer).toContain("box-sizing: border-box");
    expect(layer).not.toContain("position: absolute");
  });
});

// NO REAL IDENTIFIERS IN THE REPOSITORY.
//
// A published extension that carries somebody's account numbers, role names or
// aliases has published them. Found 2026-08-05 in shipped comments, in the
// example script and across the tests — the names of one organisation's
// roles, its account numbers, its user and its alias.
//
// Every tracked file, not a list of directories: the point is that the next
// example nobody thought to check is caught too — including the documents and
// agent notes, which is where a home directory turned up before release.
describe("What the repository must not contain", () => {
  // Account numbers this repository invents on purpose. Everything else that is
  // twelve digits long is treated as somebody's, because it might be.
  const invented = new Set([
    "111111111111",
    "222222222222",
    "333333333333",
    "444444444444",
    "555555555555",
    "210987654321",
    "123456789012",
    "111122223333",
    "100000000000",
    "000000000001",
    "000000000000",
    "666666666666",
    "999999999999",
  ]);
  const forbidden: Array<[RegExp, string]> = [
    [/\bssoins-[0-9a-f]{16}\b/, "an Identity Center instance id"],
    [/\bd-[0-9a-f]{10}\b/, "a directory id"],
    [/\/Users\/[a-z]/, "a home directory"],
  ];

  it("carries no account, role or user that belongs to somebody", (context) => {
    const root = resolve(import.meta.dirname, "..");
    const offences: string[] = [];
    // Tracked files only: what is ignored is never published, and some of it
    // (the observation browser's profile) holds a live session. A source
    // archive has no history to ask, and nothing is published from one.
    let listing: string;
    try {
      listing = execFileSync("git", ["ls-files", "-z"], {
        cwd: root,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "ignore"],
      });
    } catch {
      context.skip();
      return;
    }
    const tracked = listing
      .split("\0")
      .filter((path) => /\.(ts|js|mjs|json|css|html|md|ya?ml)$/.test(path))
      // Integrity hashes are long runs of digits that belong to nobody.
      .filter((path) => path !== "pnpm-lock.yaml")
      // This file names the shapes it forbids, so it matches itself. It is the
      // one exemption, and it is stated here rather than hidden in a cleverly
      // written pattern that nobody can read afterwards.
      .filter((path) => path !== "tests/theme.test.ts");
    for (const path of tracked) {
      let text: string;
      try {
        text = readFileSync(resolve(root, path), "utf8");
      } catch {
        // Tracked but deleted in the working tree: nothing to publish.
        continue;
      }
      for (const [pattern, what] of forbidden) {
        const hit = pattern.exec(text);
        if (hit) offences.push(`${path}: ${what} — ${hit[0]}`);
      }
      for (const number of text.match(/\b\d{12}\b/g) ?? [])
        if (!invented.has(number))
          offences.push(
            `${path}: an account number nobody invented here — ${number}`,
          );
    }
    expect(offences).toEqual([]);
  });
});

// A SECTION PAINTS ITS OWN CONTENT, ALL OF IT.
//
// Stretching a section to the panel's height paints its background to that
// height and lets the content run past the bottom of it. Measured 2026-08-05 on
// three panels — Script 1027/1242, General 1029/1616, the effective
// configuration 1029/81441 — and reported as "背景がおかしい". The panel is what
// scrolls; the section is as tall as what is in it.
describe("How a section is sized", () => {
  it("is by its content, for every section rather than the reported ones", () => {
    const rules = optionsCss.replace(/\/\*[\s\S]*?\*\//g, "");
    const at = rules.indexOf(".options-panel > .options-section {");
    expect(at).toBeGreaterThanOrEqual(0);
    const block = rules.slice(at, rules.indexOf("}", at));
    expect(block).toContain("flex: 1 0 auto");
    // The class that was invented to fix three of them, one at a time.
    expect(rules).not.toContain("options-section-flow");
  });
});
