import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  probeWorker,
  WORKER_PING_BUDGET_MS,
  type WorkerLivenessDeps,
} from "../src/application/worker-liveness";
import {
  validateWorkerPingRequest,
  validateWorkerPingResponse,
} from "../src/shared/messages";

type Step = "answer" | "fail" | "silent";

const worker = (policy: (attempt: number) => Step) => {
  const state = { attempts: 0, failing: false };
  const deps: WorkerLivenessDeps = {
    sendMessage: (message, callback) => {
      state.attempts += 1;
      const requestId = (message as { requestId: string }).requestId;
      const step = policy(state.attempts);
      if (step === "silent") return;
      if (step === "fail") {
        state.failing = true;
        callback(undefined);
        state.failing = false;
        return;
      }
      callback({ protocolVersion: 1, requestId, ok: true });
    },
    lastError: () => (state.failing ? { message: "no receiver" } : undefined),
    requestId: () => "ping-1",
  };
  return { deps, state };
};

const settledWith = <T>(promise: Promise<T>): { value: T | undefined } => {
  const box: { value: T | undefined } = { value: undefined };
  void promise.then((value) => {
    box.value = value;
  });
  return box;
};

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("probing whether the worker answers", () => {
  it("reports answering when the worker answers at once", async () => {
    const { deps } = worker(() => "answer");
    await expect(probeWorker(deps)).resolves.toBe("answering");
  });

  it("does not give up on a first delivery that fails", async () => {
    const { deps, state } = worker((attempt) =>
      attempt === 1 ? "fail" : "answer",
    );
    const result = settledWith(probeWorker(deps));
    await vi.advanceTimersByTimeAsync(0);
    expect(result.value).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1_000);
    expect(state.attempts).toBe(2);
    expect(result.value).toBe("answering");
  });

  it("reports unresponsive only when the budget runs out", async () => {
    const { deps } = worker(() => "silent");
    const result = settledWith(probeWorker(deps));
    await vi.advanceTimersByTimeAsync(WORKER_PING_BUDGET_MS - 1);
    expect(result.value).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(result.value).toBe("unresponsive");
  });

  it("keeps retrying failed deliveries inside the budget", async () => {
    const { deps, state } = worker(() => "fail");
    const result = settledWith(probeWorker(deps));
    await vi.advanceTimersByTimeAsync(WORKER_PING_BUDGET_MS - 1);
    expect(state.attempts).toBeGreaterThan(1);
    expect(result.value).toBeUndefined();
    await vi.advanceTimersByTimeAsync(1);
    expect(result.value).toBe("unresponsive");
  });
});

describe("the worker ping messages", () => {
  const ping = {
    protocolVersion: 1,
    requestId: "ping-1",
    type: "WORKER_PING",
    payload: {},
  };

  it("accepts only the bare ping envelope", () => {
    expect(validateWorkerPingRequest(ping)).not.toBeNull();
    expect(
      validateWorkerPingRequest({ ...ping, payload: { extra: true } }),
    ).toBeNull();
    expect(validateWorkerPingRequest({ ...ping, extra: 1 })).toBeNull();
  });

  it("accepts an answer only for the same request", () => {
    expect(
      validateWorkerPingResponse(
        { protocolVersion: 1, requestId: "ping-1", ok: true },
        "ping-1",
      ),
    ).toBe(true);
    expect(
      validateWorkerPingResponse(
        { protocolVersion: 1, requestId: "other", ok: true },
        "ping-1",
      ),
    ).toBe(false);
    expect(
      validateWorkerPingResponse(
        {
          protocolVersion: 1,
          requestId: "ping-1",
          ok: false,
          code: "UNSUPPORTED_SENDER",
        },
        "ping-1",
      ),
    ).toBe(false);
  });
});
