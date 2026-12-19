import { describe, expect, it } from "vitest";

import {
  addableConnections,
  pendingIniProviders,
} from "../src/domain/derived-identity-center-providers";
import { parseIni, type ParsedIni } from "../src/domain/ini";
import {
  MAX_PROVIDER_NAME_LENGTH,
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const START_X = "https://example.awsapps.com/start";
const START_Y = "https://other.awsapps.com/start";

const session = (
  name: string,
  startUrl: string,
  declared: boolean,
): string[] => [
  `[sso-session ${name}]`,
  "sso_region = us-east-1",
  `sso_start_url = ${startUrl}`,
  ...(declared
    ? [
        "sws_s3_url = s3://example-config-bucket/roles.ini",
        "sws_s3_region = us-east-1",
        "sws_s3_account_id = 210987654321",
        "sws_s3_role_name = Reader",
      ]
    : []),
  "",
  `[profile reader-${name}]`,
  `sso_session = ${name}`,
  "sso_account_id = 210987654321",
  "sso_role_name = Reader",
  "",
];

const ini = (...sections: string[][]): ParsedIni =>
  parseIni(sections.flat().join("\n"), "tolerant");

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
  providers,
});

const storedS3 = (
  derivedFrom: string | null,
  startUrl: string,
): ProviderEntry => ({
  id: "s3-stored",
  name: "Stored",
  kind: "s3",
  enabled: true,
  sources: ["s3"],
  region: "us-east-1",
  bucket: "example-config-bucket",
  key: "roles.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl,
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    accountId: "210987654321",
    rolePatterns: ["Reader"],
  },
  derivedFrom,
});

const names = (connections: { sessionName: string }[]): string[] =>
  connections.map((connection) => connection.sessionName);

const NONE = settingsOf([]);

describe("a pasted sso-session with an S3 source waits to connect", () => {
  it("lists a declared session as pending and never offers it to add", () => {
    const manual = ini(session("a", START_X, true));

    expect(names(pendingIniProviders(NONE, manual))).toEqual(["a"]);
    expect(names(addableConnections(NONE, manual))).toEqual([]);
  });

  it("offers an undeclared session to add and does not make it pending", () => {
    const manual = ini(session("a", START_X, false));

    expect(names(pendingIniProviders(NONE, manual))).toEqual([]);
    expect(names(addableConnections(NONE, manual))).toEqual(["a"]);
  });

  it("keeps the first declared session when two share a deployment", () => {
    const manual = ini(
      session("a", START_X, true),
      session("b", START_X, true),
    );

    expect(names(pendingIniProviders(NONE, manual))).toEqual(["a"]);
    expect(names(addableConnections(NONE, manual))).toEqual([]);
  });

  it("makes a declared session pending even after an undeclared one on the same deployment", () => {
    const manual = ini(
      session("u", START_X, false),
      session("a", START_X, true),
    );

    expect(names(pendingIniProviders(NONE, manual))).toEqual(["a"]);
    expect(names(addableConnections(NONE, manual))).toEqual([]);
  });

  it("still offers an undeclared session on another deployment", () => {
    const manual = ini(
      session("a", START_X, true),
      session("c", START_Y, false),
    );

    expect(names(pendingIniProviders(NONE, manual))).toEqual(["a"]);
    expect(names(addableConnections(NONE, manual))).toEqual(["c"]);
  });

  it("does not make a session with an invalid S3 declaration pending", () => {
    const manual = ini([
      "[sso-session a]",
      "sso_region = us-east-1",
      `sso_start_url = ${START_X}`,
      "sws_s3_url = not-a-location",
      "",
      "[profile reader-a]",
      "sso_session = a",
      "sso_account_id = 210987654321",
      "sso_role_name = Reader",
      "",
    ]);

    expect(names(pendingIniProviders(NONE, manual))).toEqual([]);
    expect(names(addableConnections(NONE, manual))).toEqual(["a"]);
  });

  it("hides a pending session when a stored S3 entry has its derivedFrom name on another deployment", () => {
    const manual = ini(session("a", START_X, true));
    const settings = settingsOf([storedS3("a", START_Y)]);

    expect(pendingIniProviders(settings, manual)).toEqual([]);
    expect(addableConnections(settings, manual)).toEqual([]);
  });

  it("hides a pending session when a stored S3 entry has its deployment with no derivedFrom", () => {
    const manual = ini(session("a", START_X, true));
    const settings = settingsOf([storedS3(null, START_X)]);

    expect(pendingIniProviders(settings, manual)).toEqual([]);
    expect(addableConnections(settings, manual)).toEqual([]);
  });

  it("does not make a session whose name is too long for derivedFrom pending or offered", () => {
    const long = "l".repeat(MAX_PROVIDER_NAME_LENGTH + 1);
    const manual = ini(session(long, START_X, true));

    expect(pendingIniProviders(NONE, manual)).toEqual([]);
    expect(addableConnections(NONE, manual)).toEqual([]);
  });

  it("keeps a session that shares a deployment with a long one offered, whichever comes first", () => {
    const long = "l".repeat(MAX_PROVIDER_NAME_LENGTH + 1);
    const manual = ini(
      session(long, START_X, false),
      session("s", START_X, false),
    );

    expect(names(addableConnections(NONE, manual))).toEqual(["s"]);
  });

  it("makes a session whose name is exactly the maximum length pending", () => {
    const exact = "l".repeat(MAX_PROVIDER_NAME_LENGTH);
    const manual = ini(session(exact, START_X, true));

    expect(names(pendingIniProviders(NONE, manual))).toEqual([exact]);
    expect(addableConnections(NONE, manual)).toEqual([]);
  });

  it("returns nothing for either function when there is no manual configuration", () => {
    expect(pendingIniProviders(NONE, null)).toEqual([]);
    expect(addableConnections(NONE, null)).toEqual([]);
  });
});
