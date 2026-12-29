import { MAX_SCRIPT_INPUT_BYTES } from "../domain/script";
import { migrateS3ProfileKeys } from "../domain/s3-profile-migration";
import type { KeyValueArea } from "./storage-areas";

export const MANUAL_INI_STORAGE_KEY = "configuration.manualIni";
const STORAGE_KEY = MANUAL_INI_STORAGE_KEY;

export type ManualIniRead =
  | { kind: "absent" }
  | { kind: "unreadable" }
  | { kind: "text"; text: string };

export interface ManualIniRepository {
  read(): Promise<string | null>;
  write(rawIni: string): Promise<void>;
  writable(): Promise<boolean>;
}

export class ChromeStorageManualIniRepository implements ManualIniRepository {
  constructor(private readonly area: KeyValueArea) {}

  async readState(): Promise<ManualIniRead> {
    try {
      const value = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      if (value === undefined) return { kind: "absent" };
      if (typeof value !== "string") return { kind: "unreadable" };
      if (new TextEncoder().encode(value).length > MAX_SCRIPT_INPUT_BYTES)
        return { kind: "unreadable" };
      const migrated = migrateS3ProfileKeys(value);
      if (migrated !== value)
        await this.area.set({ [STORAGE_KEY]: migrated }).catch(() => undefined);
      return { kind: "text", text: migrated };
    } catch {
      return { kind: "unreadable" };
    }
  }

  async read(): Promise<string | null> {
    const state = await this.readState();
    return state.kind === "text" ? state.text : null;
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
