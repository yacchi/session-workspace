import type { LocalOnlyArea } from "./storage-areas";
import { writeInTurn } from "./write-in-turn";

export const TAB_LOADED_STORAGE_KEY = "sessions.tabLoadedAt";
export const MAX_TRACKED_TABS = 50;

export class TabLoadedRepository {
  private readonly area: LocalOnlyArea;

  constructor(area: LocalOnlyArea) {
    this.area = area;
  }

  async read(): Promise<Map<number, number>> {
    try {
      const stored = (await this.area.get(TAB_LOADED_STORAGE_KEY))[
        TAB_LOADED_STORAGE_KEY
      ] as Record<string, unknown> | undefined;
      return new Map(
        Object.entries(stored ?? {}).flatMap(([id, at]) =>
          Number.isSafeInteger(Number(id)) && typeof at === "number"
            ? [[Number(id), at] as [number, number]]
            : [],
        ),
      );
    } catch {
      return new Map();
    }
  }

  note(tabId: number, at: number): Promise<void> {
    return writeInTurn(TAB_LOADED_STORAGE_KEY, async () => {
      try {
        const current = await this.read();
        current.set(tabId, at);
        const kept = [...current.entries()]
          .sort((left, right) => left[1] - right[1])
          .slice(-MAX_TRACKED_TABS);
        await this.area.set({
          [TAB_LOADED_STORAGE_KEY]: Object.fromEntries(
            kept.map(([id, time]) => [String(id), time]),
          ),
        });
      } catch {
        return;
      }
    });
  }

  forget(tabId: number): Promise<void> {
    return writeInTurn(TAB_LOADED_STORAGE_KEY, async () => {
      try {
        const current = await this.read();
        if (!current.delete(tabId)) return;
        await this.area.set({
          [TAB_LOADED_STORAGE_KEY]: Object.fromEntries(
            [...current].map(([id, time]) => [String(id), time]),
          ),
        });
      } catch {
        return;
      }
    });
  }
}
