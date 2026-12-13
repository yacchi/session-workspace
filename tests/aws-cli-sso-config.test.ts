import { describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
  type ConfigurationRepository,
} from "../src/application/configuration-service";
import { parseIni } from "../src/domain/ini";
import {
  hasUsableSwitchableProfile,
  resolveConfiguration,
  resolveIni,
} from "../src/domain/configuration";

// The exact shape a real AWS CLI SSO config takes once it has role-switch
// profiles layered on top of an SSO base.
const awsCliSsoConfig = `[sso-session example]
sso_start_url = https://example.awsapps.com/start
sso_region = ap-northeast-1
sso_registration_scopes = sso:account:access

[profile default]
sso_session = example
sso_account_id = 210987654321
sso_role_name = WorkspaceUser
region = ap-northeast-1

[profile team-admin]
role_arn = arn:aws:iam::111111111111:role/AdministratorAccess
source_profile = default

[profile team-poweruser]
role_arn = arn:aws:iam::222222222222:role/PowerUserAccess
source_profile = default

[profile team-route53]
role_arn = arn:aws:iam::333333333333:role/Route53FullAccess
source_profile = default
`;

class MemoryRepository implements ConfigurationRepository {
  private value: ActiveConfiguration | null = null;
  async read(): Promise<ActiveConfiguration | null> {
    return this.value;
  }
  async write(value: ActiveConfiguration): Promise<void> {
    this.value = value;
  }
}

describe("AWS CLI SSO configuration", () => {
  it("resolves a real AWS CLI SSO config with role-switch profiles", () => {
    const parsed = parseIni(awsCliSsoConfig);
    expect(parsed.profiles.map((p) => p.name)).toEqual([
      "default",
      "team-admin",
      "team-poweruser",
      "team-route53",
    ]);
    expect(parsed.sections).toEqual([
      {
        type: "sso-session",
        name: "example",
        order: 0,
        // Where the header is, so a defect can be pointed at rather than
        // described. Asserted loosely because this test is about the content.
        line: expect.any(Number),
        // Nothing indented under a setting here, which is the ordinary case.
        subsections: {},
        values: {
          sso_start_url: "https://example.awsapps.com/start",
          sso_region: "ap-northeast-1",
          sso_registration_scopes: "sso:account:access",
        },
      },
    ]);

    const graph = resolveConfiguration(parsed);
    // Nothing is reported at all: the sso-session section is not a profile and
    // no profile is rejected because of its source.
    expect(graph.diagnostics).toEqual([]);
    // THE BASE IS BOTH. It is the identity the others chain from, and it is an
    // Identity Center assignment in its own right — `GetRoleCredentials` takes
    // an account and a permission set, which is exactly what it carries, so a
    // Console session for it can be issued without assuming anything.
    //
    // This used to expect `false`, on the belief that `sso_account_id` was "a
    // base identity only, never a switch target". It made the extension refuse
    // to offer a session it was able to issue.
    expect(graph.profilesByName.default.usable).toBe(true);
    expect(graph.profilesByName.default.roleName).toBe(
      parsed.profiles.find((p) => p.name === "default")?.values.sso_role_name,
    );
    expect(graph.profilesByName.default.accountRef).toBe("210987654321");
    for (const name of ["team-admin", "team-poweruser", "team-route53"]) {
      const profile = graph.profilesByName[name];
      expect(profile.usable).toBe(true);
      expect(profile.sourceProfileName).toBe("default");
      expect(profile.sourceIdentityMatcher).toEqual({
        accountRef: "210987654321",
        roleName: null,
      });
    }
    // `default` is offered with them. It is an Identity Center assignment, and
    // one is entered by asking for its permission set — being the profile the
    // others chain from is not a reason to keep it out of the list.
    expect(graph.entryProfileNames).toEqual([
      "default",
      "team-admin",
      "team-poweruser",
      "team-route53",
    ]);
    expect(hasUsableSwitchableProfile(graph)).toBe(true);
  });

  it("activates a real AWS CLI SSO config", async () => {
    const service = new ConfigurationService(new MemoryRepository());
    const result = await service.activateManual(awsCliSsoConfig);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.active.revision).toBe(1);
    expect(result.active.diagnostics).toEqual([]);
  });

  it("parses services sections as non-profile sections", () => {
    const parsed = parseIni(
      [
        "[services local]",
        "s3 =",
        "endpoint_url = http://localhost:4566",
        "",
        "[profile base]",
        "aws_account_id = 111111111111",
        "services = local",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = base",
      ].join("\n"),
    );
    expect(parsed.profiles.map((p) => p.name)).toEqual(["base", "target"]);
    expect(parsed.sections.map((s) => s.type)).toEqual(["services"]);
    expect(parsed.sections[0].name).toBe("local");
    const graph = resolveConfiguration(parsed);
    expect(graph.diagnostics).toEqual([]);
    expect(graph.profilesByName.target.usable).toBe(true);
  });

  it("does not collide a namespaced section with a profile of the same name", () => {
    const graph = resolveIni(
      [
        "[sso-session base]",
        "sso_start_url = https://example.awsapps.com/start",
        "",
        "[profile base]",
        "sso_account_id = 111111111111",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = base",
      ].join("\n"),
    );
    expect(Object.keys(graph.profilesByName)).toEqual(["base", "target"]);
    expect(graph.diagnostics).toEqual([]);
    expect(graph.profilesByName.target.usable).toBe(true);
  });

  it("reports a malformed sso_account_id as an invalid value", () => {
    const graph = resolveIni(
      [
        "[profile base]",
        "sso_account_id = not a valid token",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = base",
      ].join("\n"),
    );
    expect(graph.diagnostics).toContainEqual({
      severity: "error",
      code: "INVALID_VALUE",
      profile: "base",
      key: "sso_account_id",
      message: "Invalid configuration value.",
    });
    expect(graph.profilesByName.target.usable).toBe(false);
    expect(graph.profilesByName.target.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "PROFILE_UNUSABLE",
        profile: "target",
        key: "source_profile",
      }),
    );
    expect(hasUsableSwitchableProfile(graph)).toBe(false);
  });

  it("prefers an explicit aws_account_id over sso_account_id", () => {
    const graph = resolveIni(
      [
        "[profile base]",
        "aws_account_id = 111111111111",
        "sso_account_id = 999999999999",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = base",
      ].join("\n"),
    );
    expect(graph.profilesByName.base.accountRef).toBe("111111111111");
    expect(graph.profilesByName.target.sourceIdentityMatcher).toEqual({
      accountRef: "111111111111",
      roleName: null,
    });
  });

  it("keeps a base with no identity at all unusable", () => {
    const graph = resolveIni(
      [
        "[profile base]",
        "region = ap-northeast-1",
        "",
        "[profile target]",
        "role_arn = arn:aws:iam::222222222222:role/Target",
        "source_profile = base",
      ].join("\n"),
    );
    expect(graph.profilesByName.target.usable).toBe(false);
    expect(graph.profilesByName.target.diagnostics).toContainEqual(
      expect.objectContaining({
        code: "PROFILE_UNUSABLE",
        profile: "target",
        key: "source_profile",
      }),
    );
    expect(hasUsableSwitchableProfile(graph)).toBe(false);
  });
});
