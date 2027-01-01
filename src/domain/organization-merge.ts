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
  newBeforeOwn?: boolean;
}): { items: T[]; applied: Record<string, T>; skipped: string[] } => {
  const { current, admin, applied, keyOf, capacity, fits, newBeforeOwn } =
    input;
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
  const slotFor = (list: readonly T[], position: number): number => {
    if (!newBeforeOwn) {
      return list.length;
    }
    const own = list.findIndex((entry) => !adminKeys.has(keyOf(entry)));
    let slot = own < 0 ? list.length : own;
    for (const later of admin.slice(position + 1)) {
      const at = list.findIndex((entry) => keyOf(entry) === later.key);
      if (at >= 0 && at < slot) {
        slot = at;
      }
    }
    return slot;
  };
  for (const [position, { key, strength, item }] of admin.entries()) {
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
    const slot = index >= 0 ? index : slotFor(list, position);
    const tentative =
      index >= 0
        ? list.map((entry, at) => (at === index ? item : entry))
        : [...list.slice(0, slot), item, ...list.slice(slot)];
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
