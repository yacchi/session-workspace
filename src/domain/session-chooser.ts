export const CHOOSER_NAME_MARKER = "data-arw-session-name";
export const CHOOSER_DEAD_END_MARKER = "data-arw-dead-end-band";
export const CHOOSER_DEAD_END_FAILED_MARKER = "data-arw-dead-end-failed";
export const CHOOSER_DEAD_END_PART = "data-arw-dead-end-part";

export const CHOOSER_LIST_SELECTOR = '[data-testid="session-list"]';
export const CHOOSER_CARD_SELECTOR = '[data-testid^="card-"]';

export const chooserSlotOf = (testId: string | null): string | null => {
  if (!testId?.startsWith("card-")) return null;
  const slot = testId.slice("card-".length);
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
