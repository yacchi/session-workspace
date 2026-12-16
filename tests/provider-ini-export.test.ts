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

    expect(result.text).toBe(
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
    expect(result.omissions).toEqual([]);
  });

  it("gives duplicate session names a numeric suffix and reports them", () => {
    const result = providerIniExport(
      [s3Entry(), s3Entry({ id: "b" }), s3Entry({ id: "c" })],
      null,
    );

    expect(sessionNamesOf(result.text)).toEqual([
      "Example",
      "Example-2",
      "Example-3",
    ]);
    expect(result.omissions).toEqual([
      {
        kind: "name-not-kept",
        providerName: "Example",
        sessionName: "Example-2",
      },
      {
        kind: "name-not-kept",
        providerName: "Example",
        sessionName: "Example-3",
      },
    ]);
  });

  it("replaces characters that cannot appear in a section header", () => {
    const result = providerIniExport(
      [s3Entry({ name: "Team [dev]; #1" })],
      null,
    );

    expect(sessionNamesOf(result.text)).toEqual(["Team [dev-- -1"]);
    expect(result.omissions).toEqual([
      {
        kind: "name-not-kept",
        providerName: "Team [dev]; #1",
        sessionName: "Team [dev-- -1",
      },
    ]);
  });

  it("falls back to provider for names that are not emittable", () => {
    const result = providerIniExport(
      [s3Entry({ name: "__proto__" }), s3Entry({ id: "b", name: "__proto__" })],
      null,
    );

    expect(sessionNamesOf(result.text)).toEqual(["provider", "provider-2"]);
  });

  it("writes the derived-from name and copies scopes from that session", () => {
    const result = providerIniExport(
      [s3Entry({ name: "Corp renamed", derivedFrom: "corp" })],
      manualWithScopes,
    );

    expect(result.text).toBe(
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
    expect(result.omissions).toEqual([
      {
        kind: "name-not-kept",
        providerName: "Corp renamed",
        sessionName: "corp",
      },
    ]);
  });

  it("does not copy scopes for an entry without a derived-from session", () => {
    const result = providerIniExport(
      [s3Entry({ name: "corp", derivedFrom: null })],
      manualWithScopes,
    );

    expect(result.text).not.toContain("sso_registration_scopes");
  });

  it("reports a missing S3 profile for assignment and null identities", () => {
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
      expect(result.text).not.toContain("sws_s3_profile");
      expect(result.omissions).toEqual([
        {
          kind: "s3-profile-missing",
          providerName: "Example",
          sessionName: "Example",
        },
      ]);
    }
  });

  it("writes only the S3 keys for an s3-only source and only the identity center keys for an identity-center-only source", () => {
    const s3Only = providerIniExport([s3Entry({ sources: ["s3"] })], null);
    const identityCenterOnly = providerIniExport(
      [s3Entry({ sources: ["identity-center"] })],
      null,
    );

    expect(s3Only.text).toBe(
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
    expect(s3Only.omissions).toEqual([]);
    expect(identityCenterOnly.text).not.toContain("sws_s3_");
    expect(identityCenterOnly.text).toBe(
      [
        "[sso-session Example]",
        "sso_start_url = https://example.awsapps.com/start",
        "sso_region = us-east-1",
        "",
      ].join("\n"),
    );
    expect(identityCenterOnly.omissions).toEqual([]);
  });

  it("reports a non-default identity center method", () => {
    const portalUrl =
      "https://ssoins-example000000000.portal.us-east-1.app.aws/";
    const implicitOidc = providerIniExport(
      [
        s3Entry({
          awsDeployment: {
            kind: "identity-center",
            startUrl: portalUrl,
            oidcRegion: "us-east-1",
          },
        }),
      ],
      null,
    );
    const explicitPortal = providerIniExport(
      [
        s3Entry({
          awsDeployment: {
            kind: "identity-center",
            startUrl: portalUrl,
            oidcRegion: "us-east-1",
            method: "portal-session",
          },
        }),
      ],
      null,
    );
    const explicitPortalOnOidcUrl = providerIniExport(
      [
        s3Entry({
          awsDeployment: {
            kind: "identity-center",
            startUrl: "https://example.awsapps.com/start",
            oidcRegion: "us-east-1",
            method: "portal-session",
          },
        }),
      ],
      null,
    );

    expect(implicitOidc.omissions.map((o) => o.kind)).toEqual([
      "method-not-default",
    ]);
    expect(explicitPortal.omissions).toEqual([]);
    expect(explicitPortalOnOidcUrl.omissions.map((o) => o.kind)).toEqual([
      "method-not-default",
    ]);
  });

  it("writes nothing for loopback and project entries and reports them", () => {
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

    expect(result.text).toBe("");
    expect(result.omissions).toEqual([
      { kind: "not-identity-center", providerName: "Local", sessionName: "" },
      { kind: "not-identity-center", providerName: "Project", sessionName: "" },
    ]);
  });

  it("returns empty text when there are no entries", () => {
    expect(providerIniExport([], null)).toEqual({ text: "", omissions: [] });
  });

  it("reports omissions in the frozen order for one entry", () => {
    const result = providerIniExport(
      [
        s3Entry({
          name: "Corp renamed",
          derivedFrom: "corp",
          sources: ["s3"],
          fetchIdentity: null,
        }),
      ],
      null,
    );

    expect(result.omissions.map((o) => o.kind)).toEqual([
      "s3-profile-missing",
      "name-not-kept",
    ]);
  });

  it("writes tags last, joined with commas in stored order", () => {
    const result = providerIniExport(
      [s3Entry({ tags: ["prod", "team-a"] })],
      null,
    );

    expect(result.text).toBe(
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
    expect(result.omissions).toEqual([]);
  });

  it("writes tags for an identity-center-only entry", () => {
    const result = providerIniExport(
      [s3Entry({ sources: ["identity-center"], tags: ["prod"] })],
      null,
    );

    expect(result.text).toBe(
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

    expect(result.text).toBe(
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
