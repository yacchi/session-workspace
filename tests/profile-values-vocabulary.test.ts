import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// THE KEYS A SCRIPT AUTHOR HAS TO KNOW, AND THE ONES THIS BUILD READS, ARE THE
// SAME LIST.
//
// `examples/script.d.ts` is what a reader points their editor at. It
// used to say `values: Record<string, string>`, which is true and answers
// nothing: it does not say which key makes a profile switchable, and a script
// that emits profiles has to know. The vocabulary is written out there now — so
// it can go stale, and this is what notices.

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const declaredKeys = (): string[] => {
  const types = read("examples/script.d.ts");
  const start = types.indexOf("export interface ProfileValues {");
  const end = types.indexOf("}", types.indexOf("[key: string]", start));
  return [...types.slice(start, end).matchAll(/^ {2}([a-z_]+)\?: string;$/gm)]
    .map((match) => match[1])
    .sort();
};

// Every `v.<key>` and `values.<key>` the resolver reads off a profile. A
// trailing `(` means a method call on some other `v` — `v.replace(…)` is
// String.prototype, not a profile key — so those are not reads of a value.
const readKeys = (): string[] => {
  const source = read("src/domain/configuration.ts");
  return [
    ...new Set(
      [...source.matchAll(/\b(?:v|values)\.([a-z_]+)\b(?!\s*\()/g)].map(
        (match) => match[1],
      ),
    ),
  ].sort();
};

describe("the profile keys the types declare", () => {
  it("are exactly the ones this build reads", () => {
    expect(declaredKeys()).toEqual(readKeys());
  });

  it("leave room for everything else, because other keys are carried through", () => {
    expect(read("examples/script.d.ts")).toContain(
      "[key: string]: string | undefined;",
    );
  });
});
