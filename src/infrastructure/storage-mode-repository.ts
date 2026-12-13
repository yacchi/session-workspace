import {
  DEFAULT_STORAGE_MODE,
  validateStorageMode,
  type StorageMode,
} from "../domain/sync-storage";
import { localOnlyArea, type LocalOnlyArea } from "./storage-areas";

const STORAGE_KEY = "settings.storageMode";

export class ChromeStorageModeRepository {
  constructor(private readonly area: LocalOnlyArea = localOnlyArea()) {}

  async read(): Promise<StorageMode> {
    try {
      const value = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      return validateStorageMode(value) ? value : DEFAULT_STORAGE_MODE;
    } catch {
      return DEFAULT_STORAGE_MODE;
    }
  }

  async write(mode: StorageMode): Promise<void> {
    if (!validateStorageMode(mode)) throw new Error("STORAGE_MODE_INVALID");
    await this.area.set({ [STORAGE_KEY]: mode });
  }
}
