import { describe, expect, it, vi } from "vitest";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import {
  MAX_TRACKED_TABS,
  TAB_LOADED_STORAGE_KEY,
  TabLoadedRepository,
} from "../src/infrastructure/tab-loaded-repository";

const fakeArea = (store: Record<string, unknown>): LocalOnlyArea => ({
  get: async (key) => {
    const snapshot = structuredClone(store[key]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    return snapshot === undefined ? {} : { [key]: snapshot };
  },
  set: async (items) => {
    await new Promise((resolve) => setTimeout(resolve, 0));
    Object.assign(store, items);
  },
  remove: async (key) => {
    delete store[key];
  },
});

const stored = (store: Record<string, unknown>) =>
  store[TAB_LOADED_STORAGE_KEY];

describe("TabLoadedRepository", () => {
  it("keeps a concurrent note and forget from overwriting each other", async () => {
    const store: Record<string, unknown> = {
      [TAB_LOADED_STORAGE_KEY]: { "9": 100 },
    };
    const repository = new TabLoadedRepository(fakeArea(store));

    await Promise.all([repository.note(7, 200), repository.forget(9)]);

    expect(stored(store)).toEqual({ "7": 200 });
  });

  it("keeps every concurrent note", async () => {
    const store: Record<string, unknown> = {};
    const repository = new TabLoadedRepository(fakeArea(store));

    await Promise.all([
      repository.note(1, 10),
      repository.note(2, 20),
      repository.note(3, 30),
    ]);

    expect(stored(store)).toEqual({ "1": 10, "2": 20, "3": 30 });
  });

  it("keeps the newest tabs by timestamp when over the cap", async () => {
    const entries: Record<string, number> = {};
    for (let id = MAX_TRACKED_TABS; id >= 1; id -= 1) {
      entries[String(id)] = id * 10;
    }
    const store: Record<string, unknown> = {
      [TAB_LOADED_STORAGE_KEY]: entries,
    };
    const repository = new TabLoadedRepository(fakeArea(store));

    await repository.note(99, 5000);

    const kept = stored(store) as Record<string, number>;
    expect(Object.keys(kept)).toHaveLength(MAX_TRACKED_TABS);
    expect(kept["99"]).toBe(5000);
    expect(kept["1"]).toBeUndefined();
    expect(kept["2"]).toBe(20);
    expect(kept["50"]).toBe(500);
  });

  it("drops a newly noted tab that is older than every kept tab when full", async () => {
    const entries: Record<string, number> = {};
    for (let id = 1; id <= MAX_TRACKED_TABS; id += 1) {
      entries[String(id)] = id * 10;
    }
    const store: Record<string, unknown> = {
      [TAB_LOADED_STORAGE_KEY]: entries,
    };
    const repository = new TabLoadedRepository(fakeArea(store));

    await repository.note(77, 5);

    const kept = stored(store) as Record<string, number>;
    expect(Object.keys(kept)).toHaveLength(MAX_TRACKED_TABS);
    expect(kept["77"]).toBeUndefined();
  });

  it("reads only entries with safe integer keys and numeric values", async () => {
    const store: Record<string, unknown> = {
      [TAB_LOADED_STORAGE_KEY]: {
        "5": 1,
        abc: 2,
        "1.5": 3,
        "6": "x",
        "7": 8,
      },
    };
    const repository = new TabLoadedRepository(fakeArea(store));

    expect(await repository.read()).toEqual(
      new Map([
        [5, 1],
        [7, 8],
      ]),
    );
  });

  it("does not write when forgetting an untracked tab", async () => {
    const store: Record<string, unknown> = {
      [TAB_LOADED_STORAGE_KEY]: { "9": 100 },
    };
    const area = fakeArea(store);
    const set = vi.spyOn(area, "set");
    const repository = new TabLoadedRepository(area);

    await repository.forget(42);

    expect(set).not.toHaveBeenCalled();
    expect(stored(store)).toEqual({ "9": 100 });
  });

  it("resolves without rejecting when storage fails", async () => {
    const failing: LocalOnlyArea = {
      get: () => Promise.reject(new Error("storage unavailable")),
      set: () => Promise.reject(new Error("storage unavailable")),
      remove: () => Promise.reject(new Error("storage unavailable")),
    };
    const repository = new TabLoadedRepository(failing);

    expect(await repository.read()).toEqual(new Map());
    await expect(repository.note(1, 10)).resolves.toBeUndefined();
    await expect(repository.forget(1)).resolves.toBeUndefined();
  });
});
