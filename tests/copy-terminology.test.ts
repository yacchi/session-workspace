import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { describe, expect, it } from "vitest";

import { approvalNoticeCopy } from "../src/application/approval-notice-view";
import { hostAccessCopy } from "../src/application/host-access-section";
import { lifecycleCopy } from "../src/application/lifecycle-view-controller";
import { popupCopy } from "../src/application/popup-localization";
import { providerCopy } from "../src/application/provider-ui";
import { SUPPORTED_LOCALES, type Locale } from "../src/domain/locale";

const shape = (value: unknown): unknown => {
  if (typeof value === "function") return `fn/${value.length}`;
  if (Array.isArray(value)) return value.map(shape);
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(
      Object.keys(value as Record<string, unknown>)
        .sort()
        .map((key) => [key, shape((value as Record<string, unknown>)[key])]),
    );
  return typeof value;
};

const strings = (value: unknown): string[] =>
  typeof value === "string"
    ? [value]
    : typeof value === "object" && value !== null
      ? Object.values(value).flatMap(strings)
      : [];

const localesDir = resolve(import.meta.dirname, "../src/locales");
const groups = readdirSync(resolve(localesDir, "en")).sort();

const loadCopy = async (locale: Locale, file: string): Promise<unknown> => {
  const module = (await import(
    pathToFileURL(resolve(localesDir, locale, file)).href
  )) as Record<string, unknown>;
  expect(Object.keys(module), `${locale}/${file}`).toHaveLength(1);
  return Object.values(module)[0];
};

const otherLocales = SUPPORTED_LOCALES.filter((locale) => locale !== "en");

describe("every locale holds the English copy files with the English shape", () => {
  it("finds the English copy files", () => {
    expect(groups.length).toBeGreaterThan(0);
    for (const file of groups) expect(file).toMatch(/\.ts$/);
  });

  it.each(SUPPORTED_LOCALES)(
    "%s holds exactly the English file names",
    (locale) => {
      expect(readdirSync(resolve(localesDir, locale)).sort()).toEqual(groups);
    },
  );

  it.each(groups)("en/%s has a single export", async (file) => {
    await loadCopy("en", file);
  });

  describe.each(otherLocales)("%s", (locale) => {
    it.each(groups)(
      "%s has the English shape and its own object",
      async (file) => {
        const english = await loadCopy("en", file);
        const copy = await loadCopy(locale, file);
        expect(shape(copy)).toEqual(shape(english));
        expect(copy).not.toBe(english);
      },
    );
  });
});

describe("the prose is translated in every language", () => {
  it.each(otherLocales)(
    "%s differs from English for the prose keys",
    (locale) => {
      for (const key of [
        "providersIntro",
        "manualHelp",
        "refreshAllHelp",
        "storageIntro",
        "previewNotSaved",
      ] as const)
        expect(providerCopy(locale)[key], `${locale}: ${key}`).not.toBe(
          providerCopy("en")[key],
        );
      expect(popupCopy(locale).pasteConfiguration).not.toBe(
        popupCopy("en").pasteConfiguration,
      );
      expect(lifecycleCopy(locale).manual).not.toBe(lifecycleCopy("en").manual);
      expect(hostAccessCopy(locale).intro).not.toBe(hostAccessCopy("en").intro);
      expect(approvalNoticeCopy(locale).heading).not.toBe(
        approvalNoticeCopy("en").heading,
      );
    },
  );
});

describe("the Japanese copy keeps the technical vocabulary in English", () => {
  const ja = providerCopy("ja");

  it("labels the provider controls with their English verbs", () => {
    expect(ja.connect).toBe("Connect");
    expect(ja.fetch).toBe("Fetch");
    expect(ja.disconnect).toBe("Disconnect");
    expect(ja.selectHelp).toContain("Connect");
    expect(ja.selectHelp).toContain("Fetch");
    expect(ja.selectHelp).toContain("Disconnect");
    expect(ja.refreshAll).toContain("Fetch");
  });

  it("keeps product, protocol and configuration-key names verbatim", () => {
    expect(ja.startUrl).toContain("IAM Identity Center start URL");
    expect(ja.oidcRegion).toContain("OIDC");
    expect(ja.kindNames.s3).toContain("IAM Identity Center");
    expect(ja.sourceKindNames["identity-center"]).toContain("Identity Center");
    expect(ja.sourceKindNames.s3).toContain("S3");
    expect(ja.sectionManual).toBe("設定ファイル");
    expect(ja.manualHelp).toContain("AESR");
    expect(ja.storageModeNames.sync).toContain("Chrome sync");
    expect(ja.storageItemNames["configuration.provider.settings"]).toContain(
      "Provider",
    );
    expect(ja.columnColor).toBe("color");
    expect(ja.effectiveNoColor).toContain("color");
    expect(ja.effectiveSourceProfile("dev")).toContain("source_profile");
    expect(ja.scriptFailureNames.SCRIPT_CONTRACT_MISMATCH).toContain(
      "sources[i].text",
    );
  });

  it("keeps the same vocabulary in the popup and the lifecycle actions", () => {
    expect(popupCopy("ja").searchProfiles).toContain("Profile");
    expect(popupCopy("ja").pasteConfiguration).toContain("Provider");
    expect(lifecycleCopy("ja").manual).toContain("Switch Role");
  });

  it("leaves a plain descriptive noun in Japanese rather than inventing English prose", () => {
    expect(ja.kindNames.loopback).toBe("ローカルサービス");
    expect(ja.loopback).toContain("ローカルサービス");
    expect(ja.providerKindHelp).toContain("ローカルサービス");
    for (const line of strings(ja))
      for (const phrase of ["Native local service", "Local service"])
        expect(line).not.toContain(phrase);
  });

  it("uses no Japanese coinage for a term that the reader already knows in English", () => {
    const forbidden = [
      "取得元",
      "変換 JavaScript",
      "変換スクリプト",
      "プロファイル",
      "ソースデータ",
      "アーティファクト",
      "そのまま使える INI",
      "Chrome 同期",
      "認証ソース",
      "UI ソース",
      "開始 URL",
    ];
    const japanese = [
      ...strings(providerCopy("ja")),
      ...strings(popupCopy("ja")),
      ...strings(lifecycleCopy("ja")),
    ].map((line) => line.replaceAll("Chrome プロファイル", ""));
    for (const line of japanese)
      for (const term of forbidden) expect(line).not.toContain(term);
  });
});
