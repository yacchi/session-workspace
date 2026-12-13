import { describe, expect, it } from "vitest";
import {
  defaultIdentityCenterMethod,
  identityCenterMethodOf,
  isAwsappsStartUrl,
  parsePortalStartUrl,
  sameAwsCredentialDeployment,
  validateAwsCredentialDeployment,
  withIdentityCenterMethod,
  type AwsCredentialDeployment,
} from "../src/domain/identity-center-authorization";

const P = "https://ssoins-example000000000.portal.us-east-1.app.aws";
const A = "https://example.awsapps.com/start";
const H = P.slice("https://".length);
const dP: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: P,
  oidcRegion: "us-east-1",
};
const dA: AwsCredentialDeployment = {
  kind: "identity-center",
  startUrl: A,
  oidcRegion: "us-east-1",
};

describe("parsePortalStartUrl", () => {
  it("accepts the portal start URL form and normalizes its origin", () => {
    const expected = {
      origin: P,
      instanceId: "ssoins-example000000000",
      region: "us-east-1",
    };
    expect(parsePortalStartUrl(P)).toEqual(expected);
    expect(parsePortalStartUrl(`${P}/start?x=1`)).toEqual(expected);
    expect(
      parsePortalStartUrl(
        "https://SSOINS-EXAMPLE000000000.PORTAL.US-EAST-1.APP.AWS/",
      ),
    ).toEqual(expected);
  });

  it.each([
    ["http scheme", `http://${H}`],
    ["explicit port", `${P}:8443`],
    ["user info", `https://user@${H}`],
    ["user and password", `https://u:p@${H}`],
    ["suffix after the host", `${P}.evil.example`],
    ["app.aws without the portal form", "https://evil.app.aws"],
    ["prefixed subdomain", `https://x.${H}`],
    [
      "15-character instance part",
      "https://ssoins-example00000000.portal.us-east-1.app.aws",
    ],
    [
      "17-character instance part",
      "https://ssoins-example0000000000.portal.us-east-1.app.aws",
    ],
    [
      "malformed region",
      "https://ssoins-example000000000.portal.useast.app.aws",
    ],
    ["awsapps start URL", A],
    ["empty string", ""],
    ["number", 42],
    ["null", null],
  ])("rejects %s", (_label, value) => {
    expect(parsePortalStartUrl(value)).toBeNull();
  });
});

describe("isAwsappsStartUrl", () => {
  it("accepts awsapps.com hosts regardless of host case", () => {
    expect(isAwsappsStartUrl(A)).toBe(true);
    expect(isAwsappsStartUrl("https://EXAMPLE.AWSAPPS.COM/start")).toBe(true);
  });

  it.each([
    ["bare awsapps.com host", "https://awsapps.com/start"],
    ["http scheme", "http://example.awsapps.com/start"],
    [
      "awsapps.com as a prefix of another domain",
      "https://example.awsapps.com.evil.example/start",
    ],
    ["portal start URL", P],
    ["undefined", undefined],
  ])("rejects %s", (_label, value) => {
    expect(isAwsappsStartUrl(value)).toBe(false);
  });
});

describe("identityCenterMethodOf and defaultIdentityCenterMethod", () => {
  it("reads the method from the deployment; no key means oidc", () => {
    expect(identityCenterMethodOf({ ...dP, method: "portal-session" })).toBe(
      "portal-session",
    );
    expect(identityCenterMethodOf(dP)).toBe("oidc");
    expect(identityCenterMethodOf(dA)).toBe("oidc");
  });

  it("defaults to portal-session only for a portal start URL", () => {
    expect(defaultIdentityCenterMethod(P)).toBe("portal-session");
    expect(defaultIdentityCenterMethod(A)).toBe("oidc");
    expect(defaultIdentityCenterMethod("not a url")).toBe("oidc");
  });
});

describe("withIdentityCenterMethod", () => {
  it("adds the portal-session method to a portal deployment", () => {
    expect(withIdentityCenterMethod(dP, "portal-session")).toEqual({
      ...dP,
      method: "portal-session",
    });
  });

  it("drops the method key for oidc and for non-portal URLs", () => {
    const portal = { ...dP, method: "portal-session" as const };
    const fromPortal = withIdentityCenterMethod(portal, "oidc");
    const fromAwsapps = withIdentityCenterMethod(dA, "portal-session");
    expect("method" in fromPortal).toBe(false);
    expect("method" in fromAwsapps).toBe(false);
  });

  it("never mutates its input or returns it", () => {
    const input = { ...dP, method: "portal-session" as const };
    const result = withIdentityCenterMethod(input, "oidc");
    expect(result).not.toBe(input);
    expect(input).toEqual({ ...dP, method: "portal-session" });
  });
});

describe("validateAwsCredentialDeployment", () => {
  it("accepts a deployment without method and a portal deployment with method", () => {
    expect(validateAwsCredentialDeployment(dA)).toBe(true);
    expect(validateAwsCredentialDeployment(dP)).toBe(true);
    expect(
      validateAwsCredentialDeployment({ ...dP, method: "portal-session" }),
    ).toBe(true);
  });

  it.each([
    ["oidc method value", { ...dP, method: "oidc" }],
    ["portal-session on an awsapps URL", { ...dA, method: "portal-session" }],
    ["method undefined", { ...dP, method: undefined }],
    ["unknown key", { ...dP, foo: 1 }],
    [
      "portal-session on a portal URL with a port",
      { ...dP, startUrl: `${P}:8443`, method: "portal-session" },
    ],
  ])("rejects %s", (_label, value) => {
    expect(validateAwsCredentialDeployment(value)).toBe(false);
  });
});

describe("sameAwsCredentialDeployment", () => {
  it("treats a method-only difference as a different deployment", () => {
    expect(
      sameAwsCredentialDeployment(dP, { ...dP, method: "portal-session" }),
    ).toBe(false);
  });

  it("compares equal methods as equal", () => {
    expect(
      sameAwsCredentialDeployment(
        { ...dP, method: "portal-session" },
        { ...dP, method: "portal-session" },
      ),
    ).toBe(true);
  });

  it("keeps null handling", () => {
    expect(sameAwsCredentialDeployment(null, undefined)).toBe(true);
    expect(sameAwsCredentialDeployment(dP, null)).toBe(false);
  });
});
