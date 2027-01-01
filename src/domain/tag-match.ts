export const TAG_MATCH_FUNCTIONS = ["Account", "Role"] as const;
export type TagMatchFunction = (typeof TAG_MATCH_FUNCTIONS)[number];

export type TagMatchExpression =
  | { kind: "call"; name: TagMatchFunction; patterns: readonly string[] }
  | { kind: "not"; of: TagMatchExpression }
  | { kind: "and" | "or"; of: readonly TagMatchExpression[] };

export type TagMatchProblem = "syntax" | "function" | "limit";
export type TagMatchParse =
  | { ok: true; expression: TagMatchExpression }
  | { ok: false; problem: TagMatchProblem; position: number };

export const MAX_TAG_MATCH_LENGTH = 1024;
const MAX_TAG_MATCH_DEPTH = 16;

const CONTROL_CHARACTER = /\p{Cc}/u;
const SPACE = /\s/;
const WORD = /[A-Za-z0-9_]/;

class TagMatchError extends Error {
  constructor(
    readonly problem: TagMatchProblem,
    readonly at: number,
  ) {
    super(problem);
  }
}

const readExpression = (text: string): TagMatchExpression => {
  let at = 0;
  const fail = (problem: TagMatchProblem = "syntax", where = at): never => {
    throw new TagMatchError(problem, where);
  };
  const skip = (): void => {
    while (at < text.length && SPACE.test(text[at])) at += 1;
  };
  const take = (token: string): boolean => {
    skip();
    if (!text.startsWith(token, at)) return false;
    at += token.length;
    return true;
  };
  const expect = (token: string): void => {
    if (!take(token)) fail();
  };
  const quoted = (): string => {
    skip();
    const quote = text[at];
    if (quote !== "`" && quote !== '"') return fail();
    const end = text.indexOf(quote, at + 1);
    if (end === -1) return fail();
    const value = text.slice(at + 1, end);
    if (value.trim() === "") return fail();
    at = end + 1;
    return value.trim();
  };
  const call = (): TagMatchExpression => {
    skip();
    const start = at;
    while (at < text.length && WORD.test(text[at])) at += 1;
    const word = text.slice(start, at);
    if (word === "") return fail();
    const name = TAG_MATCH_FUNCTIONS.find((known) => known === word);
    if (name === undefined) return fail("function", start);
    expect("(");
    const patterns = [quoted()];
    while (take(",")) patterns.push(quoted());
    expect(")");
    return { kind: "call", name, patterns };
  };
  const unary = (depth: number): TagMatchExpression => {
    if (depth > MAX_TAG_MATCH_DEPTH) return fail("limit");
    if (take("!")) return { kind: "not", of: unary(depth + 1) };
    if (!take("(")) return call();
    const inner = any(depth + 1);
    expect(")");
    return inner;
  };
  const all = (depth: number): TagMatchExpression => {
    const of = [unary(depth)];
    while (take("&&")) of.push(unary(depth));
    return of.length === 1 ? of[0] : { kind: "and", of };
  };
  const any = (depth: number): TagMatchExpression => {
    const of = [all(depth)];
    while (take("||")) of.push(all(depth));
    return of.length === 1 ? of[0] : { kind: "or", of };
  };
  const expression = any(0);
  skip();
  return at === text.length ? expression : fail();
};

export const parseTagMatch = (text: string): TagMatchParse => {
  if (text.length > MAX_TAG_MATCH_LENGTH)
    return { ok: false, problem: "limit", position: MAX_TAG_MATCH_LENGTH + 1 };
  const control = text.search(CONTROL_CHARACTER);
  if (control !== -1)
    return { ok: false, problem: "syntax", position: control + 1 };
  try {
    return { ok: true, expression: readExpression(text) };
  } catch (error) {
    if (!(error instanceof TagMatchError)) throw error;
    return { ok: false, problem: error.problem, position: error.at + 1 };
  }
};

export const isTagMatch = (value: unknown): value is string =>
  typeof value === "string" &&
  value === value.trim() &&
  parseTagMatch(value).ok;

export const tagMatchPatternMatches = (
  pattern: string,
  name: string,
): boolean => {
  const parts = pattern.toLowerCase().split("*");
  const text = name.toLowerCase();
  const first = parts[0];
  const last = parts[parts.length - 1];
  if (parts.length === 1) return text === first;
  if (text.length < first.length + last.length) return false;
  if (!text.startsWith(first) || !text.endsWith(last)) return false;
  const end = text.length - last.length;
  let position = first.length;
  for (const part of parts.slice(1, -1)) {
    const found = text.indexOf(part, position);
    if (found === -1 || found + part.length > end) return false;
    position = found + part.length;
  }
  return true;
};

export const tagMatchApplies = (
  expression: TagMatchExpression,
  nameFor: (name: TagMatchFunction, pattern: string) => string | null,
): boolean => {
  switch (expression.kind) {
    case "call":
      return expression.patterns.some((pattern) => {
        const name = nameFor(expression.name, pattern);
        return name !== null && tagMatchPatternMatches(pattern, name);
      });
    case "not":
      return !tagMatchApplies(expression.of, nameFor);
    case "and":
      return expression.of.every((part) => tagMatchApplies(part, nameFor));
    case "or":
      return expression.of.some((part) => tagMatchApplies(part, nameFor));
  }
};
