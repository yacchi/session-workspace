import { describe, expect, it } from "vitest";
import {
  ChromeSessionActsRepository,
  ChromeSessionProviderDiagnosticsRepository,
  teeSessionActs,
} from "../src/infrastructure/provider-diagnostics-repository";
import { createProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";

// RELOADING THE EXTENSION IS THE FIRST THING ANYBODY DOES when a session
// behaves strangely — and `chrome.storage.session` goes with it. So the record
// of what the extension had just DONE was destroyed by the act of going to look
// for it. 実測 2026-08-24: a session appeared that the reader had not asked for,
// and the report that would have named its maker said `diagnostics (0)`.
//
// Two rings behind one sink: the run's own noise stays in session storage, and
// the acts are copied into local.

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string) {
    return key in this.value ? { [key]: this.value[key] } : {};
  }
  async set(items: Record<string, unknown>) {
    Object.assign(this.value, items);
  }
  async remove(key: string) {
    delete this.value[key];
  }
}

const event = (
  area: "switch" | "session" | "fetch",
  code: string,
  providerId = "session-switch",
) =>
  createProviderDiagnosticEvent({
    at: 1_000,
    providerId,
    area,
    level: "info",
    code,
  });

const rings = () => {
  const session = new MemoryArea();
  const local = new MemoryArea();
  return {
    session,
    local,
    sink: teeSessionActs(
      new ChromeSessionProviderDiagnosticsRepository(session),
      new ChromeSessionActsRepository(local),
    ),
    acts: new ChromeSessionActsRepository(local),
  };
};

describe("what the extension did to a session", () => {
  it("survives the session store being emptied", async () => {
    const { session, sink, acts } = rings();

    await sink.append(event("switch", "CONSOLE_SESSION_ISSUED"));
    // The reload.
    session.value = {};

    expect((await acts.read()).map((item) => item.code)).toEqual([
      "CONSOLE_SESSION_ISSUED",
    ]);
    expect(await sink.read()).toEqual([]);
  });

  // AN ACT IS SOMETHING THE EXTENSION DID, which is narrower than an area.
  //
  // Routing on the area alone let a WATCHER in, and the first real run showed
  // what that costs: the durable ring came back holding one line —
  // `SESSION_BELIEVED_ENDED_BUT_LISTED`, seventy times — which had pushed out
  // everything the ring existed to keep. 実測 2026-08-24.
  it("keeps what the extension did, and not what it noticed", async () => {
    const { sink, acts } = rings();

    await sink.append(
      event("session", "CONSOLE_RESUME_REISSUED", "session-lifecycle"),
    );
    await sink.append(
      event("session", "SESSION_BELIEVED_ENDED_BUT_LISTED", "session-registry"),
    );
    await sink.append(event("fetch", "PROVIDER_FETCH_FAILED", "s3-abc"));

    expect((await acts.read()).map((item) => item.code)).toEqual([
      "CONSOLE_RESUME_REISSUED",
    ]);
    // The watcher is not lost — it belongs to the run, and stays in the run's
    // own ring.
    expect((await sink.read()).map((item) => item.code)).toEqual([
      "CONSOLE_RESUME_REISSUED",
      "SESSION_BELIEVED_ENDED_BUT_LISTED",
      "PROVIDER_FETCH_FAILED",
    ]);
  });

  it("coalesces a repeat in the ring and keeps it adjacent-only in the acts log", async () => {
    const { sink, acts } = rings();
    const at = (code: string, when: number) =>
      createProviderDiagnosticEvent({
        at: when,
        providerId: "session-switch",
        area: "switch",
        level: "info",
        code,
      });

    await sink.append(at("ACT_A", 1_000));
    await sink.append(at("ACT_B", 2_000));
    await sink.append(at("ACT_A", 3_000));

    const actRows = await acts.read();
    expect(actRows.map((item) => item.code)).toEqual([
      "ACT_A",
      "ACT_B",
      "ACT_A",
    ]);
    expect(actRows.some((item) => "count" in item || "firstAt" in item)).toBe(
      false,
    );

    const ringRows = await sink.read();
    expect(ringRows.map((item) => item.code)).toEqual(["ACT_B", "ACT_A"]);
    expect(ringRows.at(-1)).toMatchObject({
      count: 2,
      firstAt: 1_000,
      at: 3_000,
    });
  });
});

// A NOTE THAT IS NOT AWAITED IS STILL A NOTE.
//
// `note()` fires and forgets on purpose — a switch must never fail because its
// own failure could not be written down — so a burst of them overlaps. Each
// append is read-modify-write, so without a turn the later write erases the
// earlier event, and what is lost is the line that says what LED here.
//
// 実測 2026-08-25: a refusal survived alone while the strategy it had chosen
// and the guard that fired were both gone, twice in one investigation, and
// both times the gap was read as code that had never run.
describe("a burst of notes", () => {
  // Reads and writes that settle a turn later, so an unqueued
  // read-modify-write really does interleave rather than happening to be
  // atomic in this runtime.
  class SlowArea {
    value: Record<string, unknown> = {};
    private async settle() {
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    async get(key: string) {
      await this.settle();
      return key in this.value ? { [key]: this.value[key] } : {};
    }
    async set(items: Record<string, unknown>) {
      await this.settle();
      Object.assign(this.value, items);
    }
    async remove(key: string) {
      await this.settle();
      delete this.value[key];
    }
  }

  it("keeps every line, in the order they happened", async () => {
    const area = new SlowArea();
    const ring = new ChromeSessionProviderDiagnosticsRepository(
      area,
      "burst.one",
    );
    const codes = ["POSTING", "REPLACING", "ISSUED", "LANDED"];

    // Fired the way the product fires them: nothing awaits until the end.
    const written = codes.map((code) => ring.append(event("switch", code)));
    await Promise.all(written);

    expect((await ring.read()).map((item) => item.code)).toEqual(codes);
  });

  // Two repositories over one key are two writers to one ring, and the worker
  // builds at least that many. An instance's own queue would not know.
  it("keeps them across separate repositories over the same key", async () => {
    const area = new SlowArea();
    const one = new ChromeSessionProviderDiagnosticsRepository(
      area,
      "burst.two",
    );
    const other = new ChromeSessionProviderDiagnosticsRepository(
      area,
      "burst.two",
    );

    await Promise.all([
      one.append(event("switch", "FIRST")),
      other.append(event("session", "SECOND")),
      one.append(event("switch", "THIRD")),
    ]);

    expect((await one.read()).map((item) => item.code)).toEqual([
      "FIRST",
      "SECOND",
      "THIRD",
    ]);
  });
});
