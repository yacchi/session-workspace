import { romanizeTyping } from "./kana-romaji";

const SCORE_MATCH = 16;
const BONUS_START = 18;
const BONUS_BOUNDARY = 12;
const BONUS_CAMEL = 10;
const BONUS_CONSECUTIVE = 12;
const PENALTY_GAP_START = 3;
const PENALTY_GAP_EXTEND = 1;
const PENALTY_LEADING = 1;
const PENALTY_LENGTH = 0.05;

export interface FuzzyMatch {
  score: number;
  indices: readonly number[];
}

const SEPARATOR = /[^a-z0-9]/i;
const LOWER = /[a-z]/;
const UPPER = /[A-Z]/;
const DIGIT = /[0-9]/;
const LETTER = /[a-z]/i;

const bonusAt = (text: string, index: number): number => {
  if (index === 0) return BONUS_START;
  const previous = text[index - 1];
  const current = text[index];
  if (SEPARATOR.test(previous)) return BONUS_BOUNDARY;
  if (LOWER.test(previous) && UPPER.test(current)) return BONUS_CAMEL;
  if (LETTER.test(previous) && DIGIT.test(current)) return BONUS_CAMEL;
  return 0;
};

const NONE = Number.NEGATIVE_INFINITY;

export const fuzzyMatch = (
  candidate: string,
  query: string,
): FuzzyMatch | null => {
  if (query === "") return { score: 0, indices: [] };
  const width = candidate.length;
  const height = query.length;
  if (height > width) return null;
  const text = candidate.toLowerCase();
  const needle = query.toLowerCase();

  const score: number[][] = [];
  const previous: number[][] = [];
  for (let i = 0; i < height; i++) {
    const row: number[] = new Array<number>(width).fill(NONE);
    const back: number[] = new Array<number>(width).fill(-1);
    let carry = i === 0 ? 0 : NONE;
    let carryIndex = -1;
    let skipped = 0;
    for (let j = 0; j < width; j++) {
      if (j > 0 && carry !== NONE) {
        carry -=
          i === 0
            ? PENALTY_LEADING
            : skipped === 0
              ? PENALTY_GAP_START
              : PENALTY_GAP_EXTEND;
        skipped += 1;
      }
      if (text[j] === needle[i]) {
        const base = SCORE_MATCH + bonusAt(candidate, j);
        let best = NONE;
        let from = -1;
        if (carry !== NONE) {
          best = carry + base;
          from = carryIndex;
        }
        if (i > 0 && j > 0 && score[i - 1][j - 1] !== NONE) {
          const adjacent = score[i - 1][j - 1] + base + BONUS_CONSECUTIVE;
          if (adjacent > best) {
            best = adjacent;
            from = j - 1;
          }
        }
        row[j] = best;
        back[j] = from;
      }
      if (i > 0) {
        const reachable = score[i - 1][j];
        if (reachable !== NONE && reachable > carry) {
          carry = reachable;
          carryIndex = j;
          skipped = 0;
        }
      }
    }
    score.push(row);
    previous.push(back);
  }

  const last = score[height - 1];
  let end = -1;
  let total = NONE;
  for (let j = 0; j < width; j++)
    if (last[j] > total) {
      total = last[j];
      end = j;
    }
  if (end < 0) return null;

  const indices: number[] = new Array<number>(height);
  for (let i = height - 1, j = end; i >= 0; i--) {
    indices[i] = j;
    j = previous[i][j];
  }
  return { score: total - width * PENALTY_LENGTH, indices };
};

export interface MatchField {
  text: string;
  weight: number;
}

export interface FieldsMatch {
  score: number;
  indicesByField: readonly (readonly number[])[];
}

const UNSEARCHABLE = /[^a-z0-9\s]/gi;

export const queryTokens = (raw: string): string[] =>
  romanizeTyping(raw)
    .replace(UNSEARCHABLE, "")
    .trim()
    .split(/\s+/)
    .filter((token) => token.length > 0);

export const matchFields = (
  fields: readonly MatchField[],
  tokens: readonly string[],
): FieldsMatch | null => {
  if (tokens.length === 0)
    return { score: 0, indicesByField: fields.map(() => []) };
  const landed: number[][] = fields.map(() => []);
  let score = 0;
  for (const token of tokens) {
    let best: FuzzyMatch | null = null;
    let bestField = -1;
    let bestScore = NONE;
    for (let field = 0; field < fields.length; field++) {
      const match = fuzzyMatch(fields[field].text, token);
      if (match === null) continue;
      const weighted = match.score * fields[field].weight;
      if (weighted > bestScore) {
        bestScore = weighted;
        best = match;
        bestField = field;
      }
    }
    if (best === null) return null;
    score += bestScore;
    landed[bestField].push(...best.indices);
  }
  return {
    score,
    indicesByField: landed.map((indices) => [
      ...new Set(indices.sort((left, right) => left - right)),
    ]),
  };
};
