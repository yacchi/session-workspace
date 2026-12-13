import { describe, expect, it } from "vitest";
import {
  SplitProviderAuthRuntimeStore,
  type ProviderAuthLastFailure,
} from "../src/infrastructure/provider-auth-runtime-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

const LAST_FAILURE_KEY = "configuration.provider.auth.lastFailure";
const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

class SlowArea {
  value: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    const snapshot = structuredClone(this.value[key]);
    await wait();
    return snapshot === undefined ? {} : { [key]: snapshot };
  }

  async set(items: Record<string, unknown>): Promise<void> {
    await wait();
    Object.assign(this.value, structuredClone(items));
  }

  async remove(key: string): Promise<void> {
    await wait();
    delete this.value[key];
  }
}

const failureFor = (providerId: string): ProviderAuthLastFailure => ({
  schemaVersion: 1 as const,
  providerId,
  code: "AUTHORIZATION_EXPIRED",
  at: 123,
});

const setup = () => {
  const session = new SlowArea();
  const local = new SlowArea();
  const store = new SplitProviderAuthRuntimeStore(
    session as unknown as LocalOnlyArea,
    local as unknown as LocalOnlyArea,
  );
  return { local, store };
};

describe("last failures of two providers", () => {
  it("keeps both failures when written concurrently", async () => {
    const { local, store } = setup();
    const fa = failureFor("provider-a");
    const fb = failureFor("provider-b");
    await Promise.all([
      store.for("provider-a").writeLastFailure(fa),
      store.for("provider-b").writeLastFailure(fb),
    ]);
    expect(local.value[LAST_FAILURE_KEY]).toEqual({
      "provider-a": fa,
      "provider-b": fb,
    });
  });

  it("keeps the other provider's failure when one provider clears while another writes", async () => {
    const { local, store } = setup();
    const fa = failureFor("provider-a");
    const fb = failureFor("provider-b");
    local.value[LAST_FAILURE_KEY] = { "provider-a": fa };
    await Promise.all([
      store.for("provider-a").clear(),
      store.for("provider-b").writeLastFailure(fb),
    ]);
    expect(local.value[LAST_FAILURE_KEY]).toEqual({ "provider-b": fb });
  });

  it("rejects an invalid failure and leaves the area untouched", async () => {
    const { local, store } = setup();
    const fa = failureFor("provider-a");
    local.value[LAST_FAILURE_KEY] = { "provider-a": fa };
    await expect(
      store
        .for("provider-b")
        .writeLastFailure({ ...failureFor("provider-b"), code: "bad" }),
    ).rejects.toThrow("Invalid provider auth failure");
    expect(local.value[LAST_FAILURE_KEY]).toEqual({ "provider-a": fa });
  });

  it("rejects when storage fails and still accepts a later write", async () => {
    const { local, store } = setup();
    const repository = store.for("provider-a");
    const originalSet = local.set.bind(local);
    local.set = async () => {
      throw new Error("quota");
    };
    await expect(
      repository.writeLastFailure(failureFor("provider-a")),
    ).rejects.toThrow("quota");
    local.set = originalSet;
    const fa = failureFor("provider-a");
    await repository.writeLastFailure(fa);
    expect(local.value[LAST_FAILURE_KEY]).toEqual({ "provider-a": fa });
  });
});
