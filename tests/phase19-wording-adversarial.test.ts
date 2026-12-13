import { describe, expect, it } from "vitest";

import { providerCopy } from "../src/application/provider-ui";
import { popupCopy } from "../src/application/popup-localization";
import { lifecycleCopy } from "../src/application/lifecycle-view-controller";

// This copy pass was supposed to keep a fixed vocabulary in English while
// translating everything else into Japanese. These tests are adversarial: they
// assume the worker's own tests (tests/copy-terminology.test.ts) may have been
// written to fit whatever the worker actually produced, rather than to check
// it against an independent standard. So here we re-derive the standard from
// the task brief and check the shipped copy against it directly.

const collectStrings = (value: unknown): string[] => {
  if (typeof value === "string") return [value];
  if (typeof value === "function") return [];
  if (Array.isArray(value)) return value.flatMap(collectStrings);
  if (value !== null && typeof value === "object")
    return Object.values(value as Record<string, unknown>).flatMap(
      collectStrings,
    );
  return [];
};

describe("phase19 wording adversarial", () => {
  it("keeps the extension's own domain nouns in English verbatim, across every copy source", () => {
    // A representative sample of the terms the brief says must stay in
    // English: the configured-object nouns and the verbs that act on them.
    const requiredTerms = [
      "Provider",
      "Profile",
      "Source",
      "Connect",
      "Fetch",
      "Disconnect",
    ];
    const ja = providerCopy("ja");
    for (const term of requiredTerms) {
      const found = collectStrings(ja).some((line) => line.includes(term));
      expect
        .soft(
          found,
          `expected some Japanese provider-copy string to contain "${term}"`,
        )
        .toBe(true);
    }
  });

  it("never invents English prose for a plain descriptive term that is not on the keep-list", () => {
    // "ローカルサービス" (local service) is a plain descriptive noun, not a
    // product name, protocol, or one of this extension's domain nouns
    // (Provider/Source/Profile/Artifact). Rendering it as
    // English prose ("Local service" / "Native local service") is the
    // overcorrection the brief explicitly warns against: explanatory text
    // must be rewritten in Japanese, not replaced by English.
    const ja = providerCopy("ja");
    const offendingEnglishPhrases = ["Native local service", "Local service"];
    const strings = collectStrings(ja);
    for (const phrase of offendingEnglishPhrases) {
      const offenders = strings.filter((line) => line.includes(phrase));
      expect
        .soft(
          offenders,
          `"${phrase}" is prose translated to English, not a kept term`,
        )
        .toEqual([]);
    }
  });

  it("has identical key sets between the Japanese and English dictionaries for every copy source", () => {
    const shape = (value: unknown): unknown => {
      if (typeof value === "function") return "fn";
      if (Array.isArray(value)) return value.map(shape);
      if (value !== null && typeof value === "object")
        return Object.fromEntries(
          Object.keys(value as Record<string, unknown>)
            .sort()
            .map((key) => [
              key,
              shape((value as Record<string, unknown>)[key]),
            ]),
        );
      return typeof value;
    };
    expect(Object.keys(providerCopy("ja")).sort()).toEqual(
      Object.keys(providerCopy("en")).sort(),
    );
    expect(shape(providerCopy("ja"))).toEqual(shape(providerCopy("en")));
    expect(shape(popupCopy("ja"))).toEqual(shape(popupCopy("en")));
    expect(shape(lifecycleCopy("ja"))).toEqual(shape(lifecycleCopy("en")));
  });

  it("never renders a configuration key name translated or altered", () => {
    // Configuration key names (as opposed to prose) must appear byte-identical
    // in both languages — they are not words to translate at all.
    const configKeys = ["role_arn", "source_profile", "region", "color"];
    const jaStrings = collectStrings(providerCopy("ja"));
    // Every occurrence of a bracket-free lowercase config key must be the
    // exact key, never a half-translated or re-cased variant such as
    // "ロール ARN" or "ソースプロファイル".
    const mistranslations = ["ソースプロファイル", "ロール ARN", "地域"];
    for (const line of jaStrings)
      for (const bad of mistranslations) expect.soft(line).not.toContain(bad);
    expect(configKeys.length).toBeGreaterThan(0);
  });

  it("keeps the keep-list vocabulary in English across popupCopy and lifecycleCopy too, not just providerCopy", () => {
    // The worker's own test (copy-terminology.test.ts) only samples a couple of
    // popup/lifecycle keys. A copy pass that fixed providerCopy but missed the
    // same nouns elsewhere would still read as half-finished to a user who
    // moves between the popup and the options page.
    const popup = popupCopy("ja");
    expect(popup.searchProfiles).toContain("Profile");
    expect(popup.searchPlaceholder).toContain("Profile");
    expect(popup.pasteConfiguration).toContain("Provider");

    const lifecycle = lifecycleCopy("ja");
    expect(lifecycle.manual).toContain("Switch Role");
  });

  it("treats the same config-key term consistently across languages instead of mixing a raw key into one language and a translated word into the other", () => {
    // The English dictionary spells this term as prose ("Colour" / "No
    // colour set" — its own British-English convention for the word), while
    // the Japanese dictionary was rewritten to the bare lowercase config key
    // "color". If "color" were genuinely being kept as a literal
    // configuration-key term (as the keep-list allows), the English column
    // header should read the same literal "color" rather than "Colour" -- a
    // different, prose spelling of the word. This mismatch means the two
    // languages disagree about whether this string names a literal key or a
    // plain descriptive noun, which is exactly the kind of meaning-drift the
    // brief warns a reworded string must not introduce.
    const ja = providerCopy("ja");
    const en = providerCopy("en");
    const jaIsLiteralKey = ja.columnColor === "color";
    const enIsLiteralKey = en.columnColor === "color";
    expect
      .soft(
        jaIsLiteralKey,
        `ja.columnColor is "${ja.columnColor}"; en.columnColor is "${en.columnColor}"`,
      )
      .toBe(enIsLiteralKey);
  });

  it("does not leave a Japanese explanatory sentence byte-identical to its English counterpart outside providerCopy", () => {
    // The worker's own parallel test only checks this for a handful of
    // providerCopy keys. Prose in popupCopy and lifecycleCopy must also have
    // actually been translated, not copy-pasted from the English string.
    const popupJa = popupCopy("ja");
    const popupEn = popupCopy("en");
    for (const key of [
      "noActiveConfiguration",
      "switchSubmitted",
      "nativeFormFailure",
    ] as const) {
      expect
        .soft(
          popupJa[key],
          `popupCopy.${key} is byte-identical between ja and en`,
        )
        .not.toBe(popupEn[key]);
    }

    const lifecycleJa = lifecycleCopy("ja");
    const lifecycleEn = lifecycleCopy("en");
    const different = lifecycleJa.different;
    const differentEn = lifecycleEn.different;
    expect(different).not.toBe(differentEn);
  });
});
