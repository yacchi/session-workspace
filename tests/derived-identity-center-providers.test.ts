import { describe, expect, it } from "vitest";

import {
  addableConnections,
  derivedProviderEntry,
  derivedProviderName,
  refreshDerivedProviders,
} from "../src/domain/derived-identity-center-providers";
import { parseIni } from "../src/domain/ini";
import {
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  validateProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
  type SelectableProviderSourceKind,
} from "../src/domain/provider-integration";

const CONFIG = [
  "[sso-session corp]",
  "sso_region = ap-northeast-1",
  "sso_start_url = https://example.awsapps.com/start",
  "",
  "[profile prod]",
  "sso_session = corp",
  "sso_account_id = 111111111111",
  "sso_role_name = Admin",
].join("\n");

const PORTAL_URL = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const PORTAL_CONFIG = CONFIG.replace(
  "https://example.awsapps.com/start",
  PORTAL_URL,
);

const settingsOf = (
  providers: ProviderEntry[],
): ProviderIntegrationSettings => ({
  schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
  providers,
});

const EMPTY = settingsOf([]);

// A deterministic id, so a test can name the entry it expects.
const fixedRandom = () => 0.5;

// What the reader does with the menu, in one step: take the first thing offered
// and put it in the list. Every test below that needs an entry "already added"
// gets it this way rather than by hand, so the entry under test is the one the
// page would really have made.
const added = (
  settings: ProviderIntegrationSettings,
  ini: string | null,
): ProviderIntegrationSettings => {
  const parsed = ini === null ? null : parseIni(ini, "tolerant");
  const [connection] = addableConnections(settings, parsed);
  if (connection === undefined) {
    throw new Error("nothing was offered to add");
  }
  return settingsOf([
    ...settings.providers,
    derivedProviderEntry(
      connection,
      settings.providers.map((entry) => entry.id),
      fixedRandom,
    ),
  ]);
};

const handMade: ProviderEntry = {
  id: "s3-handmade",
  name: "Typed in",
  kind: "s3",
  enabled: true,
  sources: ["s3"],
  region: "us-east-1",
  bucket: "bucket",
  key: "config.ini",
  awsDeployment: {
    kind: "identity-center",
    startUrl: "https://other.awsapps.com/start",
    oidcRegion: "us-east-1",
  },
  fetchIdentity: {
    kind: "assignment",
    accountId: "999999999999",
    roleName: "Reader",
  },
  derivedFrom: null,
};

describe("what a pasted configuration offers", () => {
  it("offers one connection per description the list does not hold", () => {
    const available = addableConnections(EMPTY, parseIni(CONFIG, "tolerant"));

    expect(available).toHaveLength(1);
    expect(available[0].sessionName).toBe("corp");
    expect(available[0].deployment).toEqual({
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    });
    expect(derivedProviderName(available[0])).toBe("corp");
  });

  it("offers nothing at all when there is no configuration to read", () => {
    expect(addableConnections(EMPTY, null)).toEqual([]);
  });

  it("makes the chosen connection into an entry that points back at its session", () => {
    const settings = added(EMPTY, CONFIG);

    expect(settings.providers).toHaveLength(1);
    const [entry] = settings.providers;
    expect(entry.kind).toBe("s3");
    if (entry.kind !== "s3") {
      throw new Error("expected an s3 entry");
    }
    expect(entry.name).toBe("corp");
    expect(entry.derivedFrom).toBe("corp");
    expect(entry.awsDeployment).toEqual({
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    });
    // The session says nothing about which identity a source is read as, and
    // this entry reads no source that needs one.
    expect(entry.fetchIdentity).toBeNull();
    // The result is a settings record like any other, so nothing downstream
    // has to know it was assembled rather than typed.
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
  });

  it("leaves the new entry switched off", () => {
    // Choosing a connection is not permission to sign in on the reader's
    // behalf: that costs a sign-in, and it is theirs to spend.
    expect(added(EMPTY, CONFIG).providers[0].enabled).toBe(false);
  });

  it("reads only the Identity Center source, because the session names no object", () => {
    const [entry] = added(EMPTY, CONFIG).providers;
    if (entry.kind !== "s3") {
      throw new Error("expected an s3 entry");
    }
    expect(entry.sources).toEqual(["identity-center"]);
    expect([entry.region, entry.bucket, entry.key]).toEqual(["", "", ""]);
  });

  it("stops offering a session the list already holds", () => {
    const once = added(EMPTY, CONFIG);

    expect(addableConnections(once, parseIni(CONFIG, "tolerant"))).toEqual([]);
  });

  it("stops offering it under a name the reader changed, because the entry still points there", () => {
    const once = added(EMPTY, CONFIG);
    const renamed = settingsOf(
      once.providers.map((entry) => ({ ...entry, name: "Production" })),
    );

    expect(addableConnections(renamed, parseIni(CONFIG, "tolerant"))).toEqual(
      [],
    );
  });

  it("stops offering an Identity Center the list reaches under another session name", () => {
    // Two sessions spelled differently, one Identity Center. Signing into it
    // twice buys nothing, so the second description is not offered.
    const once = added(EMPTY, CONFIG);
    const secondName = CONFIG.replace(
      "[sso-session corp]",
      "[sso-session corp-again]",
    ).replace("sso_session = corp", "sso_session = corp-again");

    expect(addableConnections(once, parseIni(secondName, "tolerant"))).toEqual(
      [],
    );
  });
});

describe("what a later edit to the configuration does", () => {
  it("follows a changed value without disturbing what the reader chose", () => {
    const once = added(EMPTY, CONFIG);
    // The reader renamed it, switched it on, and added the S3 source.
    const adjusted = settingsOf(
      once.providers.map((entry) =>
        entry.kind === "s3"
          ? {
              ...entry,
              name: "Production",
              enabled: true,
              sources: [
                "identity-center",
                "s3",
              ] as SelectableProviderSourceKind[],
              region: "us-east-1",
              bucket: "bucket",
              key: "config.ini",
            }
          : entry,
      ),
    );

    const moved = refreshDerivedProviders(
      adjusted,
      parseIni(
        CONFIG.replace("sso_region = ap-northeast-1", "sso_region = us-east-1"),
        "tolerant",
      ),
    );
    const [entry] = moved.settings.providers;
    if (entry.kind !== "s3") {
      throw new Error("expected an s3 entry");
    }

    // The file owns the connection.
    expect(entry.awsDeployment.oidcRegion).toBe("us-east-1");
    // Everything else is the reader's.
    expect(entry.name).toBe("Production");
    expect(entry.enabled).toBe(true);
    expect(entry.sources).toEqual(["identity-center", "s3"]);
    expect(entry.bucket).toBe("bucket");
    // And the id, which is what keeps the stored authorization attached.
    expect(entry.id).toBe(once.providers[0].id);
    expect(moved.updated).toEqual([entry.id]);
    expect(moved.orphaned).toEqual([]);
  });

  it("changes nothing when the list already agrees with the file", () => {
    const once = added(EMPTY, CONFIG);
    const again = refreshDerivedProviders(once, parseIni(CONFIG, "tolerant"));

    expect(again.settings).toEqual(once);
    expect([again.updated, again.orphaned]).toEqual([[], []]);
  });

  it("keeps an entry whose session is gone from the file, and reports it", () => {
    // A paste that stopped mentioning the session said nothing about the entry.
    // Deleting it would take its authorization, its cached payload and its
    // diagnostics with it, so it stays and the page is told to say so.
    const once = added(EMPTY, CONFIG);
    const id = once.providers[0].id;

    const gone = refreshDerivedProviders(
      once,
      parseIni(
        "[profile other]\nrole_arn = arn:aws:iam::1:role/R\n",
        "tolerant",
      ),
    );

    expect(gone.settings.providers).toEqual(once.providers);
    expect(gone.orphaned).toEqual([id]);
    expect(gone.updated).toEqual([]);
  });

  it("keeps every derived entry when the configuration is emptied, and reports them all", () => {
    const once = added(EMPTY, CONFIG);
    const cleared = refreshDerivedProviders(once, null);

    expect(cleared.settings.providers).toEqual(once.providers);
    expect(cleared.orphaned).toHaveLength(1);
  });

  it("never adds, however much the file describes", () => {
    // The one rule that makes the file a menu rather than an instruction: a
    // refresh that found a session nobody chose leaves the list as it was.
    const refreshed = refreshDerivedProviders(
      EMPTY,
      parseIni(CONFIG, "tolerant"),
    );

    expect(refreshed.settings.providers).toEqual([]);
    expect([refreshed.updated, refreshed.orphaned]).toEqual([[], []]);
  });
});

describe("an entry somebody typed", () => {
  it("is never touched, whatever the file says", () => {
    const before = settingsOf([handMade]);
    const after = refreshDerivedProviders(before, parseIni(CONFIG, "tolerant"));

    expect(after.settings.providers).toEqual([handMade]);
    expect(after.updated).toEqual([]);
    // Not orphaned either: `derivedFrom === null` means the file was never
    // where this entry came from, so the file cannot report on it.
    expect(after.orphaned).toEqual([]);
  });

  it("survives a configuration that describes nothing at all", () => {
    const after = refreshDerivedProviders(settingsOf([handMade]), null);

    expect(after.settings.providers).toEqual([handMade]);
    expect(after.orphaned).toEqual([]);
  });
});

describe("the bounds the list already has", () => {
  it("keeps every typed entry at the entry cap rather than pushing one out", () => {
    const many = Array.from({ length: 8 }, (_unused, index) => ({
      ...handMade,
      id: `s3-typed${index}`,
      name: `Typed ${index}`,
    }));
    const after = refreshDerivedProviders(
      settingsOf(many),
      parseIni(CONFIG, "tolerant"),
    );

    expect(after.settings.providers).toEqual(many);
    // Nothing was added, so the cap cannot have been breached: this is the
    // property that used to need a cap check of its own.
    expect(after.settings.providers).toHaveLength(8);
    expect(validateProviderIntegrationSettings(after.settings)).toBe(true);
  });
});

const s3Of = (
  settings: ProviderIntegrationSettings,
): Extract<ProviderEntry, { kind: "s3" }> => {
  const [entry] = settings.providers;
  if (entry === undefined || entry.kind !== "s3") {
    throw new Error("expected an s3 entry");
  }
  return entry;
};

const oidcVariantOf = (
  entry: Extract<ProviderEntry, { kind: "s3" }>,
): Extract<ProviderEntry, { kind: "s3" }> => ({
  ...entry,
  awsDeployment: {
    kind: entry.awsDeployment.kind,
    startUrl: entry.awsDeployment.startUrl,
    oidcRegion: entry.awsDeployment.oidcRegion,
  },
});

describe("the sign-in method of a session", () => {
  it("defaults a portal start URL to the portal session", () => {
    const [connection] = addableConnections(
      EMPTY,
      parseIni(PORTAL_CONFIG, "tolerant"),
    );

    expect(connection.deployment).toStrictEqual({
      kind: "identity-center",
      startUrl: PORTAL_URL,
      oidcRegion: "ap-northeast-1",
      method: "portal-session",
    });
  });

  it("leaves an awsapps.com start URL without a method", () => {
    const [connection] = addableConnections(
      EMPTY,
      parseIni(CONFIG, "tolerant"),
    );

    expect(connection.deployment).toStrictEqual({
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    });
  });

  it("gives a new entry from a portal start URL the portal session", () => {
    const settings = added(EMPTY, PORTAL_CONFIG);
    const entry = s3Of(settings);

    expect(entry.awsDeployment.method).toBe("portal-session");
    expect(validateProviderIntegrationSettings(settings)).toBe(true);
  });

  it("keeps an unchanged entry's method, even one stored without it", () => {
    const once = added(EMPTY, PORTAL_CONFIG);
    const stored = settingsOf([oidcVariantOf(s3Of(once))]);

    const again = refreshDerivedProviders(
      stored,
      parseIni(PORTAL_CONFIG, "tolerant"),
    );

    expect(again.settings).toEqual(stored);
    expect(s3Of(again.settings).awsDeployment).not.toHaveProperty("method");
    expect(again.updated).toEqual([]);
    expect(again.orphaned).toEqual([]);
  });

  it("keeps the portal session through a change of region", () => {
    const once = added(EMPTY, PORTAL_CONFIG);
    const entry = s3Of(once);

    const moved = refreshDerivedProviders(
      once,
      parseIni(
        PORTAL_CONFIG.replace(
          "sso_region = ap-northeast-1",
          "sso_region = us-east-1",
        ),
        "tolerant",
      ),
    );

    expect(s3Of(moved.settings).awsDeployment).toStrictEqual({
      kind: "identity-center",
      startUrl: PORTAL_URL,
      oidcRegion: "us-east-1",
      method: "portal-session",
    });
    expect(moved.updated).toEqual([entry.id]);
    expect(s3Of(moved.settings).id).toBe(entry.id);
  });

  it("keeps the OIDC method through a change of region", () => {
    const once = added(EMPTY, PORTAL_CONFIG);
    const stored = settingsOf([oidcVariantOf(s3Of(once))]);

    const moved = refreshDerivedProviders(
      stored,
      parseIni(
        PORTAL_CONFIG.replace(
          "sso_region = ap-northeast-1",
          "sso_region = us-east-1",
        ),
        "tolerant",
      ),
    );

    expect(s3Of(moved.settings).awsDeployment).toStrictEqual({
      kind: "identity-center",
      startUrl: PORTAL_URL,
      oidcRegion: "us-east-1",
    });
    expect(moved.updated).toEqual([s3Of(stored).id]);
  });

  it("drops the portal session when the start URL changes to awsapps.com", () => {
    const once = added(EMPTY, PORTAL_CONFIG);

    const moved = refreshDerivedProviders(once, parseIni(CONFIG, "tolerant"));

    expect(s3Of(moved.settings).awsDeployment).toStrictEqual({
      kind: "identity-center",
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    });
    expect(moved.updated).toEqual([s3Of(once).id]);
    expect(validateProviderIntegrationSettings(moved.settings)).toBe(true);
  });

  it("keeps OIDC when an entry from awsapps.com moves to a portal start URL", () => {
    const once = added(EMPTY, CONFIG);

    const moved = refreshDerivedProviders(
      once,
      parseIni(PORTAL_CONFIG, "tolerant"),
    );

    expect(s3Of(moved.settings).awsDeployment).toStrictEqual({
      kind: "identity-center",
      startUrl: PORTAL_URL,
      oidcRegion: "ap-northeast-1",
    });
    expect(moved.updated).toEqual([s3Of(once).id]);
  });

  it("does not offer a connection the list holds with the other method", () => {
    const stored = settingsOf([
      oidcVariantOf(s3Of(added(EMPTY, PORTAL_CONFIG))),
    ]);
    const renamed = PORTAL_CONFIG.replace(
      "[sso-session corp]",
      "[sso-session corp-again]",
    ).replace("sso_session = corp", "sso_session = corp-again");

    expect(addableConnections(stored, parseIni(renamed, "tolerant"))).toEqual(
      [],
    );
  });
});
