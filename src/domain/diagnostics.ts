export type DiagnosticSeverity = "error" | "warning" | "info";
export const DIAGNOSTIC_CODES = [
  "CONFIG_PARSE_FAILED",
  "CONFIG_PARSE_RECOVERED",
  "PROFILE_TARGET_CONFLICT",
  "PROFILE_UNUSABLE",
  "PROFILE_REFERENCE_MISSING",
  "PROFILE_REFERENCE_CYCLE",
  "INVALID_BOOLEAN",
  "INVALID_PRIORITY",
  "INVALID_TAG",
  "INVALID_VALUE",
  "STORAGE_INVALID",
  "MESSAGE_INVALID",
  "NO_USABLE_PROFILE",
  "SYNC_UPDATE_REQUIRED",
] as const;
export type DiagnosticCode = (typeof DIAGNOSTIC_CODES)[number];
export interface Diagnostic {
  severity: DiagnosticSeverity;
  code: DiagnosticCode;
  profile?: string;
  key?: string;
  message: string;
  line?: number;
}
export const diagnostic = (
  code: DiagnosticCode,
  message: string,
  profile?: string,
  key?: string,
  severity: DiagnosticSeverity = "error",
  line?: number,
): Diagnostic => {
  const result: Diagnostic = { severity, code, message };
  if (profile !== undefined) result.profile = profile;
  if (key !== undefined) result.key = key;
  if (line !== undefined) result.line = line;
  return result;
};

export const MAX_STORED_DIAGNOSTICS = 50;
export const MAX_DIAGNOSTIC_MESSAGE_LENGTH = 300;
export const MAX_DIAGNOSTIC_NAME_LENGTH = 200;

const diagnosticKeys = [
  "severity",
  "code",
  "profile",
  "key",
  "message",
  "line",
];
const severities = new Set<string>(["error", "warning", "info"]);
const codes = new Set<string>(DIAGNOSTIC_CODES);
const printable = (value: string): string =>
  [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join("");
const plain = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

export const validateDiagnostic = (value: unknown): value is Diagnostic =>
  plain(value) &&
  Object.keys(value).every((key) => diagnosticKeys.includes(key)) &&
  typeof value.severity === "string" &&
  severities.has(value.severity) &&
  typeof value.code === "string" &&
  codes.has(value.code) &&
  typeof value.message === "string" &&
  value.message.length > 0 &&
  value.message.length <= MAX_DIAGNOSTIC_MESSAGE_LENGTH &&
  value.message === printable(value.message) &&
  (value.profile === undefined ||
    (typeof value.profile === "string" &&
      value.profile.length <= MAX_DIAGNOSTIC_NAME_LENGTH &&
      value.profile === printable(value.profile))) &&
  (value.key === undefined ||
    (typeof value.key === "string" &&
      value.key.length <= MAX_DIAGNOSTIC_NAME_LENGTH &&
      value.key === printable(value.key))) &&
  (value.line === undefined ||
    (Number.isInteger(value.line) && (value.line as number) > 0));

export const validateDiagnostics = (value: unknown): value is Diagnostic[] =>
  Array.isArray(value) &&
  value.length <= MAX_STORED_DIAGNOSTICS &&
  value.every(validateDiagnostic);

export const capDiagnostics = (list: readonly Diagnostic[]): Diagnostic[] =>
  list
    .slice(0, MAX_STORED_DIAGNOSTICS)
    .map((entry) => {
      const bounded: Diagnostic = {
        severity: entry.severity,
        code: entry.code,
        message: printable(entry.message).slice(
          0,
          MAX_DIAGNOSTIC_MESSAGE_LENGTH,
        ),
      };
      if (entry.profile !== undefined)
        bounded.profile = printable(entry.profile).slice(
          0,
          MAX_DIAGNOSTIC_NAME_LENGTH,
        );
      if (entry.key !== undefined)
        bounded.key = printable(entry.key).slice(0, MAX_DIAGNOSTIC_NAME_LENGTH);
      if (Number.isInteger(entry.line) && (entry.line as number) > 0)
        bounded.line = entry.line;
      return bounded;
    })
    .filter(validateDiagnostic);
