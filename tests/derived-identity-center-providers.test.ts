import { describe, expect, it } from "vitest";

import {
  addableConnections,
  applyDeclaredS3Source,
  derivedProviderEntry,
  derivedProviderName,
  refreshDerivedProviders,
} from "../src/domain/derived-identity-center-providers";
import { identityCenterConnectionsOfIni } from "../src/domain/identity-center-from-config";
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
    accountId: "999999999999",
    rolePatterns: ["Reader"],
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

  it("switches the new entry on, because Connect is what saves it", () => {
    expect(added(EMPTY, CONFIG).providers[0].enabled).toBe(true);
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
  it("is not touched by a session of another IAM Identity Center", () => {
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

const S3_URL = "s3://example-config-bucket/users/{sso_user_name}/roles.ini";

const declaring = (base: string, url: string): string =>
  base.replace(
    "[sso-session corp]",
    `[sso-session corp]\nsws_s3_url = ${url}\nsws_s3_account_id = 111111111111\nsws_s3_role_name = Admin`,
  );

const DECLARED = declaring(CONFIG, S3_URL);

const connectionOf = (ini: string, sessionName = "corp") => {
  const found = identityCenterConnectionsOfIni(parseIni(ini, "tolerant")).find(
    (connection) => connection.sessionName === sessionName,
  );
  if (found === undefined) {
    throw new Error(`no session ${sessionName}`);
  }
  return found;
};

const typedS3Fields = (
  entry: Extract<ProviderEntry, { kind: "s3" }>,
): Extract<ProviderEntry, { kind: "s3" }> => ({
  ...entry,
  sources: ["identity-center", "s3"] as SelectableProviderSourceKind[],
  region: "us-east-1",
  bucket: "bucket",
  key: "config.ini",
});

describe("the S3 source an INI declares", () => {
  it("gives a new entry the declared source and switches it on", () => {
    const entry = derivedProviderEntry(connectionOf(DECLARED), [], fixedRandom);

    expect(entry).toMatchObject({
      name: "corp",
      enabled: true,
      sources: ["identity-center", "s3"],
      region: "ap-northeast-1",
      bucket: "example-config-bucket",
      key: "users/{sso_user_name}/roles.ini",
      fetchIdentity: { accountId: "111111111111", rolePatterns: ["Admin"] },
      derivedFrom: "corp",
    });
    expect(validateProviderIntegrationSettings(settingsOf([entry]))).toBe(true);
  });

  it("leaves an entry alone when the declaration is absent or broken", () => {
    const entry = derivedProviderEntry(connectionOf(CONFIG), [], fixedRandom);

    expect(applyDeclaredS3Source(entry, { kind: "none" })).toBe(entry);
    expect(
      applyDeclaredS3Source(entry, { kind: "invalid", problem: "url-invalid" }),
    ).toBe(entry);
  });

  it("keeps the canonical source order and never repeats s3", () => {
    const declared = connectionOf(DECLARED).s3;
    const entry = derivedProviderEntry(connectionOf(CONFIG), [], fixedRandom);

    expect(
      applyDeclaredS3Source({ ...entry, sources: ["s3"] }, declared).sources,
    ).toEqual(["s3"]);
    expect(
      applyDeclaredS3Source(
        { ...entry, sources: ["identity-center"] },
        declared,
      ).sources,
    ).toEqual(["identity-center", "s3"]);
  });

  it("fills in the S3 source of a stored entry that did not have one", () => {
    const stored = settingsOf([
      derivedProviderEntry(connectionOf(CONFIG), [], fixedRandom),
    ]);

    const synced = refreshDerivedProviders(
      stored,
      parseIni(DECLARED, "tolerant"),
    );
    const [entry] = synced.settings.providers;
    if (entry.kind !== "s3") {
      throw new Error("expected an s3 entry");
    }

    expect(synced.updated).toEqual([entry.id]);
    expect(entry).toMatchObject({
      id: stored.providers[0].id,
      name: "corp",
      enabled: true,
      derivedFrom: "corp",
      awsDeployment: s3Of(stored).awsDeployment,
      region: "ap-northeast-1",
      bucket: "example-config-bucket",
      key: "users/{sso_user_name}/roles.ini",
      sources: ["identity-center", "s3"],
      fetchIdentity: { accountId: "111111111111", rolePatterns: ["Admin"] },
    });
  });

  it("leaves a stored entry that already matches the declaration untouched", () => {
    const stored = settingsOf([
      derivedProviderEntry(connectionOf(DECLARED), [], fixedRandom),
    ]);

    const synced = refreshDerivedProviders(
      stored,
      parseIni(DECLARED, "tolerant"),
    );

    expect(synced.settings).toEqual(stored);
    expect(synced.updated).toEqual([]);
    expect(synced.orphaned).toEqual([]);
    expect(synced.problems).toEqual([]);
  });

  it("follows a changed key in the declaration", () => {
    const stored = settingsOf([
      derivedProviderEntry(connectionOf(DECLARED), [], fixedRandom),
    ]);

    const synced = refreshDerivedProviders(
      stored,
      parseIni(
        declaring(CONFIG, "s3://example-config-bucket/next.ini"),
        "tolerant",
      ),
    );
    const [entry] = synced.settings.providers;

    expect(entry).toMatchObject({ key: "next.ini" });
    expect(synced.updated).toEqual([stored.providers[0].id]);
  });

  it("keeps the S3 fields the user typed when the declared URL is broken, and reports it", () => {
    const typed = settingsOf([
      typedS3Fields(
        derivedProviderEntry(connectionOf(CONFIG), [], fixedRandom),
      ),
    ]);

    const synced = refreshDerivedProviders(
      typed,
      parseIni(declaring(CONFIG, "not-a-url"), "tolerant"),
    );

    expect(synced.settings).toEqual(typed);
    expect(synced.updated).toEqual([]);
    expect(synced.problems).toEqual([
      { sessionName: "corp", problem: "url-invalid" },
    ]);
  });

  it("keeps the S3 fields the user typed when the session declares no source", () => {
    const typed = settingsOf([
      typedS3Fields(
        derivedProviderEntry(connectionOf(CONFIG), [], fixedRandom),
      ),
    ]);

    const synced = refreshDerivedProviders(typed, parseIni(CONFIG, "tolerant"));

    expect(synced.settings).toEqual(typed);
    expect(synced.updated).toEqual([]);
    expect(synced.problems).toEqual([]);
  });

  it("changes the S3 source and nothing else the reader chose", () => {
    const stored = settingsOf([
      {
        ...derivedProviderEntry(
          connectionOf(declaring(PORTAL_CONFIG, S3_URL)),
          [],
          fixedRandom,
        ),
        name: "Production",
        enabled: false,
      },
    ]);

    const synced = refreshDerivedProviders(
      stored,
      parseIni(
        declaring(PORTAL_CONFIG, "s3://example-config-bucket/next.ini"),
        "tolerant",
      ),
    );
    const [entry] = synced.settings.providers;
    if (entry.kind !== "s3") {
      throw new Error("expected an s3 entry");
    }

    expect(entry).toMatchObject({
      id: stored.providers[0].id,
      name: "Production",
      enabled: false,
      derivedFrom: "corp",
      key: "next.ini",
    });
    expect(entry.awsDeployment).toStrictEqual({
      kind: "identity-center",
      startUrl: PORTAL_URL,
      oidcRegion: "ap-northeast-1",
      method: "portal-session",
    });
    expect(synced.updated).toEqual([entry.id]);
  });

  it("finds an entry under the session it derives from, even when a twin session was collapsed", () => {
    const twins = `${DECLARED}\n\n[sso-session corp-again]\nsso_region = ap-northeast-1\nsso_start_url = https://example.awsapps.com/start\nsws_s3_url = s3://example-config-bucket/again.ini\nsws_s3_account_id = 111111111111\nsws_s3_role_name = Admin\n`;
    const stored = settingsOf([
      derivedProviderEntry(connectionOf(twins, "corp-again"), [], fixedRandom),
    ]);

    const synced = refreshDerivedProviders(
      stored,
      parseIni(twins.replace("again.ini", "renamed.ini"), "tolerant"),
    );

    expect(synced.orphaned).toEqual([]);
    expect(synced.updated).toEqual([stored.providers[0].id]);
    expect(synced.settings.providers[0]).toMatchObject({
      derivedFrom: "corp-again",
      key: "renamed.ini",
    });
  });

  it("reports every invalid declaration in INI order, even with no entry derived from it", () => {
    const broken = `${declaring(CONFIG, "not-a-url")}\n\n[sso-session corp-again]\nsso_region = ap-northeast-1\nsso_start_url = https://example.awsapps.com/start\nsws_s3_url = s3://example-config-bucket/again.ini\n`;

    const synced = refreshDerivedProviders(EMPTY, parseIni(broken, "tolerant"));

    expect(synced.settings.providers).toEqual([]);
    expect(synced.problems).toEqual([
      { sessionName: "corp", problem: "url-invalid" },
      { sessionName: "corp-again", problem: "pattern-incomplete" },
    ]);
  });

  it("reports no problem for a valid declaration or when there is no configuration", () => {
    expect(
      refreshDerivedProviders(EMPTY, parseIni(DECLARED, "tolerant")).problems,
    ).toEqual([]);
    expect(refreshDerivedProviders(EMPTY, null).problems).toEqual([]);
  });
});
