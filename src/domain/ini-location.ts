export interface IniLocation {
  line: number;
  start: number;
  end: number;
}

const headerName = (line: string): string | null => {
  const trimmed = line.trim();
  if (!trimmed.startsWith("[")) return null;
  const close = trimmed.indexOf("]");
  if (close < 0) return null;
  const inner = trimmed.slice(1, close).trim();
  if (inner.length === 0) return null;
  const parts = inner.split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(" ") : inner;
};

const keyOf = (line: string): string | null => {
  const trimmed = line.trim();
  if (
    trimmed.length === 0 ||
    trimmed.startsWith("#") ||
    trimmed.startsWith(";")
  )
    return null;
  const equals = trimmed.indexOf("=");
  if (equals <= 0) return null;
  return trimmed.slice(0, equals).trim().toLowerCase();
};

const locationOf = (lines: readonly string[], index: number): IniLocation => {
  let start = 0;
  for (let above = 0; above < index; above += 1)
    start += lines[above].length + 1;
  return { line: index + 1, start, end: start + lines[index].length };
};

export const locateIniLine = (
  text: string,
  line: number,
): IniLocation | null => {
  if (typeof text !== "string" || !Number.isInteger(line) || line < 1) {
    return null;
  }
  const lines = text.split("\n").map((entry) => entry.replace(/\r$/, ""));
  if (line > lines.length) {
    return null;
  }
  return locationOf(lines, line - 1);
};

export const locateIniProfile = (
  text: string,
  profileName: string,
  key?: string | null,
): IniLocation | null => {
  if (typeof text !== "string" || profileName.length === 0) return null;
  const lines = text.split("\n").map((line) => line.replace(/\r$/, ""));
  const header = lines.findIndex((line) => headerName(line) === profileName);
  if (header < 0) return null;
  if (!key) return locationOf(lines, header);
  const wanted = key.trim().toLowerCase();
  for (let index = header + 1; index < lines.length; index += 1) {
    if (headerName(lines[index]) !== null) break;
    if (keyOf(lines[index]) === wanted) return locationOf(lines, index);
  }
  return locationOf(lines, header);
};

export const iniProfileNames = (text: string): string[] => {
  if (typeof text !== "string" || text.length === 0) return [];
  const names: string[] = [];
  for (const line of text.split("\n")) {
    const name = headerName(line);
    if (name !== null && !names.includes(name)) names.push(name);
  }
  return names;
};
