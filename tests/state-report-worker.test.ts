import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { collectStateReport } from "../src/application/state-report";
import { renderStateReport } from "../src/domain/state-report";
import { WORKER_PING_BUDGET_MS } from "../src/application/worker-liveness";
import { storeHolding } from "./session-snapshot-surfaces";

const area = {
  async get() {
    return {};
  },
};

const input = (
  extra: Partial<Parameters<typeof collectStateReport>[0]> = {},
) => ({
  local: area,
  session: area,
  product: {
    version: "1.0.0",
    revision: "rev",
    commit: null,
    modified: null,
  },
  now: () => 1_000,
  inspectStore: storeHolding(),
  ...extra,
});

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the diagnostics report with an unresponsive worker", () => {
  it("completes, leaves providers unanswered and says so", async () => {
    const providers = vi.fn(async () => []);
    const report = collectStateReport(
      input({
        worker: async () => "unresponsive",
        serviceWorker: async () => "present",
        providers,
      }),
    );
    const done = await report;
    expect(providers).not.toHaveBeenCalled();
    expect(done.providers).toBeNull();
    const rendered = renderStateReport(done);
    expect(rendered).toContain("worker     not answered  registration present");
    expect(rendered).toContain("providers\n  not answered");
  });

  it("gives up on a providers answer that never comes", async () => {
    const report = collectStateReport(
      input({
        worker: async () => "answering",
        providers: () => new Promise(() => undefined),
      }),
    );
    let finished: unknown = null;
    void report.then((value) => {
      finished = value;
    });
    await vi.advanceTimersByTimeAsync(WORKER_PING_BUDGET_MS - 1);
    expect(finished).toBeNull();
    await vi.advanceTimersByTimeAsync(1);
    expect(finished).toMatchObject({ providers: null, worker: "answering" });
  });

  it("reports the registration as unknown when the lookup fails", async () => {
    const done = await collectStateReport(
      input({
        serviceWorker: async () => {
          throw new Error("unavailable");
        },
      }),
    );
    expect(done.serviceWorker).toBe("unknown");
  });
});
