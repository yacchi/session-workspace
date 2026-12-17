import { describe, expect, it } from "vitest";

import {
  sanitizeProviderFailureCode,
  validateProviderSourceIdentity,
} from "../src/domain/configuration-provider";
import {
  definedProviderSources,
  generateProviderEntryId,
  migrateProviderIntegrationSettings,
  providerEntrySourceKinds,
  providerEntryTarget,
  providerEntryTargets,
  readPeerProviderIntegrationSettings,
  validateProviderEntry,
  type ProviderEntry,
} from "../src/domain/provider-integration";
import { CONNECTED_ACCOUNTS_URL } from "../src/domain/project-entry";
import { providerNameTag } from "../src/domain/provider-name-tag";

const project = {
  id: "projects",
  name: "Projects",
  kind: "project",
  enabled: true,
} as const satisfies ProviderEntry;

const alpha = (): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-alpha000",
  name: "Alpha",
  kind: "s3",
  sources: ["s3"],
  enabled: true,
  region: "ap-northeast-1",
  bucket: "alpha-config-bucket",
  key: "workspace/config.json",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://alpha.awsapps.com/start",
    oidcRegion: "ap-northeast-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "000000000000",
    roleName: "AlphaRole",
  },
  derivedFrom: null,
});

const loop = {
  id: "projects",
  name: "Local",
  kind: "loopback",
  enabled: true,
  endpoint: "http://127.0.0.1:47123/config",
} as const;

describe("project provider entry validation", () => {
  it("accepts the project entry with the fixed id, enabled or not", () => {
    expect(validateProviderEntry(project)).toBe(true);
    expect(validateProviderEntry({ ...project, enabled: false })).toBe(true);
  });

  it("rejects a project entry with extra keys, another id, a bad name or a non-boolean enabled", () => {
    expect(validateProviderEntry({ ...project, endpoint: "x" })).toBe(false);
    expect(validateProviderEntry({ ...project, sources: ["project"] })).toBe(
      false,
    );
    expect(validateProviderEntry({ ...project, id: "project-abc12345" })).toBe(
      false,
    );
    expect(validateProviderEntry({ ...project, name: "" })).toBe(false);
    expect(validateProviderEntry({ ...project, enabled: "yes" })).toBe(false);
  });

  it("keeps an s3 or loopback entry whose id is projects", () => {
    expect(validateProviderEntry({ ...alpha(), id: "projects" })).toBe(true);
    expect(validateProviderEntry(loop)).toBe(true);
  });
});

describe("project provider entry migration", () => {
  it("keeps a stored project entry through both migration paths", () => {
    const settings = { schemaVersion: 2, providers: [project] };
    expect(migrateProviderIntegrationSettings(settings)).toEqual(settings);
    expect(readPeerProviderIntegrationSettings(settings)).toEqual(settings);
  });

  it("keeps a project entry beside an unknown kind that is dropped", () => {
    const stored = {
      schemaVersion: 2,
      providers: [
        { kind: "future-kind", id: "x", name: "X", enabled: true },
        project,
      ],
    };
    expect(migrateProviderIntegrationSettings(stored)).toEqual({
      schemaVersion: 2,
      providers: [project],
    });
  });

  it("keeps a legacy s3 entry whose id is projects, with its id", () => {
    const migrated = migrateProviderIntegrationSettings({
      schemaVersion: 2,
      providers: [{ ...alpha(), id: "projects" }],
    });
    expect(migrated.providers[0]?.id).toBe("projects");
    expect(migrated.providers[0]?.kind).toBe("s3");
  });
});

describe("project provider entry id", () => {
  it("returns the fixed id for a project entry", () => {
    expect(generateProviderEntryId("project", [])).toBe("projects");
    expect(generateProviderEntryId("project", ["s3-alpha000"])).toBe(
      "projects",
    );
  });

  it("refuses the fixed id when any entry already holds it", () => {
    expect(() => generateProviderEntryId("project", ["projects"])).toThrow(
      "PROVIDER_ID_UNAVAILABLE",
    );
  });
});

describe("project provider entry sources and target", () => {
  it("reports the project source kind and the connected-accounts target", () => {
    expect(providerEntrySourceKinds(project)).toEqual(["project"]);
    expect(providerEntryTarget(project)).toBe(CONNECTED_ACCOUNTS_URL);
    expect(
      definedProviderSources({ schemaVersion: 2, providers: [project] }),
    ).toEqual([
      {
        providerId: "projects",
        providerName: "Projects",
        sourceKind: "project",
        tags: [providerNameTag(project.name) ?? ""],
      },
    ]);
  });

  it("orders identity-center before s3 targets", () => {
    const entry: Extract<ProviderEntry, { kind: "s3" }> = {
      ...alpha(),
      sources: ["identity-center", "s3"],
    };
    expect(providerEntryTargets(entry)).toEqual([
      "https://alpha.awsapps.com/start",
      "s3://alpha-config-bucket/workspace/config.json",
    ]);
    expect(providerEntryTarget(entry)).toBe(
      "https://alpha.awsapps.com/start · s3://alpha-config-bucket/workspace/config.json",
    );
  });
});

describe("project source identity and failure code", () => {
  it("accepts a project identity with an optional bounded name and no other key", () => {
    expect(validateProviderSourceIdentity({ kind: "project" })).toBe(true);
    expect(
      validateProviderSourceIdentity({
        kind: "project",
        providerName: "Projects",
      }),
    ).toBe(true);
    expect(
      validateProviderSourceIdentity({ kind: "project", endpoint: "x" }),
    ).toBe(false);
    expect(
      validateProviderSourceIdentity({
        kind: "project",
        providerName: "a".repeat(65),
      }),
    ).toBe(false);
  });

  it("keeps the signed-out code as a public failure code", () => {
    expect(sanitizeProviderFailureCode("PROJECT_SIGNED_OUT")).toBe(
      "PROJECT_SIGNED_OUT",
    );
  });
});
