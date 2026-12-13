export const SUPPORTED_LOCALES = [
  "en",
  "ja",
  "zh-CN",
  "zh-TW",
  "ko",
  "de",
  "fr",
  "es",
  "pt-BR",
] as const;

export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const isLocale = (value: unknown): value is Locale =>
  (SUPPORTED_LOCALES as readonly unknown[]).includes(value);

export const LOCALE_NAMES: Readonly<Record<Locale, string>> = {
  en: "English",
  ja: "日本語",
  "zh-CN": "简体中文",
  "zh-TW": "繁體中文",
  ko: "한국어",
  de: "Deutsch",
  fr: "Français",
  es: "Español",
  "pt-BR": "Português (Brasil)",
};

export const closestLocale = (language: string | null | undefined): Locale => {
  const parts = (language ?? "").toLowerCase().split(/[-_]/);
  const [primary, ...rest] = parts;

  if (primary === "zh") {
    if (rest.includes("hant")) {
      return "zh-TW";
    }
    if (rest.includes("hans")) {
      return "zh-CN";
    }
    if (rest.some((part) => part === "tw" || part === "hk" || part === "mo")) {
      return "zh-TW";
    }
    return "zh-CN";
  }

  if (primary === "pt") {
    return "pt-BR";
  }

  if (isLocale(primary)) {
    return primary;
  }

  return "en";
};
