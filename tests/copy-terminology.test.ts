import { describe, expect, it } from "vitest";

import { lifecycleCopy } from "../src/application/lifecycle-view-controller";
import { popupCopy } from "../src/application/popup-localization";
import { providerCopy } from "../src/application/provider-ui";

const shape = (value: unknown): unknown => {
  if (typeof value === "function") return "fn";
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

describe("copy is structurally parallel across languages", () => {
  it("gives providerCopy, popupCopy and lifecycleCopy the same keys in both languages", () => {
    expect(shape(providerCopy("ja"))).toEqual(shape(providerCopy("en")));
    expect(shape(popupCopy("ja"))).toEqual(shape(popupCopy("en")));
    expect(shape(lifecycleCopy("ja"))).toEqual(shape(lifecycleCopy("en")));
  });

  it("never leaves a Japanese string equal to its English counterpart for the prose keys", () => {
    const ja = providerCopy("ja");
    const en = providerCopy("en");
    for (const key of [
      "providersIntro",
      "manualHelp",
      "refreshAllHelp",
      "storageIntro",
      "previewNotSaved",
    ] as const)
      expect(ja[key]).not.toBe(en[key]);
  });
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
    expect(ja.sectionManual).toBe("手動設定");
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
