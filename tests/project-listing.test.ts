import { describe, expect, it } from "vitest";
import {
  projectListingOf,
  projectListingText,
  validateProjectListing,
} from "../src/domain/project-listing";
import type { ConnectedRole } from "../src/domain/project-entry";

const role = (overrides: Partial<ConnectedRole>): ConnectedRole => ({
  accountId: "210987654321",
  accountName: "Sample Project",
  roleArn: "arn:aws:iam::210987654321:role/AccountFullAccessRole",
  idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
  isProject: true,
  ...overrides,
});

describe("projectListingOf", () => {
  it("builds the empty listing text for no roles", () => {
    expect(projectListingText(projectListingOf([]))).toBe(
      '{"schemaVersion":1,"kind":"project-listing","projects":[]}',
    );
  });

  it("keeps only the four script keys, in order", () => {
    const listing = projectListingOf([
      { ...role({}), activeSessionDifferentiator: "x" } as ConnectedRole,
    ]);
    expect(listing.projects).toEqual([
      {
        accountId: "210987654321",
        accountName: "Sample Project",
        roleArn: "arn:aws:iam::210987654321:role/AccountFullAccessRole",
        idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
      },
    ]);
    expect(Object.keys(listing.projects[0])).toEqual([
      "accountId",
      "accountName",
      "roleArn",
      "idcInstanceArn",
    ]);
  });

  it("drops rows that are not exactly isProject true", () => {
    expect(
      projectListingOf([
        role({ isProject: false }),
        role({ isProject: 1 as unknown as boolean }),
      ]).projects,
    ).toEqual([]);
  });

  it("drops rows whose role ARN is not an aws role of the same account", () => {
    expect(
      projectListingOf([
        role({
          roleArn: "arn:aws-cn:iam::210987654321:role/AccountFullAccessRole",
        }),
        role({
          roleArn: "arn:aws:iam::111111111111:role/AccountFullAccessRole",
        }),
        role({
          roleArn:
            "arn:aws:sts::210987654321:assumed-role/AccountFullAccessRole/s",
        }),
        role({
          accountId: "21098765432",
          roleArn: "arn:aws:iam::21098765432:role/X",
        }),
      ]).projects,
    ).toEqual([]);
  });

  it("keeps a project whose name fails the rule with an empty name", () => {
    const names = projectListingOf([
      role({
        roleArn: "arn:aws:iam::210987654321:role/A",
        accountName: "Sample\nProject",
      }),
      role({ roleArn: "arn:aws:iam::210987654321:role/B", accountName: "   " }),
      role({
        roleArn: "arn:aws:iam::210987654321:role/C",
        accountName: "a".repeat(257),
      }),
      role({
        roleArn: "arn:aws:iam::210987654321:role/D",
        accountName: "あ".repeat(86),
      }),
    ]).projects.map((project) => project.accountName);
    expect(names).toEqual(["", "", "", ""]);
  });

  it("trims padded names and leaves names at the byte limit unchanged", () => {
    const names = projectListingOf([
      role({
        roleArn: "arn:aws:iam::210987654321:role/A",
        accountName: "  Sample Project  ",
      }),
      role({
        roleArn: "arn:aws:iam::210987654321:role/B",
        accountName: "a".repeat(256),
      }),
      role({
        roleArn: "arn:aws:iam::210987654321:role/C",
        accountName: "あ".repeat(85),
      }),
    ]).projects.map((project) => project.accountName);
    expect(names).toEqual(["Sample Project", "a".repeat(256), "あ".repeat(85)]);
  });

  it("keeps the first of two entries with the same account and role ARN", () => {
    const listing = projectListingOf([
      role({ accountName: "Sample Project" }),
      role({ accountName: "Second Project" }),
    ]);
    expect(listing.projects.map((project) => project.accountName)).toEqual([
      "Sample Project",
    ]);
  });

  it("sorts by account id, then by role ARN with plain string order", () => {
    const listing = projectListingOf([
      role({
        accountId: "222222222222",
        roleArn: "arn:aws:iam::222222222222:role/X",
      }),
      role({ roleArn: "arn:aws:iam::210987654321:role/alpha" }),
      role({ roleArn: "arn:aws:iam::210987654321:role/Beta" }),
      role({
        accountId: "111111111111",
        roleArn: "arn:aws:iam::111111111111:role/X",
      }),
    ]);
    expect(
      listing.projects.map((project) => [project.accountId, project.roleArn]),
    ).toEqual([
      ["111111111111", "arn:aws:iam::111111111111:role/X"],
      ["210987654321", "arn:aws:iam::210987654321:role/Beta"],
      ["210987654321", "arn:aws:iam::210987654321:role/alpha"],
      ["222222222222", "arn:aws:iam::222222222222:role/X"],
    ]);
  });

  it("gives the same text for any order of the same roles", () => {
    const first = role({ roleArn: "arn:aws:iam::210987654321:role/alpha" });
    const second = role({
      accountId: "111111111111",
      roleArn: "arn:aws:iam::111111111111:role/X",
    });
    expect(projectListingText(projectListingOf([first, second]))).toBe(
      projectListingText(projectListingOf([second, first])),
    );
  });
});

describe("validateProjectListing", () => {
  it("accepts every listing the module builds", () => {
    expect(validateProjectListing(projectListingOf([]))).toBe(true);
    expect(
      validateProjectListing(
        projectListingOf([
          role({}),
          role({
            accountName: "Second Project",
            roleArn: "arn:aws:iam::210987654321:role/B",
          }),
          role({ isProject: false }),
        ]),
      ),
    ).toBe(true);
  });

  it("rejects a listing with an extra key or a wrong envelope", () => {
    const listing = projectListingOf([role({})]);
    expect(validateProjectListing({ ...listing, fetchedAt: 1 })).toBe(false);
    expect(validateProjectListing({ ...listing, schemaVersion: 2 })).toBe(
      false,
    );
    expect(validateProjectListing({ ...listing, kind: "other" })).toBe(false);
    expect(validateProjectListing({ ...listing, projects: {} })).toBe(false);
    expect(
      validateProjectListing({ schemaVersion: 1, kind: "project-listing" }),
    ).toBe(false);
    expect(validateProjectListing([])).toBe(false);
    expect(validateProjectListing(null)).toBe(false);
  });

  it("rejects a listing whose project fails the script check", () => {
    expect(
      validateProjectListing({
        schemaVersion: 1,
        kind: "project-listing",
        projects: [
          {
            accountId: "210987654321",
            accountName: "Sample Project",
            roleArn: "arn:aws:iam::210987654321:role/A",
            idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
            isProject: true,
          },
        ],
      }),
    ).toBe(false);
    expect(
      validateProjectListing({
        schemaVersion: 1,
        kind: "project-listing",
        projects: [
          {
            accountId: "123",
            accountName: "Sample Project",
            roleArn: "arn:aws:iam::210987654321:role/A",
            idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
          },
        ],
      }),
    ).toBe(false);
    expect(
      validateProjectListing({
        schemaVersion: 1,
        kind: "project-listing",
        projects: [
          {
            accountId: "210987654321",
            accountName: " Sample Project",
            roleArn: "arn:aws:iam::210987654321:role/A",
            idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
          },
        ],
      }),
    ).toBe(false);
  });
});
