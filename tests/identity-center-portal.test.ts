import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  isPortalApiPath,
  parsePortalRoleCredentials,
  parsePortalWhoAmI,
  portalCredentialsQuery,
  portalFailureClass,
  portalStatusFailure,
} from "../src/domain/identity-center-portal";

const validCredentials = {
  accessKeyId: "AKIAEXAMPLE",
  secretAccessKey: "secret",
  sessionToken: "token",
  expiration: 1_900_000_000_000,
};

const withCredentials = (overrides: Record<string, unknown>) => ({
  roleCredentials: { ...validCredentials, ...overrides },
});

describe("portal API paths", () => {
  it.each(["/api/portal/token/whoAmI", "/api/portal/instance/appinstances"])(
    "accepts %s",
    (path) => {
      expect(isPortalApiPath(path)).toBe(true);
    },
  );

  it.each([
    "/api/portal/",
    "/api/portal",
    "/api/portal/a/",
    "/api/portal//a",
    "/api/portal/../auth/sso-token",
    "/api/portal/a.b",
    "/api/portal/a?x=1",
    "/api/portal/a#x",
    "/api/portal/a%2F",
    "/api/other/a",
    "api/portal/a",
    "",
  ])("rejects %j", (path) => {
    expect(isPortalApiPath(path)).toBe(false);
  });
});

describe("portal credentials query", () => {
  it("encodes account and role in order", () => {
    expect(
      portalCredentialsQuery("123456789012", "Example+Role@x")?.toString(),
    ).toBe("account_id=123456789012&role_name=Example%2BRole%40x");
    expect(
      portalCredentialsQuery("210987654321", "ExampleRole")?.toString(),
    ).toBe("account_id=210987654321&role_name=ExampleRole");
  });

  it.each([
    ["21098765432", "ExampleRole"],
    ["2109876543210", "ExampleRole"],
    ["21098765432a", "ExampleRole"],
    ["210987654321", ""],
    ["210987654321", "Bad Role"],
    ["210987654321", "a/b"],
    ["210987654321", "a".repeat(65)],
  ])("returns null for account %j and role %j", (accountId, roleName) => {
    expect(portalCredentialsQuery(accountId, roleName)).toBeNull();
  });
});

describe("portal status failures", () => {
  it.each([
    [200, null],
    [401, "AUTHORIZATION_EXPIRED"],
    [403, "ACCESS_DENIED"],
    [404, "ACCESS_DENIED"],
    [204, "STATUS_REJECTED"],
    [302, "STATUS_REJECTED"],
    [400, "STATUS_REJECTED"],
    [429, "PROVIDER_UNAVAILABLE"],
    [500, "PROVIDER_UNAVAILABLE"],
    [503, "PROVIDER_UNAVAILABLE"],
  ])("maps status %i to %j", (status, code) => {
    expect(portalStatusFailure(status)).toBe(code);
  });
});

describe("portal failure classes", () => {
  it.each([
    ["AUTHORIZATION_EXPIRED", "no-session"],
    ["ACCESS_DENIED", "broken"],
    ["REDIRECT_REJECTED", "broken"],
    ["CONTENT_TYPE_REJECTED", "broken"],
    ["CONTENT_LENGTH_REJECTED", "broken"],
    ["UTF8_REJECTED", "broken"],
    ["RESPONSE_INVALID", "broken"],
    ["PORTAL_API_BROKEN", "broken"],
    ["STATUS_REJECTED", "rejected"],
    ["TIMEOUT", "other"],
    ["PROVIDER_UNAVAILABLE", "other"],
    ["CLIENT_REJECTED", "other"],
    ["UNKNOWN_CODE", "other"],
  ])("classifies %s as %s", (code, failureClass) => {
    expect(portalFailureClass(code)).toBe(failureClass);
  });
});

describe("portal WhoAmI parsing", () => {
  it.each([
    [1_900_000_000, 1_900_000_000_000],
    [1_900_000_000_000, 1_900_000_000_000],
    ["1900000000", 1_900_000_000_000],
    ["2030-03-17T17:46:40.000Z", 1_900_000_000_000],
    [99_999_999_999, 99_999_999_999_000],
    [100_000_000_000, 100_000_000_000],
  ])("reads expireDate %j as %i", (expireDate, expiresAt) => {
    expect(parsePortalWhoAmI({ expireDate })).toStrictEqual({ expiresAt });
  });

  it("drops every key other than expireDate", () => {
    expect(
      parsePortalWhoAmI({ expireDate: 1_900_000_000, userName: "x", extra: 1 }),
    ).toStrictEqual({ expiresAt: 1_900_000_000_000 });
  });

  it.each([
    0,
    -1,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    1.5,
    "0",
    "soon",
    "",
    true,
    null,
  ])("rejects expireDate %j", (expireDate) => {
    expect(parsePortalWhoAmI({ expireDate })).toBeNull();
  });

  it("rejects a missing expireDate", () => {
    expect(parsePortalWhoAmI({})).toBeNull();
  });

  it.each([null, "x", []])("rejects input %j", (value) => {
    expect(parsePortalWhoAmI(value)).toBeNull();
  });
});

describe("portal role credentials parsing", () => {
  it("keeps only the four credential fields", () => {
    expect(
      parsePortalRoleCredentials({
        roleCredentials: { ...validCredentials, extra: 1 },
        extra: 1,
      }),
    ).toStrictEqual({ roleCredentials: validCredentials });
  });

  it.each([1_900_000_000, "2030-03-17T17:46:40.000Z"])(
    "reads expiration %j as epoch milliseconds",
    (expiration) => {
      expect(
        parsePortalRoleCredentials(withCredentials({ expiration })),
      ).toStrictEqual({
        roleCredentials: { ...validCredentials, expiration: 1_900_000_000_000 },
      });
    },
  );

  it.each([
    { accessKeyId: "" },
    { secretAccessKey: "" },
    { sessionToken: "" },
    { accessKeyId: undefined },
    { secretAccessKey: 1 },
    { sessionToken: " padded" },
    { sessionToken: "tok\nen" },
    { accessKeyId: "a".repeat(257) },
    { secretAccessKey: "a".repeat(513) },
    { sessionToken: "a".repeat(8_193) },
    { expiration: 0 },
    { expiration: -1 },
    { expiration: Number.NaN },
    { expiration: "later" },
  ])("rejects credentials with %j", (overrides) => {
    expect(parsePortalRoleCredentials(withCredentials(overrides))).toBeNull();
  });

  it("accepts values at the length maxima", () => {
    expect(
      parsePortalRoleCredentials(
        withCredentials({
          accessKeyId: "a".repeat(256),
          secretAccessKey: "a".repeat(512),
          sessionToken: "a".repeat(8_192),
        }),
      ),
    ).not.toBeNull();
  });

  it.each([{}, { roleCredentials: null }, { roleCredentials: [] }])(
    "rejects a malformed container %j",
    (value) => {
      expect(parsePortalRoleCredentials(value)).toBeNull();
    },
  );

  it.each([null, "x", []])("rejects input %j", (value) => {
    expect(parsePortalRoleCredentials(value)).toBeNull();
  });
});

describe("portal module imports", () => {
  it("imports the access module for types only", () => {
    const source = readFileSync(
      new URL("../src/domain/identity-center-portal.ts", import.meta.url),
      "utf8",
    );
    const statements =
      source.match(/import[\s\S]*?from "\.\/identity-center-access";/g) ?? [];

    expect(statements.length).toBeGreaterThan(0);
    for (const statement of statements) {
      expect(statement.startsWith("import type")).toBe(true);
    }
  });
});
