import {
  PROVIDER_REFRESH_AUTH_BACKOFF_MS,
  PROVIDER_REFRESH_OBSERVER_WINDOW_MS,
  nextProviderRefreshAt,
  providerIdOfRefreshAlarm,
  providerRefreshAlarmName,
  providerRefreshDue,
  recordProviderRefreshAttempt,
  type ProviderRefreshState,
} from "../domain/provider-refresh";
import {
  providerEntryOf,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import type { ProviderAuthState } from "../domain/configuration-provider";
import { createProviderDiagnosticEvent } from "../domain/provider-diagnostics";
import type { ProviderDiagnosticsSink } from "../domain/provider-diagnostics";
import type { ProviderRefreshAlarms } from "../infrastructure/provider-refresh-alarms";
import type { ProviderRefreshStateRepository } from "../infrastructure/provider-refresh-state-repository";

export type ProviderRefreshTrigger =
  | "console-tab"
  | "popup"
  | "options"
  | "connect"
  | "schedule";

export interface ProviderRefreshGateway {
  settings(): Promise<ProviderIntegrationSettings | null>;
  intervalMs(): Promise<number | null>;
  authState(providerId: string): Promise<ProviderAuthState>;
  refresh(providerId: string): Promise<boolean>;
  consoleTabCount(): Promise<number>;
}

export interface ProviderRefreshCoordinatorOptions {
  gateway: ProviderRefreshGateway;
  states: ProviderRefreshStateRepository;
  alarms: ProviderRefreshAlarms;
  diagnostics?: ProviderDiagnosticsSink;
  now?: () => number;
}

export class ProviderRefreshCoordinator {
  private readonly gateway: ProviderRefreshGateway;
  private readonly states: ProviderRefreshStateRepository;
  private readonly alarms: ProviderRefreshAlarms;
  private readonly diagnostics: ProviderDiagnosticsSink | null;
  private readonly now: () => number;
  private running: Promise<void> = Promise.resolve();
  private lastObservedAt = 0;

  constructor(options: ProviderRefreshCoordinatorOptions) {
    this.gateway = options.gateway;
    this.states = options.states;
    this.alarms = options.alarms;
    this.diagnostics = options.diagnostics ?? null;
    this.now = options.now ?? Date.now;
  }

  noteDemand(
    trigger: Exclude<ProviderRefreshTrigger, "schedule" | "connect">,
  ): void {
    if (trigger === "popup" || trigger === "options")
      this.lastObservedAt = this.now();
    void this.serialize(() => this.refreshDue(trigger)).catch(() => undefined);
  }

  async handleAlarm(alarmName: string): Promise<void> {
    const providerId = providerIdOfRefreshAlarm(alarmName);
    if (providerId === null) return;
    await this.serialize(async () => {
      const settings = await this.gateway.settings();
      if (settings === null) return;
      const entry = providerEntryOf(settings, providerId);
      const intervalMs = await this.intervalMs();
      if (entry === null || intervalMs === null) {
        await this.alarms.clear(alarmName);
        return;
      }
      if (!(await this.worthRefreshing())) {
        await this.scheduleEntry(
          entry,
          (await this.states.read())[providerId],
          intervalMs,
        );
        return;
      }
      await this.refreshDue("schedule");
    });
  }

  async authorized(providerId: string): Promise<void> {
    await this.serialize(async () => {
      const settings = await this.gateway.settings();
      if (!settings) return;
      const entry = providerEntryOf(settings, providerId);
      if (entry === null || !entry.enabled) return;
      const state = (await this.states.read())[providerId] ?? null;
      await this.refreshOne(entry, state, "connect");
      await this.rearm();
    });
  }

  async applySettings(): Promise<void> {
    await this.serialize(() => this.rearm());
  }

  async recordFetch(
    providerId: string,
    ok: boolean,
    failureCode: string | null,
  ): Promise<void> {
    const at = this.now();
    const previous = (await this.states.read())[providerId] ?? null;
    const backoffUntil =
      !ok && failureCode === "AUTHORIZATION_EXPIRED"
        ? at + PROVIDER_REFRESH_AUTH_BACKOFF_MS
        : null;
    const state = recordProviderRefreshAttempt(previous, {
      at,
      ok,
      failureCode,
      backoffUntil,
    });
    await this.states.write(providerId, state);
    const entry = providerEntryOf(await this.gateway.settings(), providerId);
    if (entry !== null)
      await this.scheduleEntry(entry, state, await this.intervalMs());
  }

  private serialize(run: () => Promise<void>): Promise<void> {
    const next = this.running.then(run, run);
    this.running = next.catch(() => undefined);
    return next;
  }

  private async intervalMs(): Promise<number | null> {
    try {
      return await this.gateway.intervalMs();
    } catch {
      return null;
    }
  }

  private async worthRefreshing(): Promise<boolean> {
    if (this.now() - this.lastObservedAt < PROVIDER_REFRESH_OBSERVER_WINDOW_MS)
      return true;
    try {
      return (await this.gateway.consoleTabCount()) > 0;
    } catch {
      return false;
    }
  }

  private async refreshDue(trigger: ProviderRefreshTrigger): Promise<void> {
    const settings = await this.gateway.settings();
    if (!settings) return;
    const states = await this.states.read();
    const now = this.now();
    const intervalMs = await this.intervalMs();
    for (const entry of settings.providers) {
      if (!providerRefreshDue(entry, states[entry.id], now, intervalMs))
        continue;
      await this.refreshOne(entry, states[entry.id] ?? null, trigger);
    }
    await this.rearm();
  }

  private async refreshOne(
    entry: ProviderEntry,
    state: ProviderRefreshState | null,
    trigger: ProviderRefreshTrigger,
  ): Promise<void> {
    if (entry.kind === "s3") {
      const authState = await this.gateway.authState(entry.id);
      if (authState !== "connected") {
        await this.backOff(entry, state, authState);
        return;
      }
    }
    await this.refreshQuietly(entry.id);
    const after = (await this.states.read())[entry.id];
    if (!after || after.lastAttemptAt === (state?.lastAttemptAt ?? 0))
      await this.states
        .write(
          entry.id,
          recordProviderRefreshAttempt(after ?? state, {
            at: this.now(),
            ok: false,
            failureCode: "AUTO_REFRESH_UNREPORTED",
          }),
        )
        .catch(() => undefined);
    await this.record(entry.id, "info", "AUTO_REFRESH_RAN", {
      operation: trigger,
    });
  }

  private async refreshQuietly(providerId: string): Promise<void> {
    try {
      await this.gateway.refresh(providerId);
    } catch {
      return;
    }
  }

  private async backOff(
    entry: ProviderEntry,
    state: ProviderRefreshState | null,
    authState: ProviderAuthState,
  ): Promise<void> {
    const now = this.now();
    const backoffUntil = now + PROVIDER_REFRESH_AUTH_BACKOFF_MS;
    await this.states.write(entry.id, {
      schemaVersion: 1,
      lastAttemptAt: now,
      lastOutcome: "failed",
      lastSuccessAt: state?.lastSuccessAt ?? null,
      lastFailureCode: "AUTHORIZATION_EXPIRED",
      backoffUntil,
    });
    await this.record(entry.id, "error", "AUTO_REFRESH_SKIPPED", {
      status: authState,
    });
  }

  private async rearm(): Promise<void> {
    const settings = await this.gateway.settings();
    if (!settings) return;
    const states = await this.states.read();
    const intervalMs = await this.intervalMs();
    const wanted = new Set<string>();
    for (const entry of settings.providers) {
      const when = nextProviderRefreshAt(
        entry,
        states[entry.id],
        this.now(),
        intervalMs,
      );
      if (when === null) continue;
      wanted.add(providerRefreshAlarmName(entry.id));
      await this.alarms.create(providerRefreshAlarmName(entry.id), when);
    }
    for (const name of await this.alarms.names())
      if (!wanted.has(name)) await this.alarms.clear(name);
    await this.states.retain(settings.providers.map((entry) => entry.id));
  }

  private async scheduleEntry(
    entry: ProviderEntry,
    state: ProviderRefreshState | null | undefined,
    intervalMs: number | null,
  ): Promise<void> {
    const when = nextProviderRefreshAt(entry, state, this.now(), intervalMs);
    if (when === null) {
      await this.alarms.clear(providerRefreshAlarmName(entry.id));
      return;
    }
    await this.alarms.create(providerRefreshAlarmName(entry.id), when);
  }

  private async record(
    providerId: string,
    level: "info" | "error",
    code: string,
    detail: { operation?: string; status?: string },
  ): Promise<void> {
    try {
      await this.diagnostics?.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId,
          area: "fetch",
          level,
          code,
          detail,
        }),
      );
    } catch {
      return;
    }
  }
}
