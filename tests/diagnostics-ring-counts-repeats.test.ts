import { describe, expect, it } from "vitest";
import {
  appendProviderDiagnosticEvent,
  MAX_PROVIDER_DIAGNOSTIC_EVENTS,
  validateProviderDiagnosticEvent,
  validateProviderDiagnosticEvents,
} from "../src/domain/provider-diagnostics";
import type { ProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";

const event = (
  overrides: Partial<ProviderDiagnosticEvent> = {},
): ProviderDiagnosticEvent => ({
  at: 1_000,
  providerId: "s3-config",
  area: "session",
  level: "info",
  code: "TAB_NOT_GROUPED",
  ...overrides,
});

describe("coalesced diagnostics ring", () => {
  it("ignores volatile detail keys when matching a repeat", () => {
    let events = appendProviderDiagnosticEvent(
      [],
      event({ at: 1_000, detail: "attempt=1 elapsedMs=10" }),
    );
    events = appendProviderDiagnosticEvent(
      events,
      event({ at: 2_000, detail: "attempt=1 elapsedMs=99" }),
    );

    expect(events).toEqual([
      event({
        at: 2_000,
        firstAt: 1_000,
        detail: "attempt=1 elapsedMs=99",
        count: 2,
      }),
    ]);
  });

  it("matches volatile keys by exact token, not by substring", () => {
    let events = appendProviderDiagnosticEvent(
      [],
      event({ at: 1, detail: "code=elapsedMs" }),
    );
    events = appendProviderDiagnosticEvent(
      events,
      event({ at: 2, detail: "code=loadedMs" }),
    );
    expect(events).toHaveLength(2);

    let bytes = appendProviderDiagnosticEvent(
      [],
      event({ at: 1, detail: "code=bytes" }),
    );
    bytes = appendProviderDiagnosticEvent(bytes, event({ at: 2 }));
    expect(bytes).toHaveLength(2);
  });

  it("keeps rows apart when a non-volatile key differs", () => {
    let events = appendProviderDiagnosticEvent(
      [],
      event({ at: 1, detail: "tabId=1 elapsedMs=5" }),
    );
    events = appendProviderDiagnosticEvent(
      events,
      event({ at: 2, detail: "tabId=2 elapsedMs=6" }),
    );
    events = appendProviderDiagnosticEvent(
      events,
      event({ at: 3, detail: "tabId=1 elapsedMs=7" }),
    );

    expect(events).toEqual([
      event({ at: 2, detail: "tabId=2 elapsedMs=6" }),
      event({
        at: 3,
        firstAt: 1,
        detail: "tabId=1 elapsedMs=7",
        count: 2,
      }),
    ]);
  });

  it("keeps a repeat apart when the provider differs", () => {
    let events = appendProviderDiagnosticEvent([], event({ at: 1 }));
    events = appendProviderDiagnosticEvent(
      events,
      event({ at: 2, providerId: "other-provider" }),
    );

    expect(events).toEqual([
      event({ at: 1 }),
      event({ at: 2, providerId: "other-provider" }),
    ]);
  });

  it("moves a repeated row to the end with its first time and count", () => {
    const A = event({ at: 1 });
    const B = event({ at: 2, code: "OTHER" });
    const C = event({ at: 4, code: "THIRD" });
    let events = appendProviderDiagnosticEvent([], A);
    events = appendProviderDiagnosticEvent(events, B);
    events = appendProviderDiagnosticEvent(events, event({ at: 3 }));
    events = appendProviderDiagnosticEvent(events, C);
    events = appendProviderDiagnosticEvent(events, event({ at: 5 }));

    expect(events.map((row) => row.code)).toEqual([
      "OTHER",
      "THIRD",
      "TAB_NOT_GROUPED",
    ]);
    expect(events[2]).toEqual({ ...A, at: 5, firstAt: 1, count: 3 });
  });

  it("continues the first time of a row written before firstAt existed", () => {
    const events = appendProviderDiagnosticEvent(
      [event({ at: 100, count: 4 })],
      event({ at: 200 }),
    );

    expect(events).toEqual([event({ at: 200, count: 5, firstAt: 100 })]);
  });

  it("merges into the last of several matching rows", () => {
    const stored = [
      event({ at: 1 }),
      event({ at: 2, code: "OTHER" }),
      event({ at: 3 }),
    ];
    const events = appendProviderDiagnosticEvent(stored, event({ at: 4 }));

    expect(events).toEqual([
      event({ at: 1 }),
      event({ at: 2, code: "OTHER" }),
      event({ at: 4, firstAt: 3, count: 2 }),
    ]);
  });

  it("does not copy the stored detail onto a repeat that has none", () => {
    let events = appendProviderDiagnosticEvent(
      [],
      event({ at: 1, detail: "elapsedMs=5" }),
    );
    events = appendProviderDiagnosticEvent(events, event({ at: 2 }));

    expect(events).toHaveLength(1);
    expect(events[0]).not.toHaveProperty("detail");
    expect(events[0]).toMatchObject({ at: 2, firstAt: 1, count: 2 });
  });

  it("coalesces before the cap so a repeat of a full ring keeps every distinct row", () => {
    let events: ProviderDiagnosticEvent[] = [];
    for (let i = 0; i < MAX_PROVIDER_DIAGNOSTIC_EVENTS; i += 1) {
      events = appendProviderDiagnosticEvent(
        events,
        event({ at: i + 1, detail: `attempt=${i}` }),
      );
    }
    events = appendProviderDiagnosticEvent(
      events,
      event({ at: 100, detail: "attempt=10" }),
    );

    expect(events).toHaveLength(MAX_PROVIDER_DIAGNOSTIC_EVENTS);
    expect(events[0]?.detail).toBe("attempt=0");
    expect(events[events.length - 1]).toMatchObject({
      detail: "attempt=10",
      count: 2,
    });
  });

  it("keeps a one-off row when a repeat of another row varies only a volatile key", () => {
    let events = appendProviderDiagnosticEvent(
      [],
      event({ at: 1, code: "ONE_OFF" }),
    );
    for (let i = 1; i <= 60; i += 1) {
      events = appendProviderDiagnosticEvent(
        events,
        event({ at: 1 + i, detail: `elapsedMs=${i}` }),
      );
    }

    expect(events).toHaveLength(2);
    expect(events[0]?.code).toBe("ONE_OFF");
    expect(events[1]?.count).toBe(60);
  });
});

describe("diagnostic row validation with firstAt", () => {
  it("accepts a counted row and a row with a first time", () => {
    expect(validateProviderDiagnosticEvent({ ...event(), count: 3 })).toBe(
      true,
    );
    const coalesced = { ...event({ at: 1_000 }), firstAt: 5_000, count: 2 };
    expect(validateProviderDiagnosticEvent(coalesced)).toBe(true);
    expect(validateProviderDiagnosticEvents([coalesced])).toBe(true);
  });

  it.each([0, -1, 1.5, "1"])("rejects firstAt %s", (firstAt) => {
    expect(
      validateProviderDiagnosticEvent({ ...event(), firstAt, count: 2 }),
    ).toBe(false);
  });

  it("rejects an unknown key", () => {
    expect(validateProviderDiagnosticEvent({ ...event(), lastAt: 1 })).toBe(
      false,
    );
  });
});

describe("adjacent merge (acts log)", () => {
  const adjacent = (
    events: ProviderDiagnosticEvent[],
    next: ProviderDiagnosticEvent,
  ): ProviderDiagnosticEvent[] =>
    appendProviderDiagnosticEvent(events, next, "adjacent");

  it("merges only the immediately preceding row", () => {
    const A = event({ at: 1 });
    const B = event({ at: 2, code: "OTHER" });
    let events = adjacent([], A);
    events = adjacent(events, B);
    events = adjacent(events, event({ at: 3 }));

    expect(events).toHaveLength(3);
    expect(events.every((row) => row.count === undefined)).toBe(true);
  });

  it("counts an adjacent repeat without writing firstAt", () => {
    let events = adjacent([], event({ at: 1 }));
    events = adjacent(events, event({ at: 2 }));

    expect(events).toEqual([event({ at: 2, count: 2 })]);
    expect(events[0]).not.toHaveProperty("firstAt");
  });

  it("compares the exact detail", () => {
    let events = adjacent([], event({ at: 1, detail: "elapsedMs=1" }));
    events = adjacent(events, event({ at: 2, detail: "elapsedMs=2" }));

    expect(events).toHaveLength(2);
  });
});
