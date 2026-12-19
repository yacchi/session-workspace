import { describe, expect, it } from "vitest";

import { parseIni } from "../src/domain/ini";
import { migrateProviderIntegrationSettings } from "../src/domain/provider-integration";
import { migrateS3ProfileKeys } from "../src/domain/s3-profile-migration";
import { ChromeStorageManualIniRepository } from "../src/infrastructure/manual-ini-repository";
import type { KeyValueArea } from "../src/infrastructure/storage-areas";

const session = (lines: string[]): string =>
  [
    "# kept comment",
    "[sso-session corp]",
    "sso_start_url = https://example.awsapps.com/start",
    "sso_region = us-east-1",
    "; kept note",
    "sws_s3_url = s3://example-config-bucket/roles.ini",
    ...lines,
    "sws_tags = home",
    "",
    "[profile reader]",
    "sso_session = corp",
    "sso_account_id = 210987654321",
    "sso_role_name = ExampleRole",
    "",
    "[profile chained]",
    "source_profile = reader",
    "",
    "[profile assumed]",
    "role_arn = arn:aws:iam::210987654321:role/ExampleAssumed",
    "source_profile = reader",
    "",
    "[profile via-assumed]",
    "source_profile = assumed",
  ].join("\n");

describe("migrating sws_s3_profile in a manual configuration", () => {
  it("rewrites the line in place and keeps everything else", () => {
    const before = session(["sws_s3_profile = reader"]);
    const after = migrateS3ProfileKeys(before);

    expect(after).toBe(
      before.replace(
        "sws_s3_profile = reader",
        "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
      ),
    );
  });

  it("follows source_profile to the permission set", () => {
    const section = parseIni(
      migrateS3ProfileKeys(session(["sws_s3_profile = chained"])),
      "tolerant",
    ).sections.find((candidate) => candidate.name === "corp");

    expect(section?.values.sws_s3_account_id).toBe("210987654321");
    expect(section?.values.sws_s3_role_name).toBe("ExampleRole");
    expect(section?.values.sws_s3_profile).toBeUndefined();
  });

  it.each([
    ["a chain with role_arn", "assumed"],
    ["a chain that passes through role_arn", "via-assumed"],
    ["a profile that does not exist", "nowhere"],
  ])("leaves the text alone for %s", (_label, profile) => {
    const before = session([`sws_s3_profile = ${profile}`]);

    expect(migrateS3ProfileKeys(before)).toBe(before);
  });

  it("leaves the text alone when the permission set name has a comma", () => {
    const before = session(["sws_s3_profile = reader"]).replace(
      "sso_role_name = ExampleRole",
      "sso_role_name = Example,Role",
    );

    expect(migrateS3ProfileKeys(before)).toBe(before);
  });

  it("leaves a section that already has the new keys alone", () => {
    const before = session([
      "sws_s3_profile = reader",
      "sws_s3_account_id = 210987654321",
      "sws_s3_role_name = Example*",
    ]);

    expect(migrateS3ProfileKeys(before)).toBe(before);
  });

  it("does nothing to a configuration without the key", () => {
    const before = session([
      "sws_s3_account_id = 210987654321",
      "sws_s3_role_name = Example*",
    ]);

    expect(migrateS3ProfileKeys(before)).toBe(before);
  });
});

const areaOf = (initial: Record<string, unknown>) => {
  const stored = { ...initial };
  const area: KeyValueArea = {
    get: async (key) => (key in stored ? { [key]: stored[key] } : {}),
    set: async (items) => {
      Object.assign(stored, items);
    },
    remove: async (key) => {
      delete stored[key];
    },
  };
  return { area, stored };
};

describe("the stored manual configuration", () => {
  const before = session(["sws_s3_profile = reader"]);
  const after = migrateS3ProfileKeys(before);

  it("is migrated once, when it is read", async () => {
    const { area, stored } = areaOf({ "configuration.manualIni": before });

    expect(await new ChromeStorageManualIniRepository(area).read()).toBe(after);
    expect(stored["configuration.manualIni"]).toBe(after);
  });

  it("is migrated when it is written", async () => {
    const { area, stored } = areaOf({});

    await new ChromeStorageManualIniRepository(area).write(before);

    expect(stored["configuration.manualIni"]).toBe(after);
  });
});

describe("a stored provider's fetch identity", () => {
  const entry = (fetchIdentity: unknown) => ({
    id: "s3-entry000",
    name: "Example",
    kind: "s3",
    enabled: true,
    sources: ["identity-center", "s3"],
    region: "us-east-1",
    bucket: "example-config-bucket",
    key: "roles.ini",
    awsDeployment: {
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "us-east-1",
    },
    fetchIdentity,
    derivedFrom: null,
  });
  const migrated = (fetchIdentity: unknown) =>
    migrateProviderIntegrationSettings({
      schemaVersion: 2,
      providers: [entry(fetchIdentity)],
    }).providers.map((provider) =>
      provider.kind === "s3" ? provider.fetchIdentity : undefined,
    );

  it("turns a literal assignment into a one-pattern list", () => {
    expect(
      migrated({
        kind: "assignment",
        accountId: "210987654321",
        roleName: "ExampleRole",
      }),
    ).toEqual([{ accountId: "210987654321", rolePatterns: ["ExampleRole"] }]);
  });

  it("drops the discriminator of an earlier pattern identity", () => {
    expect(
      migrated({
        kind: "pattern",
        accountId: "210987654321",
        rolePatterns: ["User*", "ExampleGroup"],
      }),
    ).toEqual([
      { accountId: "210987654321", rolePatterns: ["User*", "ExampleGroup"] },
    ]);
  });

  it("keeps the provider, without an identity, when the name has a comma", () => {
    expect(
      migrated({
        kind: "assignment",
        accountId: "210987654321",
        roleName: "Example,Role",
      }),
    ).toEqual([null]);
  });

  it("keeps the provider, without an identity, when it named a profile", () => {
    expect(migrated({ kind: "profile", profileName: "reader" })).toEqual([
      null,
    ]);
  });

  it("leaves a current identity as it is", () => {
    const identity = { accountId: "210987654321", rolePatterns: ["Example*"] };

    expect(migrated(identity)).toEqual([identity]);
  });
});
