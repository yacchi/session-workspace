import {
  MAX_TAG_RULES,
  type TagRule,
  type UiSettings,
} from "../domain/ui-settings";
import {
  persistSettingsChange,
  type SettingsWritePorts,
} from "./settings-change";

export const DEFAULT_TAG_RULES_MARK_KEY = "settings.defaultTagRulesAdded";

export const ROLE_STRENGTH_TAG_RULES: readonly TagRule[] = [
  { tag: "admin", listed: "always", color: "#c0392b" },
  { tag: "poweruser", listed: "always", color: "#d68910" },
  { tag: "readonly", listed: "always", color: "#1e8449" },
];

export interface DefaultTagRulesMark {
  read(): Promise<boolean>;
  write(): Promise<void>;
}

export interface DefaultTagRulesPorts {
  settings: { read(): Promise<{ settings: UiSettings; malformed: boolean }> };
  write: SettingsWritePorts;
  mark: DefaultTagRulesMark;
}

export type DefaultTagRulesOutcome =
  | { kind: "skipped" }
  | { kind: "added"; tags: readonly string[] }
  | { kind: "nothing-to-add" }
  | { kind: "not-added" };

const guarded = async <T>(run: () => Promise<T>): Promise<T | null> => {
  try {
    return await run();
  } catch {
    return null;
  }
};

export const addDefaultTagRules = async (
  ports: DefaultTagRulesPorts,
): Promise<DefaultTagRulesOutcome> => {
  try {
    const marked = await guarded(() => ports.mark.read());
    if (marked !== false) return { kind: "skipped" };

    const read = await guarded(() => ports.settings.read());
    if (read === null || read.malformed) return { kind: "not-added" };

    const existing = read.settings.tagRules;
    const missing = ROLE_STRENGTH_TAG_RULES.filter(
      (rule) => !existing.some((own) => own.tag === rule.tag),
    ).slice(0, Math.max(0, MAX_TAG_RULES - existing.length));

    if (missing.length === 0) {
      await guarded(() => ports.mark.write());
      return { kind: "nothing-to-add" };
    }

    const outcome = await persistSettingsChange(ports.write, {
      tagRules: [...existing, ...missing],
    });
    if (outcome.kind !== "saved" && outcome.kind !== "ini-failed")
      return { kind: "not-added" };

    await guarded(() => ports.mark.write());
    return { kind: "added", tags: missing.map((rule) => rule.tag) };
  } catch {
    return { kind: "not-added" };
  }
};
