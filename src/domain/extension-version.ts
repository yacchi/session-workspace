const PART = /^(0|[1-9]\d{0,4})$/;
const MAX_PARTS = 4;
const MAX_PART = 65535;

const parts = (version: string | null): number[] | null => {
  if (version === null) return null;
  const found = version.split(".");
  if (found.length === 0 || found.length > MAX_PARTS) return null;
  const numbers = found.map((part) =>
    PART.test(part) && Number(part) <= MAX_PART ? Number(part) : -1,
  );
  return numbers.includes(-1) ? null : numbers;
};

export const isLaterRelease = (
  current: string | null,
  stored: string | null,
): boolean => {
  const left = parts(current);
  const right = parts(stored);
  if (left === null || right === null) return false;
  for (let index = 0; index < MAX_PARTS; index += 1) {
    const one = left[index] ?? 0;
    const other = right[index] ?? 0;
    if (one !== other) return one > other;
  }
  return false;
};

declare const extensionVersionBrand: unique symbol;
export type ExtensionVersion = string & {
  readonly [extensionVersionBrand]: true;
};

export const extensionVersionOf = (
  value: string | null,
): ExtensionVersion | null =>
  value === null || value.length === 0 ? null : (value as ExtensionVersion);
