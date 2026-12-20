import { parseIni, type IniSection, type ParsedIni } from "./ini";
import { AWS_PROJECTS_INI_KEY } from "./settings-ini";

const SETTINGS_SECTION_TYPES: ReadonlySet<IniSection["type"]> = new Set([
  "sws-settings",
  "sws-tag",
]);

const parsedOrNull = (rawIni: string): ParsedIni | null => {
  try {
    return parseIni(rawIni, "strict", { allowNoProfiles: true });
  } catch {
    return null;
  }
};

const configurationShape = (parsed: ParsedIni): string =>
  JSON.stringify({
    profiles: parsed.profiles.map(({ name, values, subsections }) => ({
      name,
      values,
      subsections,
    })),
    sections: parsed.sections
      .filter((section) => !SETTINGS_SECTION_TYPES.has(section.type))
      .map(({ type, name, values, subsections }) => ({
        type,
        name,
        values,
        subsections,
      })),
    awsProjects: parsed.sections
      .filter((section) => section.type === "sws-settings")
      .flatMap((section) => [
        section.values[AWS_PROJECTS_INI_KEY] ?? null,
        section.subsections[AWS_PROJECTS_INI_KEY] ?? null,
      ])
      .filter((value) => value !== null),
  });

export const changesOnlySettings = (before: string, after: string): boolean => {
  const previous = parsedOrNull(before);
  const next = parsedOrNull(after);
  if (previous === null || next === null) return false;
  return configurationShape(previous) === configurationShape(next);
};

const profileNamesOf = (rawIni: string): Set<string> | null => {
  try {
    return new Set(
      parseIni(rawIni, "tolerant", { allowNoProfiles: true }).profiles.map(
        (profile) => profile.name,
      ),
    );
  } catch {
    return null;
  }
};

export const carriesProfilesOf = (
  activeIni: string,
  manualIni: string,
): boolean => {
  const active = profileNamesOf(activeIni);
  const manual = profileNamesOf(manualIni);
  if (active === null || manual === null) return false;
  return [...manual].every((name) => active.has(name));
};
