import { describe, expect, it } from "vitest";

import {
  closestLocale,
  isLocale,
  SUPPORTED_LOCALES,
} from "../src/domain/locale";

describe("closestLocale", () => {
  it.each([
    ["zh-TW", "zh-TW"],
    ["zh-HK", "zh-TW"],
    ["zh-MO", "zh-TW"],
    ["zh-Hant", "zh-TW"],
    ["zh-Hant-CN", "zh-TW"],
    ["zh-Hans-HK", "zh-CN"],
    ["zh", "zh-CN"],
    ["zh-CN", "zh-CN"],
    ["zh-SG", "zh-CN"],
    ["zh_TW", "zh-TW"],
    ["ZH-tw", "zh-TW"],
    ["zh_hant_cn", "zh-TW"],
    ["pt", "pt-BR"],
    ["pt-PT", "pt-BR"],
    ["pt-BR", "pt-BR"],
    ["en-US", "en"],
    ["ja", "ja"],
    ["ja-JP", "ja"],
    ["ko-KR", "ko"],
    ["de-AT", "de"],
    ["fr-CA", "fr"],
    ["es-419", "es"],
    ["it", "en"],
    ["kl", "en"],
    ["nb-NO", "en"],
    ["-", "en"],
    ["_", "en"],
    ["", "en"],
    [null, "en"],
    [undefined, "en"],
  ])("maps %j to %s", (input, expected) => {
    expect(closestLocale(input)).toBe(expected);
  });
});

describe("isLocale", () => {
  it.each(SUPPORTED_LOCALES)("accepts %s", (tag) => {
    expect(isLocale(tag)).toBe(true);
  });

  it.each(["zh_CN", "EN", "zh-cn", "pt", "zh", "", null, undefined, 1])(
    "rejects %j",
    (value) => {
      expect(isLocale(value)).toBe(false);
    },
  );
});
