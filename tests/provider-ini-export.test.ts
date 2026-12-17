import { describe, expect, it } from "vitest";

import { parseIni } from "../src/domain/ini";
import { providerIniExport } from "../src/domain/provider-ini-export";
import type { ProviderEntry } from "../src/domain/provider-integration";

type S3ProviderEntry = Extract<ProviderEntry, { kind: "s3" }>;

const s3Entry = (
  overrides: Partial<S3ProviderEntry> = {},
): S3ProviderEntry => ({
  id: "a",
  name: "Example",
  enabled: true,
  kind: "s3",
  sources: ["identity-center", "s3"],
  region: "ap-northeast-1",
  bucket: "example-config-bucket",
  key: "users/{sso_user_name}/roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: { kind: "profile", profileName: "config-reader" },
  derivedFrom: null,
  ...overrides,
});

const sessionNamesOf = (text: string): string[] =>
  parseIni(`${text}[profile reader]\nregion = us-east-1\n`).sections.map(
    (section) => section.name,
  );

const manualWithScopes = parseIni(
  [
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    "sso_registration_scopes = sso:account:access",
    "[profile p]",
    "region = us-east-1",
    "",
  ].join("\n"),
);

describe("providerIniExport", () => {
  it("writes an s3 entry as an sso-session section with the S3 source keys", () => {
    const result = providerIniExport([s3Entry()], null);

    expect(result).toBe(
      [
        "[sso-session Example]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini",
        "sws_s3_region = ap-northeast-1",
        "sws_s3_profile = config-reader",
        "",
      ].join("\n"),
    );
  });

  it("gives duplicate session names a numeric suffix", () => {
    const result = providerIniExport(
      [s3Entry(), s3Entry({ id: "b" }), s3Entry({ id: "c" })],
      null,
    );

    expect(sessionNamesOf(result)).toEqual([
      "Example",
      "Example-2",
      "Example-3",
    ]);
  });

  it("replaces characters that cannot appear in a section header", () => {
    const result = providerIniExport(
      [s3Entry({ name: "Team [dev]; #1" })],
      null,
    );

    expect(sessionNamesOf(result)).toEqual(["Team [dev-- -1"]);
  });

  it("falls back to provider for names that are not emittable", () => {
    const result = providerIniExport(
      [s3Entry({ name: "__proto__" }), s3Entry({ id: "b", name: "__proto__" })],
      null,
    );

    expect(sessionNamesOf(result)).toEqual(["provider", "provider-2"]);
  });

  it("writes the derived-from name and copies scopes from that session", () => {
    const result = providerIniExport(
      [s3Entry({ name: "Corp renamed", derivedFrom: "corp" })],
      manualWithScopes,
    );

    expect(result).toBe(
      [
        "[sso-session corp]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "sso_registration_scopes = sso:account:access",
        "sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini",
        "sws_s3_region = ap-northeast-1",
        "sws_s3_profile = config-reader",
        "",
      ].join("\n"),
    );
  });

  it("does not copy scopes for an entry without a derived-from session", () => {
    const result = providerIniExport(
      [s3Entry({ name: "corp", derivedFrom: null })],
      manualWithScopes,
    );

    expect(result).not.toContain("sso_registration_scopes");
  });

  it("writes no sws_s3_profile for assignment and null identities", () => {
    const assignment = providerIniExport(
      [
        s3Entry({
          fetchIdentity: {
            kind: "assignment",
            accountId: "210987654321",
            roleName: "ReadOnly",
          },
        }),
      ],
      null,
    );
    const absent = providerIniExport([s3Entry({ fetchIdentity: null })], null);

    for (const result of [assignment, absent]) {
      expect(result).not.toContain("sws_s3_profile");
    }
  });

  it("writes only the S3 keys for an s3-only source and only the identity center keys for an identity-center-only source", () => {
    const s3Only = providerIniExport([s3Entry({ sources: ["s3"] })], null);
    const identityCenterOnly = providerIniExport(
      [s3Entry({ sources: ["identity-center"] })],
      null,
    );

    expect(s3Only).toBe(
      [
        "[sso-session Example]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "sws_sources = s3",
        "sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini",
        "sws_s3_region = ap-northeast-1",
        "sws_s3_profile = config-reader",
        "",
      ].join("\n"),
    );
    expect(identityCenterOnly).not.toContain("sws_s3_");
    expect(identityCenterOnly).toBe(
      [
        "[sso-session Example]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "",
      ].join("\n"),
    );
  });

  it("writes nothing for loopback and project entries", () => {
    const result = providerIniExport(
      [
        {
          id: "l",
          name: "Local",
          enabled: true,
          kind: "loopback",
          endpoint: "http://127.0.0.1:8080",
        },
        { id: "p", name: "Project", enabled: true, kind: "project" },
      ],
      null,
    );

    expect(result).toBe("");
  });

  it("returns empty text when there are no entries", () => {
    expect(providerIniExport([], null)).toBe("");
  });

  it("writes tags last, joined with commas in stored order", () => {
    const result = providerIniExport(
      [s3Entry({ tags: ["prod", "team-a"] })],
      null,
    );

    expect(result).toBe(
      [
        "[sso-session Example]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini",
        "sws_s3_region = ap-northeast-1",
        "sws_s3_profile = config-reader",
        "sws_tags = prod,team-a",
        "",
      ].join("\n"),
    );
  });

  it("writes tags for an identity-center-only entry", () => {
    const result = providerIniExport(
      [s3Entry({ sources: ["identity-center"], tags: ["prod"] })],
      null,
    );

    expect(result).toBe(
      [
        "[sso-session Example]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "sws_tags = prod",
        "",
      ].join("\n"),
    );
  });

  it("orders scopes, sources, S3 keys and tags as the frozen layout", () => {
    const result = providerIniExport(
      [
        s3Entry({
          name: "Corp renamed",
          derivedFrom: "corp",
          sources: ["s3"],
          tags: ["prod"],
        }),
      ],
      manualWithScopes,
    );

    expect(result).toBe(
      [
        "[sso-session corp]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "sso_registration_scopes = sso:account:access",
        "sws_sources = s3",
        "sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini",
        "sws_s3_region = ap-northeast-1",
        "sws_s3_profile = config-reader",
        "sws_tags = prod",
        "",
      ].join("\n"),
    );
  });
});
