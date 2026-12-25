import { describe, expect, it } from "vitest";

import { CHOOSER_PLACEHOLDER_HINT, deadEndOf } from "../src/domain/dead-end";

const REDIRECT_PATH =
  "/systems-manager/parameters/x/y/description?region=ap-northeast-1";
const REDIRECT = `https://210987654321.ap-northeast-1.console.aws.amazon.com${REDIRECT_PATH}`;
const FLOW_REDIRECT = `${REDIRECT}&ca-oauth-flow-id=1&hashArgs=%23&isauthcode=true`;
const DESTINATION =
  "https://ap-northeast-1.console.aws.amazon.com/systems-manager/parameters/x/y/description?region=ap-northeast-1";

const signin = (path: string, params: Record<string, string>): string => {
  const query = new URLSearchParams(params).toString();
  return `https://signin.aws.amazon.com${path}?${query}`;
};

describe("deadEndOf", () => {
  it("reads a selector with a 12-digit login_hint", () => {
    expect(
      deadEndOf(
        signin("/sessions/selector", {
          login_hint: "210987654321",
          redirect_uri: REDIRECT,
        }),
      ),
    ).toEqual({ accountId: "210987654321", destination: DESTINATION });
  });

  it("reads the chooser placeholder hint as a link with no account", () => {
    expect(
      deadEndOf(
        signin("/sessions/selector", {
          login_hint: CHOOSER_PLACEHOLDER_HINT,
          redirect_uri: DESTINATION,
        }),
      ),
    ).toEqual({ accountId: null, destination: DESTINATION });
  });

  it("reads the account from the destination when the hint is the placeholder", () => {
    expect(
      deadEndOf(
        signin("/sessions/selector", {
          login_hint: CHOOSER_PLACEHOLDER_HINT,
          redirect_uri:
            "https://210987654321.ap-northeast-1.console.aws.amazon.com/ec2/home",
        }),
      ),
    ).toEqual({
      accountId: "210987654321",
      destination: "https://ap-northeast-1.console.aws.amazon.com/ec2/home",
    });
  });

  it("rejects a selector with no login_hint at all", () => {
    expect(
      deadEndOf(signin("/sessions/selector", { redirect_uri: REDIRECT })),
    ).toBeNull();
  });

  it("rejects a selector whose login_hint is a slot", () => {
    expect(
      deadEndOf(
        signin("/sessions/selector", {
          login_hint: "210987654321-abcd1234",
          redirect_uri: REDIRECT,
        }),
      ),
    ).toBeNull();
  });

  it("reads an oauth URL with a matching account parameter", () => {
    expect(
      deadEndOf(
        signin("/oauth", {
          account: "210987654321",
          redirect_uri: REDIRECT,
        }),
      ),
    ).toEqual({ accountId: "210987654321", destination: DESTINATION });
  });

  it("falls back to the redirect label when oauth has no account", () => {
    expect(
      deadEndOf(
        signin("/oauth", {
          redirect_uri: `https://ap-northeast-1.console.aws.amazon.com${REDIRECT_PATH}`,
        }),
      ),
    ).toEqual({ accountId: null, destination: DESTINATION });
  });

  it("falls back to the redirect label when the oauth account is malformed", () => {
    expect(
      deadEndOf(
        signin("/oauth", {
          account: "2109876543",
          redirect_uri: REDIRECT,
        }),
      ),
    ).toEqual({ accountId: "210987654321", destination: DESTINATION });
  });

  it("removes the transient console parameters from the destination", () => {
    expect(
      deadEndOf(signin("/oauth", { redirect_uri: FLOW_REDIRECT })),
    ).toEqual({ accountId: "210987654321", destination: DESTINATION });
  });

  it("keeps the hashArgs fragment", () => {
    const redirect = `${REDIRECT}&hashArgs=%23Instances%3A`;
    expect(deadEndOf(signin("/oauth", { redirect_uri: redirect }))).toEqual({
      accountId: "210987654321",
      destination: `${DESTINATION}#Instances:`,
    });
  });

  it("drops a bare hashArgs fragment without a trailing hash", () => {
    const redirect = `${REDIRECT}&hashArgs=%23`;
    expect(deadEndOf(signin("/oauth", { redirect_uri: redirect }))).toEqual({
      accountId: "210987654321",
      destination: DESTINATION,
    });
  });

  it("leaves no trailing question mark when no parameters remain", () => {
    const redirect =
      "https://210987654321.ap-northeast-1.console.aws.amazon.com/systems-manager?state=s&code=c";
    expect(deadEndOf(signin("/oauth", { redirect_uri: redirect }))).toEqual({
      accountId: "210987654321",
      destination:
        "https://ap-northeast-1.console.aws.amazon.com/systems-manager",
    });
  });

  it("keeps the remaining parameters in their original order", () => {
    const redirect =
      "https://console.aws.amazon.com/x?b=2&state=s&a=1&code=c&c=3";
    expect(deadEndOf(signin("/oauth", { redirect_uri: redirect }))).toEqual({
      accountId: null,
      destination: "https://console.aws.amazon.com/x?b=2&a=1&c=3",
    });
  });

  it("rejects a slot-form redirect host", () => {
    const redirect =
      "https://210987654321-abcd1234.ap-northeast-1.console.aws.amazon.com/x";
    expect(
      deadEndOf(
        signin("/oauth", { account: "210987654321", redirect_uri: redirect }),
      ),
    ).toBeNull();
  });

  it("rejects an unknown oauth or selector path", () => {
    expect(
      deadEndOf(
        signin("/oauth/extra", {
          account: "210987654321",
          redirect_uri: REDIRECT,
        }),
      ),
    ).toBeNull();
  });

  it("rejects a missing redirect_uri", () => {
    expect(deadEndOf(signin("/oauth", { account: "210987654321" }))).toBeNull();
  });

  it("rejects a redirect outside the console domain", () => {
    expect(
      deadEndOf(signin("/oauth", { redirect_uri: "https://evil.example/x" })),
    ).toBeNull();
  });

  it("rejects a lookalike console host", () => {
    expect(
      deadEndOf(
        signin("/oauth", {
          redirect_uri: "https://console.aws.amazon.com.evil.example/x",
        }),
      ),
    ).toBeNull();
  });

  it("rejects a plain http redirect", () => {
    expect(
      deadEndOf(
        signin("/oauth", {
          redirect_uri:
            "http://210987654321.ap-northeast-1.console.aws.amazon.com/x",
        }),
      ),
    ).toBeNull();
  });

  it("rejects a signin URL served over http", () => {
    expect(
      deadEndOf(
        `http://signin.aws.amazon.com/oauth?redirect_uri=${encodeURIComponent(REDIRECT)}&account=210987654321`,
      ),
    ).toBeNull();
  });

  it("rejects a lookalike signin host", () => {
    expect(
      deadEndOf(
        `https://signin.aws.amazon.com.evil.example/oauth?account=210987654321&redirect_uri=${encodeURIComponent(REDIRECT)}`,
      ),
    ).toBeNull();
    expect(
      deadEndOf(
        `https://evilsignin.aws.amazon.com/oauth?account=210987654321&redirect_uri=${encodeURIComponent(REDIRECT)}`,
      ),
    ).toBeNull();
  });

  it("reads the account of a role link in either parameter order", () => {
    const expected = {
      accountId: "210987654321",
      destination: "https://console.aws.amazon.com/console/home",
    };
    expect(
      deadEndOf(
        signin("/switchrole", {
          roleName: "OrgReadOnlyAccess",
          account: "210987654321",
        }),
      ),
    ).toEqual(expected);
    expect(
      deadEndOf(
        signin("/switchrole", {
          account: "210987654321",
          roleName: "OrgReadOnlyAccess",
          displayName: "Audit",
        }),
      ),
    ).toEqual(expected);
  });

  it("reads a role link that names an account alias as one with no account", () => {
    expect(
      deadEndOf(
        signin("/switchrole", { account: "my-alias", roleName: "Admin" }),
      )?.accountId,
    ).toBeNull();
  });

  it("leaves the switch-role form alone when no role was linked", () => {
    expect(deadEndOf(signin("/switchrole", {}))).toBeNull();
    expect(
      deadEndOf(signin("/switchrole", { account: "210987654321" })),
    ).toBeNull();
  });

  it("rejects an unparseable input", () => {
    expect(deadEndOf("not a url")).toBeNull();
  });
});
