import { describe, expect, it } from "vitest";

import { resolveConfiguration } from "../src/domain/configuration";
import { IniParseError, parseIni, type ParsedIni } from "../src/domain/ini";
import {
  identityCenterRoot,
  issuingConnectionOf,
  issuingProviderIdOf,
} from "../src/domain/issuing-connection";
import { separateProfileSpacesInIni } from "../src/domain/profile-spaces";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";

const HOME_URL = "https://example.awsapps.com/start";
const WORK_URL = "https://other.awsapps.com/start";
const REGION = "ap-northeast-1";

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
    region: REGION,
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

const HOME = entry("s3-home0000", HOME_URL, {
  name: "home",
  derivedFrom: "home",
});

const work = (overrides: Partial<ProviderEntry> = {}): ProviderEntry =>
  entry("s3-work0000", WORK_URL, {
    name: "work",
    sources: ["s3"],
    bucket: "example-bucket",
    key: "users/{sso_attr:localpart}/extend-switch-roles",
    fetchIdentity: { kind: "profile", profileName: "Person" },
    derivedFrom: "work",
    ...overrides,
  } as Partial<ProviderEntry>);

const WORK = work();
const SETTINGS = settingsOf(HOME, WORK);

const manualOf = (workSession = "work"): string =>
  [
    "[sso-session home]",
    `sso_start_url = ${HOME_URL}`,
    `sso_region = ${REGION}`,
    "",
    "[profile default]",
    "sso_session = home",
    "sso_account_id = 111111111111",
    "sso_role_name = AdministratorAccess",
    "",
    `[sso-session ${workSession}]`,
    `sso_start_url = ${WORK_URL}`,
    `sso_region = ${REGION}`,
    "sws_sources = s3",
    "sws_s3_url = s3://example-bucket/users/{sso_attr:localpart}/extend-switch-roles",
    `sws_s3_region = ${REGION}`,
    "sws_s3_profile = Person",
    "",
    "[profile Person]",
    `sso_session = ${workSession}`,
    "sso_account_id = 222222222222",
    "sso_role_name = PersonalBase",
    `region = ${REGION}`,
    "",
  ].join("\n");

const MANUAL = manualOf();

type Values = Record<string, string>;
interface Row {
  key: string;
  source: string;
  values: Values;
}

const row = (key: string, source: string, values: Values): Row => ({
  key,
  source,
  values,
});

const profile = ({ key, source, values }: Row): string =>
  [
    `[profile ${key}]`,
    ...Object.entries(values).map(([name, value]) => `${name} = ${value}`),
    `sws_source = ${source}`,
    "",
  ].join("\n");

const SHARED_DEFAULT = row("default", "manual", {
  sso_session: "home",
  sso_account_id: "111111111111",
  sso_role_name: "AdministratorAccess",
});
const PERSON = row("Person", "manual", {
  sso_session: "work",
  sso_account_id: "222222222222",
  sso_role_name: "PersonalBase",
  region: REGION,
});
const HOME_ADMIN = row("Home-AdministratorAccess", "s3-home0000", {
  sso_account_id: "111111111111",
  sso_role_name: "AdministratorAccess",
});
const orgSandbox = (sourceProfile = "default"): Row =>
  row("Org-Sandbox-Admin", "s3-work0000", {
    role_arn: "arn:aws:iam::333333333333:role/OrgAdmin",
    source_profile: sourceProfile,
  });
const orgDev = (sourceProfile = "default"): Row =>
  row("Org-Dev-ReadOnly", "s3-work0000", {
    role_arn: "arn:aws:iam::444444444444:role/OrgReadOnly",
    source_profile: sourceProfile,
  });

const OUT_ROWS: Row[] = [
  SHARED_DEFAULT,
  PERSON,
  HOME_ADMIN,
  orgSandbox(),
  orgDev(),
];

const outOf = (rows: readonly Row[]): string => rows.map(profile).join("\n");
const OUT = outOf(OUT_ROWS);

const run = (
  out: string,
  settings: ProviderIntegrationSettings = SETTINGS,
  manualIni: string | null = MANUAL,
): ParsedIni =>
  parseIni(
    separateProfileSpacesInIni(out, { settings, manualIni }),
    "tolerant",
  );

const sourceOf = (result: ParsedIni, name: string): string | undefined =>
  result.profiles.find((candidate) => candidate.name === name)?.values
    .source_profile;

const MISSING_SET = work({
  fetchIdentity: {
    kind: "assignment",
    accountId: "222222222222",
    roleName: "MissingSet",
  },
});

describe("separateProfileSpacesInIni", () => {
  it("chains a provider's default from its own base, not the shared default of another provider", () => {
    const result = run(OUT);

    expect(sourceOf(result, "Org-Sandbox-Admin")).toBe("Person");
    expect(sourceOf(result, "Org-Dev-ReadOnly")).toBe("Person");
    const expected = parseIni(
      outOf([
        SHARED_DEFAULT,
        PERSON,
        HOME_ADMIN,
        orgSandbox("Person"),
        orgDev("Person"),
      ]),
      "tolerant",
    );
    expect(
      result.profiles.map(({ name, values }) => ({ name, values })),
    ).toEqual(expected.profiles.map(({ name, values }) => ({ name, values })));
    expect(result.sections).toEqual([]);

    const graph = resolveConfiguration(result);
    expect(
      identityCenterRoot(graph.profilesByName, "Org-Sandbox-Admin")
        ?.profileName,
    ).toBe("Person");
    const sessionSources = new Map([
      ["manual", [parseIni(MANUAL, "tolerant")]],
    ]);
    const tiedTo = (name: string): string | null =>
      issuingProviderIdOf(
        SETTINGS,
        issuingConnectionOf(graph, result, name),
        sessionSources,
      );
    expect(tiedTo("Org-Sandbox-Admin")).toBe("s3-work0000");
    expect(tiedTo("default")).toBe("s3-home0000");
  });

  it("matches the base by account and permission set and takes the first in order", () => {
    const readOnly = row("Person-ReadOnly", "manual", {
      sso_session: "work",
      sso_account_id: "222222222222",
      sso_role_name: "ReadOnly",
    });
    const alias = row("Alias", "manual", {
      sso_session: "work",
      sso_account_id: "222222222222",
      sso_role_name: "PersonalBase",
    });
    const out = outOf([
      SHARED_DEFAULT,
      readOnly,
      alias,
      PERSON,
      HOME_ADMIN,
      orgSandbox(),
      orgDev(),
    ]);
    const assignment = work({
      fetchIdentity: {
        kind: "assignment",
        accountId: "222222222222",
        roleName: "PersonalBase",
      },
    });

    expect(sourceOf(run(out), "Org-Sandbox-Admin")).toBe("Alias");
    expect(
      sourceOf(run(out, settingsOf(HOME, assignment)), "Org-Sandbox-Admin"),
    ).toBe("Alias");
  });

  it("skips a profile with the base's assignment on another connection", () => {
    const decoy = row("Decoy", "manual", {
      sso_session: "home",
      sso_account_id: "222222222222",
      sso_role_name: "PersonalBase",
    });
    const out = outOf([
      SHARED_DEFAULT,
      decoy,
      PERSON,
      HOME_ADMIN,
      orgSandbox(),
      orgDev(),
    ]);

    expect(sourceOf(run(out), "Org-Sandbox-Admin")).toBe("Person");
  });

  it("ties the base by the session's connection, not by its name", () => {
    const corpPerson = row("Person", "manual", {
      ...PERSON.values,
      sso_session: "corp",
    });
    const out = outOf([
      SHARED_DEFAULT,
      corpPerson,
      HOME_ADMIN,
      orgSandbox(),
      orgDev(),
    ]);

    expect(
      sourceOf(run(out, SETTINGS, manualOf("corp")), "Org-Sandbox-Admin"),
    ).toBe("Person");
  });

  it.each([
    ["an assignment nobody holds", settingsOf(HOME, MISSING_SET), MANUAL],
    [
      "no fetch identity",
      settingsOf(HOME, work({ fetchIdentity: null })),
      MANUAL,
    ],
    ["an unparsable manual INI", SETTINGS, ""],
  ])(
    "leaves the reference unresolved with %s",
    (_label, settings, manualIni) => {
      const result = run(OUT, settings, manualIni);

      expect(sourceOf(result, "Org-Sandbox-Admin")).toBe("default@s3-work0000");
      const resolved =
        resolveConfiguration(result).profilesByName["Org-Sandbox-Admin"];
      expect(resolved?.usable).toBe(false);
      expect(
        resolved?.diagnostics.some(
          (diagnostic) => diagnostic.code === "PROFILE_REFERENCE_MISSING",
        ),
      ).toBe(true);
    },
  );

  it("uses an untied shared default only when the provider has no base", () => {
    expect(
      sourceOf(run(OUT, settingsOf(MISSING_SET)), "Org-Sandbox-Admin"),
    ).toBe("default@s3-work0000");
    expect(
      sourceOf(
        run(OUT, settingsOf(work({ fetchIdentity: null }))),
        "Org-Sandbox-Admin",
      ),
    ).toBe("default");
  });

  it("keeps the provider's own default ahead of the identity match", () => {
    const ownDefault = (key: string): Row =>
      row(key, "s3-work0000", {
        sso_session: "work",
        sso_account_id: "222222222222",
        sso_role_name: "OrgBase",
      });

    expect(
      sourceOf(
        run(
          outOf([
            PERSON,
            HOME_ADMIN,
            ownDefault("default"),
            orgSandbox(),
            orgDev(),
          ]),
        ),
        "Org-Sandbox-Admin",
      ),
    ).toBe("default");
    expect(
      sourceOf(
        run(
          outOf([
            SHARED_DEFAULT,
            PERSON,
            HOME_ADMIN,
            ownDefault("default@s3-work0000"),
            orgSandbox("default@s3-work0000"),
            orgDev("default@s3-work0000"),
          ]),
        ),
        "Org-Sandbox-Admin",
      ),
    ).toBe("default@s3-work0000");
  });

  it("cuts a reference into another provider's space and leaves an undefined name", () => {
    const withSource = (sourceProfile: string): string =>
      outOf([
        SHARED_DEFAULT,
        PERSON,
        HOME_ADMIN,
        orgSandbox(sourceProfile),
        orgDev(),
      ]);

    expect(
      sourceOf(
        run(withSource("Home-AdministratorAccess")),
        "Org-Sandbox-Admin",
      ),
    ).toBe("Home-AdministratorAccess@s3-work0000");
    expect(sourceOf(run(withSource("Nowhere")), "Org-Sandbox-Admin")).toBe(
      "Nowhere",
    );
  });

  it("finds the base among the provider's own listing, not another provider's", () => {
    const listed = (key: string, source: string): Row =>
      row(key, source, {
        sso_account_id: "222222222222",
        sso_role_name: "PersonalBase",
      });
    const out = outOf([
      SHARED_DEFAULT,
      listed("Home-PersonalBase", "s3-home0000"),
      listed("Work-PersonalBase", "s3-work0000"),
      HOME_ADMIN,
      orgSandbox(),
      orgDev(),
    ]);
    const settings = settingsOf(
      HOME,
      work({
        sources: ["identity-center", "s3"],
        fetchIdentity: {
          kind: "assignment",
          accountId: "222222222222",
          roleName: "PersonalBase",
        },
      }),
    );

    expect(sourceOf(run(out, settings), "Org-Sandbox-Admin")).toBe(
      "Work-PersonalBase",
    );
  });

  it("propagates a parse error of the input", () => {
    expect(() =>
      separateProfileSpacesInIni("", { settings: SETTINGS, manualIni: MANUAL }),
    ).toThrow(IniParseError);
  });
});
