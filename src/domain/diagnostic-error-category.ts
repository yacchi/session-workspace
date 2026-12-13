export const DIAGNOSTIC_ERROR_CATEGORIES = [
  "aborted",
  "quota",
  "range",
  "syntax",
  "type",
  "unknown",
] as const;

export type DiagnosticErrorCategory =
  (typeof DIAGNOSTIC_ERROR_CATEGORIES)[number];

const byConstructor: readonly (readonly [
  abstract new (...arguments_: never[]) => Error,
  DiagnosticErrorCategory,
])[] = [
  [TypeError, "type"],
  [RangeError, "range"],
  [SyntaxError, "syntax"],
];

const byDomExceptionName: Readonly<Record<string, DiagnosticErrorCategory>> = {
  AbortError: "aborted",
  QuotaExceededError: "quota",
  TimeoutError: "aborted",
};

export const diagnosticErrorCategory = (
  error: unknown,
): DiagnosticErrorCategory => {
  if (typeof DOMException !== "undefined" && error instanceof DOMException)
    return byDomExceptionName[error.name] ?? "unknown";
  for (const [constructor, category] of byConstructor)
    if (error instanceof constructor) return category;
  return "unknown";
};

const categories = new Set<string>(DIAGNOSTIC_ERROR_CATEGORIES);

export const isDiagnosticErrorCategory = (
  value: unknown,
): value is DiagnosticErrorCategory =>
  typeof value === "string" && categories.has(value);
