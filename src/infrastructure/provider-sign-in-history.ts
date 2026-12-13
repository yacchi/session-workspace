import { localOnlyArea, type LocalOnlyArea } from "./storage-areas";

export const SIGN_IN_HISTORY_STORAGE_KEY =
  "configuration.provider.signInHistory";

export interface ProviderSignInHistory {
  signedInBefore(providerId: string): Promise<boolean>;
  remember(providerId: string, at: number): Promise<void>;
  forget(providerId: string): Promise<void>;
}

const isProviderId = (value: string): boolean =>
  /^[a-z][a-z0-9-]{0,79}$/.test(value);

const validAt = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0;

export class ChromeStorageProviderSignInHistory
  implements ProviderSignInHistory
{
  constructor(private readonly area: LocalOnlyArea = localOnlyArea()) {}

  async signedInBefore(providerId: string): Promise<boolean> {
    try {
      return Object.hasOwn(await this.readEntries(), providerId);
    } catch {
      return false;
    }
  }

  async remember(providerId: string, at: number): Promise<void> {
    if (!isProviderId(providerId) || !validAt(at)) return;
    const entries = await this.readEntries().catch(
      (): Record<string, number> => ({}),
    );
    entries[providerId] = at;
    try {
      await this.area.set({ [SIGN_IN_HISTORY_STORAGE_KEY]: entries });
    } catch {
      return;
    }
  }

  async forget(providerId: string): Promise<void> {
    try {
      const entries = await this.readEntries();
      if (!Object.hasOwn(entries, providerId)) return;
      delete entries[providerId];
      if (Object.keys(entries).length === 0)
        await this.area.remove(SIGN_IN_HISTORY_STORAGE_KEY);
      else await this.area.set({ [SIGN_IN_HISTORY_STORAGE_KEY]: entries });
    } catch {
      return;
    }
  }

  private async readEntries(): Promise<Record<string, number>> {
    const stored = (await this.area.get(SIGN_IN_HISTORY_STORAGE_KEY))[
      SIGN_IN_HISTORY_STORAGE_KEY
    ];
    if (typeof stored !== "object" || stored === null || Array.isArray(stored))
      return {};
    const entries: Record<string, number> = {};
    for (const [providerId, at] of Object.entries(stored)) {
      if (isProviderId(providerId) && validAt(at)) entries[providerId] = at;
    }
    return entries;
  }
}
