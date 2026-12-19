import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  inspectConfiguration,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import {
  separateProfileSpacesInIni,
  type ProfileSpaceContext,
} from "../src/domain/profile-spaces";
import {
  defaultProviderIntegrationSettings,
  type ProviderEntry,
} from "../src/domain/provider-integration";

class MemoryRepository implements ConfigurationRepository {
  value: ActiveConfiguration | null = null;
  writes = 0;
  constructor(private readonly failWrites = false) {}
  async read(): Promise<ActiveConfiguration | null> {
    return this.value;
  }
  async write(value: ActiveConfiguration): Promise<void> {
    this.writes += 1;
    if (this.failWrites) throw new Error("storage refused");
    this.value = value;
  }
}

const USABLE = [
  "[profile base]",
  "aws_account_id = 000000000000",
  "role_name = Base",
  "[profile child]",
  "role_arn = arn:aws:iam::000000000000:role/Child",
  "source_profile = base",
  "",
].join("\n");

const MALFORMED = USABLE.replace(
  "role_name = Base",
  "role_name = Base\nthis line is not a key value pair",
);

const codes = (items: readonly { code: string }[]) =>
  items.map((item) => item.code);

describe("Activating a configuration after the check was split out", () => {
  it("activates a usable configuration and bumps the revision", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository);

    const first = await service.activateManual(USABLE);
    const second = await service.activateManual(USABLE);

    expect(first.ok && first.active.revision).toBe(1);
    expect(second.ok && second.active.revision).toBe(2);
    expect(repository.value?.rawIni).toBe(USABLE);
    expect(inspectConfiguration(USABLE, "strict").ok).toBe(true);
  });

  it("refuses text without a profile with the parser's diagnostics and writes nothing", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository);
    const text = "this is not a configuration\n";

    const result = await service.activateManual(text);
    const inspection = inspectConfiguration(text, "strict");

    expect(result.ok).toBe(false);
    expect(repository.writes).toBe(0);
    expect(inspection.ok).toBe(false);
    expect(!result.ok && result.diagnostics).toEqual(
      !inspection.ok && inspection.diagnostics,
    );
    expect(
      (!result.ok ? result.diagnostics : []).map((item) => item.message),
    ).not.toContain("Configuration could not be activated.");
  });

  it("holds a malformed line to an error when manual and to a warning when provided", async () => {
    const manual = await new ConfigurationService(
      new MemoryRepository(),
    ).activateManual(MALFORMED);
    const provided = await new ConfigurationService(
      new MemoryRepository(),
    ).activateProvided(MALFORMED);
    const severities = (result: typeof manual) =>
      result.ok
        ? result.active.diagnostics
            .filter((item) => item.code === "CONFIG_PARSE_RECOVERED")
            .map((item) => item.severity)
        : null;

    expect(severities(manual)).toEqual(["error"]);
    expect(severities(provided)).toEqual(["warning"]);
  });

  it("refuses a configuration without a usable profile and keeps the previous one", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository);
    await service.activateManual(USABLE);

    const result = await service.activateManual("[profile lonely]\n");

    expect(result.ok).toBe(false);
    expect(codes(!result.ok ? result.diagnostics : []).at(-1)).toBe(
      "NO_USABLE_PROFILE",
    );
    expect(!result.ok && result.active?.rawIni).toBe(USABLE);
    expect(repository.writes).toBe(1);
  });

  it("reports a failed write as CONFIG_PARSE_FAILED", async () => {
    const repository = new MemoryRepository(true);
    const service = new ConfigurationService(repository);

    const result = await service.activateManual(USABLE);

    expect(repository.writes).toBe(1);
    expect(result).toEqual({
      ok: false,
      active: null,
      diagnostics: [
        expect.objectContaining({
          code: "CONFIG_PARSE_FAILED",
          message: "Configuration could not be activated.",
        }),
      ],
    });
  });
});

const MANUAL_INI = [
  "[sso-session home]",
  "sso_start_url = https://example.awsapps.com/start",
  "sso_region = ap-northeast-1",
  "[profile default]",
  "sso_session = home",
  "sso_account_id = 111111111111",
  "sso_role_name = AdministratorAccess",
  "[sso-session work]",
  "sso_start_url = https://other.awsapps.com/start",
  "sso_region = ap-northeast-1",
  "sws_sources = s3",
  "sws_s3_url = s3://example-bucket/users/{sso_attr:localpart}/extend-switch-roles",
  "sws_s3_region = ap-northeast-1",
  "sws_s3_account_id = 210987654321\nsws_s3_role_name = ExampleRole",
  "[profile Person]",
  "sso_session = work",
  "sso_account_id = 222222222222",
  "sso_role_name = PersonalBase",
  "region = ap-northeast-1",
  "",
].join("\n");

const PROVIDED = [
  MANUAL_INI,
  "[profile Org-Sandbox-Admin]",
  "role_arn = arn:aws:iam::333333333333:role/OrgAdmin",
  "source_profile = default",
  "sws_source = s3-work0000",
  "",
].join("\n");

const providerEntries = (): ProviderEntry[] => [
  {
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
      startUrl: "https://example.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    },
    fetchIdentity: null,
    derivedFrom: "home",
  },
  {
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
      startUrl: "https://other.awsapps.com/start",
      oidcRegion: "ap-northeast-1",
    },
    fetchIdentity: { accountId: "210987654321", rolePatterns: ["ExampleRole"] },
    derivedFrom: "work",
  },
];

const CONTEXT: ProfileSpaceContext = {
  settings: {
    ...defaultProviderIntegrationSettings(),
    providers: providerEntries(),
  },
  manualIni: MANUAL_INI,
};

describe("Separating provider spaces before a provided activation is stored", () => {
  it("stores the separated text for a provided activation", async () => {
    const repository = new MemoryRepository();
    let calls = 0;
    const service = new ConfigurationService(
      repository,
      undefined,
      async () => {
        calls += 1;
        return CONTEXT;
      },
    );

    const result = await service.activateProvided(PROVIDED);

    const separated = separateProfileSpacesInIni(PROVIDED, CONTEXT);
    expect(result.ok).toBe(true);
    expect(calls).toBe(1);
    expect(repository.value?.rawIni).toBe(separated);
    expect(repository.value?.rawIni).not.toBe(PROVIDED);
    expect(
      repository.value?.graph.profilesByName["Org-Sandbox-Admin"]
        ?.sourceProfileName,
    ).toBe("default@s3-work0000");
    expect(result.ok && result.active.rawIni).toBe(repository.value?.rawIni);
  });

  it("never separates a manual activation", async () => {
    const repository = new MemoryRepository();
    let calls = 0;
    const service = new ConfigurationService(
      repository,
      undefined,
      async () => {
        calls += 1;
        return CONTEXT;
      },
    );

    const result = await service.activateManual(PROVIDED);

    expect(result.ok).toBe(true);
    expect(repository.value?.rawIni).toBe(PROVIDED);
    expect(calls).toBe(0);
  });

  it("fails closed when the profile spaces cannot be read", async () => {
    const repository = new MemoryRepository();
    const service = new ConfigurationService(repository, undefined, () =>
      Promise.reject(new Error("storage unavailable")),
    );

    const first = await service.activateManual(USABLE);
    const second = await service.activateProvided(PROVIDED);

    expect(first.ok && first.active.revision).toBe(1);
    expect(second).toEqual({
      ok: false,
      active: expect.objectContaining({ rawIni: USABLE, revision: 1 }),
      diagnostics: [
        expect.objectContaining({
          code: "CONFIG_PARSE_FAILED",
          message: "Configuration could not be activated.",
        }),
      ],
    });
    expect(repository.writes).toBe(1);
  });

  it("keeps the parser's diagnostics for unparseable provided text", async () => {
    const repository = new MemoryRepository();
    const text = "this is not a configuration\n";
    const service = new ConfigurationService(
      repository,
      undefined,
      async () => CONTEXT,
    );

    const result = await service.activateProvided(text);
    const inspection = inspectConfiguration(text, "tolerant");

    expect(result.ok).toBe(false);
    expect(!result.ok && result.diagnostics).toEqual(
      !inspection.ok ? inspection.diagnostics : [],
    );
    expect(repository.writes).toBe(0);
  });

  it("separates inside the activation queue", async () => {
    const repository = new MemoryRepository();
    let calls = 0;
    let release: (context: ProfileSpaceContext) => void = () => {};
    const service = new ConfigurationService(repository, undefined, () => {
      calls += 1;
      if (calls === 1)
        return new Promise<ProfileSpaceContext>((resolve) => {
          release = resolve;
        });
      return Promise.resolve(CONTEXT);
    });

    const a = service.activateProvided(PROVIDED);
    const b = service.activateProvided(USABLE);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(calls).toBe(1);

    release(CONTEXT);
    const [first, second] = await Promise.all([a, b]);

    expect(first.ok && first.active.revision).toBe(1);
    expect(second.ok && second.active.revision).toBe(2);
    expect(repository.value?.rawIni).toBe(USABLE);
  });
});
