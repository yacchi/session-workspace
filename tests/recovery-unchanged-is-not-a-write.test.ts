import { describe, expect, it } from "vitest";
import {
  createRecovery,
  TAB_RECOVERY_SCHEMA_VERSION,
  type TabRecoveryState,
} from "../src/domain/lifecycle";
import { extractIdentitySlotKey } from "../src/domain/session";
import { ChromeStorageRecoveryRepository } from "../src/infrastructure/lifecycle-repository";

const RECOVERY_KEY = "session.recovery";

const area = (initial?: unknown) => {
  const store: Record<string, unknown> = {};
  if (initial !== undefined)
    store[RECOVERY_KEY] = JSON.parse(JSON.stringify(initial));
  const writes: string[] = [];
  return {
    store,
    writes,
    get: async (key: string) => ({ [key]: store[key] }),
    set: async (values: Record<string, unknown>) => {
      writes.push(...Object.keys(values));
      Object.assign(store, JSON.parse(JSON.stringify(values)));
    },
    remove: async (key: string) => {
      delete store[key];
    },
  };
};

const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const recovery = createRecovery({
  operationId: "recovery",
  tabId: 7,
  targetProfileName: "working",
  targetIdentitySlotKey: targetKey,
  generationBefore: 2,
  activationEpochBefore: 4,
  returnUrl:
    "https://target-slot.us-east-1.console.aws.amazon.com/service/page",
  capturedAt: 100,
});
const tab: TabRecoveryState = {
  schemaVersion: TAB_RECOVERY_SCHEMA_VERSION,
  tabId: 7,
  identitySlotKey: targetKey,
  capturedUrl: recovery.returnUrl,
  capturedAt: 100,
  expiresAt: recovery.expiresAt,
  expiredAtActivationEpoch: 4,
  restorePending: false,
  lastReloadedActivationEpoch: null,
  lastReloadedAt: null,
  lastExpiredObservationAt: 100,
};
const stored = { schemaVersion: 1, recoveries: [recovery], tabs: [tab] };
const now = 1_000;
const reversed = (value: object) =>
  Object.fromEntries(Object.entries(value).reverse());

describe("recovery mutations write only when the stored root changes", () => {
  it("skips the write when nothing is stored and the callback removes a missing tab", async () => {
    const storage = area();
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate((state) => {
      state.tabs = state.tabs.filter((item) => item.tabId !== 9);
    }, now);
    expect(storage.writes).toEqual([]);
    expect(RECOVERY_KEY in storage.store).toBe(false);
  });

  it("writes when nothing is stored and the callback adds a recovery", async () => {
    const storage = area();
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate((state) => {
      state.recoveries.push(recovery);
    }, now);
    expect(storage.writes).toEqual([RECOVERY_KEY]);
    expect(storage.store[RECOVERY_KEY]).toEqual({
      schemaVersion: 1,
      recoveries: [recovery],
      tabs: [],
    });
  });

  it("returns the callback result and writes nothing when the state is unchanged", async () => {
    const storage = area(stored);
    const repository = new ChromeStorageRecoveryRepository(storage);
    const result = await repository.mutate(() => "kept", now);
    expect(result).toBe("kept");
    expect(storage.writes).toEqual([]);
    expect(storage.store[RECOVERY_KEY]).toEqual(stored);
  });

  it("returns an async callback result and writes nothing when the state is unchanged", async () => {
    const storage = area(stored);
    const repository = new ChromeStorageRecoveryRepository(storage);
    const result = await repository.mutate(async () => 42, now);
    expect(result).toBe(42);
    expect(storage.writes).toEqual([]);
  });

  it("treats a stored root with reordered keys as unchanged", async () => {
    const reorderedStored = {
      tabs: [reversed(tab)],
      recoveries: [reversed(recovery)],
      schemaVersion: 1,
    };
    const storage = area(reorderedStored);
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate(() => undefined, now);
    expect(storage.writes).toEqual([]);
  });

  it("writes when a callback removes the only tab", async () => {
    const storage = area(stored);
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate((state) => {
      state.tabs = state.tabs.filter((item) => item.tabId !== 7);
    }, now);
    expect(storage.writes).toHaveLength(1);
    expect(storage.store[RECOVERY_KEY]).toEqual({
      schemaVersion: 1,
      recoveries: [recovery],
      tabs: [],
    });
  });

  it("writes when a callback changes a tab field", async () => {
    const storage = area(stored);
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate((state) => {
      state.tabs[0].restorePending = true;
    }, now);
    expect(storage.writes).toHaveLength(1);
    expect(
      (storage.store[RECOVERY_KEY] as { tabs: TabRecoveryState[] }).tabs[0]
        .restorePending,
    ).toBe(true);
  });

  it("writes the cleaned root when a stored recovery has expired", async () => {
    const storage = area({
      schemaVersion: 1,
      recoveries: [recovery],
      tabs: [],
    });
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate(() => undefined, recovery.expiresAt);
    expect(storage.writes).toHaveLength(1);
    expect(storage.store[RECOVERY_KEY]).toEqual({
      schemaVersion: 1,
      recoveries: [],
      tabs: [],
    });
  });

  it("replaces an unreadable stored root with the empty root", async () => {
    const storage = area({ schemaVersion: 1, recoveries: "x", tabs: [] });
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate(() => undefined, now);
    expect(storage.writes).toHaveLength(1);
    expect(storage.store[RECOVERY_KEY]).toEqual({
      schemaVersion: 1,
      recoveries: [],
      tabs: [],
    });
  });

  it("writes once across an add followed by an unchanged call", async () => {
    const storage = area();
    const repository = new ChromeStorageRecoveryRepository(storage);
    await repository.mutate((state) => {
      state.recoveries.push(recovery);
    }, now);
    await repository.mutate(() => undefined, now);
    expect(storage.writes).toHaveLength(1);
  });
});
