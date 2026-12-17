import { describe, expect, it } from "vitest";

import { resolveIni, roleOfValues } from "../src/domain/configuration";
import { DEFAULT_SCRIPT_SOURCE } from "../src/domain/default-script";
import { executeScriptRequest } from "../src/sandbox/script-runtime";
import { readSourceProfiles } from "../src/domain/script";

const ARN = "arn:aws:iam::111111111111:role/ArnRole";

describe("Which account and role a profile targets", () => {
  it("prefers role_arn over the split fields", () => {
    expect(
      roleOfValues({
        role_arn: ARN,
        aws_account_id: "222222222222",
        role_name: "SplitRole",
      }),
    ).toEqual({ accountRef: "111111111111", roleName: "ArnRole" });
  });

  it("prefers the split fields over the sso fields", () => {
    expect(
      roleOfValues({
        aws_account_id: "222222222222",
        role_name: "SplitRole",
        sso_account_id: "333333333333",
        sso_role_name: "SsoRole",
      }),
    ).toEqual({ accountRef: "222222222222", roleName: "SplitRole" });
  });

  it("reads the sso fields only when both are present", () => {
    expect(
      roleOfValues({ sso_account_id: "333333333333", sso_role_name: "R" }),
    ).toEqual({ accountRef: "333333333333", roleName: "R" });
    expect(roleOfValues({ sso_account_id: "333333333333" })).toBeNull();
    expect(roleOfValues({ sso_role_name: "R" })).toBeNull();
  });

  it("names nothing for an invalid ARN or a missing role", () => {
    expect(roleOfValues({ role_arn: "arn:aws:iam::12:role/X" })).toBeNull();
    expect(roleOfValues({ aws_account_id: "222222222222" })).toBeNull();
    expect(roleOfValues({})).toBeNull();
  });

  it("accepts an alias token in aws_account_id, as the resolver does", () => {
    expect(
      roleOfValues({ aws_account_id: "team-alias", role_name: "R" }),
    ).toEqual({ accountRef: "team-alias", roleName: "R" });
  });

  it("agrees with the resolver on what it switches to", () => {
    const text = [
      "[arn]",
      `role_arn = ${ARN}`,
      "[conflict]",
      `role_arn = ${ARN}`,
      "aws_account_id = 222222222222",
      "role_name = SplitRole",
      "[split]",
      "aws_account_id = 222222222222",
      "role_name = SplitRole",
      "[alias]",
      "aws_account_id = team-alias",
      "role_name = R",
      "[sso]",
      "sso_account_id = 333333333333",
      "sso_role_name = SsoRole",
      "[half-sso]",
      "sso_account_id = 333333333333",
      "",
    ].join("\n");
    const graph = resolveIni(text, "tolerant");
    const parsed = readSourceProfiles(text).profiles ?? [];
    expect(parsed).toHaveLength(6);
    for (const profile of parsed) {
      const resolved = graph.profilesByName[profile.name];
      const target = roleOfValues(profile.values);
      expect(
        resolved.accountRef && resolved.roleName ? resolved : null,
      ).toEqual(
        target
          ? expect.objectContaining({
              accountRef: target.accountRef,
              roleName: target.roleName,
            })
          : null,
      );
    }
  });
});

const run = (functionSource: string, text: string) =>
  executeScriptRequest({
    protocolVersion: 1,
    nonce: "role-of-test-nonce",
    type: "RUN_SCRIPT",
    payload: {
      functionSource,
      sources: [
        {
          providerId: "manual",
          providerName: "manual",
          revision: "r1",
          kind: "manual",
          text,
          profiles: readSourceProfiles(text).profiles,
        },
      ],
      previousIni: "",
    },
  });

const outputOf = (result: Awaited<ReturnType<typeof run>>) =>
  (result.payload as { kind: string; output?: string }).output ?? "";

describe("arw.roleOf inside a script", () => {
  it("hands the script the target, frozen", async () => {
    const result = await run(
      `const pipeline = [
        (profiles) => profiles.map((profile) => {
          const target = arw.roleOf(profile);
          let mutated = "no";
          try {
            target.accountRef = "changed";
            mutated = target.accountRef === "changed" ? "yes" : "no";
          } catch (error) {
            mutated = "threw";
          }
          return {
            ...profile,
            values: {
              seen: target.accountRef + "/" + target.roleName,
              frozen: String(Object.isFrozen(target)),
              mutated,
            },
          };
        }),
      ];`,
      `[x]\nrole_arn = ${ARN}\n`,
    );
    const output = outputOf(result);
    expect(output).toContain("seen = 111111111111/ArnRole");
    expect(output).toContain("frozen = true");
    expect(output).not.toContain("mutated = yes");
  });

  it("answers null for a profile with no complete target", async () => {
    const result = await run(
      `const pipeline = [
        (profiles) => profiles.map((profile) => ({
          ...profile,
          values: { none: String(arw.roleOf(profile) === null) },
        })),
      ];`,
      "[x]\nregion = us-east-1\n",
    );
    expect(outputOf(result)).toContain("none = true");
  });
});

describe("The default script reads the target the extension does", () => {
  it("names and tags a profile that only has sso fields", async () => {
    const result = await run(
      DEFAULT_SCRIPT_SOURCE,
      [
        "[default]",
        "sso_account_id = 333333333333",
        "sso_role_name = ReadOnlyAccess",
        "",
      ].join("\n"),
    );
    const output = outputOf(result);
    expect(output).toContain("role_name_display = 333333333333 / default");
    expect(output).toMatch(/^sws_tags = readonly$/m);
    expect(output).not.toContain("color =");
  });

  it("follows role_arn when it disagrees with aws_account_id", async () => {
    const result = await run(
      DEFAULT_SCRIPT_SOURCE,
      [
        "[x]",
        `role_arn = ${ARN}`,
        "aws_account_id = 222222222222",
        "role_name = AdministratorAccess",
        "",
      ].join("\n"),
    );
    const output = outputOf(result);
    expect(output).toContain("role_name_display = 111111111111 / x");
    expect(output).not.toContain("sws_tags");
  });
});
