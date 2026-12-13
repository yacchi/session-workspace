import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

import { scriptTypesPathOf } from "../src/domain/script-types";

// An annotation naming a type that is not there is worse than none: the editor
// silently resolves it to `any`, so the script looks checked and is not.

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => readFileSync(resolve(root, path), "utf8");

const annotated = (source: string): string[] => [
  ...new Set(
    [...source.matchAll(/@type\s*\{([A-Za-z_$][\w$]*)/g)].map(
      (match) => match[1],
    ),
  ),
];

const declared = (source: string): Set<string> =>
  new Set(
    [...source.matchAll(/^export (?:type|interface) ([A-Za-z_$][\w$]*)/gm)].map(
      (match) => match[1],
    ),
  );

describe("The types the example scripts annotate themselves with", () => {
  const scripts = readdirSync(resolve(root, "examples")).filter((name) =>
    name.endsWith(".js"),
  );

  it("are declared in the reference the reader is pointed at", () => {
    expect(scripts.length).toBeGreaterThan(0);
    for (const locale of ["en", "ja"] as const) {
      const known = declared(read(scriptTypesPathOf(locale)));
      for (const script of scripts) {
        const used = annotated(read(`examples/${script}`));
        expect(used.length).toBeGreaterThan(0);
        for (const name of used)
          expect([locale, script, name, true]).toEqual([
            locale,
            script,
            name,
            known.has(name),
          ]);
      }
    }
  });
});
