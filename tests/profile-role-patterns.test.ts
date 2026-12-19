import { describe, expect, it } from "vitest";

import { parseIni } from "../src/domain/ini";
import { resolveProfileRolePatterns } from "../src/domain/profile-role-patterns";

const ini = (extra: string[]): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    "",
    "[profile base]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    ...extra,
    "",
    "[profile child]",
    "role_arn = arn:aws:iam::210987654322:role/ExampleRole",
    "source_profile = base",
    "",
  ].join("\n");

const valuesOf = (text: string, name: string) =>
  parseIni(text, "tolerant").profiles.find((profile) => profile.name === name)
    ?.values;

describe("sws_sso_role_name on a root profile", () => {
  it("becomes sso_role_name when the first pattern matches one assigned set", async () => {
    const calls: string[] = [];
    const result = await resolveProfileRolePatterns(
      ini(["sws_sso_role_name = User*, ExampleGroup"]),
      async (session, account) => {
        calls.push(`${session}|${account}`);
        return ["UserExample", "ExampleGroup"];
      },
    );

    expect(result.diagnostics).toEqual([]);
    const values = valuesOf(result.text, "base");
    expect(values?.sso_role_name).toBe("UserExample");
    expect(values?.sws_sso_role_name).toBeUndefined();
    expect(calls).toEqual(["corp|210987654321"]);
  });

  it("falls to the next pattern when the first matches nothing", async () => {
    const result = await resolveProfileRolePatterns(
      ini(["sws_sso_role_name = User*, ExampleGroup"]),
      async () => ["ExampleGroup"],
    );

    expect(valuesOf(result.text, "base")?.sso_role_name).toBe("ExampleGroup");
  });

  it("leaves the profile without a role and lists the candidates when nothing matches", async () => {
    const result = await resolveProfileRolePatterns(
      ini(["sws_sso_role_name = User*"]),
      async () => ["Alpha", "Beta"],
    );

    expect(valuesOf(result.text, "base")?.sso_role_name).toBeUndefined();
    expect(result.diagnostics).toHaveLength(1);
    expect(result.diagnostics[0]?.profile).toBe("base");
    expect(result.diagnostics[0]?.message).toContain("Alpha, Beta");
  });

  it("does not fall through when the first matching pattern is ambiguous", async () => {
    const result = await resolveProfileRolePatterns(
      ini(["sws_sso_role_name = User*, ExampleGroup"]),
      async () => ["UserA", "UserB", "ExampleGroup"],
    );

    expect(valuesOf(result.text, "base")?.sso_role_name).toBeUndefined();
    expect(result.diagnostics[0]?.message).toContain("UserA, UserB");
  });

  it("refuses a profile that sets both sso_role_name and the patterns", async () => {
    const result = await resolveProfileRolePatterns(
      ini(["sso_role_name = ExampleSet", "sws_sso_role_name = User*"]),
      async () => ["UserExample"],
    );

    expect(valuesOf(result.text, "base")?.sso_role_name).toBeUndefined();
    expect(result.diagnostics).toHaveLength(1);
  });

  it("warns and leaves the profile without a role when the assignments cannot be listed", async () => {
    const result = await resolveProfileRolePatterns(
      ini(["sws_sso_role_name = User*"]),
      async () => null,
    );

    expect(valuesOf(result.text, "base")?.sso_role_name).toBeUndefined();
    expect(result.diagnostics[0]?.severity).toBe("warning");
  });

  it("returns a text without the key untouched", async () => {
    const raw = ini(["sso_role_name = ExampleSet"]);
    const result = await resolveProfileRolePatterns(raw, async () => {
      throw new Error("unused");
    });

    expect(result).toEqual({ text: raw, diagnostics: [] });
  });
});
