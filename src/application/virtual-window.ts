export interface WindowRange {
  start: number;
  end: number;
}

export const OVERSCAN_ROWS = 8;
export const INITIAL_WINDOW_ROWS = 40;

const finite = (value: number): number => (Number.isFinite(value) ? value : 0);

export const rowOffsets = (heights: readonly number[]): number[] => {
  const offsets = [0];
  for (const height of heights) {
    offsets.push(offsets[offsets.length - 1] + height);
  }
  return offsets;
};

export const visibleRange = (
  offsets: readonly number[],
  scrollTop: number,
  viewportHeight: number,
  overscan = OVERSCAN_ROWS,
): WindowRange => {
  const normalizedScrollTop = finite(scrollTop);
  const normalizedViewportHeight = finite(viewportHeight);
  const n = Math.max(0, offsets.length - 1);
  if (n === 0) {
    return { start: 0, end: 0 };
  }
  if (normalizedViewportHeight <= 0) {
    return { start: 0, end: Math.min(n, INITIAL_WINDOW_ROWS) };
  }

  const maximumScrollTop = Math.max(0, offsets[n] - normalizedViewportHeight);
  const clampedScrollTop = Math.min(
    maximumScrollTop,
    Math.max(0, normalizedScrollTop),
  );
  const bottom = clampedScrollTop + normalizedViewportHeight;
  let first = n;
  for (let index = 0; index < n; index += 1) {
    if (offsets[index + 1] > clampedScrollTop) {
      first = index;
      break;
    }
  }
  let last = n;
  for (let index = 0; index < n; index += 1) {
    if (offsets[index] >= bottom) {
      last = index;
      break;
    }
  }
  const start = Math.min(n, Math.max(0, first - overscan));
  const end = Math.max(start, Math.min(n, last + overscan));
  return { start, end };
};

export const scrollTopToReveal = (
  offsets: readonly number[],
  index: number,
  scrollTop: number,
  viewportHeight: number,
): number => {
  const normalizedScrollTop = finite(scrollTop);
  const normalizedViewportHeight = finite(viewportHeight);
  const n = Math.max(0, offsets.length - 1);
  if (index < 0 || index >= n || normalizedViewportHeight <= 0) {
    return normalizedScrollTop;
  }
  if (offsets[index] < normalizedScrollTop) {
    return offsets[index];
  }
  if (offsets[index + 1] > normalizedScrollTop + normalizedViewportHeight) {
    return offsets[index + 1] - normalizedViewportHeight;
  }
  return normalizedScrollTop;
};

export const includeIndex = (
  range: WindowRange,
  index: number | null,
  count: number,
): WindowRange => {
  if (index === null || !(index >= 0 && index < count)) {
    return range;
  }
  return {
    start: Math.min(range.start, index),
    end: Math.max(range.end, index + 1),
  };
};
