import { describe, expect, it } from "vitest";

import { resolveConfiguration } from "../src/domain/configuration";
import {
  identityCenterRoot,
  issuingConnectionOf,
  issuingProviderIdOf,
  type IssuingConnection,
} from "../src/domain/issuing-connection";
import { parseIni, type ParsedIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  MANUAL_PROVIDER_ID,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const X = "https://example.awsapps.com/start";
const Y = "https://other.awsapps.com/start";
const REGION = "us-east-1";

const entry = (
  id: string,
  startUrl: string,
  overrides: Partial<ProviderEntry> = {},
): ProviderEntry =>
  ({
    id,
    name: id,
    kind: "s3",
    sources: ["identity-center"],
    enabled: true,
    region: "ap-northeast-1",
    bucket: "",
    key: "",
    awsDeployment: { kind: "identity-center", startUrl, oidcRegion: REGION },
    fetchIdentity: null,
    derivedFrom: null,
    ...overrides,
  }) as ProviderEntry;

const settingsOf = (
  ...providers: ProviderEntry[]
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

const ini = (text: string): ParsedIni => parseIni(text, "tolerant");

const sessionSourcesOf = (
  sources: Readonly<Record<string, readonly string[]>>,
): Map<string, ParsedIni[]> =>
  new Map(
    Object.entries(sources).map(([id, texts]) => [
      id,
      texts.map((text) => ini(`${text}\n[profile fixture]\n`)),
    ]),
  );

const sessionSection = (name: string, startUrl: string): string =>
  `[sso-session ${name}]\nsso_start_url = ${startUrl}\nsso_region = ${REGION}\n`;

const ACTIVE = `[profile first]
sso_session = a
sso_account_id = 111122223333
sso_role_name = ExampleAdmin

[profile second]
sso_session = b
sso_account_id = 111122223333
sso_role_name = ExampleAdmin

[profile hop1]
role_arn = arn:aws:iam::222222222222:role/ExampleAdmin
source_profile = second

[profile hop2]
role_arn = arn:aws:iam::222222222222:role/ExampleAdmin
source_profile = hop1
`;

const MANUAL = `${sessionSection("a", X)}\n${sessionSection("b", Y)}`;

const graphOf = (text: string) => resolveConfiguration(ini(text));

describe("issuing connection of a pressed profile", () => {
  const graph = graphOf(ACTIVE);
  const active = ini(ACTIVE);
  const sessions = sessionSourcesOf({ [MANUAL_PROVIDER_ID]: [MANUAL] });
  const settings = settingsOf(entry("p1", X), entry("p2", Y));

  it("issues a session profile through the Provider serving its own session", () => {
    expect(issuingConnectionOf(graph, active, "second")).toEqual({
      kind: "session",
      sessionName: "b",
      sourceId: null,
    });
    expect(
      issuingProviderIdOf(
        settings,
        issuingConnectionOf(graph, active, "second"),
        sessions,
      ),
    ).toBe("p2");
  });

  it.each([
    ["first", "p1"],
    ["hop1", "p2"],
    ["hop2", "p2"],
  ])(
    "resolves profile %s through its Identity Center root to %s",
    (profileName, providerId) => {
      expect(
        issuingProviderIdOf(
          settings,
          issuingConnectionOf(graph, active, profileName),
          sessions,
        ),
      ).toBe(providerId);
    },
  );

  it("takes the first profile with an Identity Center base as the root", () => {
    const withBase = {
      ...graph.profilesByName,
      hop1: {
        ...graph.profilesByName.hop1,
        identityCenterBase: {
          accountId: "222222222222",
          roleName: "ExampleAdmin",
        },
      },
    };
    expect(identityCenterRoot(withBase, "hop2")?.profileName).toBe("hop1");
  });

  it.each(["constructor", "nope"])(
    "has no connection for the unknown profile %s",
    (profileName) => {
      expect(issuingConnectionOf(graph, active, profileName)).toEqual({
        kind: "none",
      });
    },
  );

  it("has no connection for a role chain whose root has no Identity Center base", () => {
    const text = `[profile keys]
region = us-east-1

[profile chained]
role_arn = arn:aws:iam::222222222222:role/ExampleAdmin
source_profile = keys
`;
    expect(issuingConnectionOf(graphOf(text), ini(text), "chained")).toEqual({
      kind: "none",
    });
  });

  it("stops on a source_profile cycle without a base", () => {
    const text = `[profile a]
source_profile = b

[profile b]
source_profile = a
`;
    expect(identityCenterRoot(graphOf(text).profilesByName, "a")).toBeNull();
    expect(issuingConnectionOf(graphOf(text), ini(text), "a")).toEqual({
      kind: "none",
    });
  });
});

describe("issuing connection from a listing profile", () => {
  it("issues through the Provider that generated the listing", () => {
    const text = `[profile listing]
sso_account_id = 111122223333
sso_role_name = ExampleAdmin
sws_source = p2
`;
    const connection = issuingConnectionOf(graphOf(text), ini(text), "listing");
    expect(connection).toEqual({ kind: "provider", providerId: "p2" });
    expect(
      issuingProviderIdOf(
        settingsOf(entry("p1", X), entry("p2", Y)),
        connection,
        new Map(),
      ),
    ).toBe("p2");
  });

  it("has no connection when the listing was generated by manual configuration", () => {
    const text = `[profile listing]
sso_account_id = 111122223333
sso_role_name = ExampleAdmin
sws_source = manual
`;
    const connection = issuingConnectionOf(graphOf(text), ini(text), "listing");
    expect(connection).toEqual({ kind: "none" });
    expect(
      issuingProviderIdOf(settingsOf(entry("p1", X)), connection, new Map()),
    ).toBeNull();
  });

  it("does not fall back to the listing Provider when the declared session is unknown", () => {
    const text = `[profile listing]
sso_account_id = 111122223333
sso_role_name = ExampleAdmin
sso_session = c
sws_source = p1
`;
    const connection = issuingConnectionOf(graphOf(text), ini(text), "listing");
    expect(connection).toEqual({
      kind: "session",
      sessionName: "c",
      sourceId: "p1",
    });
    expect(
      issuingProviderIdOf(settingsOf(entry("p1", X)), connection, new Map()),
    ).toBeNull();
  });

  it("reads the session from the Provider's own payload before manual configuration", () => {
    const connection: IssuingConnection = {
      kind: "session",
      sessionName: "b",
      sourceId: "p1",
    };
    const sessions = sessionSourcesOf({
      p1: [sessionSection("b", X)],
      [MANUAL_PROVIDER_ID]: [sessionSection("b", Y)],
    });
    expect(
      issuingProviderIdOf(settingsOf(entry("p1", X)), connection, sessions),
    ).toBe("p1");
  });
});

describe("issuing connection from a legacy start URL", () => {
  const text = `[profile legacy]
sso_start_url = ${Y}/
sso_region = ${REGION}
sso_account_id = 111122223333
sso_role_name = ExampleAdmin
sws_source = p1
`;

  it("matches the Provider whose start URL differs only by a trailing slash", () => {
    const connection = issuingConnectionOf(graphOf(text), ini(text), "legacy");
    expect(connection).toEqual({
      kind: "start-url",
      startUrl: `${Y}/`,
      region: REGION,
    });
    expect(
      issuingProviderIdOf(
        settingsOf(entry("p1", X), entry("p2", Y)),
        connection,
        new Map(),
      ),
    ).toBe("p2");
  });

  it("has no connection for an uppercase region instead of the listing Provider", () => {
    const uppercase = text.replace(REGION, "US-EAST-1");
    const connection = issuingConnectionOf(
      graphOf(uppercase),
      ini(uppercase),
      "legacy",
    );
    expect(connection).toEqual({ kind: "none" });
    expect(
      issuingProviderIdOf(settingsOf(entry("p1", X)), connection, new Map()),
    ).toBeNull();
  });

  it("answers null when no Provider serves the legacy start URL", () => {
    const connection = issuingConnectionOf(graphOf(text), ini(text), "legacy");
    expect(
      issuingProviderIdOf(settingsOf(entry("p1", X)), connection, new Map()),
    ).toBeNull();
  });
});

describe("Provider chosen for a declared session", () => {
  const S_AT_X = sessionSection("S", X);
  const S_AT_Y = sessionSection("S", Y);
  const S_INVALID = `[sso-session S]\nsso_start_url = http://example.awsapps.com/start\nsso_region = ${REGION}\n`;

  it.each([
    [
      "a derived Provider loses to the manual section that names another deployment",
      [entry("p1", X, { derivedFrom: "S" }), entry("p2", Y)],
      { [MANUAL_PROVIDER_ID]: [S_AT_Y] },
      "p2",
    ],
    [
      "a derived Provider does not serve a section that matches nothing",
      [entry("p1", X, { derivedFrom: "S" })],
      { [MANUAL_PROVIDER_ID]: [S_AT_Y] },
      null,
    ],
    [
      "a derived Provider does not serve an invalid own section",
      [entry("p1", X, { derivedFrom: "S" })],
      { own: [S_INVALID] },
      null,
    ],
    [
      "the own section wins over the manual section of the same name",
      [entry("p1", X, { derivedFrom: "S" })],
      { own: [S_AT_Y], [MANUAL_PROVIDER_ID]: [S_AT_X] },
      null,
    ],
    [
      "a derived Provider serves the session when no section declares it",
      [entry("p1", X, { derivedFrom: "S" })],
      {},
      "p1",
    ],
    [
      "a Provider at the found deployment matches without derivedFrom",
      [entry("p1", X)],
      { own: [S_AT_X], [MANUAL_PROVIDER_ID]: [S_AT_Y] },
      "p1",
    ],
    [
      "the first INI that declares the section decides",
      [entry("p1", X), entry("p2", Y)],
      {
        own: [sessionSection("other", X), S_AT_Y],
        [MANUAL_PROVIDER_ID]: [S_AT_X],
      },
      "p2",
    ],
    [
      "session names are compared exactly",
      [entry("p1", X, { derivedFrom: "s" })],
      {},
      null,
    ],
  ])("%s", (_name, providers, sources, expected) => {
    const connection: IssuingConnection = {
      kind: "session",
      sessionName: "S",
      sourceId: "own",
    };
    expect(
      issuingProviderIdOf(
        settingsOf(...providers),
        connection,
        sessionSourcesOf(sources),
      ),
    ).toBe(expected);
  });

  it.each([[MANUAL_PROVIDER_ID], [null]])(
    "reads only manual configuration when the source is %s",
    (sourceId) => {
      const connection: IssuingConnection = {
        kind: "session",
        sessionName: "S",
        sourceId,
      };
      const sessions = sessionSourcesOf({
        own: [S_AT_X],
        [MANUAL_PROVIDER_ID]: [S_AT_Y],
      });
      expect(
        issuingProviderIdOf(
          settingsOf(entry("p1", X), entry("p2", Y)),
          connection,
          sessions,
        ),
      ).toBe("p2");
    },
  );
});

describe("Provider chosen for a start URL or Provider id", () => {
  it("answers the first Provider in settings order when several match", () => {
    const connection: IssuingConnection = {
      kind: "start-url",
      startUrl: `${X}/`,
      region: REGION,
    };
    expect(
      issuingProviderIdOf(
        settingsOf(entry("p1", `${X}/`), entry("p2", X)),
        connection,
        new Map(),
      ),
    ).toBe("p1");
    expect(
      issuingProviderIdOf(
        settingsOf(entry("p2", X), entry("p1", `${X}/`)),
        connection,
        new Map(),
      ),
    ).toBe("p2");
  });

  it("never chooses a disabled Provider", () => {
    expect(
      issuingProviderIdOf(
        settingsOf(entry("p1", X, { enabled: false })),
        { kind: "provider", providerId: "p1" },
        new Map(),
      ),
    ).toBeNull();
    expect(
      issuingProviderIdOf(
        settingsOf(entry("p1", X, { enabled: false }), entry("p2", X)),
        { kind: "start-url", startUrl: X, region: REGION },
        new Map(),
      ),
    ).toBe("p2");
  });

  it("never chooses a loopback Provider", () => {
    const loopback = {
      id: "lb",
      name: "lb",
      kind: "loopback",
      enabled: true,
      endpoint: "http://127.0.0.1:8080",
    } as ProviderEntry;
    expect(
      issuingProviderIdOf(
        settingsOf(loopback),
        { kind: "provider", providerId: "lb" },
        new Map(),
      ),
    ).toBeNull();
  });
});
