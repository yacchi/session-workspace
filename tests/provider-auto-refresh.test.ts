import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  ProviderRefreshCoordinator,
  type ProviderRefreshGateway,
} from "../src/application/provider-refresh-coordinator";
import { createProviderListSection } from "../src/application/provider-list-section";
import {
  describeProviderLastFetch,
  providerCopy,
} from "../src/application/provider-ui";
import type { ProviderAuthState } from "../src/domain/configuration-provider";
import {
  defaultProviderIntegrationSettings,
  legacyAutoRefreshIntervalMinutes,
  migrateProviderIntegrationSettings,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import {
  AUTO_REFRESH_INTERVAL_MINUTES,
  AUTO_REFRESH_OFF,
  PROVIDER_REFRESH_ALARM_PREFIX,
  PROVIDER_REFRESH_AUTH_BACKOFF_MS,
  autoRefreshIntervalMs,
  nextProviderRefreshAt,
  providerRefreshAlarmName,
  providerRefreshDue,
  recordProviderRefreshAttempt,
  type AutoRefreshIntervalMinutes,
  type ProviderRefreshState,
  type ProviderRefreshStates,
} from "../src/domain/provider-refresh";
import {
  DEFAULT_UI_SETTINGS,
  validateUiSettings,
  type UiSettings,
} from "../src/domain/ui-settings";
import { adoptLegacyAutoRefreshInterval } from "../src/application/auto-refresh-migration";
import { SYNCABLE_ITEM_BUDGET_BYTES } from "../src/domain/sync-storage";
import type { ProviderRefreshAlarms } from "../src/infrastructure/provider-refresh-alarms";
import type { ProviderRefreshStateRepository } from "../src/infrastructure/provider-refresh-state-repository";
import type { ProviderRefreshSummary } from "../src/shared/provider-integration-messages";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const MINUTE = 60 * 1_000;

// A definition carries no interval of its own any more: there is one interval
// for the whole extension, so an entry is a target and a switch and nothing
// about scheduling.
const entryOf = (id: string, enabled = true): ProviderEntry => ({
  id,
  name: id,
  kind: "loopback",
  enabled,
  endpoint: `http://127.0.0.1:8765/${id}`,
});

const s3Entry = (id: string): ProviderEntry => ({
  id,
  name: id,
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "us-east-1",
  bucket: "example-bucket",
  key: "config.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "123456789012",
    roleName: "ReadOnly",
  },
  derivedFrom: null,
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

interface Harness {
  coordinator: ProviderRefreshCoordinator;
  refreshed: string[];
  alarms: ReturnType<typeof fakeAlarms>;
  states: ReturnType<typeof fakeStates>;
  setNow(at: number): void;
  setSettings(settings: ProviderIntegrationSettings): void;
  setConsoleTabs(count: number): void;
  setAuthState(state: ProviderAuthState): void;
  // The refresh reports its own outcome exactly as the real one does: the
  // controller records it, not the coordinator.
  setOutcome(ok: boolean, failureCode?: string): void;
  // The ONE interval, as the preference record holds it.
  setInterval(minutes: AutoRefreshIntervalMinutes): void;
}

const harnessOf = (
  settings: ProviderIntegrationSettings,
  states: ProviderRefreshStates = {},
  startAt = 10 * 60 * MINUTE,
  intervalMinutes: AutoRefreshIntervalMinutes = 15,
): Harness => {
  let now = startAt;
  let interval = intervalMinutes;
  let current = settings;
  let consoleTabs = 0;
  let authState: ProviderAuthState = "connected";
  let outcome = { ok: true, failureCode: undefined as string | undefined };
  const refreshed: string[] = [];
  const alarms = fakeAlarms();
  const stateRepository = fakeStates(states);
  const gateway: ProviderRefreshGateway = {
    settings: async () => current,
    // Exactly what the background does: the one synced preference, read on
    // every decision rather than held.
    intervalMs: async () => autoRefreshIntervalMs(interval),
    authState: async () => authState,
    refresh: async (providerId) => {
      refreshed.push(providerId);
      // The one refresh implementation records the outcome; the coordinator
      // never writes it a second time.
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
    setInterval: (minutes) => {
      interval = minutes;
    },
  };
};

// noteDemand is deliberately fire-and-forget — a Console tab must render and a
// popup must paint without waiting on a round trip — so a test that wants to
// read the finished run waits for the queued work rather than for the call.
const settled = async (): Promise<void> => {
  for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const staleState = (at: number): ProviderRefreshState => ({
  schemaVersion: 1,
  lastAttemptAt: at,
  lastOutcome: "ok",
  lastSuccessAt: at,
  lastFailureCode: null,
  backoffUntil: null,
});

describe("an overdue provider is refreshed when the extension is about to be used", () => {
  for (const trigger of ["console-tab", "popup", "options"] as const)
    it(`refreshes on ${trigger}`, async () => {
      const settings = settingsOf([entryOf("loopback-one")]);
      const harness = harnessOf(settings, {
        "loopback-one": staleState(10 * MINUTE),
      });

      harness.coordinator.noteDemand(trigger);
      await settled();

      expect(harness.refreshed).toEqual(["loopback-one"]);
    });

  it("leaves a provider that is not yet overdue alone", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(10 * 60 * MINUTE - 5 * MINUTE),
    });

    harness.coordinator.noteDemand("popup");
    await settled();

    expect(harness.refreshed).toEqual([]);
  });

  it("refreshes nothing at all while the one interval is off, however long it has been", async () => {
    const settings = settingsOf([entryOf("loopback-one"), entryOf("two")]);
    const harness = harnessOf(
      settings,
      { "loopback-one": staleState(MINUTE), two: staleState(MINUTE) },
      10 * 60 * MINUTE,
      AUTO_REFRESH_OFF,
    );

    harness.coordinator.noteDemand("console-tab");
    await settled();

    expect(harness.refreshed).toEqual([]);
    expect(harness.alarms.scheduled.size).toBe(0);
  });

  it("switches every provider on and off together, because there is one setting", async () => {
    const settings = settingsOf([entryOf("loopback-one"), entryOf("two")]);
    const harness = harnessOf(
      settings,
      { "loopback-one": staleState(MINUTE), two: staleState(MINUTE) },
      10 * 60 * MINUTE,
      AUTO_REFRESH_OFF,
    );

    harness.setInterval(15);
    harness.coordinator.noteDemand("popup");
    await settled();

    expect(harness.refreshed.sort()).toEqual(["loopback-one", "two"]);
  });

  it("does not block the caller on the fetch", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });

    harness.coordinator.noteDemand("console-tab");

    // Nothing has happened yet by the time noteDemand returns: the surface is
    // already free to paint.
    expect(harness.refreshed).toEqual([]);
    await settled();
    expect(harness.refreshed).toEqual(["loopback-one"]);
  });
});

describe("a scheduled wake-up refreshes nothing while nobody is using the extension", () => {
  it("skips when no Console tab is open and no surface is observing", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });
    harness.setConsoleTabs(0);

    await harness.coordinator.handleAlarm(
      providerRefreshAlarmName("loopback-one"),
    );

    expect(harness.refreshed).toEqual([]);
    // It re-arms rather than dropping the schedule, so the provider is still
    // watched — it simply costs one tab query and no network.
    expect(
      harness.alarms.scheduled.has(providerRefreshAlarmName("loopback-one")),
    ).toBe(true);
  });

  it("does not queue up the runs it skipped: the next use catches up in ONE refresh", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });
    harness.setConsoleTabs(0);

    // Eight wake-ups with nothing to serve.
    for (let wake = 0; wake < 8; wake += 1) {
      harness.setNow(10 * 60 * MINUTE + wake * 15 * MINUTE);
      await harness.coordinator.handleAlarm(
        providerRefreshAlarmName("loopback-one"),
      );
    }
    expect(harness.refreshed).toEqual([]);

    // Then somebody opens a Console tab.
    harness.coordinator.noteDemand("console-tab");
    await settled();

    expect(harness.refreshed).toEqual(["loopback-one"]);
  });

  it("refreshes on a scheduled wake-up once a Console tab is open", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });
    harness.setConsoleTabs(1);

    await harness.coordinator.handleAlarm(
      providerRefreshAlarmName("loopback-one"),
    );

    expect(harness.refreshed).toEqual(["loopback-one"]);
  });

  it("counts a surface that asked for provider status a moment ago as use", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    // Fourteen minutes since the last fetch: nothing is due yet.
    const harness = harnessOf(settings, {
      "loopback-one": staleState(10 * 60 * MINUTE - 14 * MINUTE),
    });
    harness.setConsoleTabs(0);

    harness.coordinator.noteDemand("options");
    await settled();
    expect(harness.refreshed).toEqual([]);

    // Two minutes later the provider comes due, with no Console tab open. The
    // options page is still there to read the answer, so this one is worth it.
    harness.setNow(10 * 60 * MINUTE + 2 * MINUTE);
    await harness.coordinator.handleAlarm(
      providerRefreshAlarmName("loopback-one"),
    );

    expect(harness.refreshed).toEqual(["loopback-one"]);
  });

  it("skips the same wake-up once that surface is long gone", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(10 * 60 * MINUTE - 14 * MINUTE),
    });
    harness.setConsoleTabs(0);

    harness.coordinator.noteDemand("options");
    await settled();

    // An hour later: the window has closed, the observation has expired, and
    // there is nothing to refresh FOR.
    harness.setNow(10 * 60 * MINUTE + 60 * MINUTE);
    await harness.coordinator.handleAlarm(
      providerRefreshAlarmName("loopback-one"),
    );

    expect(harness.refreshed).toEqual([]);
  });
});

describe("missed intervals collapse into a single catch-up", () => {
  it("treats one missed interval and twenty missed intervals the same", () => {
    const entry = entryOf("loopback-one");
    const oneMissed = staleState(16 * MINUTE);
    const manyMissed = staleState(MINUTE);
    const now = 10 * 60 * MINUTE;

    expect(providerRefreshDue(entry, oneMissed, now, 15 * MINUTE)).toBe(true);
    expect(providerRefreshDue(entry, manyMissed, now, 15 * MINUTE)).toBe(true);
  });

  it("runs one refresh, not one per missed interval", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    // Twelve hours of missed intervals — 48 of them.
    const harness = harnessOf(settings, { "loopback-one": staleState(MINUTE) });

    harness.coordinator.noteDemand("console-tab");
    await settled();
    // And a second trigger right after finds nothing left to do.
    harness.coordinator.noteDemand("popup");
    await settled();

    expect(harness.refreshed).toEqual(["loopback-one"]);
  });

  it("schedules the next run from now, so a backlog can never form", () => {
    const entry = entryOf("loopback-one");
    const now = 10 * 60 * MINUTE;
    const veryStale = staleState(MINUTE);

    expect(nextProviderRefreshAt(entry, veryStale, now, 15 * MINUTE)).toBe(
      now + 15 * MINUTE,
    );
  });
});

describe("a provider whose authorization has expired is skipped and backed off", () => {
  it("does not fetch, and does not try again on the next trigger", async () => {
    const settings = settingsOf([s3Entry("s3-one")]);
    const harness = harnessOf(settings, { "s3-one": staleState(MINUTE) });
    harness.setAuthState("expired");

    harness.coordinator.noteDemand("console-tab");
    await settled();
    expect(harness.refreshed).toEqual([]);

    // Six more triggers over the next hour: still nothing on the wire.
    for (let attempt = 1; attempt <= 6; attempt += 1) {
      harness.setNow(10 * 60 * MINUTE + attempt * 10 * MINUTE);
      harness.coordinator.noteDemand("console-tab");
      await settled();
    }
    expect(harness.refreshed).toEqual([]);

    const state = harness.states.states["s3-one"];
    expect(state.lastOutcome).toBe("failed");
    expect(state.lastFailureCode).toBe("AUTHORIZATION_EXPIRED");
    expect(state.backoffUntil).toBe(
      10 * 60 * MINUTE + PROVIDER_REFRESH_AUTH_BACKOFF_MS,
    );
  });

  it("resumes once the provider is connected again", async () => {
    const settings = settingsOf([s3Entry("s3-one")]);
    const harness = harnessOf(settings, { "s3-one": staleState(MINUTE) });
    harness.setAuthState("expired");
    harness.coordinator.noteDemand("console-tab");
    await settled();
    expect(harness.refreshed).toEqual([]);

    // The user signs in, which fetches; that release is what clears the hold.
    harness.setAuthState("connected");
    await harness.coordinator.recordFetch("s3-one", true, null);
    harness.setNow(10 * 60 * MINUTE + 20 * MINUTE);
    harness.coordinator.noteDemand("console-tab");
    await settled();

    expect(harness.refreshed).toEqual(["s3-one"]);
  });

  it("backs off a refresh that fails with an expired authorization mid-flight", async () => {
    const settings = settingsOf([s3Entry("s3-one")]);
    const harness = harnessOf(settings, { "s3-one": staleState(MINUTE) });
    harness.setOutcome(false, "AUTHORIZATION_EXPIRED");

    harness.coordinator.noteDemand("console-tab");
    await settled();
    expect(harness.refreshed).toEqual(["s3-one"]);

    harness.setNow(10 * 60 * MINUTE + 30 * MINUTE);
    harness.coordinator.noteDemand("console-tab");
    await settled();

    // Still one attempt: the failure did not become a loop.
    expect(harness.refreshed).toEqual(["s3-one"]);
  });

  it("releases the back-off and fetches once when a sign-in succeeds", async () => {
    const settings = settingsOf([s3Entry("s3-one")]);
    const harness = harnessOf(settings, { "s3-one": staleState(MINUTE) });
    harness.setAuthState("expired");
    harness.coordinator.noteDemand("console-tab");
    await settled();
    expect(harness.refreshed).toEqual([]);
    expect(harness.states.states["s3-one"].backoffUntil).not.toBeNull();

    // The back-off is still running when the user signs in again.
    harness.setAuthState("connected");
    harness.setNow(10 * 60 * MINUTE + 43 * 1_000);
    await harness.coordinator.authorized("s3-one");

    expect(harness.refreshed).toEqual(["s3-one"]);
    const state = harness.states.states["s3-one"];
    expect(state.backoffUntil).toBeNull();
    expect(state.lastOutcome).toBe("ok");
    expect(state.lastFailureCode).toBeNull();
  });

  it("shows the real failure when the fetch after a sign-in fails for another reason", async () => {
    const settings = settingsOf([s3Entry("s3-one")]);
    const harness = harnessOf(settings, { "s3-one": staleState(MINUTE) });
    harness.setAuthState("expired");
    harness.coordinator.noteDemand("console-tab");
    await settled();

    harness.setAuthState("connected");
    harness.setOutcome(false, "SOURCE_NOT_FOUND");
    harness.setNow(10 * 60 * MINUTE + 43 * 1_000);
    await harness.coordinator.authorized("s3-one");

    const state = harness.states.states["s3-one"];
    expect(harness.refreshed).toEqual(["s3-one"]);
    expect(state.lastOutcome).toBe("failed");
    expect(state.lastFailureCode).toBe("SOURCE_NOT_FOUND");
    expect(state.backoffUntil).toBeNull();
  });

  it("keeps refreshing a provider that needs no authorization at all", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
    });
    // A loopback provider is never asked about its session.
    harness.setAuthState("not-connected");

    harness.coordinator.noteDemand("console-tab");
    await settled();

    expect(harness.refreshed).toEqual(["loopback-one"]);
  });
});

describe("the schedule follows the provider list", () => {
  it("arms one alarm per enabled provider, and none for a disabled one", async () => {
    const settings = settingsOf([
      entryOf("loopback-one"),
      entryOf("loopback-two"),
      entryOf("loopback-off", false),
    ]);
    const harness = harnessOf(settings);

    await harness.coordinator.applySettings();

    expect([...harness.alarms.scheduled.keys()]).toEqual([
      providerRefreshAlarmName("loopback-one"),
      providerRefreshAlarmName("loopback-two"),
    ]);
  });

  it("reschedules every provider when the one interval changes, and leaves no orphan alarm", async () => {
    const settings = settingsOf([entryOf("loopback-one"), entryOf("two")]);
    const harness = harnessOf(settings);
    await harness.coordinator.applySettings();
    expect(
      harness.alarms.scheduled.get(providerRefreshAlarmName("loopback-one")),
    ).toBe(10 * 60 * MINUTE + 15 * MINUTE);

    harness.setInterval(60);
    await harness.coordinator.applySettings();

    expect([...harness.alarms.scheduled.keys()]).toEqual([
      providerRefreshAlarmName("loopback-one"),
      providerRefreshAlarmName("two"),
    ]);
    for (const providerId of ["loopback-one", "two"])
      expect(
        harness.alarms.scheduled.get(providerRefreshAlarmName(providerId)),
      ).toBe(10 * 60 * MINUTE + 60 * MINUTE);
  });

  it("drops every alarm the moment the one interval is switched off", async () => {
    const settings = settingsOf([entryOf("loopback-one"), entryOf("two")]);
    const harness = harnessOf(settings);
    await harness.coordinator.applySettings();
    expect(harness.alarms.scheduled.size).toBe(2);

    harness.setInterval(AUTO_REFRESH_OFF);
    await harness.coordinator.applySettings();

    expect([...harness.alarms.scheduled.keys()]).toEqual([]);
    expect(harness.alarms.cleared).toEqual(
      expect.arrayContaining([
        providerRefreshAlarmName("loopback-one"),
        providerRefreshAlarmName("two"),
      ]),
    );
  });

  it("cancels the schedule of a provider that was disabled or removed", async () => {
    const settings = settingsOf([
      entryOf("loopback-one"),
      entryOf("loopback-two"),
      entryOf("loopback-three"),
    ]);
    const harness = harnessOf(settings);
    await harness.coordinator.applySettings();
    expect(harness.alarms.scheduled.size).toBe(3);

    harness.setSettings(
      settingsOf([entryOf("loopback-one"), entryOf("loopback-two", false)]),
    );
    await harness.coordinator.applySettings();

    expect([...harness.alarms.scheduled.keys()]).toEqual([
      providerRefreshAlarmName("loopback-one"),
    ]);
    expect(harness.alarms.cleared).toEqual(
      expect.arrayContaining([
        providerRefreshAlarmName("loopback-two"),
        providerRefreshAlarmName("loopback-three"),
      ]),
    );
  });

  it("drops the last-fetch record of a provider that is no longer in the list", async () => {
    const settings = settingsOf([entryOf("loopback-one")]);
    const harness = harnessOf(settings, {
      "loopback-one": staleState(MINUTE),
      "loopback-gone": staleState(MINUTE),
    });

    await harness.coordinator.applySettings();

    expect(Object.keys(harness.states.states)).toEqual(["loopback-one"]);
  });

  it("clears an alarm that fires for a provider the list no longer has", async () => {
    const harness = harnessOf(settingsOf([]));

    await harness.coordinator.handleAlarm(
      providerRefreshAlarmName("loopback-gone"),
    );

    expect(harness.refreshed).toEqual([]);
    expect(harness.alarms.cleared).toEqual([
      providerRefreshAlarmName("loopback-gone"),
    ]);
  });

  it("keeps its alarms clear of the session-renewal ones", () => {
    expect(PROVIDER_REFRESH_ALARM_PREFIX).not.toBe("arw-renewal:");
    expect(
      providerRefreshAlarmName("loopback-one").startsWith("arw-renewal:"),
    ).toBe(false);
    const worker = readFileSync(
      resolve(__dirname, "../src/background/service-worker.ts"),
      "utf8",
    );
    // Both schedulers share the alarms API, so the listener has to route by
    // prefix and neither may answer for the other.
    expect(worker).toContain('alarm.name.startsWith("arw-renewal:")');
    expect(worker).toContain(
      "alarm.name.startsWith(PROVIDER_REFRESH_ALARM_PREFIX)",
    );
  });
});

describe("the demand triggers are the moments the extension is about to be used", () => {
  const worker = (): string =>
    readFileSync(
      resolve(__dirname, "../src/background/service-worker.ts"),
      "utf8",
    );
  const router = (): string =>
    readFileSync(
      resolve(__dirname, "../src/background/message-router.ts"),
      "utf8",
    );

  it("treats a Console tab being opened or navigated as demand", () => {
    expect(worker()).toContain('providerRefresh.noteDemand("console-tab")');
  });

  // Arriving at a Console tab is demand; arriving anywhere else is not, and the
  // difference is the slot in the URL. Asserted against the one funnel every
  // arrival goes through rather than against the activation listener, which now
  // hands the question over: the ways of arriving at a Console tab are not a
  // list anybody finishes, and each listener deciding for itself is how only one
  // of them ever came to do it.
  it("treats arriving at a Console tab as demand, and arriving elsewhere as none", () => {
    const source = worker();
    const funnel = source.slice(source.indexOf("const noteConsolePresence ="));
    expect(funnel).toContain("extractIdentitySlotKey(url)");
    expect(funnel).toContain("if (!slotKey) return");
    expect(funnel).toContain('providerRefresh.noteDemand("console-tab")');
    // And every arrival reaches it. A listener holding its own copy of this is
    // the shape being replaced.
    for (const listener of [
      "chrome.tabs.onActivated.addListener",
      "chrome.windows?.onFocusChanged.addListener",
    ])
      expect(source.slice(source.indexOf(listener))).toContain(
        "noteConsolePresence(",
      );
  });

  // THE ROUTE THE POPUP DRAWS COMES FROM THE PROVIDER, not from the record.
  //
  // Optional on the port, so a build that forgets to wire it degrades quietly
  // to what the session remembers — which is the bug it exists to fix. Held to
  // being wired here, where forgetting is possible.
  it("hands the lifecycle browser the question only the issuer can answer", () => {
    expect(worker()).toContain("elevation.canReissue(profileName)");
  });

  // A TAB THAT DID NOT JOIN ITS GROUP SAYS WHY.
  //
  // Eight situations used to arrive as the same nothing, and a reader looking at
  // an ungrouped tab had nothing to read — asked directly on 2026-08-25, and the
  // answer was that it was in no log at all. Held to being wired, because the
  // reason exists only if somebody records it.
  it("records why a tab was not filed in its group", () => {
    const source = worker();
    const placement = source.slice(source.indexOf("const placeTab ="));
    expect(placement).toContain("TAB_NOT_GROUPED");
    // Only when something is wrong. A tab that joined is on the reader's screen
    // saying so, and a tab already filed where it belongs is the commonest
    // outcome of all — a line per tab load would drown the ring.
    expect(placement).toContain("!outcome.placed");
    expect(placement).toContain('outcome.reason !== "already-filed"');
    // The run's own ring, not the durable acts: this describes the browser
    // right now, not something the extension did to an AWS session.
    expect(placement).toContain('area: "session"');
  });

  // THE GROUP IS THE ACCOUNT'S, AND THE ACCOUNT IS ON THE TAB.
  //
  // Filing required a matched profile, which is a profile-sized guard on an
  // account-sized question — and it kept out the one tab that needed moving:
  // the basis session's, which has no profile to match. Nothing computed a
  // title for it, so the re-filing had nothing to compare. 実測 2026-08-25.
  it("names the group from the account in the URL, not from a matched profile", () => {
    const source = worker();
    const wanted = source.slice(source.indexOf("const wantedTabGroupTitle ="));
    const body = wanted.slice(0, wanted.indexOf("\n// WHAT TO CALL EACH"));

    expect(body).toContain("accountOfSlotHost(url)");
    // The record is consulted for AWS's alias and nothing else, so a session
    // the extension cannot attribute is still filed under its account.
    expect(body).not.toContain("matchedProfileName");
  });

  // THE NAME THE READER KEEPS THEIR ACCOUNTS BY, on AWS's own chooser page.
  //
  // It lists sessions by account number and role, and the profile is what they
  // actually know — 報告 2026-08-25. Held to being wired, because only the
  // background can answer it: the configuration is not readable from the page.
  it("answers the chooser with the profile first and the account after", () => {
    const source = worker();
    const naming = source.slice(source.indexOf("const nameSessionsForChooser"));
    const body = naming.slice(0, naming.indexOf("\nconst placeTab"));

    // Off means no names at all, so turning the switch off empties the page
    // rather than freezing what is on it.
    expect(body).toContain("sessionChooserNames");
    // The profile the reader named, and only failing that the account's own
    // name — which is the same name its tab group would carry.
    expect(body.indexOf("matchedProfileName")).toBeLessThan(
      body.indexOf("accountNameFor("),
    );
    expect(source).toContain("nameSessions: (slots)");
  });

  // MOVING A TAB IS THE ONE PLACEMENT THE READER WATCHES HAPPEN, so it is the
  // one success worth a line. A session that lands in another account used to
  // leave its tab in the old account's group — 実測 2026-08-25, one slot in two
  // groups at once.
  it("says when it took a tab out of a group it had made", () => {
    const source = worker();
    const placement = source.slice(source.indexOf("const placeTab ="));
    expect(placement).toContain("TAB_REGROUPED");
    expect(placement).toContain("outcome.placed && outcome.moved");
    // And the set of titles that are this feature's travels with the wanted
    // one: without it nothing may be moved out of anything.
    expect(placement).toContain("wanted.ours");
  });

  // WHAT THREW INSIDE A PAGE reaches the ring, or it reaches nowhere: a content
  // script's exceptions land in that page's console and the extension cannot
  // read them. Held to being wired, because the report exists only if somebody
  // records it. 2026-08-25.
  it("records what a content script reported as having thrown", () => {
    const source = worker();
    expect(source).toContain("onContentFailure:");
    const sink = source.slice(source.indexOf("onContentFailure:"));
    expect(sink).toContain("CONTENT_SCRIPT_FAILED");
    // The run's own ring: this is about the browser now, not about an AWS
    // session, so it does not belong in the durable acts.
    expect(sink).toContain('area: "session"');
  });

  // WHEN THIS CODE BECAME THE CODE. Recorded by the worker's own install hook,
  // because that is the only moment anything knows — and a release build's
  // revision is its version, which does not move while the code under it does.
  // THE TAB THE READER WAS LAST ON, kept where a dead worker cannot take it.
  //
  // MV3 destroys the worker between events, so a field on the module is empty
  // almost all of the time — 実測 2026-08-25, a report generated fifteen
  // seconds after the extension loaded, with the answer already gone. The
  // fourth time this shape was found in a day.
  it("keeps the last Console tab where a worker restart cannot lose it", () => {
    const source = worker();
    expect(source).toContain('"session.lastConsoleSlot"');
    expect(source).toContain("chrome.storage.session");
    // Not a module field, which is what it was.
    expect(source).not.toMatch(/let lastConsoleSlot/);
  });

  it("records when the extension was loaded", () => {
    const source = worker();
    expect(source).toContain("chrome.runtime.onInstalled.addListener");
    expect(source).toContain('"extension.loadedAt"');
  });

  it("treats the popup and the options page opening as demand", () => {
    // Both surfaces ask for provider status the moment they load, so the
    // announcement is made once in the router rather than in each page.
    expect(router()).toContain("runtime.onProviderObserved?.(");
    expect(worker()).toContain(
      "onProviderObserved: (surface) => providerRefresh.noteDemand(surface)",
    );
  });

  it("routes the one refresh implementation through the same fetch the page uses", () => {
    const controller = readFileSync(
      resolve(__dirname, "../src/background/provider-runtime-controller.ts"),
      "utf8",
    );
    const refreshProvider = controller.slice(
      controller.indexOf("async refreshProvider("),
    );
    // Not a second fetch path: the trusted envelope is built here and handed to
    // the very method the message router calls, so the per-provider outcome
    // reporting and the diagnostics are the same ones.
    expect(refreshProvider).toContain("this.fetchOnce(action)");
    expect(refreshProvider).not.toContain("this.fetch(action)");
    const fetch = controller.slice(
      controller.indexOf("async fetch("),
      controller.indexOf("private fetchNeedsPortalSignIn("),
    );
    expect(fetch).toContain("this.fetchOnce(action)");
    expect(worker()).toContain(
      "refresh: (providerId) => providerRuntime.refreshProvider(providerId)",
    );
  });

  it("asks for Console tabs with the query the extension already runs", () => {
    expect(worker()).toContain("(await querySupportedTabs()).length");
    const manifest = JSON.parse(
      readFileSync(resolve(__dirname, "../public/manifest.json"), "utf8"),
    ) as { permissions: string[] };
    // Nothing was added for the refresh triggers: tabs and alarms were
    // already held. ("offscreen" belongs to the page the script runs
    // on, which is a different question from when a refresh is worth doing.)
    expect(manifest.permissions.sort()).toEqual([
      "alarms",
      // The permanent loopback redirect rule that captures the Identity Center
      // sign-in. It acts only on hosts the user has granted (127.0.0.1 is
      // requested at connect time), so it adds no reach by itself.
      "declarativeNetRequestWithHostAccess",
      "idle",
      "offscreen",
      // Injecting the content script into Console tabs that were already open
      // when this extension started — a declared script never reaches them,
      // and until it does nothing can observe the session they hold. It does
      // NOT widen reach: injection is confined to `host_permissions`.
      "scripting",
      "storage",
      "tabGroups",
      "tabs",
    ]);
  });
});

describe("the last fetch is recorded per provider and never syncs", () => {
  it("keeps the failure and the previous success apart", () => {
    const first = recordProviderRefreshAttempt(null, { at: 1_000, ok: true });
    expect(first.lastSuccessAt).toBe(1_000);
    expect(first.lastOutcome).toBe("ok");

    const failed = recordProviderRefreshAttempt(first, {
      at: 2_000,
      ok: false,
      failureCode: "TIMEOUT",
    });
    // The attempt moved; the success did not, so nothing on screen can present
    // an hours-old copy as if it had just arrived.
    expect(failed.lastAttemptAt).toBe(2_000);
    expect(failed.lastOutcome).toBe("failed");
    expect(failed.lastFailureCode).toBe("TIMEOUT");
    expect(failed.lastSuccessAt).toBe(1_000);
  });

  it("is not a syncable item", () => {
    expect(Object.keys(SYNCABLE_ITEM_BUDGET_BYTES)).not.toContain(
      "configuration.provider.refresh",
    );
    // And it is not smuggled into the synced definition either: the entry that
    // syncs says where to fetch from, and nothing about when this machine last
    // fetched or how it went.
    const settings = settingsOf([entryOf("loopback-one")]);
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
    expect(JSON.stringify(settings)).not.toContain("lastAttemptAt");
    expect(
      validateProviderIntegrationSettings(
        settingsOf([
          {
            ...entryOf("loopback-one"),
            lastAttemptAt: 1_000,
          } as unknown as ProviderEntry,
        ]),
      ),
    ).toBe(false);
  });

  it("keeps the last fetch of each provider apart: one can fail while another succeeds", async () => {
    const settings = settingsOf([entryOf("loopback-one"), entryOf("two")]);
    const harness = harnessOf(settings);

    await harness.coordinator.recordFetch("loopback-one", true, null);
    await harness.coordinator.recordFetch("two", false, "TIMEOUT");

    expect(harness.states.states["loopback-one"].lastOutcome).toBe("ok");
    expect(harness.states.states["two"].lastOutcome).toBe("failed");
    expect(harness.states.states["two"].lastFailureCode).toBe("TIMEOUT");
    // And it is device state: the record lives in the local repository the
    // coordinator was given, never in the synced provider list.
    expect(JSON.stringify(harness.states.states)).not.toContain("endpoint");
  });
});

describe("the provider definition no longer carries an interval", () => {
  it("refuses a list that still has one, so the field cannot come back", () => {
    expect(
      validateProviderIntegrationSettings(
        settingsOf([
          {
            ...entryOf("loopback-one"),
            refreshIntervalMinutes: 15,
          } as unknown as ProviderEntry,
        ]),
      ),
    ).toBe(false);
  });

  it("still validates a list written before automatic refresh existed", () => {
    expect(
      validateProviderIntegrationSettings(
        settingsOf([entryOf("loopback-one")]),
      ),
    ).toBe(true);
  });

  it("loads a stored list that carries per-provider intervals, keeping every provider", () => {
    const stored = {
      ...settingsOf([
        { ...entryOf("loopback-one"), refreshIntervalMinutes: 360 },
        { ...entryOf("loopback-two"), refreshIntervalMinutes: 60 },
        entryOf("loopback-three"),
      ] as unknown as ProviderEntry[]),
    };

    const migrated = migrateProviderIntegrationSettings(stored);

    // Nothing is dropped over a field this build does not know: the entries
    // survive, the field does not.
    expect(migrated.providers.map((entry) => entry.id)).toEqual([
      "loopback-one",
      "loopback-two",
      "loopback-three",
    ]);
    expect(JSON.stringify(migrated)).not.toContain("refreshIntervalMinutes");
    expect(validateProviderIntegrationSettings(migrated)).toBe(true);
  });

  it("reads the SHORTEST stored interval as the one the user asked for", () => {
    const stored = settingsOf([
      { ...entryOf("loopback-one"), refreshIntervalMinutes: 1440 },
      { ...entryOf("loopback-two"), refreshIntervalMinutes: 60 },
      {
        ...entryOf("loopback-three"),
        refreshIntervalMinutes: AUTO_REFRESH_OFF,
      },
    ] as unknown as ProviderEntry[]);

    // A staleness tolerance is a ceiling: the shortest one is the strictest
    // thing the user asked for anywhere, and honouring it keeps no
    // configuration staler than they had already accepted.
    expect(legacyAutoRefreshIntervalMinutes(stored)).toBe(60);
    // A list where every provider was Off, or which never had the field at
    // all, has nothing to carry over.
    expect(
      legacyAutoRefreshIntervalMinutes(settingsOf([entryOf("loopback-one")])),
    ).toBeNull();
  });
});

describe("the per-provider intervals are carried over to the one setting, once", () => {
  const migrationOf = (stored: unknown) => {
    let raw = stored;
    let preference: UiSettings = { ...DEFAULT_UI_SETTINGS };
    const written: UiSettings[] = [];
    return {
      preferenceNow: () => preference,
      written,
      providers: {
        readLegacyAutoRefreshIntervalMinutes: async () =>
          legacyAutoRefreshIntervalMinutes(raw),
        read: async () => migrateProviderIntegrationSettings(raw),
        write: async (next: ProviderIntegrationSettings) => {
          raw = JSON.parse(JSON.stringify(next)) as unknown;
        },
      },
      settings: {
        read: async () => ({ settings: preference, malformed: false }),
        write: async (next: UiSettings) => {
          preference = next;
          written.push(next);
        },
      },
    };
  };

  it("adopts the shortest interval and strips the field from the stored list", async () => {
    const migration = migrationOf(
      settingsOf([
        { ...entryOf("loopback-one"), refreshIntervalMinutes: 360 },
        { ...entryOf("loopback-two"), refreshIntervalMinutes: 15 },
      ] as unknown as ProviderEntry[]),
    );

    expect(
      await adoptLegacyAutoRefreshInterval(
        migration.providers,
        migration.settings,
      ),
    ).toBe(15);
    expect(migration.preferenceNow().autoRefreshIntervalMinutes).toBe(15);
    expect(validateUiSettings(migration.preferenceNow())).toBe(true);
    expect(JSON.stringify(await migration.providers.read())).not.toContain(
      "refreshIntervalMinutes",
    );
  });

  it("runs once: a user who then chooses Off is never overridden", async () => {
    const migration = migrationOf(
      settingsOf([
        { ...entryOf("loopback-one"), refreshIntervalMinutes: 15 },
      ] as unknown as ProviderEntry[]),
    );
    await adoptLegacyAutoRefreshInterval(
      migration.providers,
      migration.settings,
    );

    // The user switches it off, and the extension starts again.
    await migration.settings.write({
      ...migration.preferenceNow(),
      autoRefreshIntervalMinutes: AUTO_REFRESH_OFF,
      renewalNoticeSeconds: 8,
    });
    expect(
      await adoptLegacyAutoRefreshInterval(
        migration.providers,
        migration.settings,
      ),
    ).toBeNull();

    expect(migration.preferenceNow().autoRefreshIntervalMinutes).toBe(
      AUTO_REFRESH_OFF,
    );
  });

  it("does nothing at all for a list that never had an interval", async () => {
    const migration = migrationOf(settingsOf([entryOf("loopback-one")]));

    expect(
      await adoptLegacyAutoRefreshInterval(
        migration.providers,
        migration.settings,
      ),
    ).toBeNull();
    expect(migration.written).toEqual([]);
  });
});

describe("the last fetch is rendered per provider", () => {
  beforeEach(() => {
    installFakeDocument();
  });
  afterEach(() => {
    removeFakeDocument();
  });

  const asFake = (element: unknown): FakeElement => element as FakeElement;
  const findByClass = (element: FakeElement, name: string): FakeElement[] => {
    const found: FakeElement[] = [];
    for (const child of element.children) {
      if (child.className.split(/\s+/).includes(name)) found.push(child);
      found.push(...findByClass(child, name));
    }
    return found;
  };
  const summaryOf = (
    providerId: string,
    overrides: Partial<ProviderRefreshSummary> = {},
  ): ProviderRefreshSummary => ({
    schemaVersion: 1,
    providerId,
    lastAttemptAt: null,
    lastOutcome: null,
    lastSuccessAt: null,
    lastFailureCode: null,
    ...overrides,
  });

  // Every value on a card is a term and its value, so a line the eye reads as
  // "Last Fetch: ..." is two elements in the DOM. This puts them back together
  // in the order they are rendered.
  const factLines = (element: FakeElement): string[] => {
    const values = findByClass(element, "provider-fact-value");
    return findByClass(element, "provider-fact-term").map(
      (term, index) =>
        `${term.textContent ?? ""}: ${values[index]?.textContent ?? ""}`,
    );
  };

  it("says when each provider was last fetched, and whether it worked", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    list.setSettings(
      settingsOf([entryOf("loopback-one"), entryOf("loopback-two")]),
    );
    const text = providerCopy("en");
    const at = Date.UTC(2026, 0, 2, 3, 4, 5);
    list.setRefreshes([
      summaryOf("loopback-one", {
        lastAttemptAt: at,
        lastOutcome: "ok",
        lastSuccessAt: at,
      }),
      summaryOf("loopback-two", {
        lastAttemptAt: at,
        lastOutcome: "failed",
        lastFailureCode: "TIMEOUT",
        lastSuccessAt: at - 60 * MINUTE,
      }),
    ]);

    const details = factLines(element);
    const when = new Date(at).toLocaleString("en");
    expect(details).toContain(`${text.lastFetch}: ${text.lastFetchOk(when)}`);
    // The failure names itself AND says how old the copy on screen really is:
    // a stale success is never presented as current, and never hidden either.
    const failed = details.find((line) => line.includes("TIMEOUT")) ?? "";
    expect(failed).toContain(text.lastFetchFailed(when, "TIMEOUT"));
    expect(failed).toContain(
      text.lastFetchLastSuccess(
        new Date(at - 60 * MINUTE).toLocaleString("en"),
      ),
    );
  });

  it("says so plainly when a provider has never been fetched from", () => {
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([entryOf("loopback-one")]));
    list.setRefreshes([]);
    const text = providerCopy("en");

    expect(factLines(element)).toContain(
      `${text.lastFetch}: ${text.lastFetchNever}`,
    );
  });

  it("offers one interval at the head of the provider list, and none on a provider", () => {
    const findById = (node: FakeElement, id: string): FakeElement | null => {
      if (node.id === id) return node;
      for (const child of node.children) {
        const found = findById(child, id);
        if (found) return found;
      }
      return null;
    };

    const picked: AutoRefreshIntervalMinutes[] = [];
    const list = createProviderListSection({
      locale: "en",
      onSave: async () => null,
      onAutoRefreshIntervalChange: (minutes) => picked.push(minutes),
    });
    const element = asFake(list.element);
    list.setSettings(settingsOf([entryOf("loopback-one")]));
    // The dialog is still there; the interval is not one of the things it
    // asks about any more — it is one setting for every provider, so it is
    // asked once, where the providers are.
    expect(findById(element, "provider-details-dialog")).not.toBeNull();
    expect(findById(element, "provider-editor-refresh")).toBeNull();

    const select = findById(element, "options-auto-refresh") as FakeElement;
    expect(select.tagName).toBe("select");
    expect(select.children.map((option) => option.value)).toEqual(
      AUTO_REFRESH_INTERVAL_MINUTES.map(String),
    );
    // Off by default: nothing fetches on a timer until somebody asks for it.
    expect(select.value).toBe(String(AUTO_REFRESH_OFF));
    expect(DEFAULT_UI_SETTINGS.autoRefreshIntervalMinutes).toBe(
      AUTO_REFRESH_OFF,
    );
    expect(select.getAttribute("aria-describedby")).toBe(
      "options-auto-refresh-help",
    );
    const help = findById(element, "options-auto-refresh-help") as FakeElement;
    expect(help.textContent).toContain(providerCopy("en").autoRefreshHelp);
    // The last-fetch record is per provider AND local, and the control that
    // governs it says so.
    expect(help.textContent).toContain(providerCopy("en").lastFetchLocal);

    select.value = "60";
    select.dispatch("change");
    expect(picked).toEqual([60]);

    // Reflected from the stored record without echoing back.
    list.setAutoRefreshInterval(360);
    expect(select.value).toBe("360");
    expect(picked).toEqual([60]);

    list.setLocale("ja");
    expect(
      (findById(element, "options-auto-refresh-help") as FakeElement)
        .textContent,
    ).toContain(providerCopy("ja").autoRefreshHelp);
    expect(select.value).toBe("360");
  });

  it("describes a never-fetched provider without inventing a time", () => {
    const text = providerCopy("ja");
    expect(describeProviderLastFetch(text, null, "ja")).toEqual({
      text: text.lastFetchNever,
      alert: false,
    });
  });
});
