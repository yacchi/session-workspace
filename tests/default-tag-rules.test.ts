import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../src/domain/settings-ini-write-back", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../src/domain/settings-ini-write-back")
    >();
  return { ...actual, writeSettingsBack: vi.fn(actual.writeSettingsBack) };
});

import {
  addDefaultTagMatches,
  addDefaultTagRules,
  type DefaultTagRulesPorts,
} from "../src/application/default-tag-rules";
import { resolveConfiguration } from "../src/domain/configuration";
import { ROLE_STRENGTH_TAG_RULES } from "../src/domain/default-tag-rules";
import { parseIni } from "../src/domain/ini";
import { applyOrganizationDocument } from "../src/domain/organization-apply";
import type { OrganizationDocument } from "../src/domain/organization-document";
import type { OrganizationLedger } from "../src/domain/organization-record";
import { applyTagRules } from "../src/domain/tag-rules";
import { writeSettingsBack } from "../src/domain/settings-ini-write-back";
import {
  DEFAULT_UI_SETTINGS,
  type TagRule,
  type UiSettings,
} from "../src/domain/ui-settings";

const settingsWith = (tagRules: readonly TagRule[]): UiSettings => ({
  ...DEFAULT_UI_SETTINGS,
  tagRules,
});

interface Options {
  tagRules?: readonly TagRule[];
  marked?: boolean;
  markReadRejects?: boolean;
  malformed?: boolean;
  settingsReadRejects?: boolean;
  storeWriteRejects?: boolean;
  appliedIni?: string | null;
  activateResult?: boolean;
  scriptEdited?: boolean;
}

const build = (options: Options = {}) => {
  const state = { settings: settingsWith(options.tagRules ?? []) };
  const store = {
    read: vi.fn(async () => ({ settings: state.settings })),
    write: vi.fn(async (next: UiSettings) => {
      if (options.storeWriteRejects) throw new Error("write failed");
      state.settings = next;
    }),
  };
  const settings = {
    read: vi.fn(async () => {
      if (options.settingsReadRejects) throw new Error("read failed");
      return {
        settings: state.settings,
        malformed: options.malformed ?? false,
      };
    }),
  };
  const mark = {
    read: vi.fn(async () => {
      if (options.markReadRejects) throw new Error("mark read failed");
      return options.marked ?? false;
    }),
    write: vi.fn(async () => {}),
  };
  const activate = vi.fn<(rawIni: string) => Promise<boolean>>(
    async () => options.activateResult ?? true,
  );
  const ports: DefaultTagRulesPorts = {
    settings,
    write: {
      store,
      appliedIni: vi.fn(async () => options.appliedIni ?? null),
      activate,
    },
    mark,
    scriptEdited: async () => options.scriptEdited ?? false,
  };
  return {
    ports,
    store,
    mark,
    activate,
    stored: () => state.settings.tagRules,
  };
};

const teams = (count: number): TagRule[] =>
  Array.from({ length: count }, (_, index) => ({
    tag: `team${index}`,
    listed: "search",
  }));

beforeEach(() => {
  vi.mocked(writeSettingsBack).mockClear();
});

describe("addDefaultTagRules", () => {
  it("adds the role rules after the existing ones, in order, and marks", async () => {
    const env = build({ tagRules: [{ tag: "prod", listed: "search" }] });

    const outcome = await addDefaultTagRules(env.ports);

    expect(env.stored()).toEqual([
      { tag: "prod", listed: "search" },
      ...ROLE_STRENGTH_TAG_RULES,
    ]);
    expect(outcome).toEqual({
      kind: "added",
      tags: ["admin", "poweruser", "readonly"],
    });
    expect(env.mark.write).toHaveBeenCalledOnce();
    expect(env.activate).not.toHaveBeenCalled();
  });

  it("does nothing once marked", async () => {
    const env = build({ marked: true });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "skipped" });
    expect(env.ports.settings.read).not.toHaveBeenCalled();
    expect(env.store.read).not.toHaveBeenCalled();
    expect(env.store.write).not.toHaveBeenCalled();
    expect(env.ports.write.appliedIni).not.toHaveBeenCalled();
    expect(env.activate).not.toHaveBeenCalled();
    expect(env.mark.write).not.toHaveBeenCalled();
  });

  it("skips when the mark cannot be read", async () => {
    const env = build({ markReadRejects: true });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "skipped" });
    expect(env.store.write).not.toHaveBeenCalled();
  });

  it("keeps a user's own role rule as it is and adds only the missing ones", async () => {
    const own: TagRule = {
      tag: "poweruser",
      listed: "search",
      color: "#123456",
    };
    const env = build({ tagRules: [own] });

    const outcome = await addDefaultTagRules(env.ports);

    expect(env.stored()).toEqual([
      own,
      ROLE_STRENGTH_TAG_RULES[0],
      ROLE_STRENGTH_TAG_RULES[2],
    ]);
    expect(outcome).toEqual({ kind: "added", tags: ["admin", "readonly"] });
  });

  it("writes nothing when every role rule already exists, and marks", async () => {
    const env = build({
      tagRules: [
        { tag: "admin", listed: "search", color: "#000000" },
        { tag: "poweruser", listed: "always" },
        { tag: "readonly", listed: "always", priority: 3 },
      ],
    });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "nothing-to-add" });
    expect(env.store.write).not.toHaveBeenCalled();
    expect(env.mark.write).toHaveBeenCalledOnce();
  });

  it("appends the role rules to the config file as sections when it is enabled", async () => {
    const original = "[profile example]\nregion = us-east-1\n";
    const env = build({ appliedIni: original });

    const outcome = await addDefaultTagRules(env.ports);

    expect(env.activate).toHaveBeenCalledOnce();
    const text = env.activate.mock.calls[0][0];
    expect(text.startsWith(original)).toBe(true);
    const admin = text.indexOf(
      "[sws-tag admin]\nlisted = always\ncolor = #c0392b\n",
    );
    const poweruser = text.indexOf(
      "[sws-tag poweruser]\nlisted = always\ncolor = #d68910\n",
    );
    const readonly = text.indexOf(
      "[sws-tag readonly]\nlisted = always\ncolor = #1e8449\n",
    );
    expect(admin).toBeGreaterThan(-1);
    expect(poweruser).toBeGreaterThan(admin);
    expect(readonly).toBeGreaterThan(poweruser);
    expect(outcome).toEqual({
      kind: "added",
      tags: ["admin", "poweruser", "readonly"],
    });
    expect(env.mark.write).toHaveBeenCalledOnce();
  });

  it("still counts the rules as added when the config file could not be activated", async () => {
    const env = build({
      appliedIni: "[profile example]\n",
      activateResult: false,
    });

    const outcome = await addDefaultTagRules(env.ports);

    expect(env.activate).toHaveBeenCalledOnce();
    expect(outcome).toEqual({
      kind: "added",
      tags: ["admin", "poweruser", "readonly"],
    });
    expect(env.mark.write).toHaveBeenCalledOnce();
  });

  it("does not write over settings that were read as malformed", async () => {
    const env = build({ malformed: true });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "not-added" });
    expect(env.store.write).not.toHaveBeenCalled();
    expect(env.mark.write).not.toHaveBeenCalled();
  });

  it("does not write or mark when the settings cannot be read", async () => {
    const env = build({ settingsReadRejects: true });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "not-added" });
    expect(env.store.write).not.toHaveBeenCalled();
    expect(env.mark.write).not.toHaveBeenCalled();
  });

  it("does not mark when the config file write-back is refused", async () => {
    const env = build({ appliedIni: "[profile example]\n" });
    vi.mocked(writeSettingsBack).mockReturnValueOnce({
      ok: false,
      section: "sws-tag admin",
      reason: "layout-unsupported",
    });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "not-added" });
    expect(env.store.write).not.toHaveBeenCalled();
    expect(env.activate).not.toHaveBeenCalled();
    expect(env.mark.write).not.toHaveBeenCalled();
  });

  it("does not mark when the settings store write fails", async () => {
    const env = build({ storeWriteRejects: true });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "not-added" });
    expect(env.mark.write).not.toHaveBeenCalled();
  });

  it("fills up to the 32-rule limit and keeps the admin rule", async () => {
    const env = build({ tagRules: teams(31) });

    const outcome = await addDefaultTagRules(env.ports);

    expect(env.stored()).toHaveLength(32);
    expect(env.stored().at(-1)).toEqual(ROLE_STRENGTH_TAG_RULES[0]);
    expect(outcome).toEqual({ kind: "added", tags: ["admin"] });
  });

  it("writes nothing when the list is already full", async () => {
    const env = build({ tagRules: teams(32) });

    const outcome = await addDefaultTagRules(env.ports);

    expect(outcome).toEqual({ kind: "nothing-to-add" });
    expect(env.store.write).not.toHaveBeenCalled();
    expect(env.mark.write).toHaveBeenCalledOnce();
  });
});

describe("addDefaultTagMatches", () => {
  const colours: TagRule[] = ROLE_STRENGTH_TAG_RULES.map(({ tag, listed }) => ({
    tag,
    listed,
    color: "#123456",
  }));

  it("adds the match to the role rules already there and leaves the rest of each rule alone", async () => {
    const own: TagRule = { tag: "prod", listed: "search" };
    const env = build({ tagRules: [colours[2], own, colours[0]] });

    await addDefaultTagMatches(env.ports);

    expect(env.stored()).toEqual([
      { ...colours[2], match: ROLE_STRENGTH_TAG_RULES[2].match },
      own,
      { ...colours[0], match: ROLE_STRENGTH_TAG_RULES[0].match },
    ]);
    expect(env.mark.write).toHaveBeenCalledOnce();
  });

  it("tries again until the config file holds the match too", async () => {
    const ini = "[sws-tag admin]\ncolor = #123456\n";
    const failing = build({
      tagRules: [colours[0]],
      appliedIni: ini,
      activateResult: false,
    });
    await addDefaultTagMatches(failing.ports);
    expect(failing.mark.write).not.toHaveBeenCalled();

    const retried = build({ tagRules: failing.stored(), appliedIni: ini });
    await addDefaultTagMatches(retried.ports);
    expect(retried.activate.mock.calls[0]?.[0]).toContain(
      `match = ${ROLE_STRENGTH_TAG_RULES[0].match}`,
    );
    expect(retried.mark.write).toHaveBeenCalledOnce();
  });

  it("does not bring back a match somebody cleared", async () => {
    const env = build({ tagRules: colours, marked: true });
    await addDefaultTagMatches(env.ports);
    expect(env.stored()).toEqual(colours);
  });

  it("leaves the rules of somebody with their own script alone, and does not mark", async () => {
    const env = build({ tagRules: colours, scriptEdited: true });
    await addDefaultTagMatches(env.ports);
    expect(env.stored()).toEqual(colours);
    expect(env.mark.write).not.toHaveBeenCalled();
  });
});

describe("the role conditions", () => {
  it("attach each tag to the roles whose name says so", () => {
    const tagsOf = (role: string): string[] =>
      applyTagRules(
        resolveConfiguration(
          parseIni(
            `[profile p]\nrole_arn=arn:aws:iam::111122223333:role/${role}\n`,
            "tolerant",
          ),
        ),
        { tagRules: ROLE_STRENGTH_TAG_RULES, preferTagColor: false },
      ).profilesByName.p.tags.slice();
    expect(tagsOf("AWSAdministratorAccess")).toEqual(["admin"]);
    expect(tagsOf("PowerUserAccess")).toEqual(["poweruser"]);
    expect(tagsOf("readonly")).toEqual(["readonly"]);
    expect(tagsOf("Bootstrap")).toEqual([]);
  });
});

describe("an organization rule written without a match", () => {
  const ledger = {
    settings: {},
    consoleEnhancements: {},
    tagRules: {},
    providers: {},
  };
  const apply = (
    tagRules: readonly TagRule[],
    rules: OrganizationDocument["tagRules"],
    before: OrganizationLedger = ledger,
  ) => {
    const result = applyOrganizationDocument({
      ui: settingsWith(tagRules),
      providers: { schemaVersion: 2, providers: [] },
      document: { version: 1, tagRules: rules },
      ledger: before,
    });
    return {
      rules: result.uiPatch.tagRules ?? tagRules,
      ledger: result.ledger,
    };
  };
  const admin = (color: string, match?: string) => ({
    tag: "admin",
    listed: "always" as const,
    color,
    strength: "fixed" as const,
    ...(match === undefined ? {} : { match }),
  });

  it("keeps attaching the member's tag, also across updates", () => {
    const first = apply(ROLE_STRENGTH_TAG_RULES, [admin("#111111")]);
    expect(first.rules[0]).toMatchObject({
      color: "#111111",
      match: ROLE_STRENGTH_TAG_RULES[0].match,
    });
    const second = apply(
      first.rules,
      [{ ...admin("#222222"), strength: "recommended" }],
      first.ledger,
    );
    expect(second.rules[0]).toMatchObject({
      color: "#222222",
      match: ROLE_STRENGTH_TAG_RULES[0].match,
    });
  });

  it("treats a match the member wrote as the member's edit", () => {
    const prod = (match?: string) => ({
      ...admin("#111111", match),
      tag: "prod",
      strength: "recommended" as const,
    });
    const first = apply([], [prod()]);
    const edited = first.rules.map((rule) => ({
      ...rule,
      match: "Account(`*live*`)",
    }));
    const later = apply(edited, [prod("Account(`*prod*`)")], first.ledger);
    expect(later.rules).toEqual(edited);
    expect(apply(edited, [], first.ledger).rules).toEqual(edited);
  });

  it("takes off a match the organization itself had distributed", () => {
    const first = apply([], [admin("#111111", "Role(`*Ops*`)")]);
    const second = apply(first.rules, [admin("#111111")], first.ledger);
    expect(second.rules[0].match).toBeUndefined();
  });
});
