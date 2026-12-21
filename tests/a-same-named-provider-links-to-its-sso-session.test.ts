import { describe, expect, it } from "vitest";

import {
  derivedProviderEntry,
  iniLinkNotices,
  linkSameNamedProviders,
  refreshDerivedProviders,
} from "../src/domain/derived-identity-center-providers";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
import { parseIni } from "../src/domain/ini";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const CORP = [
  "[sso-session corp]",
  "sso_region = us-east-1",
  "sso_start_url = https://example.awsapps.com/start",
  "sws_tags = home",
  "",
  "[profile dev]",
  "sso_session = corp",
  "sso_account_id = 210987654321",
  "sso_role_name = Admin",
].join("\n");

const PORTAL_URL = "https://ssoins-example000000000.portal.us-east-1.app.aws";

type S3Entry = Extract<ProviderEntry, { kind: "s3" }>;

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
  providers,
});

const typedOf = (overrides: Partial<S3Entry> = {}): S3Entry => ({
  id: "s3-typed",
  name: "corp",
  kind: "s3",
  enabled: false,
  sources: ["identity-center"],
  region: "",
  bucket: "",
  key: "",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://example.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: null,
  derivedFrom: null,
  ...overrides,
});

const s3Of = (settings: ProviderIntegrationSettings, id: string): S3Entry => {
  const entry = settings.providers.find((candidate) => candidate.id === id);
  if (entry === undefined || entry.kind !== "s3") {
    throw new Error(`no s3 entry ${id}`);
  }
  return entry;
};

describe("a typed provider that matches a session of the same name", () => {
  it("is linked, takes the session's tags, and keeps its id and enabled state", () => {
    const typed = typedOf();
    const ini = parseIni(CORP, "tolerant");

    const refreshed = refreshDerivedProviders(settingsOf([typed]), ini);

    expect(refreshed.settings.providers).toStrictEqual([
      { ...typed, derivedFrom: "corp", sessionTags: ["home"] },
    ]);
    expect(refreshed.updated).toEqual(["s3-typed"]);
    expect(refreshed.orphaned).toEqual([]);
    expect(refreshDerivedProviders(refreshed.settings, ini).updated).toEqual(
      [],
    );
  });

  it("is reported as linked, and nothing is linked without a configuration", () => {
    const typed = settingsOf([typedOf()]);

    expect(
      linkSameNamedProviders(typed, parseIni(CORP, "tolerant")).linked,
    ).toEqual(["s3-typed"]);
    expect(linkSameNamedProviders(typed, null)).toStrictEqual({
      settings: typed,
      linked: [],
    });
  });

  it("keeps a trailing slash on its start URL", () => {
    const typed = typedOf({
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://example.awsapps.com/start/",
        oidcRegion: "us-east-1",
      },
    });

    const linked = linkSameNamedProviders(
      settingsOf([typed]),
      parseIni(CORP, "tolerant"),
    );

    expect(linked.linked).toEqual(["s3-typed"]);
    expect(s3Of(linked.settings, "s3-typed").awsDeployment.startUrl).toBe(
      "https://example.awsapps.com/start/",
    );
  });

  it("is linked on a portal start URL without gaining a method key", () => {
    const portalIni = CORP.replace(
      "https://example.awsapps.com/start",
      PORTAL_URL,
    );
    const awsDeployment = {
      kind: "identity-center" as const,
      startUrl: PORTAL_URL,
      oidcRegion: "us-east-1",
    };
    const typed = typedOf({ awsDeployment });

    const linked = linkSameNamedProviders(
      settingsOf([typed]),
      parseIni(portalIni, "tolerant"),
    );

    expect(linked.linked).toEqual(["s3-typed"]);
    expect(s3Of(linked.settings, "s3-typed").awsDeployment).toStrictEqual(
      awsDeployment,
    );
  });

  it("is not linked to the second of two same-named providers", () => {
    const settings = settingsOf([
      typedOf({ id: "s3-a" }),
      typedOf({ id: "s3-b" }),
    ]);

    const linked = linkSameNamedProviders(settings, parseIni(CORP, "tolerant"));

    expect(linked.linked).toEqual(["s3-a"]);
    expect(s3Of(linked.settings, "s3-b").derivedFrom).toBeNull();
  });

  it("is not linked while another entry already holds that session", () => {
    const holder = typedOf({
      id: "s3-holder",
      name: "Holder",
      derivedFrom: "corp",
    });

    const linked = linkSameNamedProviders(
      settingsOf([holder, typedOf()]),
      parseIni(CORP, "tolerant"),
    );

    expect(linked.linked).toEqual([]);
    expect(s3Of(linked.settings, "s3-typed").derivedFrom).toBeNull();
  });

  it("keeps its place in the list, and derived entries keep theirs, when a refresh changes a tag", () => {
    const other = typedOf({
      id: "s3-other",
      name: "Other",
      awsDeployment: {
        kind: "identity-center",
        startUrl: "https://other.awsapps.com/start",
        oidcRegion: "us-east-1",
      },
    });
    const typed = typedOf();
    const team = `[sso-session team]\nsso_region = us-east-1\nsso_start_url = https://team.awsapps.com/start\nsws_tags = a\n\n[profile team]\nsso_session = team\nsso_account_id = 210987654321\nsso_role_name = Admin\n`;
    const teamConnection = identityCenterConnectionsOfIni(
      parseIni(team, "tolerant"),
    )[0];
    const derived = derivedProviderEntry(
      teamConnection,
      [],
      () => "11111111-1111-4111-8111-111111111111",
    );
    const stored = settingsOf([other, typed, derived]);

    const refreshed = refreshDerivedProviders(
      stored,
      parseIni(
        `${CORP}\n\n${team.replace("sws_tags = a", "sws_tags = b")}`,
        "tolerant",
      ),
    );

    expect(refreshed.settings.providers.map((entry) => entry.id)).toEqual([
      "s3-other",
      "s3-typed",
      derived.id,
    ]);
    expect(refreshed.updated).toEqual(["s3-typed", derived.id]);
    expect(refreshed.orphaned).toEqual([]);
  });
});

describe("a notice for a typed provider the file does not link", () => {
  it("says the session is on another IAM Identity Center", () => {
    const other = CORP.replace(
      "https://example.awsapps.com/start",
      "https://other.awsapps.com/start",
    );

    const notices = iniLinkNotices(
      settingsOf([typedOf()]),
      parseIni(other, "tolerant"),
    );

    expect(notices.get("s3-typed")).toEqual({
      kind: "other-identity-center",
      sessionName: "corp",
    });
  });

  it("gives no such notice while another entry holds that session", () => {
    const holder = typedOf({
      id: "s3-holder",
      name: "Holder",
      derivedFrom: "corp",
    });
    const other = CORP.replace(
      "https://example.awsapps.com/start",
      "https://other.awsapps.com/start",
    );

    expect(
      iniLinkNotices(
        settingsOf([holder, typedOf()]),
        parseIni(other, "tolerant"),
      ).has("s3-typed"),
    ).toBe(false);
  });

  it("says a same-Identity-Center session of another name is the one to use", () => {
    const work = typedOf({ id: "s3-work", name: "Work" });

    expect(
      iniLinkNotices(settingsOf([work]), parseIni(CORP, "tolerant")).get(
        "s3-work",
      ),
    ).toEqual({ kind: "name-differs", sessionName: "corp" });
  });

  it("gives no name notice when the session declares nothing", () => {
    const bare = CORP.replace("sws_tags = home\n", "");

    expect(
      iniLinkNotices(
        settingsOf([typedOf({ id: "s3-work", name: "Work" })]),
        parseIni(bare, "tolerant"),
      ).size,
    ).toBe(0);
  });

  it("gives no name notice while another entry holds the session", () => {
    const holder = typedOf({
      id: "s3-holder",
      name: "Holder",
      derivedFrom: "corp",
    });

    expect(
      iniLinkNotices(
        settingsOf([holder, typedOf({ id: "s3-work", name: "Work" })]),
        parseIni(CORP, "tolerant"),
      ).has("s3-work"),
    ).toBe(false);
  });

  it("is never given to a linked provider, and absent without a configuration", () => {
    const typed = settingsOf([typedOf()]);
    const linked = linkSameNamedProviders(typed, parseIni(CORP, "tolerant"));

    expect(
      iniLinkNotices(linked.settings, parseIni(CORP, "tolerant")).has(
        "s3-typed",
      ),
    ).toBe(false);
    expect(iniLinkNotices(typed, null).size).toBe(0);
  });
});
