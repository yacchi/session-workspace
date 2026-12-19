import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { releaseUrl } from "../src/application/release-link";
import { SUPPORTED_LOCALES } from "../src/domain/locale";
import { providerCopy } from "../src/application/provider-ui";

const root = resolve(import.meta.dirname, "..");
const manifest = JSON.parse(
  readFileSync(resolve(root, "public/manifest.json"), "utf8"),
) as { version: string };

describe("the version shown on the settings page", () => {
  it("links to the release tag of the manifest version", () => {
    expect(releaseUrl(manifest.version)).toBe(
      `https://github.com/yacchi/session-workspace/releases/tag/v${manifest.version}`,
    );
  });

  it("reads the version from the manifest at run time", () => {
    const source = readFileSync(resolve(root, "src/options.ts"), "utf8");
    expect(source).toContain(
      "releaseUrl(chrome.runtime.getManifest().version)",
    );
    expect(source).toContain("text.optionsVersion(");
  });

  it.each(SUPPORTED_LOCALES)("%s names the version", (locale) => {
    expect(providerCopy(locale).optionsVersion("9.8.7")).toContain("9.8.7");
  });
});
