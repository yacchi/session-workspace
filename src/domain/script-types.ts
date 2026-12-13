import scriptTypesSource from "../../examples/script.d.ts?raw";
import scriptTypesSourceJa from "../../examples/script.ja.d.ts?raw";
import type { Locale } from "./locale";

const SOURCES: Partial<Record<Locale, string>> = {
  ja: scriptTypesSourceJa,
};

const PATHS: Partial<Record<Locale, string>> = {
  ja: "examples/script.ja.d.ts",
};

export const scriptTypesSourceOf = (locale: Locale): string =>
  SOURCES[locale] ?? scriptTypesSource;

export const scriptTypesPathOf = (locale: Locale): string =>
  PATHS[locale] ?? "examples/script.d.ts";
