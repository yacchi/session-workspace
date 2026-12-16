import { describe, expect, it } from "vitest";

import { providerIniExport } from "../src/domain/provider-ini-export";
import { parseIni } from "../src/domain/ini";
import {
  identityCenterConnectionsOfIni,
  sameIdentityCenterConnection,
} from "../src/domain/identity-center-from-config";
import { derivedProviderEntry } from "../src/domain/derived-identity-center-providers";
import { identityCenterMethodOf } from "../src/domain/identity-center-authorization";
import type { ProviderEntry } from "../src/domain/provider-integration";
import { providerEntryTags } from "../src/domain/provider-integration";

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

const PROFILES = [
  "[profile reader]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = Reader",
  "",
].join("\n");

const s3Entry = (overrides: Partial<S3Entry> = {}): S3Entry => ({
  id: "s3-1",
  name: "corp",
  kind: "s3",
  enabled: true,
  sources: ["identity-center", "s3"],
  region: "us-east-1",
  bucket: "example-config-bucket",
  key: "users/{sso_attr:localpart}/roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: { kind: "profile", profileName: "reader" },
  derivedFrom: "corp",
  ...overrides,
});

const roundTrip = (
  original: S3Entry,
): { exported: string; derived: S3Entry } => {
  const exported = providerIniExport([original], null);
  expect(exported.omissions).toEqual([]);
  const parsed = parseIni(PROFILES + "\n" + exported.text);
  const connection = identityCenterConnectionsOfIni(parsed).find(
    (candidate) => candidate.sessionName === "corp",
  );
  expect(connection).toBeDefined();
  if (!connection) {
    throw new Error("the exported session did not parse back");
  }
  return {
    exported: exported.text,
    derived: derivedProviderEntry(connection, []),
  };
};

const expectSameIdentity = (derived: S3Entry, original: S3Entry): void => {
  expect(derived.name).toEqual(original.name);
  expect(derived.kind).toEqual(original.kind);
  expect(derived.sources).toEqual(original.sources);
  expect(derived.derivedFrom).toEqual(original.derivedFrom);
  expect(
    sameIdentityCenterConnection(derived.awsDeployment, original.awsDeployment),
  ).toBe(true);
  expect(identityCenterMethodOf(derived.awsDeployment)).toEqual(
    identityCenterMethodOf(original.awsDeployment),
  );
  expect(providerEntryTags(derived)).toEqual(providerEntryTags(original));
};

describe("provider INI round trip", () => {
  it("derives the same S3 source from an exported provider with a key variable", () => {
    const original = s3Entry();
    const { exported, derived } = roundTrip(original);

    expect(exported).toContain(
      "sws_s3_url = s3://example-config-bucket/users/{sso_attr:localpart}/roles.ini",
    );
    expectSameIdentity(derived, original);
    expect(derived.region).toEqual(original.region);
    expect(derived.bucket).toEqual(original.bucket);
    expect(derived.key).toEqual(original.key);
    expect(derived.fetchIdentity).toEqual(original.fetchIdentity);
  });

  it("derives an identity-center-only entry with an empty S3 address", () => {
    const original = s3Entry({
      sources: ["identity-center"],
      region: "",
      bucket: "",
      key: "",
      fetchIdentity: null,
    });
    const { exported, derived } = roundTrip(original);

    expect(exported).not.toContain("sws_s3_");
    expectSameIdentity(derived, original);
    expect(derived.sources).toEqual(["identity-center"]);
    expect(derived.region).toEqual("");
    expect(derived.bucket).toEqual("");
    expect(derived.key).toEqual("");
    expect(derived.fetchIdentity).toBeNull();
  });

  it("keeps percent signs and spaces in an S3 key", () => {
    const original = s3Entry({ key: "users/50% off/roles.ini" });
    const { exported, derived } = roundTrip(original);

    expect(exported).toContain("users/50%25%20off/roles.ini");
    expectSameIdentity(derived, original);
    expect(derived.key).toEqual("users/50% off/roles.ini");
  });

  it("keeps an s3-only source through the sws_sources key", () => {
    const original = s3Entry({
      sources: ["s3"],
      fetchIdentity: { kind: "profile", profileName: "reader" },
    });
    const { exported, derived } = roundTrip(original);

    expect(exported).toContain("sws_sources = s3");
    expectSameIdentity(derived, original);
    expect(derived.region).toEqual(original.region);
    expect(derived.bucket).toEqual(original.bucket);
    expect(derived.key).toEqual(original.key);
    expect(derived.fetchIdentity).toEqual(original.fetchIdentity);
  });

  it("keeps tags in order for a source that reads both identity center and S3", () => {
    const original = s3Entry({ tags: ["prod", "team-a"] });
    const { exported, derived } = roundTrip(original);

    expect(exported).toContain("sws_tags = prod,team-a");
    expectSameIdentity(derived, original);
    expect(providerEntryTags(derived)).toEqual(["prod", "team-a"]);
  });

  it("drops an inert S3 address from an identity-center-only entry and keeps its tags", () => {
    const original = s3Entry({
      sources: ["identity-center"],
      region: "us-east-1",
      bucket: "example-config-bucket",
      key: "users/{sso_attr:localpart}/roles.ini",
      fetchIdentity: { kind: "profile", profileName: "reader" },
      tags: ["prod"],
    });
    const { exported, derived } = roundTrip(original);

    expect(exported).not.toContain("sws_s3_");
    expect(exported).not.toContain("sws_sources");
    expectSameIdentity(derived, original);
    expect(derived.sources).toEqual(["identity-center"]);
    expect(derived.region).toEqual("");
    expect(derived.bucket).toEqual("");
    expect(derived.key).toEqual("");
    expect(derived.fetchIdentity).toBeNull();
    expect(providerEntryTags(derived)).toEqual(["prod"]);
  });
});
