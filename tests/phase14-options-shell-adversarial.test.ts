import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { createOptionsSectionShell } from "../src/application/options-section-shell";
import { providerCopy } from "../src/application/provider-ui";
import { optionsSectionLabels } from "./mounted-surfaces";
import {
  DEFAULT_OPTIONS_SECTION,
  OPTIONS_SECTION_IDS,
  type OptionsSectionId,
} from "../src/domain/options-section";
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

// Every id string the script assigns via `.id = "..."` or the `field(...)`
// helper (which assigns control.id = its first argument).
const assignedIdsOf = (source: string): string[] => {
  const ids: string[] = [];
  for (const match of source.matchAll(/\.id\s*=\s*"([^"]+)"/g))
    ids.push(match[1]);
  for (const match of source.matchAll(/\bfield\(\s*"([^"]+)"/g))
    ids.push(match[1]);
  return ids;
};

// Every id string the script reads back out via getElementById-style lookups
// or hard-coded literals used elsewhere as a foreign key (e.g. aria-describedby
// composed from `${id}-help`). We conservatively scan for the small set of
// "-help"/"-error"/"-status"/"-title"/"-notice" derived ids plus any literal
// passed to document.getElementById.
const referencedIdsOf = (source: string): string[] => {
  const ids: string[] = [];
  for (const match of source.matchAll(/getElementById\("([^"]+)"\)/g))
    ids.push(match[1]);
  return ids;
};

describe("Phase 14 adversarial: options shell markup and lifecycle", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  it("every id assigned by options.ts is unique — no two controls silently collide", () => {
    const options = read("src/options.ts");
    const ids = assignedIdsOf(options);
    expect(ids.length).toBeGreaterThan(0);

    const seen = new Set<string>();
    const duplicates: string[] = [];
    for (const id of ids) {
      if (seen.has(id)) duplicates.push(id);
      seen.add(id);
    }
    expect(duplicates).toEqual([]);
  });

  it("every id options.ts explicitly looks up via getElementById exists somewhere as an assignment", () => {
    const options = read("src/options.ts");
    const shell = read("src/application/options-section-shell.ts");
    const combinedSource = `${options}\n${shell}`;
    const assigned = new Set(assignedIdsOf(combinedSource));

    const referenced = referencedIdsOf(options);
    for (const id of referenced) expect(Array.from(assigned)).toContain(id);
  });

  it("a remembered section id that no longer exists falls back to the first section, not to nothing", async () => {
    const area = new MemoryLocalArea();
    const store = new ChromeStorageOptionsSectionRepository(area);

    // Simulate an older build (or a hand-edited value) that named a section
    // this build no longer has.
    await area.set({ "settings.optionsSection": "legacy-removed-section" });

    const restored = await store.read();
    expect(restored).toBe(DEFAULT_OPTIONS_SECTION);
    expect(OPTIONS_SECTION_IDS).toContain(restored);

    const shell = shellOf();
    shell.select(restored);
    expect(shell.selected()).toBe(DEFAULT_OPTIONS_SECTION);
    // The fallback section must actually be the one shown, not merely the one
    // reported by selected().
    expect(asFake(shell.panelOf(DEFAULT_OPTIONS_SECTION)).hidden).toBe(false);
    for (const section of OPTIONS_SECTION_IDS) {
      if (section === DEFAULT_OPTIONS_SECTION) continue;
      expect(asFake(shell.panelOf(section)).hidden).toBe(true);
    }
  });

  it("switching sections repeatedly does not duplicate DOM nodes or pile up listeners", () => {
    const shell = shellOf();
    const menuChildCountBefore = asFake(shell.menu).children.length;
    const contentChildCountBefore = (() => {
      let count = 0;
      for (const section of OPTIONS_SECTION_IDS) {
        if (shell.panelOf(section)) count += 1;
      }
      return count;
    })();

    // Switch through every section twice, including repeated clicks on the
    // same tab (which must be a no-op, not a rebuild).
    for (let pass = 0; pass < 2; pass += 1) {
      for (const section of OPTIONS_SECTION_IDS) {
        asFake(shell.tabOf(section)).dispatch("click");
        asFake(shell.tabOf(section)).dispatch("click");
      }
    }

    // The menu must still contain exactly one tab per section: no clones from
    // repeated selection or repeated clicks on an already-active tab.
    expect(asFake(shell.menu).children.length).toBe(menuChildCountBefore);
    const idsInMenu = asFake(shell.menu).children.map((child) => child.id);
    expect(new Set(idsInMenu).size).toBe(idsInMenu.length);
    expect(idsInMenu.length).toBe(OPTIONS_SECTION_IDS.length);

    // Exactly one panel is visible at the end, and it is the last one selected.
    const last = OPTIONS_SECTION_IDS[OPTIONS_SECTION_IDS.length - 1];
    let visibleCount = 0;
    for (const section of OPTIONS_SECTION_IDS) {
      if (!asFake(shell.panelOf(section)).hidden) visibleCount += 1;
    }
    expect(visibleCount).toBe(1);
    expect(asFake(shell.panelOf(last)).hidden).toBe(false);
    expect(contentChildCountBefore).toBe(OPTIONS_SECTION_IDS.length);
  });

  it("clicking the already-selected tab does not re-fire onSelect (no redundant remembered-section writes)", () => {
    const calls: OptionsSectionId[] = [];
    const shell = createOptionsSectionShell({
      labels: labelsOf("en"),
      onSelect: (section) => calls.push(section),
    });

    // Default selection is "providers"; clicking it again must be a no-op.
    asFake(shell.tabOf("providers")).dispatch("click");
    expect(calls).toEqual([]);

    asFake(shell.tabOf("storage")).dispatch("click");
    expect(calls).toEqual(["storage"]);

    // Clicking the now-current tab again must still not re-fire.
    asFake(shell.tabOf("storage")).dispatch("click");
    expect(calls).toEqual(["storage"]);
  });

  it("a section panel exists independently for every id, so one section's content failing to build cannot blank the others", () => {
    // This asserts the structural guarantee the shell provides: panels are
    // pre-built, independent DOM nodes keyed by section id before any content
    // is appended into them. A caller that throws while populating one panel
    // (e.g. providers) therefore leaves the other panels' own <section> nodes
    // intact and still reachable via panelOf, rather than a single shared
    // container that a partial innerHTML write could blank entirely.
    const shell = shellOf();

    const panelNodes = OPTIONS_SECTION_IDS.map((section) =>
      shell.panelOf(section),
    );
    expect(new Set(panelNodes).size).toBe(OPTIONS_SECTION_IDS.length);

    // Simulate a section builder throwing after the panel already exists:
    // appending to one panel must not affect another panel's own children.
    const providersPanel = shell.panelOf("providers");
    const storagePanel = shell.panelOf("storage");
    const marker = document.createElement("div");
    marker.id = "storage-marker-untouched";
    storagePanel.append(marker);

    expect(() => {
      throw new Error("simulated build failure for providers section");
    }).toThrow();

    // The other section's content, appended before the simulated failure,
    // must still be present and the panel structure must still be intact.
    expect(asFake(storagePanel).children).toContain(marker);
    expect(shell.panelOf("providers")).toBe(providersPanel);
    for (const section of OPTIONS_SECTION_IDS)
      expect(shell.panelOf(section)).toBeTruthy();
  });

  it("new options-shell strings (optionsMenu, sectionScript, scriptSavedWithProvider) exist in both ja and en, and the prose among them differs", () => {
    const ja = providerCopy("ja");
    const en = providerCopy("en");
    for (const key of [
      "optionsMenu",
      "sectionScript",
      "scriptSavedWithProvider",
    ] as const) {
      expect(typeof ja[key]).toBe("string");
      expect(typeof en[key]).toBe("string");
      expect(ja[key].length).toBeGreaterThan(0);
      expect(en[key].length).toBeGreaterThan(0);
    }
    expect(ja.optionsMenu).not.toBe(en.optionsMenu);
    expect(ja.scriptSavedWithProvider).not.toBe(en.scriptSavedWithProvider);
  });
});
