import { describe, expect, it, vi } from "vitest";
import {
  ChromeStorageProviderSignInHistory,
  SIGN_IN_HISTORY_STORAGE_KEY,
} from "../src/infrastructure/provider-sign-in-history";
import {
  purgeDurableProviderAuth,
  type DurableAuthPurgeArea,
} from "../src/infrastructure/provider-auth-durable-purge";

const NOW = 1_800_000_000_000;
const DURABLE = "configuration.provider.auth.durable";
const DURABLE_S3 = "configuration.provider.auth.durable.s3-main";

class MemoryLocalArea {
  value: Record<string, unknown> = {};
  sets = 0;
  failGet = false;
  failSet = false;
  failRemove = false;

  async get(key: string): Promise<Record<string, unknown>> {
    if (this.failGet) throw new Error("get failed");
    return { [key]: structuredClone(this.value[key]) };
  }

  async set(items: Record<string, unknown>): Promise<void> {
    this.sets += 1;
    if (this.failSet) throw new Error("set failed");
    for (const [key, value] of Object.entries(items))
      this.value[key] = structuredClone(value);
  }

  async remove(key: string): Promise<void> {
    if (this.failRemove) throw new Error("remove failed");
    delete this.value[key];
  }
}

type PurgeAreaOptions = {
  withGetKeys?: boolean;
  failGetKeys?: boolean;
  failGet?: boolean;
  failRemove?: boolean;
};

const purgeArea = (
  value: Record<string, unknown>,
  log: string[],
  options: PurgeAreaOptions = {},
): DurableAuthPurgeArea => {
  const area: DurableAuthPurgeArea = {
    get: async () => {
      if (options.failGet) throw new Error("get failed");
      return structuredClone(value);
    },
    remove: async (keys) => {
      log.push(`remove:${keys.join(",")}`);
      if (options.failRemove) throw new Error("remove failed");
      for (const key of keys) delete value[key];
    },
  };
  if (options.withGetKeys)
    area.getKeys = async () => {
      if (options.failGetKeys) throw new Error("getKeys failed");
      return Object.keys(value);
    };
  return area;
};

const historyFake = (log: string[], failRemember = false) => ({
  remember: vi.fn(async (id: string) => {
    log.push(`remember:${id}`);
    if (failRemember) throw new Error("remember failed");
  }),
});

type Fire = "onsuccess" | "onerror" | "onblocked";

const indexedDbFake = (
  options: {
    fire?: Fire;
    databases?: () => Promise<{ name: string }[]>;
    throwSync?: boolean;
  } = {},
) => {
  const deleted: string[] = [];
  const factory = {
    databases: options.databases,
    deleteDatabase(name: string) {
      deleted.push(name);
      if (options.throwSync) throw new Error("deleteDatabase threw");
      const request: Record<Fire, (() => void) | null> = {
        onsuccess: null,
        onerror: null,
        onblocked: null,
      };
      const fire = options.fire ?? "onsuccess";
      queueMicrotask(() => request[fire]?.());
      return request;
    },
  };
  return {
    deleted,
    indexedDb: factory as unknown as IDBFactory,
  };
};

describe("ChromeStorageProviderSignInHistory", () => {
  const historyWith = (value: unknown) => {
    const area = new MemoryLocalArea();
    area.value[SIGN_IN_HISTORY_STORAGE_KEY] = value;
    return { area, history: new ChromeStorageProviderSignInHistory(area) };
  };

  it("reports a provider with a recorded sign-in as signed in before", async () => {
    const { history } = historyWith({ "s3-main": 1_700_000_000_000 });
    expect(await history.signedInBefore("s3-main")).toBe(true);
  });

  it("reports a provider with no record as not signed in before", async () => {
    const { history } = historyWith({ "s3-main": 1_700_000_000_000 });
    expect(await history.signedInBefore("other")).toBe(false);
  });

  it.each([
    ["a string", "x"],
    ["null", null],
    ["an array", [1]],
    ["an entry with a malformed provider id", { Bad_Id: 1 }],
    ["a zero time", { a: 0 }],
    ["a negative time", { a: -5 }],
    ["a NaN time", { a: NaN }],
    ["an infinite time", { a: Infinity }],
    ["a string time", { a: "1700" }],
  ])(
    "treats an invalid stored value (%s) as not signed in",
    async (_, value) => {
      const { history } = historyWith(value);
      expect(await history.signedInBefore("a")).toBe(false);
      expect(await history.signedInBefore("Bad_Id")).toBe(false);
    },
  );

  it("reports not signed in when the area cannot be read", async () => {
    const { area, history } = historyWith({ a: 1 });
    area.failGet = true;
    expect(await history.signedInBefore("a")).toBe(false);
  });

  it("records a sign-in time for a provider", async () => {
    const { area, history } = historyWith("garbage");
    await history.remember("a", 5);
    expect(area.value[SIGN_IN_HISTORY_STORAGE_KEY]).toEqual({ a: 5 });
  });

  it.each([
    ["an id that is not a provider id", "Bad_Id", 5],
    ["a zero time", "a", 0],
  ])("writes nothing for %s", async (_, id, at) => {
    const { area, history } = historyWith({});
    await history.remember(id, at);
    expect(area.sets).toBe(0);
  });

  it("resolves without throwing when the write fails", async () => {
    const { area, history } = historyWith({});
    area.failSet = true;
    await expect(history.remember("a", 5)).resolves.toBeUndefined();
  });

  it("keeps the other entries when forgetting one provider", async () => {
    const { area, history } = historyWith({ a: 1, b: 2 });
    await history.forget("a");
    expect(area.value[SIGN_IN_HISTORY_STORAGE_KEY]).toEqual({ b: 2 });
  });

  it("removes the key when forgetting the last provider", async () => {
    const { area, history } = historyWith({ b: 2 });
    await history.forget("b");
    expect(SIGN_IN_HISTORY_STORAGE_KEY in area.value).toBe(false);
  });

  it("writes nothing when forgetting a provider with no record", async () => {
    const { area, history } = historyWith({ b: 2 });
    await history.forget("a");
    expect(area.sets).toBe(0);
  });

  it("resolves without throwing when forgetting fails", async () => {
    const { area, history } = historyWith({ a: 1 });
    area.failRemove = true;
    await expect(history.forget("a")).resolves.toBeUndefined();
  });
});

describe("purgeDurableProviderAuth", () => {
  it("removes the encrypted copy and its per-provider keys in one call", async () => {
    const value: Record<string, unknown> = {
      [DURABLE]: "envelope",
      [DURABLE_S3]: "envelope",
      "configuration.provider.auth.durable.Bad_Id": "envelope",
      "configuration.provider.auth.durable.": "envelope",
    };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history: historyFake(log),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(log.filter((line) => line.startsWith("remove:"))).toHaveLength(1);
    expect(value).toEqual({});
  });

  it("keeps keys that only resemble the durable keys", async () => {
    const value: Record<string, unknown> = {
      [DURABLE_S3]: "envelope",
      "configuration.provider.auth": "x",
      "configuration.provider.auth.s3-main": "x",
      "configuration.provider.auth.lastFailure": "x",
      "configuration.provider.auth.durableX": "x",
      [SIGN_IN_HISTORY_STORAGE_KEY]: "x",
      "ui.theme": "x",
    };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history: historyFake(log),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(Object.keys(value)).toEqual([
      "configuration.provider.auth",
      "configuration.provider.auth.s3-main",
      "configuration.provider.auth.lastFailure",
      "configuration.provider.auth.durableX",
      SIGN_IN_HISTORY_STORAGE_KEY,
      "ui.theme",
    ]);
  });

  it("records the sign-in before removing the copy", async () => {
    const value: Record<string, unknown> = { [DURABLE_S3]: "envelope" };
    const log: string[] = [];
    const history = historyFake(log);
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history,
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(history.remember).toHaveBeenCalledWith("s3-main", NOW);
    expect(log).toEqual(["remember:s3-main", `remove:${DURABLE_S3}`]);
  });

  it("does not record a suffix that is not a provider id", async () => {
    const value: Record<string, unknown> = {
      "configuration.provider.auth.durable.Bad_Id": "envelope",
      "configuration.provider.auth.durable.": "envelope",
    };
    const log: string[] = [];
    const history = historyFake(log);
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history,
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(history.remember).not.toHaveBeenCalled();
  });

  it("does not call remove when there are no durable keys", async () => {
    const value: Record<string, unknown> = { "ui.theme": "x" };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history: historyFake(log),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(log.some((line) => line.startsWith("remove:"))).toBe(false);
  });

  it("finds the keys through getKeys when the area has it", async () => {
    const value: Record<string, unknown> = { [DURABLE_S3]: "envelope" };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log, { withGetKeys: true, failGet: true }),
      history: historyFake(log),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(value).toEqual({});
  });

  it("finds the keys through a full read when the area has no getKeys", async () => {
    const value: Record<string, unknown> = { [DURABLE_S3]: "envelope" };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history: historyFake(log),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(value).toEqual({});
  });

  it("resolves without an IndexedDB factory and still removes the copy", async () => {
    const value: Record<string, unknown> = { [DURABLE_S3]: "envelope" };
    const log: string[] = [];
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea(value, log),
        history: historyFake(log),
        indexedDb: undefined,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
    expect(value).toEqual({});
  });

  it("deletes the secrets database when it is listed", async () => {
    const { deleted, indexedDb } = indexedDbFake({
      databases: async () => [{ name: "arw-secrets" }],
    });
    await purgeDurableProviderAuth({
      local: purgeArea({}, []),
      history: historyFake([]),
      indexedDb,
      now: () => NOW,
    });
    expect(deleted).toEqual(["arw-secrets"]);
  });

  it("leaves the secrets database alone when only other databases are listed", async () => {
    const { deleted, indexedDb } = indexedDbFake({
      databases: async () => [{ name: "other" }],
    });
    await purgeDurableProviderAuth({
      local: purgeArea({}, []),
      history: historyFake([]),
      indexedDb,
      now: () => NOW,
    });
    expect(deleted).toEqual([]);
  });

  it("deletes the secrets database when the factory cannot list databases", async () => {
    const { deleted, indexedDb } = indexedDbFake();
    await purgeDurableProviderAuth({
      local: purgeArea({}, []),
      history: historyFake([]),
      indexedDb,
      now: () => NOW,
    });
    expect(deleted).toEqual(["arw-secrets"]);
  });

  it.each(["onsuccess", "onerror", "onblocked"] as const)(
    "resolves when the database delete reports %s",
    async (fire) => {
      const { indexedDb } = indexedDbFake({ fire });
      await expect(
        purgeDurableProviderAuth({
          local: purgeArea({}, []),
          history: historyFake([]),
          indexedDb,
          now: () => NOW,
        }),
      ).resolves.toBeUndefined();
    },
  );

  it("resolves when the database delete throws synchronously", async () => {
    const { indexedDb } = indexedDbFake({ throwSync: true });
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea({}, []),
        history: historyFake([]),
        indexedDb,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
  });

  it("resolves when listing the databases rejects, and deletes nothing", async () => {
    const { deleted, indexedDb } = indexedDbFake({
      databases: () => Promise.reject(new Error("databases failed")),
    });
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea({}, []),
        history: historyFake([]),
        indexedDb,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
    expect(deleted).toEqual([]);
  });

  it("still deletes the database when getKeys rejects", async () => {
    const { deleted, indexedDb } = indexedDbFake();
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea({}, [], { withGetKeys: true, failGetKeys: true }),
        history: historyFake([]),
        indexedDb,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
    expect(deleted).toEqual(["arw-secrets"]);
  });

  it("still removes the copy when recording the sign-in rejects", async () => {
    const value: Record<string, unknown> = { [DURABLE_S3]: "envelope" };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history: historyFake(log, true),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(value).toEqual({});
  });

  it("resolves when removing the copy rejects", async () => {
    const value: Record<string, unknown> = { [DURABLE_S3]: "envelope" };
    const log: string[] = [];
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea(value, log, { failRemove: true }),
        history: historyFake(log),
        indexedDb: undefined,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
  });

  it("still deletes the database when removing the copy rejects", async () => {
    const value: Record<string, unknown> = { [DURABLE_S3]: "envelope" };
    const log: string[] = [];
    const { deleted, indexedDb } = indexedDbFake();
    await purgeDurableProviderAuth({
      local: purgeArea(value, log, { failRemove: true }),
      history: historyFake(log),
      indexedDb,
      now: () => NOW,
    });
    expect(deleted).toEqual(["arw-secrets"]);
  });

  it("removes legacy lock keys from local storage with the durable keys in one call", async () => {
    const value: Record<string, unknown> = {
      "lock.registration": 1,
      "lock.state": 1,
      "lock.turnedOff": 1,
      "lock.sealed.abc": 1,
      "lock.header.abc": 1,
      [DURABLE_S3]: "e",
      "ui.theme": "x",
      "unlock.x": 1,
      "block.x": 1,
      "ui.lock.mode": 1,
      lock: 1,
    };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history: historyFake(log),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(Object.keys(value)).toEqual([
      "ui.theme",
      "unlock.x",
      "block.x",
      "ui.lock.mode",
      "lock",
    ]);
    expect(log.filter((line) => line.startsWith("remove:"))).toHaveLength(1);
  });

  it("records the sign-in before removing the legacy lock keys", async () => {
    const value: Record<string, unknown> = {
      [DURABLE_S3]: "envelope",
      "lock.state": 1,
    };
    const log: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history: historyFake(log),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(log).toEqual([
      "remember:s3-main",
      `remove:${DURABLE_S3},lock.state`,
    ]);
  });

  it("removes only legacy lock keys locally without recording a sign-in", async () => {
    const value: Record<string, unknown> = { "lock.state": 1, "ui.theme": "x" };
    const log: string[] = [];
    const history = historyFake(log);
    await purgeDurableProviderAuth({
      local: purgeArea(value, log),
      history,
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(history.remember).not.toHaveBeenCalled();
    expect(log).toEqual(["remove:lock.state"]);
    expect(value).toEqual({ "ui.theme": "x" });
  });

  it.each([true, false])(
    "removes legacy lock keys from the session area (getKeys: %s)",
    async (withGetKeys) => {
      const sessionValue: Record<string, unknown> = {
        "lock.browserSession": 1,
        "lock.challenge": 1,
        "lock.vault.entry": 1,
        "ui.lockscreen": 1,
        other: 1,
      };
      const sessionLog: string[] = [];
      const localValue: Record<string, unknown> = { "ui.theme": "x" };
      const localLog: string[] = [];
      await purgeDurableProviderAuth({
        local: purgeArea(localValue, localLog),
        session: purgeArea(sessionValue, sessionLog, { withGetKeys }),
        history: historyFake([]),
        indexedDb: undefined,
        now: () => NOW,
      });
      expect(Object.keys(sessionValue)).toEqual(["ui.lockscreen", "other"]);
      expect(sessionLog).toEqual([
        "remove:lock.browserSession,lock.challenge,lock.vault.entry",
      ]);
      expect(localLog).toEqual([]);
      expect(localValue).toEqual({ "ui.theme": "x" });
    },
  );

  it("does not call remove on the session area when it has no lock key", async () => {
    const sessionLog: string[] = [];
    await purgeDurableProviderAuth({
      local: purgeArea({}, []),
      session: purgeArea({ other: 1 }, sessionLog, { withGetKeys: true }),
      history: historyFake([]),
      indexedDb: undefined,
      now: () => NOW,
    });
    expect(sessionLog).toEqual([]);
  });

  it("still removes the local keys and deletes the database when the session cannot be read", async () => {
    const value: Record<string, unknown> = {
      [DURABLE_S3]: "envelope",
      "lock.state": 1,
    };
    const log: string[] = [];
    const { deleted, indexedDb } = indexedDbFake();
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea(value, log),
        session: purgeArea({ "lock.browserSession": 1 }, [], {
          failGet: true,
        }),
        history: historyFake(log),
        indexedDb,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
    expect(value).toEqual({});
    expect(deleted).toEqual(["arw-secrets"]);
  });

  it("still removes the local keys and deletes the database when removing session keys fails", async () => {
    const value: Record<string, unknown> = {
      [DURABLE_S3]: "envelope",
      "lock.state": 1,
    };
    const log: string[] = [];
    const { deleted, indexedDb } = indexedDbFake();
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea(value, log),
        session: purgeArea({ "lock.browserSession": 1 }, [], {
          withGetKeys: true,
          failRemove: true,
        }),
        history: historyFake(log),
        indexedDb,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
    expect(value).toEqual({});
    expect(deleted).toEqual(["arw-secrets"]);
  });

  it("still removes the session lock keys and deletes the database when the local area cannot be read", async () => {
    const sessionValue: Record<string, unknown> = {
      "lock.browserSession": 1,
      "ui.lockscreen": 1,
    };
    const sessionLog: string[] = [];
    const { deleted, indexedDb } = indexedDbFake();
    await expect(
      purgeDurableProviderAuth({
        local: purgeArea({ "lock.state": 1 }, [], { failGet: true }),
        session: purgeArea(sessionValue, sessionLog, { withGetKeys: true }),
        history: historyFake([]),
        indexedDb,
        now: () => NOW,
      }),
    ).resolves.toBeUndefined();
    expect(sessionValue).toEqual({ "ui.lockscreen": 1 });
    expect(deleted).toEqual(["arw-secrets"]);
  });
});
