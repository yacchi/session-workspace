import { describe, expect, it } from "vitest";

import {
  resolveConfiguration,
  roleOfValues,
} from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";

const LOGIN =
  "arn:aws:sts::111111111111:assumed-role/AccountFullAccessRole/someone";

const ROOT = [
  "[profile Sample-Project]",
  "aws_account_id = 210987654321",
  "role_name = AccountFullAccessRole",
  "aws_account_name = Sample Project",
  "sws_source = projects",
  "",
].join("\n");

const DEPLOY_OF_ROOT = [
  "[profile deploy]",
  "role_arn = arn:aws:iam::222222222222:role/Deploy",
  "source_profile = Sample-Project",
  "",
].join("\n");

const graph = (text: string) =>
  resolveConfiguration(parseIni(text, "tolerant"));

const listed = (text: string): string[] => graph(text).entryProfileNames;

describe("A project root", () => {
  it("is offered with nothing naming it, and resolves with no target role", () => {
    const g = graph(ROOT);

    expect(g.entryProfileNames).toEqual(["Sample-Project"]);
    expect(g.profilesByName["Sample-Project"]).toMatchObject({
      usable: true,
      targetRoleName: null,
      accountRef: "210987654321",
      roleName: "AccountFullAccessRole",
      identityCenter: false,
      identityCenterBase: null,
      arwSource: "projects",
      sourceIdentityMatcher: {
        accountRef: "210987654321",
        roleName: "AccountFullAccessRole",
      },
    });
    expect(g.profilesByName["Sample-Project"].diagnostics).toEqual([]);
  });

  it("chains the profiles built from it", () => {
    const g = graph(ROOT + DEPLOY_OF_ROOT);

    expect(g.entryProfileNames).toEqual(["Sample-Project", "deploy"]);
    expect(g.profilesByName.deploy.usable).toBe(true);
    expect(g.profilesByName.deploy.sourceIdentityMatcher).toEqual({
      accountRef: "210987654321",
      roleName: "AccountFullAccessRole",
    });
  });

  it("compares sws_source after trimming", () => {
    const parsed = parseIni(ROOT, "tolerant");
    const g = resolveConfiguration({
      ...parsed,
      profiles: parsed.profiles.map((p) => ({
        ...p,
        values: { ...p.values, sws_source: "  projects  " },
      })),
    });

    expect(g.entryProfileNames).toEqual(["Sample-Project"]);
    expect(g.profilesByName["Sample-Project"]).toMatchObject({
      usable: true,
      targetRoleName: null,
    });
  });

  it("is not made from a hand-written base that another profile names", () => {
    const deployOfBase = DEPLOY_OF_ROOT.replace("Sample-Project", "base");

    for (const source of [
      "[profile base]\naws_account_id = 111111111111\nrole_name = AccountFullAccessRole\n",
      "[profile base]\naws_account_id = 111111111111\nrole_name = AccountFullAccessRole\nsws_source = other\n",
    ]) {
      const g = graph(source + "\n" + deployOfBase);

      expect(g.entryProfileNames).toEqual(["deploy"]);
      expect(g.profilesByName.base).toMatchObject({
        usable: false,
        targetRoleName: null,
      });
      expect(g.profilesByName.base.diagnostics).not.toContainEqual(
        expect.objectContaining({ code: "PROFILE_UNUSABLE" }),
      );
      expect(g.profilesByName.deploy.usable).toBe(true);
    }
  });

  it("keeps its target role when it names target_role_name", () => {
    const g = graph(
      [
        "[profile Sample-Project]",
        "aws_account_id = 210987654321",
        "role_name = AccountFullAccessRole",
        "target_role_name = Admin",
        "sws_source = projects",
        "",
        DEPLOY_OF_ROOT,
      ].join("\n"),
    );

    expect(g.profilesByName["Sample-Project"]).toMatchObject({
      usable: true,
      targetRoleName: "Admin",
    });
  });

  it("is left out, with the profiles chained from it, when its alias is invalid", () => {
    const g = graph(
      [
        "[profile Sample-Project]",
        "aws_account_id = 210987654321",
        "role_name = AccountFullAccessRole",
        "aws_account_alias = -bad",
        "sws_source = projects",
        "",
        DEPLOY_OF_ROOT,
      ].join("\n"),
    );

    expect(g.entryProfileNames).toEqual([]);
    expect(g.profilesByName["Sample-Project"].usable).toBe(false);
    expect(g.profilesByName["Sample-Project"].diagnostics).toContainEqual(
      expect.objectContaining({
        code: "INVALID_VALUE",
        key: "aws_account_alias",
        profile: "Sample-Project",
      }),
    );
  });

  it("is not offered when it names no role", () => {
    const names = listed(
      [
        "[profile base]",
        "aws_account_id = 111111111111",
        "sws_source = projects",
        "",
        "[profile deploy]",
        "role_arn = arn:aws:iam::222222222222:role/Deploy",
        "source_profile = base",
        "",
      ].join("\n"),
    );

    expect(names).toEqual(["deploy"]);
  });
});

describe("An accepted login_session", () => {
  it("is offered without any profile naming it", () => {
    const g = graph(
      [
        "[profile me]",
        `login_session = ${LOGIN}`,
        "region = us-east-1",
        "",
        "[profile hop]",
        "role_arn = arn:aws:iam::222222222222:role/Deploy",
        "source_profile = me",
        "",
      ].join("\n"),
    );

    expect(g.entryProfileNames).toEqual(["me", "hop"]);
    expect(g.profilesByName.me).toMatchObject({
      usable: true,
      targetRoleName: null,
      accountRef: "111111111111",
      roleName: "AccountFullAccessRole",
    });
    expect(g.profilesByName.hop.sourceIdentityMatcher).toEqual({
      accountRef: "111111111111",
      roleName: "AccountFullAccessRole",
    });
  });

  it("is not accepted when a blocking key is present, even empty", () => {
    expect(roleOfValues({ login_session: LOGIN, role_name: "" })).toBeNull();
    expect(roleOfValues({ login_session: LOGIN, sso_session: "" })).toBeNull();
  });

  it("is ignored when it is an IAM user ARN or another partition", () => {
    const plain = graph(["[profile me]", "region = us-east-1", ""].join("\n"))
      .profilesByName.me;

    for (const arn of [
      "arn:aws:iam::111111111111:user/someone",
      "arn:aws-cn:sts::111111111111:assumed-role/AccountFullAccessRole/s",
    ]) {
      const g = graph(
        [
          "[profile me]",
          `login_session = ${arn}`,
          "region = us-east-1",
          "",
        ].join("\n"),
      );

      expect(roleOfValues({ login_session: arn })).toBeNull();
      expect(g.profilesByName.me.usable).toBe(plain.usable);
      expect(g.profilesByName.me.diagnostics).toEqual(plain.diagnostics);
    }
  });
});
