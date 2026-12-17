import { describe, expect, it } from "vitest";

import {
  resolveConfiguration,
  type WorkflowGraph,
} from "../src/domain/configuration";
import {
  identityCenterRoot,
  issuingConnectionOf,
  issuingProviderIdOf,
} from "../src/domain/issuing-connection";
import { parseIni, type ParsedIni } from "../src/domain/ini";
import {
  defaultProviderIntegrationSettings,
  MANUAL_PROVIDER_ID,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "../src/domain/provider-integration";
import { type ProviderFetchIdentity } from "../src/domain/identity-center-authorization";
import { separateProfileSpacesInIni } from "../src/domain/profile-spaces";
import {
  readSourceProfiles,
  resolveScriptOutput,
  type ScriptSource,
} from "../src/domain/script";
import { profilesFromSources } from "../src/sandbox/script-stages";

const HOME_URL = "https://example.awsapps.com/start";
const WORK_URL = "https://other.awsapps.com/start";
const REGION = "ap-northeast-1";
const HOME_PROVIDER_ID = "s3-home0000";
const WORK_PROVIDER_ID = "s3-work0000";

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

const homeProvider = (): ProviderEntry =>
  entry(HOME_PROVIDER_ID, HOME_URL, {
    name: "home",
    sources: ["identity-center"],
    fetchIdentity: null,
    derivedFrom: "home",
  });

const workProvider = (fetchIdentity: ProviderFetchIdentity): ProviderEntry =>
  entry(WORK_PROVIDER_ID, WORK_URL, {
    name: "work",
    kind: "s3",
    sources: ["s3"],
    bucket: "example-bucket",
    key: "users/{sso_attr:localpart}/extend-switch-roles",
    fetchIdentity,
    derivedFrom: "work",
  });

const manualIniOf = (base: string, s3Profile: string | null): string =>
  `[sso-session home]
sso_start_url = ${HOME_URL}
sso_region = ${REGION}

[profile default]
sso_session = home
sso_account_id = 111111111111
sso_role_name = AdministratorAccess

[sso-session work]
sso_start_url = ${WORK_URL}
sso_region = ${REGION}
sws_sources = s3
sws_s3_url = s3://example-bucket/users/{sso_attr:localpart}/extend-switch-roles
sws_s3_region = ${REGION}
${s3Profile === null ? "" : `sws_s3_profile = ${s3Profile}\n`}
[profile ${base}]
sso_session = work
sso_account_id = 222222222222
sso_role_name = PersonalBase
region = ${REGION}
`;

const MANUAL_INI = manualIniOf("Person", "Person");

const ORG_PROFILES = `[profile Org-Sandbox-Admin]
role_arn = arn:aws:iam::333333333333:role/OrgAdmin
source_profile = default

[profile Org-Dev-ReadOnly]
role_arn = arn:aws:iam::444444444444:role/OrgReadOnly
source_profile = default
`;

const WORK_INI = ORG_PROFILES;

const WORK_INI_WITH_DEFAULT = `[profile default]
sso_session = work
sso_account_id = 222222222222
sso_role_name = OrgBase

${ORG_PROFILES}`;

const PERSON_FETCH: ProviderFetchIdentity = {
  kind: "profile",
  profileName: "Person",
};

const sourcesOf = (manualIni: string, workIni: string): ScriptSource[] => [
  {
    kind: "manual",
    providerId: MANUAL_PROVIDER_ID,
    providerName: "manual",
    revision: null,
    text: manualIni,
    profiles: readSourceProfiles(manualIni).profiles,
  },
  {
    kind: "s3",
    providerId: WORK_PROVIDER_ID,
    providerName: "work",
    revision: null,
    identity: {
      region: REGION,
      bucket: "example-bucket",
      key: "users/example/extend-switch-roles",
    },
    text: workIni,
    profiles: readSourceProfiles(workIni).profiles,
  },
];

interface Configured {
  parsed: ParsedIni;
  graph: WorkflowGraph;
  settings: ProviderIntegrationSettings;
  sessionSources: ReadonlyMap<string, readonly ParsedIni[]>;
}

const configure = (
  manualIni: string,
  workIni: string,
  workFetch: ProviderFetchIdentity,
): Configured => {
  const settings = settingsOf(homeProvider(), workProvider(workFetch));
  const result = resolveScriptOutput(
    profilesFromSources(sourcesOf(manualIni, workIni)),
  );
  if (!result.ok) {
    throw new Error(`script output rejected: ${result.code}`);
  }
  const separated = separateProfileSpacesInIni(result.ini, {
    settings,
    manualIni,
  });
  const parsed = parseIni(separated, "tolerant");
  return {
    parsed,
    graph: resolveConfiguration(parsed),
    settings,
    sessionSources: new Map([
      [MANUAL_PROVIDER_ID, [parseIni(manualIni, "tolerant")]],
    ]),
  };
};

const rootOf = (
  configured: Configured,
  profileName: string,
): string | undefined =>
  identityCenterRoot(configured.graph.profilesByName, profileName)?.profileName;

const providerOf = (
  configured: Configured,
  profileName: string,
): string | null =>
  issuingProviderIdOf(
    configured.settings,
    issuingConnectionOf(configured.graph, configured.parsed, profileName),
    configured.sessionSources,
  );

const profileNamed = (parsed: ParsedIni, name: string) =>
  parsed.profiles.find((profile) => profile.name === name);

describe("A provider's profiles chain from that provider's base", () => {
  it("resolves the organisation profiles to the work base and issues them through the work provider", () => {
    const configured = configure(MANUAL_INI, WORK_INI, PERSON_FETCH);

    expect(rootOf(configured, "Org-Sandbox-Admin")).toBe("Person");
    expect(providerOf(configured, "Org-Sandbox-Admin")).toBe(WORK_PROVIDER_ID);
    expect(configured.graph.profilesByName["Org-Sandbox-Admin"]?.usable).toBe(
      true,
    );
    expect(
      profileNamed(configured.parsed, "Org-Sandbox-Admin")?.values
        .source_profile,
    ).toBe("Person");
    expect(rootOf(configured, "Org-Dev-ReadOnly")).toBe("Person");

    expect(rootOf(configured, "default")).toBe("default");
    expect(providerOf(configured, "default")).toBe(HOME_PROVIDER_ID);
  });

  it.each([
    {
      row: "profile",
      manualIni: manualIniOf("WorkBase", "WorkBase"),
      workFetch: { kind: "profile", profileName: "WorkBase" } as const,
    },
    {
      row: "assignment",
      manualIni: manualIniOf("WorkBase", null),
      workFetch: {
        kind: "assignment",
        accountId: "222222222222",
        roleName: "PersonalBase",
      } as const,
    },
  ])(
    "finds the base by connection, account and permission set when it is renamed ($row)",
    ({ manualIni, workFetch }) => {
      const configured = configure(manualIni, WORK_INI, workFetch);

      expect(rootOf(configured, "Org-Sandbox-Admin")).toBe("WorkBase");
      expect(providerOf(configured, "Org-Sandbox-Admin")).toBe(
        WORK_PROVIDER_ID,
      );
      expect(profileNamed(configured.parsed, "Person")).toBeUndefined();
    },
  );

  it("keeps a same-named work profile under its own key and leaves the shared default alone", () => {
    const configured = configure(
      MANUAL_INI,
      WORK_INI_WITH_DEFAULT,
      PERSON_FETCH,
    );

    const names = configured.parsed.profiles.map((profile) => profile.name);
    expect(names).toEqual(
      expect.arrayContaining(["default", "default@s3-work0000"]),
    );

    const shared = profileNamed(configured.parsed, "default");
    expect(shared?.values.sws_source).toBe("manual");
    expect(shared?.values.sso_account_id).toBe("111111111111");

    const scoped = profileNamed(configured.parsed, "default@s3-work0000");
    expect(scoped?.values.sws_source).toBe(WORK_PROVIDER_ID);
    expect(scoped?.values.sso_role_name).toBe("OrgBase");

    expect(rootOf(configured, "Org-Sandbox-Admin")).toBe("default@s3-work0000");
    expect(providerOf(configured, "Org-Sandbox-Admin")).toBe(WORK_PROVIDER_ID);

    expect(rootOf(configured, "default")).toBe("default");
    expect(providerOf(configured, "default")).toBe(HOME_PROVIDER_ID);
  });
});
