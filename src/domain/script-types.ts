import scriptTypesSource from "../../examples/script.d.ts?raw";
import scriptTypesSourceJa from "../../examples/script.ja.d.ts?raw";

export type ScriptTypesLocale = "en" | "ja";

const SOURCES: Record<ScriptTypesLocale, string> = {
  en: scriptTypesSource,
  ja: scriptTypesSourceJa,
};

const PATHS: Record<ScriptTypesLocale, string> = {
  en: "examples/script.d.ts",
  ja: "examples/script.ja.d.ts",
};

export const scriptTypesSourceOf = (locale: ScriptTypesLocale): string =>
  SOURCES[locale];

export const scriptTypesPathOf = (locale: ScriptTypesLocale): string =>
  PATHS[locale];
