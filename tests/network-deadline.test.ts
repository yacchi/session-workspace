import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return path.endsWith(".ts") ? [path] : [];
  });

// The call, and enough of what follows to see its options object.
const fetchCalls = (source: string): { line: number; text: string }[] => {
  const found: { line: number; text: string }[] = [];
  // `await fetch(` is a call. A bare `fetch(` is a method or a type
  // declaration named for the thing it wraps, and has nothing to abort.
  const pattern = /await fetch\(/g;
  let match: RegExpExecArray | null;
  while ((match = pattern.exec(source)) !== null) {
    let depth = 1;
    let index = match.index + match[0].length;
    while (depth > 0 && index < source.length) {
      if (source[index] === "(") depth += 1;
      else if (source[index] === ")") depth -= 1;
      index += 1;
    }
    found.push({
      line: source.slice(0, match.index).split("\n").length,
      text: source.slice(match.index, index),
    });
  }
  return found;
};

// EVERY REQUEST THIS EXTENSION MAKES IS UNATTENDED at least some of the time:
// a renewal fires on an alarm, with nobody watching to notice that nothing
// happened. A `fetch` with no deadline turns a stalled network into silence —
// measured 2026-08-22, where a renewal reached the network, never came back,
// and left one half-written record and no diagnostic at all.
//
// A refusal is something the extension can report, retry and be judged on.
// A hang is not. So this walks the tree rather than trusting a review: the next
// `fetch` somebody adds has to say when it gives up.
describe("every request gives up eventually", () => {
  it("passes a signal to every fetch in the extension", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles("src")) {
      const source = readFileSync(file, "utf8");
      for (const call of fetchCalls(source)) {
        if (call.text.includes("signal")) continue;
        offenders.push(`${file}:${call.line}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});
