import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { IDENTITY_CENTER_CALLBACK_PAGE } from "../src/domain/identity-center-authorization";

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

describe("Identity Center callback page build inputs", () => {
  it("is a Vite input under the name used by the protocol", () => {
    expect(read("vite.config.ts")).toContain(
      `"identity-center-callback": "${IDENTITY_CENTER_CALLBACK_PAGE}"`,
    );
  });

  it("is listed as a whole token in the format check", () => {
    const script = JSON.parse(read("package.json")).scripts["format:check"];
    expect(script.split(" ")).toContain(IDENTITY_CENTER_CALLBACK_PAGE);
  });

  it("is exposed through the manifest web accessible resources", () => {
    const resources = JSON.parse(
      read("public/manifest.json"),
    ).web_accessible_resources;
    expect(Array.isArray(resources)).toBe(true);
    expect(
      resources.some((entry: { resources?: string[] }) =>
        entry.resources?.includes(IDENTITY_CENTER_CALLBACK_PAGE),
      ),
    ).toBe(true);
  });
});
