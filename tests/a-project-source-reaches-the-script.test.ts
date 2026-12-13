import { describe, expect, it } from "vitest";

import { sourceFor } from "../src/application/cached-source-script";
import type { ConnectedRole } from "../src/domain/project-entry";
import {
  projectListingOf,
  projectListingText,
} from "../src/domain/project-listing";
import { validateScriptSources } from "../src/domain/script";

const IDC_INSTANCE = "arn:aws:sso:::instance/ssoins-example000000000";

const roleOf = (accountId: string, accountName: string): ConnectedRole => ({
  accountId,
  accountName,
  roleArn: `arn:aws:iam::${accountId}:role/managed/AccountFullAccessRole`,
  idcInstanceArn: IDC_INSTANCE,
  isProject: true,
});

const roles: ConnectedRole[] = [
  roleOf("111111111111", "あ".repeat(100)),
  roleOf("222222222222", "  Sample Project  "),
  roleOf("333333333333", "Bad\tName"),
  roleOf("444444444444", "Second Project"),
];

const sourceOf = (text: string) =>
  sourceFor({
    providerId: "projects",
    sourceIdentity: { kind: "project", providerName: "Projects" },
    revision: "r1",
    text,
  });

describe("a project source reaches the script", () => {
  it("passes the validator with copied projects and the names checked", () => {
    const listing = projectListingOf(roles);
    const source = sourceOf(projectListingText(listing));

    expect(validateScriptSources([source])).toBe(true);
    expect(source.kind).toBe("project");
    if (source.kind !== "project") return;

    expect(source.projects).toHaveLength(4);
    expect(source.projects.map((project) => project.accountName)).toEqual([
      "",
      "Sample Project",
      "",
      "Second Project",
    ]);
    expect(Object.keys(source)).not.toContain("text");
    expect(Object.keys(source)).not.toContain("profiles");
    expect(Object.keys(source)).not.toContain("identity");
    expect(Object.keys(source.projects[0])).toEqual([
      "accountId",
      "accountName",
      "roleArn",
      "idcInstanceArn",
    ]);
    expect(source.projects[0]).not.toBe(listing.projects[0]);
  });

  it("gives no projects for unparsable or invalid stored text", () => {
    const invalidProjectKey = JSON.stringify({
      schemaVersion: 1,
      kind: "project-listing",
      projects: [
        { ...projectListingOf([roles[0]]).projects[0], isProject: true },
      ],
    });

    for (const text of ["not json", '{"schemaVersion":2}', invalidProjectKey]) {
      const source = sourceOf(text);
      expect(source.kind).toBe("project");
      if (source.kind !== "project") continue;
      expect(source.projects).toEqual([]);
    }
  });
});
