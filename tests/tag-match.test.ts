import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  createTagsSettingsSection,
  type TagSubject,
} from "../src/application/tags-settings-section";
import {
  resolveConfiguration,
  roleOfValues,
} from "../src/domain/configuration";
import { ROLE_STRENGTH_TAG_RULES } from "../src/domain/default-tag-rules";
import { parseIni } from "../src/domain/ini";
import { mergeOrganizationList } from "../src/domain/organization-merge";
import { parseOrganizationDocument } from "../src/domain/organization-document";
import { previewOrganizationDocument } from "../src/domain/organization-preview";
import { readSettingsIni, TAG_RULE_INI_KEYS } from "../src/domain/settings-ini";
import { writeSettingsBack } from "../src/domain/settings-ini-write-back";
import { parseTagMatch, tagMatchPatternMatches } from "../src/domain/tag-match";
import { applyTagRules } from "../src/domain/tag-rules";
import {
  DEFAULT_UI_SETTINGS,
  MAX_TAG_RULES,
  type TagRule,
  type TagRuleSettings,
  type UiSettings,
} from "../src/domain/ui-settings";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const INI = [
  "[profile acme-prod]",
  "aws_account_id=111122223333",
  "aws_account_name=Acme Production",
  "role_name=ReadOnlyAccess",
  "sws_tags=ops",
  "",
  "[profile acme-admin]",
  "aws_account_id=444444444444",
  "aws_account_name=Admin",
  "role_name=ReadOnlyAccess",
  "",
  "[profile by-arn]",
  "role_arn=arn:aws:iam::111122223333:role/AdminAccess",
  "",
  "[profile by-sso]",
  "sso_account_id=111122223333",
  "sso_role_name=PowerUser",
  "",
  "[profile by-split]",
  "aws_account_id=111122223333",
  "role_name=ReadOnlyAccess",
  "",
  "[profile chained]",
  "source_profile=by-split",
  "",
].join("\n");

const graphOf = () => resolveConfiguration(parseIni(INI, "tolerant"));

const settings = (
  tagRules: readonly TagRule[],
  preferTagColor = false,
): TagRuleSettings => ({ tagRules, preferTagColor });

const rule = (tag: string, extra: Partial<TagRule> = {}): TagRule => ({
  tag,
  listed: "always",
  ...extra,
});

const call = (name: string, patterns: string[]): string =>
  `${name}(${patterns.map((pattern) => `\`${pattern}\``).join(", ")})`;
const accountMatch = (...patterns: string[]): string =>
  call("Account", patterns);
const roleMatch = (...patterns: string[]): string => call("Role", patterns);

describe("reading a match", () => {
  const tagged = (match: string): string[] =>
    Object.entries(
      applyTagRules(graphOf(), settings([rule("hit", { match })]))
        .profilesByName,
    ).flatMap(([name, profile]) =>
      profile.tags.includes("hit") ? [name] : [],
    );

  it("combines conditions, with && binding tighter than || and ! tightest", () => {
    expect(tagged("Account(`111122223333`) && Role(`*Admin*`)")).toEqual([
      "by-arn",
    ]);
    expect(
      tagged("Role(`PowerUser`) || Account(`Admin`) && Role(`*Admin*`)"),
    ).toEqual(["by-sso"]);
    expect(
      tagged("(Role(`PowerUser`) || Account(`Admin`)) && !Role(`Power*`)"),
    ).toEqual(["acme-admin"]);
    expect(
      tagged('Account("111122223333","444444444444")&&Role("Power*")'),
    ).toEqual(["by-sso"]);
  });

  it("says where an unreadable match goes wrong", () => {
    const problem = (text: string) => {
      const read = parseTagMatch(text);
      return read.ok ? null : [read.problem, read.position];
    };
    expect(problem("Account(`a`")).toEqual(["syntax", 12]);
    expect(problem("Account(a)")).toEqual(["syntax", 9]);
    expect(problem("Account(`a`) Role(`b`)")).toEqual(["syntax", 14]);
    expect(problem("Account(`a`) && AccountRE(`b`)")).toEqual(["function", 17]);
    expect(problem("Account(``)")).toEqual(["syntax", 9]);
    expect(problem("(".repeat(5000))?.[0]).toBe("limit");
    expect(problem("!".repeat(900))?.[0]).toBe("limit");
  });

  it("keeps an organization rule's color when this version cannot read its match", () => {
    const read = parseOrganizationDocument(
      JSON.stringify({
        version: 1,
        tagRules: [
          {
            tag: "prod",
            listed: "always",
            color: "#c0392b",
            strength: "recommended",
            match: "AccountRE(`^prod-`)",
          },
        ],
      }),
    );
    expect(read).toMatchObject({ ok: true });
    expect(JSON.stringify(read)).toContain("#c0392b");
    expect(JSON.stringify(read)).not.toContain("AccountRE");
  });
});

describe("attaching tags by account or role name", () => {
  it("treats * as any run and everything else as literal, ignoring case", () => {
    const applied = applyTagRules(
      graphOf(),
      settings([rule("prod", { match: accountMatch("*prod*") })]),
    );
    expect(applied.profilesByName["acme-prod"].tags).toContain("prod");
    expect(applied.profilesByName["acme-admin"].tags).not.toContain("prod");
  });

  it("does not let a regular-expression character in a pattern act as one", () => {
    const applied = applyTagRules(
      graphOf(),
      settings([rule("dotted", { match: accountMatch("Acme.Production") })]),
    );
    expect(applied.profilesByName["acme-prod"].tags).not.toContain("dotted");
  });

  it("answers a many-star pattern against a long name at once", () => {
    const started = performance.now();
    expect(tagMatchPatternMatches(`${"*a".repeat(15)}*b`, "a".repeat(60))).toBe(
      false,
    );
    expect(performance.now() - started).toBeLessThan(1000);
  });

  it("matches an account id only when the whole 12 digits are given", () => {
    const applied = applyTagRules(
      graphOf(),
      settings([
        rule("byid", { match: accountMatch("nothing", "111122223333") }),
        rule("bypart", { match: accountMatch("1111*", "*2222*") }),
      ]),
    );
    expect(applied.profilesByName["acme-prod"].tags).not.toContain("bypart");
    expect(applied.profilesByName["acme-prod"].tags).toContain("byid");
    expect(applied.profilesByName["acme-admin"].tags).not.toContain("byid");
  });

  it("matches a role by the role name the default script sees through arw.roleOf", () => {
    const applied = applyTagRules(
      graphOf(),
      settings([rule("admin", { match: roleMatch("*Admin*") })]),
    );
    expect(applied.profilesByName["by-arn"].tags).toContain("admin");
    expect(applied.profilesByName["by-sso"].tags).not.toContain("admin");
    expect(applied.profilesByName["acme-admin"].tags).not.toContain("admin");
  });

  it("reads the role name of sso, split and chained profiles the way roleOf does", () => {
    const graph = graphOf();
    expect(graph.profilesByName["by-sso"].roleOfName).toBe("PowerUser");
    expect(graph.profilesByName["by-split"].roleOfName).toBe("ReadOnlyAccess");
    expect(graph.profilesByName.chained.roleOfName).toBeNull();
    expect(
      roleOfValues({
        sso_account_id: "111122223333",
        sso_role_name: "PowerUser",
      })?.roleName,
    ).toBe("PowerUser");
    const applied = applyTagRules(
      graph,
      settings([rule("readonly-role", { match: roleMatch("ReadOnly*") })]),
    );
    expect(applied.profilesByName["by-split"].tags).toContain("readonly-role");
    expect(applied.profilesByName["by-sso"].tags).not.toContain(
      "readonly-role",
    );
    expect(applied.profilesByName.chained.tags).not.toContain("readonly-role");
  });

  it("uses the role the list shows when only the source profile names it", () => {
    const graph = resolveConfiguration(
      parseIni(
        [
          "[profile base]",
          "aws_account_id = 111122223333",
          "target_role_name = ReadOnlyAccess",
          "",
          "[profile child]",
          "aws_account_id = 210987654321",
          "source_profile = base",
          "",
        ].join("\n"),
        "tolerant",
      ),
    );
    const applied = applyTagRules(
      graph,
      settings([
        rule("readonly", { match: roleMatch("*readonly*") }),
        rule("write", { match: `!${roleMatch("*readonly*")}` }),
      ]),
    );
    expect(graph.profilesByName.child.roleName).toBe("ReadOnlyAccess");
    expect(applied.profilesByName.child.tags).toEqual(["readonly"]);
  });

  it("attaches a tag when any one of its patterns matches", () => {
    const applied = applyTagRules(
      graphOf(),
      settings([
        rule("either", { match: accountMatch("nothing", "*Production") }),
      ]),
    );
    expect(applied.profilesByName["acme-prod"].tags).toContain("either");
  });

  it("decides the color from the full tag list, so a color rule on an attached tag applies", () => {
    const applied = applyTagRules(
      graphOf(),
      settings([
        rule("gold", { color: "#ffd700", match: accountMatch("Acme*") }),
      ]),
    );
    expect(applied.profilesByName["acme-prod"]).toMatchObject({
      color: "#ffd700",
      colorTag: "gold",
    });
  });
});

describe("attached tags across a second pass", () => {
  it("removes a tag attached by an earlier pass once its rule loses the match", () => {
    const first = applyTagRules(
      graphOf(),
      settings([rule("gold", { match: accountMatch("Acme*") })]),
    );
    expect(first.profilesByName["acme-prod"].tags).toContain("gold");
    const second = applyTagRules(first, settings([rule("gold")]));
    expect(second.profilesByName["acme-prod"].tags).toEqual(["ops"]);
    const third = applyTagRules(first, settings([]));
    expect(third.profilesByName["acme-prod"].tags).toEqual(["ops"]);
  });

  it("keeps a script or config tag when an attached-tag undo runs, even where a match covers it", () => {
    const first = applyTagRules(
      graphOf(),
      settings([rule("ops", { match: accountMatch("Acme*") })]),
    );
    expect(first.profilesByName["acme-prod"].tags).toEqual(["ops"]);
    const second = applyTagRules(first, settings([rule("other")]));
    expect(second.profilesByName["acme-prod"].tags).toEqual(["ops"]);
    const third = applyTagRules(first, settings([]));
    expect(third.profilesByName["acme-prod"].tags).toEqual(["ops"]);
  });
});

describe("placing an organization's tag rules", () => {
  const adminRule = (tag: string, item: TagRule) => ({
    key: tag,
    strength: "recommended" as const,
    item,
  });
  const merge = (
    current: readonly TagRule[],
    admin: ReturnType<typeof adminRule>[],
  ) =>
    mergeOrganizationList<TagRule>({
      current,
      admin,
      applied: {},
      keyOf: (entry) => entry.tag,
      capacity: MAX_TAG_RULES,
      newBeforeOwn: true,
    }).items.map((entry) => entry.tag);

  it("places a rule the organization adds before the member's own default rules", () => {
    const prod = rule("prod", { match: accountMatch("*prod*") });
    expect(merge(ROLE_STRENGTH_TAG_RULES, [adminRule("prod", prod)])).toEqual([
      "prod",
      "admin",
      "poweruser",
      "readonly",
    ]);
  });

  it("keeps the document order when a later document rule already sits higher", () => {
    const prod = rule("prod", { match: accountMatch("*prod*") });
    const admin = ROLE_STRENGTH_TAG_RULES[0];
    expect(
      merge(ROLE_STRENGTH_TAG_RULES, [
        adminRule("prod", prod),
        adminRule("admin", admin),
      ]),
    ).toEqual(["prod", "admin", "poweruser", "readonly"]);
  });

  it("keeps a rule the member has reordered where the member put it", () => {
    const reordered = [
      ROLE_STRENGTH_TAG_RULES[2],
      ROLE_STRENGTH_TAG_RULES[0],
      ROLE_STRENGTH_TAG_RULES[1],
    ];
    expect(
      merge(
        reordered,
        ROLE_STRENGTH_TAG_RULES.map((entry) => adminRule(entry.tag, entry)),
      ),
    ).toEqual(["readonly", "admin", "poweruser"]);
  });
});

describe("the config file's match key", () => {
  const BASE = "[profile acme]\naws_account_id=111122223333\n";
  const hard = `${accountMatch("Acme Production", "日本の会社", "a#b", "x;y", "k=v", "[z]", '"q"', "ends:colon")} && !${roleMatch("a # b", "c ; d")}`;
  const withRules = (tagRules: TagRule[]): UiSettings => ({
    ...DEFAULT_UI_SETTINGS,
    tagRules,
  });
  const readBack = (text: string | null) => {
    if (text === null) throw new Error("expected text");
    return readSettingsIni(
      parseIni(text, "tolerant", { allowNoProfiles: true }),
    ).tagRules;
  };

  it("holds patterns with spaces, Japanese, #, ;, =, [ and quotes without changing them", () => {
    const result = writeSettingsBack(
      BASE,
      withRules([]),
      withRules([rule("ops", { match: hard })]),
    );
    if (!result.ok) throw new Error("write-back refused");
    expect(readBack(result.text)).toEqual([rule("ops", { match: hard })]);
  });

  it("keeps a rule's match through a write-back edit and reads the new one", () => {
    const written = writeSettingsBack(
      BASE,
      withRules([]),
      withRules([rule("ops", { match: hard })]),
    );
    if (!written.ok) throw new Error("write-back refused");
    const roleNext = roleMatch("Read*");
    const edited = writeSettingsBack(
      written.text ?? "",
      withRules([rule("ops", { match: hard })]),
      withRules([rule("ops", { match: roleNext })]),
    );
    if (!edited.ok) throw new Error("write-back refused");
    expect(readBack(edited.text)).toEqual([rule("ops", { match: roleNext })]);
    expect(edited.text).toContain(`${TAG_RULE_INI_KEYS.match} = ${roleNext}`);
  });
});

describe("typing a match in the options table", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const fake = (element: unknown): FakeElement => element as FakeElement;
  const walk = (node: FakeElement): FakeElement[] => [
    node,
    ...node.children.flatMap(walk),
  ];
  const byId = (root: FakeElement, id: string): FakeElement => {
    const found = walk(root).find((node) => node.id === id);
    if (!found) throw new Error(`no #${id}`);
    return found;
  };

  it("shows an invalid typed value in place, keeps it, and leaves the stored rule alone", () => {
    const saved: TagRule[][] = [];
    const section = createTagsSettingsSection({
      locale: "en",
      rules: [rule("prod", { match: accountMatch("*prod*") })],
      preferTagColor: false,
      loadProfiles: async () => [],
      providersTagging: () => [],
      onRulesChange: (next) => {
        saved.push([...next]);
      },
      onPreferTagColorChange: () => undefined,
    });
    const root = fake(section.element);
    const names = byId(root, "options-tag-rule-prod-match");
    names.value = "Account(`prod`";
    names.dispatch("change");
    expect(saved).toEqual([]);
    expect(names.value).toBe("Account(`prod`");
    expect(
      byId(root, "options-tag-rule-prod-match-error").textContent,
    ).not.toBe("");
  });
});

describe("keeping focus and typed text on the Tags page", () => {
  beforeEach(installFakeDocument);
  afterEach(removeFakeDocument);

  const fake = (element: unknown): FakeElement => element as FakeElement;
  const walk = (node: FakeElement): FakeElement[] => [
    node,
    ...node.children.flatMap(walk),
  ];
  const byId = (root: FakeElement, id: string): FakeElement => {
    const found = walk(root).find((node) => node.id === id);
    if (!found) throw new Error(`no #${id}`);
    return found;
  };
  const subject = (tags: string[], accountName: string): TagSubject => ({
    tags,
    accountName,
    accountRef: "111122223333",
    roleOfName: "ReadOnlyAccess",
  });

  it("says when a Provider's name attaches the tag, and follows a rename", async () => {
    let names: string[] = ["Example Corp"];
    const section = createTagsSettingsSection({
      locale: "en",
      rules: [rule("example-corp"), rule("prod")],
      preferTagColor: false,
      loadProfiles: async () => [],
      providersTagging: (tag) => (tag === "example-corp" ? names : []),
      onRulesChange: () => undefined,
      onPreferTagColorChange: () => undefined,
    });
    const root = fake(section.element);
    const note = () =>
      byId(root, "options-tag-rule-example-corp-from-provider");
    const input = byId(root, "options-tag-rule-example-corp-match");
    expect(note().hidden).toBe(false);
    expect(note().textContent).toContain("Example Corp");
    const attached = input.placeholder;
    expect(byId(root, "options-tag-rule-prod-from-provider").hidden).toBe(true);
    expect(byId(root, "options-tag-rule-prod-match").placeholder).not.toBe(
      attached,
    );
    names = [];
    await section.refresh();
    expect(note().hidden).toBe(true);
    expect(input.placeholder).not.toBe(attached);
  });

  it("keeps the focus on the next control after a saved match change refreshes the counts", async () => {
    let profiles: TagSubject[] = [subject([], "Acme Production")];
    const saved: TagRule[][] = [];
    const section = createTagsSettingsSection({
      locale: "en",
      rules: [rule("prod"), rule("dev")],
      preferTagColor: false,
      loadProfiles: async () => profiles,
      providersTagging: () => [],
      onRulesChange: (next) => {
        saved.push([...next]);
      },
      onPreferTagColorChange: () => undefined,
    });
    const root = fake(section.element);
    await section.refresh();
    const names = byId(root, "options-tag-rule-prod-match");
    names.value = accountMatch("*prod*");
    names.dispatch("change");
    expect(saved.at(-1)).toEqual([
      rule("prod", { match: accountMatch("*prod*") }),
      rule("dev"),
    ]);
    const listed = byId(root, "options-tag-rule-prod-listed");
    const count = byId(root, "options-tag-rule-prod-match-count");
    const shownBefore = count.textContent;
    listed.focus();
    section.setRules(saved.at(-1) ?? []);
    profiles = [subject(["prod"], "Acme Production")];
    await section.refresh();
    expect(byId(root, "options-tag-rule-prod-listed")).toBe(listed);
    expect(byId(root, "options-tag-rule-prod-match-count")).toBe(count);
    expect(count.textContent).not.toBe(shownBefore);
    expect(document.activeElement).toBe(listed);
  });

  it("keeps the typed text and the focus when a refresh rebuilds the table", async () => {
    let profiles: TagSubject[] = [subject([], "Acme Production")];
    const section = createTagsSettingsSection({
      locale: "en",
      rules: [rule("prod"), rule("dev")],
      preferTagColor: false,
      loadProfiles: async () => profiles,
      providersTagging: () => [],
      onRulesChange: () => undefined,
      onPreferTagColorChange: () => undefined,
    });
    const root = fake(section.element);
    await section.refresh();
    const names = byId(root, "options-tag-rule-dev-match");
    names.value = "Role(`Re";
    names.focus();
    names.dispatch("input");
    profiles = [subject(["qa"], "Acme Production")];
    await section.refresh();
    const rebuilt = byId(root, "options-tag-rule-dev-match");
    expect(rebuilt).not.toBe(names);
    expect(byId(root, "options-tag-rule-prod-match").value).toBe("");
    expect(document.activeElement).toBe(rebuilt);
    expect(rebuilt.value).toBe("Role(`Re");
  });
});

describe("previewing a draft that attaches a tag", () => {
  const contributions = [
    {
      sourceId: "manual",
      kind: "manual" as const,
      profileNames: ["acme-prod", "acme-admin"],
    },
  ];
  const providers = { schemaVersion: 2 as const, providers: [] };

  it("lists a role that gains a tag by match, though no color, listing or order changes", () => {
    const preview = previewOrganizationDocument(
      {
        ui: { ...DEFAULT_UI_SETTINGS, tagRules: ROLE_STRENGTH_TAG_RULES },
        providers,
        graph: graphOf(),
        contributions,
      },
      {
        version: 1,
        tagRules: [
          {
            tag: "prod",
            listed: "always",
            strength: "recommended",
            match: accountMatch("*prod*"),
          },
        ],
      },
    );
    expect(preview.changed).toEqual([
      expect.objectContaining({
        profileName: "acme-prod",
        color: null,
        listed: null,
        priority: null,
        attachedTags: { gained: ["prod"], lost: [] },
      }),
    ]);
  });

  it("says which tags come off when the draft drops a match", () => {
    const ui = {
      ...DEFAULT_UI_SETTINGS,
      tagRules: [
        rule("prod", { match: accountMatch("*prod*") }),
        ...ROLE_STRENGTH_TAG_RULES,
      ],
    };
    const preview = previewOrganizationDocument(
      { ui, providers, graph: graphOf(), contributions },
      { version: 1, tagRules: [] },
    );
    expect(preview.changed).toEqual([
      expect.objectContaining({
        profileName: "acme-prod",
        attachedTags: { gained: [], lost: ["prod"] },
      }),
    ]);
  });
});
