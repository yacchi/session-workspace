import { describe, expect, it } from "vitest";

import {
  addableConnections,
  derivedProviderEntry,
  pendingIniProviders,
  refreshDerivedProviders,
} from "../src/domain/derived-identity-center-providers";
import {
  identityCenterConnectionsOfIni,
  type DerivedIdentityCenterConnection,
} from "../src/domain/identity-center-from-config";
import { parseIni, type ParsedIni } from "../src/domain/ini";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  validateProviderEntry,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const SESSION_LINES = [
  "[sso-session corp]",
  "sso_region = ap-northeast-1",
  "sso_start_url = https://example.awsapps.com/start",
];

const PROFILE_LINES = [
  "",
  "[profile prod]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = ReadOnly",
];

const S3_LINES = [
  "sws_s3_url = s3://example-config-bucket/users/{sso_user_name}/roles.ini",
  "sws_s3_profile = prod",
];

const ini = (sessionExtra: string[] = []): ParsedIni =>
  parseIni(
    [...SESSION_LINES, ...sessionExtra, ...PROFILE_LINES].join("\n"),
    "tolerant",
  );

const connectionOf = (
  sessionExtra: string[] = [],
): DerivedIdentityCenterConnection => {
  const found = identityCenterConnectionsOfIni(ini(sessionExtra)).find(
    (connection) => connection.sessionName === "corp",
  );
  if (found === undefined) {
    throw new Error("no session corp");
  }
  return found;
};

const NONE: ProviderIntegrationSettings = {
  schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
  providers: [],
};

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
  providers,
});

const fixedRandom = () => 0.5;

const names = (connections: DerivedIdentityCenterConnection[]): string[] =>
  connections.map((connection) => connection.sessionName);

const storedS3 = (sessionExtra: string[]) => {
  const entry = derivedProviderEntry(
    connectionOf(sessionExtra),
    [],
    fixedRandom,
  );
  if (entry.kind !== "s3") {
    throw new Error("expected an s3 entry");
  }
  return entry;
};

describe("derivedProviderEntry follows the session declarations", () => {
  it("keeps the identity-center base when the session declares nothing extra", () => {
    const entry = derivedProviderEntry(connectionOf(), [], fixedRandom);
    expect(entry).toMatchObject({
      sources: ["identity-center"],
      region: "",
      bucket: "",
      key: "",
      fetchIdentity: null,
      derivedFrom: "corp",
    });
    expect(entry).not.toHaveProperty("tags");
  });

  it("adds the s3 source and its address from the S3 lines", () => {
    const entry = derivedProviderEntry(connectionOf(S3_LINES), [], fixedRandom);
    expect(entry).toMatchObject({
      sources: ["identity-center", "s3"],
      region: "ap-northeast-1",
      bucket: "example-config-bucket",
      key: "users/{sso_user_name}/roles.ini",
      fetchIdentity: { kind: "profile", profileName: "prod" },
    });
  });

  it("uses only s3 when sws_sources names s3 alone", () => {
    const entry = derivedProviderEntry(
      connectionOf(["sws_sources = s3", ...S3_LINES]),
      [],
      fixedRandom,
    );
    expect(entry).toMatchObject({
      sources: ["s3"],
      region: "ap-northeast-1",
      bucket: "example-config-bucket",
      key: "users/{sso_user_name}/roles.ini",
      fetchIdentity: { kind: "profile", profileName: "prod" },
    });
    expect(validateProviderEntry(entry)).toBe(true);
  });

  it("keeps the address out when sws_sources names identity-center alone", () => {
    const entry = derivedProviderEntry(
      connectionOf(["sws_sources = identity-center", ...S3_LINES]),
      [],
      fixedRandom,
    );
    expect(entry).toMatchObject({
      sources: ["identity-center"],
      region: "",
      bucket: "",
      key: "",
      fetchIdentity: null,
    });
  });

  it("keeps both sources in canonical order when both are named", () => {
    const entry = derivedProviderEntry(
      connectionOf(["sws_sources = S3, identity-center", ...S3_LINES]),
      [],
      fixedRandom,
    );
    expect(entry).toMatchObject({
      sources: ["identity-center", "s3"],
      bucket: "example-config-bucket",
    });
  });

  it("keeps the declared tags in order", () => {
    const entry = derivedProviderEntry(
      connectionOf(["sws_tags = team-a, prod"]),
      [],
      fixedRandom,
    );
    expect(entry).toMatchObject({ tags: ["team-a", "prod"] });
  });

  it("drops the tags key when sws_tags is declared empty", () => {
    const entry = derivedProviderEntry(
      connectionOf(["sws_tags ="]),
      [],
      fixedRandom,
    );
    expect(entry).not.toHaveProperty("tags");
  });

  it("ignores sws_sources s3 without the S3 lines", () => {
    const entry = derivedProviderEntry(
      connectionOf(["sws_sources = s3"]),
      [],
      fixedRandom,
    );
    expect(entry).toMatchObject({
      sources: ["identity-center"],
      region: "",
      bucket: "",
      fetchIdentity: null,
    });
  });
});

describe("pending rows and addable sessions", () => {
  it("lists a bare session as addable, not pending", () => {
    expect(pendingIniProviders(NONE, ini())).toEqual([]);
    expect(names(addableConnections(NONE, ini()))).toEqual(["corp"]);
  });

  it("makes a session with only sws_tags a pending row", () => {
    const manual = ini(["sws_tags = team-a"]);
    expect(names(pendingIniProviders(NONE, manual))).toEqual(["corp"]);
    expect(addableConnections(NONE, manual)).toEqual([]);
  });

  it("makes a session with only sws_sources a pending row", () => {
    expect(
      names(pendingIniProviders(NONE, ini(["sws_sources = identity-center"]))),
    ).toEqual(["corp"]);
  });

  it.each([["sws_sources = s3"], ["sws_sources = ftp"], ["sws_sources = ,"]])(
    "does not make an unusable session pending: %s",
    (line) => {
      expect(pendingIniProviders(NONE, ini([line]))).toEqual([]);
    },
  );

  it("does not make an invalid S3 declaration pending without sws_sources", () => {
    expect(
      pendingIniProviders(NONE, ini(["sws_s3_url = not-a-location"])),
    ).toEqual([]);
  });
});

describe("refreshDerivedProviders follows the session declarations", () => {
  it("drops s3 from sources and keeps the stored address", () => {
    const stored = storedS3(S3_LINES);
    const result = refreshDerivedProviders(
      settingsOf([stored]),
      ini(["sws_sources = identity-center", ...S3_LINES]),
    );
    expect(result.updated).toEqual([stored.id]);
    expect(result.settings.providers[0]).toMatchObject({
      sources: ["identity-center"],
      region: stored.kind === "s3" ? stored.region : "",
      bucket: stored.kind === "s3" ? stored.bucket : "",
      fetchIdentity: stored.kind === "s3" ? stored.fetchIdentity : null,
    });
  });

  it("keeps tags the editor set when the session has no sws_tags", () => {
    const stored = { ...storedS3([]), tags: ["mine"] };
    const result = refreshDerivedProviders(settingsOf([stored]), ini());
    expect(result.updated).toEqual([]);
    expect(result.settings.providers[0]).toMatchObject({ tags: ["mine"] });
  });

  it("removes stored tags when sws_tags is declared empty", () => {
    const stored = { ...storedS3([]), tags: ["mine"] };
    const result = refreshDerivedProviders(
      settingsOf([stored]),
      ini(["sws_tags ="]),
    );
    expect(result.updated).toEqual([stored.id]);
    expect(result.settings.providers[0]).not.toHaveProperty("tags");
  });

  it("replaces stored tags with the declared ones", () => {
    const stored = { ...storedS3([]), tags: ["mine"] };
    const result = refreshDerivedProviders(
      settingsOf([stored]),
      ini(["sws_tags = team-a"]),
    );
    expect(result.updated).toEqual([stored.id]);
    expect(result.settings.providers[0]).toMatchObject({ tags: ["team-a"] });
  });

  it("leaves sources and address alone when sws_sources is unknown", () => {
    const stored = storedS3(S3_LINES);
    const result = refreshDerivedProviders(
      settingsOf([stored]),
      ini(["sws_sources = ftp", "sws_tags = team-a", ...S3_LINES]),
    );
    expect(result.settings.providers[0]).toMatchObject({
      sources: ["identity-center", "s3"],
      region: stored.kind === "s3" ? stored.region : "",
      bucket: stored.kind === "s3" ? stored.bucket : "",
      tags: ["team-a"],
    });
    expect(result.updated).toEqual([stored.id]);
    expect(result.problems).toEqual([
      { sessionName: "corp", problem: "sources-unknown", token: "ftp" },
    ]);
  });

  it("reports nothing and changes nothing when run again on the same text", () => {
    const stored = storedS3(S3_LINES);
    const manual = ini(["sws_tags = team-a", ...S3_LINES]);
    const first = refreshDerivedProviders(settingsOf([stored]), manual);
    const second = refreshDerivedProviders(first.settings, manual);
    expect(second.updated).toEqual([]);
    expect(second.settings).toEqual(first.settings);
  });

  it("reports an invalid tag token", () => {
    const result = refreshDerivedProviders(
      NONE,
      ini(["sws_tags = ok, bad tag!"]),
    );
    expect(result.problems).toContainEqual({
      sessionName: "corp",
      problem: "tags-invalid",
      token: "bad tag!",
    });
  });
});
