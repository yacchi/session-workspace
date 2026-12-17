import type { IniLine } from "../domain/ini-lines";
import {
  iniLinkedSetOf,
  isLinkedSection,
  NO_LINKED_SECTIONS,
  type IniLinkedSet,
} from "../domain/ini-linked-sections";
import type { ProviderEntry } from "../domain/provider-integration";
import type { TagRule } from "../domain/ui-settings";
import {
  appliedManualTextOf,
  manualConfigurationOf,
} from "./manual-provider-refresh";

export interface IniLinksPorts {
  readIni: () => Promise<string | null>;
  providers: () => readonly ProviderEntry[];
  tagRules: () => Promise<readonly TagRule[]>;
  changed: () => void;
}

export interface IniLinks {
  isLinked: (section: NonNullable<IniLine["section"]>) => boolean;
  refresh: () => Promise<void>;
}

export const createIniLinks = (ports: IniLinksPorts): IniLinks => {
  let current: IniLinkedSet = NO_LINKED_SECTIONS;
  let turn = 0;
  const isLinked = (section: NonNullable<IniLine["section"]>): boolean =>
    isLinkedSection(current, section);
  const refresh = async (): Promise<void> => {
    const mine = ++turn;
    let next: IniLinkedSet;
    try {
      const raw = await ports.readIni();
      const tagRules = await ports.tagRules();
      const providers = ports.providers();
      const text = appliedManualTextOf(raw);
      const applied = text === null ? null : manualConfigurationOf(text);
      next = iniLinkedSetOf({ applied, providers, tagRules });
    } catch {
      next = NO_LINKED_SECTIONS;
    }
    if (mine !== turn) return;
    current = next;
    ports.changed();
  };
  return { isLinked, refresh };
};
