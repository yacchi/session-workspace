import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createOptionsSectionShell } from "../src/application/options-section-shell";
import { providerCopy } from "../src/application/provider-ui";
import { optionsSectionLabels } from "./mounted-surfaces";
import {
  DEFAULT_OPTIONS_SECTION,
  OPTIONS_SECTION_IDS,
  validateOptionsSectionId,
  type OptionsSectionId,
} from "../src/domain/options-section";
import { ORGANIZATION_SETTINGS_OPEN } from "../src/domain/organization-gate";
import { ChromeStorageOptionsSectionRepository } from "../src/infrastructure/options-section-repository";
import type { KeyValueArea } from "../src/infrastructure/storage-areas";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

class MemoryLocalArea implements KeyValueArea {
  readonly values: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.values ? { [key]: this.values[key] } : {};
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.values, items);
  }

  async remove(key: string): Promise<void> {
    delete this.values[key];
  }
}

const labelsOf = optionsSectionLabels;

const shellOf = (onSelect?: (section: OptionsSectionId) => void) =>
  createOptionsSectionShell({ labels: labelsOf("en"), onSelect });

const asFake = (element: unknown): FakeElement => element as FakeElement;

// A keydown carrying only what the handler reads, plus a record of whether the
// default was suppressed (an unsuppressed ArrowDown scrolls the page instead of
// moving the menu).
const keydown = (key: string) => {
  const event = { key, prevented: false };
  return {
    event: {
      key,
      preventDefault: () => {
        event.prevented = true;
      },
    } as unknown,
    state: event,
  };
};

// The body of a CSS rule or at-rule, matched by counting braces so a nested
// media query is returned whole instead of up to the first "}".
const cssBlock = (css: string, header: string): string => {
  const start = css.indexOf(`${header} {`);
  expect(start, `missing CSS rule: ${header}`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  for (let index = start + header.length; index < css.length; index += 1) {
    if (css[index] === "{") depth += 1;
    else if (css[index] === "}") {
      depth -= 1;
      if (depth === 0)
        return css.slice(css.indexOf("{", start) + 1, index).trim();
    }
  }
  throw new Error(`unterminated CSS rule: ${header}`);
};

describe("Options side menu shell", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("renders every section in order as a keyboard-navigable tablist", () => {
    const shell = shellOf();
    const menu = asFake(shell.menu);

    expect(menu.getAttribute("role")).toBe("tablist");
    expect(menu.getAttribute("aria-orientation")).toBe("vertical");
    expect(menu.getAttribute("aria-label")).toBe(
      providerCopy("en").optionsMenu,
    );
    expect(OPTIONS_SECTION_IDS).toEqual([
      "appearance",
      "session",
      "providers",
      "manual",
      "script",
      "assistant",
      "effective",
      "tags",
      "storage",
      ...(ORGANIZATION_SETTINGS_OPEN ? ["organization"] : []),
      "diagnostics",
    ]);
    expect(menu.children.map((tab) => tab.id)).toEqual(
      OPTIONS_SECTION_IDS.map((section) => `options-tab-${section}`),
    );
    for (const section of OPTIONS_SECTION_IDS) {
      const tab = asFake(shell.tabOf(section));
      const panel = asFake(shell.panelOf(section));
      expect(tab.getAttribute("role")).toBe("tab");
      expect(tab.getAttribute("aria-controls")).toBe(panel.id);
      expect(panel.getAttribute("role")).toBe("tabpanel");
      expect(panel.getAttribute("aria-labelledby")).toBe(tab.id);
      // The panel scrolls, so a keyboard user has to be able to reach it.
      expect(panel.getAttribute("tabindex")).toBe("0");
    }
  });

  it("shows the selected section's content and identifies it without relying on colour", () => {
    const shell = shellOf();
    // Each panel carries its own content, exactly as the page mounts it.
    for (const section of OPTIONS_SECTION_IDS) {
      const marker = new FakeElement("section");
      marker.id = `content-${section}`;
      asFake(shell.panelOf(section)).append(marker);
    }

    expect(shell.selected()).toBe(DEFAULT_OPTIONS_SECTION);
    for (const section of OPTIONS_SECTION_IDS) {
      shell.select(section);

      expect(shell.selected()).toBe(section);
      for (const other of OPTIONS_SECTION_IDS) {
        const tab = asFake(shell.tabOf(other));
        const panel = asFake(shell.panelOf(other));
        const active = other === section;
        expect(panel.hidden).toBe(!active);
        expect(tab.getAttribute("aria-selected")).toBe(
          active ? "true" : "false",
        );
        // Roving tabindex: one stop for the whole menu.
        expect(tab.getAttribute("tabindex")).toBe(active ? "0" : "-1");
      }
      // The content stays mounted in its own panel; selecting never re-parents
      // or drops it.
      expect(asFake(shell.panelOf(section)).children[0].id).toBe(
        `content-${section}`,
      );
    }
  });

  it("moves between sections with the arrow keys, wrapping, and keeps focus on the menu", () => {
    const selected: OptionsSectionId[] = [];
    const shell = shellOf((section) => selected.push(section));
    const press = (from: OptionsSectionId, key: string): void => {
      const { event, state } = keydown(key);
      asFake(shell.tabOf(from)).dispatch("keydown", event);
      expect(state.prevented).toBe(true);
    };

    press("providers", "ArrowDown");
    expect(shell.selected()).toBe("manual");
    expect(asFake(shell.tabOf("manual")).focused).toBe(1);

    press("manual", "ArrowUp");
    expect(shell.selected()).toBe("providers");

    // Wrapping in both directions, so no section is ever unreachable — the
    // preference sections sit above the one a fresh install lands on, and are
    // reached by going up from it as much as by Home.
    press("providers", "ArrowUp");
    expect(shell.selected()).toBe("session");
    press("session", "Home");
    expect(shell.selected()).toBe("appearance");
    press("appearance", "ArrowUp");
    expect(shell.selected()).toBe("diagnostics");
    press("diagnostics", "ArrowRight");
    expect(shell.selected()).toBe("appearance");

    press("appearance", "End");
    expect(shell.selected()).toBe("diagnostics");
    press("diagnostics", "Home");
    expect(shell.selected()).toBe("appearance");

    // An unrelated key is left to the browser.
    const { event, state } = keydown("a");
    asFake(shell.tabOf("appearance")).dispatch("keydown", event);
    expect(state.prevented).toBe(false);
    expect(shell.selected()).toBe("appearance");

    expect(selected).toEqual([
      "manual",
      "providers",
      "session",
      "appearance",
      "diagnostics",
      "appearance",
      "diagnostics",
      "appearance",
    ]);
  });

  it("reports a clicked section once and relabels the menu when the locale changes", () => {
    const selected: OptionsSectionId[] = [];
    const shell = shellOf((section) => selected.push(section));

    asFake(shell.tabOf("storage")).dispatch("click");
    asFake(shell.tabOf("storage")).dispatch("click");
    expect(selected).toEqual(["storage"]);

    shell.setLabels(labelsOf("ja"));
    expect(asFake(shell.menu).getAttribute("aria-label")).toBe(
      providerCopy("ja").optionsMenu,
    );
    expect(asFake(shell.tabOf("script")).textContent).toBe(
      providerCopy("ja").sectionScript,
    );
    // Relabelling is not a selection change.
    expect(shell.selected()).toBe("storage");
  });

  it("remembers the section per device and restores it on the next load", async () => {
    const area = new MemoryLocalArea();
    const store = new ChromeStorageOptionsSectionRepository(area);

    expect(await store.read()).toBe(DEFAULT_OPTIONS_SECTION);

    const first = shellOf((section) => {
      void store.write(section);
    });
    asFake(first.tabOf("script")).dispatch("click");
    await Promise.resolve();
    // Local storage only: this is a position on this screen, not a synced
    // preference.
    expect(area.values).toEqual({
      "settings.optionsSection": "script",
    });

    const reloaded = shellOf();
    reloaded.select(await store.read());
    expect(reloaded.selected()).toBe("script");
    expect(asFake(reloaded.panelOf("script")).hidden).toBe(false);
    expect(asFake(reloaded.panelOf("providers")).hidden).toBe(true);

    // A stored value from an older build (or a hand-edited one) must not leave
    // the page with nothing selected.
    await area.set({ "settings.optionsSection": "no-such-section" });
    expect(await store.read()).toBe(DEFAULT_OPTIONS_SECTION);
    expect(validateOptionsSectionId("no-such-section")).toBe(false);
    for (const section of OPTIONS_SECTION_IDS)
      expect(validateOptionsSectionId(section)).toBe(true);
  });
});

describe("Options page layout", () => {
  it("mounts every existing surface into its own section instead of dropping one", () => {
    const options = read("src/options.ts");

    for (const section of OPTIONS_SECTION_IDS)
      expect(options).toContain(`shell.panelOf("${section}")`);
    // The surfaces that already existed, each now inside a panel.
    expect(options).toContain("createProviderStatusPanel(");
    expect(options).toContain("createProviderDiagnosticsSection(");
    expect(options).toContain("createStorageModePanel(");
    expect(options).toContain('iniEditor.id = "ini"');
    expect(options).toContain('field("provider-script", scriptEditor)');
    expect(options).toContain("config-activate");
    // Nothing is appended straight to <main> any more except the header and the
    // menu/content body.
    const rootAppends = options.match(/root\.append\(([^)]*)\)/g) ?? [];
    expect(rootAppends).toEqual([
      "root.append(header)",
      "root.append(shell.element)",
    ]);
  });

  // The manual route is meant to be: open options, click Manual, type, save.
  // Nothing about it may depend on the provider table, and the editor has to be
  // the growing kind rather than a fixed short box.
  it("keeps the manual INI route inside its own section, with its own save", () => {
    const options = read("src/options.ts");
    const manual = options.slice(
      options.indexOf("const manual = document.createElement"),
      options.indexOf('shell.panelOf("manual").append(manual)'),
    );
    expect(manual.length).toBeGreaterThan(0);
    expect(manual).toContain('iniEditor.id = "ini"');
    expect(manual).toContain('iniEditor.className = "options-editor"');
    expect(manual).toContain('activateConfiguration.id = "config-activate"');
    // The activation handler reads the editor and nothing else -- no provider
    // has to be selected, saved or enabled first.
    expect(options).toContain("rawIni: string = iniEditor.value");
    expect(manual).not.toContain("providerList");
    expect(manual).not.toContain("latestSettings");
  });

  // The script section is where a script is written.
  it("puts the script editor in the script section", () => {
    const options = read("src/options.ts");
    expect(options).toContain('field("provider-script", scriptEditor)');
    // The shipped script is a file, offered from that file: no script text is
    // spelled out in the page source.
    expect(options).not.toContain("const pipeline");
    // The editor left the popup rather than being duplicated into both pages.
    expect(read("src/popup.ts")).not.toContain('"provider-script"');
  });

  it("localizes the menu and the script section in both locales", () => {
    const options = read("src/options.ts");
    const ja = providerCopy("ja");
    const en = providerCopy("en");

    for (const key of [
      "optionsMenu",
      "sectionScript",
      "scriptSavedWithProvider",
    ] as const) {
      expect(options).toContain(`text.${key}`);
      expect(ja[key].length).toBeGreaterThan(0);
      expect(en[key].length).toBeGreaterThan(0);
    }
    expect(ja.scriptSavedWithProvider).not.toBe(en.scriptSavedWithProvider);
    expect(ja.optionsMenu).not.toBe(en.optionsMenu);
    expect(ja.sectionScript).toBe("スクリプト");
  });

  it("gives the editors the available height and keeps a narrow window usable", () => {
    const css = read("src/options.css");

    // The layout chain that lets a textarea grow: the page fills the window,
    // the body splits into menu and content, and the section stretches.
    expect(cssBlock(css, "main")).toContain("height: 100%");
    const body = cssBlock(css, ".options-body");
    expect(body).toContain("display: flex");
    expect(body).toContain("min-height: 0");
    // Grow, but never shrink below the content: the growth is what gives the
    // editors the room, and the refusal to shrink is what keeps the section's
    // background under everything it holds.
    expect(cssBlock(css, ".options-panel > .options-section")).toContain(
      "flex: 1 0 auto",
    );
    for (const rule of [".options-editor", ".options-field-grow textarea"]) {
      const block = cssBlock(css, rule);
      expect(block).toContain("flex: 1 1 auto");
      expect(block).toMatch(/min-height: \d+px/);
    }
    // Hidden panels must stay hidden despite the flex display above.
    expect(cssBlock(css, ".options-panel[hidden]")).toContain("display: none");
    // The selected entry is styled off aria-selected, not off a colour-only
    // class the assistive layer cannot see.
    expect(css).toContain('.options-menu-item[aria-selected="true"]');

    // A narrow window collapses the menu into a scrollable strip: it is never
    // hidden, and the content is never clipped away.
    const narrow = cssBlock(css, "@media (max-width: 720px)");
    expect(cssBlock(narrow, ".options-body")).toContain(
      "flex-direction: column",
    );
    const menu = cssBlock(narrow, ".options-menu");
    expect(menu).toContain("flex-direction: row");
    expect(menu).toContain("overflow-x: auto");
    expect(menu).not.toContain("display: none");
    expect(cssBlock(narrow, ".options-content")).toContain("overflow: visible");
    expect(narrow).not.toContain("visibility: hidden");
  });
});

describe.runIf(!ORGANIZATION_SETTINGS_OPEN)(
  "Organization section is closed",
  () => {
    beforeEach(() => {
      installFakeDocument();
    });
    afterEach(() => {
      removeFakeDocument();
    });

    it("leaves the organization out of the section list and the validator", () => {
      expect(OPTIONS_SECTION_IDS).not.toContain("organization");
      expect(OPTIONS_SECTION_IDS).toHaveLength(10);
      expect(validateOptionsSectionId("organization")).toBe(false);
    });

    it("reads a remembered organization section back as the default", async () => {
      const area = new MemoryLocalArea();
      await area.set({ "settings.optionsSection": "organization" });
      const store = new ChromeStorageOptionsSectionRepository(area);

      expect(await store.read()).toBe(DEFAULT_OPTIONS_SECTION);
    });

    it("mounts no organization tab or panel in the real shell", () => {
      const shell = shellOf();
      const menu = asFake(shell.menu);

      expect(menu.children.map((tab) => tab.id)).not.toContain(
        "options-tab-organization",
      );
      const panelIds = OPTIONS_SECTION_IDS.map(
        (section) => asFake(shell.panelOf(section)).id,
      );
      expect(panelIds).not.toContain("options-panel-organization");
      expect(shell.panelOf("organization")).toBeUndefined();
      expect(shell.tabOf("organization")).toBeUndefined();
    });

    it("skips the organization position when moving with the keyboard", () => {
      const shell = shellOf();

      asFake(shell.tabOf("storage")).dispatch("keydown", keydown("End").event);
      expect(shell.selected()).toBe("diagnostics");

      asFake(shell.tabOf("storage")).dispatch(
        "keydown",
        keydown("ArrowDown").event,
      );
      expect(shell.selected()).toBe("diagnostics");
    });
  },
);
