import {
  parseEffectiveColumnWidths,
  type EffectiveColumnWidths,
} from "../domain/effective-column-widths";
import type { LocalOnlyArea } from "./storage-areas";

export const EFFECTIVE_COLUMN_WIDTHS_STORAGE_KEY =
  "settings.effectiveColumnWidths";

export interface EffectiveColumnWidthsRepository {
  read(): Promise<EffectiveColumnWidths>;
  write(widths: EffectiveColumnWidths): Promise<void>;
}

export class ChromeStorageEffectiveColumnWidthsRepository
  implements EffectiveColumnWidthsRepository
{
  constructor(private readonly area?: LocalOnlyArea) {}

  async read(): Promise<EffectiveColumnWidths> {
    try {
      const stored = await this.storage().get(
        EFFECTIVE_COLUMN_WIDTHS_STORAGE_KEY,
      );
      return parseEffectiveColumnWidths(
        stored[EFFECTIVE_COLUMN_WIDTHS_STORAGE_KEY],
      );
    } catch {
      return {};
    }
  }

  async write(widths: EffectiveColumnWidths): Promise<void> {
    try {
      await this.storage().set({
        [EFFECTIVE_COLUMN_WIDTHS_STORAGE_KEY]: widths,
      });
    } catch {
      return;
    }
  }

  private storage(): LocalOnlyArea {
    return this.area ?? chrome.storage.local;
  }
}
