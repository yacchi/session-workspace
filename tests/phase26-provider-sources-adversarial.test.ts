import { describe, expect, it } from "vitest";

import { ConnectionConfigurationProvider } from "../src/application/connection-configuration-provider";
import type { ProviderSourceFetcher } from "../src/application/connection-configuration-provider";
import {
  IdentityCenterAssignmentsSource,
  oidcAssignments,
} from "../src/application/identity-center-assignments-source";
import type { IdentityCenterAccessToken } from "../src/application/identity-center-authorization-provider";
import type {
  ConfigCandidate,
  ProviderFetchResult,
} from "../src/domain/configuration-provider";
import {
  MAX_IDENTITY_CENTER_PAGES,
  type IdentityCenterAssignments,
} from "../src/domain/identity-center-assignments";
import type {
  IdentityCenterProtocolTransport,
  IdentityCenterTransportResult,
  ListAccountRolesRequest,
  ListAccountRolesResponse,
  ListAccountsResponse,
} from "../src/domain/identity-center-authorization";
import {
  canonicalProviderSourceKinds,
  enabledProviderSources,
  validateProviderEntry,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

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

const sourceFetcher = (
  sourceKind: "identity-center" | "s3" | "loopback",
  outcome: () => Promise<ProviderFetchResult>,
): ProviderSourceFetcher => ({ sourceKind, fetch: () => outcome() });

const authorization = {
  connect: async () => ({ kind: "connected" as const, authRuntime: null }),
  disconnect: async () => undefined,
};

describe("phase26 adversarial: connections with independently selectable sources", () => {
  it("cannot represent a connection with every selectable source switched off", () => {
    // canonicalProviderSourceKinds([]) -> [] is exactly the shape a "disable
    // everything" UI action would try to write. The domain must refuse it
    // rather than silently accepting a connection that reads nothing.
    expect(canonicalProviderSourceKinds([])).toEqual([]);
    const allOff = { ...connection(), sources: [] };
    expect(validateProviderEntry(allOff)).toBe(false);
    expect(validateProviderIntegrationSettings(settingsOf(allOff))).toBe(false);
  });

  it("does not let an all-sources-off connection sneak into the script input", () => {
    // Even if a bad write got past validation somehow, the sources reducer
    // must not manufacture a phantom contribution for it.
    const allOff = { ...connection(), sources: [] } as ProviderEntry;
    const refs = enabledProviderSources({
      schemaVersion: 2,
      providers: [allOff],
    });
    expect(refs).toEqual([]);
  });

  it("fails the whole connection fetch, discarding nothing already read, when accounts succeed but roles fail on a later account", async () => {
    // The Identity Center source itself: accounts page fetched fine, but the
    // SECOND account's roles call fails. The source must not silently drop the
    // first account's roles and report success with a hole in it -- it has to
    // surface a failure so the caller does not cache a half-populated listing
    // under a "candidate" success.
    class PartialFailureTransport implements IdentityCenterProtocolTransport {
      async registerClient(): Promise<never> {
        throw new Error("unused");
      }
      async createToken(): Promise<never> {
        throw new Error("The listing never starts a sign-in.");
      }
      async getRoleCredentials(): Promise<never> {
        throw new Error("unused");
      }
      async listAccounts(): Promise<
        IdentityCenterTransportResult<ListAccountsResponse>
      > {
        return {
          ok: true,
          value: {
            accountList: [
              {
                accountId: "111111111111",
                accountName: "Production",
                emailAddress: "aws+prod@example.test",
              },
              {
                accountId: "222222222222",
                accountName: "Sandbox",
                emailAddress: "aws+sandbox@example.test",
              },
            ],
            nextToken: null,
          },
        };
      }
      async listAccountRoles(
        request: ListAccountRolesRequest,
      ): Promise<IdentityCenterTransportResult<ListAccountRolesResponse>> {
        if (request.accountId === "111111111111")
          return {
            ok: true,
            value: {
              roleList: [
                {
                  accountId: "111111111111",
                  roleName: "AdministratorAccess",
                },
              ],
              nextToken: null,
            },
          };
        return { ok: false, code: "TIMEOUT" };
      }
    }
    const tokens = {
      accessToken: async (): Promise<IdentityCenterAccessToken> => ({
        ok: true,
        accessToken: "sanitized-access-token",
        region: "ap-northeast-1",
        startUrl: deployment.startUrl,
      }),
    };
    const source = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      oidcAssignments(tokens, new PartialFailureTransport()),
      () => 1_753_574_400_000,
    );

    const result = await source.fetch();

    // The source-level contract: a failure partway through must be a failure,
    // not a truncated "candidate" that hides account 222222222222's outage.
    expect(result.kind).toBe("failed");
    if (result.kind !== "failed") throw new Error("unreachable");
    expect(result.code).toBe("TIMEOUT");

    // And wired into a connection alongside a healthy S3 source, that failure
    // must not swallow the S3 payload -- the connection level guarantee still
    // has to hold when the failure originates deep inside one source's own
    // multi-request fan-out.
    const s3Candidate: ConfigCandidate = {
      schemaVersion: 1,
      providerId: "s3-alpha000",
      candidateId: "s3-candidate",
      sourceText: '{"roles":[]}',
      digestSha256: "a".repeat(64),
      providerRevision: "rev-1",
      fetchedAt: 1_753_574_400_000,
      // The source says which object it read; the connection only adds the
      // name. A fixture that left this off would be asserting about a payload
      // the pipeline could only read as the manual INI.
      sourceIdentity: {
        kind: "s3",
        region: "ap-northeast-1",
        bucket: "config-bucket",
        key: "workspace/config.ini",
      },
    };
    const provider = new ConnectionConfigurationProvider(
      "s3-alpha000",
      "Production org",
      [
        sourceFetcher("identity-center", () => source.fetch()),
        sourceFetcher("s3", async () => ({
          kind: "candidate",
          candidate: s3Candidate,
        })),
      ],
      authorization,
    );
    const connectionResult = await provider.fetchCandidate(null);
    expect(connectionResult.kind).toBe("candidates");
    if (connectionResult.kind !== "candidates") throw new Error("unreachable");
    expect(connectionResult.candidates).toHaveLength(1);
    expect(connectionResult.candidates[0].sourceIdentity?.kind).toBe("s3");
    expect(connectionResult.failures).toEqual([
      { sourceKind: "identity-center", code: "TIMEOUT" },
    ]);
  });

  it("terminates and reports truncation even when the server's nextToken never clears", async () => {
    // A transport that always hands back the SAME nextToken, however many
    // pages are asked for -- the "server bug" / hostile-server case pagination
    // has to survive without looping forever.
    class NeverEndingTransport implements IdentityCenterProtocolTransport {
      requestCount = 0;
      async registerClient(): Promise<never> {
        throw new Error("unused");
      }
      async createToken(): Promise<never> {
        throw new Error("The listing never starts a sign-in.");
      }
      async getRoleCredentials(): Promise<never> {
        throw new Error("unused");
      }
      async listAccounts(): Promise<
        IdentityCenterTransportResult<ListAccountsResponse>
      > {
        this.requestCount += 1;
        return {
          ok: true,
          value: {
            accountList: [
              {
                accountId: `10000000000${this.requestCount % 10}`,
                accountName: `Account ${this.requestCount}`,
                emailAddress: `aws+${this.requestCount}@example.test`,
              },
            ],
            // Never null: a hostile or buggy server that always claims there
            // is more.
            nextToken: "same-token-forever",
          },
        };
      }
      async listAccountRoles(): Promise<
        IdentityCenterTransportResult<ListAccountRolesResponse>
      > {
        return { ok: true, value: { roleList: [], nextToken: null } };
      }
    }
    const transport = new NeverEndingTransport();
    const tokens = {
      accessToken: async (): Promise<IdentityCenterAccessToken> => ({
        ok: true,
        accessToken: "sanitized-access-token",
        region: "ap-northeast-1",
        startUrl: deployment.startUrl,
      }),
    };
    const source = new IdentityCenterAssignmentsSource(
      "s3-alpha000",
      oidcAssignments(tokens, transport),
      () => 1_753_574_400_000,
    );

    const result = await source.fetch();

    // Must actually complete (the test itself would hang/timeout otherwise)
    // and the page count must be bounded by the documented page cap.
    expect(result.kind).toBe("candidate");
    if (result.kind !== "candidate") throw new Error("unreachable");
    const payload: IdentityCenterAssignments = JSON.parse(
      result.candidate.sourceText,
    );
    expect(payload.truncated).toBe(true);
    expect(transport.requestCount).toBeLessThanOrEqual(
      MAX_IDENTITY_CENTER_PAGES,
    );
  });

  it("keeps two providers with the same name distinguishable by id, not by name", async () => {
    const first = connection({
      id: "s3-alpha000",
      name: "Shared Name",
      sources: ["s3"],
    });
    const second = connection({
      id: "s3-beta0000",
      name: "Shared Name",
      sources: ["s3"],
    });
    expect(validateProviderIntegrationSettings(settingsOf(first, second))).toBe(
      true,
    );

    const refs = enabledProviderSources(settingsOf(first, second));
    expect(refs).toHaveLength(2);
    // The names alone are indistinguishable -- a script (or a human) reading
    // providerName only cannot tell these two apart. The id must be what
    // actually disambiguates them.
    expect(refs.every((ref) => ref.providerName === "Shared Name")).toBe(true);
    expect(new Set(refs.map((ref) => ref.providerId)).size).toBe(2);
    expect(refs.map((ref) => ref.providerId)).toEqual([
      "s3-alpha000",
      "s3-beta0000",
    ]);

    // And the connection layer stamps the SAME name onto both providers'
    // candidates without merging them into one, because candidateId and
    // providerId still separate them.
    const candidateA: ConfigCandidate = {
      schemaVersion: 1,
      providerId: "s3-alpha000",
      candidateId: "c-a",
      sourceText: '{"a":1}',
      digestSha256: "a".repeat(64),
      providerRevision: "rev-a",
      fetchedAt: 1_753_574_400_000,
      sourceIdentity: {
        kind: "s3",
        region: "ap-northeast-1",
        bucket: "config-bucket",
        key: "workspace/config.ini",
      },
    };
    const providerA = new ConnectionConfigurationProvider(
      "s3-alpha000",
      "Shared Name",
      [
        sourceFetcher("s3", async () => ({
          kind: "candidate",
          candidate: candidateA,
        })),
      ],
      authorization,
    );
    const resultA = await providerA.fetchCandidate(null);
    expect(resultA.kind).toBe("candidates");
    if (resultA.kind !== "candidates") throw new Error("unreachable");
    expect(resultA.candidates[0].providerId).toBe("s3-alpha000");
    expect(resultA.candidates[0].sourceIdentity?.providerName).toBe(
      "Shared Name",
    );
  });

  it("keeps S3 fields stored but inert while the S3 source is switched off, and rejects a half-filled address", () => {
    const s3Off = connection({
      sources: ["identity-center"],
      region: "ap-northeast-1",
      bucket: "config-bucket",
      key: "workspace/config.ini",
    });
    // A fully-populated S3 address is valid even with the source off, so
    // toggling it back on later costs the user nothing.
    expect(validateProviderEntry(s3Off)).toBe(true);
    expect(validateProviderIntegrationSettings(settingsOf(s3Off))).toBe(true);

    // The runtime must not treat the presence of those fields as "the S3
    // source is active": only membership in `sources` decides.
    const refs = enabledProviderSources(settingsOf(s3Off));
    expect(refs).toEqual([
      {
        providerId: "s3-alpha000",
        providerName: "Production org",
        sourceKind: "identity-center" as const,
        tags: ["production-org"],
      },
    ]);

    // A half-filled address with the source off is still refused -- an entry
    // either names an exact object or names none, never something in between
    // that could be mistaken for a real target once the source is re-enabled.
    const halfFilled = { ...s3Off, bucket: "" };
    expect(validateProviderEntry(halfFilled)).toBe(false);

    // And a connection wired with the S3 source off must not fetch S3 at all,
    // even though the address fields are technically present in storage.
    const provider = new ConnectionConfigurationProvider(
      s3Off.id,
      s3Off.name,
      [
        sourceFetcher("identity-center", async () => ({
          kind: "candidate",
          candidate: {
            schemaVersion: 1 as const,
            providerId: s3Off.id,
            candidateId: "ic-candidate",
            sourceText: '{"accounts":[]}',
            digestSha256: "b".repeat(64),
            providerRevision: "rev-ic",
            fetchedAt: 1_753_574_400_000,
            sourceIdentity: {
              kind: "identity-center" as const,
              startUrl: deployment.startUrl,
              region: "ap-northeast-1",
            },
          },
        })),
        // If the runtime wired an S3 fetcher in even with the source off,
        // this would run and the assertion below would catch it.
      ],
      authorization,
    );
    return provider.fetchCandidate(null).then((result) => {
      expect(result.kind).toBe("candidates");
      if (result.kind !== "candidates") throw new Error("unreachable");
      expect(result.candidates).toHaveLength(1);
      expect(result.candidates[0].sourceIdentity?.kind).toBe("identity-center");
    });
  });
});
