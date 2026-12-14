import type { OrganizationStrength } from "./organization-document";

const definedKeys = (value: object): string[] =>
  Object.keys(value).filter(
    (key) => (value as Record<string, unknown>)[key] !== undefined,
  );

export const sameValue = (a: unknown, b: unknown): boolean => {
  if (a === b) {
    return true;
  }
  if (
    typeof a !== "object" ||
    a === null ||
    typeof b !== "object" ||
    b === null
  ) {
    return false;
  }
  if (Array.isArray(a) !== Array.isArray(b)) {
    return false;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    return (
      a.length === b.length &&
      a.every((entry, index) => sameValue(entry, b[index]))
    );
  }
  const left = a as Record<string, unknown>;
  const right = b as Record<string, unknown>;
  const leftKeys = definedKeys(left);
  return (
    leftKeys.length === definedKeys(right).length &&
    leftKeys.every(
      (key) => Object.hasOwn(right, key) && sameValue(left[key], right[key]),
    )
  );
};

export const mergeOrganizationValue = <T>(input: {
  current: T;
  admin: { strength: OrganizationStrength; value: T } | undefined;
  applied: T | undefined;
  initial: T;
}): { value: T; applied: T | undefined } => {
  const { current, admin, applied, initial } = input;
  if (admin === undefined) {
    return { value: current, applied: undefined };
  }
  if (admin.strength === "fixed") {
    return { value: admin.value, applied: admin.value };
  }
  const untouched =
    applied !== undefined
      ? sameValue(current, applied)
      : sameValue(current, initial);
  return untouched
    ? { value: admin.value, applied: admin.value }
    : { value: current, applied };
};

export interface AdminItem<T> {
  key: string;
  strength: OrganizationStrength;
  item: T;
}

export const mergeOrganizationList = <T>(input: {
  current: readonly T[];
  admin: readonly AdminItem<T>[];
  applied: Readonly<Record<string, T>>;
  keyOf: (item: T) => string;
  capacity: number;
  fits?: (items: readonly T[]) => boolean;
}): { items: T[]; applied: Record<string, T>; skipped: string[] } => {
  const { current, admin, applied, keyOf, capacity, fits } = input;
  const ledgerOf = (key: string): T | undefined =>
    Object.hasOwn(applied, key) ? applied[key] : undefined;
  const adminKeys = new Set(admin.map((entry) => entry.key));
  let list: T[] = current.filter((item) => {
    const key = keyOf(item);
    if (adminKeys.has(key)) {
      return true;
    }
    const ledger = ledgerOf(key);
    return ledger === undefined || !sameValue(item, ledger);
  });
  const next: Record<string, T> = {};
  const skipped: string[] = [];
  const allow = fits ?? (() => true);
  for (const { key, strength, item } of admin) {
    const ledger = ledgerOf(key);
    const index = list.findIndex((entry) => keyOf(entry) === key);
    const place =
      strength === "fixed" ||
      (ledger === undefined
        ? index < 0
        : index >= 0 && sameValue(list[index], ledger));
    if (!place) {
      if (ledger !== undefined) {
        next[key] = ledger;
      }
      continue;
    }
    const tentative =
      index >= 0
        ? list.map((entry, position) => (position === index ? item : entry))
        : [...list, item];
    if ((index >= 0 || tentative.length <= capacity) && allow(tentative)) {
      list = tentative;
      next[key] = item;
    } else {
      skipped.push(key);
      if (ledger !== undefined) {
        next[key] = ledger;
      }
    }
  }
  return { items: list, applied: next, skipped };
};
