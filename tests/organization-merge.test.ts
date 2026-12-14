import { describe, expect, it } from "vitest";
import fc from "fast-check";

import type { OrganizationStrength } from "../src/domain/organization-document";
import {
  type AdminItem,
  mergeOrganizationList,
  mergeOrganizationValue,
  sameValue,
} from "../src/domain/organization-merge";

type Item = { key: string; v: number };

const mk = (key: string, v: number): Item => ({ key, v });
const F = (item: Item): AdminItem<Item> => ({
  key: item.key,
  strength: "fixed",
  item,
});
const R = (item: Item): AdminItem<Item> => ({
  key: item.key,
  strength: "recommended",
  item,
});
const keyOf = (item: Item): string => item.key;

const a0 = mk("a", 0);
const a1 = mk("a", 1);
const a2 = mk("a", 2);
const a3 = mk("a", 3);
const a5 = mk("a", 5);
const b1 = mk("b", 1);
const b2 = mk("b", 2);
const c1 = mk("c", 1);
const d1 = mk("d", 1);
const x0 = mk("x", 0);
const y0 = mk("y", 0);
const k1 = mk("constructor", 1);

describe("sameValue", () => {
  it.each<[unknown, unknown, boolean]>([
    [{ a: 1, b: [1, { c: 2, d: 3 }] }, { b: [1, { d: 3, c: 2 }], a: 1 }, true],
    [{ a: undefined, b: 1 }, { b: 1 }, true],
    [[1, 2], [2, 1], false],
    [{ a: 1 }, { a: 1, b: 2 }, false],
    [{ a: 1, b: 2 }, { a: 1 }, false],
    [[], {}, false],
    [null, {}, false],
    [1, "1", false],
  ])("compares %j with %j", (a, b, expected) => {
    expect(sameValue(a, b)).toBe(expected);
  });
});

describe("mergeOrganizationValue", () => {
  const Fv = <T>(value: T) => ({ strength: "fixed" as const, value });
  const Rv = <T>(value: T) => ({ strength: "recommended" as const, value });

  it.each<
    [
      string,
      {
        current: unknown;
        admin: { strength: OrganizationStrength; value: unknown } | undefined;
        applied: unknown;
        initial: unknown;
      },
      { value: unknown; applied: unknown },
    ]
  >([
    [
      "V1",
      {
        current: "dark",
        admin: undefined,
        applied: "light",
        initial: "system",
      },
      { value: "dark", applied: undefined },
    ],
    [
      "V2",
      {
        current: "dark",
        admin: Fv("light"),
        applied: undefined,
        initial: "system",
      },
      { value: "light", applied: "light" },
    ],
    [
      "V3",
      {
        current: "system",
        admin: Rv("dark"),
        applied: undefined,
        initial: "system",
      },
      { value: "dark", applied: "dark" },
    ],
    [
      "V4",
      {
        current: "light",
        admin: Rv("dark"),
        applied: undefined,
        initial: "system",
      },
      { value: "light", applied: undefined },
    ],
    [
      "V5",
      {
        current: "dark",
        admin: Rv("light"),
        applied: "dark",
        initial: "system",
      },
      { value: "light", applied: "light" },
    ],
    [
      "V6",
      {
        current: "system",
        admin: Rv("light"),
        applied: "dark",
        initial: "system",
      },
      { value: "system", applied: "dark" },
    ],
    [
      "V7",
      {
        current: { b: 1, a: 2 },
        admin: Rv({ a: 3 }),
        applied: { a: 2, b: 1 },
        initial: {},
      },
      { value: { a: 3 }, applied: { a: 3 } },
    ],
  ])("%s", (_, input, expected) => {
    expect(mergeOrganizationValue(input)).toEqual(expected);
  });
});

describe("mergeOrganizationList", () => {
  const sumAtMost3 = (items: readonly Item[]): boolean =>
    items.reduce((sum, item) => sum + item.v, 0) <= 3;
  const noTwo = (items: readonly Item[]): boolean =>
    items.every((item) => item.v !== 2);

  it.each<
    [
      string,
      {
        current: Item[];
        admin: AdminItem<Item>[];
        applied: Record<string, Item>;
        capacity?: number;
        fits?: (items: readonly Item[]) => boolean;
      },
      { items: Item[]; applied: Record<string, Item>; skipped: string[] },
    ]
  >([
    [
      "L1",
      { current: [x0, a1, y0], admin: [F(a2)], applied: {} },
      { items: [x0, a2, y0], applied: { a: a2 }, skipped: [] },
    ],
    [
      "L2",
      { current: [x0], admin: [F(a1)], applied: { a: a1 } },
      { items: [x0, a1], applied: { a: a1 }, skipped: [] },
    ],
    [
      "L3",
      { current: [x0], admin: [R(a1)], applied: {} },
      { items: [x0, a1], applied: { a: a1 }, skipped: [] },
    ],
    [
      "L4",
      { current: [a5], admin: [R(a1)], applied: {} },
      { items: [a5], applied: {}, skipped: [] },
    ],
    [
      "L5",
      { current: [x0], admin: [R(a2)], applied: { a: a1 } },
      { items: [x0], applied: { a: a1 }, skipped: [] },
    ],
    [
      "L6",
      { current: [a1, x0], admin: [R(a2)], applied: { a: a1 } },
      { items: [a2, x0], applied: { a: a2 }, skipped: [] },
    ],
    [
      "L7",
      { current: [a3], admin: [R(a2)], applied: { a: a1 } },
      { items: [a3], applied: { a: a1 }, skipped: [] },
    ],
    [
      "L8",
      { current: [x0, a1, y0], admin: [], applied: { a: a1 } },
      { items: [x0, y0], applied: {}, skipped: [] },
    ],
    [
      "L9 modified",
      { current: [a3], admin: [], applied: { a: a1 } },
      { items: [a3], applied: {}, skipped: [] },
    ],
    [
      "L9 deleted",
      { current: [x0], admin: [], applied: { a: a1 } },
      { items: [x0], applied: {}, skipped: [] },
    ],
    [
      "L10",
      {
        current: [b1, x0, a1],
        admin: [F(a1), R(b1), R(d1), F(c1)],
        applied: { a: a1, b: b1 },
      },
      {
        items: [b1, x0, a1, d1, c1],
        applied: { a: a1, b: b1, c: c1, d: d1 },
        skipped: [],
      },
    ],
    [
      "L11",
      {
        current: [x0, a0],
        admin: [F(a1), F(b1), R(c1)],
        applied: { a: a0 },
        capacity: 2,
      },
      { items: [x0, a1], applied: { a: a1 }, skipped: ["b", "c"] },
    ],
    [
      "L12",
      {
        current: [x0, a1],
        admin: [F(b1)],
        applied: { a: a1 },
        capacity: 2,
      },
      { items: [x0, b1], applied: { b: b1 }, skipped: [] },
    ],
    [
      "L13",
      {
        current: [],
        admin: [F(a2), F(b2), F(c1)],
        applied: {},
        fits: sumAtMost3,
      },
      { items: [a2, c1], applied: { a: a2, c: c1 }, skipped: ["b"] },
    ],
    [
      "L14",
      {
        current: [a3],
        admin: [F(a2)],
        applied: { a: a1 },
        fits: noTwo,
      },
      { items: [a3], applied: { a: a1 }, skipped: ["a"] },
    ],
    [
      "L15",
      { current: [], admin: [R(k1)], applied: {} },
      { items: [k1], applied: { constructor: k1 }, skipped: [] },
    ],
  ])("%s", (_, input, expected) => {
    expect(
      mergeOrganizationList({
        capacity: 32,
        ...input,
        keyOf,
      }),
    ).toEqual(expected);
  });
});

const STRENGTH = fc.constantFrom<OrganizationStrength>("fixed", "recommended");
const KEYS = ["a", "b", "c", "d", "e", "f"];
const WEIGHT: Record<string, number> = { a: 1, b: 2, c: 1, d: 2, e: 1, f: 2 };

const itemArb = fc
  .record({
    key: fc.constantFrom(...KEYS),
    v: fc.integer({ min: 0, max: 1 }),
  })
  .map((item) => Object.freeze(item));
const currentArb = fc
  .uniqueArray(itemArb, { selector: (i) => i.key, maxLength: 6 })
  .map((items) => Object.freeze(items));
const adminArb = fc
  .uniqueArray(fc.record({ item: itemArb, strength: STRENGTH }), {
    selector: (a) => a.item.key,
    maxLength: 6,
  })
  .map((entries) =>
    Object.freeze(
      entries.map(({ item, strength }) =>
        Object.freeze({ key: item.key, strength, item }),
      ),
    ),
  );
const appliedArb = fc
  .uniqueArray(itemArb, { selector: (i) => i.key, maxLength: 6 })
  .map((items) =>
    Object.freeze(Object.fromEntries(items.map((item) => [item.key, item]))),
  );
const capacityArb = fc.integer({ min: 0, max: 7 });
const fitsArb = fc
  .option(fc.integer({ min: 0, max: 9 }), { nil: undefined })
  .map((budget) =>
    budget === undefined
      ? undefined
      : (items: readonly Item[]) =>
          items.reduce((sum, item) => sum + WEIGHT[item.key], 0) <= budget,
  );
const listInputArb = fc.record({
  current: currentArb,
  admin: adminArb,
  applied: appliedArb,
  capacity: capacityArb,
  fits: fitsArb,
});

const keys = (items: readonly Item[]): string[] => items.map(keyOf);

describe("merge properties", () => {
  it("P1 merging a value again with its result changes nothing", () => {
    const value = fc.constantFrom("system", "light", "dark");
    let keptOverAdmin = 0;
    fc.assert(
      fc.property(
        fc.record({
          current: value,
          admin: fc.option(fc.record({ strength: STRENGTH, value }), {
            nil: undefined,
          }),
          applied: fc.option(value, { nil: undefined }),
          initial: value,
        }),
        (x) => {
          const r1 = mergeOrganizationValue(x);
          if (
            x.admin?.strength === "recommended" &&
            x.current !== x.admin.value &&
            r1.value === x.current
          ) {
            keptOverAdmin += 1;
          }
          expect(
            mergeOrganizationValue({
              ...x,
              current: r1.value,
              applied: r1.applied,
            }),
          ).toEqual(r1);
        },
      ),
    );
    expect(keptOverAdmin).toBeGreaterThan(0);
  });

  it("P2 merging a list again with its result changes nothing", () => {
    let withSkips = 0;
    let withRemovals = 0;
    fc.assert(
      fc.property(listInputArb, (raw) => {
        const input = { ...raw, keyOf };
        const r1 = mergeOrganizationList(input);
        if (r1.skipped.length > 0) {
          withSkips += 1;
        }
        const out = keys(r1.items);
        if (keys(input.current).some((k) => !out.includes(k))) {
          withRemovals += 1;
        }
        expect(
          mergeOrganizationList({
            ...input,
            current: Object.freeze(r1.items),
            applied: Object.freeze(r1.applied),
          }),
        ).toEqual(r1);
      }),
    );
    expect(withSkips).toBeGreaterThan(0);
    expect(withRemovals).toBeGreaterThan(0);
  });

  it("P3 keeps current positions and appends in document order", () => {
    fc.assert(
      fc.property(listInputArb, (raw) => {
        const input = { ...raw, keyOf };
        const r = mergeOrganizationList(input);
        const cur = keys(input.current);
        const out = keys(r.items);
        const adminKeys = input.admin.map((a) => a.key);
        const kept = cur.filter((k) => out.includes(k));
        expect(out.slice(0, kept.length)).toEqual(kept);
        const added = out.slice(kept.length);
        expect(added.filter((k) => cur.includes(k))).toEqual([]);
        expect(added).toEqual(adminKeys.filter((k) => added.includes(k)));
        for (const k of cur.filter((key) => !out.includes(key))) {
          expect(Object.hasOwn(input.applied, k)).toBe(true);
          expect(adminKeys).not.toContain(k);
        }
        for (const k of r.skipped) {
          expect(r.items.find((i) => i.key === k)).toEqual(
            input.current.find((i) => i.key === k),
          );
          expect(Object.hasOwn(r.applied, k)).toBe(
            Object.hasOwn(input.applied, k),
          );
          expect(r.applied[k]).toEqual(input.applied[k]);
        }
      }),
    );
  });

  it("P4 a user's reordering survives the next merge", () => {
    let movedAdministered = 0;
    fc.assert(
      fc.property(
        listInputArb,
        fc.shuffledSubarray([0, 1, 2, 3, 4, 5], {
          minLength: 6,
          maxLength: 6,
        }),
        (raw, permutation) => {
          const input = { ...raw, keyOf };
          const r1 = mergeOrganizationList(input);
          const reordered = Object.freeze(
            permutation
              .filter((index) => index < r1.items.length)
              .map((index) => r1.items[index]),
          );
          if (
            reordered.some(
              (item, position) =>
                Object.hasOwn(r1.applied, item.key) &&
                r1.items[position] !== item,
            )
          ) {
            movedAdministered += 1;
          }
          const r2 = mergeOrganizationList({
            ...input,
            current: reordered,
            applied: Object.freeze(r1.applied),
          });
          expect(r2.items).toEqual(reordered);
          expect(r2.applied).toEqual(r1.applied);
          expect(r2.skipped).toEqual(r1.skipped);
        },
      ),
    );
    expect(movedAdministered).toBeGreaterThan(0);
  });
});
