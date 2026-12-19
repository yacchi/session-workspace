import { describe, expect, it } from "vitest";
import { iniOrganizationOffers } from "../src/application/organization-offers";
import { parseIni } from "../src/domain/ini";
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

  it("is not ready when the first matching provider is disabled, even if a later one is enabled", () => {
    const offers = iniOrganizationOffers(
      manualOf(sessionText("a")),
      settingsOf(
        identityEntry({ id: "s3-org1", enabled: false }),
        identityEntry({ id: "s3-org2", enabled: true }),
      ),
    );

    expect(offers.map((offer) => offer.providerReady)).toEqual([false]);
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
