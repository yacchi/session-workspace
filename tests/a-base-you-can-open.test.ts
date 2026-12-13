import { describe, expect, it } from "vitest";

import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";

// BEING SOMEBODY'S SOURCE IS NOT A REASON TO HIDE A PROFILE.
//
// The list a reader picks from left out every profile another profile named as
// its `source_profile`. That was right while a base could not be entered: it
// held an identity to assume FROM and named no role to assume, so offering it
// was offering something that would not happen.
//
// An Identity Center assignment can be entered — `GetRoleCredentials` takes an
// account and a permission set — and the assignment is usually the base every
// other profile chains from. So the one profile a reader most often wants was
// the one the list refused to show: reported 2026-08-24 with `default`
// (a permission set) missing from a list of 1535 others.
//
// Usable and offered now say the same thing. What is still left out is what
// was always meant: a base that is not itself enterable.

const listed = (text: string): string[] =>
  resolveConfiguration(parseIni(text, "tolerant")).entryProfileNames;

describe("A profile other profiles chain from", () => {
  it("is offered when it can be entered in its own right", () => {
    const names = listed(
      [
        "[profile default]",
        "sso_session = corp",
        "sso_account_id = 111111111111",
        "sso_role_name = AdministratorAccess",
        "",
        "[profile deploy]",
        "role_arn = arn:aws:iam::222222222222:role/Deploy",
        "source_profile = default",
        "",
      ].join("\n"),
    );

    expect(names).toContain("default");
    expect(names).toContain("deploy");
  });

  // A base that names no role and holds no assignment is still left out: there
  // is nothing to enter, and offering it would offer something that cannot
  // happen.
  it("is left out when there is nothing to enter", () => {
    const names = listed(
      [
        "[profile base]",
        "aws_account_id = 111111111111",
        "",
        "[profile deploy]",
        "role_arn = arn:aws:iam::222222222222:role/Deploy",
        "source_profile = base",
        "",
      ].join("\n"),
    );

    expect(names).toEqual(["deploy"]);
  });
});
