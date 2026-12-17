import { describe, expect, it } from "vitest";

import { parseIni } from "../src/domain/ini";
import { resolveScriptOutput } from "../src/domain/script";

const HOME = "s3-home0000";
const WORK = "s3-work0000";

const entry = (
  name: string,
  source: string | undefined,
  values: Record<string, string> = {},
) => ({
  name,
  values,
  ...(source === undefined ? {} : { source }),
});

const resolve = (...entries: ReturnType<typeof entry>[]) =>
  resolveScriptOutput(entries);

const namesOf = (entries: ReturnType<typeof entry>[]) => {
  const result = resolve(...entries);
  if (!result.ok) throw new Error(result.code);
  return result.parsed.profiles.map((profile) => profile.name);
};

describe("Profiles of two providers with the same name", () => {
  it("keeps the second provider's same-named profile under name@provider", () => {
    const result = resolve(
      entry("default", WORK, { sso_account_id: "222222222222" }),
      entry("default", undefined, { sso_account_id: "111111111111" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.profiles.map((profile) => profile.name)).toEqual([
      "default@" + WORK,
      "default",
    ]);
    expect(result.parsed.profiles.map((profile) => profile.order)).toEqual([
      0, 1,
    ]);
  });

  it("gives the second provider's profile the key of its own id, not the first's", () => {
    expect(namesOf([entry("x", WORK), entry("x", HOME)])).toEqual([
      "x",
      "x@" + HOME,
    ]);
  });

  it("qualifies a provider profile whose qualified name is also taken", () => {
    expect(
      namesOf([
        entry("x", undefined),
        entry("x@" + WORK, undefined),
        entry("x", WORK),
      ]),
    ).toEqual(["x", "x@" + WORK, "x@" + WORK + "@" + WORK]);
  });
});

describe("Shared names and duplicates inside one provider space", () => {
  it("reserves shared names before provider names, even when a shared entry comes later", () => {
    expect(namesOf([entry("x", WORK), entry("x", "manual")])).toEqual([
      "x@" + WORK,
      "x",
    ]);
  });

  it("drops a second profile of the same name inside one provider space", () => {
    const result = resolve(
      entry("x", WORK, { role_arn: "arn:aws:iam::333333333333:role/A" }),
      entry("x", WORK, { role_arn: "arn:aws:iam::444444444444:role/B" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.profiles.map((profile) => profile.name)).toEqual([
      "x",
    ]);
    expect(result.parsed.profiles[0]?.values.role_arn).toBe(
      "arn:aws:iam::333333333333:role/A",
    );
  });

  it("keeps the original input order for kept entries and their order", () => {
    expect(
      namesOf([
        entry("a", WORK),
        entry("b", undefined),
        entry("c", WORK),
        entry("b", WORK),
      ]),
    ).toEqual(["a", "b", "c", "b@" + WORK]);
  });
});

describe("Dropped entries that cannot be emitted as a section header", () => {
  it("drops a qualified key that would contain ]", () => {
    const result = resolve(
      entry("default", undefined),
      entry("default", "s3]x"),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.profiles.map((profile) => profile.name)).toEqual([
      "default",
    ]);
    expect(result.ini).not.toContain("default@s3]x");
  });

  it("drops a qualified key longer than the name limit", () => {
    const long = "n".repeat(505);
    expect(namesOf([entry(long, undefined), entry(long, WORK)])).toEqual([
      long,
    ]);
  });
});

describe("source_profile rewrite to the key in the same space", () => {
  it("points a same-space reference at the qualified key", () => {
    const result = resolve(
      entry("default", undefined, { sso_account_id: "111111111111" }),
      entry("default", WORK, { sso_account_id: "222222222222" }),
      entry("Org-Sandbox-Admin", WORK, {
        role_arn: "arn:aws:iam::333333333333:role/OrgAdmin",
        source_profile: "default",
      }),
      entry("Org-Dev-ReadOnly", WORK, {
        role_arn: "arn:aws:iam::444444444444:role/OrgReadOnly",
        source_profile: "profile default",
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const byName = new Map(
      result.parsed.profiles.map((profile) => [profile.name, profile]),
    );
    expect(byName.get("Org-Sandbox-Admin")?.values.source_profile).toBe(
      "default@" + WORK,
    );
    expect(byName.get("Org-Dev-ReadOnly")?.values.source_profile).toBe(
      "default@" + WORK,
    );
  });

  it("leaves a reference to another space or to a shared profile as written", () => {
    const result = resolve(
      entry("default", undefined, { sso_account_id: "111111111111" }),
      entry("default", WORK, { sso_account_id: "222222222222" }),
      entry("Other", HOME, { source_profile: "default" }),
      entry("Shared", undefined, { source_profile: "default" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const byName = new Map(
      result.parsed.profiles.map((profile) => [profile.name, profile]),
    );
    expect(byName.get("Other")?.values.source_profile).toBe("default");
    expect(byName.get("Shared")?.values.source_profile).toBe("default");
  });

  it("does not rewrite when the same-space target kept its plain name", () => {
    const result = resolve(
      entry("base", WORK, { sso_account_id: "222222222222" }),
      entry("a", WORK, { source_profile: "base" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.parsed.profiles[1]?.values.source_profile).toBe("base");
  });

  it("produces an INI whose section names match the result names", () => {
    const result = resolve(
      entry("default", undefined),
      entry("default", WORK),
      entry("x", WORK, { source_profile: "default" }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      parseIni(result.ini, "tolerant").profiles.map((profile) => profile.name),
    ).toEqual(result.parsed.profiles.map((profile) => profile.name));
  });
});
