import { describe, expect, it } from "vitest";
import fc from "fast-check";

import { parseIni, type ParsedIni } from "../src/domain/ini";
import {
  editSsoSession,
  type SsoSessionEdit,
} from "../src/domain/ini-text-edit";

const edit = (fields: Partial<SsoSessionEdit>): SsoSessionEdit => ({
  set: {},
  unset: [],
  rename: null,
  ...fields,
});

const ok = (text: string) => ({ ok: true, text });
const failed = (reason: string) => ({ ok: false, reason });

describe("editSsoSession", () => {
  it("replaces key blocks in place and adds new keys after the last key line", () => {
    const raw =
      "[profile dev]\nsso_session = corp\n\n[sso-session corp]\nSSO_Start_URL = https://old.example.com/start\nsws_tags = a\n  b\n# trailing\n\n[profile other]\nregion = us-east-1\n";
    expect(
      editSsoSession(
        raw,
        "corp",
        edit({
          set: {
            sso_start_url: "https://example.awsapps.com/start",
            sws_tags: "home",
            sso_region: "us-east-1",
            sws_sources: "s3",
          },
        }),
      ),
    ).toStrictEqual(
      ok(
        "[profile dev]\nsso_session = corp\n\n[sso-session corp]\nSSO_Start_URL = https://example.awsapps.com/start\nsws_tags = home\nsso_region = us-east-1\nsws_sources = s3\n# trailing\n\n[profile other]\nregion = us-east-1\n",
      ),
    );
  });

  it("keeps CRLF and the missing final newline when a removed key ends the text", () => {
    expect(
      editSsoSession(
        "[profile dev]\r\nsso_session = corp\r\n[sso-session corp]\r\nsso_region = us-east-1\r\nsws_sources = s3",
        "corp",
        edit({ set: { sws_tags: "home" }, unset: ["sws_sources"] }),
      ),
    ).toStrictEqual(
      ok(
        "[profile dev]\r\nsso_session = corp\r\n[sso-session corp]\r\nsso_region = us-east-1\r\nsws_tags = home",
      ),
    );
  });

  it("writes CRLF for an added line in a CRLF text", () => {
    expect(
      editSsoSession(
        "[sso-session corp]\r\nsso_region = us-east-1\r\n\r\n[profile a]\r\n",
        "corp",
        edit({ set: { sws_tags: "home" } }),
      ),
    ).toStrictEqual(
      ok(
        "[sso-session corp]\r\nsso_region = us-east-1\r\nsws_tags = home\r\n\r\n[profile a]\r\n",
      ),
    );
  });

  it("adds keys after a header that ends the text without a final newline", () => {
    expect(
      editSsoSession(
        "[profile a]\nregion = us-east-1\n[sso-session corp]",
        "corp",
        edit({
          set: {
            sso_region: "us-east-1",
            sso_start_url: "https://example.awsapps.com/start",
          },
        }),
      ),
    ).toStrictEqual(
      ok(
        "[profile a]\nregion = us-east-1\n[sso-session corp]\nsso_region = us-east-1\nsso_start_url = https://example.awsapps.com/start",
      ),
    );
  });

  it("does not add a newline when a replaced block ends the text", () => {
    expect(
      editSsoSession(
        "[profile a]\n[sso-session corp]\nsws_tags = a\n  b",
        "corp",
        edit({ set: { sws_tags: "home" } }),
      ),
    ).toStrictEqual(ok("[profile a]\n[sso-session corp]\nsws_tags = home"));
  });

  it("replaces a nested key with its nested lines", () => {
    expect(
      editSsoSession(
        "[sso-session corp]\nsws_tags =\n  a = 1\nsso_region = us-east-1\n[profile a]\n",
        "corp",
        edit({ set: { sws_tags: "home" } }),
      ),
    ).toStrictEqual(
      ok(
        "[sso-session corp]\nsws_tags = home\nsso_region = us-east-1\n[profile a]\n",
      ),
    );
  });

  it("removes a tail of several blocks with one newline in front of it", () => {
    const unset = ["sws_tags", "sws_sources"];
    expect(
      editSsoSession(
        "[profile a]\n[sso-session corp]\nsso_region = us-east-1\nsws_tags = a\nsws_sources = s3",
        "corp",
        edit({ unset }),
      ),
    ).toStrictEqual(
      ok("[profile a]\n[sso-session corp]\nsso_region = us-east-1"),
    );
    expect(
      editSsoSession(
        "[profile a]\n[sso-session corp]\nsso_region = us-east-1\nsws_tags = a\n# note\nsws_sources = s3",
        "corp",
        edit({ unset }),
      ),
    ).toStrictEqual(
      ok("[profile a]\n[sso-session corp]\nsso_region = us-east-1\n# note"),
    );
  });

  it("returns the text unchanged when the edit changes nothing", () => {
    const raw = "[sso-session corp]\nsso_region = us-east-1\n[profile a]\n";
    expect(
      editSsoSession(raw, "corp", edit({ unset: ["sws_tags"] })),
    ).toStrictEqual(ok(raw));
    expect(editSsoSession(raw, "corp", edit({}))).toStrictEqual(ok(raw));
    expect(editSsoSession(raw, "corp", edit({ rename: "corp" }))).toStrictEqual(
      ok(raw),
    );
  });

  it("renames the session and only the profile references that read it", () => {
    expect(
      editSsoSession(
        "[sso-session corp]\nsso_region = us-east-1\n[profile a]\nsso_session = corp\n[profile b]\nSSO_Session=corp\n[profile c]\nsso_session = corp\n  extra\n[profile d]\nsso_session = Corp\n[services s]\nsso_session = corp\n",
        "corp",
        edit({ rename: "example" }),
      ),
    ).toStrictEqual(
      ok(
        "[sso-session example]\nsso_region = us-east-1\n[profile a]\nsso_session = example\n[profile b]\nSSO_Session = example\n[profile c]\nsso_session = corp\n  extra\n[profile d]\nsso_session = Corp\n[services s]\nsso_session = corp\n",
      ),
    );
  });

  it("keeps the BOM and the text around the brackets on rename", () => {
    expect(
      editSsoSession(
        "﻿  [ sso-session corp ] # main\nsso_region = us-east-1\n[profile a]\nsso_session = corp",
        "corp",
        edit({ rename: "example" }),
      ),
    ).toStrictEqual(
      ok(
        "﻿  [sso-session example] # main\nsso_region = us-east-1\n[profile a]\nsso_session = example",
      ),
    );
  });

  it("does not count a continuation that looks like a header as a taken name", () => {
    expect(
      editSsoSession(
        "[sso-session corp]\nsso_region = us-east-1\n  [sso-session other]\n[profile a]\n",
        "corp",
        edit({ rename: "other" }),
      ),
    ).toStrictEqual(
      ok(
        "[sso-session other]\nsso_region = us-east-1\n  [sso-session other]\n[profile a]\n",
      ),
    );
  });

  it("sets the first of repeated keys and refuses to unset it", () => {
    const raw = "[sso-session corp]\nsws_tags = a\nsws_tags = b\n[profile a]\n";
    expect(
      editSsoSession(raw, "corp", edit({ set: { sws_tags: "c" } })),
    ).toStrictEqual(
      ok("[sso-session corp]\nsws_tags = c\nsws_tags = b\n[profile a]\n"),
    );
    expect(
      editSsoSession(raw, "corp", edit({ unset: ["sws_tags"] })),
    ).toStrictEqual(failed("layout-unsupported"));
  });

  it("refuses to add keys right after the header when the next kept line is indented", () => {
    const set = { sso_region: "us-east-1" };
    expect(
      editSsoSession(
        "[sso-session corp]\n  [profile a]\nregion = us-east-1\n",
        "corp",
        edit({ set }),
      ),
    ).toStrictEqual(failed("layout-unsupported"));
    expect(
      editSsoSession(
        "[sso-session corp]\n\n  [profile a]\nregion = us-east-1\n",
        "corp",
        edit({ set }),
      ),
    ).toStrictEqual(
      ok(
        "[sso-session corp]\nsso_region = us-east-1\n\n  [profile a]\nregion = us-east-1\n",
      ),
    );
    expect(
      editSsoSession(
        "[sso-session corp]\nsws_tags = a\n  stray\n[profile a]\n",
        "corp",
        edit({ set, unset: ["sws_tags"] }),
      ),
    ).toStrictEqual(
      ok("[sso-session corp]\nsso_region = us-east-1\n[profile a]\n"),
    );
  });

  it("matches the session name case-sensitively", () => {
    expect(
      editSsoSession(
        "[sso-session Corp]\n[profile a]\n",
        "corp",
        edit({ rename: "a#b" }),
      ),
    ).toStrictEqual(failed("session-missing"));
  });

  it("refuses a session that is declared twice", () => {
    expect(
      editSsoSession(
        "[sso-session corp]\n[profile a]\n[sso-session corp]\n",
        "corp",
        edit({}),
      ),
    ).toStrictEqual(failed("session-repeated"));
  });

  it("refuses a name that cannot be written before checking whether it is taken", () => {
    const raw = "[sso-session corp]\n[sso-session a#b]\n[profile a]\n";
    expect(editSsoSession(raw, "corp", edit({ rename: "a#b" }))).toStrictEqual(
      failed("name-unusable"),
    );
    expect(
      editSsoSession(raw, "corp", edit({ rename: " corp2" })),
    ).toStrictEqual(failed("name-unusable"));
  });

  it("checks a taken name before the layout", () => {
    expect(
      editSsoSession(
        "[sso-session corp]\nsws_tags = a\nsws_tags = b\n[sso-session  other ]\n[profile a]\n",
        "corp",
        edit({ unset: ["sws_tags"], rename: "other" }),
      ),
    ).toStrictEqual(failed("name-taken"));
  });
});

const KEYS = [
  "sso_start_url",
  "sso_region",
  "sws_tags",
  "sws_sources",
  "sws_s3_url",
] as const;

const bodyLineArb: fc.Arbitrary<string> = fc.oneof(
  fc
    .tuple(
      fc.constantFrom(...KEYS, "SSO_Region", "Sws_Tags", "sso_session"),
      fc.constantFrom(" = ", "=", " : "),
      fc.constantFrom("v", "corp", "", "x = y"),
    )
    .map(([key, sep, value]) => key + sep + value),
  fc.constantFrom(
    "",
    "   ",
    "# note",
    "; note",
    "  # note",
    "stray",
    "  stray",
    "  sub = 1",
    "  more",
    "  [profile p9]",
    "[bad",
    "  sso_region = us-west-2",
  ),
);

const sectionArb = (
  headers: readonly string[],
  maxBody: number,
): fc.Arbitrary<string[]> =>
  fc
    .tuple(
      fc.constantFrom(...headers),
      fc.array(bodyLineArb, { maxLength: maxBody }),
    )
    .map(([header, body]) => [header, ...body]);

const otherSectionArb = sectionArb(
  [
    "[sso-session other]",
    "[sso-session Corp]",
    "[profile p1]",
    "[default]",
    "[services s]",
    "[]",
    "[sws-settings]",
    "  [profile p2]",
  ],
  6,
);

const textArb: fc.Arbitrary<string> = fc
  .tuple(
    fc.array(otherSectionArb, { maxLength: 3 }),
    sectionArb(
      [
        "[sso-session corp]",
        "  [sso-session corp]",
        "[ sso-session  corp ] # c",
      ],
      8,
    ),
    fc.array(otherSectionArb, { maxLength: 3 }),
    fc.constantFrom("\n", "\r\n"),
    fc.boolean(),
    fc.boolean(),
  )
  .map(([before, target, after, nl, finalNewline, bom]) => {
    const lines = [
      "[profile base]",
      "sso_session = corp",
      ...before.flat(),
      ...target,
      ...after.flat(),
    ];
    return (bom ? "﻿" : "") + lines.join(nl) + (finalNewline ? nl : "");
  });

const editArb: fc.Arbitrary<SsoSessionEdit> = fc
  .tuple(
    fc.dictionary(
      fc.constantFrom(...KEYS),
      fc.constantFrom(
        "v2",
        "https://example.awsapps.com/start",
        "a, b",
        "x = y",
      ),
    ),
    fc.subarray([...KEYS]),
    fc.constantFrom(null, "corp", "example", "other", "Corp", "a#b"),
  )
  .map(([set, unset, rename]) => ({
    set,
    unset: unset.filter((key) => !Object.hasOwn(set, key)),
    rename,
  }));

const withoutLines = (parsed: ParsedIni) => ({
  profiles: parsed.profiles.map((profile) => ({
    name: profile.name,
    values: profile.values,
    subsections: profile.subsections,
    order: profile.order,
  })),
  sections: parsed.sections.map((section) => ({
    type: section.type,
    name: section.name,
    values: section.values,
    subsections: section.subsections,
    order: section.order,
  })),
});

const without = <T>(
  record: Readonly<Record<string, T>>,
  keys: readonly string[],
): Record<string, T> =>
  Object.fromEntries(
    Object.entries(record).filter(([key]) => !keys.includes(key)),
  );

const expectedAfter = (raw: string, change: SsoSessionEdit) => {
  const { profiles, sections } = withoutLines(parseIni(raw, "tolerant"));
  const dropped = [...change.unset, ...Object.keys(change.set)];
  const rename = change.rename === "corp" ? null : change.rename;
  return {
    profiles: profiles.map((profile) =>
      rename !== null && profile.values.sso_session === "corp"
        ? { ...profile, values: { ...profile.values, sso_session: rename } }
        : profile,
    ),
    sections: sections.map((section) =>
      section.type === "sso-session" && section.name === "corp"
        ? {
            ...section,
            name: rename ?? "corp",
            values: { ...without(section.values, dropped), ...change.set },
            subsections: without(section.subsections, dropped),
          }
        : section,
    ),
  };
};

describe("editSsoSession properties", () => {
  it("reads back the edited session and everything else as before", () => {
    fc.assert(
      fc.property(textArb, editArb, (raw, change) => {
        const result = editSsoSession(raw, "corp", change);
        const empty = editSsoSession(raw, "corp", edit({}));
        if (empty.ok) expect(empty.text, raw).toBe(raw);
        if (!result.ok) {
          expect(Object.keys(result).sort(), raw).toEqual(["ok", "reason"]);
          return;
        }
        expect(withoutLines(parseIni(result.text, "tolerant")), raw).toEqual(
          expectedAfter(raw, change),
        );
      }),
      { numRuns: 2000 },
    );
  });
});
