export const MAX_ROLE_PATTERNS = 8;
export const MAX_SHOWN_CANDIDATES = 10;

const PATTERN = /^[\w+=.@*-]{1,64}$/;

export const validateRolePattern = (value: unknown): value is string =>
  typeof value === "string" && PATTERN.test(value);

export const validateRolePatterns = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length >= 1 &&
  value.length <= MAX_ROLE_PATTERNS &&
  value.every(validateRolePattern);

export const parseRolePatterns = (value: string): string[] | null => {
  const parts = value.split(",").map((part) => part.trim());
  return validateRolePatterns(parts) ? parts : null;
};

export const formatRolePatterns = (patterns: readonly string[]): string =>
  patterns.join(", ");

export const roleMatchesPattern = (
  pattern: string,
  roleName: string,
): boolean =>
  new RegExp(
    `^${pattern
      .split("*")
      .map((part) => part.replace(/[.+=@\\-]/g, "\\$&"))
      .join(".*")}$`,
  ).test(roleName);

export const literalRolePatternName = (
  patterns: readonly string[],
): string | null =>
  patterns.length === 1 && !(patterns[0] as string).includes("*")
    ? (patterns[0] as string)
    : null;

export type RolePatternOutcome =
  | { kind: "resolved"; roleName: string; pattern: string }
  | { kind: "no-match"; candidates: string[] }
  | { kind: "ambiguous"; pattern: string; candidates: string[] };

export const resolveRolePatterns = (
  patterns: readonly string[],
  roles: readonly string[],
): RolePatternOutcome => {
  const assigned = [...new Set(roles)].sort();
  for (const pattern of patterns) {
    const matches = assigned.filter((role) =>
      roleMatchesPattern(pattern, role),
    );
    if (matches.length === 1) {
      return { kind: "resolved", roleName: matches[0] as string, pattern };
    }
    if (matches.length > 1) {
      return { kind: "ambiguous", pattern, candidates: matches };
    }
  }
  return { kind: "no-match", candidates: assigned };
};

export interface FetchIdentityResolution {
  signature: string;
  accountId: string;
  outcome: RolePatternOutcome;
}

export const fetchIdentitySignature = (
  accountId: string,
  patterns: readonly string[],
): string => `${accountId}|${patterns.join(",")}`;

const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const roleList = (value: unknown): value is string[] =>
  Array.isArray(value) &&
  value.length <= MAX_SHOWN_CANDIDATES &&
  value.every((role) => typeof role === "string" && role.length <= 64);

const validateOutcome = (value: unknown): value is RolePatternOutcome => {
  if (!plain(value)) return false;
  if (value.kind === "resolved")
    return (
      typeof value.roleName === "string" &&
      value.roleName.length <= 64 &&
      validateRolePattern(value.pattern)
    );
  if (value.kind === "no-match") return roleList(value.candidates);
  return (
    value.kind === "ambiguous" &&
    validateRolePattern(value.pattern) &&
    roleList(value.candidates)
  );
};

export const validateFetchIdentityResolution = (
  value: unknown,
): value is FetchIdentityResolution =>
  plain(value) &&
  typeof value.signature === "string" &&
  value.signature.length <= 1_024 &&
  typeof value.accountId === "string" &&
  /^\d{12}$/.test(value.accountId) &&
  validateOutcome(value.outcome);

export const shownCandidates = (candidates: readonly string[]): string[] =>
  candidates.slice(0, MAX_SHOWN_CANDIDATES);

export const resolvedPatternIdentity = (
  resolution: FetchIdentityResolution | null | undefined,
  accountId: string,
  patterns: readonly string[],
): { accountId: string; roleName: string; patternIndex: number } | null =>
  resolution !== null &&
  resolution !== undefined &&
  resolution.signature === fetchIdentitySignature(accountId, patterns) &&
  resolution.outcome.kind === "resolved"
    ? {
        accountId,
        roleName: resolution.outcome.roleName,
        patternIndex: patterns.indexOf(resolution.outcome.pattern),
      }
    : null;
