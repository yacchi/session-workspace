import type { KeyValueArea } from "./storage-areas";
import {
  sha256Hex,
  validateInstalledScript,
  type InstalledScript,
} from "../domain/script";

export const INSTALLED_SCRIPT_STORAGE_KEY = "configuration.script";
const STORAGE_KEY = INSTALLED_SCRIPT_STORAGE_KEY;
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

export interface ScriptRepository {
  read(): Promise<InstalledScript | null>;
  write(value: InstalledScript): Promise<void>;
  clear(): Promise<void>;
  writable(): Promise<boolean>;
}

export class ChromeStorageScriptRepository implements ScriptRepository {
  constructor(
    private readonly area: KeyValueArea,
    private readonly subtle: SubtleCrypto = crypto.subtle,
  ) {}

  async read(): Promise<InstalledScript | null> {
    try {
      const raw = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      const value = clone(raw);
      if (!validateInstalledScript(value)) return null;
      if ((await sha256Hex(value.source, this.subtle)) !== value.sha256)
        return null;
      return value;
    } catch {
      return null;
    }
  }

  async write(value: InstalledScript): Promise<void> {
    const candidate = clone(value);
    if (
      !validateInstalledScript(candidate) ||
      (await sha256Hex(candidate.source, this.subtle)) !== candidate.sha256
    )
      throw new Error("SCRIPT_STORAGE_INVALID");
    await this.area.set({ [STORAGE_KEY]: candidate });
  }

  async clear(): Promise<void> {
    await this.area.remove(STORAGE_KEY);
  }

  async writable(): Promise<boolean> {
    try {
      return (await this.area.writable?.(STORAGE_KEY)) ?? true;
    } catch {
      return true;
    }
  }
}
