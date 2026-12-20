import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../domain/provider-integration";
import { planProviderSessionAppend } from "../domain/provider-session-write-back";
import {
  fillAwsProjects,
  fillSettingsIni,
} from "../domain/settings-ini-write-back";
import type { UiSettings } from "../domain/ui-settings";
import { updatedFromBeforeConsoleDefaults } from "./console-defaults-migration";
import {
  appliedManualTextOf,
  manualConfigurationOf,
} from "./manual-provider-refresh";
import { inSettingsTurn } from "./settings-change";

export interface ConfigFileMigrationState {
  pending(): Promise<boolean>;
  settle(): Promise<void>;
}

export interface ConfigFileMigrationPorts {
  readIni(): Promise<string | null>;
  settings: { read(): Promise<{ settings: UiSettings; malformed: boolean }> };
  providers: {
    read(): Promise<ProviderIntegrationSettings>;
    save(settings: ProviderIntegrationSettings): Promise<void>;
  };
  activate(rawIni: string): Promise<boolean>;
  state: ConfigFileMigrationState;
}

export type ConfigFileMigrationOutcome =
  | { kind: "skipped" }
  | { kind: "nothing-to-write" }
  | { kind: "written"; count: number }
  | { kind: "not-written" }
  | { kind: "not-settled" };

const guarded = async <T>(run: () => Promise<T>): Promise<T | null> => {
  try {
    return await run();
  } catch {
    return null;
  }
};

const settled = async (
  ports: ConfigFileMigrationPorts,
  outcome: ConfigFileMigrationOutcome,
): Promise<ConfigFileMigrationOutcome> => {
  try {
    await ports.state.settle();
    return outcome;
  } catch {
    return { kind: "not-settled" };
  }
};

const legacySession = (entry: ProviderEntry): boolean =>
  entry.kind === "s3" && entry.derivedFrom === null;

const migrate = async (
  ports: ConfigFileMigrationPorts,
): Promise<ConfigFileMigrationOutcome> => {
  try {
    const pending = await guarded(() => ports.state.pending());
    if (pending !== true) return { kind: "skipped" };

    const applied = appliedManualTextOf(await ports.readIni());
    if (applied === null)
      return await settled(ports, { kind: "nothing-to-write" });
    if (manualConfigurationOf(applied) === null) return { kind: "skipped" };
    const providers = await guarded(() => ports.providers.read());
    const read = await guarded(() => ports.settings.read());
    if (providers === null || read === null) return { kind: "not-written" };

    let text = applied;
    let count = 0;
    if (!read.malformed) {
      const fill = fillSettingsIni(text, read.settings, [
        "profileOrder",
        "effectiveColumns",
      ]);
      if (fill.ok && fill.text !== null) {
        text = fill.text;
        count += fill.count;
      }
    }

    const projects = fillAwsProjects(text, providers.providers);
    if (projects.ok && projects.text !== null) {
      text = projects.text;
      count += 1;
    }

    const list = [...providers.providers];
    for (let index = 0; index < list.length; index += 1) {
      if (!legacySession(list[index])) continue;
      const plan = planProviderSessionAppend(text, list, list[index]);
      if (plan.kind !== "append") continue;
      text = plan.text;
      list[index] = plan.entry;
      count += 1;
    }

    if (count === 0) return await settled(ports, { kind: "nothing-to-write" });

    const activated = await guarded(() => ports.activate(text));
    if (activated !== true) return { kind: "not-written" };
    if (list.some((entry, index) => entry !== providers.providers[index]))
      await guarded(() =>
        ports.providers.save({ ...providers, providers: list }),
      );

    return await settled(ports, { kind: "written", count });
  } catch {
    return { kind: "not-written" };
  }
};

export const requireConfigFileMigration = async (
  previousVersion: string | undefined,
  state: { require(): Promise<void> },
): Promise<void> => {
  if (updatedFromBeforeConsoleDefaults(previousVersion))
    await guarded(() => state.require());
};

export const migrateToConfigFile = (
  ports: ConfigFileMigrationPorts,
): Promise<ConfigFileMigrationOutcome> => inSettingsTurn(() => migrate(ports));
