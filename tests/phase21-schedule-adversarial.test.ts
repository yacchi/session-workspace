import { describe, expect, it } from "vitest";

import {
  ProviderRefreshCoordinator,
  type ProviderRefreshGateway,
} from "../src/application/provider-refresh-coordinator";
import type { ProviderAuthState } from "../src/domain/configuration-provider";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  autoRefreshIntervalMs,
  providerRefreshAlarmName,
  type ProviderRefreshState,
  type ProviderRefreshStates,
} from "../src/domain/provider-refresh";
import type { ProviderRefreshAlarms } from "../src/infrastructure/provider-refresh-alarms";
import type { ProviderRefreshStateRepository } from "../src/infrastructure/provider-refresh-state-repository";

// Adversarial coverage for the demand-driven schedule: concurrent triggers,
// simultaneous providers, a provider vanishing mid-flight, long sleeps, and a
// burst of triggers landing in quick succession. Each of these is a shape a
// naive scheduler gets wrong even when the straightforward cases pass.

const MINUTE = 60 * 1_000;

const entryOf = (id: string, enabled = true): ProviderEntry => ({
  id,
  name: id,
  kind: "loopback",
  enabled,
  endpoint: `http://127.0.0.1:8765/${id}`,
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

const fakeAlarms = (): ProviderRefreshAlarms & {
  scheduled: Map<string, number>;
  cleared: string[];
} => {
  const scheduled = new Map<string, number>();
  const cleared: string[] = [];
  return {
    scheduled,
    cleared,
    create: async (name, when) => {
      scheduled.set(name, when);
    },
    clear: async (name) => {
      cleared.push(name);
      return scheduled.delete(name);
    },
    names: async () => [...scheduled.keys()],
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

const settled = async (): Promise<void> => {
  for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

interface Harness {
  coordinator: ProviderRefreshCoordinator;
  refreshed: string[];
  alarms: ReturnType<typeof fakeAlarms>;
  states: ReturnType<typeof fakeStates>;
  setNow(at: number): void;
  setSettings(settings: ProviderIntegrationSettings): void;
  setConsoleTabs(count: number): void;
  setAuthState(state: ProviderAuthState): void;
  setOutcome(ok: boolean, failureCode?: string): void;
  // Lets a test hold a refresh open (to simulate "a manual refresh is already
  // running") and release it on demand.
  gateOn(providerId: string): { release: () => void };
}

const harnessOf = (
  settings: ProviderIntegrationSettings,
  states: ProviderRefreshStates = {},
  startAt = 10 * 60 * MINUTE,
): Harness => {
  let now = startAt;
  let current = settings;
  let consoleTabs = 0;
  let authState: ProviderAuthState = "connected";
  let outcome = { ok: true, failureCode: undefined as string | undefined };
  const refreshed: string[] = [];
  const gates = new Map<string, Promise<void>>();
  const alarms = fakeAlarms();
  const stateRepository = fakeStates(states);
  const gateway: ProviderRefreshGateway = {
    settings: async () => current,
    // The ONE interval, read on every decision exactly as the background does.
    intervalMs: async () => autoRefreshIntervalMs(15),
    authState: async () => authState,
    refresh: async (providerId) => {
      const gate = gates.get(providerId);
      if (gate) await gate;
      refreshed.push(providerId);
      await coordinator.recordFetch(
        providerId,
        outcome.ok,
        outcome.ok ? null : (outcome.failureCode ?? "PROVIDER_FAILED"),
      );
      return outcome.ok;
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
    setAuthState: (state) => {
      authState = state;
    },
    setOutcome: (ok, failureCode) => {
      outcome = { ok, failureCode };
    },
    gateOn: (providerId) => {
      let release = () => {};
      const gate = new Promise<void>((resolve) => {
        release = resolve;
      });
      gates.set(providerId, gate);
      return { release };
    },
  };
};

describe("phase21 schedule adversarial", () => {
  it("a Console tab opening while a manual refresh is already running does not fetch a second time", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });

    // A manual refresh (routed through the same coordinator.recordFetch, as
    // every fetch is) is in flight and held open.
    const gate = harness.gateOn("loopback-one");
    harness.coordinator.noteDemand("popup");
    await Promise.resolve();
    await Promise.resolve();

    // A Console tab opens while that refresh is still pending.
    harness.coordinator.noteDemand("console-tab");
    await Promise.resolve();
    await Promise.resolve();

    gate.release();
    await settled();

    // The serialized run means the second trigger is queued behind the first,
    // and by the time it runs the provider is no longer overdue: exactly one
    // fetch, not two.
    expect(harness.refreshed).toEqual(["loopback-one"]);
  });

  it("two providers coming due at once are each refreshed exactly once in a single pass", async () => {
    const settings = settingsOf([
      entryOf("loopback-one"),
      entryOf("loopback-two"),
    ]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
      "loopback-two": staleState(2 * MINUTE),
    });

    harness.coordinator.noteDemand("console-tab");
    await settled();

    expect(harness.refreshed.sort()).toEqual(["loopback-one", "loopback-two"]);

    // A second trigger right after finds nothing left overdue.
    harness.coordinator.noteDemand("popup");
    await settled();
    expect(harness.refreshed.sort()).toEqual(["loopback-one", "loopback-two"]);
  });

  it("a provider removed between the trigger and the refresh leaves no orphan alarm and does not throw", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });

    // Hold the refresh open so the removal can land while the fetch is still
    // in flight.
    const gate = harness.gateOn("loopback-one");
    harness.coordinator.noteDemand("console-tab");
    await Promise.resolve();
    await Promise.resolve();

    // The provider is removed from the list while its refresh is pending.
    harness.setSettings(settingsOf([]));
    gate.release();
    await settled();

    // The in-flight fetch still completed (it was already committed to), but
    // once settings catch up, no alarm remains for a provider that no longer
    // exists.
    await harness.coordinator.applySettings();
    expect(harness.alarms.scheduled.size).toBe(0);
    expect(
      harness.alarms.scheduled.has(providerRefreshAlarmName("loopback-one")),
    ).toBe(false);
  });

  it("does not throw and does not re-arm when the alarm fires after the provider entry is already gone", async () => {
    const harness = harnessOf(settingsOf([entryOf("loopback-two")]), {
      "loopback-removed": staleState(MINUTE),
    });

    await expect(
      harness.coordinator.handleAlarm(
        providerRefreshAlarmName("loopback-removed"),
      ),
    ).resolves.toBeUndefined();
    expect(harness.refreshed).toEqual([]);
    expect(harness.alarms.scheduled.size).toBe(0);
  });

  it("waking after days of sleep with the extension unused still skips, and one real use produces one refresh", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });
    harness.setConsoleTabs(0);

    // The browser/service worker wakes once after several days of sleep — a
    // single wake-up call, but the interval has elapsed hundreds of times
    // over. Nothing is observing, so nothing fetches.
    const daysLater = 10 * 60 * MINUTE + 5 * 24 * 60 * MINUTE;
    harness.setNow(daysLater);
    await harness.coordinator.handleAlarm(
      providerRefreshAlarmName("loopback-one"),
    );
    expect(harness.refreshed).toEqual([]);

    // The user finally opens the popup.
    harness.coordinator.noteDemand("popup");
    await settled();

    expect(harness.refreshed).toEqual(["loopback-one"]);
  });

  it("several demand triggers firing in quick succession (opening many tabs) produce one refresh, not several", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });

    // Five Console tabs opened back-to-back before the first refresh can
    // possibly have completed.
    for (let tab = 0; tab < 5; tab += 1)
      harness.coordinator.noteDemand("console-tab");

    await settled();

    expect(harness.refreshed).toEqual(["loopback-one"]);
  });
});
