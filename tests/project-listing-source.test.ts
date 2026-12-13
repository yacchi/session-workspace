import { describe, expect, it, vi } from "vitest";
import {
  sanitizeProviderFailureCode,
  sha256Hex,
} from "../src/domain/configuration-provider";
import { PROJECT_SIGNED_OUT_CODE } from "../src/domain/project-entry";
import {
  projectListingOf,
  projectListingText,
} from "../src/domain/project-listing";
import type { ConnectedRole } from "../src/domain/project-entry";
import { ProjectListingSource } from "../src/application/project-listing-source";

const roles: ConnectedRole[] = [
  {
    accountId: "210987654321",
    accountName: "Sample Project",
    roleArn: "arn:aws:iam::210987654321:role/AccountFullAccessRole",
    idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
    isProject: true,
  },
  {
    accountId: "222222222222",
    accountName: "Second Project",
    roleArn: "arn:aws:iam::222222222222:role/AccountFullAccessRole",
    idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
    isProject: true,
  },
];

describe("ProjectListingSource", () => {
  it("builds a candidate whose payload is the project listing and whose key order is fixed", async () => {
    const read = vi.fn(async () => ({ kind: "listed" as const, roles }));
    const result = await new ProjectListingSource(
      "projects",
      read,
      () => 1000,
    ).fetch();

    expect(read).toHaveBeenCalledTimes(1);
    expect(result.kind).toBe("candidate");
    if (result.kind !== "candidate") return;
    const { candidate } = result;
    const sourceText = projectListingText(projectListingOf(roles));
    const digest = await sha256Hex(sourceText);
    expect(Object.keys(candidate)).toEqual([
      "schemaVersion",
      "providerId",
      "candidateId",
      "sourceText",
      "digestSha256",
      "providerRevision",
      "fetchedAt",
      "sourceIdentity",
    ]);
    expect(candidate.sourceText).toBe(sourceText);
    expect(candidate.digestSha256).toBe(digest);
    expect(candidate.candidateId).toBe(`project:${digest.slice(0, 32)}:1000`);
    expect(candidate.providerRevision).toBe(`projects:${digest.slice(0, 32)}`);
    expect(candidate.fetchedAt).toBe(1000);
    expect(candidate.sourceIdentity).toEqual({ kind: "project" });
  });

  it("keeps the payload and revision equal across fetches, changing only the candidate id", async () => {
    const source = (now: number) =>
      new ProjectListingSource(
        "projects",
        async () => ({ kind: "listed", roles }),
        () => now,
      ).fetch();
    const first = await source(1000);
    const second = await source(2000);
    if (first.kind !== "candidate" || second.kind !== "candidate")
      throw new Error("expected candidates");

    expect(second.candidate.sourceText).toBe(first.candidate.sourceText);
    expect(second.candidate.digestSha256).toBe(first.candidate.digestSha256);
    expect(second.candidate.providerRevision).toBe(
      first.candidate.providerRevision,
    );
    expect(second.candidate.candidateId).not.toBe(first.candidate.candidateId);
  });

  it("returns a candidate with an empty listing when no project remains", async () => {
    const result = await new ProjectListingSource(
      "projects",
      async () => ({ kind: "listed", roles: [] }),
      () => 1000,
    ).fetch();

    expect(result.kind).toBe("candidate");
    if (result.kind !== "candidate") return;
    expect(result.candidate.sourceText).toBe(
      '{"schemaVersion":1,"kind":"project-listing","projects":[]}',
    );
  });

  it("reports a 404 as signed out", async () => {
    const result = await new ProjectListingSource("projects", async () => ({
      kind: "unavailable",
      status: "404",
    })).fetch();

    expect(result).toEqual({ kind: "failed", code: PROJECT_SIGNED_OUT_CODE });
  });

  it("reports a thrown read as unavailable after one call", async () => {
    const read = vi.fn(async (): Promise<never> => {
      throw new Error("boom");
    });
    const result = await new ProjectListingSource("projects", read).fetch();

    expect(read).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ kind: "failed", code: "PROVIDER_UNAVAILABLE" });
  });

  it.each([
    ["404", PROJECT_SIGNED_OUT_CODE],
    ["aborted", "TIMEOUT"],
    ["type", "PROVIDER_UNAVAILABLE"],
    ["unknown", "PROVIDER_UNAVAILABLE"],
    ["403", "STATUS_REJECTED"],
    ["500", "STATUS_REJECTED"],
    ["RESPONSE_TOO_LARGE", "CONTENT_LENGTH_REJECTED"],
    ["RESPONSE_UNREADABLE", "RESPONSE_INVALID"],
    ["RESPONSE_UNEXPECTED", "RESPONSE_INVALID"],
  ])("maps status %s to a public failure code %s", async (status, code) => {
    const result = await new ProjectListingSource("projects", async () => ({
      kind: "unavailable",
      status,
    })).fetch();

    expect(result).toEqual({ kind: "failed", code });
    if (result.kind !== "failed") return;
    expect(sanitizeProviderFailureCode(result.code)).toBe(code);
  });
});
