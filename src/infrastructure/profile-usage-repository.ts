import {
  EMPTY_PROFILE_USAGE,
  recordProfileUse,
  validateProfileUsage,
  type ProfileUsage,
} from "../domain/profile-usage";
import type { LocalOnlyArea } from "./storage-areas";

export const PROFILE_USAGE_STORAGE_KEY = "settings.profileUsage";

export interface ProfileUsageRepository {
  read(): Promise<ProfileUsage>;
  record(profileName: string): Promise<void>;
}

export class ChromeStorageProfileUsageRepository
  implements ProfileUsageRepository
{
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<ProfileUsage> {
    try {
      const stored = await this.storage().get(PROFILE_USAGE_STORAGE_KEY);
      const value = stored[PROFILE_USAGE_STORAGE_KEY];
      return validateProfileUsage(value) ? value : EMPTY_PROFILE_USAGE;
    } catch {
      return EMPTY_PROFILE_USAGE;
    }
  }

  async record(profileName: string): Promise<void> {
    try {
      const next = recordProfileUse(await this.read(), profileName);
      await this.storage().set({ [PROFILE_USAGE_STORAGE_KEY]: next });
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
