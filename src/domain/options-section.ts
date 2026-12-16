import { ORGANIZATION_SETTINGS_OPEN } from "./organization-gate";

const ALL_OPTIONS_SECTION_IDS = [
  "appearance",
  "session",
  "providers",
  "manual",
  "script",
  "assistant",
  "effective",
  "tags",
  "storage",
  "organization",
  "diagnostics",
] as const;

export type OptionsSectionId = (typeof ALL_OPTIONS_SECTION_IDS)[number];

export const OPTIONS_SECTION_IDS: readonly OptionsSectionId[] =
  ALL_OPTIONS_SECTION_IDS.filter(
    (section) => ORGANIZATION_SETTINGS_OPEN || section !== "organization",
  );

export const DEFAULT_OPTIONS_SECTION: OptionsSectionId = "providers";

export const validateOptionsSectionId = (
  value: unknown,
): value is OptionsSectionId =>
  typeof value === "string" &&
  (OPTIONS_SECTION_IDS as readonly string[]).includes(value);
