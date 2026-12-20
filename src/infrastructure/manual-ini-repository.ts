import { MAX_SCRIPT_INPUT_BYTES } from "../domain/script";
import { migrateS3ProfileKeys } from "../domain/s3-profile-migration";
import type { KeyValueArea } from "./storage-areas";

const STORAGE_KEY = "configuration.manualIni";

export interface ManualIniRepository {
  read(): Promise<string | null>;
  write(rawIni: string): Promise<void>;
  writable(): Promise<boolean>;
}

export class ChromeStorageManualIniRepository implements ManualIniRepository {
  constructor(private readonly area: KeyValueArea) {}

  async read(): Promise<string | null> {
    try {
      const value = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      if (typeof value !== "string") return null;
      if (new TextEncoder().encode(value).length > MAX_SCRIPT_INPUT_BYTES)
        return null;
      const migrated = migrateS3ProfileKeys(value);
      if (migrated !== value)
        await this.area.set({ [STORAGE_KEY]: migrated }).catch(() => undefined);
      return migrated;
    } catch {
      return null;
    }
  }

  async write(rawIni: string): Promise<void> {
    if (typeof rawIni !== "string") throw new Error("MANUAL_INI_INVALID");
    await this.area.set({ [STORAGE_KEY]: migrateS3ProfileKeys(rawIni) });
  }

  async writable(): Promise<boolean> {
    try {
      return (await this.area.writable?.(STORAGE_KEY)) ?? true;
    } catch {
      return true;
    }
  }
}
