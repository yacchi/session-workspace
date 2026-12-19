import { describe, expect, it } from "vitest";

import {
  ScriptPreview,
  scriptPreviewSources,
} from "../src/application/script-preview";
import { identityCenterRoot } from "../src/domain/issuing-connection";
import { parseIni } from "../src/domain/ini";
import { separateProfileSpacesInIni } from "../src/domain/profile-spaces";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
  type ProviderIntegrationSettings,
  type ProviderSourceRef,
} from "../src/domain/provider-integration";
import type { ScriptSource } from "../src/domain/script";
import {
  SCRIPT_CACHE_SCHEMA_VERSION,
  type StoredScriptSource,
} from "../src/domain/script-cache";
import type { ScriptExecutor } from "../src/infrastructure/sandbox-script-adapter";
import type { ScriptCacheRepository } from "../src/infrastructure/script-cache-repository";

const REF: ProviderSourceRef = {
  providerId: "s3-provider",
  providerName: "Provider",
  sourceKind: "s3",
};

const STORED: StoredScriptSource = {
  schemaVersion: SCRIPT_CACHE_SCHEMA_VERSION,
  providerId: REF.providerId,
  providerName: REF.providerName,
  identity: {
    kind: "s3",
    region: "us-east-1",
    bucket: "bucket",
    key: "config.ini",
  },
  sourceRevision: "rev-1",
  sourceText:
    "[profile from-provider]\nrole_arn = arn:aws:iam::000000000000:role/R\n",
  fetchedAt: 1,
};

const refuse = (name: string) => async (): Promise<never> => {
  throw new Error(`${name} must not be called by a preview`);
};

const readOnlyRepository = (): ScriptCacheRepository => ({
  readSource: async () => STORED,
  readSources: async (refs) =>
    refs.some((ref) => ref.providerId === STORED.providerId) ? [STORED] : [],
  readCache: async () => null,
  writeSource: refuse("writeSource"),
  removeSource: refuse("removeSource"),
  retainSources: refuse("retainSources"),
  writeCache: refuse("writeCache"),
  clearCache: refuse("clearCache"),
  clear: refuse("clear"),
});

const recordingExecutor = (
  output = "[profile out]\nrole_arn = arn:aws:iam::000000000000:role/R\n",
) => {
  const seen: Array<{ sources: ScriptSource[]; previousIni: string }> = [];
  const executor = {
    validateSyntax: async () => ({ ok: true, kind: "syntax-valid" }),
    run: async (input: { sources: ScriptSource[]; previousIni: string }) => {
      seen.push({ sources: input.sources, previousIni: input.previousIni });
      return {
        ok: true,
        kind: "output",
        output,
      };
    },
  } as unknown as ScriptExecutor;
  return { executor, seen };
};

const sourcesWith = (manualIni: string | null | undefined) =>
  scriptPreviewSources({
    repository: readOnlyRepository(),
    providerSources: async () => [REF],
    savedManualIni: refuse("savedManualIni"),
    previousIni: async () => "[profile active]\n",
    manualIni,
  });

describe("A preview on a proposed manual configuration", () => {
  it("reads the proposal instead of the saved manual configuration and writes nothing", async () => {
    const { executor, seen } = recordingExecutor();
    const proposed =
      "[profile proposed]\nrole_arn = arn:aws:iam::000000000000:role/P\n";

    const result = await new ScriptPreview(executor, sourcesWith(proposed)).run(
      "const pipeline = [];",
    );

    expect(result.ok).toBe(true);
    expect(seen).toHaveLength(1);
    expect(
      seen[0].sources.map((source) => [source.providerId, source.kind]),
    ).toEqual([
      ["manual", "manual"],
      ["s3-provider", "s3"],
    ]);
    const manual = seen[0].sources[0];
    expect(manual.kind === "manual" ? manual.text : null).toBe(proposed);
    expect(seen[0].previousIni).toBe("[profile active]\n");
  });

  it("drops the manual source for an empty proposal without reading the saved one", async () => {
    const { executor, seen } = recordingExecutor();

    await new ScriptPreview(executor, sourcesWith("")).run(
      "const pipeline = [];",
    );

    expect(seen[0].sources.map((source) => source.providerId)).toEqual([
      "s3-provider",
    ]);
  });

  it("reads the saved manual configuration when nothing is proposed", async () => {
    const { executor, seen } = recordingExecutor();
    let reads = 0;

    await new ScriptPreview(
      executor,
      scriptPreviewSources({
        repository: readOnlyRepository(),
        providerSources: async () => [REF],
        savedManualIni: async () => {
          reads += 1;
          return "[profile saved]\nrole_arn = arn:aws:iam::000000000000:role/S\n";
        },
        previousIni: async () => "",
      }),
    ).run("const pipeline = [];");

    expect(reads).toBe(1);
    const manual = seen[0].sources[0];
    expect(manual.kind === "manual" ? manual.text : null).toContain(
      "[profile saved]",
    );
  });
});

describe("A preview of a provider's shared configuration", () => {
  const HOME_URL = "https://example.awsapps.com/start";
  const WORK_URL = "https://other.awsapps.com/start";
  const MANUAL = `[sso-session home]
sso_start_url = ${HOME_URL}
sso_region = ap-northeast-1
[profile default]
sso_session = home
sso_account_id = 111111111111
sso_role_name = AdministratorAccess
[sso-session work]
sso_start_url = ${WORK_URL}
sso_region = ap-northeast-1
sws_sources = s3
sws_s3_url = s3://example-bucket/users/{sso_attr:localpart}/extend-switch-roles
sws_s3_region = ap-northeast-1
sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole
[profile Person]
sso_session = work
sso_account_id = 222222222222
sso_role_name = PersonalBase
region = ap-northeast-1
`;
  const OUTPUT = `[profile default]
sso_session = home
sso_account_id = 111111111111
sso_role_name = AdministratorAccess
sws_source = manual
[profile Person]
sso_session = work
sso_account_id = 222222222222
sso_role_name = PersonalBase
region = ap-northeast-1
sws_source = manual
[profile Org-Sandbox-Admin]
role_arn = arn:aws:iam::333333333333:role/OrgAdmin
source_profile = default
sws_source = s3-work0000
`;

  const home: ProviderEntry = {
    id: "s3-home0000",
    name: "home",
    enabled: true,
    kind: "s3",
    sources: ["identity-center"],
    region: "ap-northeast-1",
    bucket: "",
    key: "",
    awsDeployment: {
      kind: "identity-center",
      startUrl: HOME_URL,
      oidcRegion: "ap-northeast-1",
    },
    fetchIdentity: null,
    derivedFrom: "home",
  };
  const work: ProviderEntry = {
    id: "s3-work0000",
    name: "work",
    enabled: true,
    kind: "s3",
    sources: ["s3"],
    region: "ap-northeast-1",
    bucket: "example-bucket",
    key: "users/{sso_attr:localpart}/extend-switch-roles",
    awsDeployment: {
      kind: "identity-center",
      startUrl: WORK_URL,
      oidcRegion: "ap-northeast-1",
    },
    fetchIdentity: { accountId: "210987654321", rolePatterns: ["ExampleRole"] },
    derivedFrom: "work",
  };
  const settings: ProviderIntegrationSettings = {
    ...defaultProviderIntegrationSettings(),
    providers: [home, work],
  };

  it("separates the spaces of provider-space profiles and graphs the separated text", async () => {
    const { executor, seen } = recordingExecutor(OUTPUT);
    let reads = 0;
    const result = await new ScriptPreview(
      executor,
      scriptPreviewSources({
        repository: readOnlyRepository(),
        providerSources: async () => [REF],
        savedManualIni: async () => {
          reads += 1;
          return MANUAL;
        },
        previousIni: async () => "",
        settings: () => settings,
      }),
    ).run("const pipeline = [];");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(reads).toBe(1);
    const manual = seen[0].sources.find((source) => source.kind === "manual");
    expect(manual?.kind === "manual" ? manual.text : null).toBe(MANUAL);

    const context = { settings, manualIni: MANUAL };
    const separated = parseIni(result.rawIni, "tolerant").profiles.find(
      (profile) => profile.name === "Org-Sandbox-Admin",
    );
    expect(separated?.values.source_profile).toBe("default@s3-work0000");
    expect(result.rawIni).toBe(separateProfileSpacesInIni(OUTPUT, context));
    expect(result.rawIni).not.toBe(OUTPUT);
    expect(
      result.graph.profilesByName["Org-Sandbox-Admin"].sourceProfileName,
    ).toBe("default@s3-work0000");
    expect(
      identityCenterRoot(result.graph.profilesByName, "Org-Sandbox-Admin"),
    ).toBeNull();
  });

  it("reports an unparsable separated configuration as an invalid result", async () => {
    const { executor } = recordingExecutor(
      `[sso-session x]\nsso_start_url = ${HOME_URL}\n`,
    );

    const result = await new ScriptPreview(
      executor,
      scriptPreviewSources({
        repository: readOnlyRepository(),
        providerSources: async () => [REF],
        savedManualIni: async () => MANUAL,
        previousIni: async () => "",
        settings: () => settings,
      }),
    ).run("const pipeline = [];");

    expect(result).toEqual({
      ok: false,
      code: "SCRIPT_RESULT_INVALID",
      detail: "No configuration profiles were found.",
    });
  });
});
