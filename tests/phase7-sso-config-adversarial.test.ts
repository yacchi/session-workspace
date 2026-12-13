import { describe, expect, it } from "vitest";
import { parseIni } from "../src/domain/ini";
import {
  hasUsableSwitchableProfile,
  resolveConfiguration,
  resolveIni,
} from "../src/domain/configuration";

describe("AWS CLI SSO config adversarial checks", () => {
  it("a profile literally named 'sso-session foo' via [profile sso-session foo] is still a profile", () => {
    const parsed = parseIni(
      [
        "[profile sso-session foo]",
        "aws_account_id = 111111111111",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = sso-session foo",
      ].join("\n"),
    );
    // The literal profile header text is "sso-session foo" but it was opened
    // with the `profile` keyword, so it must be parsed as a profile, not
    // classified as an [sso-session ...] namespaced section.
    expect(parsed.sections).toEqual([]);
    expect(parsed.profiles.map((p) => p.name)).toContain("sso-session foo");
    const graph = resolveConfiguration(parsed);
    expect(graph.profilesByName["sso-session foo"]).toBeDefined();
    expect(graph.profilesByName.target.usable).toBe(true);
  });

  it("[sso-session x] and [profile x] coexist without collision", () => {
    const parsed = parseIni(
      [
        "[sso-session shared]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = ap-northeast-1",
        "",
        "[profile shared]",
        "sso_session = shared",
        "sso_account_id = 111111111111",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = shared",
      ].join("\n"),
    );
    expect(parsed.sections.map((s) => s.name)).toEqual(["shared"]);
    expect(parsed.profiles.map((p) => p.name)).toEqual(["shared", "target"]);
    const graph = resolveConfiguration(parsed);
    expect(graph.profilesByName.shared).toBeDefined();
    expect(graph.profilesByName.shared.accountRef).toBe("111111111111");
    expect(graph.profilesByName.target.usable).toBe(true);
    expect(
      graph.diagnostics.some((d) => d.code === "PROFILE_REFERENCE_MISSING"),
    ).toBe(false);
  });

  it.each([
    ["11 digits", "12345678901"],
    ["13 digits", "1234567890123"],
  ])(
    "does not report a non-12-digit numeric sso_account_id as INVALID_VALUE (shared account-token validator, matches aws_account_id)",
    (_label, value) => {
      // accountToken() is the single shared validator for aws_account_id,
      // aws_account_alias and sso_account_id: any 12-digit string OR any
      // alphanumeric-led token (including non-12-digit numeric strings) is
      // accepted as an opaque account token/alias by design. sso_account_id
      // must not diagnose more strictly than aws_account_id does for the
      // same raw value.
      const graph = resolveIni(
        [
          "[profile base]",
          `sso_account_id = ${value}`,
          "",
          "[profile target]",
          "role_arn = arn:aws:iam::222222222222:role/Target",
          "source_profile = base",
        ].join("\n"),
      );
      expect(graph.diagnostics.some((d) => d.key === "sso_account_id")).toBe(
        false,
      );
      expect(graph.profilesByName.base.accountRef).toBe(value);
      expect(graph.profilesByName.target.usable).toBe(true);
    },
  );

  it("rejects a non-digit, non-alias sso_account_id containing illegal characters", () => {
    const graph = resolveIni(
      [
        "[profile base]",
        "sso_account_id = not a valid token",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = base",
      ].join("\n"),
    );
    expect(graph.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "INVALID_VALUE",
        profile: "base",
        key: "sso_account_id",
      }),
    );
    expect(graph.profilesByName.target.usable).toBe(false);
  });

  it("a non-base profile with only sso_account_id and no target role stays unusable", () => {
    // "leaf" is never referenced by anyone as a source_profile, so it is not
    // classified as a base; sso_account_id alone gives it an identity but it
    // still has no role_arn / target_role_name, so it cannot be switched to.
    const graph = resolveIni(
      ["[profile leaf]", "sso_account_id = 111111111111"].join("\n"),
    );
    expect(graph.profilesByName.leaf.usable).toBe(false);
    expect(hasUsableSwitchableProfile(graph)).toBe(false);
  });

  it("merges duplicate [sso-session x] sections into the first and reports the duplicate", () => {
    // A second [sso-session dup] is a defect, but it is a defect in one header:
    // the connection it describes and the profile that points at it both
    // survive, and the reader is told which line was folded in.
    const parsed = parseIni(
      [
        "[sso-session dup]",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[sso-session dup]",
        "sso_region = ap-northeast-1",
        "",
        "[profile base]",
        "sso_session = dup",
        "sso_account_id = 111111111111",
      ].join("\n"),
    );
    expect(parsed.sections.map((s) => s.name)).toEqual(["dup"]);
    expect(parsed.sections[0].values).toEqual({
      sso_start_url: "https://example.awsapps.com/start",
      sso_region: "ap-northeast-1",
    });
    expect(parsed.profiles.map((p) => p.name)).toEqual(["base"]);
    expect(parsed.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "dup",
        message: "Duplicate section merged into the first occurrence.",
        line: 4,
      },
    ]);
  });

  it("merges duplicate [profile x] sections and reports them, even when a same-named sso-session exists", () => {
    // The sso-session of the same name is NOT the duplicate — the two are keyed
    // apart — so it must stay a section of its own while the repeated profile
    // header merges and is reported.
    const parsed = parseIni(
      [
        "[sso-session dup]",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[profile dup]",
        "sso_account_id = 111111111111",
        "",
        "[profile dup]",
        "aws_account_id = 222222222222",
      ].join("\n"),
    );
    expect(parsed.sections.map((s) => s.name)).toEqual(["dup"]);
    expect(parsed.profiles.map((p) => p.name)).toEqual(["dup"]);
    expect(parsed.profiles[0].values).toEqual({
      sso_account_id: "111111111111",
      aws_account_id: "222222222222",
    });
    expect(parsed.diagnostics).toEqual([
      {
        severity: "error",
        code: "CONFIG_PARSE_RECOVERED",
        profile: "dup",
        message: "Duplicate section merged into the first occurrence.",
        line: 7,
      },
    ]);
  });
});
