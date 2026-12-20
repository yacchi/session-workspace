import { isEmittableIniName, type IniSectionType } from "./ini";
import {
  iniSectionBlocks,
  sameIniSection,
  scanIniLines,
  type IniLine,
} from "./ini-lines";

export type SsoSessionEditFailure =
  | "session-missing"
  | "session-repeated"
  | "name-unusable"
  | "name-taken"
  | "layout-unsupported";

export interface SsoSessionEdit {
  set: Readonly<Record<string, string>>;
  unset: readonly string[];
  rename: string | null;
}

export type SsoSessionEditResult =
  | { ok: true; text: string }
  | { ok: false; reason: SsoSessionEditFailure };

export interface IniSectionTarget {
  type: IniSectionType;
  name: string;
}

export type IniSectionEditFailure =
  | "section-missing"
  | "section-repeated"
  | "layout-unsupported";

export interface IniSectionEdit {
  set: Readonly<Record<string, string>>;
  unset: readonly string[];
}

export type IniSectionEditResult =
  | { ok: true; text: string }
  | { ok: false; reason: IniSectionEditFailure };

interface Row {
  text: string;
  after: string[];
  eol: string;
}

const inSection = (
  section: IniLine["section"],
  target: IniSectionTarget,
): boolean => section !== null && sameIniSection(section, target);

const keyAsWritten = (text: string): string =>
  text.slice(0, text.search(/[=:]/)).trim();

const fail = (reason: SsoSessionEditFailure): SsoSessionEditResult => ({
  ok: false,
  reason,
});

const sectionFail = (reason: IniSectionEditFailure): IniSectionEditResult => ({
  ok: false,
  reason,
});

const locate = (
  lines: readonly IniLine[],
  target: IniSectionTarget,
): number | "section-missing" | "section-repeated" => {
  const headers = lines
    .map((line, index) => ({ line, index }))
    .filter(
      ({ line }) => line.kind === "header" && inSection(line.section, target),
    );
  if (headers.length === 0) return "section-missing";
  if (headers.length > 1) return "section-repeated";
  return headers[0].index;
};

const rowsOf = (raw: string, lines: readonly IniLine[]): Row[] => {
  const bom = raw.startsWith("﻿") ? "﻿" : "";
  const elements = raw.slice(bom.length).split("\n");
  return lines.map((line, i) => ({
    text: line.text,
    after: [] as string[],
    eol:
      elements[i].slice(line.text.length) +
      (i < elements.length - 1 ? "\n" : ""),
  }));
};

const textOf = (raw: string, rows: Row[], removed: Set<number>): string => {
  const bom = raw.startsWith("﻿") ? "﻿" : "";
  const nl = raw.includes("\r\n") ? "\r\n" : "\n";
  const last = rows.length - 1;
  if (removed.has(last)) {
    let keep = last;
    while (keep >= 0 && removed.has(keep)) keep--;
    if (keep >= 0) rows[keep].eol = "";
  }

  return (
    bom +
    rows
      .map((row, i) =>
        removed.has(i)
          ? ""
          : row.text + row.after.map((line) => nl + line).join("") + row.eol,
      )
      .join("")
  );
};

const editRows = (
  lines: readonly IniLine[],
  header: number,
  target: IniSectionTarget,
  edit: IniSectionEdit,
  rows: Row[],
  removed: Set<number>,
): "layout-unsupported" | null => {
  const body = lines
    .map((_, index) => index)
    .filter((i) => i !== header && inSection(lines[i].section, target));
  const blockEnd = (i: number): number => {
    let j = i;
    while (j + 1 < lines.length && lines[j + 1].owner === i) j++;
    return j;
  };

  const unset = new Set(edit.unset);
  if (
    body.some((i) => {
      const { kind, key } = lines[i];
      return kind === "repeated-key" && key !== null && unset.has(key);
    })
  )
    return "layout-unsupported";

  const keyLine = new Map<string, number>();
  for (const i of body) {
    const { kind, key } = lines[i];
    if (kind === "key" && key !== null) keyLine.set(key, i);
  }
  const unsetRows: number[] = [];
  for (const k of edit.unset) {
    const i = keyLine.get(k);
    if (i === undefined) continue;
    for (let j = i; j <= blockEnd(i); j++) unsetRows.push(j);
  }
  const added = Object.keys(edit.set).filter((k) => !keyLine.has(k));
  let anchorKey: number | null = null;
  for (const i of body) {
    const { kind, key } = lines[i];
    if (kind === "key" && key !== null && !unset.has(key)) anchorKey = i;
  }

  if (added.length > 0 && anchorKey === null) {
    const gone = new Set(unsetRows);
    let first = header + 1;
    while (first < lines.length && gone.has(first)) first++;
    if (
      first < lines.length &&
      lines[first].kind !== "blank" &&
      /^\s/.test(lines[first].text)
    )
      return "layout-unsupported";
  }

  for (const j of unsetRows) removed.add(j);

  for (const [k, v] of Object.entries(edit.set)) {
    const i = keyLine.get(k);
    if (i === undefined) continue;
    const end = blockEnd(i);
    rows[i].text = keyAsWritten(lines[i].text) + " = " + v;
    rows[i].eol = rows[end].eol;
    for (let j = i + 1; j <= end; j++) removed.add(j);
  }

  if (added.length > 0) {
    let anchor = header;
    if (anchorKey !== null) {
      const anchorName = lines[anchorKey].key;
      anchor =
        anchorName !== null && Object.hasOwn(edit.set, anchorName)
          ? anchorKey
          : blockEnd(anchorKey);
    }
    rows[anchor].after = added.map((k) => k + " = " + edit.set[k]);
  }

  return null;
};

export const editIniSection = (
  raw: string,
  target: IniSectionTarget,
  edit: IniSectionEdit,
): IniSectionEditResult => {
  const lines = scanIniLines(raw);
  const header = locate(lines, target);
  if (typeof header !== "number") return sectionFail(header);
  const rows = rowsOf(raw, lines);
  const removed = new Set<number>();
  const failure = editRows(lines, header, target, edit, rows, removed);
  if (failure !== null) return sectionFail(failure);
  return { ok: true, text: textOf(raw, rows, removed) };
};

export const editSsoSession = (
  raw: string,
  sessionName: string,
  edit: SsoSessionEdit,
): SsoSessionEditResult => {
  const lines = scanIniLines(raw);
  const target: IniSectionTarget = { type: "sso-session", name: sessionName };

  const h = locate(lines, target);
  if (h === "section-missing") return fail("session-missing");
  if (h === "section-repeated") return fail("session-repeated");

  const rename = edit.rename === sessionName ? null : edit.rename;
  if (rename !== null) {
    if (!isEmittableIniName(rename)) return fail("name-unusable");
    if (
      lines.some(
        (line) =>
          line.kind === "header" &&
          inSection(line.section, { type: "sso-session", name: rename }),
      )
    )
      return fail("name-taken");
  }

  const rows = rowsOf(raw, lines);
  const removed = new Set<number>();
  const failure = editRows(lines, h, target, edit, rows, removed);
  if (failure !== null) return fail(failure);

  if (rename !== null) {
    const t = lines[h].text;
    rows[h].text =
      t.slice(0, t.indexOf("[") + 1) +
      "sso-session " +
      rename +
      t.slice(t.indexOf("]"));
    const owners = new Set(lines.map((line) => line.owner));
    lines.forEach((line, i) => {
      if (
        line.kind === "key" &&
        line.section !== null &&
        line.section.type === null &&
        line.key === "sso_session" &&
        line.value === sessionName &&
        !owners.has(i)
      )
        rows[i].text = keyAsWritten(line.text) + " = " + rename;
    });
  }

  return { ok: true, text: textOf(raw, rows, removed) };
};

export const replaceSsoSessionKey = (
  raw: string,
  sessionName: string,
  key: string,
  replacements: Readonly<Record<string, string>>,
): SsoSessionEditResult => {
  const lines = scanIniLines(raw);
  const target: IniSectionTarget = { type: "sso-session", name: sessionName };
  const header = locate(lines, target);
  if (header === "section-missing") return fail("session-missing");
  if (header === "section-repeated") return fail("session-repeated");
  const body = lines
    .map((_, index) => index)
    .filter((i) => i !== header && inSection(lines[i].section, target));
  const taken = new Set(Object.keys(replacements));
  const at = body.filter(
    (i) => lines[i].kind === "key" && lines[i].key === key,
  );
  if (
    at.length !== 1 ||
    body.some((i) => {
      const { kind, key: name } = lines[i];
      return (
        name !== null &&
        (kind === "key" || kind === "repeated-key") &&
        (name === key || taken.has(name)) &&
        i !== at[0]
      );
    })
  )
    return fail("layout-unsupported");
  const index = at[0];
  let end = index;
  while (end + 1 < lines.length && lines[end + 1].owner === index) end++;
  const rows = rowsOf(raw, lines);
  const removed = new Set<number>();
  const written = Object.entries(replacements).map(
    ([name, value]) => name + " = " + value,
  );
  rows[index].text = written[0] as string;
  rows[index].after = written.slice(1);
  rows[index].eol = rows[end].eol;
  for (let j = index + 1; j <= end; j++) removed.add(j);
  return { ok: true, text: textOf(raw, rows, removed) };
};

export const removeIniSection = (
  raw: string,
  target: IniSectionTarget,
): IniSectionEditResult => {
  const lines = scanIniLines(raw);
  const header = locate(lines, target);
  if (typeof header !== "number") return sectionFail(header);

  const end =
    iniSectionBlocks(lines).find((block) => block.header === header)?.end ??
    header;

  const removed = new Set<number>();
  for (let i = header; i <= end; i++) removed.add(i);
  const next = end + 1;
  if (
    next < lines.length - 1 &&
    lines[next].text.trim() === "" &&
    (header === 0 || lines[header - 1].text.trim() === "")
  )
    removed.add(next);

  return { ok: true, text: textOf(raw, rowsOf(raw, lines), removed) };
};

export const appendIniSections = (raw: string, sections: string): string => {
  const bom = raw.startsWith("﻿") ? "﻿" : "";
  const nl = raw.includes("\r\n") ? "\r\n" : "\n";
  const converted = sections.replace(/\n/g, nl);
  if (raw.trim() === "") return bom + converted;

  let head = raw;
  if (!head.endsWith("\n")) head += nl;
  if ((head.slice(0, -1).split("\n").pop() ?? "").trim() !== "") head += nl;
  return head + converted;
};

const isCommentLine = (line: IniLine): boolean => {
  const trimmed = line.text.trim();
  return (
    line.kind === "blank" &&
    (trimmed.startsWith("#") || trimmed.startsWith(";"))
  );
};

export const reorderIniSections = (
  raw: string,
  order: readonly IniSectionTarget[],
): IniSectionEditResult => {
  const lines = scanIniLines(raw);
  const headers: number[] = [];
  for (const target of order) {
    const header = locate(lines, target);
    if (typeof header !== "number") return sectionFail(header);
    headers.push(header);
  }
  if (new Set(headers).size !== headers.length)
    return sectionFail("section-repeated");

  const blocks = iniSectionBlocks(lines);
  const starts = blocks.map((block, i) => {
    const floor = i === 0 ? 0 : blocks[i - 1].end + 1;
    let start = block.header;
    while (start - 1 >= floor && isCommentLine(lines[start - 1])) start--;
    return start;
  });
  const units = new Map<number, { start: number; end: number }>();
  blocks.forEach((block, i) => {
    const ceiling = i + 1 < blocks.length ? starts[i + 1] : lines.length;
    let end = block.end;
    while (end + 1 < ceiling && isCommentLine(lines[end + 1])) end++;
    units.set(block.header, { start: starts[i], end });
  });

  const slots = [...headers].sort((a, b) => a - b);
  const placed = new Map<
    number,
    { skipTo: number; start: number; end: number }
  >();
  slots.forEach((slot, k) => {
    const from = units.get(slot);
    const to = units.get(headers[k]);
    if (from !== undefined && to !== undefined)
      placed.set(from.start, { skipTo: from.end, ...to });
  });

  const bom = raw.startsWith("﻿") ? "﻿" : "";
  const elements = raw.slice(bom.length).split("\n");
  const sequence: number[] = [];
  for (let i = 0; i < elements.length; i++) {
    const unit = placed.get(i);
    if (unit === undefined) {
      sequence.push(i);
      continue;
    }
    for (let j = unit.start; j <= unit.end; j++) sequence.push(j);
    i = unit.skipTo;
  }

  const last = elements.length - 1;
  const out = sequence.map((index) => elements[index]);
  if (raw.includes("\r\n") && sequence[out.length - 1] !== last) {
    const moved = sequence.indexOf(last);
    if (moved >= 0 && !out[moved].endsWith("\r")) out[moved] += "\r";
    const tail = out.length - 1;
    if (out[tail].endsWith("\r") && !elements[last].endsWith("\r"))
      out[tail] = out[tail].slice(0, -1);
  }
  return { ok: true, text: bom + out.join("\n") };
};
