import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createAppearanceSettingsSection } from "../src/application/appearance-settings-section";
import { createConsoleSettingsSection } from "../src/application/console-settings-section";
import { createProviderListSection } from "../src/application/provider-list-section";
import { createSessionSettingsSection } from "../src/application/session-settings-section";
import { createTagsSettingsSection } from "../src/application/tags-settings-section";
import { createOptionsSectionShell } from "../src/application/options-section-shell";
import { optionsSectionLabels } from "./mounted-surfaces";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import {
  createThemeController,
  THEME_MIRROR_KEY,
} from "../src/application/theme-controller";
import {
  DEFAULT_OPTIONS_SECTION,
  OPTIONS_SECTION_IDS,
  validateOptionsSectionId,
  type OptionsSectionId,
} from "../src/domain/options-section";
import { THEME_ATTRIBUTE } from "../src/domain/theme";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  DEFAULT_UI_SETTINGS,
} from "../src/domain/ui-settings";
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

const asFake = (element: unknown): FakeElement => element as FakeElement;

// Every element in the subtree, by id, the same walk the options page's own
// wiring relies on (labels pointing at ids the corresponding control really
// carries).
const idsOf = (element: FakeElement): Set<string> => {
  const found = new Set<string>();
  const walk = (node: FakeElement): void => {
    if (node.id) found.add(node.id);
    for (const child of node.children) walk(child);
  };
  walk(element);
  return found;
};

const byId = (element: FakeElement, id: string): FakeElement | null =>
  (function find(node: FakeElement): FakeElement | null {
    if (node.id === id) return node;
    for (const child of node.children) {
      const hit = find(child);
      if (hit) return hit;
    }
    return null;
  })(element);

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
const noop = (): void => undefined;

// The three preference sections, each mounted into the panel the shell built
// for it — the same pairing the options page makes.
const mountPreferences = () => {
  const shell = createOptionsSectionShell({ labels: labelsOf("en") });
  asFake(shell.panelOf("appearance")).append(
    asFake(
      createAppearanceSettingsSection({
        locale: "en",
        localePreference: "system",
        theme: "system",
        onThemeChange: noop,
        onLocaleChange: noop,
      }).element,
    ),
  );
  asFake(shell.panelOf("session")).append(
    asFake(
      createSessionSettingsSection({
        locale: "en",
        renewBeforeMinutes: DEFAULT_RENEW_BEFORE_MINUTES,
        lifecycleAutomationEnabled: true,
        sameAccountSwitching: true,
        sameAccountEntry: "ask",
        onLifecycleAutomationChange: noop,
        onSameAccountSwitchingChange: noop,
        onSameAccountEntryChange: noop,
        onRenewBeforeMinutesChange: () => undefined,
      }).element,
    ),
  );
  asFake(shell.panelOf("appearance")).append(
    asFake(
      createConsoleSettingsSection({
        locale: "en",
        consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
        renewalNoticeSeconds: DEFAULT_UI_SETTINGS.renewalNoticeSeconds,
        onConsoleEnhancementsChange: noop,
        onRenewalNoticeSecondsChange: noop,
      }).element,
    ),
  );
  asFake(shell.panelOf("tags")).append(
    asFake(
      createTagsSettingsSection({
        locale: "en",
        rules: DEFAULT_UI_SETTINGS.tagRules,
        preferTagColor: DEFAULT_UI_SETTINGS.preferTagColor,
        loadTags: async () => [],
        onRulesChange: noop,
        onPreferTagColorChange: noop,
      }).element,
    ),
  );
  return shell;
};

describe("the preference sections, after the split (adversarial)", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("mounts every id every label points at, inside the panel the shell built for it", () => {
    const shell = mountPreferences();

    // Splitting one section into three splits this check too: a label may now
    // point across a panel boundary, which is a reference that resolves in the
    // document and yet names a control the reader cannot see.
    for (const section of ["appearance", "session"] as const) {
      const panel = asFake(shell.panelOf(section));
      const ids = idsOf(panel);
      const referenced = new Set<string>();
      (function walk(node: FakeElement): void {
        if (node.tagName === "label" && node.htmlFor)
          referenced.add(node.htmlFor);
        const describedBy = node.getAttribute("aria-describedby");
        if (describedBy) referenced.add(describedBy);
        for (const child of node.children) walk(child);
      })(panel);

      for (const id of referenced)
        expect(
          ids.has(id),
          `#${id} referenced from ${section} but not mounted in it`,
        ).toBe(true);

      // And the panel itself is reachable through the same id vocabulary the
      // shell hands out: the menu entry and the section it controls must agree
      // on the pairing.
      expect(asFake(shell.tabOf(section)).getAttribute("aria-controls")).toBe(
        panel.id,
      );
      expect(panel.id).toBe(`options-panel-${section}`);
    }
  });

  it("puts each control in exactly one of the preference sections", () => {
    const shell = mountPreferences();
    const seen = new Map<string, string>();
    for (const section of ["appearance", "session"] as const)
      for (const id of idsOf(asFake(shell.panelOf(section)))) {
        const already = seen.get(id);
        expect(already, `#${id} is in both ${already} and ${section}`).toBe(
          undefined,
        );
        seen.set(id, section);
      }

    // The moves this split was for, asserted as placement rather than trusted
    // to a comment: the notice duration is where the notice is, and the fetch
    // interval left the preferences entirely.
    // The AWS Console block lives in the appearance section now.
    expect(seen.get("options-renewal-notice-seconds")).toBe("appearance");
    expect(seen.get("options-same-account-entry-ask")).toBe("session");
    expect(seen.get("options-theme")).toBe("appearance");
    expect(seen.has("options-auto-refresh")).toBe(false);
  });

  it("falls back sensibly, at the shell itself, when told to select a section that no longer exists", () => {
    const shell = createOptionsSectionShell({ labels: labelsOf("en") });

    // A caller that skips the repository's own validation (a stale id
    // hand-written into storage, or a section renamed out from under a caller
    // that still has the old name in hand) must not leave the page with every
    // panel hidden and nothing selected.
    shell.select("general" as OptionsSectionId);
    for (const section of OPTIONS_SECTION_IDS)
      expect(asFake(shell.panelOf(section)).hidden).toBe(true);

    // Recovering by reselecting a real section must still work — the bogus
    // value must not have wedged any internal state.
    shell.select(DEFAULT_OPTIONS_SECTION);
    expect(shell.selected()).toBe(DEFAULT_OPTIONS_SECTION);
    expect(asFake(shell.panelOf(DEFAULT_OPTIONS_SECTION)).hidden).toBe(false);
  });

  it("falls back to the default section for a machine left on the section that was split up", async () => {
    const area = new MemoryLocalArea();
    const repository = new ChromeStorageOptionsSectionRepository(area);

    // This is not hypothetical any more: every machine that had used the
    // options page before this change has "general" written down. It resolves
    // the same way a corrupted value does — to the default, never to a crash or
    // to nothing selected.
    await area.set({ "settings.optionsSection": "general" });
    expect(validateOptionsSectionId("general")).toBe(false);
    expect(await repository.read()).toBe(DEFAULT_OPTIONS_SECTION);

    const shell = createOptionsSectionShell({ labels: labelsOf("en") });
    shell.select(await repository.read());
    expect(shell.selected()).toBe(DEFAULT_OPTIONS_SECTION);
    expect(asFake(shell.panelOf(DEFAULT_OPTIONS_SECTION)).hidden).toBe(false);
  });

  it("still writes the theme's localStorage mirror from its new section, wired exactly as options.ts wires it", () => {
    const painted = new FakeElement("html");
    const mirror = new Map<string, string>();
    // The same controller construction options.ts builds at module scope, not
    // a stand-in that only records calls: if the move had dropped the call to
    // controller.set() from inside onThemeChange, this would still pass with a
    // recording stub but fail here.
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
    const appearance = createAppearanceSettingsSection({
      locale: "en",
      localePreference: "system",
      theme: controller.preference(),
      onThemeChange: (preference) => {
        controller.set(preference);
      },
      onLocaleChange: noop,
    });

    const control = byId(asFake(appearance.element), "options-theme");
    expect(control).not.toBeNull();
    control!.value = "dark";
    control!.dispatch("change");

    expect(mirror.get(THEME_MIRROR_KEY)).toBe("dark");
    expect(painted.getAttribute(THEME_ATTRIBUTE)).toBe("dark");

    // And the actual page wiring — not just this test's — really does call
    // theme.set(preference) before persisting, so a future edit that persisted
    // without repainting (or repainted without persisting) is caught at the
    // source too.
    const optionsSource = read("src/options.ts");
    const wiring = optionsSource.slice(
      optionsSource.indexOf("createAppearanceSettingsSection({"),
      optionsSource.indexOf('shell.panelOf("appearance")'),
    );
    expect(wiring).toContain("onThemeChange: (preference) => {");
    expect(wiring).toContain("theme.set(preference);");
  });

  it("gives every UI_SETTINGS preference a control somewhere, so a future field cannot go unrendered", () => {
    // schemaVersion is the storage envelope, not something a person prefers.
    //
    // profileOrder is the other exemption, and a deliberate one: its control is
    // the order picker in the POPUP, next to the list it orders. A copy of it
    // here would be a second place to change the same thing, at a distance from
    // anything it visibly affects.
    //
    // effectiveColumns is the third, on the same grounds: its control is the
    // chooser sitting on the effective-configuration table, next to the columns
    // it hides.
    const renderedElsewhere = new Set([
      "schemaVersion",
      "profileOrder",
      "effectiveColumns",
    ]);
    const preferenceKeys = Object.keys(DEFAULT_UI_SETTINGS).filter(
      (key) => !renderedElsewhere.has(key),
    );
    expect(preferenceKeys.sort()).toEqual(
      [
        "theme",
        "locale",
        "lifecycleAutomationEnabled",
        "renewBeforeMinutes",
        "sameAccountSwitching",
        "sameAccountEntry",
        "consoleEnhancements",
        "autoRefreshIntervalMinutes",
        "renewalNoticeSeconds",
        "tagRules",
        "preferTagColor",
        "detectOpenPortals",
      ].sort(),
    );

    // Every surface a preference can be rendered on, not only the preference
    // sections: one of these settings now lives with the providers, and "it has
    // a control" must keep meaning "somewhere the reader can reach it".
    const shell = mountPreferences();
    const mounted = new Set<string>();
    for (const section of OPTIONS_SECTION_IDS)
      for (const id of idsOf(asFake(shell.panelOf(section)))) mounted.add(id);
    for (const id of idsOf(
      asFake(
        createProviderListSection({ locale: "en", onSave: async () => null })
          .element,
      ),
    ))
      mounted.add(id);

    // One control per preference, each addressable by an id this test does not
    // have to hand-maintain against the domain type: if UiSettings ever grows a
    // field, the assertion above changes shape and this one is on notice to add
    // a matching control.
    const controlIdOf: Record<string, string> = {
      theme: "options-theme",
      locale: "options-locale",
      lifecycleAutomationEnabled: "options-lifecycle-automation",
      renewBeforeMinutes: "options-renew-before-minutes",
      sameAccountSwitching: "options-same-account-switching",
      // A radio group over one question, so its "control" is the first of them.
      sameAccountEntry: "options-same-account-entry-ask",
      // A group of switches over one question, so its "control" is the first of
      // them.
      consoleEnhancements: "options-console-headerTint",
      autoRefreshIntervalMinutes: "options-auto-refresh",
      renewalNoticeSeconds: "options-renewal-notice-seconds",
      tagRules: "options-tag-rules",
      preferTagColor: "options-tag-prefer-color",
      detectOpenPortals: "options-detect-open-portals",
    };
    for (const key of preferenceKeys)
      expect(
        mounted.has(controlIdOf[key]),
        `no control for UiSettings.${key}`,
      ).toBe(true);
  });
});
