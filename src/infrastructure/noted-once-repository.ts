import type { LocalOnlyArea } from "./storage-areas";
import { writeInTurn } from "./write-in-turn";

export const NOTED_ONCE_STORAGE_KEY = "sessions.notedOnce";
export const MAX_NOTED_ONCE = 256;

export interface NotedOnceStore {
  first(key: string): Promise<boolean>;
}

export class MemoryNotedOnceStore implements NotedOnceStore {
  private readonly seen = new Set<string>();

  first(key: string): Promise<boolean> {
    if (this.seen.has(key)) return Promise.resolve(false);
    this.seen.add(key);
    return Promise.resolve(true);
  }
}

export class ChromeSessionNotedOnceRepository implements NotedOnceStore {
  constructor(
    private readonly area: LocalOnlyArea = chrome.storage.session,
    private readonly limit: number = MAX_NOTED_ONCE,
  ) {}

  async first(key: string): Promise<boolean> {
    let fresh = true;
    await writeInTurn(NOTED_ONCE_STORAGE_KEY, async () => {
      try {
        const stored = (await this.area.get(NOTED_ONCE_STORAGE_KEY))[
          NOTED_ONCE_STORAGE_KEY
        ];
        const noted = Array.isArray(stored)
          ? stored.filter((item): item is string => typeof item === "string")
          : [];
        if (noted.includes(key)) {
          fresh = false;
          return;
        }
        await this.area.set({
          [NOTED_ONCE_STORAGE_KEY]: [...noted, key].slice(-this.limit),
        });
      } catch {
        return;
      }
    });
    return fresh;
  }
}
