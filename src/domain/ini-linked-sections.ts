import type { ParsedIni } from "./ini";
import type { IniLine } from "./ini-lines";
import type { ProviderEntry } from "./provider-integration";
import { readSettingsIni } from "./settings-ini";
import type { TagRule } from "./ui-settings";

export interface IniLinkedSet {
  ssoSessions: ReadonlySet<string>;
  tags: ReadonlySet<string>;
  settings: boolean;
}

export const NO_LINKED_SECTIONS: IniLinkedSet = {
  ssoSessions: new Set<string>(),
  tags: new Set<string>(),
  settings: false,
};

export interface IniLinkedSetInput {
  applied: ParsedIni | null;
  providers: readonly ProviderEntry[];
  tagRules: readonly TagRule[];
}

export const iniLinkedSetOf = ({
  applied,
  providers,
  tagRules,
}: IniLinkedSetInput): IniLinkedSet => {
  if (applied === null) return NO_LINKED_SECTIONS;
  const derivedNames = new Set<string>();
  for (const entry of providers) {
    if (entry.kind === "s3" && entry.derivedFrom !== null)
      derivedNames.add(entry.derivedFrom);
  }
  const ssoSessions = new Set<string>();
  for (const section of applied.sections) {
    if (section.type === "sso-session" && derivedNames.has(section.name))
      ssoSessions.add(section.name);
  }
  const read = readSettingsIni(applied);
  const { linked } = read;
  const ruleTags = new Set(tagRules.map((rule) => rule.tag.toLowerCase()));
  return {
    ssoSessions,
    tags: new Set(linked.tags.filter((tag) => ruleTags.has(tag))),
    settings:
      linked.settings.length > 0 ||
      linked.consoleEnhancements.length > 0 ||
      read.awsProjects !== undefined,
  };
};

export const isLinkedSection = (
  linked: IniLinkedSet,
  section: NonNullable<IniLine["section"]>,
): boolean => {
  switch (section.type) {
    case "sso-session":
      return linked.ssoSessions.has(section.name);
    case "sws-tag":
      return linked.tags.has(section.name.toLowerCase());
    case "sws-settings":
      return linked.settings;
    case "services":
    case null:
      return false;
  }
};
