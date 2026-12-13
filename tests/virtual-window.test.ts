import { describe, it, expect } from "vitest";
import {
  includeIndex,
  rowOffsets,
  scrollTopToReveal,
  visibleRange,
} from "../src/application/virtual-window";

describe("rowOffsets", () => {
  it("builds cumulative offsets", () => {
    expect(rowOffsets([10, 20, 5])).toEqual([0, 10, 30, 35]);
    expect(rowOffsets([])).toEqual([0]);
  });
});

describe("visibleRange", () => {
  const offsets = rowOffsets(Array.from({ length: 10 }, () => 10));

  it("keeps rows touching neither viewport edge and widens by overscan", () => {
    expect(visibleRange(offsets, 0, 20, 0)).toEqual({ start: 0, end: 2 });
    expect(visibleRange(offsets, 5, 20, 0)).toEqual({ start: 0, end: 3 });
    expect(visibleRange(offsets, 50, 20, 2)).toEqual({ start: 3, end: 9 });
  });

  it("clamps overscan and scroll position to the available rows", () => {
    expect(visibleRange(offsets, 9999, 20, 0)).toEqual({ start: 8, end: 10 });
    expect(visibleRange(offsets, -30, 20, 0)).toEqual({ start: 0, end: 2 });
    expect(visibleRange(offsets, 0, 20)).toEqual({ start: 0, end: 10 });
  });

  it("returns an initial window when there is no positive viewport", () => {
    expect(visibleRange(offsets, 0, 0)).toEqual({ start: 0, end: 10 });
    expect(
      visibleRange(rowOffsets(Array.from({ length: 100 }, () => 10)), 0, 0),
    ).toEqual({ start: 0, end: 40 });
    expect(visibleRange([0], 0, 50)).toEqual({ start: 0, end: 0 });
  });

  it("reads missing and non-finite layout values as zero", () => {
    const manyRows = rowOffsets(Array.from({ length: 100 }, () => 10));
    expect(
      visibleRange(offsets, undefined as never, undefined as never),
    ).toEqual({ start: 0, end: 10 });
    expect(visibleRange(manyRows, Number.NaN, Number.NaN)).toEqual({
      start: 0,
      end: 40,
    });
  });
});

describe("scrollTopToReveal", () => {
  const offsets = rowOffsets(Array.from({ length: 10 }, () => 10));

  it("moves just enough to reveal a row completely", () => {
    expect(scrollTopToReveal(offsets, 5, 0, 20)).toBe(40);
    expect(scrollTopToReveal(offsets, 1, 30, 20)).toBe(10);
    expect(scrollTopToReveal(offsets, 3, 20, 20)).toBe(20);
  });

  it("leaves invalid or already visible rows unchanged", () => {
    expect(scrollTopToReveal(offsets, 10, 7, 20)).toBe(7);
    expect(scrollTopToReveal(offsets, -1, 7, 20)).toBe(7);
    expect(scrollTopToReveal(offsets, 2, 7, 0)).toBe(7);
  });

  it("reads a missing scroll position as zero", () => {
    expect(scrollTopToReveal(offsets, 2, undefined as never, 20)).toBe(10);
    expect(scrollTopToReveal(offsets, 2, Number.NaN, 20)).toBe(10);
  });
});

describe("includeIndex", () => {
  it("expands a range only when the index is outside it and valid", () => {
    const range = { start: 5, end: 10 };
    expect(includeIndex(range, 2, 50)).toEqual({ start: 2, end: 10 });
    expect(includeIndex(range, 12, 50)).toEqual({ start: 5, end: 13 });
    expect(includeIndex(range, 7, 50)).toEqual(range);
  });

  it("returns the original range for null and out-of-bounds indexes", () => {
    const range = { start: 5, end: 10 };
    expect(includeIndex(range, null, 50)).toBe(range);
    expect(includeIndex(range, 50, 50)).toBe(range);
    expect(includeIndex(range, -1, 50)).toBe(range);
    expect(includeIndex(range, Number.NaN, 50)).toBe(range);
  });
});
