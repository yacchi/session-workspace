import { describe, expect, it } from "vitest";
import {
  MAX_SCRIPT_INPUT_BYTES,
  isScriptAccountName,
  scriptSourceKey,
  scriptSourceProfiles,
  scriptSourcesBytes,
  utf8Size,
  validateScriptProject,
  validateScriptSource,
  validateScriptSources,
  type ScriptProjectSource,
} from "../src/domain/script";

const project = {
  accountId: "210987654321",
  accountName: "Sample Project",
  roleArn: "arn:aws:iam::210987654321:role/managed/AccountFullAccessRole",
  idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
};
const projectSource: ScriptProjectSource = {
  kind: "project",
  providerId: "projects",
  providerName: "Projects",
  revision: null,
  projects: [
    project,
    { ...project, accountId: "111111111111", accountName: "Second Project" },
  ],
};

describe("project account name rule", () => {
  it("accepts the empty name and names up to the byte limit", () => {
    for (const name of [
      "",
      "Sample Project",
      "a".repeat(256),
      "あ".repeat(85),
      "😀".repeat(64),
    ]) {
      expect(isScriptAccountName(name)).toBe(true);
    }
  });

  it("rejects untrimmed, control, lone-surrogate and over-limit names", () => {
    for (const name of [
      " Sample Project",
      "Sample Project ",
      "Sample\tProject",
      "Sample\u007fProject",
      "a".repeat(257),
      "あ".repeat(86),
      "\ud800",
      null,
      1,
    ]) {
      expect(isScriptAccountName(name)).toBe(false);
    }
  });
});

describe("validateScriptProject", () => {
  it("accepts a nameless project and rejects extra or missing keys", () => {
    expect(validateScriptProject(project)).toBe(true);
    expect(validateScriptProject({ ...project, accountName: "" })).toBe(true);
    expect(validateScriptProject({ ...project, extra: "x" })).toBe(false);
    expect(
      validateScriptProject({
        accountId: project.accountId,
        accountName: project.accountName,
        roleArn: project.roleArn,
      }),
    ).toBe(false);
  });

  it("rejects malformed fields", () => {
    expect(
      validateScriptProject({ ...project, accountId: "21098765432" }),
    ).toBe(false);
    expect(
      validateScriptProject({
        ...project,
        accountName: " Sample Project",
      }),
    ).toBe(false);
    expect(
      validateScriptProject({ ...project, roleArn: "a".repeat(513) }),
    ).toBe(false);
    expect(validateScriptProject(null)).toBe(false);
  });
});

describe("project source", () => {
  it("is valid with its own keys only", () => {
    expect(validateScriptSource(projectSource)).toBe(true);
    expect(validateScriptSource({ ...projectSource, projects: [] })).toBe(true);
    expect(validateScriptSource({ ...projectSource, text: "" })).toBe(false);
    expect(validateScriptSource({ ...projectSource, profiles: null })).toBe(
      false,
    );
    expect(validateScriptSource({ ...projectSource, identity: {} })).toBe(
      false,
    );
    expect(
      validateScriptSource({
        kind: "project",
        providerId: "projects",
        providerName: "Projects",
        revision: null,
      }),
    ).toBe(false);
    expect(validateScriptSource({ ...projectSource, projects: {} })).toBe(
      false,
    );
    expect(
      validateScriptSource({
        ...projectSource,
        projects: [{ ...project, extra: "x" }],
      }),
    ).toBe(false);
  });

  it("keys on an empty identity and has no profiles", () => {
    expect(scriptSourceKey(projectSource)).toBe(
      JSON.stringify(["projects", "project", "[]"]),
    );
    expect(scriptSourceProfiles(projectSource)).toBeNull();
  });

  it("counts its bytes from the projects list", () => {
    expect(scriptSourcesBytes([projectSource])).toBe(
      utf8Size(JSON.stringify(projectSource.projects)),
    );
  });

  it("is bounded by the aggregate input limit", () => {
    expect(validateScriptSources([projectSource])).toBe(true);
    const huge: ScriptProjectSource = {
      ...projectSource,
      projects: Array.from({ length: 4000 }, (_, index) => ({
        accountId: String(100000000000 + index),
        accountName: "Sample Project",
        roleArn: "a".repeat(500),
        idcInstanceArn: "a".repeat(500),
      })),
    };
    expect(scriptSourcesBytes([huge])).toBeGreaterThan(MAX_SCRIPT_INPUT_BYTES);
    expect(validateScriptSources([huge])).toBe(false);
  });
});
