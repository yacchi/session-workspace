export const CHOOSER_NAME_MARKER = "data-arw-session-name";
export const CHOOSER_DEAD_END_MARKER = "data-arw-dead-end-band";
export const CHOOSER_DEAD_END_FAILED_MARKER = "data-arw-dead-end-failed";
export const CHOOSER_DEAD_END_PART = "data-arw-dead-end-part";

export const CHOOSER_LIST_SELECTOR =
  '[data-testid="session-list"], [data-testid="sign-in-grid"]';
export const CHOOSER_CARD_SELECTOR =
  '[data-testid^="card-"], [data-testid^="session-card-"]';

const CHOOSER_CARD_PREFIXES = ["card-", "session-card-"] as const;

export const chooserSlotOf = (testId: string | null): string | null => {
  if (testId === null) return null;
  const prefix = CHOOSER_CARD_PREFIXES.find((known) =>
    testId.startsWith(known),
  );
  if (prefix === undefined) return null;
  const slot = testId.slice(prefix.length);
  return /^\d{12}-[a-z0-9]+$/.test(slot) ? slot : null;
};

export const isSessionChooserUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === "https:" &&
      (parsed.hostname === "signin.aws.amazon.com" ||
        parsed.hostname.endsWith(".signin.aws.amazon.com")) &&
      parsed.pathname.startsWith("/sessions")
    );
  } catch {
    return false;
  }
};
