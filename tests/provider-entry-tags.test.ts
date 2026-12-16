import { describe, expect, it } from "vitest";

import { connectPermissionOrigins } from "../src/application/provider-connect-permissions";
import { PROJECT_PROVIDER_ID } from "../src/domain/project-entry";
import {
  definedProviderSources,
  enabledProviderSources,
  migrateProviderIntegrationSettings,
  providerEntryTags,
  providerSourcesSignature,
  s3SettingsOf,
  validateProviderEntry,
  withProviderEntryTags,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const s3Entry = (
  overrides: Record<string, unknown> = {},
): Extract<ProviderEntry, { kind: "s3" }> =>
  ({
    id: "s3-alpha000",
    name: "Production org",
    kind: "s3",
    enabled: true,
    sources: ["identity-center", "s3"],
    region: "ap-northeast-1",
    bucket: "example-config-bucket",
    key: "workspace/config.ini",
    awsDeployment: {
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    },
    fetchIdentity: {
      kind: "assignment",
      accountId: "210987654321",
      roleName: "ReadOnly",
    },
    derivedFrom: null,
    ...overrides,
  }) as Extract<ProviderEntry, { kind: "s3" }>;

const loopbackEntry = (
  overrides: Record<string, unknown> = {},
): Extract<ProviderEntry, { kind: "loopback" }> =>
  ({
    id: "loopback-alpha000",
    name: "Local",
    kind: "loopback",
    enabled: true,
    endpoint: "http://127.0.0.1:8080/config",
    ...overrides,
  }) as Extract<ProviderEntry, { kind: "loopback" }>;

const projectEntry = (overrides: Record<string, unknown> = {}): ProviderEntry =>
  ({
    id: PROJECT_PROVIDER_ID,
    name: "Project",
    kind: "project",
    enabled: true,
    ...overrides,
  }) as ProviderEntry;

const settingsOf = (
  ...providers: ProviderEntry[]
): ProviderIntegrationSettings => ({
  schemaVersion: 2,
  providers,
});

const sixteenTags = Array.from({ length: 16 }, (_, index) => `tag-${index}`);

describe("tags on s3 and loopback provider entries", () => {
  it("accepts valid tag lists on s3 and loopback entries", () => {
    expect(validateProviderEntry(s3Entry({ tags: ["prod", "team-a"] }))).toBe(
      true,
    );
    expect(validateProviderEntry(loopbackEntry({ tags: ["prod"] }))).toBe(true);
    expect(validateProviderEntry(s3Entry({ tags: sixteenTags }))).toBe(true);
  });

  it("rejects invalid tag lists on s3 and loopback entries", () => {
    for (const tags of [
      [],
      ["prod", "prod"],
      ["Prod"],
      ["-x"],
      "prod",
      [...sixteenTags, "one-more"],
      ["prod", 1],
    ]) {
      expect(validateProviderEntry(s3Entry({ tags }))).toBe(false);
      expect(validateProviderEntry(loopbackEntry({ tags }))).toBe(false);
    }
  });

  it("rejects tags on project entries", () => {
    expect(validateProviderEntry(projectEntry({ tags: ["prod"] }))).toBe(false);
    expect(validateProviderEntry(projectEntry({ tags: [] }))).toBe(false);
  });

  it("drops a stored empty tag list instead of dropping the provider", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 2,
      providers: [s3Entry({ tags: [] }), loopbackEntry({ tags: [] })],
    });
    expect(migrated.providers).toHaveLength(2);
    for (const entry of migrated.providers) {
      expect("tags" in entry).toBe(false);
    }
  });

  it("keeps a valid stored tag list unchanged", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 2,
      providers: [s3Entry({ tags: ["prod"] })],
    });
    expect(migrated.providers[0]).toMatchObject({ tags: ["prod"] });
  });

  it("drops a project entry that carries a tags key", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 2,
      providers: [projectEntry({ tags: [] })],
    });
    expect(migrated.providers).toEqual([]);
  });
});

describe("tagged source refs", () => {
  it("gives every ref of a tagged entry its own copy of the tags", () => {
    const entry = s3Entry({ tags: ["prod", "team-a"] });
    const refs = enabledProviderSources(settingsOf(entry));
    expect(refs).toEqual([
      {
        providerId: "s3-alpha000",
        providerName: "Production org",
        sourceKind: "identity-center",
        tags: ["prod", "team-a"],
      },
      {
        providerId: "s3-alpha000",
        providerName: "Production org",
        sourceKind: "s3",
        tags: ["prod", "team-a"],
      },
    ]);
    expect(refs[0].tags).not.toBe(entry.tags);
    expect(refs[0].tags).not.toBe(refs[1].tags);
  });

  it("gives defined sources the same tags", () => {
    const refs = definedProviderSources(
      settingsOf(s3Entry({ enabled: false, tags: ["prod"] })),
    );
    expect(refs.map((ref) => ref.tags)).toEqual([["prod"], ["prod"]]);
  });

  it("omits the tags key from refs of untagged entries", () => {
    for (const ref of enabledProviderSources(
      settingsOf(s3Entry(), loopbackEntry()),
    )) {
      expect("tags" in ref).toBe(false);
    }
  });
});

describe("provider entry tag helpers", () => {
  it("reads a copy of the tags", () => {
    const entry = s3Entry({ tags: ["prod"] });
    const tags = providerEntryTags(entry);
    tags.push("changed");
    expect(entry.tags).toEqual(["prod"]);
  });

  it("reads no tags from untagged or project entries", () => {
    expect(providerEntryTags(s3Entry())).toEqual([]);
    expect(providerEntryTags(projectEntry())).toEqual([]);
  });

  it("sets tags on a copy without changing the input or the passed array", () => {
    const entry = s3Entry({ tags: ["prod"] });
    const passed = ["b", "a"];
    const result = withProviderEntryTags(entry, passed);
    expect(result.tags).toEqual(["b", "a"]);
    expect(result.tags).not.toBe(passed);
    expect(result).not.toBe(entry);
    expect(entry.tags).toEqual(["prod"]);
    passed.push("c");
    expect(result.tags).toEqual(["b", "a"]);
  });

  it("removes the tags key from a copy when given no tags", () => {
    const entry = s3Entry({ tags: ["prod"] });
    const result = withProviderEntryTags(entry, []);
    expect("tags" in result).toBe(false);
    expect(entry.tags).toEqual(["prod"]);
  });

  it("returns a project entry unchanged", () => {
    const entry = projectEntry();
    expect(withProviderEntryTags(entry, ["prod"])).toBe(entry);
  });
});

describe("providerSourcesSignature", () => {
  it("changes when an enabled provider's tags change", () => {
    const untagged = providerSourcesSignature(settingsOf(s3Entry()));
    const tagged = providerSourcesSignature(
      settingsOf(s3Entry({ tags: ["prod"] })),
    );
    expect(tagged).toBe(
      '[["s3-alpha000:identity-center",["prod"]],["s3-alpha000:s3",["prod"]]]',
    );
    expect(tagged).not.toBe(untagged);
    expect(untagged).toBe(
      '[["s3-alpha000:identity-center",[]],["s3-alpha000:s3",[]]]',
    );
  });

  it("does not change when only a disabled provider's tags change", () => {
    const before = providerSourcesSignature(
      settingsOf(s3Entry({ enabled: false, tags: ["prod"] })),
    );
    const after = providerSourcesSignature(
      settingsOf(s3Entry({ enabled: false, tags: ["staging"] })),
    );
    expect(after).toBe(before);
    expect(before).toBe("[]");
  });

  it("is empty for missing settings", () => {
    expect(providerSourcesSignature(null)).toBe("[]");
    expect(providerSourcesSignature(undefined)).toBe("[]");
  });
});

describe("s3SettingsOf address when S3 is off", () => {
  it("blanks the address of an entry that does not read s3", () => {
    const entry = s3Entry({ sources: ["identity-center"] });
    expect(s3SettingsOf(entry)).toMatchObject({
      providerId: "s3-alpha000",
      region: "",
      bucket: "",
      key: "",
    });
  });

  it("keeps the address of an entry that reads s3", () => {
    const entry = s3Entry();
    expect(s3SettingsOf(entry)).toMatchObject({
      region: "ap-northeast-1",
      bucket: "example-config-bucket",
      key: "workspace/config.ini",
    });
  });

  it("asks for no S3 origin when S3 is off", () => {
    const origins = connectPermissionOrigins(
      settingsOf(s3Entry({ sources: ["identity-center"] })),
      "s3-alpha000",
    );
    expect(
      origins.some((origin) => origin.includes("example-config-bucket")),
    ).toBe(false);
    expect(origins.some((origin) => origin.includes(".s3."))).toBe(false);
  });

  it("asks for an S3 origin when S3 is on", () => {
    const origins = connectPermissionOrigins(
      settingsOf(s3Entry()),
      "s3-alpha000",
    );
    expect(
      origins.some((origin) => origin.includes("example-config-bucket")),
    ).toBe(true);
  });
});
