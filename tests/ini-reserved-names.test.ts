import { afterEach, describe, expect, it } from "vitest";

import { formatIni, isEmittableIniName, parseIni } from "../src/domain/ini";

// A NAME THAT IS ALSO A PROPERTY OF EVERY OBJECT.
//
// The INI text comes from places this extension does not control — an S3
// object, a local service, a pasted file — and every key and profile name in it
// becomes a property of a plain object. `__proto__` and `constructor` resolve
// through the prototype chain, so an indented line under one of them wrote onto
// `Object.prototype` itself, or replaced `Object.keys` with a string, for every
// script in the extension until storage was cleared.

describe("names that would reach the prototype chain", () => {
  afterEach(() => {
    delete (Object.prototype as Record<string, unknown>).pwned;
  });

  it("does not write a nested group under __proto__ onto Object.prototype", () => {
    const parsed = parseIni(
      "[profile x]\n__proto__ = a\n  pwned = yes\nregion = us-east-1\n",
      "tolerant",
    );

    expect(({} as Record<string, unknown>).pwned).toBeUndefined();
    expect(Object.hasOwn(parsed.profiles[0].subsections, "__proto__")).toBe(
      false,
    );
    expect(parsed.profiles[0].values.region).toBe("us-east-1");
    expect(parsed.diagnostics.length).toBeGreaterThan(0);
  });

  it("does not replace a built-in through constructor", () => {
    const keys = Object.keys;
    parseIni("[profile x]\nconstructor = a\n  keys = x\n", "tolerant");

    expect(Object.keys).toBe(keys);
  });

  it("does not let an empty __proto__ group replace the section's prototype", () => {
    const parsed = parseIni(
      "[profile x]\n__proto__ =\n  region = eu-west-1\n",
      "tolerant",
    );

    expect(Object.getPrototypeOf(parsed.profiles[0].subsections)).toBe(
      Object.prototype,
    );
    expect(parsed.profiles[0].subsections).toEqual({});
  });

  it("skips a section named after a prototype property", () => {
    const parsed = parseIni(
      "[profile constructor]\nregion = a\n[profile ok]\nregion = b\n",
      "tolerant",
    );

    expect(parsed.profiles.map((p) => p.name)).toEqual(["ok"]);
  });

  it("is refused as a name to write, so a written file reads back the same", () => {
    expect(isEmittableIniName("__proto__")).toBe(false);
    expect(isEmittableIniName("constructor")).toBe(false);
    // The rule is about these exact names, not about the words inside them.
    expect(isEmittableIniName("constructor-admin")).toBe(true);
    expect(
      parseIni(
        formatIni({
          profiles: [
            {
              name: "constructor-admin",
              values: { region: "a" },
              subsections: {},
              order: 0,
              line: 1,
            },
          ],
          sections: [],
        }),
      ).profiles[0].name,
    ).toBe("constructor-admin");
  });
});
