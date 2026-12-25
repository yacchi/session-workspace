import { isLaterRelease } from "../domain/extension-version";

export const PENDING_UPDATE_KEY = "extension.pendingUpdate";

const laterThanRunning = (stored: unknown): string | null =>
  typeof stored === "string" &&
  isLaterRelease(stored, chrome.runtime.getManifest().version)
    ? stored
    : null;

export class ChromeStoragePendingUpdateRepository {
  async write(version: string): Promise<void> {
    await chrome.storage.session.set({ [PENDING_UPDATE_KEY]: version });
  }

  async read(): Promise<string | null> {
    try {
      const items = await chrome.storage.session.get(PENDING_UPDATE_KEY);
      return laterThanRunning(items[PENDING_UPDATE_KEY]);
    } catch {
      return null;
    }
  }
}

export const watchPendingUpdate = (
  handler: (version: string | null) => void,
): void => {
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "session" || !(PENDING_UPDATE_KEY in changes)) return;
    handler(laterThanRunning(changes[PENDING_UPDATE_KEY]?.newValue));
  });
};
