import { describe, expect, it } from "vitest";

import { portalShortcutUrl } from "../src/domain/portal-shortcut";

const destination =
  "https://us-east-1.console.aws.amazon.com/console/home?region=us-east-1";
const awsappsStart = "https://example.awsapps.com/start";
const portalStart = "https://ssoins-example000000000.portal.us-east-1.app.aws";

const shortcutOrNull = (
  overrides: Partial<Parameters<typeof portalShortcutUrl>[0]> = {},
) =>
  portalShortcutUrl({
    startUrl: awsappsStart,
    accountId: "111111111111",
    roleName: "Admin",
    destination,
    ...overrides,
  });

const shortcut = (
  overrides: Partial<Parameters<typeof portalShortcutUrl>[0]> = {},
): string => {
  const url = shortcutOrNull(overrides);
  if (url === null) throw new Error("expected a portal shortcut");
  return url;
};

describe("the portal shortcut encodes what it carries", () => {
  it("builds the access-portal console link with every part encoded", () => {
    expect(shortcut()).toBe(
      "https://example.awsapps.com/start/#/console?account_id=111111111111&role_name=Admin&destination=https%3A%2F%2Fus-east-1.console.aws.amazon.com%2Fconsole%2Fhome%3Fregion%3Dus-east-1",
    );
  });

  it.each([
    [
      "a start URL without a trailing slash",
      "https://example.awsapps.com/start",
    ],
    ["a start URL with a trailing slash", "https://example.awsapps.com/start/"],
  ])("puts exactly one slash after the path for %s", (_, startUrl) => {
    const result = shortcut({ startUrl });
    expect(
      result.startsWith("https://example.awsapps.com/start/#/console?"),
    ).toBe(true);
    expect(result).not.toContain("//#");
  });

  it.each([
    ["a bare origin", portalStart],
    ["a bare origin with a trailing slash", `${portalStart}/`],
  ])("gives %s exactly one slash before the fragment", (_, startUrl) => {
    expect(shortcut({ startUrl })).toMatch(
      /^https:\/\/ssoins-example000000000\.portal\.us-east-1\.app\.aws\/#\/console\?account_id=111111111111&/,
    );
  });

  it("encodes a role name with reserved characters", () => {
    expect(shortcut({ roleName: "Ops+Dev" })).toContain("role_name=Ops%2BDev");
    expect(shortcut({ roleName: "a=b,c@d" })).toContain(
      "role_name=a%3Db%2Cc%40d",
    );
  });

  it("keeps the destination's own query inside one destination parameter", () => {
    const result = shortcut({ destination: "https://example.com/x?a=1&b=2#x" });
    expect(result.split("&destination=")).toHaveLength(2);
    const carried = result.split("&destination=")[1];
    expect(carried).not.toContain("&");
    expect(carried).not.toContain("?");
    expect(carried).toBe("https%3A%2F%2Fexample.com%2Fx%3Fa%3D1%26b%3D2%23x");
  });

  it.each([
    ["an http start URL", { startUrl: "http://example.awsapps.com/start" }],
    ["a start URL that is not a URL", { startUrl: "not a url" }],
    [
      "a start URL with credentials",
      { startUrl: "https://u:p@example.awsapps.com/start" },
    ],
    ["an 11-digit account id", { accountId: "11111111111" }],
    ["a non-numeric account id", { accountId: "abcdefghijkl" }],
    ["an empty role name", { roleName: "" }],
    ["a role name with a space", { roleName: "Admin Role" }],
    ["a 65-character role name", { roleName: "a".repeat(65) }],
    ["a relative destination", { destination: "/console/home" }],
    [
      "an http destination",
      { destination: "http://us-east-1.console.aws.amazon.com/" },
    ],
    ["an empty destination", { destination: "" }],
    ["a javascript destination", { destination: "javascript:alert(1)" }],
  ])("returns null for %s", (_, overrides) => {
    expect(shortcutOrNull(overrides)).toBeNull();
  });
});
