import { describe, expect, it } from "vitest";

import {
  parseRolePatterns,
  resolveRolePatterns,
  roleMatchesPattern,
} from "../src/domain/fetch-identity-pattern";
import { parseIni } from "../src/domain/ini";
import {
  derivedS3FetchIdentity,
  identityCenterConnectionsOfIni,
} from "../src/domain/identity-center-from-config";
import { derivedProviderEntry } from "../src/domain/derived-identity-center-providers";
import { writeProviderEditBack } from "../src/domain/provider-session-write-back";
import type { ProviderEntry } from "../src/domain/provider-integration";
import { providerIniExport } from "../src/domain/provider-ini-export";

describe("role patterns", () => {
  it("treats only * as special", () => {
    expect(roleMatchesPattern("User*", "UserExample")).toBe(true);
    expect(roleMatchesPattern("User*", "GroupUser")).toBe(false);
    expect(roleMatchesPattern("Group.A", "GroupXA")).toBe(false);
    expect(roleMatchesPattern("Exact", "Exact")).toBe(true);
  });

  it("takes the first pattern that matches exactly one role, left to right", () => {
    const roles = ["UserExample", "ExampleGroup", "OtherGroup"];
    expect(resolveRolePatterns(["User*", "ExampleGroup"], roles)).toEqual({
      kind: "resolved",
      roleName: "UserExample",
      pattern: "User*",
    });
    expect(
      resolveRolePatterns(["User*", "ExampleGroup"], ["ExampleGroup"]),
    ).toEqual({
      kind: "resolved",
      roleName: "ExampleGroup",
      pattern: "ExampleGroup",
    });
  });

  it("does not fall through to a later pattern when the first match is ambiguous", () => {
    expect(
      resolveRolePatterns(
        ["User*", "ExampleGroup"],
        ["UserA", "UserB", "ExampleGroup"],
      ),
    ).toEqual({
      kind: "ambiguous",
      pattern: "User*",
      candidates: ["UserA", "UserB"],
    });
  });

  it("lists the assigned roles when nothing matches", () => {
    expect(resolveRolePatterns(["User*"], ["Zeta", "Alpha"])).toEqual({
      kind: "no-match",
      candidates: ["Alpha", "Zeta"],
    });
  });

  it("rejects empty or oversized pattern lists", () => {
    expect(parseRolePatterns("User*, ExampleGroup")).toEqual([
      "User*",
      "ExampleGroup",
    ]);
    expect(parseRolePatterns("User*,,Other")).toBeNull();
    expect(parseRolePatterns("")).toBeNull();
    expect(parseRolePatterns("a b")).toBeNull();
  });
});

const session = (extra: string[]): string =>
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    "sws_sources = s3",
    "sws_s3_url = s3://example-config-bucket/roles.ini",
    ...extra,
    "",
    "[profile reader]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = ExampleReader",
    "",
  ].join("\n");

const s3Of = (extra: string[]) =>
  identityCenterConnectionsOfIni(parseIni(session(extra), "tolerant"))[0]?.s3;

describe("sws_s3_account_id and sws_s3_role_name", () => {
  it("declare the fetch identity as a pattern", () => {
    const s3 = s3Of([
      "sws_s3_account_id = 210987654321",
      "sws_s3_role_name = User*, ExampleGroup",
    ]);
    expect(s3?.kind).toBe("declared");
    if (s3?.kind !== "declared") return;
    expect(derivedS3FetchIdentity(s3.source)).toEqual({
      kind: "pattern",
      accountId: "210987654321",
      rolePatterns: ["User*", "ExampleGroup"],
    });
  });

  it("are refused together with sws_s3_profile", () => {
    expect(
      s3Of([
        "sws_s3_profile = reader",
        "sws_s3_account_id = 210987654321",
        "sws_s3_role_name = User*",
      ]),
    ).toEqual({ kind: "invalid", problem: "identity-both" });
  });

  it.each([["sws_s3_account_id = 210987654321"], ["sws_s3_role_name = User*"]])(
    "are refused when only one is given (%s)",
    (line) => {
      expect(s3Of([line])).toEqual({
        kind: "invalid",
        problem: "pattern-incomplete",
      });
    },
  );

  it("are refused when the account or the patterns are malformed", () => {
    expect(
      s3Of(["sws_s3_account_id = 1234", "sws_s3_role_name = User*"]),
    ).toEqual({ kind: "invalid", problem: "pattern-invalid" });
    expect(
      s3Of(["sws_s3_account_id = 210987654321", "sws_s3_role_name = A,,B"]),
    ).toEqual({ kind: "invalid", problem: "pattern-invalid" });
  });

  it("survive an export and a re-read of the provider", () => {
    const parsed = parseIni(
      session([
        "sws_s3_account_id = 210987654321",
        "sws_s3_role_name = User*, ExampleGroup",
      ]),
      "tolerant",
    );
    const connection = identityCenterConnectionsOfIni(parsed)[0];
    if (connection === undefined) throw new Error("no connection");
    const entry = derivedProviderEntry(connection, []);
    expect(entry.fetchIdentity).toEqual({
      kind: "pattern",
      accountId: "210987654321",
      rolePatterns: ["User*", "ExampleGroup"],
    });
    const exported = providerIniExport([entry], null);
    const again = identityCenterConnectionsOfIni(
      parseIni(
        `${exported}\n[profile reader]\nsso_session = corp\nsso_account_id = 210987654321\nsso_role_name = ExampleReader\n`,
        "tolerant",
      ),
    );
    const s3 = again[0]?.s3;
    expect(
      s3?.kind === "declared" && derivedS3FetchIdentity(s3.source),
    ).toEqual(entry.fetchIdentity);
  });
});

describe("writing a pattern fetch identity back to the sso-session", () => {
  const raw = [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    "sws_sources = s3",
    "sws_s3_url = s3://example-config-bucket/roles.ini",
    "sws_s3_region = us-east-1",
    "sws_s3_profile = reader",
    "",
    "[profile reader]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = ExampleReader",
  ].join("\n");
  const current: Extract<ProviderEntry, { kind: "s3" }> = {
    id: "s3-entry000",
    name: "corp",
    kind: "s3",
    enabled: true,
    sources: ["s3"],
    region: "us-east-1",
    bucket: "example-config-bucket",
    key: "roles.ini",
    awsDeployment: {
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "us-east-1",
    },
    fetchIdentity: { kind: "profile", profileName: "reader" },
    derivedFrom: "corp",
  };

  it("replaces sws_s3_profile with the account and the patterns", () => {
    const result = writeProviderEditBack(raw, current, {
      ...current,
      fetchIdentity: {
        kind: "pattern",
        accountId: "210987654321",
        rolePatterns: ["User*", "ExampleGroup"],
      },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.text).not.toContain("sws_s3_profile");
    expect(result.text).toContain("sws_s3_account_id = 210987654321");
    expect(result.text).toContain("sws_s3_role_name = User*, ExampleGroup");
  });
});
