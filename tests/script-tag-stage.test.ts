import { describe, expect, it } from "vitest";

import {
  MAX_PROFILE_TAGS,
  resolveConfiguration,
} from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import { tag } from "../src/sandbox/script-stages";
import { readSourceProfiles } from "../src/domain/script";

const profile = (name: string, values: Record<string, string> = {}) => ({
  name,
  values,
});

const sixteen = Array.from(
  { length: MAX_PROFILE_TAGS },
  (_, i) => `t${i}`,
).join(",");

const resolvedTagsOf = (tags: string) =>
  resolveConfiguration(
    parseIni(
      `[base]\naws_account_id = 111111111111\nrole_name = Base\n\n[target]\nsource_profile = base\nrole_arn = arn:aws:iam::222222222222:role/Admin\nsws_tags = ${tags}\n`,
    ),
  ).profilesByName.target.tags;

const tagged = async (
  stage: ReturnType<typeof tag>,
  profiles: ReturnType<typeof profile>[],
) => stage(profiles, { sources: [] });

const runWith = (functionSource: string) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce: "tag-stage-test-nonce-0001",
    type: "RUN_SCRIPT",
    payload: {
      functionSource,
      sources: [
        {
          providerId: "manual",
          providerName: "manual",
          revision: "r1",
          kind: "manual" as const,
          text: "[first]\nregion = x\n[second]\nregion = y\n",
          profiles: readSourceProfiles(
            "[first]\nregion = x\n[second]\nregion = y\n",
          ).profiles,
        },
      ],
      previousIni: "",
    },
  });

describe("arw.tag appends a tag to the profiles it selects", () => {
  it("writes the tag to a profile that has no tags yet", async () => {
    const [result] = await tagged(tag("admin", "first"), [profile("first")]);

    expect(result.values.sws_tags).toBe("admin");
  });

  it("appends after the tags a profile already has, keeping their order", async () => {
    const [result] = await tagged(tag("ops", "first"), [
      profile("first", { sws_tags: "dev, admin" }),
    ]);

    expect(result.values.sws_tags).toBe("dev,admin,ops");
  });

  it("does not add a tag the profile already has, whatever its case or spacing", async () => {
    const stage = tag(" ADMIN ", "first");
    const [result] = await tagged(stage, [
      profile("first", { sws_tags: " Dev ,admin " }),
    ]);

    expect(result.values.sws_tags).toBe(" Dev ,admin ");
  });

  it("lowercases the tag it writes", async () => {
    const [result] = await tagged(tag("Admin", "first"), [profile("first")]);

    expect(result.values.sws_tags).toBe("admin");
  });

  it("matches an exact name only, not a name that contains it", async () => {
    const result = await tagged(tag("prod", "prod"), [
      profile("prod"),
      profile("prod-admin"),
    ]);

    expect(result[0].values.sws_tags).toBe("prod");
    expect(result[1].values.sws_tags).toBeUndefined();
  });

  it("matches a RegExp against the name", async () => {
    const result = await tagged(tag("prod", /^prod-/), [
      profile("prod-admin"),
      profile("dev-admin"),
    ]);

    expect(result[0].values.sws_tags).toBe("prod");
    expect(result[1].values.sws_tags).toBeUndefined();
  });

  it("matches a predicate, given the profile with its name and values", async () => {
    const seen: string[] = [];
    const result = await tagged(
      tag("admin", (candidate) => {
        seen.push(candidate.name);
        return candidate.values.region === "eu-west-1";
      }),
      [
        profile("first", { region: "eu-west-1" }),
        profile("second", { region: "us-east-1" }),
      ],
    );

    expect(seen).toEqual(["first", "second"]);
    expect(result[0].values.sws_tags).toBe("admin");
    expect(result[1].values.sws_tags).toBeUndefined();
  });

  it("leaves a profile that does not match exactly as it was", async () => {
    const original = profile("other", { sws_tags: "dev" });
    const [result] = await tagged(tag("admin", "first"), [original]);

    expect(result).toEqual(original);
  });

  it("accumulates the tags of two stages run one after the other", async () => {
    const result = await runWith(`
      const pipeline = [arw.tag("admin", "first"), arw.tag("ops", "first")];
    `);

    expect(result.payload).toMatchObject({ kind: "output" });
    expect((result.payload as { output: string }).output).toContain(
      "sws_tags = admin,ops",
    );
  });
});

describe("arw.tag refuses a tag name that is not a tag", () => {
  it.each([
    ["a space inside", "has space"],
    ["an empty name", ""],
    ["a name of 33 characters", "a".repeat(33)],
    ["a leading dash", "-admin"],
  ])("throws for %s when the stage is built", (_, name) => {
    expect(() => tag(name, "first")).toThrow(TypeError);
  });

  it("throws for a name that is not a string when the stage is built", () => {
    expect(() => tag(42, "first")).toThrow(TypeError);
  });

  it("stops a script that builds it, before any profile is read", async () => {
    const result = await runWith(
      `const pipeline = [arw.tag("has space", "first")];`,
    );

    expect(result.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_SYNTAX_INVALID",
    });
  });
});

describe("arw.tag refuses a tag the resolver would drop", () => {
  it("throws a TypeError naming the tag and the profile when the profile is full", async () => {
    const stage = tag("new", "first");

    await expect(
      tagged(stage, [profile("first", { sws_tags: sixteen })]),
    ).rejects.toThrow(TypeError);
    await expect(
      tagged(stage, [profile("first", { sws_tags: sixteen })]),
    ).rejects.toThrow(/"new"/);
    await expect(
      tagged(stage, [profile("first", { sws_tags: sixteen })]),
    ).rejects.toThrow(/"first"/);
  });

  it("returns the same profile when the full profile already has the tag", async () => {
    const original = profile("first", { sws_tags: sixteen });
    const [result] = await tagged(tag("t3", "first"), [original]);

    expect(result).toBe(original);
    expect(result.values.sws_tags).toBe(sixteen);
  });

  it("counts only the tags the resolver keeps, not the written elements", async () => {
    const written = [
      "t0",
      " T0",
      "",
      "-lead",
      ...Array.from({ length: 14 }, (_, i) => `t${i + 1}`),
      "t1",
      "a".repeat(33),
    ];
    const [result] = await tagged(tag("new", "first"), [
      profile("first", { sws_tags: written.join(",") }),
    ]);

    expect(result.values.sws_tags.split(",").at(-1)).toBe("new");
    expect(resolvedTagsOf(result.values.sws_tags as string)).toHaveLength(
      MAX_PROFILE_TAGS,
    );
    expect(resolvedTagsOf(result.values.sws_tags as string)).toContain("new");
  });

  it("leaves a profile that match does not select alone, even when it is full", async () => {
    const original = profile("other", { sws_tags: sixteen });
    const [result] = await tagged(tag("new", "first"), [original]);

    expect(result).toBe(original);
  });

  it("fails the run with SCRIPT_RESULT_INVALID and a detail naming the profile", async () => {
    const result = await runWith(`
      const pipeline = [${Array.from(
        { length: MAX_PROFILE_TAGS + 1 },
        (_, i) => `arw.tag("t${i}", "first")`,
      ).join(", ")}];
    `);

    expect(result.payload).toMatchObject({
      kind: "failure",
      code: "SCRIPT_RESULT_INVALID",
    });
    expect((result.payload as { detail?: string }).detail).toMatch(
      /arw\.tag cannot add/,
    );
    expect((result.payload as { detail?: string }).detail).toMatch(/"first"/);
  });
});
