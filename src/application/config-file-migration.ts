import { ORGANIZATION_PROVIDER_ID_PREFIX } from "../domain/organization-document";
import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../domain/provider-integration";
import { planProviderSessionAppend } from "../domain/provider-session-write-back";
import { readSettingsIni } from "../domain/settings-ini";
import {
  fillSettingsIni,
  writeAwsProjectsBack,
} from "../domain/settings-ini-write-back";
import type { UiSettings } from "../domain/ui-settings";
import { updatedFromBeforeConsoleDefaults } from "./console-defaults-migration";
import {
  appliedManualTextOf,
  manualConfigurationOf,
} from "./manual-provider-refresh";
import { inSettingsTurn } from "./settings-change";

export const CONFIG_FILE_MIGRATION_MARK_KEY = "settings.configFileMigrated";

export interface ConfigFileMigrationPorts {
  readIni(): Promise<string | null>;
  settings: { read(): Promise<{ settings: UiSettings; malformed: boolean }> };
  providers: {
    read(): Promise<ProviderIntegrationSettings>;
    save(settings: ProviderIntegrationSettings): Promise<void>;
  };
  activate(rawIni: string): Promise<boolean>;
  mark: { read(): Promise<boolean>; write(): Promise<void> };
}

export type ConfigFileMigrationOutcome =
  | { kind: "skipped" }
  | { kind: "nothing-to-write" }
  | { kind: "written"; count: number }
  | { kind: "not-written" };

const guarded = async <T>(run: () => Promise<T>): Promise<T | null> => {
  try {
    return await run();
  } catch {
    return null;
  }
};

const legacySession = (entry: ProviderEntry): boolean =>
  entry.kind === "s3" &&
  entry.derivedFrom === null &&
  !entry.id.startsWith(ORGANIZATION_PROVIDER_ID_PREFIX);

const migrate = async (
  ports: ConfigFileMigrationPorts,
): Promise<ConfigFileMigrationOutcome> => {
  try {
    const marked = await guarded(() => ports.mark.read());
    if (marked !== false) return { kind: "skipped" };

    const applied = appliedManualTextOf(await guarded(() => ports.readIni()));
    if (applied === null || manualConfigurationOf(applied) === null)
      return { kind: "skipped" };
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

    const parsed = manualConfigurationOf(text);
    if (
      parsed !== null &&
      readSettingsIni(parsed).awsProjects === undefined &&
      providers.providers.some(
        (entry) => entry.kind === "project" && entry.enabled,
      )
    ) {
      const write = writeAwsProjectsBack(text, true);
      if (write.ok && write.text !== null) {
        text = write.text;
        count += 1;
      }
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

    if (count === 0) {
      await guarded(() => ports.mark.write());
      return { kind: "nothing-to-write" };
    }

    const activated = await guarded(() => ports.activate(text));
    if (activated !== true) return { kind: "not-written" };
    if (list.some((entry, index) => entry !== providers.providers[index]))
      await guarded(() =>
        ports.providers.save({ ...providers, providers: list }),
      );

    await guarded(() => ports.mark.write());
    return { kind: "written", count };
  } catch {
    return { kind: "not-written" };
  }
};

export const migrateToConfigFile = async (
  previousVersion: string | undefined,
  ports: ConfigFileMigrationPorts,
): Promise<ConfigFileMigrationOutcome> =>
  updatedFromBeforeConsoleDefaults(previousVersion)
    ? inSettingsTurn(() => migrate(ports))
    : { kind: "skipped" };
