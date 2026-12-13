import { hasExactKeys, keysOf } from "./exact-keys";

export const MIN_APPROVAL_WINDOW_EXTENT = 320;
export const MAX_APPROVAL_WINDOW_EXTENT = 2560;
export const MAX_APPROVAL_WINDOW_COORDINATE = 32768;

export interface RememberedApprovalWindowBounds {
  width: number;
  height: number;
  left: number;
  top: number;
}

const extent = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  value >= MIN_APPROVAL_WINDOW_EXTENT &&
  value <= MAX_APPROVAL_WINDOW_EXTENT;

const coordinate = (value: unknown): value is number =>
  typeof value === "number" &&
  Number.isSafeInteger(value) &&
  Math.abs(value) <= MAX_APPROVAL_WINDOW_COORDINATE;

const BOUNDS_KEYS = keysOf<RememberedApprovalWindowBounds>({
  width: "required",
  height: "required",
  left: "required",
  top: "required",
});
export const validateRememberedApprovalWindowBounds = (
  value: unknown,
): value is RememberedApprovalWindowBounds =>
  value !== null &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  hasExactKeys(value as Record<string, unknown>, BOUNDS_KEYS) &&
  extent((value as RememberedApprovalWindowBounds).width) &&
  extent((value as RememberedApprovalWindowBounds).height) &&
  coordinate((value as RememberedApprovalWindowBounds).left) &&
  coordinate((value as RememberedApprovalWindowBounds).top);

export interface ObservedWindowGeometry {
  width?: number | undefined;
  height?: number | undefined;
  left?: number | undefined;
  top?: number | undefined;
}

export const rememberedApprovalWindowBoundsFrom = (
  geometry: ObservedWindowGeometry | null | undefined,
): RememberedApprovalWindowBounds | null => {
  const finite = (value: unknown): value is number =>
    typeof value === "number" && Number.isFinite(value);
  if (
    !finite(geometry?.width) ||
    !finite(geometry?.height) ||
    !finite(geometry?.left) ||
    !finite(geometry?.top)
  )
    return null;
  const bounds: RememberedApprovalWindowBounds = {
    width: Math.round(geometry.width),
    height: Math.round(geometry.height),
    left: Math.round(geometry.left),
    top: Math.round(geometry.top),
  };
  return validateRememberedApprovalWindowBounds(bounds) ? bounds : null;
};

export const sameApprovalWindowBounds = (
  left: RememberedApprovalWindowBounds | null,
  right: RememberedApprovalWindowBounds | null,
): boolean =>
  left !== null &&
  right !== null &&
  left.width === right.width &&
  left.height === right.height &&
  left.left === right.left &&
  left.top === right.top;
