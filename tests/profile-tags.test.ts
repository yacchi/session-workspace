import { describe, expect, it } from "vitest";

import {
  MAX_PROFILE_TAGS,
  resolveConfiguration,
} from "../src/domain/configuration";
import { buildEffectiveConfiguration } from "../src/domain/effective-configuration";
import { parseIni } from "../src/domain/ini";
import { validateActiveConfiguration } from "../src/shared/messages";

const resolveTags = (tags: string) =>
  resolveConfiguration(
    parseIni(
      `[base]\naws_account_id = 111111111111\nrole_name = Base\n\n[target]\nsource_profile = base\nrole_arn = arn:aws:iam::222222222222:role/Admin\nsws_tags = ${tags}\n`,
    ),
  ).profilesByName.target;

const tagWarnings = (profile: ReturnType<typeof resolveTags>) =>
  profile.diagnostics.filter((item) => item.code === "INVALID_TAG");

describe("sws_tags", () => {
  it("normalizes each element and keeps the written order without repeats", () => {
    const profile = resolveTags(" Customer-Config , admin,ADMIN, ops.team ");

    expect(profile.tags).toEqual(["customer-config", "admin", "ops.team"]);
    expect(tagWarnings(profile)).toEqual([]);
  });

  it("skips empty elements without a warning", () => {
    const profile = resolveTags("a,, b ,  ,");

    expect(profile.tags).toEqual(["a", "b"]);
    expect(tagWarnings(profile)).toEqual([]);
  });

  it("drops only the bad element, warns, and leaves the profile usable", () => {
    const profile = resolveTags(
      `good, -bad, has space, ${"x".repeat(33)}, ok_2`,
    );

    expect(profile.tags).toEqual(["good", "ok_2"]);
    const warnings = tagWarnings(profile);
    expect(warnings).toHaveLength(3);
    expect(warnings.every((item) => item.severity === "warning")).toBe(true);
    expect(warnings.every((item) => item.key === "sws_tags")).toBe(true);
    expect(profile.usable).toBe(true);
  });

  it("keeps the first sixteen distinct tags and warns about the rest", () => {
    const written = Array.from({ length: 20 }, (_, index) => `t${index}`);
    const profile = resolveTags(["t0", ...written].join(","));

    expect(profile.tags).toEqual(written.slice(0, MAX_PROFILE_TAGS));
    expect(tagWarnings(profile)).toHaveLength(1);
    expect(profile.usable).toBe(true);
  });

  it("keeps a configuration with many long invalid tags and a long missing source storable", () => {
    const invalid = [
      "x".repeat(5000),
      ...Array.from({ length: 149 }, (_, index) => `-bad${index}`),
    ];
    const rawIni = [
      "[base]\naws_account_id = 111111111111\nrole_name = Base",
      `[target]\nsource_profile = base\nrole_arn = arn:aws:iam::222222222222:role/Admin\nsws_tags = ${invalid.join(",")}`,
      `[orphan]\nsource_profile = ${"p".repeat(600)}\nrole_arn = arn:aws:iam::333333333333:role/Admin`,
    ].join("\n\n");
    const graph = resolveConfiguration(parseIni(rawIni, "tolerant"));
    const stored = {
      schemaVersion: 1,
      rawIni,
      revision: 1,
      graph,
      diagnostics: graph.diagnostics,
    };

    expect(validateActiveConfiguration(stored)).toBe(true);
    const warnings = tagWarnings(graph.profilesByName.target);
    expect(warnings).toHaveLength(4);
    expect(warnings[0].message).toContain(`"${"x".repeat(39)}…"`);
    expect(warnings[3].message).toContain("147 more");
    expect(graph.profilesByName.target.tags).toEqual([]);
  });

  it("is empty when the key is absent, and reaches the effective table", () => {
    const graph = resolveConfiguration(
      parseIni(
        `[base]\naws_account_id = 111111111111\nrole_name = Base\n\n[plain]\nsource_profile = base\nrole_arn = arn:aws:iam::222222222222:role/Admin\n\n[tagged]\nsource_profile = base\nrole_arn = arn:aws:iam::333333333333:role/Admin\nsws_tags = customer-config\n`,
      ),
    );

    expect(graph.profilesByName.plain.tags).toEqual([]);
    const rows = buildEffectiveConfiguration({ graph }).profiles;
    expect(rows.find((row) => row.profileName === "tagged")?.tags).toEqual([
      "customer-config",
    ]);
  });
});
