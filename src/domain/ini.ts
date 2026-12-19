import type { Diagnostic } from "./diagnostics";
import { diagnostic } from "./diagnostics";
export type IniSubsections = Readonly<
  Record<string, Readonly<Record<string, string>>>
>;

export interface IniProfile {
  name: string;
  values: Readonly<Record<string, string>>;
  subsections: IniSubsections;
  order: number;
  line: number;
}
export const NAMESPACED_SECTION_TYPES = [
  "sso-session",
  "services",
  "sws-tag",
] as const;
export const NAMELESS_SECTION_TYPES = ["sws-settings"] as const;
export type IniSectionType =
  | (typeof NAMESPACED_SECTION_TYPES)[number]
  | (typeof NAMELESS_SECTION_TYPES)[number];
export interface IniSection {
  type: IniSectionType;
  name: string;
  values: Readonly<Record<string, string>>;
  subsections: IniSubsections;
  order: number;
  line: number;
}
export interface ParsedIni {
  profiles: readonly IniProfile[];
  sections: readonly IniSection[];
  diagnostics: readonly Diagnostic[];
}
export type IniParseMode = "strict" | "tolerant";
export const MAX_PARSE_DIAGNOSTICS = 25;
export class IniParseError extends Error {
  readonly diagnostics: readonly Diagnostic[];
  constructor(message: string, diagnostics: readonly Diagnostic[]) {
    super(message);
    this.name = "IniParseError";
    this.diagnostics = diagnostics;
  }
}
const keyPattern = new RegExp("^[^=:;#\\r\\n]+$");
export const isIniKey = (key: string): boolean => keyPattern.test(key);
export const RESERVED_PROPERTY_NAMES: ReadonlySet<string> = new Set([
  "__proto__",
  "prototype",
  "constructor",
]);
export const isEmittableIniName = (name: string): boolean =>
  name.length > 0 &&
  name === name.trim() &&
  !/[\]\r\n#;]/.test(name) &&
  !RESERVED_PROPERTY_NAMES.has(name);
export const isEmittableIniValue = (value: string): boolean =>
  !/[\r\n]/.test(value) && value === value.trim();
const scalar = (raw: string): string => raw.trim();
export const normalizeProfileName = (name: string): string => {
  const trimmed = name.trim();
  return /^profile\s+/.test(trimmed)
    ? trimmed.replace(/^profile\s+/, "").trim()
    : trimmed;
};
export const classifySection = (
  raw: string,
): { type: IniSectionType | null; name: string } => {
  const trimmed = raw.trim();
  if (trimmed === "sws-settings") return { type: "sws-settings", name: "" };
  for (const type of NAMESPACED_SECTION_TYPES) {
    const prefix = new RegExp("^" + type + "\\s+");
    if (prefix.test(trimmed))
      return { type, name: trimmed.replace(prefix, "").trim() };
  }
  return { type: null, name: normalizeProfileName(trimmed) };
};
export interface IniParseOptions {
  allowNoProfiles?: boolean;
}
export function parseIni(
  input: string,
  mode: IniParseMode = "strict",
  options: IniParseOptions = {},
): ParsedIni {
  const tolerant = mode === "tolerant";
  const text = input.replace(/^\uFEFF/, "");
  const profiles: IniProfile[] = [];
  const sections: IniSection[] = [];
  const diagnostics: Diagnostic[] = [];
  type Pending = {
    type: IniSectionType | null;
    name: string;
    values: Map<string, string>;
    subsections: Map<string, Map<string, string>>;
    order: number;
    line: number;
  };
  const pendingByKey = new Map<string, Pending>();
  const ordered: Pending[] = [];
  let profileCount = 0;
  let sectionCount = 0;
  let current: Pending | null = null;
  let skipping = false;
  const recover = (
    line: number,
    message: string,
    profile?: string,
    key?: string,
  ): void => {
    if (diagnostics.length < MAX_PARSE_DIAGNOSTICS)
      diagnostics.push(
        diagnostic(
          "CONFIG_PARSE_RECOVERED",
          message,
          profile,
          key,
          tolerant ? "warning" : "error",
          line,
        ),
      );
  };
  let continuing: { key: string; section: Pending } | null = null;

  text.split("\n").forEach((rawLine, index) => {
    const lineNumber = index + 1;
    const line = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || trimmed.startsWith(";")) {
      continuing = null;
      return;
    }
    if (continuing && /^\s/.test(line)) {
      const held = continuing;
      const equals = trimmed.search(/[=:]/);
      const nested = held.section.subsections.get(held.key);
      if (nested !== undefined && equals > 0) {
        const nestedKey = trimmed.slice(0, equals).trim().toLowerCase();
        if (
          keyPattern.test(nestedKey) &&
          !RESERVED_PROPERTY_NAMES.has(nestedKey)
        )
          nested.set(nestedKey, scalar(trimmed.slice(equals + 1)));
        else
          recover(lineNumber, "Skipped a malformed line.", held.section.name);
        return;
      }
      held.section.values.set(
        held.key,
        (held.section.values.get(held.key) ?? "") + "\n" + trimmed,
      );
      return;
    }
    continuing = null;
    if (trimmed.startsWith("[")) {
      const closer = trimmed.indexOf("]");
      const { type, name } =
        closer > 0
          ? classifySection(trimmed.slice(1, closer))
          : { type: null, name: "" };
      const nameless =
        type !== null &&
        (NAMELESS_SECTION_TYPES as readonly string[]).includes(type);
      if (
        closer <= 0 ||
        (!name && !nameless) ||
        RESERVED_PROPERTY_NAMES.has(name)
      ) {
        recover(
          lineNumber,
          "Skipped a malformed section header and its contents.",
        );
        current = null;
        skipping = true;
        return;
      }
      skipping = false;
      const key = (type ?? "profile") + "]" + name;
      const existing = pendingByKey.get(key);
      if (existing) {
        recover(
          lineNumber,
          "Duplicate section merged into the first occurrence.",
          name,
        );
        current = existing;
        return;
      }
      const pending: Pending = {
        type,
        name,
        values: new Map(),
        subsections: new Map(),
        order: type ? sectionCount : profileCount,
        line: lineNumber,
      };
      if (type) sectionCount += 1;
      else profileCount += 1;
      pendingByKey.set(key, pending);
      ordered.push(pending);
      current = pending;
      return;
    }
    if (!current) {
      if (!skipping) {
        recover(lineNumber, "Skipped content before the first section header.");
        skipping = true;
      }
      return;
    }
    const section = current as Pending;
    const separator = line.search(/[=:]/);
    const rawKey = separator > 0 ? line.slice(0, separator).trim() : "";
    const key = rawKey.toLowerCase();
    if (
      separator <= 0 ||
      !keyPattern.test(rawKey) ||
      RESERVED_PROPERTY_NAMES.has(key)
    ) {
      recover(lineNumber, "Skipped a malformed line.", section.name);
      return;
    }
    if (section.values.has(key) || section.subsections.has(key)) {
      recover(
        lineNumber,
        "Duplicate key kept the first value.",
        section.name,
        key,
      );
      return;
    }
    const value = scalar(line.slice(separator + 1));
    if (value === "") section.subsections.set(key, new Map());
    else section.values.set(key, value);
    continuing = { key, section };
  });
  for (const pending of ordered) {
    for (const [key, nested] of pending.subsections)
      if (nested.size === 0) {
        pending.subsections.delete(key);
        pending.values.set(key, "");
      }
    const common = {
      name: pending.name,
      values: Object.fromEntries(pending.values),
      subsections: Object.fromEntries(
        [...pending.subsections].map(([key, nested]) => [
          key,
          Object.fromEntries(nested),
        ]),
      ),
      order: pending.order,
      line: pending.line,
    };
    if (pending.type) sections.push({ ...common, type: pending.type });
    else profiles.push(common);
  }
  if (
    profiles.length === 0 &&
    !(options.allowNoProfiles && sections.length > 0)
  )
    throw new IniParseError("No profiles", [
      diagnostic(
        "CONFIG_PARSE_FAILED",
        "No configuration profiles were found.",
      ),
      ...diagnostics,
    ]);
  return { profiles, sections, diagnostics };
}
const formatIniValue = (value: string): string => value;
const formatIniSection = (
  header: string,
  values: Readonly<Record<string, string>>,
  subsections: IniSubsections = {},
): string =>
  [
    "[" + header + "]",
    ...Object.entries(values).map(
      ([key, value]) => key + " = " + formatIniValue(value),
    ),
    ...Object.entries(subsections).map(([key, nested]) =>
      [
        key + " =",
        ...Object.entries(nested).map(
          ([nestedKey, value]) =>
            "    " + nestedKey + " = " + formatIniValue(value),
        ),
      ].join("\n"),
    ),
  ].join("\n") + "\n";
export const formatIni = (
  parsed: Pick<ParsedIni, "profiles" | "sections">,
): string =>
  [
    ...parsed.profiles.map((profile) =>
      formatIniSection(
        profile.name === "default" ? "default" : "profile " + profile.name,
        profile.values,
        profile.subsections,
      ),
    ),
    ...parsed.sections.map((section) =>
      formatIniSection(
        section.name === "" ? section.type : section.type + " " + section.name,
        section.values,
        section.subsections,
      ),
    ),
  ].join("\n");
