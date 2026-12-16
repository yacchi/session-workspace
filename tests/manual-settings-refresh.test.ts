import { describe, expect, it } from "vitest";

import {
  pullSettingsIni,
  reportLinksOf,
} from "../src/application/manual-settings-refresh";
import type { UiSettingsStore } from "../src/application/ui-settings-writer";
import { NO_ORGANIZATION_MARKS } from "../src/domain/organization-record";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const PROFILE = "[profile example]\nregion = us-east-1\n\n";
const D = DEFAULT_UI_SETTINGS;

const memoryStore = (initial: UiSettings) => {
  const state = { settings: initial, reads: 0 };
  const written: UiSettings[] = [];
  const store: UiSettingsStore = {
    read: async () => {
      state.reads += 1;
      return { settings: state.settings };
    },
    write: async (next: UiSettings) => {
      written.push(next);
      state.settings = next;
    },
  };
  return { store, state, written };
};

const rejectingRead: UiSettingsStore = {
  read: async () => {
    throw new Error("quota");
  },
  write: async () => {},
};

const rejectingWrite = (): UiSettingsStore => ({
  read: async () => ({ settings: D }),
  write: async () => {
    throw new Error("quota");
  },
});

const ports = (store: UiSettingsStore) => ({
  store,
  marks: () => NO_ORGANIZATION_MARKS,
});

const withRules = (count: number): readonly TagRule[] =>
  Array.from({ length: count }, (_, index) => ({
    tag: `t${index}`,
    listed: "always" as const,
  }));

const DISABLED = {
  links: null,
  problems: [],
  updated: 0,
  full: 0,
  settings: null,
  failed: false,
};

describe("pulling the settings from a disabled or unreadable manual configuration", () => {
  it.each([null, "", "  \n"])(
    "does not touch the store for %j",
    async (raw) => {
      const { store, state, written } = memoryStore(D);
      expect(await pullSettingsIni(ports(store), raw)).toEqual(DISABLED);
      expect(state.reads).toBe(0);
      expect(written).toEqual([]);
    },
  );

  it.each(["not an ini", "# only a comment\n"])(
    "does not touch the store for %j",
    async (raw) => {
      const { store, state, written } = memoryStore(D);
      expect(await pullSettingsIni(ports(store), raw)).toEqual(DISABLED);
      expect(state.reads).toBe(0);
      expect(written).toEqual([]);
    },
  );
});

describe("pulling linked tag rules and settings", () => {
  const INI =
    PROFILE +
    "[sws-settings]\ntheme = dark\n\n[sws-tag prod]\nlisted = search\n";

  it("writes the INI values and reports the links", async () => {
    const { store, written } = memoryStore(D);
    const outcome = await pullSettingsIni(ports(store), INI);
    const expected = {
      ...D,
      theme: "dark",
      tagRules: [{ tag: "prod", listed: "search" }],
    };
    expect(outcome.updated).toBe(2);
    expect(outcome.full).toBe(0);
    expect(outcome.failed).toBe(false);
    expect(written).toEqual([expected]);
    expect(outcome.settings).toEqual(expected);
    expect(outcome.links).toEqual({
      tags: ["prod"],
      settings: ["theme"],
      consoleEnhancements: [],
    });
    expect(outcome.problems).toEqual([]);
  });

  it("writes nothing when the store already holds the INI values", async () => {
    const { store, state, written } = memoryStore(D);
    await pullSettingsIni(ports(store), INI);
    const readsBefore = state.reads;
    const writesBefore = written.length;
    const second = await pullSettingsIni(ports(store), INI);
    expect(second.updated).toBe(0);
    expect(second.settings).toBeNull();
    expect(second.failed).toBe(false);
    expect(state.reads - readsBefore).toBe(1);
    expect(written.length - writesBefore).toBe(0);
  });

  it("reports a value it cannot read as a problem and writes nothing for it", async () => {
    const { store, written } = memoryStore(D);
    const outcome = await pullSettingsIni(
      ports(store),
      PROFILE + "[sws-settings]\ntheme = purple\n",
    );
    expect(outcome.problems).toEqual([
      { section: "sws-settings", key: "theme" },
    ]);
    expect(outcome.links?.settings).toEqual(["theme"]);
    expect(outcome.updated).toBe(0);
    expect(written).toEqual([]);
  });

  it("counts a new tag rule that does not fit as full and writes nothing", async () => {
    const { store, written } = memoryStore({ ...D, tagRules: withRules(32) });
    const outcome = await pullSettingsIni(
      ports(store),
      PROFILE + "[sws-tag prod]\nlisted = search\n",
    );
    expect(outcome).toEqual({
      links: { tags: ["prod"], settings: [], consoleEnhancements: [] },
      problems: [],
      updated: 0,
      full: 1,
      settings: null,
      failed: false,
    });
    expect(written).toEqual([]);
  });

  it("writes nothing for a setting the marks hold", async () => {
    const { store, written } = memoryStore(D);
    const outcome = await pullSettingsIni(
      {
        store,
        marks: () => ({
          ...NO_ORGANIZATION_MARKS,
          settings: new Set(["theme"]),
        }),
      },
      PROFILE + "[sws-settings]\ntheme = dark\n",
    );
    expect(outcome.updated).toBe(0);
    expect(written).toEqual([]);
  });

  it("reports failed and no values when the store read rejects, keeping the links", async () => {
    const outcome = await pullSettingsIni(
      ports(rejectingRead),
      PROFILE + "[sws-settings]\ntheme = dark\n",
    );
    expect(outcome).toEqual({
      links: { tags: [], settings: ["theme"], consoleEnhancements: [] },
      problems: [],
      updated: 0,
      full: 0,
      settings: null,
      failed: true,
    });
  });

  it("reports failed and no values when the store write rejects", async () => {
    const outcome = await pullSettingsIni(
      ports(rejectingWrite()),
      PROFILE + "[sws-settings]\ntheme = dark\n",
    );
    expect(outcome.failed).toBe(true);
    expect(outcome.settings).toBeNull();
    expect(outcome.updated).toBe(0);
    expect(outcome.full).toBe(0);
  });
});

describe("reporting the links", () => {
  it.each([null, "  ", "not an ini"])("is null for %j", (raw) => {
    expect(reportLinksOf(raw, [{ tag: "prod", listed: "always" }])).toBeNull();
  });

  it("lists nothing for a manual configuration with no links", () => {
    expect(reportLinksOf(PROFILE, [])).toEqual({ tags: [], settings: [] });
  });

  it("lists linked tags in rule order, skipping a linked tag without a rule", () => {
    const ini =
      PROFILE +
      "[sws-tag prod]\nlisted = search\n\n[sws-tag dev]\nlisted = always\n\n[sws-tag ops]\nlisted = always\n";
    const rules: TagRule[] = [
      { tag: "dev", listed: "always" },
      { tag: "qa", listed: "always" },
      { tag: "prod", listed: "search" },
    ];
    expect(reportLinksOf(ini, rules)?.tags).toEqual(["dev", "prod"]);
  });

  it("still lists a tag whose section cannot be read", () => {
    expect(
      reportLinksOf(PROFILE + "[sws-tag prod]\nlisted = sometimes\n", [
        { tag: "prod", listed: "always" },
      ])?.tags,
    ).toEqual(["prod"]);
  });

  it("lists settings by their INI key names, in key order", () => {
    expect(
      reportLinksOf(
        PROFILE +
          "[sws-settings]\nconsole_tab_grouping = true\ntheme = dark\nlocale = ja\n",
        [],
      )?.settings,
    ).toEqual(["locale", "theme", "console_tab_grouping"]);
  });
});
