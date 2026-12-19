import { describe, expect, it, vi } from "vitest";

import {
  migrateConsoleDefaults,
  type ConsoleDefaultsMigrationPorts,
} from "../src/application/console-defaults-migration";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import type { OrganizationDocument } from "../src/domain/organization-document";
import {
  EMPTY_ORGANIZATION_RECORD,
  type OrganizationRecord,
} from "../src/domain/organization-record";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";

const turnedOff = (): UiSettings => ({
  ...DEFAULT_UI_SETTINGS,
  consoleEnhancements: {
    ...DEFAULT_CONSOLE_ENHANCEMENTS,
    tabGrouping: false,
    japaneseMenuFit: false,
  },
});

const organizationWith = (
  document: OrganizationDocument,
): OrganizationRecord => ({
  ...EMPTY_ORGANIZATION_RECORD,
  source: "managed",
  status: "applied",
  document,
});

const build = (
  options: {
    appliedIni?: string | null;
    organization?: OrganizationRecord;
  } = {},
) => {
  const state = { settings: turnedOff(), marked: false };
  const store = {
    read: vi.fn(async () => ({ settings: state.settings })),
    write: vi.fn(async (next: UiSettings) => {
      state.settings = next;
    }),
  };
  const activate = vi.fn<(rawIni: string) => Promise<boolean>>(
    async () => true,
  );
  const ports: ConsoleDefaultsMigrationPorts = {
    settings: {
      read: async () => ({ settings: state.settings, malformed: false }),
    },
    write: {
      store,
      appliedIni: async () => options.appliedIni ?? null,
      activate,
    },
    organization: async () => options.organization ?? EMPTY_ORGANIZATION_RECORD,
    mark: {
      read: async () => state.marked,
      write: async () => {
        state.marked = true;
      },
    },
  };
  return { ports, state, store, activate };
};

describe("an update to 0.3.0 turns on tab grouping and the Japanese menu fit once", () => {
  it("turns both on when updating from 0.2.1, and rewrites the config file line", async () => {
    const env = build({
      appliedIni:
        "[profile example]\nregion = us-east-1\n\n[sws-settings]\nconsole_tab_grouping = false\n",
    });

    const outcome = await migrateConsoleDefaults("0.2.1", env.ports);

    expect(outcome).toEqual({
      kind: "turned-on",
      names: ["tabGrouping", "japaneseMenuFit"],
    });
    expect(env.state.settings.consoleEnhancements.tabGrouping).toBe(true);
    expect(env.state.settings.consoleEnhancements.japaneseMenuFit).toBe(true);
    expect(env.state.settings.consoleEnhancements.headerTint).toBe(true);
    expect(env.state.marked).toBe(true);
    expect(env.activate).toHaveBeenCalledOnce();
    expect(env.activate.mock.calls[0][0]).not.toContain(
      "console_tab_grouping = false",
    );
  });

  it("does nothing the second time, even after the setting was turned off again", async () => {
    const env = build();
    await migrateConsoleDefaults("0.2.1", env.ports);
    env.state.settings = turnedOff();
    env.store.write.mockClear();

    const outcome = await migrateConsoleDefaults("0.2.1", env.ports);

    expect(outcome).toEqual({ kind: "skipped" });
    expect(env.store.write).not.toHaveBeenCalled();
    expect(env.state.settings.consoleEnhancements.tabGrouping).toBe(false);
  });

  it.each(["0.3.0", "0.3.1", "1.0.0", undefined])(
    "does nothing when updating from %s",
    async (previousVersion) => {
      const env = build();

      const outcome = await migrateConsoleDefaults(previousVersion, env.ports);

      expect(outcome).toEqual({ kind: "skipped" });
      expect(env.store.write).not.toHaveBeenCalled();
      expect(env.state.marked).toBe(false);
    },
  );

  it("leaves a setting the organization fixes as it is", async () => {
    const env = build({
      organization: organizationWith({
        version: 1,
        settings: {
          consoleEnhancements: {
            tabGrouping: { strength: "fixed", value: false },
          },
        },
      }),
    });

    const outcome = await migrateConsoleDefaults("0.2.1", env.ports);

    expect(outcome).toEqual({ kind: "turned-on", names: ["japaneseMenuFit"] });
    expect(env.state.settings.consoleEnhancements.tabGrouping).toBe(false);
    expect(env.state.settings.consoleEnhancements.japaneseMenuFit).toBe(true);
  });
});
