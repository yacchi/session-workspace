import { describe, expect, it } from "vitest";
import { nextExpiryWake } from "../src/domain/session";

const record = (
  over: Partial<Parameters<typeof nextExpiryWake>[0][number]> = {},
): Parameters<typeof nextExpiryWake>[0][number] => ({
  status: "active",
  expirationSource: "exact",
  expiresAt: 1_000_000,
  tabIds: [1],
  ...over,
});

describe("when the worker must wake for the next lapse", () => {
  it("is null with no records", () => {
    expect(nextExpiryWake([])).toBeNull();
  });

  it("picks the earliest expiry and adds a margin past it", () => {
    const wake = nextExpiryWake([
      record({ expiresAt: 3_000_000 }),
      record({ expiresAt: 1_000_000, expirationSource: "issued" }),
    ]);
    expect(wake).toBeGreaterThan(1_000_000);
    expect(wake).toBeLessThanOrEqual(1_010_000);
  });

  it("ignores a session no tab shows", () => {
    expect(nextExpiryWake([record({ tabIds: [] })])).toBeNull();
  });

  it("ignores expiries that are not published", () => {
    expect(
      nextExpiryWake([
        record({ expirationSource: "chained-timer" }),
        record({ expiresAt: null }),
      ]),
    ).toBeNull();
  });

  it("ignores sessions that are not active", () => {
    expect(nextExpiryWake([record({ status: "expired" })])).toBeNull();
  });

  it("does not let an ignored earlier record hide a later one", () => {
    expect(
      nextExpiryWake([
        record({ expiresAt: 500_000, tabIds: [] }),
        record({ expiresAt: 2_000_000 }),
      ]),
    ).toBeGreaterThan(2_000_000);
  });
});
