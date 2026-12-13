import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { SUPPORTED_LOCALES } from "../src/domain/locale";

const root = resolve(import.meta.dirname, "..");
const readJson = (path: string): Record<string, unknown> =>
  JSON.parse(readFileSync(resolve(root, path), "utf8")) as Record<
    string,
    unknown
  >;

describe("manifest locales", () => {
  const manifest = readJson("public/manifest.json");
  const locales = readdirSync(resolve(root, "public/_locales"));
  const referenced = [
    ...JSON.stringify(manifest).matchAll(/__MSG_(\w+)__/g),
  ].map((match) => match[1]);

  it("has the default locale among the locales", () => {
    expect(locales).toContain(manifest.default_locale);
  });

  it("has one directory per supported locale", () => {
    expect([...locales].sort()).toEqual(
      SUPPORTED_LOCALES.map((locale) => locale.replace("-", "_")).sort(),
    );
  });

  it.each(locales)("%s defines every message the manifest names", (locale) => {
    const messages = readJson(`public/_locales/${locale}/messages.json`);
    for (const key of referenced) {
      expect(messages, `${locale}: ${key}`).toHaveProperty([key, "message"]);
    }
  });

  it("keeps the description within the store's 132 characters", () => {
    for (const locale of locales) {
      const messages = readJson(`public/_locales/${locale}/messages.json`) as {
        extDescription: { message: string };
      };
      expect(
        [...messages.extDescription.message].length,
        locale,
      ).toBeLessThanOrEqual(132);
    }
  });
});
