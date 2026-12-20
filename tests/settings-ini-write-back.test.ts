import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { parseIni } from "../src/domain/ini";
import { readSettingsIni } from "../src/domain/settings-ini";
import { changesOnlySettings } from "../src/domain/settings-only-change";
import {
  fillSettingsIni,
  writeSettingsBack,
  type SettingsFill,
  type SettingsWriteBack,
} from "../src/domain/settings-ini-write-back";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const HEAD =
  "[profile example]\nregion = us-east-1\n\n[sws-settings]\n# shared by the team\ntheme = dark\nsame_account_entry = ask\nconsole_tab_grouping = TRUE\n";
const TAGS =
  "\n[sws-tag prod]\nlisted = always\ncolor = #AABBCC\npriority = 10\n\n[sws-tag Dev]\nlisted = Search\n";
const BASE = HEAD + TAGS;
const NOSET = "[profile example]\nregion = us-east-1\n" + TAGS;
const EMPTY =
  "[profile example]\nregion = us-east-1\n\n[sws-settings]\n" + TAGS;

const PROD: TagRule = {
  tag: "prod",
  listed: "always",
  color: "#aabbcc",
  priority: 10,
};
const DEV: TagRule = { tag: "dev", listed: "search" };
const QA: TagRule = { tag: "qa", listed: "search" };
const STG: TagRule = { tag: "stg", listed: "always", color: "#112233" };

const CURRENT: UiSettings = {
  ...DEFAULT_UI_SETTINGS,
  theme: "dark",
  tagRules: [DEV, PROD],
};
const ui = (o: Partial<UiSettings>): UiSettings => ({ ...CURRENT, ...o });

const NONE: SettingsWriteBack = { ok: true, text: null, sections: [] };
const NO_FILL: SettingsFill = { ok: true, text: null, count: 0 };
const crlf = (s: string): string => s.replace(/\n/g, "\r\n");

describe("writeSettingsBack: settings", () => {
  it("rewrites only the changed key and keeps the comment", () => {
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ sameAccountEntry: "replace" })),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace(
        "same_account_entry = ask",
        "same_account_entry = replace",
      ),
      sections: ["sws-settings"],
    });
  });

  it("writes a console enhancement", () => {
    expect(
      writeSettingsBack(
        BASE,
        CURRENT,
        ui({
          consoleEnhancements: {
            ...CURRENT.consoleEnhancements,
            tabGrouping: false,
          },
        }),
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace(
        "console_tab_grouping = TRUE",
        "console_tab_grouping = false",
      ),
      sections: ["sws-settings"],
    });
  });

  it("writes several keys in one section edit", () => {
    expect(
      writeSettingsBack(
        BASE,
        CURRENT,
        ui({ theme: "light", sameAccountEntry: "add" }),
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace("theme = dark", "theme = light").replace(
        "same_account_entry = ask",
        "same_account_entry = add",
      ),
      sections: ["sws-settings"],
    });
  });

  it("adds a changed key that is not written", () => {
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ locale: "ja" })),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace(
        "console_tab_grouping = TRUE\n",
        "console_tab_grouping = TRUE\nlocale = ja\n",
      ),
      sections: ["sws-settings"],
    });
  });

  it("removes the line of a key changed back to its default", () => {
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ theme: "system" })),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace("theme = dark\n", ""),
      sections: ["sws-settings"],
    });
    expect(
      writeSettingsBack(
        BASE,
        ui({
          consoleEnhancements: {
            ...CURRENT.consoleEnhancements,
            tabGrouping: false,
          },
        }),
        CURRENT,
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace("console_tab_grouping = TRUE\n", ""),
      sections: ["sws-settings"],
    });
    expect(
      writeSettingsBack(BASE, ui({ locale: "ja" }), CURRENT),
    ).toStrictEqual(NONE);
  });

  it("appends [sws-settings] only when it is absent", () => {
    expect(
      writeSettingsBack(NOSET, CURRENT, ui({ locale: "ja" })),
    ).toStrictEqual({
      ok: true,
      text: NOSET + "\n[sws-settings]\nlocale = ja\n",
      sections: ["sws-settings"],
    });
    expect(
      writeSettingsBack(EMPTY, CURRENT, ui({ locale: "ja" })),
    ).toStrictEqual({
      ok: true,
      text: EMPTY.replace("[sws-settings]\n", "[sws-settings]\nlocale = ja\n"),
      sections: ["sws-settings"],
    });
  });

  it("refuses to unset a key written twice", () => {
    expect(
      writeSettingsBack(
        BASE.replace("theme = dark\n", "theme = dark\ntheme = light\n"),
        CURRENT,
        ui({ theme: "system" }),
      ),
    ).toStrictEqual({
      ok: false,
      section: "sws-settings",
      reason: "layout-unsupported",
    });
  });

  it("touches only the keys that changed", () => {
    expect(
      writeSettingsBack(
        BASE,
        ui({ locale: "ja", tagRules: [DEV, PROD, QA] }),
        ui({ locale: "ja", theme: "light", tagRules: [DEV, PROD, QA] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace("theme = dark", "theme = light"),
      sections: ["sws-settings"],
    });
  });
});

describe("writeSettingsBack: detect_open_portals", () => {
  it("writes false and removes the line when turned back on", () => {
    const off = writeSettingsBack(
      BASE,
      CURRENT,
      ui({ detectOpenPortals: false }),
    );
    const text = BASE.replace(
      "console_tab_grouping = TRUE\n",
      "console_tab_grouping = TRUE\ndetect_open_portals = false\n",
    );
    expect(off).toStrictEqual({ ok: true, text, sections: ["sws-settings"] });
    expect(
      readSettingsIni(parseIni(text, "tolerant", { allowNoProfiles: true }))
        .settings.detectOpenPortals,
    ).toBe(false);
    expect(
      writeSettingsBack(text, ui({ detectOpenPortals: false }), CURRENT),
    ).toStrictEqual({ ok: true, text: BASE, sections: ["sws-settings"] });
  });
});

describe("writeSettingsBack: provider_cache_max_age_minutes", () => {
  const withLine = (value: string): string =>
    BASE.replace(
      "console_tab_grouping = TRUE\n",
      `console_tab_grouping = TRUE\nprovider_cache_max_age_minutes = ${value}\n`,
    );

  it("writes manual and minutes, and removes the line at the default", () => {
    const manual = writeSettingsBack(
      BASE,
      CURRENT,
      ui({ providerCacheMaxAgeMinutes: "manual" }),
    );
    expect(manual).toStrictEqual({
      ok: true,
      text: withLine("manual"),
      sections: ["sws-settings"],
    });
    expect(
      writeSettingsBack(
        withLine("manual"),
        ui({ providerCacheMaxAgeMinutes: "manual" }),
        ui({ providerCacheMaxAgeMinutes: 120 }),
      ),
    ).toStrictEqual({
      ok: true,
      text: withLine("120"),
      sections: ["sws-settings"],
    });
    expect(
      writeSettingsBack(
        withLine("120"),
        ui({ providerCacheMaxAgeMinutes: 120 }),
        CURRENT,
      ),
    ).toStrictEqual({ ok: true, text: BASE, sections: ["sws-settings"] });
  });

  it("does not write the default into a file that lacks it", () => {
    expect(
      fillSettingsIni(BASE, ui({ providerCacheMaxAgeMinutes: 60 })),
    ).toStrictEqual(NO_FILL);
  });
});

describe("writeSettingsBack: effective_columns", () => {
  it("writes the columns in the order shown and removes the line at the default", () => {
    const columns = ui({ effectiveColumns: ["uses", "profile", "account"] });
    const written = writeSettingsBack(BASE, CURRENT, columns);
    const text = BASE.replace(
      "console_tab_grouping = TRUE\n",
      "console_tab_grouping = TRUE\neffective_columns = uses,profile,account\n",
    );
    expect(written).toStrictEqual({
      ok: true,
      text,
      sections: ["sws-settings"],
    });
    expect(
      readSettingsIni(parseIni(text, "tolerant", { allowNoProfiles: true }))
        .settings.effectiveColumns,
    ).toStrictEqual(["uses", "profile", "account"]);
    expect(writeSettingsBack(text, columns, CURRENT)).toStrictEqual({
      ok: true,
      text: BASE,
      sections: ["sws-settings"],
    });
  });
});

describe("writeSettingsBack: values the INI already holds", () => {
  it("writes nothing", () => {
    expect(
      writeSettingsBack(BASE, ui({ theme: "light" }), CURRENT),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(
        BASE,
        ui({ tagRules: [DEV, { ...PROD, color: "#112233" }] }),
        CURRENT,
      ),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(
        BASE,
        ui({ tagRules: [{ tag: "dev", listed: "always" }, PROD] }),
        CURRENT,
      ),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(
        BASE.replace("priority = 10", "priority = 010"),
        ui({ tagRules: [DEV, { ...PROD, priority: 3 }] }),
        CURRENT,
      ),
    ).toStrictEqual(NONE);
  });
});

describe("writeSettingsBack: tag rules", () => {
  it("sets listed and unsets a dropped color", () => {
    expect(
      writeSettingsBack(
        BASE,
        CURRENT,
        ui({
          tagRules: [DEV, { tag: "prod", listed: "search", priority: 10 }],
        }),
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace(
        "listed = always\ncolor = #AABBCC\n",
        "listed = search\n",
      ),
      sections: ["sws-tag prod"],
    });
  });

  it("does not write a move", () => {
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ tagRules: [PROD, DEV] })),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(
        BASE,
        ui({ tagRules: [DEV, PROD, QA] }),
        ui({ tagRules: [QA, PROD, DEV] }),
      ),
    ).toStrictEqual(NONE);
  });

  it("removes the section of a deleted linked rule", () => {
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ tagRules: [DEV] })),
    ).toStrictEqual({
      ok: true,
      text: HEAD + "\n[sws-tag Dev]\nlisted = Search\n",
      sections: ["sws-tag prod"],
    });
  });

  it("lists sections in INI order and lowercase", () => {
    expect(
      writeSettingsBack(
        BASE,
        CURRENT,
        ui({
          tagRules: [
            { tag: "dev", listed: "always" },
            { ...PROD, color: "#112233" },
          ],
        }),
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace("#AABBCC", "#112233").replace(
        "listed = Search",
        "listed = always",
      ),
      sections: ["sws-tag prod", "sws-tag dev"],
    });
  });

  it("appends a section for an added or changed unwritten rule", () => {
    expect(
      writeSettingsBack(BASE, ui({ tagRules: [DEV, PROD, QA] }), CURRENT),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ tagRules: [DEV, PROD, QA] })),
    ).toStrictEqual({
      ok: true,
      text: BASE + "\n[sws-tag qa]\nlisted = search\n",
      sections: ["sws-tag qa"],
    });
    expect(
      writeSettingsBack(
        BASE,
        ui({ tagRules: [DEV, PROD, QA] }),
        ui({ tagRules: [DEV, PROD, { ...QA, color: "#112233" }] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE + "\n[sws-tag qa]\nlisted = search\ncolor = #112233\n",
      sections: ["sws-tag qa"],
    });
  });

  it("orders sections as settings, written tags, then appended tags", () => {
    expect(
      writeSettingsBack(
        NOSET,
        CURRENT,
        ui({
          locale: "ja",
          tagRules: [{ tag: "dev", listed: "always" }, PROD, QA],
        }),
      ),
    ).toStrictEqual({
      ok: true,
      text:
        NOSET.replace("listed = Search", "listed = always") +
        "\n[sws-settings]\nlocale = ja\n\n[sws-tag qa]\nlisted = search\n",
      sections: ["sws-settings", "sws-tag dev", "sws-tag qa"],
    });
  });

  it("adds a listed line only when it is not always", () => {
    const Q = HEAD + "\n[sws-tag qa]\ncolor = #112233\n";
    const current = ui({
      tagRules: [{ tag: "qa", listed: "always", color: "#112233" }],
    });
    expect(
      writeSettingsBack(
        Q,
        current,
        ui({ tagRules: [{ tag: "qa", listed: "always", color: "#445566" }] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: Q.replace("#112233", "#445566"),
      sections: ["sws-tag qa"],
    });
    expect(
      writeSettingsBack(
        Q,
        current,
        ui({ tagRules: [{ tag: "qa", listed: "search", color: "#112233" }] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: Q + "listed = search\n",
      sections: ["sws-tag qa"],
    });
  });

  it("adds a color on first link and does not unset an absent one", () => {
    const R = HEAD + "\n[sws-tag qa]\nlisted = search\n";
    expect(
      writeSettingsBack(
        R,
        ui({ tagRules: [] }),
        ui({ tagRules: [{ ...QA, color: "#112233" }] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: R + "color = #112233\n",
      sections: ["sws-tag qa"],
    });
    expect(
      writeSettingsBack(
        R,
        ui({ tagRules: [{ ...QA, color: "#112233" }] }),
        ui({ tagRules: [QA] }),
      ),
    ).toStrictEqual(NONE);
  });
});

describe("writeSettingsBack: tag rule order", () => {
  const PROD_UNIT =
    "# production accounts\n[sws-tag prod]\nlisted = always\n; reviewed\n";
  const DEV_UNIT = "[sws-tag Dev]\nlisted = search\n";
  const QA_UNIT = "[sws-tag qa]\n# inside\nlisted = search\n";
  const MIDDLE = "\n[sws-settings]\ntheme = dark\n\n";
  const PROFILE = "[profile example]\nregion = us-east-1\n\n";
  const text = (a: string, b: string, c: string): string =>
    PROFILE + a + MIDDLE + b + "\n" + c;
  const PRODA: TagRule = { tag: "prod", listed: "always" };
  const ORDERED = text(PROD_UNIT, DEV_UNIT, QA_UNIT);
  const before = ui({ tagRules: [PRODA, DEV, QA] });
  const after = ui({ tagRules: [QA, PRODA, DEV] });

  it("moves the sections into the new order with their lines intact and leaves other sections in place", () => {
    expect(writeSettingsBack(ORDERED, before, after)).toStrictEqual({
      ok: true,
      text: text(QA_UNIT, PROD_UNIT, DEV_UNIT),
      sections: ["sws-tag qa", "sws-tag prod", "sws-tag dev"],
    });
  });

  it("keeps CRLF and a missing final newline when the last section moves", () => {
    const raw = crlf(ORDERED).slice(0, -2);
    const out = writeSettingsBack(raw, before, after);
    expect(out.ok && out.text).toBe(
      crlf(text(QA_UNIT, PROD_UNIT, DEV_UNIT.slice(0, -1))),
    );
  });

  it("orders only the rules the INI holds and skips rules it does not", () => {
    const org: TagRule = { tag: "org", listed: "always" };
    expect(
      writeSettingsBack(
        ORDERED,
        ui({ tagRules: [org, PRODA, DEV, QA] }),
        ui({ tagRules: [DEV, org, QA, PRODA] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: text(DEV_UNIT, QA_UNIT, PROD_UNIT),
      sections: ["sws-tag dev", "sws-tag qa", "sws-tag prod"],
    });
  });

  it("edits and moves a section in one write", () => {
    expect(
      writeSettingsBack(
        ORDERED,
        before,
        ui({ tagRules: [PRODA, { ...QA, color: "#112233" }, DEV] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: text(PROD_UNIT, QA_UNIT + "color = #112233\n", DEV_UNIT),
      sections: ["sws-tag qa", "sws-tag dev"],
    });
  });

  it("writes nothing when the INI is already in the new order", () => {
    expect(writeSettingsBack(ORDERED, after, before)).toStrictEqual(NONE);
  });

  it("is a settings-only change for activation", () => {
    const out = writeSettingsBack(ORDERED, before, after);
    expect(out.ok && out.text !== null).toBe(true);
    if (out.ok && out.text !== null)
      expect(changesOnlySettings(ORDERED, out.text)).toBe(true);
  });
});

describe("writeSettingsBack: no manual configuration", () => {
  it.each(["", "  \n", "# only a comment\n"])(
    "writes nothing for %j",
    (raw) => {
      expect(
        writeSettingsBack(raw, CURRENT, ui({ sameAccountEntry: "replace" })),
      ).toStrictEqual(NONE);
    },
  );
});

describe("a manual configuration that declares no profile", () => {
  const RAW =
    "# keep me\n[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n\n[sws-settings]\n# shared\ntheme = dark\nsame_account_entry = ask\n\n[sws-tag dev]\nlisted = search\n";

  it("writes a changed setting back and keeps the other lines", () => {
    expect(
      writeSettingsBack(RAW, CURRENT, ui({ sameAccountEntry: "replace" })),
    ).toStrictEqual({
      ok: true,
      text: RAW.replace(
        "same_account_entry = ask",
        "same_account_entry = replace",
      ),
      sections: ["sws-settings"],
    });
  });

  it("writes a changed tag rule back and keeps the other lines", () => {
    expect(
      writeSettingsBack(
        RAW,
        CURRENT,
        ui({ tagRules: [{ ...DEV, listed: "always" }, PROD] }),
      ),
    ).toMatchObject({
      ok: true,
      text: expect.stringContaining("listed = always"),
    });
    const result = writeSettingsBack(
      RAW,
      CURRENT,
      ui({ tagRules: [{ ...DEV, listed: "always" }, PROD] }),
    );
    if (!result.ok || result.text === null) throw new Error("not written");
    expect(result.text).toContain("# keep me");
    expect(result.text).toContain("# shared");
    expect(result.text).toContain("[sso-session corp]");
  });

  it("fills a setting the text lacks", () => {
    const fill = fillSettingsIni(RAW, ui({ providerCacheMaxAgeMinutes: 20 }));
    expect(fill.ok).toBe(true);
    if (!fill.ok || fill.text === null) throw new Error("not filled");
    expect(fill.text).toContain("# keep me");
    expect(fill.text).toContain("# shared");
  });
});

describe("writeSettingsBack: refusals", () => {
  it("refuses a repeated [sws-settings] only when it writes to it", () => {
    const S = BASE + "\n[sws-settings]\nlocale = ja\n";
    expect(
      writeSettingsBack(S, CURRENT, ui({ sameAccountEntry: "replace" })),
    ).toStrictEqual({
      ok: false,
      section: "sws-settings",
      reason: "section-repeated",
    });
    expect(
      writeSettingsBack(
        S,
        CURRENT,
        ui({ tagRules: [{ tag: "dev", listed: "always" }, PROD] }),
      ),
    ).toStrictEqual({
      ok: true,
      text: S.replace("listed = Search", "listed = always"),
      sections: ["sws-tag dev"],
    });
    expect(
      writeSettingsBack(S, CURRENT, ui({ providerCacheMaxAgeMinutes: 20 })),
    ).toStrictEqual({
      ok: false,
      section: "sws-settings",
      reason: "section-repeated",
    });
  });

  it("returns no text when a later edit fails", () => {
    const T = BASE + "\n[sws-tag PROD]\ncolor = #112233\n";
    const refused = {
      ok: false,
      section: "sws-tag prod",
      reason: "section-repeated",
    };
    expect(
      writeSettingsBack(
        T,
        CURRENT,
        ui({ tagRules: [DEV, { ...PROD, listed: "search" }] }),
      ),
    ).toStrictEqual(refused);
    expect(
      writeSettingsBack(T, CURRENT, ui({ tagRules: [DEV] })),
    ).toStrictEqual(refused);
    expect(
      writeSettingsBack(
        T,
        CURRENT,
        ui({
          sameAccountEntry: "replace",
          tagRules: [DEV, { ...PROD, listed: "search" }],
        }),
      ),
    ).toStrictEqual(refused);
  });

  it("passes on a layout the editor cannot change", () => {
    expect(
      writeSettingsBack(
        BASE.replace("priority = 10\n", "priority = 10\npriority = 20\n"),
        CURRENT,
        ui({
          tagRules: [DEV, { tag: "prod", listed: "always", color: "#aabbcc" }],
        }),
      ),
    ).toStrictEqual({
      ok: false,
      section: "sws-tag prod",
      reason: "layout-unsupported",
    });
  });

  it("refuses a tag section that does not read back", () => {
    expect(
      writeSettingsBack(
        BASE.replace("priority = 10\n", "priority = 10\nnote = x\n"),
        CURRENT,
        ui({ tagRules: [DEV, { ...PROD, listed: "search" }] }),
      ),
    ).toStrictEqual({
      ok: false,
      section: "sws-tag prod",
      reason: "not-expressible",
    });
  });

  it("names [sws-settings] first when it does not read back", () => {
    const head = HEAD.replace(
      "theme = dark\n",
      "theme = dark\nprovider_cache_max_age_minutes = 15\n",
    );
    const refused = {
      ok: false,
      section: "sws-settings",
      reason: "not-expressible",
    };
    expect(
      writeSettingsBack(
        head + TAGS,
        CURRENT,
        ui({ providerCacheMaxAgeMinutes: 2000 }),
      ),
    ).toStrictEqual(refused);
    expect(
      writeSettingsBack(
        head + TAGS.replace("priority = 10\n", "priority = 10\nnote = x\n"),
        CURRENT,
        ui({
          providerCacheMaxAgeMinutes: 2000,
          tagRules: [DEV, { ...PROD, listed: "search" }],
        }),
      ),
    ).toStrictEqual(refused);
  });
});

describe("writeSettingsBack: property", () => {
  const ruleOf = (tag: string): fc.Arbitrary<TagRule> =>
    fc.record(
      {
        tag: fc.constant(tag),
        listed: fc.constantFrom("always" as const, "search" as const),
        color: fc.constantFrom("#aabbcc", "#112233"),
        priority: fc.constantFrom(10, 0, -3),
      },
      { requiredKeys: ["tag", "listed"] },
    );
  const optional = (tag: string): fc.Arbitrary<TagRule | undefined> =>
    fc.option(ruleOf(tag), { nil: undefined });

  it("makes linked tags read as the next rules and is stable", () => {
    fc.assert(
      fc.property(
        optional("prod"),
        optional("dev"),
        optional("qa"),
        (prod, dev, qa) => {
          const tagRules: TagRule[] = [prod, dev, qa].filter(
            (rule): rule is TagRule => rule !== undefined,
          );
          const next = ui({ tagRules });
          const out = writeSettingsBack(BASE, CURRENT, next);
          if (!out.ok) return false;
          const text = out.text ?? BASE;
          expect(text.startsWith(HEAD)).toBe(true);
          const back = readSettingsIni(parseIni(text, "tolerant"));
          for (const tag of ["prod", "dev", "qa"]) {
            const want = tagRules.find((rule) => rule.tag === tag);
            if (want === undefined) expect(back.linked.tags).not.toContain(tag);
            else
              expect(back.tagRules.find((rule) => rule.tag === tag)).toEqual(
                want,
              );
          }
          expect(writeSettingsBack(text, CURRENT, next)).toStrictEqual(NONE);
          return true;
        },
      ),
    );
  });
});

describe("fillSettingsIni", () => {
  it("adds nothing that is already written", () => {
    expect(fillSettingsIni(BASE, CURRENT)).toStrictEqual(NO_FILL);
    expect(fillSettingsIni(BASE, ui({ theme: "light" }))).toStrictEqual(
      NO_FILL,
    );
  });

  it("adds unwritten keys and rules once", () => {
    const settings = ui({
      locale: "ja",
      providerCacheMaxAgeMinutes: 20,
      consoleEnhancements: {
        ...CURRENT.consoleEnhancements,
        japaneseMenuFit: false,
      },
      tagRules: [STG, DEV, PROD, QA],
    });
    const text =
      BASE.replace(
        "console_tab_grouping = TRUE\n",
        "console_tab_grouping = TRUE\nlocale = ja\nprovider_cache_max_age_minutes = 20\nconsole_japanese_menu_fit = false\n",
      ) +
      "\n[sws-tag stg]\nlisted = always\ncolor = #112233\n\n[sws-tag qa]\nlisted = search\n";
    expect(fillSettingsIni(BASE, settings)).toStrictEqual({
      ok: true,
      count: 5,
      text,
    });
    expect(fillSettingsIni(text, settings)).toStrictEqual(NO_FILL);
  });

  it("appends [sws-settings] only when it is absent", () => {
    expect(
      fillSettingsIni(NOSET, ui({ tagRules: [DEV, PROD, QA] })),
    ).toStrictEqual({
      ok: true,
      count: 2,
      text:
        NOSET +
        "\n[sws-settings]\ntheme = dark\n\n[sws-tag qa]\nlisted = search\n",
    });
    expect(fillSettingsIni(EMPTY, ui({ locale: "ja" }))).toStrictEqual({
      ok: true,
      count: 2,
      text: EMPTY.replace(
        "[sws-settings]\n",
        "[sws-settings]\nlocale = ja\ntheme = dark\n",
      ),
    });
  });

  it("keeps CRLF line endings", () => {
    expect(fillSettingsIni(crlf(NOSET), CURRENT)).toStrictEqual({
      ok: true,
      count: 1,
      text: crlf(NOSET) + "\r\n[sws-settings]\r\ntheme = dark\r\n",
    });
  });

  it("refuses a repeated [sws-settings]", () => {
    expect(
      fillSettingsIni(
        BASE + "\n[sws-settings]\nlocale = ja\n",
        ui({ providerCacheMaxAgeMinutes: 20 }),
      ),
    ).toStrictEqual({
      ok: false,
      section: "sws-settings",
      reason: "section-repeated",
    });
  });

  it.each(["", "  \n", "# only a comment\n"])("adds nothing for %j", (raw) => {
    expect(fillSettingsIni(raw, CURRENT)).toStrictEqual(NO_FILL);
  });
});
