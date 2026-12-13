import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { runInNewContext } from "node:vm";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAppearanceSettingsSection } from "../src/application/appearance-settings-section";
import { createConsoleSettingsSection } from "../src/application/console-settings-section";
import { createSessionSettingsSection } from "../src/application/session-settings-section";
import { providerCopy } from "../src/application/provider-ui";
import {
  LOCALE_NAMES,
  SUPPORTED_LOCALES,
  type Locale,
} from "../src/domain/locale";
import {
  createThemeController,
  THEME_MIRROR_KEY,
} from "../src/application/theme-controller";
import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancements,
} from "../src/domain/console-enhancements";
import {
  DEFAULT_OPTIONS_SECTION,
  OPTIONS_SECTION_IDS,
  validateOptionsSectionId,
} from "../src/domain/options-section";
import { THEME_ATTRIBUTE, THEME_PREFERENCES } from "../src/domain/theme";
import {
  DEFAULT_UI_SETTINGS,
  validateUiSettings,
  type UiSettings,
  DEFAULT_RENEW_BEFORE_MINUTES,
} from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// Every file under a directory, so "does this string survive anywhere" can be
// asked of the whole source tree rather than of the handful of files a change
// happened to touch.
const filesUnder = (relative: string): string[] => {
  const found: string[] = [];
  const walk = (directory: string): void => {
    for (const entry of readdirSync(resolve(root, directory))) {
      const path = `${directory}/${entry}`;
      if (statSync(resolve(root, path)).isDirectory()) walk(path);
      else found.push(path);
    }
  };
  walk(relative);
  return found;
};

const asFake = (element: unknown): FakeElement => element as FakeElement;

const byId = (element: FakeElement, id: string): FakeElement => {
  const found = (function find(node: FakeElement): FakeElement | null {
    if (node.id === id) return node;
    for (const child of node.children) {
      const hit = find(child);
      if (hit) return hit;
    }
    return null;
  })(element);
  if (!found) throw new Error(`missing element #${id}`);
  return found;
};

// Every id in the tree in the order a reader meets it, so "this control comes
// before that one" can be asserted rather than described in a comment. The
// single section this file replaced drifted precisely because nothing checked
// it: three of its comments claimed an adjacency the DOM had stopped having.
const idsInOrder = (element: FakeElement): string[] => {
  const found: string[] = [];
  (function walk(node: FakeElement): void {
    if (node.id) found.push(node.id);
    for (const child of node.children) walk(child);
  })(element);
  return found;
};

const precedes = (
  element: FakeElement,
  first: string,
  second: string,
): void => {
  const order = idsInOrder(element);
  const a = order.indexOf(first);
  const b = order.indexOf(second);
  expect(a, `${first} is present`).toBeGreaterThanOrEqual(0);
  expect(b, `${second} is present`).toBeGreaterThanOrEqual(0);
  expect(a, `${first} comes before ${second}`).toBeLessThan(b);
};

// The <details> that follows a help paragraph, if one is rendered at all.
const detailOf = (element: FakeElement, helpId: string): FakeElement => {
  const parent = (function findParent(node: FakeElement): FakeElement | null {
    for (const child of node.children) {
      if (child.id === helpId) return node;
      const hit = findParent(child);
      if (hit) return hit;
    }
    return null;
  })(element);
  if (!parent) throw new Error(`missing element #${helpId}`);
  const detail = parent.children.find((child) => child.tagName === "details");
  if (!detail) throw new Error(`no <details> beside #${helpId}`);
  return detail;
};

const textOf = (element: FakeElement): string => {
  if (element.textContent) return element.textContent;
  return element.children.map(textOf).join("");
};

describe("the preference sections", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  // TWO, not three. What this extension's own pages look like and what it
  // changes about AWS's pages both answer "what do I see", and the smaller of
  // the two opened by pointing at the other — a boundary explaining itself
  // away. They are one section; the AWS Console block keeps its heading inside
  // it, which is how somebody surprised by the Console finds the switch.
  it("are menu entries rather than one called General, and none is what a fresh install lands on", () => {
    expect(OPTIONS_SECTION_IDS.slice(0, 2)).toEqual(["appearance", "session"]);
    expect(OPTIONS_SECTION_IDS).not.toContain("console");
    // A preferences page says nothing about what the extension is for, so a
    // machine with nothing remembered still opens on Providers.
    expect(DEFAULT_OPTIONS_SECTION).toBe("providers");
    expect(OPTIONS_SECTION_IDS).toContain(DEFAULT_OPTIONS_SECTION);

    // A section id from an older build must still resolve to a real section.
    // "general" is now one of those: a machine that was left on it opens on
    // Providers rather than on nothing.
    for (const gone of ["general", "theme", "legacy-removed-section"])
      expect(validateOptionsSectionId(gone)).toBe(false);

    // The page names every entry from the shared vocabulary.
    const options = read("src/options.ts");
    for (const [id, key] of [
      ["appearance", "sectionAppearance"],
      ["session", "sectionSession"],
    ] as const)
      expect(options).toContain(`${id}: text.${key}`);

    // Both are translated. The AWS Console heading inside the first one names a
    // product, so it is deliberately the same in both languages — asserted here
    // so it reads as a decision rather than as a string somebody forgot.
    for (const key of [
      "sectionAppearance",
      "appearanceTitle",
      "sectionSession",
    ] as const)
      expect(providerCopy("ja")[key]).not.toBe(providerCopy("en")[key]);
    expect(providerCopy("ja").sectionConsole).toBe(
      providerCopy("en").sectionConsole,
    );
  });

  it("leaves no orphan of the section they replaced", () => {
    for (const orphan of [
      "createGeneralSettingsSection",
      "general-settings-section",
      "sectionGeneral",
      "generalIntro",
      "options-general",
    ])
      for (const path of filesUnder("src"))
        expect(read(path), `${orphan} in ${path}`).not.toContain(orphan);

    expect(Object.keys(providerCopy("en"))).not.toContain("sectionGeneral");
    expect(Object.keys(providerCopy("ja"))).not.toContain("generalIntro");
  });
});

const appearanceOf = (locale: Locale = "en") => {
  const recorded = { themes: [] as string[], locales: [] as string[] };
  const section = createAppearanceSettingsSection({
    locale,
    theme: "system",
    onThemeChange: (preference) => recorded.themes.push(preference),
    onLocaleChange: (next) => recorded.locales.push(next),
  });
  return { section, element: asFake(section.element), recorded };
};

describe("the Appearance section", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("holds the two settings about how this extension is drawn, and nothing else", () => {
    const { section, element } = appearanceOf();

    expect(element.id).toBe("options-appearance");
    expect(element.getAttribute("aria-labelledby")).toBe(
      "options-appearance-title",
    );
    // THE HEADING IS NOT THE MENU ENTRY. Two panels were folded into one, and
    // the entry that opens it is "General" — a heading repeating that word
    // told the reader nothing about which of the two they were looking at.
    expect(byId(element, "options-appearance-title").textContent).toBe(
      providerCopy("en").appearanceTitle,
    );
    expect(providerCopy("en").appearanceTitle).not.toBe(
      providerCopy("en").sectionAppearance,
    );

    const theme = byId(element, "options-theme");
    expect(theme.tagName).toBe("select");
    expect(theme.options.map((option) => option.value)).toEqual([
      ...THEME_PREFERENCES,
    ]);
    // No paragraph of its own: the three state names are the whole explanation
    // the control needs.
    expect(theme.getAttribute("aria-describedby")).toBeNull();

    const language = byId(element, "options-locale");
    expect(language.tagName).toBe("select");
    // "Match the browser" first, and it is the default: naming a language for
    // somebody whose browser already states one is picking for them.
    expect(language.options.map((option) => option.value)).toEqual([
      "system",
      "en",
      "ja",
      "zh-CN",
      "zh-TW",
      "ko",
      "de",
      "fr",
      "es",
      "pt-BR",
    ]);
    expect(
      language.options.map((option) => option.getAttribute("lang")),
    ).toEqual([null, ...SUPPORTED_LOCALES]);
    expect(language.value).toBe("en");

    // Nothing about sessions or about AWS's pages ended up here.
    const ids = idsInOrder(element);
    for (const elsewhere of [
      "options-lifecycle-automation",
      "options-console-headerTint",
      "options-auto-refresh",
    ])
      expect(ids).not.toContain(elsewhere);

    // NO POINTER TO THE CONSOLE SETTINGS. There was one while they were
    // separate pages; they are now adjacent on this one, so it sent the reader
    // to something already on their screen and cost the section a line.
    for (const locale of ["en", "ja"] as const)
      expect(providerCopy(locale).appearanceIntro).not.toContain(
        providerCopy(locale).consoleEnhancementsLabel,
      );

    // Relabelled in place, control values untouched.
    section.setLocale("ja");
    expect(byId(element, "options-appearance-title").textContent).toBe(
      providerCopy("ja").appearanceTitle,
    );
    // The page is in Japanese now; the SELECT still shows what the reader
    // chose, which is a different question and was never "ja".
    expect(language.value).toBe("en");
    // A language is named in itself, so it stays legible whichever language
    // the page is in. "Match the browser" is not a language name, so it is the
    // one entry that follows the page.
    expect(language.options.map((option) => option.textContent)).toEqual([
      providerCopy("ja").localeSystem,
      ...SUPPORTED_LOCALES.map((tag) => LOCALE_NAMES[tag]),
    ]);
  });

  it("applies an appearance immediately, without a reload", () => {
    const painted = new FakeElement("html");
    const mirror = new Map<string, string>();
    const controller = createThemeController({
      root: painted,
      media: null,
      mirror: {
        getItem: (key) => mirror.get(key) ?? null,
        setItem: (key, value) => {
          mirror.set(key, value);
        },
      },
      initial: "system",
    });
    // Exactly what the page does with the control's report.
    const written: Array<Partial<UiSettings>> = [];
    const section = createAppearanceSettingsSection({
      locale: "en",
      localePreference: "system",
      theme: controller.preference(),
      onThemeChange: (preference) => {
        controller.set(preference);
        written.push({ theme: preference });
      },
      onLocaleChange: () => undefined,
    });
    const control = byId(asFake(section.element), "options-theme");

    control.value = "dark";
    control.dispatch("change");

    // The surface is already repainted; the write only makes the other
    // surfaces and the next open agree with it.
    expect(painted.getAttribute(THEME_ATTRIBUTE)).toBe("dark");
    expect(mirror.get(THEME_MIRROR_KEY)).toBe("dark");
    expect(written).toEqual([{ theme: "dark" }]);

    // A theme pinned on another surface moves this one without echoing back.
    section.setTheme("light");
    expect(control.value).toBe("light");
    expect(written).toHaveLength(1);
  });

  it("reports each supported language and ignores any other value", () => {
    const { element, recorded } = appearanceOf();

    const language = byId(element, "options-locale");
    for (const value of ["pt-BR", "zh-TW", "system"]) {
      language.value = value;
      language.dispatch("change");
    }
    expect(recorded.locales).toEqual(["pt-BR", "zh-TW", "system"]);

    for (const value of ["pt_BR", "zh-cn", "EN", "it", ""]) {
      language.value = value;
      language.dispatch("change");
    }
    expect(recorded.locales).toEqual(["pt-BR", "zh-TW", "system"]);
  });

  it("shows the stored preference, not the language the page resolved to", () => {
    const section = createAppearanceSettingsSection({
      locale: "de",
      localePreference: "system",
      theme: "system",
      onThemeChange: () => undefined,
      onLocaleChange: () => undefined,
    });
    const language = byId(asFake(section.element), "options-locale");
    expect(language.value).toBe("system");

    section.setLocale("fr");
    expect(language.value).toBe("system");
    expect(language.options[0].textContent).toBe(
      providerCopy("fr").localeSystem,
    );

    section.setLocalePreference("ko");
    expect(language.value).toBe("ko");
  });

  it("reports a language change, and reflects a stored record without echoing it", () => {
    const { section, element, recorded } = appearanceOf();

    const language = byId(element, "options-locale");
    language.value = "ja";
    language.dispatch("change");
    expect(recorded.locales).toEqual(["ja"]);

    // The language the page is DRAWN in and the entry the select SHOWS are two
    // questions: "system" is an answer to the second only, so moving the first
    // must not silently rewrite the reader's stored choice to a language.
    section.setLocale("en");
    expect(language.value).toBe("ja");
    section.setLocalePreference("en");
    expect(language.value).toBe("en");
    expect(recorded.locales).toEqual(["ja"]);

    // Each control writes one field of a shared record, and the page puts the
    // whole record back, so no preference can drop another.
    expect(
      validateUiSettings({
        ...DEFAULT_UI_SETTINGS,
        locale: "ja",
        renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
        lifecycleAutomationEnabled: false,
        autoRefreshIntervalMinutes: 15,
        renewalNoticeSeconds: 8,
      }),
    ).toBe(true);
    // Merging rather than replacing is exercised in
    // tests/ui-settings-writer.test.ts, against the function that does it.
    expect(read("src/options.ts")).toContain("persistUiSettingsPatch(");
  });
});

const sessionOf = (
  overrides: Partial<{
    locale: "en" | "ja";
  }> = {},
) => {
  const recorded = {
    automation: [] as boolean[],
    sameAccount: [] as string[],
  };
  const section = createSessionSettingsSection({
    locale: overrides.locale ?? "en",
    renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
    lifecycleAutomationEnabled: DEFAULT_UI_SETTINGS.lifecycleAutomationEnabled,
    sameAccountSwitching: true,
    sameAccountEntry: "ask",
    onLifecycleAutomationChange: (enabled) => recorded.automation.push(enabled),
    onSameAccountSwitchingChange: () => undefined,
    onSameAccountEntryChange: (entry) => recorded.sameAccount.push(entry),
    onRenewBeforeMinutesChange: () => undefined,
  });
  return { section, element: asFake(section.element), recorded };
};

describe("the Sessions section", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("reads from the widest question to the narrowest", () => {
    const { element } = sessionOf();

    expect(element.id).toBe("options-session");
    expect(byId(element, "options-session-title").textContent).toBe(
      providerCopy("en").sectionSession,
    );

    // Whether any of this runs unattended, then which of your sessions a
    // switch may be posted from, then what that does to the session on screen.
    precedes(
      element,
      "options-lifecycle-automation",
      "options-same-account-switching",
    );
    precedes(
      element,
      "options-same-account-switching",
      "options-same-account-entry-ask",
    );
  });

  it("reports an automation change and reflects a stored record without echoing it", () => {
    const { section, element, recorded } = sessionOf();

    const automation = byId(element, "options-lifecycle-automation");
    expect(automation.type).toBe("checkbox");
    expect(automation.getAttribute("aria-describedby")).toBe(
      "options-lifecycle-automation-help",
    );
    expect(byId(element, "options-lifecycle-automation-help").textContent).toBe(
      providerCopy("en").lifecycleAutomationHelp,
    );

    automation.checked = false;
    automation.dispatch("change");
    expect(recorded.automation).toEqual([false]);

    section.setLifecycleAutomation(true);
    expect(automation.checked).toBe(true);
    expect(recorded.automation).toEqual([false]);

    section.setLocale("ja");
    expect(byId(element, "options-lifecycle-automation-help").textContent).toBe(
      providerCopy("ja").lifecycleAutomationHelp,
    );
  });

  it("says what an option does, and folds away why it is shaped that way", () => {
    const { section, element, recorded } = sessionOf();

    // The default is the one that asks, and its always-visible paragraph is
    // about what happens — not about why we chose it for the reader.
    const ask = byId(element, "options-same-account-entry-ask");
    expect(ask.checked).toBe(true);
    const askHelp = byId(element, "options-same-account-entry-ask-help");
    expect(askHelp.textContent).toBe(
      providerCopy("en").sameAccountEntryHelps.ask,
    );

    const askDetail = detailOf(element, "options-same-account-entry-ask-help");
    expect(askDetail.hidden).toBe(false);
    expect(textOf(askDetail)).toContain(providerCopy("en").detailsSummary);
    expect(textOf(askDetail)).toContain(
      providerCopy("en").sameAccountEntryDetail.ask,
    );
    // Folded, not merely present: the reasoning is behind a control the reader
    // has to open.
    expect(askDetail.tagName).toBe("details");
    expect(askDetail.open).toBeFalsy();

    // "Add" is the plain behaviour and has nothing to justify, so its
    // disclosure is hidden rather than empty.
    expect(
      detailOf(element, "options-same-account-entry-add-help").hidden,
    ).toBe(true);

    const replace = byId(element, "options-same-account-entry-replace");
    replace.checked = true;
    replace.dispatch("change");
    expect(recorded.sameAccount).toEqual(["replace"]);

    // Both halves follow the language.
    section.setLocale("ja");
    expect(askHelp.textContent).toBe(
      providerCopy("ja").sameAccountEntryHelps.ask,
    );
    expect(textOf(askDetail)).toContain(
      providerCopy("ja").sameAccountEntryDetail.ask,
    );
  });

  it("keeps the reasoning out of the description a screen reader announces", () => {
    const { element } = sessionOf();

    // aria-describedby names the short paragraph only. A disclosure the reader
    // can open is the place for the rest; announcing it before every control
    // would be reading the design notes aloud.
    for (const [control, help] of [
      ["options-same-account-switching", "options-same-account-switching-help"],
    ] as const) {
      expect(byId(element, control).getAttribute("aria-describedby")).toBe(
        help,
      );
      expect(textOf(detailOf(element, help))).not.toBe("");
    }

    // And the short paragraph really is short: it was one seven-line block
    // that opened by quoting the format of ~/.aws/config.
    for (const locale of ["en", "ja"] as const) {
      const text = providerCopy(locale);
      expect(text.sameAccountSwitchingHelp.length).toBeLessThan(
        text.sameAccountSwitchingDetail.length,
      );
      expect(text.sameAccountSwitchingHelp).not.toContain("~/.aws/config");
      expect(text.sameAccountSwitchingDetail).toContain("~/.aws/config");
    }
  });
});

const consoleOf = (
  overrides: Partial<{
    locale: "en" | "ja";
    consoleEnhancements: ConsoleEnhancements;
    renewalNoticeSeconds: number;
  }> = {},
) => {
  const recorded = {
    enhancements: [] as ConsoleEnhancements[],
    seconds: [] as number[],
  };
  const section = createConsoleSettingsSection({
    locale: overrides.locale ?? "en",
    consoleEnhancements:
      overrides.consoleEnhancements ?? DEFAULT_CONSOLE_ENHANCEMENTS,
    renewalNoticeSeconds:
      overrides.renewalNoticeSeconds ??
      DEFAULT_UI_SETTINGS.renewalNoticeSeconds,
    onConsoleEnhancementsChange: (value) => recorded.enhancements.push(value),
    onRenewalNoticeSecondsChange: (seconds) => recorded.seconds.push(seconds),
  });
  return { section, element: asFake(section.element), recorded };
};

describe("the AWS Console section", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("is one switch per whole behaviour, and needs no group inside it", () => {
    const { section, element, recorded } = consoleOf();

    expect(element.id).toBe("options-console");
    expect(byId(element, "options-console-title").textContent).toBe(
      providerCopy("en").sectionConsole,
    );

    for (const name of CONSOLE_ENHANCEMENTS) {
      const box = byId(element, `options-console-${name}`);
      expect(box.type).toBe("checkbox");
      expect(box.checked).toBe(DEFAULT_CONSOLE_ENHANCEMENTS[name]);
      expect(box.getAttribute("aria-describedby")).toBe(
        `options-console-${name}-help`,
      );
    }

    // The section IS the question, so the switches are not wrapped in a
    // fieldset that would ask it a second time.
    const box = byId(element, "options-console-headerTint");
    box.checked = false;
    box.dispatch("change");
    expect(recorded.enhancements).toEqual([
      { ...DEFAULT_CONSOLE_ENHANCEMENTS, headerTint: false },
    ]);

    section.setConsoleEnhancements(DEFAULT_CONSOLE_ENHANCEMENTS);
    expect(byId(element, "options-console-headerTint").checked).toBe(true);
    expect(recorded.enhancements).toHaveLength(1);

    section.setLocale("ja");
    expect(byId(element, "options-console-headerTint-help").textContent).toBe(
      providerCopy("ja").consoleEnhancementHelp.headerTint,
    );
  });

  it("nests the notice duration under the switch that produces the notice", () => {
    const { section, element, recorded } = consoleOf();

    // Directly after the switch, and before the next one — it is the second
    // half of that decision, not a setting of its own at the end of the page.
    precedes(
      element,
      "options-console-renewalNotice",
      "options-renewal-notice-seconds",
    );
    precedes(
      element,
      "options-renewal-notice-seconds",
      "options-console-japaneseMenuFit",
    );

    const seconds = byId(element, "options-renewal-notice-seconds");
    expect(seconds.type).toBe("number");
    expect(seconds.value).toBe(
      String(DEFAULT_UI_SETTINGS.renewalNoticeSeconds),
    );
    expect(seconds.disabled).toBe(false);

    seconds.value = "3";
    seconds.dispatch("change");
    expect(recorded.seconds).toEqual([3]);

    // A duration that is not one is read as the default rather than stored.
    seconds.value = "-1";
    seconds.dispatch("change");
    expect(seconds.value).toBe(
      String(DEFAULT_UI_SETTINGS.renewalNoticeSeconds),
    );

    section.setRenewalNoticeSeconds(12);
    expect(seconds.value).toBe("12");

    // Its help no longer explains how to turn the notice off: the switch that
    // does is the one it is nested under.
    for (const locale of ["en", "ja"] as const)
      expect(providerCopy(locale).renewalNoticeSecondsHelp).not.toContain(
        providerCopy(locale).consoleEnhancementNames.renewalNotice,
      );
  });

  it("makes the duration inoperable while the notice is off", () => {
    const { section, element } = consoleOf({
      consoleEnhancements: {
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        renewalNotice: false,
      },
    });

    const seconds = byId(element, "options-renewal-notice-seconds");
    expect(seconds.disabled).toBe(true);

    const notice = byId(element, "options-console-renewalNotice");
    notice.checked = true;
    notice.dispatch("change");
    expect(seconds.disabled).toBe(false);

    // A record adopted from storage moves it too, not only a click.
    section.setConsoleEnhancements({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      renewalNotice: false,
    });
    expect(seconds.disabled).toBe(true);
  });

  it("folds the reasoning away from the two switches that had a page of it", () => {
    const { element } = consoleOf();

    for (const name of ["renewalNotice", "japaneseMenuFit"] as const) {
      const detail = detailOf(element, `options-console-${name}-help`);
      expect(detail.hidden).toBe(false);
      expect(textOf(detail)).toContain(
        providerCopy("en").consoleEnhancementDetail[name],
      );
      // What the switch DOES stays visible.
      expect(byId(element, `options-console-${name}-help`).textContent).toBe(
        providerCopy("en").consoleEnhancementHelp[name],
      );
    }

    // The two that need no justification have nothing folded away.
    for (const name of ["headerTint", "quietSignOut"] as const)
      expect(detailOf(element, `options-console-${name}-help`).hidden).toBe(
        true,
      );
  });
});

describe("the top of the options page", () => {
  it("carries the title and nothing a settings page would not put there", () => {
    const options = read("src/options.ts");
    const header = options.slice(
      options.indexOf("const header = document.createElement"),
      options.indexOf("root.append(header)"),
    );

    expect(header.length).toBeGreaterThan(0);
    // The title and the page's own intro; no control, and no explanatory
    // paragraph belonging to one.
    expect(header).toContain("header.append(heading, intro)");
    expect(header).not.toContain("createThemeSelect");
    expect(header).not.toContain("themeSelect");
    expect(options).not.toContain("createThemeSelect");
    // The appearance control is mounted where the menu can reach it.
    expect(options).toContain("createAppearanceSettingsSection(");
    expect(options).toContain(
      'shell.panelOf("appearance").append(appearance.element)',
    );
  });

  it("leaves no orphan of the control's old home", () => {
    // The shipped sources only: a test that asserts a key is gone has to be
    // allowed to name it.
    const sources = filesUnder("src");

    for (const orphan of [
      "themeHelp",
      "options-theme-help",
      "options-header-title",
      "themeSelect",
      "persistTheme",
    ])
      for (const path of sources)
        expect(read(path), `${orphan} in ${path}`).not.toContain(orphan);

    // Including the copy vocabulary and the stylesheet the old placement
    // needed.
    expect(Object.keys(providerCopy("en"))).not.toContain("themeHelp");
    const css = read("src/options.css");
    expect(css).not.toContain(".options-header-title");
    expect(css).not.toContain(".options-theme");
  });
});

describe("the pre-paint theme stamp", () => {
  // The whole point of the file is that it runs before anything is rendered,
  // so it is executed here rather than only read: a stamp that throws, or one
  // that stamps a value the stylesheet does not key on, would leave the page
  // painting the wrong theme for a frame.
  const stamp = (stored: string | null | (() => never)): string | null => {
    const documentElement = new FakeElement("html");
    runInNewContext(read("public/theme-init.js"), {
      document: { documentElement },
      localStorage: {
        getItem: () => (typeof stored === "function" ? stored() : stored),
      },
    });
    return documentElement.getAttribute(THEME_ATTRIBUTE);
  };

  it("still stamps the mirrored preference on the root element before the first paint", () => {
    for (const preference of ["light", "dark"] as const)
      expect(stamp(preference)).toBe(preference);
    // Nothing pinned, an unknown value, and a storage that refuses to be read
    // are all the same answer: follow the browser.
    expect(stamp(null)).toBe("system");
    expect(stamp("sepia")).toBe("system");
    expect(
      stamp(() => {
        throw new Error("denied");
      }),
    ).toBe("system");
  });

  it("is still referenced as a blocking classic script by the page that hosts the control", () => {
    const html = read("options.html");
    const tag = /<script([^>]*)src="\/theme-init\.js"([^>]*)>/.exec(html);

    expect(tag).not.toBeNull();
    // Deferred (module) would be a paint too late; inline would make Manifest
    // V3 refuse to load the extension at all.
    expect(`${tag![1]}${tag![2]}`).not.toContain("module");
    expect(html).not.toMatch(/<script(?![^>]+src=)[^>]*>/);
    expect(read("public/theme-init.js")).toContain(THEME_MIRROR_KEY);
  });
});
