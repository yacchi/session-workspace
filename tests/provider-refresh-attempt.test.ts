import { describe, expect, it } from "vitest";

import { ProviderRefreshCoordinator } from "../src/application/provider-refresh-coordinator";
import type {
  ProviderRefreshState,
  ProviderRefreshStates,
} from "../src/domain/provider-refresh";
import type { ProviderIntegrationSettings } from "../src/domain/provider-integration";
import type { ProviderRefreshStateRepository } from "../src/infrastructure/provider-refresh-state-repository";

// "I switched tabs for a few minutes and opening the popup fetched again."
//
// `providerRefreshDue` reads a provider with NO last-attempt record as overdue
// by definition, which is right for one that has genuinely never been fetched.
// But a refresh that refused early enough never recorded an attempt at all, so
// the provider stayed permanently overdue and every popup open fetched again —
// the interval was honoured by successes and ignored by failures.

const settings: ProviderIntegrationSettings = {
  schemaVersion: 1,
  providers: [
    {
      id: "alpha",
      name: "alpha",
      kind: "loopback",
      enabled: true,
      sources: ["loopback"],
      endpoint: "http://127.0.0.1:8765/config",
    },
  ],
} as unknown as ProviderIntegrationSettings;

class FakeStates implements ProviderRefreshStateRepository {
  states: ProviderRefreshStates = {};
  writes = 0;
  async read(): Promise<ProviderRefreshStates> {
    return this.states;
  }
  async write(providerId: string, state: ProviderRefreshState): Promise<void> {
    this.writes += 1;
    this.states = { ...this.states, [providerId]: state };
  }
  async retain(): Promise<void> {}
}

const build = (options: {
  refresh: () => Promise<boolean>;
  now: () => number;
}) => {
  const states = new FakeStates();
  const refreshes: string[] = [];
  const coordinator = new ProviderRefreshCoordinator({
    gateway: {
      settings: async () => settings,
      intervalMs: async () => 15 * 60 * 1000,
      authState: async () => "connected",
      refresh: async (providerId) => {
        refreshes.push(providerId);
        return options.refresh();
      },
      consoleTabCount: async () => 1,
    },
    states,
    alarms: {
      create: async () => undefined,
      clear: async () => true,
      names: async () => [],
    },
    now: options.now,
  });
  return { coordinator, states, refreshes };
};

const settle = async (): Promise<void> => {
  for (let tick = 0; tick < 12; tick += 1) await Promise.resolve();
  await new Promise((done) => setTimeout(done, 0));
};

describe("An automatic refresh honours its interval whatever came of it", () => {
  it("does not refetch on the next demand when the refresh reported nothing", async () => {
    let now = 1_700_000_000_000;
    // A refresh that refuses early records no attempt of its own — the exact
    // shape of the bug.
    const { coordinator, states, refreshes } = build({
      refresh: async () => false,
      now: () => now,
    });

    coordinator.noteDemand("popup");
    await settle();
    expect(refreshes).toEqual(["alpha"]);
    // The attempt is on the record even though the refresh reported nothing.
    expect(states.states.alpha?.lastAttemptAt).toBe(now);

    // A few minutes later, and a few more: the interval is fifteen.
    now += 4 * 60 * 1000;
    coordinator.noteDemand("popup");
    await settle();
    now += 4 * 60 * 1000;
    coordinator.noteDemand("popup");
    await settle();

    expect(refreshes).toEqual(["alpha"]);
  });

  it("still refreshes once the interval really has elapsed", async () => {
    let now = 1_700_000_000_000;
    const { coordinator, refreshes } = build({
      refresh: async () => false,
      now: () => now,
    });

    coordinator.noteDemand("popup");
    await settle();
    now += 16 * 60 * 1000;
    coordinator.noteDemand("popup");
    await settle();

    expect(refreshes).toEqual(["alpha", "alpha"]);
  });

  // The refresh implementation records its own outcome. This must not write a
  // second, competing record over the top of it.
  it("leaves a refresh that recorded its own attempt alone", async () => {
    const now = 1_700_000_000_000;
    const states = new FakeStates();
    const coordinator = new ProviderRefreshCoordinator({
      gateway: {
        settings: async () => settings,
        intervalMs: async () => 15 * 60 * 1000,
        authState: async () => "connected",
        refresh: async (providerId) => {
          await states.write(providerId, {
            schemaVersion: 1,
            lastAttemptAt: now,
            lastOutcome: "ok",
            lastSuccessAt: now,
            lastFailureCode: null,
            backoffUntil: null,
          });
          return true;
        },
        consoleTabCount: async () => 1,
      },
      states,
      alarms: {
        create: async () => undefined,
        clear: async () => true,
        names: async () => [],
      },
      now: () => now,
    });

    coordinator.noteDemand("popup");
    await settle();

    expect(states.writes).toBe(1);
    expect(states.states.alpha?.lastOutcome).toBe("ok");
  });
});
