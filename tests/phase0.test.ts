import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

describe("Extension baseline invariants with active Phase 1 surfaces", () => {
  it("declares a minimal Manifest V3 extension with stable local entries", () => {
    const manifest = JSON.parse(read("public/manifest.json")) as Record<
      string,
      unknown
    >;
    const action = manifest.action as Record<string, unknown>;
    const background = manifest.background as Record<string, unknown>;
    const contentSecurityPolicy = manifest.content_security_policy as Record<
      string,
      string
    >;
    const sandbox = manifest.sandbox as { pages: string[] };
    const optionsUi = manifest.options_ui as {
      page: string;
      open_in_tab: boolean;
    };

    expect(manifest.manifest_version).toBe(3);
    expect(action.default_popup).toBe("popup.html");
    expect(optionsUi.page).toBe("options.html");
    expect(optionsUi.open_in_tab).toBe(true);
    expect(background.service_worker).toBe("service-worker.js");
    expect(background.type).toBe("module");
    expect(manifest.permissions).toEqual([
      "storage",
      "tabs",
      "alarms",
      "offscreen",
      "tabGroups",
      // Injecting the content script into Console tabs that were already open
      // when this extension started — a declared script never reaches them,
      // and until it does nothing can observe the session they hold. It does
      // NOT widen reach: injection is confined to `host_permissions` below.
      "scripting",
      "idle",
      // Redirecting the loopback sign-in callback (127.0.0.1:53682) onto the
      // extension's page only acts on hosts the extension holds permission for,
      // and unlike plain declarativeNetRequest carries no install warning.
      "declarativeNetRequestWithHostAccess",
    ]);
    expect(manifest.web_accessible_resources).toEqual([
      {
        resources: ["identity-center-callback.html"],
        matches: ["https://*.app.aws/*", "https://*.awsapps.com/*"],
      },
    ]);
    // THE SIGN-IN HOST IS A WILDCARD, and that was a decision rather than a
    // convenience. AWS serves its session chooser from the REGIONAL sign-in
    // host — 実測 2026-08-25 — and the extension only ever held the bare one.
    // The Console entry beside it has been a wildcard from the start, so the
    // warning Chrome shows keeps its shape; what changes is that an update
    // asks to be re-approved, which is the price of reaching that page at all.
    expect(manifest.host_permissions).toEqual([
      "https://*.console.aws.amazon.com/*",
      "https://*.signin.aws.amazon.com/*",
    ]);
    expect(manifest.content_scripts).toEqual([
      {
        matches: ["https://*.console.aws.amazon.com/*"],
        js: ["console-content-script.js"],
        run_at: "document_idle",
      },
      {
        matches: ["https://signin.aws.amazon.com/switchrole*"],
        js: ["switch-role-content-script.js"],
        run_at: "document_idle",
      },
      // AWS's own "Choose your AWS session". Narrowed to `/sessions` rather
      // than the whole host: the rest of sign-in is where credentials are
      // typed, and nothing here has any business being in those pages.
      {
        matches: ["https://*.signin.aws.amazon.com/sessions*"],
        js: ["session-chooser-content-script.js"],
        run_at: "document_idle",
      },
    ]);
    expect(manifest).not.toHaveProperty("optional_permissions");
    // Plain 'self' and nothing else: Manifest V3 rejects any other
    // extension_pages value outright — a script hash made the extension
    // refuse to load, which is why the pre-paint theme stamp is a file.
    expect(contentSecurityPolicy.extension_pages).toBe(
      "script-src 'self'; object-src 'none'; base-uri 'none'; frame-src 'self'; child-src 'self'; default-src 'self'; img-src 'self' data:; form-action 'none'; connect-src 'self' https://*.amazonaws.com https://console.aws.amazon.com https://*.console.aws.amazon.com https://signin.aws.amazon.com https://*.signin.aws.amazon.com https://*.app.aws http://127.0.0.1:*; require-trusted-types-for 'script'; trusted-types 'none'",
    );
    expect(contentSecurityPolicy.extension_pages).not.toMatch(
      /unsafe-eval|unsafe-inline/i,
    );
    expect(contentSecurityPolicy.sandbox).toBe(
      "sandbox allow-scripts; default-src 'none'; script-src 'self' 'unsafe-eval'; worker-src 'none'; connect-src 'none'; form-action 'none'; frame-src 'none'; child-src 'none'; img-src 'none'; media-src 'none'; object-src 'none'; base-uri 'none'",
    );
    expect(JSON.stringify(manifest).match(/unsafe-eval/gi)).toHaveLength(1);
    expect(
      JSON.stringify({
        ...manifest,
        content_security_policy: {
          ...contentSecurityPolicy,
          sandbox: "",
        },
      }),
    ).not.toMatch(/unsafe-eval/i);
    expect(sandbox.pages).toEqual(["sandbox.html"]);
    const packagedEntries = [
      action.default_popup,
      optionsUi.page,
      background.service_worker,
      ...sandbox.pages,
      ...(manifest.content_scripts as Array<{ js: string[] }>).flatMap(
        ({ js }) => js,
      ),
    ];
    expect(packagedEntries).not.toContainEqual(
      expect.stringMatching(/^(?:https?:)?\/\//i),
    );
  });

  it("keeps the popup packaged, module-based, and free of inline handlers", () => {
    const popup = read("popup.html");

    expect(popup).toContain('<html lang="en">');
    expect(popup).toContain("<main>");
    expect(popup).toContain(
      '<script type="module" src="/src/popup.ts"></script>',
    );
    expect(popup).not.toMatch(/(?:^|\s)on[a-z][a-z0-9:-]*\s*=/i);
    expect(read("src/popup.ts")).not.toMatch(/innerHTML|outerHTML|eval\(/);
  });

  it("keeps the options page packaged, module-based, and free of inline handlers", () => {
    const options = read("options.html");

    expect(options).toContain('<html lang="en">');
    expect(options).toContain("<main>");
    expect(options).toContain(
      '<script type="module" src="/src/options.ts"></script>',
    );
    expect(options).not.toMatch(/(?:^|\s)on[a-z][a-z0-9:-]*\s*=/i);
    expect(read("src/options.ts")).not.toMatch(/innerHTML|outerHTML|eval\(/);
  });

  it("clears popup loading status after either successful configuration result", () => {
    const source = read("src/popup.ts");
    const successfulLoad = source.match(
      /if \(result\.ok\) \{([\s\S]*?)\n\s{8}return;/,
    )?.[1];

    // A configuration that loaded says nothing at all: the banner region is for
    // what needs attention, and a permanent "loaded" there is what teaches the
    // reader to stop looking at the one place a real problem would appear. The
    // loading text still has to be cleared, which is what this checks.
    expect(successfulLoad).toContain('status.textContent = ""');
    // The answer, whatever it was, is handed to the list — including a null,
    // which is a read that arrived and said this machine has none. What the
    // list then SHOWS for each of those is checked by building it:
    // tests/profile-list-section.test.ts.
    expect(successfulLoad).toContain("profiles.setActive(result.active)");
  });

  // An expired session means the configuration cannot be REFRESHED, not that
  // the roles in it stopped existing. A popup that empties its list the moment
  // a read fails takes away the one thing the window is for, at exactly the
  // moment the user is most likely to be reaching for it.
  it("never clears the role list because a configuration read failed", () => {
    const source = read("src/popup.ts");
    const failedLoad = source.slice(source.indexOf("copy.configurationUnable"));

    // A failed read is reported AS a failed read. Handing the list a null here
    // would tell the reader there is no configuration — the opposite advice,
    // and the defect this whole class of bug consists of. What the list does
    // with each of the two is checked by building it:
    // tests/profile-list-section.test.ts.
    expect(failedLoad).not.toContain("setActive(null)");
    expect(failedLoad).toContain(
      'profiles.setUnreadable("CONFIGURATION_UNREADABLE")',
    );
  });

  it("keeps the active service worker free of extension or AWS side effects", () => {
    const worker = read("src/background/service-worker.ts");

    expect(worker).toContain('from "./message-router"');
    expect(worker).not.toMatch(/fetch\(|https?:\/\//);
    expect(worker).toContain("reconcile();");
    expect(worker).toContain("onConfigurationActivated: () => reconcile()");
    expect(worker).toContain("tabs.onUpdated.addListener");
    expect(worker).toContain('changeInfo.status === "complete"');
    expect(worker).toContain("changeInfo.url");
    expect(worker).toContain("tabs.onActivated.addListener");
    expect(worker).toContain("tabs.onRemoved.addListener");
    expect(worker).toMatch(/alarms/);
    // `chrome.tabGroups`, not the word: grouping goes through ./tab-groups so
    // the chrome API stays in one file, and the bare word caught the worker's
    // own name for the thing that calls it — a guard that fires on spelling
    // teaches people to rename around it.
    expect(worker).not.toMatch(/chrome\.tabGroups|sign.?out|eval\(|\bfetch\(/i);
  });

  it("pins the required baseline metadata and exposes canonical checks", () => {
    const packageJson = JSON.parse(read("package.json")) as {
      packageManager: string;
      scripts: Record<string, string>;
      devDependencies: Record<string, string>;
      dependencies?: Record<string, string>;
    };
    const required = [
      "typescript",
      "vite",
      "vitest",
      "eslint",
      "@eslint/js",
      "typescript-eslint",
      "prettier",
      "@types/chrome",
      "@types/node",
      // Measures which lines the tests actually reach. Added 2026-08-22, when
      // the suite had grown past the source it tests and nobody could say
      // whether that bought anything.
      "@vitest/coverage-v8",
      "fast-check",
      // Draws the icons from assets/icon.svg during the build. Chrome takes
      // only raster icons, and committed PNGs would be a second copy of the
      // picture that nothing keeps in step with the first.
      "@resvg/resvg-js",
    ];

    expect(packageJson.packageManager).toBe("pnpm@11.0.9");
    expect(packageJson.dependencies).toBeUndefined();
    expect(Object.keys(packageJson.devDependencies).sort()).toEqual(
      required.sort(),
    );
    for (const version of Object.values(packageJson.devDependencies)) {
      expect(version).toMatch(/^\d+\.\d+\.\d+$/);
    }
    expect(packageJson.scripts).toMatchObject({
      "format:check": expect.any(String),
      lint: expect.any(String),
      typecheck: expect.any(String),
      test: expect.any(String),
      build: expect.any(String),
      check: expect.stringContaining("pnpm run build"),
    });

    const workspace = read("pnpm-workspace.yaml");
    expect(workspace).toMatch(/^allowBuilds:\n {2}esbuild: true\noverrides:\n/);
    for (const line of workspace.split("\n").slice(3).filter(Boolean)) {
      expect(line).toMatch(/^ {2}"[a-z-]+@[^"]+": "\d+\.\d+\.\d+"$/);
    }
  });
});

describe("popup opens ready to type", () => {
  // Reaching one profile out of hundreds is what the popup is for, and typing
  // is how it is done. Focusing after the lists load would drop the first
  // keystrokes; focusing before it means the search is live immediately.
  it("focuses the search box before awaiting the loads", () => {
    const source = readFileSync(
      resolve(import.meta.dirname, "../src/popup.ts"),
      "utf8",
    );
    const focus = source.indexOf("filters.focus()");
    expect(focus, "the popup never focuses its search box").toBeGreaterThan(0);
    // Deliberately not the whole call as written. This looked for
    // `await Promise.all([load()` and broke the day a fourth load was added to
    // it, because prettier then wrapped the argument onto its own line — a
    // failure about formatting, reported as the search box losing focus.
    const loads = source.indexOf("await Promise.all(", focus);
    expect(
      loads,
      "search.focus() must come before the loads are awaited",
    ).toBeGreaterThan(focus);
    expect(
      source.indexOf("load()", loads),
      "the awaited loads must still include the profile load",
    ).toBeGreaterThan(loads);
  });
});
