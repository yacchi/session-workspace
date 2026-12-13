import {
  validateRememberedApprovalWindowBounds,
  type RememberedApprovalWindowBounds,
} from "../domain/approval-window-bounds";
import type { LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "settings.approvalWindow";
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ApprovalWindowBoundsRepository {
  read(): Promise<RememberedApprovalWindowBounds | null>;
  write(value: RememberedApprovalWindowBounds): Promise<void>;
  clear(): Promise<void>;
}

export class ChromeStorageApprovalWindowBoundsRepository
  implements ApprovalWindowBoundsRepository
{
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<RememberedApprovalWindowBounds | null> {
    try {
      const value = (await this.storage().get(STORAGE_KEY))[STORAGE_KEY];
      if (value === undefined) return null;
      if (validateRememberedApprovalWindowBounds(value)) return clone(value);
      await this.clear();
      return null;
    } catch {
      return null;
    }
  }

  async write(value: RememberedApprovalWindowBounds): Promise<void> {
    if (!validateRememberedApprovalWindowBounds(value))
      throw new Error("APPROVAL_WINDOW_BOUNDS_INVALID");
    await this.storage().set({ [STORAGE_KEY]: clone(value) });
  }

  async clear(): Promise<void> {
    try {
      await this.storage().remove(STORAGE_KEY);
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
