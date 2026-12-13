import { describe, expect, it } from "vitest";

import { profilesFromSources } from "../src/sandbox/script-stages";
import { executeScriptRequest } from "../src/sandbox/script-runtime";

const IDC_INSTANCE = "arn:aws:sso:::instance/ssoins-example000000000";

const project = (
  accountId: string,
  accountName: string,
  roleArn = `arn:aws:iam::${accountId}:role/managed/AccountFullAccessRole`,
) => ({
  accountId,
  accountName,
  roleArn,
  idcInstanceArn: IDC_INSTANCE,
});

const projectSource = (projects: ReturnType<typeof project>[]) => ({
  providerId: "projects",
  providerName: "AWS projects",
  revision: "r1",
  kind: "project" as const,
  projects,
});

const identityCenterSource = (accountName: string, roles: string[]) => ({
  providerId: "ic",
  providerName: "ic",
  revision: "r1",
  kind: "identity-center" as const,
  identity: {
    startUrl: "https://example.awsapps.com/start",
    region: "us-east-1",
  },
  assignments: [
    {
      accountId: "210987654321",
      accountName,
      emailAddress: "",
      roles,
    },
  ],
});

describe("profiles built from the AWS projects listing", () => {
  it("names a profile after the project and writes the account, role and name", () => {
    const profiles = profilesFromSources([
      projectSource([project("210987654321", "Sample Project")]),
    ]);

    expect(profiles).toEqual([
      {
        name: "Sample-Project",
        values: {
          aws_account_id: "210987654321",
          role_name: "AccountFullAccessRole",
          aws_account_name: "Sample Project",
        },
        source: "projects",
      },
    ]);
  });

  it("keeps the Identity Center name rule for its own profiles", () => {
    const profiles = profilesFromSources([
      identityCenterSource("Prod Account (JP)", ["Admin"]),
    ]);

    expect(profiles.map((profile) => profile.name)).toEqual([
      "Prod-Account-JP--Admin",
    ]);
  });

  it("omits aws_account_name when the project has no name, and names it by account id", () => {
    const profiles = profilesFromSources([
      projectSource([
        project(
          "111111111111",
          "",
          "arn:aws:iam::111111111111:role/AccountFullAccessRole",
        ),
      ]),
    ]);

    expect(profiles).toEqual([
      {
        name: "111111111111",
        values: {
          aws_account_id: "111111111111",
          role_name: "AccountFullAccessRole",
        },
        source: "projects",
      },
    ]);
    expect(profiles[0].values).not.toHaveProperty("aws_account_name");
  });

  it("falls back to the account id when the name has no ASCII letter or digit", () => {
    const profiles = profilesFromSources([
      projectSource([project("222222222222", "日本語")]),
    ]);

    expect(profiles[0].name).toBe("222222222222");
    expect(profiles[0].values.aws_account_name).toBe("日本語");
  });

  it("falls back to the account id for a reserved INI name", () => {
    const profiles = profilesFromSources([
      projectSource([
        project("123456789012", "prototype"),
        project("210987654321", "constructor"),
      ]),
    ]);

    expect(profiles.map((profile) => profile.name)).toEqual([
      "123456789012",
      "210987654321",
    ]);
    expect(profiles[0].values.aws_account_name).toBe("prototype");
  });

  it("skips projects whose role is not an aws role ARN and keeps the order of the rest", () => {
    const profiles = profilesFromSources([
      projectSource([
        project("111111111111", "First Project"),
        project(
          "210987654321",
          "Second Project",
          "arn:aws-cn:iam::210987654321:role/X",
        ),
        project(
          "210987654321",
          "Second Project",
          "arn:aws:sts::210987654321:assumed-role/X/s",
        ),
        project("210987654321", "Second Project", "not-an-arn"),
        project("222222222222", "Third Project"),
      ]),
    ]);

    expect(profiles.map((profile) => profile.name)).toEqual([
      "First-Project",
      "Third-Project",
    ]);
  });

  it("hands the script a frozen copy of each project through executeScriptRequest", async () => {
    const result = await executeScriptRequest({
      protocolVersion: 1,
      nonce: "project-profiles-test",
      type: "RUN_SCRIPT",
      payload: {
        functionSource: `const pipeline = [
          (profiles, context) => [
            ...profiles,
            {
              name: "frozen-" + String(
                Object.isFrozen(context.sources[0]) &&
                Object.isFrozen(context.sources[0].projects) &&
                Object.isFrozen(context.sources[0].projects[0])
              ),
              values: {},
            },
          ],
        ];`,
        sources: [projectSource([project("210987654321", "Sample Project")])],
        previousIni: "",
      },
    });

    const output =
      (result.payload as { kind: string; output?: string }).output ?? "";
    expect(output).toContain("[profile Sample-Project]");
    expect(output).toContain("aws_account_id = 210987654321");
    expect(output).toContain("role_name = AccountFullAccessRole");
    expect(output).toContain("aws_account_name = Sample Project");
    expect(output).toContain("sws_source = projects");
    expect(output).toContain("[profile frozen-true]");
  });
});
