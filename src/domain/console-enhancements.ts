export const CONSOLE_ENHANCEMENTS = [
  "headerTint",
  "quietSignOut",
  "japaneseMenuFit",
  "tabGrouping",
  "sessionChooserNames",
  "askBeforeSoleSession",
  "signedOutDialogGuard",
  "resumePrompt",
] as const;

export type ConsoleEnhancement = (typeof CONSOLE_ENHANCEMENTS)[number];
export type ConsoleEnhancements = Readonly<Record<ConsoleEnhancement, boolean>>;

export const DEFAULT_CONSOLE_ENHANCEMENTS: ConsoleEnhancements = {
  headerTint: true,
  quietSignOut: true,
  sessionChooserNames: true,
  askBeforeSoleSession: true,
  japaneseMenuFit: true,
  tabGrouping: true,
  signedOutDialogGuard: true,
  resumePrompt: true,
};

export const validateConsoleEnhancements = (
  value: unknown,
): value is ConsoleEnhancements =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  Object.keys(value).length === CONSOLE_ENHANCEMENTS.length &&
  CONSOLE_ENHANCEMENTS.every(
    (name) => typeof (value as Record<string, unknown>)[name] === "boolean",
  );

export const RETIRED_CONSOLE_ENHANCEMENTS = [
  "sessionLabels",
  "renewalNotice",
] as const;

export const parseConsoleEnhancements = (
  value: unknown,
): ConsoleEnhancements | null => {
  if (validateConsoleEnhancements(value)) return { ...value };
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return null;
  const record = value as Record<string, unknown>;
  if (
    Object.keys(record).some(
      (key) =>
        !(CONSOLE_ENHANCEMENTS as readonly string[]).includes(key) &&
        !(RETIRED_CONSOLE_ENHANCEMENTS as readonly string[]).includes(key),
    )
  )
    return null;
  const filled: Record<string, boolean> = {};
  for (const name of CONSOLE_ENHANCEMENTS) {
    const stored = record[name];
    if (stored !== undefined && typeof stored !== "boolean") return null;
    filled[name] =
      stored === undefined ? DEFAULT_CONSOLE_ENHANCEMENTS[name] : stored;
  }
  return filled as ConsoleEnhancements;
};

export const SIGN_OUT_HOST = "https://signin.aws.amazon.com";

export const buildSessionSignOutUrl = (
  sessionDifferentiator: string,
): string | null =>
  /^[a-z0-9-]{1,63}$/i.test(sessionDifferentiator)
    ? `${SIGN_OUT_HOST}/sessions/${sessionDifferentiator}/v1/logout`
    : null;
