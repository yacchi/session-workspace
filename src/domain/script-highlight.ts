export type ScriptTokenKind =
  | "comment"
  | "string"
  | "number"
  | "keyword"
  | "plain";

export interface ScriptToken {
  kind: ScriptTokenKind;
  text: string;
}

const KEYWORDS = new Set([
  "async",
  "await",
  "break",
  "case",
  "catch",
  "class",
  "const",
  "continue",
  "default",
  "delete",
  "do",
  "else",
  "export",
  "extends",
  "false",
  "finally",
  "for",
  "function",
  "if",
  "import",
  "in",
  "instanceof",
  "let",
  "new",
  "null",
  "of",
  "return",
  "static",
  "switch",
  "this",
  "throw",
  "true",
  "try",
  "typeof",
  "undefined",
  "var",
  "void",
  "while",
  "yield",
]);

const isIdentifierStart = (character: string): boolean =>
  /[A-Za-z_$]/.test(character);
const isIdentifierPart = (character: string): boolean =>
  /[A-Za-z0-9_$]/.test(character);
const isDigit = (character: string): boolean => /[0-9]/.test(character);

export const scanScript = (source: string): ScriptToken[] => {
  const tokens: ScriptToken[] = [];
  let plain = "";
  const flush = (): void => {
    if (plain.length === 0) return;
    tokens.push({ kind: "plain", text: plain });
    plain = "";
  };
  const emit = (kind: ScriptTokenKind, text: string): void => {
    flush();
    tokens.push({ kind, text });
  };

  let index = 0;
  while (index < source.length) {
    const character = source[index];
    const next = source[index + 1];

    if (character === "/" && next === "/") {
      const end = source.indexOf("\n", index);
      const stop = end === -1 ? source.length : end;
      emit("comment", source.slice(index, stop));
      index = stop;
      continue;
    }
    if (character === "/" && next === "*") {
      const end = source.indexOf("*/", index + 2);
      const stop = end === -1 ? source.length : end + 2;
      emit("comment", source.slice(index, stop));
      index = stop;
      continue;
    }
    if (character === '"' || character === "'" || character === "`") {
      let cursor = index + 1;
      while (cursor < source.length) {
        const inner = source[cursor];
        if (inner === "\\") {
          cursor += 2;
          continue;
        }
        if (inner === character) {
          cursor += 1;
          break;
        }
        if (inner === "\n" && character !== "`") break;
        cursor += 1;
      }
      emit("string", source.slice(index, Math.min(cursor, source.length)));
      index = Math.min(cursor, source.length);
      continue;
    }
    if (
      isDigit(character) ||
      (character === "." && next !== undefined && isDigit(next))
    ) {
      let cursor = index;
      while (
        cursor < source.length &&
        /[0-9a-fA-FxXoObBn._]/.test(source[cursor])
      )
        cursor += 1;
      emit("number", source.slice(index, cursor));
      index = cursor;
      continue;
    }
    if (isIdentifierStart(character)) {
      let cursor = index;
      while (cursor < source.length && isIdentifierPart(source[cursor]))
        cursor += 1;
      const word = source.slice(index, cursor);
      if (KEYWORDS.has(word)) emit("keyword", word);
      else plain += word;
      index = cursor;
      continue;
    }
    plain += character;
    index += 1;
  }
  flush();
  return tokens;
};
