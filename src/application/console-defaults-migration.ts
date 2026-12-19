import type { ConsoleEnhancement } from "../domain/console-enhancements";
import {
  organizationActive,
  type OrganizationRecord,
} from "../domain/organization-record";
import type { UiSettings } from "../domain/ui-settings";
import {
  persistSettingsChange,
  type SettingsWritePorts,
} from "./settings-change";

export const CONSOLE_DEFAULTS_MIGRATION_MARK_KEY =
  "settings.consoleDefaultsMigrated";

const TURNED_ON: readonly ConsoleEnhancement[] = [
  "tabGrouping",
  "japaneseMenuFit",
];

const MIGRATED_BELOW: readonly number[] = [0, 3, 0];

export interface ConsoleDefaultsMigrationPorts {
  settings: { read(): Promise<{ settings: UiSettings; malformed: boolean }> };
  write: SettingsWritePorts;
  organization(): Promise<OrganizationRecord>;
  mark: { read(): Promise<boolean>; write(): Promise<void> };
}

export type ConsoleDefaultsMigrationOutcome =
  | { kind: "skipped" }
  | { kind: "turned-on"; names: readonly ConsoleEnhancement[] }
  | { kind: "nothing-to-change" }
  | { kind: "not-changed" };

const versionParts = (version: string): number[] | null => {
  const parts = version.split(".");
  if (parts.length === 0 || parts.length > 4) return null;
  const numbers = parts.map((part) =>
    /^\d{1,9}$/.test(part) ? Number(part) : Number.NaN,
  );
  return numbers.some(Number.isNaN) ? null : numbers;
};

export const updatedFromBeforeConsoleDefaults = (
  previousVersion: string | undefined,
): boolean => {
  if (previousVersion === undefined) return false;
  const parts = versionParts(previousVersion);
  if (parts === null) return false;
  for (let index = 0; index < MIGRATED_BELOW.length; index += 1) {
    const part = parts[index] ?? 0;
    if (part !== MIGRATED_BELOW[index]) return part < MIGRATED_BELOW[index];
  }
  return false;
};

const guarded = async <T>(run: () => Promise<T>): Promise<T | null> => {
  try {
    return await run();
  } catch {
    return null;
  }
};

const setByOrganization = (
  record: OrganizationRecord,
  name: ConsoleEnhancement,
): boolean =>
  organizationActive(record) &&
  record.document?.settings?.consoleEnhancements?.[name] !== undefined;

export const migrateConsoleDefaults = async (
  previousVersion: string | undefined,
  ports: ConsoleDefaultsMigrationPorts,
): Promise<ConsoleDefaultsMigrationOutcome> => {
  try {
    if (!updatedFromBeforeConsoleDefaults(previousVersion))
      return { kind: "skipped" };
    const marked = await guarded(() => ports.mark.read());
    if (marked !== false) return { kind: "skipped" };

    const read = await guarded(() => ports.settings.read());
    if (read === null || read.malformed) return { kind: "not-changed" };
    const record = await guarded(() => ports.organization());
    if (record === null) return { kind: "not-changed" };

    const current = read.settings.consoleEnhancements;
    const names = TURNED_ON.filter(
      (name) => !current[name] && !setByOrganization(record, name),
    );
    if (names.length === 0) {
      await guarded(() => ports.mark.write());
      return { kind: "nothing-to-change" };
    }

    const outcome = await persistSettingsChange(ports.write, {
      consoleEnhancements: {
        ...current,
        ...Object.fromEntries(names.map((name) => [name, true])),
      },
    });
    if (outcome.kind !== "saved" && outcome.kind !== "ini-failed")
      return { kind: "not-changed" };

    await guarded(() => ports.mark.write());
    return { kind: "turned-on", names };
  } catch {
    return { kind: "not-changed" };
  }
};
