import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
// NOT INTO `dist`. `vite build` empties its output directory, and the content
// scripts are emitted by a SECOND step (`scripts/build-content-scripts.ts`)
// that this test does not run — so building here left a `dist` the browser
// refuses outright: "console-content-script.js を読み込むことができませんでした".
//
// It cost the reader two extension loads on 2026-08-24 before the wipe was
// traced back to the test suite rather than to the build. `pnpm run check`
// hid it, because its last step is a full build that puts the file back; a
// bare `vitest run` leaves the tree broken and says nothing.
//
// `tests/content-script-bundle.test.ts` had grown a retry loop around this
// race. That loop is gone with the cause.
const OUT = "dist-options-adversarial-test";
// A FULL BUILD IS NOT A FIVE-SECOND TEST. This one runs vite over the whole
// extension, in a worker that is one of several, on a machine that is running
// the rest of the suite at the same time — and the default budget made it fail
// as a timeout whenever the machine was busy, which reads as a broken build.
const BUILD_TIMEOUT_MS = 120_000;
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

afterAll(() => {
  rmSync(resolve(root, OUT), { recursive: true, force: true });
});

describe("phase7 options/popup split adversarial checks", () => {
  it(
    "builds an options page whose manifest-referenced file actually exists in dist",
    () => {
      execFileSync("pnpm", ["exec", "vite", "build", "--outDir", OUT], {
        cwd: root,
        stdio: "pipe",
      });

      const manifest = JSON.parse(read(`${OUT}/manifest.json`)) as {
        options_ui: { page: string };
        icons: Record<string, string>;
        action: { default_icon: Record<string, string> };
      };
      const optionsPage = manifest.options_ui.page;

      // The manifest must point at a file vite actually emitted, not just a
      // string that happens to look right.
      expect(existsSync(resolve(root, OUT, optionsPage))).toBe(true);
      expect(existsSync(resolve(root, OUT, "options.js"))).toBe(true);
      expect(existsSync(resolve(root, OUT, "popup.html"))).toBe(true);

      const builtOptionsHtml = read(`${OUT}/${optionsPage}`);
      expect(builtOptionsHtml).toContain('src="/options.js"');

      // The icons exist only in the build — they are drawn from the SVG while
      // it runs — so the build is the only place to check that every path the
      // manifest names was emitted, at the size it is declared under.
      const icons = { ...manifest.icons, ...manifest.action.default_icon };
      expect(Object.keys(icons).length).toBeGreaterThan(0);
      for (const [size, path] of Object.entries(icons)) {
        const png = readFileSync(resolve(root, OUT, path));
        // IHDR: width and height are the big-endian words at bytes 16 and 20.
        expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([
          Number(size),
          Number(size),
        ]);
      }
    },
    BUILD_TIMEOUT_MS,
  );

  it("keeps popup.html free of the settings-form markup that now belongs to options.html", () => {
    const popupHtml = read("popup.html");
    const optionsHtml = read("options.html");

    // Both shells are expected to be near-empty mount points; the actual
    // regression this guards is a worker inlining static settings <input>
    // markup into popup.html instead of building it from options.ts.
    for (const shell of [popupHtml, optionsHtml]) {
      expect(shell).not.toMatch(/<input/i);
      expect(shell).not.toMatch(/<select/i);
      expect(shell).not.toMatch(/<form/i);
    }
    expect(popupHtml).toContain('src="/src/popup.ts"');
    expect(optionsHtml).toContain('src="/src/options.ts"');
    expect(popupHtml).not.toBe(optionsHtml);
  });
});
