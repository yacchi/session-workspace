import {
  KEEP_WARM_INTERVAL_MS,
  startKeepWarm,
  type KeepWarmDeps,
} from "../src/background/keep-warm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fakeDeps = (
  queryState: KeepWarmDeps["queryState"],
  ping: KeepWarmDeps["ping"] = () => Promise.resolve({}),
) => ({
  ping: vi.fn<KeepWarmDeps["ping"]>(ping),
  queryState: vi.fn<KeepWarmDeps["queryState"]>(queryState),
});

const collectUnhandled = () => {
  const reasons: unknown[] = [];
  const listener = (reason: unknown): void => {
    reasons.push(reason);
  };
  process.on("unhandledRejection", listener);
  return {
    reasons,
    release: () => {
      process.off("unhandledRejection", listener);
    },
  };
};

const flushRealTimers = async (): Promise<void> => {
  vi.useRealTimers();
  await new Promise<void>((resolve) => setImmediate(resolve));
};

describe("the worker stays warm only while in use", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("an active browser at boot pings once per interval, the first one a full interval after the start", async () => {
    const deps = fakeDeps(() => Promise.resolve("active"));
    startKeepWarm(deps);
    await vi.advanceTimersByTimeAsync(0);
    expect(deps.ping).toHaveBeenCalledTimes(0);
    await vi.advanceTimersByTimeAsync(KEEP_WARM_INTERVAL_MS);
    expect(deps.ping).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
    expect(deps.ping).toHaveBeenCalledTimes(4);
    expect(deps.queryState).toHaveBeenCalledTimes(1);
    const [seconds] = deps.queryState.mock.calls[0];
    expect(seconds).toBeGreaterThan(0);
    expect(seconds).toBeLessThanOrEqual(60);
  });

  it.each(["idle", "locked"] as const)(
    "a browser that is %s at boot pings nothing and holds no timer",
    async (state) => {
      const deps = fakeDeps(() => Promise.resolve(state));
      startKeepWarm(deps);
      await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
      expect(deps.ping).not.toHaveBeenCalled();
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("a rejected boot query leaves the worker cold without an unhandled rejection", async () => {
    const unhandled = collectUnhandled();
    try {
      const deps = fakeDeps(() => Promise.reject(new Error("x")));
      startKeepWarm(deps);
      await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
      expect(deps.ping).not.toHaveBeenCalled();
      await flushRealTimers();
      expect(unhandled.reasons).toEqual([]);
    } finally {
      unhandled.release();
    }
  });

  it("a boot query that throws synchronously does not stop startup", async () => {
    const deps = fakeDeps(() => {
      throw new Error("x");
    });
    expect(() => startKeepWarm(deps)).not.toThrow();
    await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
    expect(deps.ping).not.toHaveBeenCalled();
  });

  it("a boot query that is not a function does not stop startup", async () => {
    const deps = {
      ping: vi.fn<KeepWarmDeps["ping"]>(() => Promise.resolve({})),
      queryState: undefined as unknown as KeepWarmDeps["queryState"],
    };
    expect(() => startKeepWarm(deps)).not.toThrow();
    await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
    expect(deps.ping).not.toHaveBeenCalled();
  });

  it.each(["idle", "locked"] as const)(
    "observing %s stops a running keep-warm and it never pings again",
    async (state) => {
      const deps = fakeDeps(() => Promise.resolve("active"));
      const keepWarm = startKeepWarm(deps);
      await vi.advanceTimersByTimeAsync(2 * KEEP_WARM_INTERVAL_MS);
      expect(deps.ping).toHaveBeenCalledTimes(2);
      keepWarm.observe(state);
      await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
      expect(deps.ping).toHaveBeenCalledTimes(2);
      expect(vi.getTimerCount()).toBe(0);
    },
  );

  it("observing active after an idle stop resumes the pings", async () => {
    const deps = fakeDeps(() => Promise.resolve("active"));
    const keepWarm = startKeepWarm(deps);
    await vi.advanceTimersByTimeAsync(0);
    keepWarm.observe("idle");
    keepWarm.observe("active");
    await vi.advanceTimersByTimeAsync(2 * KEEP_WARM_INTERVAL_MS);
    expect(deps.ping).toHaveBeenCalledTimes(2);
  });

  it("observing active twice keeps a single timer and a single ping per interval", async () => {
    const deps = fakeDeps(() => Promise.resolve("idle"));
    const keepWarm = startKeepWarm(deps);
    await vi.advanceTimersByTimeAsync(0);
    keepWarm.observe("active");
    keepWarm.observe("active");
    await vi.advanceTimersByTimeAsync(2 * KEEP_WARM_INTERVAL_MS);
    expect(vi.getTimerCount()).toBe(1);
    expect(deps.ping).toHaveBeenCalledTimes(2);
  });

  it("a boot answer that settles after an observed idle does not start the keep-warm", async () => {
    let answerBoot: (state: chrome.idle.IdleState) => void = () => undefined;
    const deps = fakeDeps(
      () =>
        new Promise<chrome.idle.IdleState>((resolve) => {
          answerBoot = resolve;
        }),
    );
    const keepWarm = startKeepWarm(deps);
    keepWarm.observe("idle");
    answerBoot("active");
    await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
    expect(deps.ping).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it.each([
    ["rejects", (): Promise<never> => Promise.reject(new Error("x"))],
    [
      "throws",
      (): Promise<never> => {
        throw new Error("x");
      },
    ],
  ] as const)(
    "a ping that %s keeps the worker pinging without an unhandled rejection",
    async (_label, ping) => {
      const unhandled = collectUnhandled();
      try {
        const deps = fakeDeps(() => Promise.resolve("active"), ping);
        startKeepWarm(deps);
        await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
        expect(deps.ping).toHaveBeenCalledTimes(3);
        await flushRealTimers();
        expect(unhandled.reasons).toEqual([]);
      } finally {
        unhandled.release();
      }
    },
  );

  it.each(["idle", "locked"] as const)(
    "observing %s while already stopped does nothing",
    async (state) => {
      const deps = fakeDeps(() => Promise.resolve("idle"));
      const keepWarm = startKeepWarm(deps);
      await vi.advanceTimersByTimeAsync(0);
      expect(() => keepWarm.observe(state)).not.toThrow();
      await vi.advanceTimersByTimeAsync(3 * KEEP_WARM_INTERVAL_MS);
      expect(deps.ping).not.toHaveBeenCalled();
    },
  );
});
