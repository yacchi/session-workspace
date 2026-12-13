import { describe, expect, it } from "vitest";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { sessionRouteLabel, sessionRouteOf } from "../src/domain/session-route";

// THE QUESTION FIVE PLACES ASKED WRONG.
//
// "How is a session of this profile entered, and from where" was answered at
// each call site by whatever field was nearest — the credential source slot,
// then the credential origin, then (in a spec paragraph that had to be
// retracted) the presence of `role_arn`. Each substitute broke on a case it
// could not see. The path was computed all along; nothing read it.
//
// What the route decides is WHAT CAN BE DONE — which way in exists, and whether
// the length is a setting somebody can raise. It deliberately does not say how
// long anything lasts: hop count implies AWS's one-hour ceiling on chaining,
// and a ceiling is not a measurement. 決定 2026-08-24.

const graphOf = (ini: string) => resolveConfiguration(parseIni(ini));

describe("how a session of this profile is entered", () => {
  // A permission set IS a role, and entering it is one hop. Its length is the
  // assignment's own setting.
  it("enters a permission set directly", () => {
    const graph = graphOf(`[profile idc]
sso_session = corp
sso_account_id = 210987654321
sso_role_name = ReadOnlyAccess
region = ap-northeast-1
`);

    expect(sessionRouteOf(graph, "idc")).toEqual({
      entry: "assignment",
      hops: 0,
      lengthIsConfigurable: true,
    });
  });

  // The ordinary `role_arn` profile with an assignment named on it: Identity
  // Center hands out the permission set's credentials and that role is assumed
  // WITH them. Role chaining, which AWS caps at an hour — no setting moves it.
  it("counts the hop when a role is assumed from an assignment", () => {
    const graph = graphOf(`[profile team]
sso_session = corp
sso_account_id = 210987654321
sso_role_name = ReadOnlyAccess
role_arn = arn:aws:iam::210987654321:role/TeamAdmin
region = ap-northeast-1
`);

    expect(sessionRouteOf(graph, "team")).toEqual({
      entry: "assumed-from-assignment",
      hops: 1,
      lengthIsConfigurable: false,
    });
  });

  // AND THE SAME ANSWER WHEN THE ASSIGNMENT IS UPSTREAM. `source_profile`
  // pointing at an Identity Center profile is how `aws` spells "assume from my
  // Identity Center session"; the hops are counted from there.
  it("follows the chain to an assignment at its root", () => {
    const graph = graphOf(`[profile corp]
sso_session = corp
sso_account_id = 210987654321
sso_role_name = ReadOnlyAccess

[profile team]
source_profile = corp
role_arn = arn:aws:iam::210987654321:role/TeamAdmin
`);

    expect(sessionRouteOf(graph, "team")).toMatchObject({
      entry: "assumed-from-assignment",
      hops: 1,
    });
  });

  it("adds the chain's hops to a root that is itself assumed from an assignment", () => {
    const graph = graphOf(`[sso-session corp]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1

[profile a]
sso_session = corp
sso_account_id = 210987654321
sso_role_name = ReadOnlyAccess
role_arn = arn:aws:iam::210987654321:role/TeamAdmin

[profile b]
source_profile = a
role_arn = arn:aws:iam::123456789012:role/X
`);

    expect(sessionRouteOf(graph, "a")).toEqual({
      entry: "assumed-from-assignment",
      hops: 1,
      lengthIsConfigurable: false,
    });
    expect(sessionRouteOf(graph, "b")).toEqual({
      entry: "assumed-from-assignment",
      hops: 2,
      lengthIsConfigurable: false,
    });
  });

  // A chain that starts somewhere this cannot name — an IAM user, a sign-in
  // that was already there. The switch path applies, and how long its sessions
  // last is AWS's to say: nothing here predicts it.
  it("says only that it is a chain when the root cannot be named", () => {
    const graph = graphOf(`[credential]
aws_account_id = 210987654321
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::210987654321:role/WorkingRole
`);

    expect(sessionRouteOf(graph, "working")).toEqual({
      entry: "chain",
      hops: 1,
      lengthIsConfigurable: false,
    });
  });

  // A LINK THAT IS NOT THERE is not a route with an unknown length: it is no
  // route at all, and the fix is in the configuration rather than in AWS.
  it("refuses a chain it cannot walk", () => {
    const graph = graphOf(`[broken]
source_profile = ghost
role_arn = arn:aws:iam::210987654321:role/BrokenRole
`);

    expect(sessionRouteOf(graph, "broken")).toEqual({
      entry: "unreachable",
      hops: null,
      lengthIsConfigurable: false,
    });
  });

  it("refuses a profile the configuration does not have", () => {
    expect(sessionRouteOf(graphOf("[a]\nrole_arn = x\n"), "nobody")).toEqual({
      entry: "unreachable",
      hops: null,
      lengthIsConfigurable: false,
    });
  });

  // A CONFIGURATION READ BACK FROM STORAGE may be missing the very fields this
  // compares — written by an older version, or produced partial by a provider.
  // "Assumed" would be a claim rather than an answer, and the state report is
  // one of the callers: it must not throw on what it finds there.
  it("says it cannot tell, rather than guessing, on a partial configuration", () => {
    expect(
      sessionRouteOf(
        {
          profilesByName: {
            partial: {
              accountRef: "210987654321",
              roleName: "",
              identityCenterBase: { accountId: "210987654321", roleName: "" },
              usable: true,
              identityCenter: true,
              targetRoleName: null,
              sourceProfileName: null,
            },
          },
        },
        "partial",
      ),
    ).toEqual({ entry: "unknown", hops: null, lengthIsConfigurable: false });
  });

  it("recognizes a project root without changing chain routes", () => {
    const graph = graphOf(`[profile root]
sws_source = projects
aws_account_id = 210987654321
role_name = MainRole

[profile child]
source_profile = root
aws_account_id = 210987654321
role_name = WorkingRole

[profile grand]
source_profile = child
role_arn = arn:aws:iam::123456789012:role/OtherRole

[profile hand]
aws_account_id = 210987654321
role_name = MainRole
`);

    const root = sessionRouteOf(graph, "root");
    const child = sessionRouteOf(graph, "child");
    expect(root).toEqual({
      entry: "project",
      hops: 0,
      lengthIsConfigurable: false,
    });
    expect(child).toEqual({
      entry: "chain",
      hops: 1,
      lengthIsConfigurable: false,
    });
    expect(sessionRouteOf(graph, "grand")).toEqual({
      entry: "chain",
      hops: 2,
      lengthIsConfigurable: false,
    });
    expect(sessionRouteOf(graph, "hand")).toEqual({
      entry: "chain",
      hops: 0,
      lengthIsConfigurable: false,
    });
    expect(sessionRouteLabel(root)).toBe("project");
    expect(sessionRouteLabel(child)).toBe("chain+1");
  });

  // THE LINE THAT IS NOT CROSSED. Two hops is AWS's one-hour ceiling, and the
  // route says so as "you cannot configure your way out of this" — never as a
  // number of minutes. The only numbers this product shows or schedules against
  // are the ones AWS published.
  it("says what can be done, and never how long anything lasts", () => {
    const route = sessionRouteOf(
      graphOf(`[profile team]
sso_session = corp
sso_account_id = 210987654321
sso_role_name = ReadOnlyAccess
role_arn = arn:aws:iam::210987654321:role/TeamAdmin
`),
      "team",
    );

    expect(Object.keys(route).sort()).toEqual([
      "entry",
      "hops",
      "lengthIsConfigurable",
    ]);
  });
});
