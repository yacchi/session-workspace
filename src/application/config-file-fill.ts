import type { UiSettings } from "../domain/ui-settings";
import type { ProviderEntry } from "../domain/provider-integration";
import {
  fillAwsProjects,
  fillSettingsIni,
} from "../domain/settings-ini-write-back";
import { planProviderSessionAppend } from "../domain/provider-session-write-back";
import {
  appliedManualTextOf,
  manualConfigurationOf,
} from "./manual-provider-refresh";

export interface ConfigFileFillMark {
  read(): Promise<boolean>;
  write(): Promise<void>;
}

export interface ConfigFileFillPorts {
  readIni: () => Promise<string | null>;
  readSettings: () => Promise<UiSettings>;
  providers: () => readonly ProviderEntry[] | null;
  activate: (rawIni: string) => Promise<boolean>;
  filled: ConfigFileFillMark;
}

export type ConfigFileFillOutcome =
  | { kind: "skipped" }
  | { kind: "filled"; count: number }
  | { kind: "refused"; section: string }
  | { kind: "failed" };

const guarded = async <T>(run: () => Promise<T>): Promise<T | null> => {
  try {
    return await run();
  } catch {
    return null;
  }
};

export const fillConfigFile = async (
  ports: ConfigFileFillPorts,
): Promise<ConfigFileFillOutcome> => {
  try {
    const filled = await guarded(() => ports.filled.read());
    if (filled !== false) return { kind: "skipped" };

    const applied = appliedManualTextOf(await guarded(() => ports.readIni()));
    if (applied === null || manualConfigurationOf(applied) === null)
      return { kind: "skipped" };

    const providers = ports.providers();
    const settings = await guarded(() => ports.readSettings());
    if (providers === null || settings === null) return { kind: "skipped" };

    const fill = fillSettingsIni(applied, settings);
    if (!fill.ok) return { kind: "refused", section: fill.section };

    let text = fill.text ?? applied;
    let count = fill.count;
    const projects = fillAwsProjects(text, providers);
    if (!projects.ok) return { kind: "refused", section: projects.section };
    if (projects.text !== null) {
      text = projects.text;
      count += 1;
    }
    const list = [...providers];
    for (let i = 0; i < list.length; i++) {
      const plan = planProviderSessionAppend(text, list, list[i]);
      if (plan.kind !== "append") continue;
      text = plan.text;
      list[i] = plan.entry;
      count += 1;
    }

    if (count === 0) {
      await guarded(() => ports.filled.write());
      return { kind: "filled", count: 0 };
    }

    const activated = await guarded(() => ports.activate(text));
    if (activated !== true) return { kind: "failed" };

    await guarded(() => ports.filled.write());
    return { kind: "filled", count };
  } catch {
    return { kind: "skipped" };
  }
};
