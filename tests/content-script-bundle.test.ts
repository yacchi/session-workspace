import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

// Chrome has no `"type": "module"` for content_scripts: an ES module bundle
// fails at load with "Cannot use import statement outside a module" and the
// content script silently never runs. The bundles must therefore be
// self-contained IIFEs, which is why they get their own build pass.
describe("content script bundles", () => {
  const manifest = JSON.parse(read("public/manifest.json")) as {
    content_scripts?: Array<{ js?: string[] }>;
    web_accessible_resources?: Array<{ resources?: string[] }>;
  };
  // Web-accessible resources are read too, and there are none today. There used
  // to be one — the page-world token reader, injected as a plain <script src>
  // and under exactly the same classic-script constraint — and the list is
  // still built from the manifest rather than written out here, so the next one
  // is checked without anybody remembering to add it.
  //
  // Only the SCRIPTS among them: a web-accessible HTML page is an extension page
  // built by the module build (identity-center-callback.html is one), not a
  // classic script, and has no IIFE bundle to check.
  const contentScripts = [
    ...(manifest.content_scripts?.flatMap((entry) => entry.js ?? []) ?? []),
    ...(manifest.web_accessible_resources?.flatMap(
      (entry) => entry.resources ?? [],
    ) ?? []),
  ].filter((file) => file.endsWith(".js"));

  it("declares content scripts in the manifest", () => {
    expect(contentScripts.length).toBeGreaterThan(0);
  });

  // Built on demand, so this passes on a tree that has never been built. It
  // used to RETRY, because another test file emptied `dist` underneath it
  // mid-run; that file now builds somewhere of its own, so the race is gone
  // and one attempt is the honest number. If this starts failing
  // intermittently again, something has taken up building into `dist` — look
  // there before adding attempts back.
  const readBundle = (file: string): string => {
    if (!existsSync(resolve(root, "dist", file)))
      execFileSync("node", ["scripts/build-content-scripts.ts"], {
        cwd: root,
        stdio: "ignore",
      });
    return read(resolve(root, "dist", file));
  };

  it("builds every content script as a self-contained classic script", () => {
    for (const file of contentScripts) {
      const bundle = readBundle(file);
      expect(bundle.length).toBeGreaterThan(0);
      // Static imports/exports are what break a classic script. Anchored to
      // line starts so a matching string inside the bundled code cannot pass
      // or fail this by accident.
      expect(bundle).not.toMatch(/^\s*import[\s{*"']/m);
      expect(bundle).not.toMatch(/^\s*export[\s{*]/m);
      expect(bundle).toMatch(/^\(function\(\)|^\(?\s*function\s*\(/);
    }
    // Rebuilding is a build, and it happens up to three times here while the
    // other file's `vite build` is wiping dist underneath it. The default
    // five-second budget turned that race into a timeout on a busy machine.
  }, 120_000);

  // NOTHING IN THE SUITE MAY BUILD INTO `dist`.
  //
  // `vite build` empties its output directory, and the content scripts come
  // from a second step no test runs. A test that builds into `dist` therefore
  // leaves the extension unloadable in the browser — silently, because the
  // test itself passes and `pnpm run check` puts the file back at the end.
  // Two extension loads were lost to it on 2026-08-24 before the suite was
  // suspected at all.
  it("leaves the built extension where the browser found it", () => {
    const offenders: string[] = [];
    for (const name of readdirSync(resolve(root, "tests"))) {
      if (!name.endsWith(".ts")) continue;
      // This file names the shape it forbids.
      if (name === "content-script-bundle.test.ts") continue;
      const text = read(resolve(root, "tests", name));
      for (const hit of text.matchAll(/"vite",\s*"build"([^\]]*)\]/g))
        if (!hit[1].includes("--outDir")) offenders.push(name);
    }
    expect(offenders).toEqual([]);
  });

  it("keeps the content scripts out of the module build", () => {
    const config = read("vite.config.ts");
    for (const file of contentScripts)
      expect(config).not.toContain(file.replace(/\.js$/, ""));
    expect(read("package.json")).toContain("build-content-scripts");
  });
});
