import { describe, expect, it } from "vitest";
import { lifecycleActionLine } from "../src/application/lifecycle-view-controller";
import {
  acceptedLifecycleAction,
  awaitingSignInLifecycleAction,
  LIFECYCLE_ACTION_TTL_MS,
  LIFECYCLE_AWAITING_SIGN_IN_TTL_MS,
  settledLifecycleAction,
  validateLifecycleAction,
  type LifecycleActionRecord,
} from "../src/domain/lifecycle";
import {
  extractIdentitySlotKey,
  type IdentitySlotKey,
} from "../src/domain/session";
import { ChromeStorageLifecycleActionRepository } from "../src/infrastructure/lifecycle-repository";

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

const slot = (name: string): IdentitySlotKey =>
  extractIdentitySlotKey(`https://${name}.us-east-1.console.aws.amazon.com/`)!;

const pendingAct = acceptedLifecycleAction({
  operationId: "op-1",
  kind: "START_HARD_REACTIVATION",
  targetIdentitySlotKey: slot("target-slot"),
  activationEpoch: 1,
  acceptedAt: 1_000,
});
const awaiting = awaitingSignInLifecycleAction(pendingAct, 2_000);

describe("awaiting sign-in state", () => {
  it("gives a waiting act the sign-in TTL rather than the answer TTL", () => {
    expect(awaiting.state).toBe("awaiting-sign-in");
    expect(awaiting.expiresAt).toBe(2_000 + LIFECYCLE_AWAITING_SIGN_IN_TTL_MS);
    expect(awaiting.expiresAt).toBe(2_000 + LIFECYCLE_AWAITING_SIGN_IN_TTL_MS);
  });

  it("keeps a waiting act's expiry when it is asked to wait again", () => {
    expect(awaitingSignInLifecycleAction(awaiting, 9_000)).toEqual(awaiting);
  });

  it("does not move a completed act back to waiting", () => {
    const completed = settledLifecycleAction(
      pendingAct,
      { state: "completed" },
      5_000,
    );
    expect(awaitingSignInLifecycleAction(completed, 9_000)).toEqual(completed);
  });

  it("lets the resumed act settle the same record as completed", () => {
    const settled = settledLifecycleAction(
      awaiting,
      { state: "completed" },
      1_500_000,
    );
    expect(settled.state).toBe("completed");
    expect(settled.settledAt).toBe(1_500_000);
    expect(settled.failureCode).toBeNull();
    expect(settled.expiresAt).toBe(1_500_000 + LIFECYCLE_ACTION_TTL_MS);
  });

  it("lets the resumed act settle the same record as failed, with its code", () => {
    const settled = settledLifecycleAction(
      awaiting,
      { state: "failed", failureCode: "SOURCE_UNAVAILABLE" },
      1_500_000,
    );
    expect(settled.state).toBe("failed");
    expect(settled.failureCode).toBe("SOURCE_UNAVAILABLE");
    expect(settled.expiresAt).toBe(1_500_000 + LIFECYCLE_ACTION_TTL_MS);
  });

  it("keeps the first answer when a settled act is settled again", () => {
    const failed = settledLifecycleAction(
      awaiting,
      { state: "failed", failureCode: "SOURCE_UNAVAILABLE" },
      5_000,
    );
    const again = settledLifecycleAction(failed, { state: "completed" }, 6_000);
    expect(again.state).toBe("failed");
    expect(again.settledAt).toBe(5_000);
  });

  it("accepts a well-formed waiting record", () => {
    expect(validateLifecycleAction(awaiting)).toBe(true);
  });

  it("rejects a waiting record that carries a settled time", () => {
    expect(validateLifecycleAction({ ...awaiting, settledAt: 3_000 })).toBe(
      false,
    );
  });

  it("rejects a waiting record that carries a failure code", () => {
    expect(
      validateLifecycleAction({
        ...awaiting,
        failureCode: "SOURCE_UNAVAILABLE",
      }),
    ).toBe(false);
  });

  it("rejects a state name that does not exist", () => {
    expect(validateLifecycleAction({ ...pendingAct, state: "awaiting" })).toBe(
      false,
    );
  });

  it("still reads a waiting record back after the answer TTL has passed", async () => {
    const repo = new ChromeStorageLifecycleActionRepository(
      new MemoryArea() as unknown as chrome.storage.StorageArea,
    );
    await repo.save(awaiting, 2_000);
    const readBack: LifecycleActionRecord[] = await repo.read(
      2_000 + LIFECYCLE_ACTION_TTL_MS + 1,
    );
    expect(readBack).toEqual([awaiting]);
  });
});

describe("awaiting sign-in copy", () => {
  const row = (
    kind: "START_SIGN_OUT" | "START_HARD_REACTIVATION",
  ): Parameters<typeof lifecycleActionLine>[0] => ({
    targetRowId: slot("target-slot"),
    target: { identitySlotKey: slot("target-slot"), activationEpoch: 1 },
    kind,
    state: "awaiting-sign-in",
    failureCode: null,
    retry: true,
  });

  it("says a resume needs a sign-in in Japanese, with no retry sentence", () => {
    expect(lifecycleActionLine(row("START_HARD_REACTIVATION"), "ja")).toBe(
      "再開するには IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると、再開を続けます。",
    );
  });

  it("says a resume needs a sign-in in English, with no retry sentence", () => {
    expect(lifecycleActionLine(row("START_HARD_REACTIVATION"), "en")).toBe(
      "Resuming needs a sign-in to IAM Identity Center. Approve it in the window that opened, and resuming continues.",
    );
  });

  it("says a sign-out needs a sign-in in Japanese", () => {
    expect(lifecycleActionLine(row("START_SIGN_OUT"), "ja")).toBe(
      "サインアウトするには IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると、サインアウトを続けます。",
    );
  });

  it("says a sign-out needs a sign-in in English", () => {
    expect(lifecycleActionLine(row("START_SIGN_OUT"), "en")).toBe(
      "Signing out needs a sign-in to IAM Identity Center. Approve it in the window that opened, and signing out continues.",
    );
  });
});
