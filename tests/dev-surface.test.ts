import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

// THE POINT OF A BUILD FLAG IS THAT THE CODE IS NOT THERE.
//
// A runtime "debug mode" would put the development surface into the released
// extension and switch it off. Present-but-disabled is a different and worse
// thing: the path exists, and anything that can write the settings store can
// reach it. `__ARW_DEV_SURFACE__` is replaced at build time instead, so a
// production build folds the branches away entirely.
//
// That claim is only worth making if something checks it, and it cannot be
// checked by reading the source — the source has the code, that is the whole
// design. So this builds the product both ways and reads the bundles.

const root = resolve(import.meta.dirname, "..");

// NOT INTO `dist`. This builds the product three times, and `dist` is read by
// other tests in the same run — one of them checks that the manifest points at
// files vite emitted. Vitest runs files in parallel workers, so a build here
// landed in the middle of a read there and failed it, intermittently, with an
// error about the manifest. Twice it was written off as load. 実測 2026-08-24.
//
// A test that mutates a directory other tests read is a shared mutable, and no
// amount of ordering inside this file fixes it. So it builds somewhere of its
// own and leaves `dist` alone.
const OUT = "dist-dev-surface-test";

const build = (dev: boolean): string => {
  execFileSync("npx", ["vite", "build", "--outDir", OUT], {
    cwd: root,
    stdio: "ignore",
    env: dev
      ? { ...process.env, ARW_DEV_SURFACE: "1" }
      : { ...process.env, ARW_DEV_SURFACE: "" },
  });
  return readdirSync(resolve(root, OUT))
    .filter((name) => name.endsWith(".js"))
    .map((name) => readFileSync(resolve(root, OUT, name), "utf8"))
    .join("\n");
};

// One production build serves every test that reads it.
let production: string | null = null;
const productionBundle = (): string => (production ??= build(false));

// Strings that exist ONLY in the development surface. The first attempt used
// the options-page URL and was wrong: two other things legitimately mention it
// (the provider messages accept that page, and `validateConfigurationSender`
// already has an "options" sender kind). A marker has to be unique to be
// evidence.
//
// What this proves: the surface itself is not in the bundle. What it does not
// prove: that the `fromDevSurface` check left no residue — a function folded to
// `return false` may or may not survive minification, and either way it cannot
// admit anybody, because the constant it reads is the literal `false`.
const MARKERS = [
  "Development surface",
  "Start direct switch",
  "dev-surface-profile",
  // The replay seam goes with it. A released build that could be scripted into
  // believing a service said something is the same hole by another door.
  "dev.recordings",
  "Replay these",
];

afterAll(() => {
  rmSync(resolve(root, OUT), { recursive: true, force: true });
});

// The build stamps the commit it was made from, and whether the tree was clean.
// Checked here rather than by reading the config, because a `define` that names
// something nothing references is folded away and would leave the report saying
// "cannot tell" for ever.
describe("what a build says about itself", () => {
  // A COMMIT, not THE commit. Comparing to HEAD would say nothing about the
  // thing that can actually break: a `define` that never reached the bundle,
  // leaving the report to answer "cannot tell" for ever.
  //
  // Read from a build of its own, not from `dist`: `pnpm run check` runs the
  // tests before the build, so a fresh clone has no `dist` yet.
  it("carries the commit it was built from into the product", () => {
    const bundle = productionBundle();

    expect(bundle).toMatch(/commit:"[0-9a-f]{7,40}"/);
    // The define was applied rather than left as a name nothing replaced.
    expect(bundle).not.toContain("__ARW_VCS_REVISION__");
  }, 180_000);
});

describe("The development-only surface", () => {
  it("is absent from a production build, not merely switched off", () => {
    const bundle = productionBundle();

    for (const marker of MARKERS) expect(bundle).not.toContain(marker);
  }, 180_000);

  it("is present when the build asks for it, so the flag is doing something", () => {
    const bundle = build(true);

    expect(bundle).toContain("Development surface");
  }, 180_000);
});
