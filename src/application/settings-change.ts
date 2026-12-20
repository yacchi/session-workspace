import type { UiSettings } from "../domain/ui-settings";
import { writeSettingsBack } from "../domain/settings-ini-write-back";
import { appliedManualTextOf } from "./manual-provider-refresh";
import {
  persistUiSettingsPatch,
  type UiSettingsStore,
} from "./ui-settings-writer";

export interface SettingsWritePorts {
  store: UiSettingsStore;
  appliedIni: () => Promise<string | null>;
  activate: (rawIni: string) => Promise<boolean>;
}

export type SettingsChangeOutcome =
  | { kind: "saved"; settings: UiSettings; written: readonly string[] }
  | { kind: "refused"; section: string; settings: UiSettings }
  | { kind: "ini-failed"; section: string; settings: UiSettings }
  | { kind: "not-saved" };

let queue: Promise<unknown> = Promise.resolve();

const guarded = async <T>(run: () => Promise<T>): Promise<T | null> => {
  try {
    return await run();
  } catch {
    return null;
  }
};

const change = async (
  ports: SettingsWritePorts,
  patch: Partial<UiSettings>,
): Promise<SettingsChangeOutcome> => {
  try {
    const read = await guarded(() => ports.store.read());
    if (read === null) return { kind: "not-saved" };
    const current = read.settings;
    const next: UiSettings = { ...current, ...patch };

    const raw = await guarded(() => ports.appliedIni());
    const applied = appliedManualTextOf(raw);
    const writeBack =
      applied === null ? null : writeSettingsBack(applied, current, next);
    if (writeBack !== null && !writeBack.ok)
      return { kind: "refused", section: writeBack.section, settings: current };

    const saved = await persistUiSettingsPatch(ports.store, patch);
    if (!saved) return { kind: "not-saved" };

    if (writeBack === null || !writeBack.ok || writeBack.text === null)
      return { kind: "saved", settings: next, written: [] };
    const text = writeBack.text;
    const activated = await guarded(() => ports.activate(text));
    if (activated !== true)
      return {
        kind: "ini-failed",
        section: writeBack.sections[0],
        settings: next,
      };
    return { kind: "saved", settings: next, written: writeBack.sections };
  } catch {
    return { kind: "not-saved" };
  }
};

export const inSettingsTurn = <T>(run: () => Promise<T>): Promise<T> => {
  const turn = queue.then(run);
  queue = turn.then(
    () => undefined,
    () => undefined,
  );
  return turn;
};

export const persistSettingsChange = (
  ports: SettingsWritePorts,
  patch: Partial<UiSettings>,
): Promise<SettingsChangeOutcome> => inSettingsTurn(() => change(ports, patch));
