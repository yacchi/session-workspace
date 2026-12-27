import { describe, expect, it } from "vitest";
import {
  discoveredOrganizationOffers,
  iniOrganizationOffers,
} from "../src/application/organization-offers";
import {
  IDENTITY_CENTER_ASSIGNMENTS_KIND,
  IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION,
  type IdentityCenterAssignments,
} from "../src/domain/identity-center-assignments";
import { parseIni } from "../src/domain/ini";
import {
  discoveredOrganizationLocation,
  type OrganizationLocation,
} from "../src/domain/organization-location";
import { EMPTY_ORGANIZATION_RECORD } from "../src/domain/organization-record";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const startUrl = "https://example.awsapps.com/start";

const sessionText = (
  name: string,
  extra: string[] = [],
  region = "us-east-1",
): string =>
  [
    `[sso-session ${name}]`,
    `sso_region = ${region}`,
    `sso_start_url = ${startUrl}`,
    "sws_s3_account_id = 111122223333",
    "sws_s3_role_name = ConfigReader",
    ...extra,
  ].join("\n");

const manualOf = (text: string) =>
  parseIni(`[profile dev]\nregion = us-east-1\n\n${text}`, "tolerant");

const identityEntry = (
  overrides: Partial<Extract<ProviderEntry, { kind: "s3" }>> = {},
): ProviderEntry => ({
  id: "s3-org1",
  name: "example.awsapps.com",
  kind: "s3",
  enabled: true,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl,
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
  ...overrides,
});

const settingsOf = (
  ...providers: ProviderEntry[]
): ProviderIntegrationSettings => ({
  ...defaultProviderIntegrationSettings(),
  providers,
});

describe("iniOrganizationOffers", () => {
  it("offers the organization entry of a session with a matching enabled provider as ready", () => {
    const offers = iniOrganizationOffers(
      manualOf(sessionText("a")),
      settingsOf(identityEntry()),
    );

    expect(offers).toEqual([
      {
        origin: "ini",
        sessionName: "a",
        location: {
          startUrl,
          region: "us-east-1",
          accountId: "111122223333",
          rolePatterns: ["ConfigReader"],
        },
        providerReady: true,
      },
    ]);
  });

  it("splits a comma-separated role pattern list", () => {
    const offers = iniOrganizationOffers(
      manualOf(
        sessionText("a").replace(
          "sws_s3_role_name = ConfigReader",
          "sws_s3_role_name = ConfigReader, User*",
        ),
      ),
      null,
    );

    expect(offers.map((offer) => offer.location.rolePatterns)).toEqual([
      ["ConfigReader", "User*"],
    ]);
  });

  it("gives no offers without a config file, and is not ready without settings", () => {
    expect(iniOrganizationOffers(null, settingsOf(identityEntry()))).toEqual(
      [],
    );

    const offers = iniOrganizationOffers(manualOf(sessionText("a")), null);
    expect(offers.map((offer) => offer.providerReady)).toEqual([false]);
  });

  it("is ready when a disabled provider comes before the enabled one", () => {
    const offers = iniOrganizationOffers(
      manualOf(sessionText("a")),
      settingsOf(
        identityEntry({ id: "s3-org1", enabled: false }),
        identityEntry({ id: "s3-org2", enabled: true }),
      ),
    );

    expect(offers.map((offer) => offer.providerReady)).toEqual([true]);
  });

  it("is not ready for providers without the identity-center source or for another start URL or region", () => {
    const offers = iniOrganizationOffers(
      manualOf(sessionText("a")),
      settingsOf(
        identityEntry({ id: "s3-org1", sources: ["s3"] }),
        identityEntry({
          id: "s3-org2",
          awsDeployment: {
            kind: "identity-center",
            startUrl: "https://other.awsapps.com/start",
            oidcRegion: "us-east-1",
          },
        }),
        identityEntry({
          id: "s3-org3",
          awsDeployment: {
            kind: "identity-center",
            startUrl,
            oidcRegion: "us-west-2",
          },
        }),
      ),
    );

    expect(offers.map((offer) => offer.providerReady)).toEqual([false]);
  });

  it("does not throw on a loopback provider in the settings", () => {
    const offers = iniOrganizationOffers(
      manualOf(sessionText("a")),
      settingsOf(
        {
          id: "loopback-1",
          name: "local 1",
          kind: "loopback",
          enabled: true,
          endpoint: "http://127.0.0.1:9000",
        },
        identityEntry(),
      ),
    );

    expect(offers.map((offer) => offer.providerReady)).toEqual([true]);
  });

  it("gives one offer for sessions naming the same location, first in file order", () => {
    const offers = iniOrganizationOffers(
      manualOf(`${sessionText("a")}\n\n${sessionText("b")}`),
      null,
    );

    expect(offers.map((offer) => offer.sessionName)).toEqual(["a"]);
  });

  it("keeps both offers when the same role patterns are in a different order", () => {
    const text = [
      sessionText("a").replace(
        "sws_s3_role_name = ConfigReader",
        "sws_s3_role_name = ConfigReader, User*",
      ),
      sessionText("b").replace(
        "sws_s3_role_name = ConfigReader",
        "sws_s3_role_name = User*, ConfigReader",
      ),
    ].join("\n\n");

    const offers = iniOrganizationOffers(manualOf(text), null);

    expect(offers.map((offer) => offer.sessionName)).toEqual(["a", "b"]);
  });

  it("gives no offer for a declared S3 session or a session with neither account nor role", () => {
    const declared = sessionText("a", [
      "sws_s3_url = https://example-bucket.s3.us-east-1.amazonaws.com/config.json",
    ]);
    const bare = [
      "[sso-session b]",
      "sso_region = us-east-1",
      `sso_start_url = ${startUrl}`,
    ].join("\n");

    expect(
      iniOrganizationOffers(manualOf(`${declared}\n\n${bare}`), null),
    ).toEqual([]);
  });

  it("gives no offer for a location in a region that is not commercial", () => {
    const offers = iniOrganizationOffers(
      manualOf(sessionText("a", [], "cn-north-1")),
      null,
    );

    expect(offers).toEqual([]);
  });
});

const assignmentsOf = (
  ...accounts: [string, string[]][]
): IdentityCenterAssignments => ({
  schemaVersion: IDENTITY_CENTER_ASSIGNMENTS_SCHEMA_VERSION,
  kind: IDENTITY_CENTER_ASSIGNMENTS_KIND,
  startUrl,
  region: "us-east-1",
  fetchedAt: 1,
  truncated: false,
  accounts: accounts.map(([accountId, roles]) => ({
    accountId,
    accountName: "account",
    emailAddress: "account@example.com",
    roles,
    truncated: false,
  })),
});

const deployment = { startUrl, oidcRegion: "us-east-1" };

const discoveredLocation: OrganizationLocation = {
  startUrl,
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: ["ConfigReader"],
};

describe("discoveredOrganizationLocation", () => {
  it("answers the one account that holds the permission set, with the entry's start URL and region", () => {
    expect(
      discoveredOrganizationLocation(
        assignmentsOf(
          ["111122223333", ["SessionWorkspaceReader"]],
          ["210987654321", ["ReadOnly"]],
        ),
        deployment,
      ),
    ).toEqual({
      startUrl,
      region: "us-east-1",
      accountId: "111122223333",
      rolePatterns: ["SessionWorkspaceReader"],
    });
  });

  it("never guesses between two accounts, and answers nothing for none", () => {
    expect(
      discoveredOrganizationLocation(
        assignmentsOf(
          ["111122223333", ["SessionWorkspaceReader"]],
          ["210987654321", ["SessionWorkspaceReader"]],
        ),
        deployment,
      ),
    ).toBeNull();
    expect(
      discoveredOrganizationLocation(
        assignmentsOf(["111122223333", ["sessionworkspacereader"]]),
        deployment,
      ),
    ).toBeNull();
  });
});

describe("a list that was cut short", () => {
  it("names no account, because a second holder may be missing from it", () => {
    const whole = assignmentsOf(
      ["111122223333", ["SessionWorkspaceReader"]],
      ["210987654321", ["ReadOnly"]],
    );
    expect(
      discoveredOrganizationLocation({ ...whole, truncated: true }, deployment),
    ).toBeNull();
    const [first, second] = whole.accounts;
    expect(
      discoveredOrganizationLocation(
        { ...whole, accounts: [first, { ...second, truncated: true }] },
        deployment,
      ),
    ).toBeNull();
  });
});

describe("discoveredOrganizationOffers", () => {
  const discovered = {
    ...EMPTY_ORGANIZATION_RECORD,
    discovered: [discoveredLocation],
  };

  it("offers a discovered location when an enabled provider has the same start URL and region", () => {
    expect(
      discoveredOrganizationOffers(discovered, settingsOf(identityEntry()), []),
    ).toEqual([
      {
        origin: "discovered",
        sessionName: null,
        location: discoveredLocation,
        providerReady: true,
      },
    ]);
  });

  it("gives no offer when the provider is missing or disabled", () => {
    expect(discoveredOrganizationOffers(discovered, null, [])).toEqual([]);
    expect(discoveredOrganizationOffers(discovered, settingsOf(), [])).toEqual(
      [],
    );
    expect(
      discoveredOrganizationOffers(
        discovered,
        settingsOf(identityEntry({ enabled: false })),
        [],
      ),
    ).toEqual([]);
  });

  it("gives one row for a location that the INI and the assignments both name", () => {
    const settings = settingsOf(identityEntry());
    const ini = iniOrganizationOffers(manualOf(sessionText("a")), settings);
    const offers = [
      ...ini,
      ...discoveredOrganizationOffers(discovered, settings, ini),
    ];
    expect(offers.map((offer) => offer.origin)).toEqual(["ini"]);
  });

  it("gives one row when the INI names the same bucket with a pattern", () => {
    const settings = settingsOf(identityEntry());
    const ini = iniOrganizationOffers(manualOf(sessionText("a")), settings).map(
      (offer) => ({
        ...offer,
        location: { ...offer.location, rolePatterns: ["Session*"] },
      }),
    );
    expect(discoveredOrganizationOffers(discovered, settings, ini)).toEqual([]);
  });

  it("offers nothing while any organization is set up, since approving would replace it", () => {
    for (const accountId of ["111122223333", "210987654321"])
      expect(
        discoveredOrganizationOffers(
          {
            ...discovered,
            setup: {
              providerId: "s3-a",
              approved: true,
              location: { ...discoveredLocation, accountId },
            },
          },
          settingsOf(identityEntry()),
          [],
        ),
      ).toEqual([]);
  });

  it("finds the enabled provider behind a disabled one for the same start URL", () => {
    const settings = settingsOf(
      identityEntry({ id: "s3-old", enabled: false }),
      identityEntry(),
    );
    expect(discoveredOrganizationOffers(discovered, settings, [])).toHaveLength(
      1,
    );
  });
});
