import { describe, expect, it } from "vitest";

import { CachedSourceScript } from "../src/application/cached-source-script";
import type { ScriptRunner } from "../src/application/cached-source-script";
import { ConnectionConfigurationProvider } from "../src/application/connection-configuration-provider";
import type { ProviderSourceFetcher } from "../src/application/connection-configuration-provider";
import {
  IdentityCenterAssignmentsSource,
  oidcAssignments,
} from "../src/application/identity-center-assignments-source";
import type { IdentityCenterAccessToken } from "../src/application/identity-center-authorization-provider";
import type { ProviderSourceScriptResult } from "../src/application/configuration-provider-coordinator";
import {
  PROVIDER_SCHEMA_VERSION,
  sha256Hex,
  type ConfigCandidate,
  type ProviderFetchResult,
  type ProviderSourceIdentity,
} from "../src/domain/configuration-provider";
import {
  MAX_IDENTITY_CENTER_ACCOUNTS,
  validateIdentityCenterAssignments,
  type IdentityCenterAssignments,
} from "../src/domain/identity-center-assignments";
import type {
  IdentityCenterProtocolTransport,
  IdentityCenterTransportResult,
  ListAccountRolesRequest,
  ListAccountRolesResponse,
  ListAccountsRequest,
  ListAccountsResponse,
} from "../src/domain/identity-center-authorization";
import {
  enabledProviderSources,
  migrateProviderIntegrationSettings,
  providerEntryTarget,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import type { ScriptSource } from "../src/domain/script";
import { ChromeStorageScriptCacheRepository } from "../src/infrastructure/script-cache-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";

const deployment = {
  kind: "identity-center" as const,
  startUrl: "https://example.awsapps.com/start",
  oidcRegion: "ap-northeast-1",
};

const connection = (
  overrides: Partial<Extract<ProviderEntry, { kind: "s3" }>> = {},
): Extract<ProviderEntry, { kind: "s3" }> => ({
  id: "s3-alpha000",
  name: "Production org",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "ap-northeast-1",
  bucket: "config-bucket",
  key: "workspace/config.ini",
  awsDeployment: deployment,
  fetchIdentity: {
    kind: "assignment",
    accountId: "123456789012",
    roleName: "ConfigReader",
  },
  derivedFrom: null,
  ...overrides,
});

const settingsOf = (
  ...providers: ProviderEntry[]
): ProviderIntegrationSettings => ({ schemaVersion: 2, providers });

class MemoryArea implements LocalOnlyArea {
  readonly __localOnly = true as const;
  value: Record<string, unknown> = {};

  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: this.value[key] } : {};
  }

  async set(items: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(items));
  }

  async remove(key: string): Promise<void> {
    delete this.value[key];
  }
}

// A source that answers with a payload of its own, or with a failure, so a
// connection can be driven through every combination the model allows.
const sourceFetcher = (
  sourceKind: "identity-center" | "s3" | "loopback",
  outcome: () => Promise<ProviderFetchResult>,
): ProviderSourceFetcher => ({ sourceKind, fetch: () => outcome() });

// What each kind of source says about the object it read. A real source stamps
// this itself, and the pipeline decides how to read a payload from it, so a
// fixture that left it off would be testing the manual INI path.
const identityOf = (
  sourceKind: "identity-center" | "s3" | "loopback",
): ProviderSourceIdentity => {
  switch (sourceKind) {
    case "identity-center":
      return {
        kind: "identity-center",
        startUrl: deployment.startUrl,
        region: "ap-northeast-1",
      };
    case "s3":
      return {
        kind: "s3",
        region: "ap-northeast-1",
        bucket: "config-bucket",
        key: "workspace/config.ini",
      };
    case "loopback":
      return { kind: "loopback", endpoint: "http://127.0.0.1:8787/config" };
  }
};

const candidateOf = async (
  providerId: string,
  sourceText: string,
  sourceKind: "identity-center" | "s3" | "loopback",
): Promise<ConfigCandidate> => ({
  schemaVersion: PROVIDER_SCHEMA_VERSION,
  providerId,
  candidateId: `candidate-${sourceText.length}`,
  sourceText,
  digestSha256: await sha256Hex(sourceText),
  providerRevision: `revision-${sourceText.length}`,
  fetchedAt: 1_753_574_400_000,
  sourceIdentity: identityOf(sourceKind),
});

const payloadSource = (
  sourceKind: "identity-center" | "s3",
  providerId: string,
  text: string,
): ProviderSourceFetcher =>
  sourceFetcher(sourceKind, async () => ({
    kind: "candidate",
    candidate: await candidateOf(providerId, text, sourceKind),
  }));

// The listing the Identity Center source publishes, as its own JSON. It is
// spelled out here because the pipeline reads it: a payload that is not one
// reaches the script as no assignments at all, which would make the assertion
// below pass for the wrong reason.
const assignmentsPayload = JSON.stringify({
  schemaVersion: 1,
  kind: "identity-center-assignments",
  startUrl: deployment.startUrl,
  region: "ap-northeast-1",
  fetchedAt: 1_753_574_400_000,
  truncated: false,
  accounts: [
    {
      accountId: "111111111111",
      accountName: "Production",
      emailAddress: "aws+prod@example.test",
      roles: ["AdministratorAccess"],
      truncated: false,
    },
  ],
});

const authorization = {
  connect: async () => ({ kind: "connected" as const, authRuntime: null }),
  disconnect: async () => undefined,
};

// Runs one fetch of one connection all the way into the collection a script
// would be handed, which is the only place the whole contract is visible.
const collectedSources = async (
  provider: ConnectionConfigurationProvider,
  settings: ProviderIntegrationSettings,
): Promise<ScriptSource[]> => {
  const runs: ScriptSource[][] = [];
  const runner: ScriptRunner = {
    run: async (input): Promise<ProviderSourceScriptResult> => {
      runs.push(input.sources);
      return { ok: true, rawIni: "[profile p]\n" };
    },
  };
  const script = new CachedSourceScript(
    runner,
    new ChromeStorageScriptCacheRepository(new MemoryArea()),
    {
      scriptSha256: async () => "a".repeat(64),
      providerSources: async () => enabledProviderSources(settings),
    },
  );
  const result = await provider.fetchCandidate(null);
  if (result.kind !== "candidates" && result.kind !== "candidate")
    throw new Error(`Expected candidates, got ${result.kind}`);
  const candidates =
    result.kind === "candidate" ? [result.candidate] : result.candidates;
  await script.run(candidates);
  return runs[0] ?? [];
};

describe("a provider is a connection with selectable data sources", () => {
  it("contributes one entry per enabled source, each naming the provider, its name and its source kind", async () => {
    const entry = connection();
    const provider = new ConnectionConfigurationProvider(
      entry.id,
      entry.name,
      [
        payloadSource("identity-center", entry.id, assignmentsPayload),
        payloadSource("s3", entry.id, '{"roles":[]}'),
      ],
      authorization,
    );

    const sources = await collectedSources(provider, settingsOf(entry));

    expect(sources).toHaveLength(2);
    expect(
      sources.map((source) => [
        source.providerId,
        source.providerName,
        source.kind,
      ]),
    ).toEqual([
      ["s3-alpha000", "Production org", "identity-center"],
      ["s3-alpha000", "Production org", "s3"],
    ]);
    // Each entry carries the payload of the source that produced it, in the
    // form that source's kind is handed over in: a listing arrives read, an
    // object arrives as the bytes it was published as.
    const [listing, object] = sources;
    if (listing.kind !== "identity-center" || object.kind !== "s3") {
      throw new Error("Expected the Identity Center entry, then the S3 entry");
    }
    expect(listing.assignments).toEqual([
      {
        accountId: "111111111111",
        accountName: "Production",
        emailAddress: "aws+prod@example.test",
        roles: ["AdministratorAccess"],
      },
    ]);
    expect(object.text).toBe('{"roles":[]}');
  });

  it("contributes exactly one entry when only one source is enabled", async () => {
    const entry = connection({ sources: ["identity-center"] });
    const provider = new ConnectionConfigurationProvider(
      entry.id,
      entry.name,
      [payloadSource("identity-center", entry.id, assignmentsPayload)],
      authorization,
    );

    const sources = await collectedSources(provider, settingsOf(entry));

    expect(sources).toHaveLength(1);
    expect(sources[0].kind).toBe("identity-center");
    expect(sources[0].providerName).toBe("Production org");
  });

  it("contributes nothing at all when the provider is disabled", () => {
    const disabled = connection({ enabled: false });
    expect(enabledProviderSources(settingsOf(disabled))).toEqual([]);
    // And a second, enabled provider is unaffected by its neighbour being off.
    const enabled = connection({
      id: "s3-beta0000",
      name: "Sandbox org",
      sources: ["s3"],
    });
    expect(enabledProviderSources(settingsOf(disabled, enabled))).toEqual([
      {
        providerId: "s3-beta0000",
        providerName: "Sandbox org",
        sourceKind: "s3",
        tags: ["sandbox-org"],
      },
    ]);
  });

  it("keeps the payload of the source that answered when its neighbour fails", async () => {
    const entry = connection();
    const provider = new ConnectionConfigurationProvider(
      entry.id,
      entry.name,
      [
        sourceFetcher("identity-center", async () => ({
          kind: "failed",
          code: "TIMEOUT",
        })),
        payloadSource("s3", entry.id, '{"roles":[]}'),
      ],
      authorization,
      () => undefined,
    );

    const result = await provider.fetchCandidate(null);

    expect(result.kind).toBe("candidates");
    if (result.kind !== "candidates") throw new Error("unreachable");
    // The half that worked is still there, and the half that did not is named
    // rather than swallowed.
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0].sourceIdentity?.kind).toBe("s3");
    expect(result.failures).toEqual([
      { sourceKind: "identity-center", code: "TIMEOUT" },
    ]);
  });

  it("attributes every source failure to the provider and to the source", async () => {
    const entry = connection();
    const failures: Array<[string, string]> = [];
    const provider = new ConnectionConfigurationProvider(
      entry.id,
      entry.name,
      [
        sourceFetcher("identity-center", async () => ({
          kind: "failed",
          code: "TIMEOUT",
        })),
        sourceFetcher("s3", async () => ({ kind: "auth-failed" })),
      ],
      authorization,
      (sourceKind, code) => failures.push([sourceKind, code]),
    );

    const result = await provider.fetchCandidate(null);

    expect(failures).toEqual([
      ["identity-center", "TIMEOUT"],
      ["s3", "AUTH_FAILED"],
    ]);
    // Nothing could be read at all, and a lost session outranks a transport
    // miss: only a sign-in fixes it, and no number of retries is a sign-in.
    expect(result.kind).toBe("auth-failed");
  });
});

// A transport that serves scripted pages, so the paging loop is exercised for
// real rather than asserted about.
class ListingTransport implements IdentityCenterProtocolTransport {
  readonly accountRequests: ListAccountsRequest[] = [];
  readonly roleRequests: ListAccountRolesRequest[] = [];

  constructor(
    private readonly accountPages: ListAccountsResponse[],
    private readonly rolePages: Record<string, ListAccountRolesResponse[]>,
  ) {}

  async registerClient(): Promise<never> {
    throw new Error("The listing never registers a client.");
  }

  async createToken(): Promise<never> {
    throw new Error("The listing never starts a sign-in.");
  }

  async getRoleCredentials(): Promise<never> {
    throw new Error("The listing never asks for credentials.");
  }

  async listAccounts(
    request: ListAccountsRequest,
  ): Promise<IdentityCenterTransportResult<ListAccountsResponse>> {
    this.accountRequests.push({ ...request });
    const page = this.accountPages[this.accountRequests.length - 1];
    return page === undefined
      ? { ok: false, code: "RESPONSE_INVALID" }
      : { ok: true, value: page };
  }

  async listAccountRoles(
    request: ListAccountRolesRequest,
  ): Promise<IdentityCenterTransportResult<ListAccountRolesResponse>> {
    this.roleRequests.push({ ...request });
    const pages = this.rolePages[request.accountId] ?? [];
    const index = this.roleRequests.filter(
      (entry) => entry.accountId === request.accountId,
    ).length;
    const page = pages[index - 1];
    return page === undefined
      ? { ok: false, code: "RESPONSE_INVALID" }
      : { ok: true, value: page };
  }
}

const tokens = (
  token: IdentityCenterAccessToken = {
    ok: true,
    accessToken: "sanitized-access-token",
    region: "ap-northeast-1",
    startUrl: deployment.startUrl,
  },
) => ({ accessToken: async () => token });

const assignmentsOf = (
  result: ProviderFetchResult,
): IdentityCenterAssignments => {
  if (result.kind !== "candidate")
    throw new Error(`Expected a candidate, got ${result.kind}`);
  const parsed: unknown = JSON.parse(result.candidate.sourceText);
  if (!validateIdentityCenterAssignments(parsed))
    throw new Error("The payload does not match its own documented shape.");
  return parsed;
};

describe("the Identity Center source", () => {
  it("produces one payload holding every account with its roles, across pages", async () => {
    const transport = new ListingTransport(
      [
        {
          accountList: [
            {
              accountId: "111111111111",
              accountName: "Production",
              emailAddress: "aws+prod@example.test",
            },
          ],
          nextToken: "page-2",
        },
        {
          accountList: [
            {
              accountId: "222222222222",
              accountName: "Sandbox",
              emailAddress: "aws+sandbox@example.test",
            },
          ],
          nextToken: null,
        },
      ],
      {
        "111111111111": [
          {
            roleList: [
              { accountId: "111111111111", roleName: "AdministratorAccess" },
            ],
            nextToken: "roles-2",
          },
          {
            roleList: [
              { accountId: "111111111111", roleName: "ReadOnlyAccess" },
            ],
            nextToken: null,
          },
        ],
        "222222222222": [
          {
            roleList: [{ accountId: "222222222222", roleName: "Developer" }],
            nextToken: null,
          },
        ],
      },
    );
    const source = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      oidcAssignments(tokens(), transport),
      () => 1_753_574_400_000,
    );

    const result = await source.fetch();
    const assignments = assignmentsOf(result);
    if (result.kind !== "candidate") throw new Error("Expected a candidate");

    // ONE entry for the whole organisation, not one per account.
    expect(assignments.kind).toBe("identity-center-assignments");
    expect(assignments.region).toBe("ap-northeast-1");
    expect(assignments.startUrl).toBe(deployment.startUrl);
    expect(assignments.truncated).toBe(false);
    expect(assignments.accounts).toEqual([
      {
        accountId: "111111111111",
        accountName: "Production",
        emailAddress: "aws+prod@example.test",
        roles: ["AdministratorAccess", "ReadOnlyAccess"],
        truncated: false,
      },
      {
        accountId: "222222222222",
        accountName: "Sandbox",
        emailAddress: "aws+sandbox@example.test",
        roles: ["Developer"],
        truncated: false,
      },
    ]);
    // Both listings paginate, and the continuation token is actually carried.
    expect(
      transport.accountRequests.map((request) => request.nextToken),
    ).toEqual([null, "page-2"]);
    expect(
      transport.roleRequests
        .filter((request) => request.accountId === "111111111111")
        .map((request) => request.nextToken),
    ).toEqual([null, "roles-2"]);
    expect(result.candidate.sourceText).toBe(
      JSON.stringify({
        schemaVersion: 1,
        kind: "identity-center-assignments",
        startUrl: deployment.startUrl,
        region: "ap-northeast-1",
        fetchedAt: 1_753_574_400_000,
        truncated: false,
        accounts: [
          {
            accountId: "111111111111",
            accountName: "Production",
            emailAddress: "aws+prod@example.test",
            roles: ["AdministratorAccess", "ReadOnlyAccess"],
            truncated: false,
          },
          {
            accountId: "222222222222",
            accountName: "Sandbox",
            emailAddress: "aws+sandbox@example.test",
            roles: ["Developer"],
            truncated: false,
          },
        ],
      }),
    );
    expect(result.candidate.candidateId).toBe(
      `ic:${result.candidate.digestSha256.slice(0, 32)}:1753574400000`,
    );
  });

  it("reads roles through the assignments gateway by the account's rolesRef and keeps the payload to the documented keys", async () => {
    const roleRequests: {
      rolesRef: string;
      accountId: string;
      maxResults: number;
      nextToken: string | null;
    }[] = [];
    const source = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      {
        assignmentsAccess: async () => ({
          ok: true,
          region: "ap-northeast-1",
          startUrl: deployment.startUrl,
          listAccounts: async () => ({
            ok: true,
            value: {
              accounts: [
                {
                  accountId: "210987654321",
                  accountName: null,
                  emailAddress: null,
                  rolesRef: "ins-example0000000001",
                },
              ],
              nextToken: null,
            },
          }),
          listRoles: async (request) => {
            roleRequests.push({ ...request });
            return {
              ok: true,
              value: {
                roleNames: ["ExampleRole", "ExampleRole", "ExampleReadOnly"],
                nextToken: null,
              },
            };
          },
        }),
      },
      () => 1_753_574_400_000,
    );

    const assignments = assignmentsOf(await source.fetch());

    expect(roleRequests).toEqual([
      {
        rolesRef: "ins-example0000000001",
        accountId: "210987654321",
        maxResults: 100,
        nextToken: null,
      },
    ]);
    expect(assignments.accounts).toEqual([
      {
        accountId: "210987654321",
        accountName: "",
        emailAddress: "",
        roles: ["ExampleRole", "ExampleReadOnly"],
        truncated: false,
      },
    ]);
  });

  it("stops at a failed account listing with that code and never reads roles", async () => {
    let roleReads = 0;
    const source = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      {
        assignmentsAccess: async () => ({
          ok: true,
          region: "ap-northeast-1",
          startUrl: deployment.startUrl,
          listAccounts: async () => ({ ok: false, code: "TIMEOUT" }),
          listRoles: async () => {
            roleReads += 1;
            return { ok: true, value: { roleNames: [], nextToken: null } };
          },
        }),
      },
      () => 1_753_574_400_000,
    );

    expect(await source.fetch()).toEqual({ kind: "failed", code: "TIMEOUT" });
    expect(roleReads).toBe(0);
  });

  it("maps the OIDC listings to the assignments shape and keeps only the account's own roles", async () => {
    const transport = new ListingTransport(
      [{ accountList: [{ accountId: "111111111111" }], nextToken: null }],
      {
        "111111111111": [
          {
            roleList: [
              { accountId: "111111111111", roleName: "Developer" },
              { accountId: "222222222222", roleName: "Foreign" },
            ],
            nextToken: null,
          },
        ],
      },
    );
    const source = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      oidcAssignments(tokens(), transport),
      () => 1_753_574_400_000,
    );

    const assignments = assignmentsOf(await source.fetch());

    expect(assignments.accounts).toEqual([
      {
        accountId: "111111111111",
        accountName: "",
        emailAddress: "",
        roles: ["Developer"],
        truncated: false,
      },
    ]);
    expect(transport.roleRequests[0]).toMatchObject({
      accountId: "111111111111",
      accessToken: "sanitized-access-token",
      region: "ap-northeast-1",
    });
  });

  it("bounds the total work and says so instead of presenting a prefix as the whole truth", async () => {
    const accountList = Array.from({ length: 3 }, (_unused, index) => ({
      accountId: `10000000000${index}`,
      accountName: `Account ${index}`,
      emailAddress: `aws+${index}@example.test`,
    }));
    const rolePages: Record<string, ListAccountRolesResponse[]> = {};
    for (const account of accountList)
      rolePages[account.accountId] = [
        {
          roleList: [{ accountId: account.accountId, roleName: "ReadOnly" }],
          nextToken: null,
        },
      ];
    const transport = new ListingTransport(
      [{ accountList, nextToken: "more" }],
      rolePages,
    );
    const source = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      oidcAssignments(tokens(), transport),
      () => 1_753_574_400_000,
      2,
    );

    const assignments = assignmentsOf(await source.fetch());

    expect(assignments.accounts).toHaveLength(2);
    expect(assignments.truncated).toBe(true);
    // The bound stopped the run, so the third account was never asked about.
    expect(transport.roleRequests).toHaveLength(2);
    expect(MAX_IDENTITY_CENTER_ACCOUNTS).toBeGreaterThan(2);
  });

  it("reports an expired session as an authorization failure and anything else as its own code", async () => {
    const transport = new ListingTransport([], {});
    const expired = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      oidcAssignments(
        tokens({ ok: false, code: "AUTHORIZATION_EXPIRED" }),
        transport,
      ),
    );
    expect(await expired.fetch()).toEqual({ kind: "auth-failed" });

    const offline = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      oidcAssignments(tokens({ ok: false, code: "TIMEOUT" }), transport),
    );
    expect(await offline.fetch()).toEqual({ kind: "failed", code: "TIMEOUT" });
  });
});

describe("migrating a stored provider that WAS one source", () => {
  it("becomes a connection with the S3 source enabled and nothing else changes", () => {
    // Exactly what a build before this change wrote: no sources field at all,
    // and an account and a role still inside the deployment.
    const stored = {
      schemaVersion: 2,
      providers: [
        {
          id: "s3-alpha000",
          name: "Production org",
          kind: "s3",
          enabled: true,
          region: "ap-northeast-1",
          bucket: "config-bucket",
          key: "workspace/config.ini",
          awsDeployment: {
            ...deployment,
            accountId: "123456789012",
            roleName: "ConfigReader",
          },
        },
      ],
    };
    // It is not valid as it stands — the field is required now — which is
    // exactly why the read path has to migrate it rather than reject it.
    expect(validateProviderIntegrationSettings(stored)).toBe(false);

    const migrated = migrateProviderIntegrationSettings(stored);

    expect(validateProviderIntegrationSettings(migrated)).toBe(true);
    expect(migrated.providers).toHaveLength(1);
    const entry = migrated.providers[0];
    if (entry.kind !== "s3") throw new Error("Expected the S3 connection");
    expect(entry.sources).toEqual(["s3"]);
    // Nothing else moved: the id keys the session and the stored payload, so a
    // migration that changed it would cost the user a sign-in and a fetch.
    expect(entry.id).toBe("s3-alpha000");
    expect(entry.name).toBe("Production org");
    expect(entry.enabled).toBe(true);
    expect(entry.bucket).toBe("config-bucket");
    expect(entry.key).toBe("workspace/config.ini");
    expect(entry.awsDeployment).toEqual(deployment);
    // The account and the role were never part of the connection: they say
    // which identity the object is read as, and that is where they went.
    expect(entry.fetchIdentity).toEqual({
      kind: "assignment",
      accountId: "123456789012",
      roleName: "ConfigReader",
    });
    // And it still contributes exactly the one source it always did.
    expect(enabledProviderSources(migrated)).toEqual([
      {
        providerId: "s3-alpha000",
        providerName: "Production org",
        sourceKind: "s3",
        tags: ["production-org"],
      },
    ]);
    expect(providerEntryTarget(entry)).toBe(
      "s3://config-bucket/workspace/config.ini",
    );
  });

  it("keeps a provider whose S3 source is off without an S3 address at all", () => {
    const entry = connection({
      sources: ["identity-center"],
      region: "",
      bucket: "",
      key: "",
    });
    expect(validateProviderIntegrationSettings(settingsOf(entry))).toBe(true);
    expect(providerEntryTarget(entry)).toBe(deployment.startUrl);
    // A half-filled address is still refused: an entry either has an exact
    // object or has none.
    expect(
      validateProviderIntegrationSettings(
        settingsOf({ ...entry, bucket: "config-bucket" }),
      ),
    ).toBe(false);
  });
});
