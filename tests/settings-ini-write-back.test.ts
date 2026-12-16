import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { parseIni } from "../src/domain/ini";
import { readSettingsIni } from "../src/domain/settings-ini";
import {
  writeSettingsBack,
  type SettingsWriteBack,
} from "../src/domain/settings-ini-write-back";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const HEAD =
  "[profile example]\nregion = us-east-1\n\n[sws-settings]\n# shared by the team\ntheme = dark\nsame_account_entry = ask\nconsole_tab_grouping = FALSE\n";
const TAGS =
  "\n[sws-tag prod]\nlisted = always\ncolor = #AABBCC\npriority = 10\n\n[sws-tag Dev]\nlisted = Search\n";
const BASE = HEAD + TAGS;

const PROD: TagRule = {
  tag: "prod",
  listed: "always",
  color: "#aabbcc",
  priority: 10,
};
const DEV: TagRule = { tag: "dev", listed: "search" };
const QA: TagRule = { tag: "qa", listed: "search" };

const CURRENT: UiSettings = {
  ...DEFAULT_UI_SETTINGS,
  theme: "dark",
  tagRules: [DEV, PROD],
};
const ui = (o: Partial<UiSettings>): UiSettings => ({ ...CURRENT, ...o });

const NONE: SettingsWriteBack = { ok: true, text: null, sections: [] };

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
            tabGrouping: true,
          },
        }),
      ),
    ).toStrictEqual({
      ok: true,
      text: BASE.replace(
        "console_tab_grouping = FALSE",
        "console_tab_grouping = true",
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

  it("never adds a key that is not written", () => {
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ locale: "ja" })),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ renewBeforeMinutes: 20 })),
    ).toStrictEqual(NONE);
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
        ui({
          consoleEnhancements: {
            ...CURRENT.consoleEnhancements,
            tabGrouping: true,
          },
        }),
        CURRENT,
      ),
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

  it("never writes an unlinked rule", () => {
    expect(
      writeSettingsBack(BASE, ui({ tagRules: [DEV, PROD, QA] }), CURRENT),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(BASE, CURRENT, ui({ tagRules: [DEV, PROD, QA] })),
    ).toStrictEqual(NONE);
    expect(
      writeSettingsBack(
        BASE,
        ui({ tagRules: [DEV, PROD, QA] }),
        ui({ tagRules: [DEV, PROD, { ...QA, color: "#112233" }] }),
      ),
    ).toStrictEqual(NONE);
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

describe("writeSettingsBack: no manual configuration", () => {
  it.each(["", "  \n", "[sws-settings]\ntheme = dark\n"])(
    "writes nothing for %j",
    (raw) => {
      expect(
        writeSettingsBack(raw, CURRENT, ui({ sameAccountEntry: "replace" })),
      ).toStrictEqual(NONE);
    },
  );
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
      writeSettingsBack(S, CURRENT, ui({ renewBeforeMinutes: 20 })),
    ).toStrictEqual(NONE);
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
      "theme = dark\nrenewal_notice_seconds = 8\n",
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
        ui({ renewalNoticeSeconds: 999 }),
      ),
    ).toStrictEqual(refused);
    expect(
      writeSettingsBack(
        head + TAGS.replace("priority = 10\n", "priority = 10\nnote = x\n"),
        CURRENT,
        ui({
          renewalNoticeSeconds: 999,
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
          for (const tag of ["prod", "dev"]) {
            const want = tagRules.find((rule) => rule.tag === tag);
            if (want === undefined) expect(back.linked.tags).not.toContain(tag);
            else
              expect(back.tagRules.find((rule) => rule.tag === tag)).toEqual(
                want,
              );
          }
          expect(text).not.toMatch(/sws-tag qa/i);
          expect(writeSettingsBack(text, CURRENT, next)).toStrictEqual(NONE);
          return true;
        },
      ),
    );
  });
});
