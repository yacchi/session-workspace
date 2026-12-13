import { describe, expect, it } from "vitest";

import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";

// AN ASSIGNMENT IS SOMETHING YOU CAN OPEN.
//
// `GetRoleCredentials` issues a Console session for a PERMISSION SET — account
// id and permission set name, which is all an Identity Center listing carries.
// The AssumeRole step after it is optional and belongs to profiles that name a
// role to assume (`identity-center-session-issuer.ts`).
//
// The configuration model used to read `sso_account_id` as "a base identity
// only, never a switch target", so a profile carrying an assignment and
// nothing else resolved with no account, no role and `usable: false` — the
// extension could issue it and would not offer it.
//
// That is why the script used to ask for a `role_arn` per assignment.
// Nobody can answer: Identity Center names the role it provisions
// `AWSReservedSSO_<PermissionSet>_<suffix>` with a suffix generated per
// account that no listing carries — and the obvious guess made it worse, since
// the fabricated ARN became a real AssumeRole step against a role that does
// not exist.

const resolved = (text: string) =>
  resolveConfiguration(parseIni(text, "tolerant")).profilesByName;

describe("An Identity Center assignment", () => {
  it("is a switch target in its own right", () => {
    const profiles = resolved(
      [
        "[profile reporting-admin]",
        "sso_session = corp",
        "sso_account_id = 111111111111",
        "sso_role_name = AdministratorAccess",
        "",
      ].join("\n"),
    );

    expect(profiles["reporting-admin"]).toMatchObject({
      accountRef: "111111111111",
      roleName: "AdministratorAccess",
      usable: true,
    });
  });

  it("is still the identity other profiles chain from", () => {
    const profiles = resolved(
      [
        "[profile base]",
        "sso_session = corp",
        "sso_account_id = 111111111111",
        "sso_role_name = AdministratorAccess",
        "",
        "[profile chained]",
        "role_arn = arn:aws:iam::222222222222:role/Deploy",
        "source_profile = base",
        "",
      ].join("\n"),
    );

    // Both: the permission set can be opened, and the role reached through it
    // still resolves against it.
    expect(profiles["base"]).toMatchObject({ usable: true });
    expect(profiles["chained"]).toMatchObject({
      accountRef: "222222222222",
      roleName: "Deploy",
      usable: true,
    });
  });

  // A profile that names a role to assume is unchanged: the assignment is what
  // it assumes FROM, and the target is the role it names.
  it("does not become the target of a profile that names one", () => {
    const profiles = resolved(
      [
        "[profile assumes]",
        "role_arn = arn:aws:iam::222222222222:role/Deploy",
        "aws_account_id = 222222222222",
        "role_name = Deploy",
        "sso_account_id = 111111111111",
        "sso_role_name = AdministratorAccess",
        "",
      ].join("\n"),
    );

    expect(profiles["assumes"]).toMatchObject({
      accountRef: "222222222222",
      roleName: "Deploy",
      identityCenterBase: {
        accountId: "111111111111",
        roleName: "AdministratorAccess",
      },
    });
  });
});
