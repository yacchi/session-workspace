import { describe, expect, it } from "vitest";
import {
  ChromeStorageTagSelectionRepository,
  TAG_SELECTION_STORAGE_KEY,
} from "../src/infrastructure/tag-selection-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import { MAX_TAG_RULES } from "../src/domain/ui-settings";

type Backing = Record<string, unknown>;

const fakeArea = (backing: Backing = {}) => {
  const area = {
    get: async (key: string) => (key in backing ? { [key]: backing[key] } : {}),
    set: async (items: Record<string, unknown>) => {
      Object.assign(backing, items);
    },
    remove: async (key: string) => {
      delete backing[key];
    },
  };
  return area;
};

const repositoryWith = (value: unknown) => {
  const backing: Backing = { [TAG_SELECTION_STORAGE_KEY]: value };
  return new ChromeStorageTagSelectionRepository(
    fakeArea(backing) as LocalOnlyArea,
  );
};

describe("ChromeStorageTagSelectionRepository.read", () => {
  it.each([undefined, "admin", 3, { 0: "admin" }])(
    "answers [] when the stored value is %j",
    async (value) => {
      const repository = new ChromeStorageTagSelectionRepository(
        fakeArea(
          value === undefined ? {} : { [TAG_SELECTION_STORAGE_KEY]: value },
        ) as LocalOnlyArea,
      );
      expect(await repository.read()).toEqual([]);
    },
  );

  it("drops invalid elements one by one and keeps the order", async () => {
    const repository = repositoryWith([
      "admin",
      "BAD TAG",
      3,
      "",
      "provider-a",
    ]);
    expect(await repository.read()).toEqual(["admin", "provider-a"]);
  });

  it("drops a later duplicate", async () => {
    const repository = repositoryWith(["a", "b", "a"]);
    expect(await repository.read()).toEqual(["a", "b"]);
  });

  it("keeps at most MAX_TAG_RULES valid tags", async () => {
    const tags = Array.from({ length: 40 }, (_, index) => `t${index}`);
    const repository = repositoryWith(tags);
    const read = await repository.read();
    expect(read).toHaveLength(MAX_TAG_RULES);
    expect(read).toEqual(tags.slice(0, MAX_TAG_RULES));
  });

  it("does not count invalid elements or duplicates toward the cap", async () => {
    const valid = Array.from(
      { length: MAX_TAG_RULES },
      (_, index) => `t${index}`,
    );
    const repository = repositoryWith(["BAD TAG", "t0", 7, ...valid]);
    expect(await repository.read()).toEqual(valid);
  });

  it("answers [] when get throws synchronously or rejects", async () => {
    const throwing = new ChromeStorageTagSelectionRepository({
      get: () => {
        throw new Error("x");
      },
      set: async () => undefined,
      remove: async () => undefined,
    } as unknown as LocalOnlyArea);
    const rejecting = new ChromeStorageTagSelectionRepository({
      get: () => Promise.reject(new Error("x")),
      set: async () => undefined,
      remove: async () => undefined,
    } as unknown as LocalOnlyArea);
    expect(await throwing.read()).toEqual([]);
    expect(await rejecting.read()).toEqual([]);
  });
});

describe("ChromeStorageTagSelectionRepository.write", () => {
  it("stores a copy of the tags under the literal key with one set", async () => {
    const backing: Backing = {};
    const calls: Record<string, unknown>[] = [];
    const area = {
      get: async (key: string) => ({ [key]: backing[key] }),
      set: async (items: Record<string, unknown>) => {
        calls.push(items);
        Object.assign(backing, items);
      },
      remove: async () => undefined,
    } as unknown as LocalOnlyArea;
    const repository = new ChromeStorageTagSelectionRepository(area);
    const input = ["a", "b"];

    await repository.write(input);

    expect(calls).toEqual([{ "settings.popupTagSelection": ["a", "b"] }]);
    const stored = backing["settings.popupTagSelection"];
    expect(Array.isArray(stored)).toBe(true);
    expect(stored).not.toBe(input);
  });

  it("stores an empty array for an empty selection", async () => {
    const backing: Backing = {};
    const repository = new ChromeStorageTagSelectionRepository(
      fakeArea(backing) as LocalOnlyArea,
    );
    await repository.write([]);
    expect(backing[TAG_SELECTION_STORAGE_KEY]).toEqual([]);
  });

  it("resolves when set throws or rejects", async () => {
    const throwing = new ChromeStorageTagSelectionRepository({
      get: async () => ({}),
      set: () => {
        throw new Error("x");
      },
      remove: async () => undefined,
    } as unknown as LocalOnlyArea);
    const rejecting = new ChromeStorageTagSelectionRepository({
      get: async () => ({}),
      set: () => Promise.reject(new Error("x")),
      remove: async () => undefined,
    } as unknown as LocalOnlyArea);
    await expect(throwing.write(["a"])).resolves.toBeUndefined();
    await expect(rejecting.write(["a"])).resolves.toBeUndefined();
  });
});
