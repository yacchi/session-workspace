import { describe, expect, it } from "vitest";

import {
  resolveConfiguration,
  roleOfValues,
} from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import { identityCenterBaseOf } from "../src/domain/console-federation";
import { sessionRouteOf } from "../src/domain/session-route";
import { normalizedPrincipal } from "../src/domain/session";

const SET = "0123456789abcdef";

describe("a permission set with an underscore is kept whole", () => {
  it("normalizes a principal to the whole permission set", () => {
    expect(
      normalizedPrincipal(
        `arn:aws:sts::123456789012:assumed-role/AWSReservedSSO_Data_Admin_${SET}/someone`,
      ),
    ).toBe("Data_Admin");
  });

  it("matches a route by the whole permission set", () => {
    const route = sessionRouteOf(
      {
        profilesByName: {
          target: {
            accountRef: "123456789012",
            roleName: `AWSReservedSSO_Data_Admin_${SET}`,
            identityCenterBase: {
              accountId: "123456789012",
              roleName: "Data_Admin",
            },
            usable: true,
            identityCenter: true,
            targetRoleName: null,
            sourceProfileName: null,
          },
        },
      },
      "target",
    );
    expect(route).toEqual({
      entry: "assignment",
      hops: 0,
      lengthIsConfigurable: true,
    });
  });

  it("matches the source identity by the whole permission set", () => {
    const graph = resolveConfiguration(
      parseIni(
        "[base]\naws_account_alias=operations\n" +
          `role_name=AWSReservedSSO_Data_Admin_${SET}\n` +
          "[child]\nsource_profile=base\naws_account_id=acct-alias\nrole_name=Role",
      ),
    );
    expect(graph.profilesByName.base.sourceIdentityMatcher).toEqual({
      accountRef: "operations",
      roleName: "Data_Admin",
    });
  });

  it("reads the Identity Center base of a session with the whole permission set", () => {
    const listed = (principalArn: string) => ({
      differentiator: "d",
      principalArn,
      accountAlias: null,
      expiresAt: 0,
      sessionId: null,
      authenticatedAt: null,
    });
    expect(
      identityCenterBaseOf([
        listed(
          `arn:aws:sts::123456789012:assumed-role/AWSReservedSSO_Data_Admin_${SET}/someone`,
        ),
      ]),
    ).toEqual({
      accountId: "123456789012",
      roleName: "Data_Admin",
      sessionName: "someone",
    });
  });
});

describe("the call sites keep accepting and rejecting what HEAD did", () => {
  it("still reads a role ARN with empty path segments as the old role string", () => {
    expect(
      roleOfValues({ role_arn: "arn:aws:iam::123456789012:role/a/" }),
    ).toEqual({ accountRef: "123456789012", roleName: "a/" });
    expect(
      roleOfValues({ role_arn: "arn:aws:iam::123456789012:role//a" }),
    ).toEqual({ accountRef: "123456789012", roleName: "/a" });
    expect(
      roleOfValues({ role_arn: "arn:aws:iam::123456789012:role/a//b" }),
    ).toEqual({ accountRef: "123456789012", roleName: "a//b" });
  });

  it("rejects a whitespace-padded principal ARN for the Identity Center base", () => {
    const listed = (principalArn: string) => ({
      differentiator: "d",
      principalArn,
      accountAlias: null,
      expiresAt: 0,
      sessionId: null,
      authenticatedAt: null,
    });
    expect(
      identityCenterBaseOf([
        listed(
          ` arn:aws:sts::123456789012:assumed-role/AWSReservedSSO_Admin_${SET}/someone`,
        ),
      ]),
    ).toBeNull();
  });

  it("does not strip a whitespace-padded bare reserved name", () => {
    const route = sessionRouteOf(
      {
        profilesByName: {
          target: {
            accountRef: "123456789012",
            roleName: ` AWSReservedSSO_Data_Admin_${SET}`,
            identityCenterBase: {
              accountId: "123456789012",
              roleName: "Data_Admin",
            },
            usable: true,
            identityCenter: true,
            targetRoleName: null,
            sourceProfileName: null,
          },
        },
      },
      "target",
    );
    expect(route.entry).toBe("assumed-from-assignment");
  });
});
