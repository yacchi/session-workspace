import { MAX_SCRIPT_INPUT_BYTES } from "../domain/script";
import type { KeyValueArea } from "./storage-areas";

const STORAGE_KEY = "configuration.manualIni";

export interface ManualIniRepository {
  read(): Promise<string | null>;
  write(rawIni: string): Promise<void>;
}

export class ChromeStorageManualIniRepository implements ManualIniRepository {
  constructor(private readonly area: KeyValueArea) {}

  async read(): Promise<string | null> {
    try {
      const value = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      if (typeof value !== "string") return null;
      return new TextEncoder().encode(value).length <= MAX_SCRIPT_INPUT_BYTES
        ? value
        : null;
    } catch {
      return null;
    }
  }

  async write(rawIni: string): Promise<void> {
    if (typeof rawIni !== "string") throw new Error("MANUAL_INI_INVALID");
    await this.area.set({ [STORAGE_KEY]: rawIni });
  }
}
