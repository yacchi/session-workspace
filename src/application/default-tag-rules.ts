import {
  defaultMatchOf,
  ROLE_STRENGTH_TAG_RULES,
  withDefaultMatch,
} from "../domain/default-tag-rules";
import { MAX_TAG_RULES, type UiSettings } from "../domain/ui-settings";
import { writeSettingsBack } from "../domain/settings-ini-write-back";
import { appliedManualTextOf } from "./manual-provider-refresh";
import {
  inSettingsTurn,
  persistSettingsChange,
  type SettingsWritePorts,
} from "./settings-change";

export const DEFAULT_TAG_RULES_MARK_KEY = "settings.defaultTagRulesAdded";

export interface DefaultTagRulesMark {
  read(): Promise<boolean>;
  write(): Promise<void>;
}

export interface DefaultTagRulesPorts {
  settings: { read(): Promise<{ settings: UiSettings; malformed: boolean }> };
  write: SettingsWritePorts;
  mark: DefaultTagRulesMark;
  scriptEdited(): Promise<boolean>;
}

export const DEFAULT_TAG_MATCHES_MARK_KEY = "settings.defaultTagMatchesAdded";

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
    const scriptEdited = await guarded(() => ports.scriptEdited());
    if (scriptEdited === null) return { kind: "not-added" };
    const missing = ROLE_STRENGTH_TAG_RULES.filter(
      (rule) => !existing.some((own) => own.tag === rule.tag),
    )
      .slice(0, Math.max(0, MAX_TAG_RULES - existing.length))
      .map(({ match, ...rule }) => (scriptEdited ? rule : { ...rule, match }));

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

const writeMatchesToIni = ({ write }: DefaultTagRulesPorts): Promise<boolean> =>
  inSettingsTurn(async () => {
    const { settings } = await write.store.read();
    const applied = appliedManualTextOf(await write.appliedIni());
    if (applied === null) return true;
    const before = {
      ...settings,
      tagRules: settings.tagRules.map((rule) => {
        if (rule.match !== defaultMatchOf(rule.tag)) return rule;
        const bare = { ...rule };
        delete bare.match;
        return bare;
      }),
    };
    const back = writeSettingsBack(applied, before, settings);
    if (!back.ok) return false;
    return back.text === null || (await write.activate(back.text));
  });

export const addDefaultTagMatches = async (
  ports: DefaultTagRulesPorts,
): Promise<DefaultTagRulesOutcome> => {
  const marked = await guarded(() => ports.mark.read());
  const scriptEdited = await guarded(() => ports.scriptEdited());
  if (marked !== false || scriptEdited !== false) return { kind: "skipped" };
  const read = await guarded(() => ports.settings.read());
  if (read === null || read.malformed) return { kind: "not-added" };
  const existing = read.settings.tagRules;
  const next = existing.map(withDefaultMatch);
  const tags = next
    .filter((rule, index) => rule !== existing[index])
    .map((rule) => rule.tag);
  if (tags.length > 0) {
    const outcome = await guarded(() =>
      persistSettingsChange(ports.write, { tagRules: next }),
    );
    if (outcome?.kind !== "saved") return { kind: "not-added" };
  } else if ((await guarded(() => writeMatchesToIni(ports))) !== true) {
    return { kind: "not-added" };
  }
  await guarded(() => ports.mark.write());
  return tags.length > 0 ? { kind: "added", tags } : { kind: "nothing-to-add" };
};
