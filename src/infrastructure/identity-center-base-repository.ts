import { validateIdentityCenterBase } from "../domain/console-federation";
import type { IdentityCenterBase } from "../domain/console-federation";

const STORAGE_KEY = "sessions.identityCenterBase";

export class ChromeStorageIdentityCenterBaseRepository {
  constructor(
    private readonly area: {
      get(key: string): Promise<Record<string, unknown>>;
      set(items: Record<string, unknown>): Promise<void>;
    },
  ) {}

  async read(): Promise<IdentityCenterBase | null> {
    try {
      const raw = (await this.area.get(STORAGE_KEY))[STORAGE_KEY];
      return validateIdentityCenterBase(raw) ? raw : null;
    } catch {
      return null;
    }
  }

  async write(value: IdentityCenterBase): Promise<void> {
    try {
      await this.area.set({ [STORAGE_KEY]: value });
    } catch {
      return;
    }
  }
}
