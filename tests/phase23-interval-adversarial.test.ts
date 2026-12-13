import { describe, expect, it } from "vitest";

import {
  ProviderRefreshCoordinator,
  type ProviderRefreshGateway,
} from "../src/application/provider-refresh-coordinator";
import type { ProviderAuthState } from "../src/domain/configuration-provider";
import {
  defaultProviderIntegrationSettings,
  legacyAutoRefreshIntervalMinutes,
  migrateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  AUTO_REFRESH_OFF,
  autoRefreshIntervalMs,
  providerRefreshAlarmName,
  type AutoRefreshIntervalMinutes,
  type ProviderRefreshState,
  type ProviderRefreshStates,
} from "../src/domain/provider-refresh";
import { adoptLegacyAutoRefreshInterval } from "../src/application/auto-refresh-migration";
import {
  DEFAULT_UI_SETTINGS,
  type UiSettings,
} from "../src/domain/ui-settings";
import type { ProviderRefreshAlarms } from "../src/infrastructure/provider-refresh-alarms";
import type { ProviderRefreshStateRepository } from "../src/infrastructure/provider-refresh-state-repository";

const MINUTE = 60 * 1_000;

// A definition carries no interval of its own any more: the field, when it
// still shows up on stored JSON, is legacy data this build must salvage and
// then erase, never a live control.
const entryOf = (
  id: string,
  extra: Record<string, unknown> = {},
): ProviderEntry & Record<string, unknown> => ({
  id,
  name: id,
  kind: "loopback",
  enabled: true,
  endpoint: `http://127.0.0.1:8765/${id}`,
  ...extra,
});

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const fakeStates = (
  initial: ProviderRefreshStates = {},
): ProviderRefreshStateRepository & { states: ProviderRefreshStates } => {
  const states: ProviderRefreshStates = { ...initial };
  return {
    states,
    read: async () => ({ ...states }),
    write: async (providerId, state) => {
      states[providerId] = state;
    },
    retain: async (providerIds) => {
      const keep = new Set(providerIds);
      for (const providerId of Object.keys(states))
        if (!keep.has(providerId)) delete states[providerId];
    },
  };
};

const fakeAlarms = (
  preRegistered: Record<string, number> = {},
): ProviderRefreshAlarms & { scheduled: Map<string, number> } => {
  const scheduled = new Map<string, number>(Object.entries(preRegistered));
  return {
    scheduled,
    create: async (name, when) => {
      scheduled.set(name, when);
    },
    clear: async (name) => scheduled.delete(name),
    names: async () => [...scheduled.keys()],
  };
};

interface Harness {
  coordinator: ProviderRefreshCoordinator;
  refreshed: string[];
  alarms: ReturnType<typeof fakeAlarms>;
  states: ReturnType<typeof fakeStates>;
  setNow(at: number): void;
  setSettings(settings: ProviderIntegrationSettings): void;
  setConsoleTabs(count: number): void;
  setInterval(minutes: AutoRefreshIntervalMinutes): void;
}

const harnessOf = (
  settings: ProviderIntegrationSettings,
  states: ProviderRefreshStates = {},
  startAt = 10 * 60 * MINUTE,
  intervalMinutes: AutoRefreshIntervalMinutes = 15,
  preRegisteredAlarms: Record<string, number> = {},
): Harness => {
  let now = startAt;
  let interval = intervalMinutes;
  let current = settings;
  let consoleTabs = 0;
  const authState: ProviderAuthState = "connected";
  const refreshed: string[] = [];
  const alarms = fakeAlarms(preRegisteredAlarms);
  const stateRepository = fakeStates(states);
  const gateway: ProviderRefreshGateway = {
    settings: async () => current,
    intervalMs: async () => autoRefreshIntervalMs(interval),
    authState: async () => authState,
    refresh: async (providerId) => {
      refreshed.push(providerId);
      await coordinator.recordFetch(providerId, true, null);
      return true;
    },
    consoleTabCount: async () => consoleTabs,
  };
  const coordinator = new ProviderRefreshCoordinator({
    gateway,
    states: stateRepository,
    alarms,
    now: () => now,
  });
  return {
    coordinator,
    refreshed,
    alarms,
    states: stateRepository,
    setNow: (at) => {
      now = at;
    },
    setSettings: (next) => {
      current = next;
    },
    setConsoleTabs: (count) => {
      consoleTabs = count;
    },
    setInterval: (minutes) => {
      interval = minutes;
    },
  };
};

const staleState = (at: number): ProviderRefreshState => ({
  schemaVersion: 1,
  lastAttemptAt: at,
  lastOutcome: "ok",
  lastSuccessAt: at,
  lastFailureCode: null,
  backoffUntil: null,
});

// A repository double for the migration function, independent of the one in
// provider-auto-refresh.test.ts, so this file proves the migration on its own
// terms rather than relying on another file's fixture staying correct.
const legacyProvidersOf = (stored: unknown) => ({
  readLegacyAutoRefreshIntervalMinutes: async () =>
    legacyAutoRefreshIntervalMinutes(stored),
  read: async () => migrateProviderIntegrationSettings(stored),
  write: async () => {
    /* not exercised in these tests */
  },
});

const preferenceOf = (settings: UiSettings, malformed = false) => {
  let current = settings;
  return {
    written: [] as UiSettings[],
    read: async () => ({ settings: current, malformed }),
    write: async (next: UiSettings) => {
      current = next;
    },
  };
};

describe("phase23 interval adversarial: an old list with several different intervals", () => {
  it("adopts the SHORTEST of many mismatched per-provider intervals, not the first or the last", async () => {
    const stored = {
      schemaVersion: 2,
      providers: [
        entryOf("a", { refreshIntervalMinutes: 60 }),
        entryOf("b", { refreshIntervalMinutes: 1440 }),
        entryOf("c", { refreshIntervalMinutes: 360 }),
        entryOf("d", { refreshIntervalMinutes: 15 }),
      ],
    };

    const minutes = legacyAutoRefreshIntervalMinutes(stored);
    expect(minutes).toBe(15);

    // And the migrated list must load without error and carry no trace of the
    // field on any of the four entries, regardless of which value it held.
    const migrated = migrateProviderIntegrationSettings(stored);
    expect(migrated.providers).toHaveLength(4);
    for (const entry of migrated.providers)
      expect("refreshIntervalMinutes" in entry).toBe(false);
  });

  it("ignores an Off (0) per-provider interval sitting alongside real ones", async () => {
    const stored = {
      schemaVersion: 2,
      providers: [
        entryOf("a", { refreshIntervalMinutes: AUTO_REFRESH_OFF }),
        entryOf("b", { refreshIntervalMinutes: 60 }),
      ],
    };
    expect(legacyAutoRefreshIntervalMinutes(stored)).toBe(60);
  });

  it("end to end: adoptLegacyAutoRefreshInterval writes the shortest of many intervals into the ONE preference", async () => {
    const stored = {
      schemaVersion: 2,
      providers: [
        entryOf("a", { refreshIntervalMinutes: 1440 }),
        entryOf("b", { refreshIntervalMinutes: 15 }),
        entryOf("c", { refreshIntervalMinutes: 60 }),
      ],
    };
    const providers = legacyProvidersOf(stored);
    const preference = preferenceOf(DEFAULT_UI_SETTINGS);
    const minutes = await adoptLegacyAutoRefreshInterval(providers, preference);
    expect(minutes).toBe(15);
  });
});

describe("phase23 interval adversarial: the interval changed while a refresh is due", () => {
  it("re-reads the interval on every decision, so a change mid-flight is honoured on the very next trigger", async () => {
    const providers = settingsOf([entryOf("solo")]);
    const startAt = 10 * 60 * MINUTE;
    // Last success was 20 minutes ago; a 15-minute interval makes it overdue.
    const harness = harnessOf(
      providers,
      { solo: staleState(startAt - 20 * MINUTE) },
      startAt,
      15,
    );

    // Before the trigger fires, the interval is changed to Off. The coordinator
    // must not have "locked in" 15 minutes from an earlier read.
    harness.setInterval(AUTO_REFRESH_OFF);
    harness.coordinator.noteDemand("popup");
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(harness.refreshed).toEqual([]);
  });

  it("a shortened interval makes a previously-fresh provider due on the next demand trigger", async () => {
    const providers = settingsOf([entryOf("solo")]);
    const startAt = 10 * 60 * MINUTE;
    // Last success 20 minutes ago: fresh under a 60-minute interval, overdue
    // once the interval is shortened to 15.
    const harness = harnessOf(
      providers,
      { solo: staleState(startAt - 20 * MINUTE) },
      startAt,
      60,
    );

    harness.setInterval(15);
    harness.coordinator.noteDemand("options");
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(harness.refreshed).toEqual(["solo"]);
  });
});

describe("phase23 interval adversarial: the interval turned off with a schedule already registered", () => {
  it("clears a pre-existing alarm on the next applySettings rather than leaving it armed forever", async () => {
    const providers = settingsOf([entryOf("solo")]);
    const startAt = 10 * 60 * MINUTE;
    const alarmName = providerRefreshAlarmName("solo");
    // An alarm was armed by an earlier run, before Off was chosen.
    const harness = harnessOf(
      providers,
      { solo: staleState(startAt - 5 * MINUTE) },
      startAt,
      15,
      { [alarmName]: startAt + 10 * MINUTE },
    );

    harness.setInterval(AUTO_REFRESH_OFF);
    await harness.coordinator.applySettings();

    expect(harness.alarms.scheduled.has(alarmName)).toBe(false);
  });

  it("an alarm that fires anyway (race with the switch to Off) refreshes nothing and clears itself", async () => {
    const providers = settingsOf([entryOf("solo")]);
    const startAt = 10 * 60 * MINUTE;
    const alarmName = providerRefreshAlarmName("solo");
    const harness = harnessOf(
      providers,
      { solo: staleState(startAt - 30 * MINUTE) },
      startAt,
      15,
      { [alarmName]: startAt },
    );

    harness.setInterval(AUTO_REFRESH_OFF);
    harness.setConsoleTabs(1);
    await harness.coordinator.handleAlarm(alarmName);

    expect(harness.refreshed).toEqual([]);
    expect(harness.alarms.scheduled.has(alarmName)).toBe(false);
  });
});

describe("phase23 interval adversarial: a provider added while the interval is set", () => {
  it("the new provider is picked up by the single global interval with no per-entry setting to configure", async () => {
    const startAt = 10 * 60 * MINUTE;
    const harness = harnessOf(
      settingsOf([entryOf("existing")]),
      {},
      startAt,
      15,
    );

    // A provider is added mid-session, as if from the options page.
    const withNewProvider = settingsOf([entryOf("existing"), entryOf("fresh")]);
    harness.setSettings(withNewProvider);
    await harness.coordinator.applySettings();

    const alarmForNew = harness.alarms.scheduled.get(
      providerRefreshAlarmName("fresh"),
    );
    expect(alarmForNew).toBeDefined();
    // Due exactly one global interval (15 minutes) after "now", since it has
    // never been fetched: no per-provider field influenced this at all.
    expect(alarmForNew).toBe(startAt + 15 * MINUTE);
  });

  it("the freshly added provider is refreshed on the very next demand trigger since it has never been fetched", async () => {
    const startAt = 10 * 60 * MINUTE;
    const harness = harnessOf(
      settingsOf([entryOf("existing")]),
      {},
      startAt,
      60,
    );
    harness.setSettings(
      settingsOf([entryOf("existing"), entryOf("brand-new")]),
    );

    harness.coordinator.noteDemand("console-tab");
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(harness.refreshed).toContain("brand-new");
    expect(harness.refreshed).toContain("existing");
  });
});

describe("phase23 interval adversarial: the global setting absent on a fresh profile", () => {
  it("defaults to Off, so a brand-new install never fetches on a timer nobody asked for", () => {
    expect(DEFAULT_UI_SETTINGS.autoRefreshIntervalMinutes).toBe(
      AUTO_REFRESH_OFF,
    );
    expect(
      autoRefreshIntervalMs(DEFAULT_UI_SETTINGS.autoRefreshIntervalMinutes),
    ).toBeNull();
  });

  it("a fresh profile with no legacy provider list and no preference performs no migration and stays Off", async () => {
    // A brand-new profile: the provider list has never been written, so
    // migrateProviderIntegrationSettings sees undefined, not a stored value.
    const providers = legacyProvidersOf(undefined);
    const preference = preferenceOf(DEFAULT_UI_SETTINGS);
    const minutes = await adoptLegacyAutoRefreshInterval(providers, preference);
    expect(minutes).toBeNull();
  });

  it("does not schedule an alarm for any provider when the interval has never been set away from Off", async () => {
    const startAt = 10 * 60 * MINUTE;
    const harness = harnessOf(
      settingsOf([entryOf("solo")]),
      {},
      startAt,
      AUTO_REFRESH_OFF,
    );
    await harness.coordinator.applySettings();
    expect(harness.alarms.scheduled.size).toBe(0);
  });
});
