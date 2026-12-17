import { describe, expect, it } from "vitest";

import { connectPermissionOrigins } from "../src/application/provider-connect-permissions";
import {
  PROJECT_PROVIDER_ID,
  PROJECT_PROVIDER_NAME,
} from "../src/domain/project-entry";
import {
  definedProviderSources,
  enabledProviderSources,
  migrateProviderIntegrationSettings,
  providerEntryTags,
  providerSourcesSignature,
  s3SettingsOf,
  validateProviderEntry,
  withSessionTags,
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

describe("provider entry tags", () => {
  it("gives a linked entry the tags of its sso-session", () => {
    expect(
      providerEntryTags(
        s3Entry({ derivedFrom: "corp", sessionTags: ["prod", "team-a"] }),
      ),
    ).toEqual(["prod", "team-a"]);
  });

  it("gives a linked entry with an empty sessionTags no provider tag", () => {
    expect(
      providerEntryTags(s3Entry({ derivedFrom: "corp", sessionTags: [] })),
    ).toEqual([]);
  });

  it("gives a linked entry without sessionTags the name tag", () => {
    expect(providerEntryTags(s3Entry({ derivedFrom: "corp" }))).toEqual([
      "production-org",
    ]);
  });

  it("gives an unlinked entry the name tag even when it carries sessionTags", () => {
    expect(
      providerEntryTags(s3Entry({ derivedFrom: null, sessionTags: ["prod"] })),
    ).toEqual(["production-org"]);
  });

  it("gives a local service the name tag", () => {
    expect(providerEntryTags(loopbackEntry())).toEqual(["local"]);
  });

  it("gives the AWS projects entry the name tag", () => {
    expect(
      providerEntryTags(projectEntry({ name: PROJECT_PROVIDER_NAME })),
    ).toEqual(["aws-projects"]);
  });

  it("gives no tag when the name has no usable characters", () => {
    expect(providerEntryTags(s3Entry({ name: "!!!" }))).toEqual([]);
  });

  it("returns a copy of the session tags", () => {
    const entry = s3Entry({ derivedFrom: "corp", sessionTags: ["prod"] });
    providerEntryTags(entry).push("changed");
    expect(entry.sessionTags).toEqual(["prod"]);
  });
});

describe("session tag validation", () => {
  it("accepts session tag lists, including an empty one", () => {
    expect(validateProviderEntry(s3Entry({ sessionTags: [] }))).toBe(true);
    expect(
      validateProviderEntry(s3Entry({ sessionTags: ["prod", "team-a"] })),
    ).toBe(true);
    expect(validateProviderEntry(s3Entry({ sessionTags: sixteenTags }))).toBe(
      true,
    );
    expect(
      validateProviderEntry(s3Entry({ derivedFrom: "corp", sessionTags: [] })),
    ).toBe(true);
  });

  it("rejects invalid session tag lists", () => {
    for (const sessionTags of [
      ["prod", "prod"],
      ["Prod"],
      ["-x"],
      "prod",
      [...sixteenTags, "one-more"],
      ["prod", 1],
    ]) {
      expect(validateProviderEntry(s3Entry({ sessionTags }))).toBe(false);
    }
  });

  it("rejects a tags key on every kind", () => {
    expect(validateProviderEntry(s3Entry({ tags: ["prod"] }))).toBe(false);
    expect(validateProviderEntry(s3Entry({ tags: [] }))).toBe(false);
    expect(validateProviderEntry(loopbackEntry({ tags: ["prod"] }))).toBe(
      false,
    );
    expect(validateProviderEntry(projectEntry({ tags: [] }))).toBe(false);
  });

  it("rejects session tags on loopback and project entries", () => {
    expect(
      validateProviderEntry(loopbackEntry({ sessionTags: ["prod"] })),
    ).toBe(false);
    expect(validateProviderEntry(loopbackEntry({ sessionTags: [] }))).toBe(
      false,
    );
    expect(validateProviderEntry(projectEntry({ sessionTags: [] }))).toBe(
      false,
    );
  });
});

describe("stored tags migration", () => {
  it("drops a stored tags key and keeps every entry", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 2,
      providers: [
        s3Entry({ tags: ["prod"] }),
        loopbackEntry({ tags: [] }),
        projectEntry({ tags: ["prod"] }),
      ],
    });
    expect(migrated.providers.map((entry) => entry.kind)).toEqual([
      "s3",
      "loopback",
      "project",
    ]);
    for (const entry of migrated.providers) {
      expect("tags" in entry).toBe(false);
      expect("sessionTags" in entry).toBe(false);
    }
    expect(migrated.providers[0]).toEqual(s3Entry());
  });

  it("drops a stored tags key without turning it into sessionTags", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 2,
      providers: [
        s3Entry({ derivedFrom: "corp", sessionTags: ["prod"], tags: ["x"] }),
      ],
    });
    expect(migrated.providers[0]).toEqual(
      s3Entry({ derivedFrom: "corp", sessionTags: ["prod"] }),
    );
  });

  it("keeps an empty sessionTags list", () => {
    const settings = settingsOf(
      s3Entry({ derivedFrom: "corp", sessionTags: [] }),
    );
    expect(migrateProviderIntegrationSettings(settings)).toEqual(settings);
  });
});

describe("withSessionTags", () => {
  it("sets session tags on a copy without changing the input or the passed array", () => {
    const entry = s3Entry({ derivedFrom: "corp" });
    const passed = ["b", "a"];
    const result = withSessionTags(entry, passed);
    expect(result.sessionTags).toEqual(["b", "a"]);
    expect(result.sessionTags).not.toBe(passed);
    expect(result).not.toBe(entry);
    expect("sessionTags" in entry).toBe(false);
    passed.push("c");
    expect(result.sessionTags).toEqual(["b", "a"]);
  });

  it("keeps an empty list as a present key", () => {
    const result = withSessionTags(s3Entry({ derivedFrom: "corp" }), []);
    expect(result.sessionTags).toEqual([]);
  });

  it("removes the sessionTags key from a copy when given null", () => {
    const entry = s3Entry({ derivedFrom: "corp", sessionTags: ["prod"] });
    const result = withSessionTags(entry, null);
    expect("sessionTags" in result).toBe(false);
    expect(entry.sessionTags).toEqual(["prod"]);
  });
});

describe("tagged source refs", () => {
  it("gives every ref of an entry its own copy of its tags", () => {
    const refs = enabledProviderSources(settingsOf(s3Entry()));
    expect(refs).toEqual([
      {
        providerId: "s3-alpha000",
        providerName: "Production org",
        sourceKind: "identity-center",
        tags: ["production-org"],
      },
      {
        providerId: "s3-alpha000",
        providerName: "Production org",
        sourceKind: "s3",
        tags: ["production-org"],
      },
    ]);
    expect(refs[0].tags).not.toBe(refs[1].tags);
  });

  it("gives a local service ref the name tag", () => {
    expect(enabledProviderSources(settingsOf(loopbackEntry()))).toEqual([
      {
        providerId: "loopback-alpha000",
        providerName: "Local",
        sourceKind: "loopback",
        tags: ["local"],
      },
    ]);
  });

  it("gives defined sources the same tags", () => {
    const refs = definedProviderSources(
      settingsOf(s3Entry({ enabled: false })),
    );
    expect(refs.map((ref) => ref.tags)).toEqual([
      ["production-org"],
      ["production-org"],
    ]);
  });

  it("omits the tags key when the name has no usable characters", () => {
    for (const ref of enabledProviderSources(
      settingsOf(s3Entry({ name: "!!!" })),
    )) {
      expect("tags" in ref).toBe(false);
    }
  });

  it("omits the tags key when a linked entry has an empty sessionTags", () => {
    for (const ref of enabledProviderSources(
      settingsOf(s3Entry({ derivedFrom: "corp", sessionTags: [] })),
    )) {
      expect("tags" in ref).toBe(false);
    }
  });
});

describe("providerSourcesSignature", () => {
  it("reads the name tag of an unlinked entry", () => {
    expect(providerSourcesSignature(settingsOf(s3Entry()))).toBe(
      '[["s3-alpha000:identity-center",["production-org"]],["s3-alpha000:s3",["production-org"]]]',
    );
  });

  it("reads an empty session tag list of a linked entry as no tags", () => {
    expect(
      providerSourcesSignature(
        settingsOf(s3Entry({ derivedFrom: "corp", sessionTags: [] })),
      ),
    ).toBe('[["s3-alpha000:identity-center",[]],["s3-alpha000:s3",[]]]');
  });

  it("changes when an enabled linked entry's session tags change", () => {
    const before = providerSourcesSignature(
      settingsOf(s3Entry({ derivedFrom: "corp", sessionTags: ["prod"] })),
    );
    const after = providerSourcesSignature(
      settingsOf(s3Entry({ derivedFrom: "corp", sessionTags: ["staging"] })),
    );
    expect(after).not.toBe(before);
  });

  it("does not change when only a disabled provider's tags change", () => {
    const before = providerSourcesSignature(
      settingsOf(
        s3Entry({ enabled: false, derivedFrom: "corp", sessionTags: ["prod"] }),
      ),
    );
    const after = providerSourcesSignature(
      settingsOf(
        s3Entry({
          enabled: false,
          derivedFrom: "corp",
          sessionTags: ["staging"],
        }),
      ),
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
