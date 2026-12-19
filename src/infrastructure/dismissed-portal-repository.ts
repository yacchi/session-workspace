import { portalStartUrlOf } from "../domain/portal-tab-session";
import type { LocalOnlyArea } from "./storage-areas";

export const DISMISSED_PORTALS_STORAGE_KEY = "settings.dismissedPortals";
export const MAX_DISMISSED_PORTALS = 50;

export interface DismissedPortalStore {
  read(): Promise<readonly string[]>;
  add(startUrl: string): Promise<void>;
}

export class ChromeStorageDismissedPortalRepository
  implements DismissedPortalStore
{
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<readonly string[]> {
    try {
      const value = (await this.storage().get(DISMISSED_PORTALS_STORAGE_KEY))[
        DISMISSED_PORTALS_STORAGE_KEY
      ];
      if (!Array.isArray(value)) return [];
      const startUrls: string[] = [];
      for (const element of value) {
        if (startUrls.length >= MAX_DISMISSED_PORTALS) break;
        if (
          typeof element === "string" &&
          portalStartUrlOf(element) === element &&
          !startUrls.includes(element)
        )
          startUrls.push(element);
      }
      return startUrls;
    } catch {
      return [];
    }
  }

  async add(startUrl: string): Promise<void> {
    const normalized = portalStartUrlOf(startUrl);
    if (normalized === null) return;
    const kept = (await this.read()).filter((item) => item !== normalized);
    await this.storage().set({
      [DISMISSED_PORTALS_STORAGE_KEY]: [normalized, ...kept].slice(
        0,
        MAX_DISMISSED_PORTALS,
      ),
    });
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
