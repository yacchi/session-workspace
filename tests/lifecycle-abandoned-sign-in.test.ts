import { describe, expect, it } from "vitest";
import {
  acceptedLifecycleAction,
  awaitingSignInLifecycleAction,
  settledLifecycleAction,
  type LifecycleActionRecord,
} from "../src/domain/lifecycle";
import {
  extractIdentitySlotKey,
  type IdentitySlotKey,
} from "../src/domain/session";
import { ChromeStorageLifecycleActionRepository } from "../src/infrastructure/lifecycle-repository";

const ACTION_KEY = "lifecycle.actions";

class MemoryArea {
  value: Record<string, unknown> = {};
  sets = 0;
  failGet = false;
  failSet = false;
  async get(key: string): Promise<Record<string, unknown>> {
    if (this.failGet) throw new Error("get failed");
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    if (this.failSet) throw new Error("set failed");
    this.sets += 1;
    Object.assign(this.value, structuredClone(value));
  }
}

const slotKey: IdentitySlotKey = extractIdentitySlotKey(
  "https://source-slot.us-east-1.console.aws.amazon.com/",
)!;

const accepted = (operationId: string): LifecycleActionRecord =>
  acceptedLifecycleAction({
    operationId,
    kind: "START_SIGN_OUT",
    targetIdentitySlotKey: slotKey,
    activationEpoch: 1,
    acceptedAt: 1_000,
  });
const awaiting = (operationId: string): LifecycleActionRecord =>
  awaitingSignInLifecycleAction(accepted(operationId), 1_000);

const storeItems = (area: MemoryArea, items: LifecycleActionRecord[]) => {
  area.value[ACTION_KEY] = { schemaVersion: 1, items };
};

describe("settleAbandonedSignIns", () => {
  it("settles a stored awaiting sign-in as failed", async () => {
    const area = new MemoryArea();
    const repo = new ChromeStorageLifecycleActionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    storeItems(area, [awaiting("op-a")]);

    await repo.settleAbandonedSignIns(2_000);

    const [record] = await repo.read(2_000);
    expect(record).toMatchObject({
      operationId: "op-a",
      state: "failed",
      failureCode: "ISSUE_DECLINED",
      settledAt: 2_000,
    });
  });

  it("leaves pending, completed and failed records exactly as they were", async () => {
    const area = new MemoryArea();
    const repo = new ChromeStorageLifecycleActionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const pending = accepted("op-pending");
    const completed = settledLifecycleAction(
      accepted("op-completed"),
      { state: "completed" },
      1_500,
    );
    const failed = settledLifecycleAction(
      accepted("op-failed"),
      { state: "failed", failureCode: "FORM_STALE" },
      1_500,
    );
    storeItems(area, [pending, completed, failed, awaiting("op-awaiting")]);

    await repo.settleAbandonedSignIns(2_000);

    const after = await repo.read(2_000);
    expect(after.find((r) => r.operationId === "op-pending")).toEqual(pending);
    expect(after.find((r) => r.operationId === "op-completed")).toEqual(
      completed,
    );
    expect(after.find((r) => r.operationId === "op-failed")).toEqual(failed);
    expect(after.find((r) => r.operationId === "op-awaiting")?.state).toBe(
      "failed",
    );
  });

  it("writes nothing when no record is awaiting a sign-in", async () => {
    const area = new MemoryArea();
    const repo = new ChromeStorageLifecycleActionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    storeItems(area, [accepted("op-pending")]);

    await repo.settleAbandonedSignIns(2_000);

    expect(area.sets).toBe(0);
  });

  it("writes nothing when the store is empty", async () => {
    const area = new MemoryArea();
    const repo = new ChromeStorageLifecycleActionRepository(
      area as unknown as chrome.storage.StorageArea,
    );

    await repo.settleAbandonedSignIns(2_000);

    expect(area.sets).toBe(0);
  });

  it("is ordered before a save queued after it, so a new press is not swept", async () => {
    const area = new MemoryArea();
    const repo = new ChromeStorageLifecycleActionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    storeItems(area, [awaiting("op-old")]);
    const freshPress = awaiting("op-fresh");

    const sweep = repo.settleAbandonedSignIns(2_000);
    const saved = repo.save(freshPress, 2_000);
    await Promise.all([sweep, saved]);

    const after = await repo.read(2_000);
    expect(after.find((r) => r.operationId === "op-old")?.state).toBe("failed");
    expect(after.find((r) => r.operationId === "op-fresh")?.state).toBe(
      "awaiting-sign-in",
    );
  });

  it("resolves without rejecting when reading the store throws, and later saves still work", async () => {
    const area = new MemoryArea();
    const repo = new ChromeStorageLifecycleActionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    storeItems(area, [awaiting("op-a")]);
    area.failGet = true;

    await expect(repo.settleAbandonedSignIns(2_000)).resolves.toBeUndefined();

    area.failGet = false;
    await repo.save(accepted("op-later"), 2_000);
    const after = await repo.read(2_000);
    expect(after.map((r) => r.operationId)).toContain("op-later");
  });

  it("resolves without rejecting when writing the store throws, and later saves still work", async () => {
    const area = new MemoryArea();
    const repo = new ChromeStorageLifecycleActionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    storeItems(area, [awaiting("op-a")]);
    area.failSet = true;

    await expect(repo.settleAbandonedSignIns(2_000)).resolves.toBeUndefined();

    area.failSet = false;
    await repo.save(accepted("op-later"), 2_000);
    const after = await repo.read(2_000);
    expect(after.map((r) => r.operationId)).toContain("op-later");
  });
});
