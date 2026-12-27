export const OPTIONS_SECTION_IDS = [
  "appearance",
  "providers",
  "manual",
  "tags",
  "script",
  "effective",
  "assistant",
  "storage",
  "organization",
  "diagnostics",
] as const;

export type OptionsSectionId = (typeof OPTIONS_SECTION_IDS)[number];

export const DEFAULT_OPTIONS_SECTION: OptionsSectionId = "providers";

const MERGED_OPTIONS_SECTIONS: ReadonlyMap<string, OptionsSectionId> = new Map<
  string,
  OptionsSectionId
>([["session", "appearance"]]);

export const validateOptionsSectionId = (
  value: unknown,
): value is OptionsSectionId =>
  typeof value === "string" &&
  (OPTIONS_SECTION_IDS as readonly string[]).includes(value);

export const resolveOptionsSectionId = (value: unknown): OptionsSectionId => {
  if (validateOptionsSectionId(value)) return value;
  if (typeof value !== "string") return DEFAULT_OPTIONS_SECTION;
  return MERGED_OPTIONS_SECTIONS.get(value) ?? DEFAULT_OPTIONS_SECTION;
};

const ORGANIZATION_LINK_HASH = "#organization";

export const ORGANIZATION_SECTION_LINK = `options.html${ORGANIZATION_LINK_HASH}`;

export const requestedSectionOf = (hash: string): OptionsSectionId | null =>
  hash === ORGANIZATION_LINK_HASH ? "organization" : null;
