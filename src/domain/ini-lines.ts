import {
  classifySection,
  isIniKey,
  RESERVED_PROPERTY_NAMES,
  type IniSectionType,
} from "./ini";

export type IniLineKind =
  | "blank"
  | "continuation"
  | "header"
  | "bad-header"
  | "key"
  | "repeated-key"
  | "skipped";

export interface IniLine {
  kind: IniLineKind;
  text: string;
  section: { type: IniSectionType | null; name: string } | null;
  key: string | null;
  value: string | null;
  owner: number | null;
}

type IniSection = NonNullable<IniLine["section"]>;

interface CurrentSection {
  section: IniSection;
  keys: Set<string>;
}

const lineOf = (
  kind: IniLineKind,
  text: string,
  section: IniSection | null,
  key: string | null = null,
  value: string | null = null,
  owner: number | null = null,
): IniLine => ({ kind, text, section, key, value, owner });

export const scanIniLines = (raw: string): IniLine[] => {
  const source = raw.replace(/^\uFEFF/, "");
  const keysBySection = new Map<string, Set<string>>();
  const lines: IniLine[] = [];
  let open: { index: number; key: string } | null = null;
  let current: CurrentSection | null = null;

  source.split("\n").forEach((rawLine, index) => {
    const text = rawLine.endsWith("\r") ? rawLine.slice(0, -1) : rawLine;
    const trimmed = text.trim();
    const sectionNow = current?.section ?? null;

    if (trimmed === "" || trimmed.startsWith("#") || trimmed.startsWith(";")) {
      open = null;
      lines.push(lineOf("blank", text, sectionNow));
      return;
    }

    if (open !== null && /^\s/.test(text)) {
      lines.push(
        lineOf("continuation", text, sectionNow, open.key, null, open.index),
      );
      return;
    }

    open = null;

    if (trimmed.startsWith("[")) {
      const closer = trimmed.indexOf("]");
      const { type, name } =
        closer > 0
          ? classifySection(trimmed.slice(1, closer))
          : { type: null, name: "" };
      if (
        closer <= 0 ||
        (name === "" && type !== "sws-settings") ||
        RESERVED_PROPERTY_NAMES.has(name)
      ) {
        current = null;
        lines.push(lineOf("bad-header", text, null));
        return;
      }
      const section: IniSection = { type, name };
      const identity = `${type ?? "profile"}]${name}`;
      const keys = keysBySection.get(identity) ?? new Set<string>();
      keysBySection.set(identity, keys);
      current = { section, keys };
      lines.push(lineOf("header", text, section));
      return;
    }

    if (current === null) {
      lines.push(lineOf("skipped", text, null));
      return;
    }

    const separator = text.search(/[=:]/);
    const rawKey = separator > 0 ? text.slice(0, separator).trim() : "";
    if (
      separator <= 0 ||
      !isIniKey(rawKey) ||
      RESERVED_PROPERTY_NAMES.has(rawKey.toLowerCase())
    ) {
      lines.push(lineOf("skipped", text, sectionNow));
      return;
    }

    const key = rawKey.toLowerCase();
    const value = text.slice(separator + 1).trim();
    if (current.keys.has(key)) {
      lines.push(lineOf("repeated-key", text, sectionNow, key, value));
      return;
    }
    current.keys.add(key);
    open = { index, key };
    lines.push(lineOf("key", text, sectionNow, key, value));
  });

  return lines;
};

export interface IniSectionBlock {
  section: IniSection;
  header: number;
  end: number;
}

const BODY_LINE_KINDS = new Set<IniLineKind>([
  "key",
  "continuation",
  "repeated-key",
  "skipped",
]);

export const iniSectionBlocks = (
  lines: readonly IniLine[],
): IniSectionBlock[] => {
  const blocks: IniSectionBlock[] = [];
  let open: IniSectionBlock | null = null;

  lines.forEach((line, index) => {
    if (line.kind === "header") {
      if (line.section === null) return;
      open = { section: line.section, header: index, end: index };
      blocks.push(open);
      return;
    }
    if (line.kind === "bad-header") {
      open = null;
      return;
    }
    if (open !== null && BODY_LINE_KINDS.has(line.kind)) open.end = index;
  });

  return blocks;
};

export const sameIniSection = (a: IniSection, b: IniSection): boolean =>
  a.type === b.type &&
  (a.type === "sws-tag"
    ? a.name.toLowerCase() === b.name.toLowerCase()
    : a.name === b.name);
