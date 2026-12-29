import { describe, expect, it } from "vitest";
import {
  parseSetupPayload,
  type OrganizationLocation,
} from "../src/domain/organization-location";

const PORTAL = "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws";
const DIRECTORY = "https://example.awsapps.com/start";
const ACCOUNT = "111122223333";

const enc = (value: string): string => encodeURIComponent(value);

const LOCATION: OrganizationLocation = {
  startUrl: PORTAL,
  region: "ap-northeast-1",
  accountId: ACCOUNT,
  rolePatterns: ["SessionWorkspaceReader"],
};

describe("setup link version 2", () => {
  it("rejects a region that contradicts the portal's own host name", () => {
    expect(
      parseSetupPayload(
        `v=2&sso_start_url=${encodeURIComponent("https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws")}&sso_region=us-east-1`,
      ),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
  });

  it.each(["/start", "/?tab=accounts", "/"])(
    "reads a portal address copied with %s as that portal",
    (rest) => {
      const origin =
        "https://ssoins-sanitizedportalx.portal.ap-northeast-1.app.aws";
      expect(
        parseSetupPayload(
          `v=2&sso_start_url=${encodeURIComponent(origin + rest)}`,
        ),
      ).toEqual({
        ok: true,
        portal: { startUrl: origin, region: "ap-northeast-1" },
      });
    },
  );

  it("reads a portal only link and derives the region from the start URL", () => {
    expect(parseSetupPayload(`v=2&sso_start_url=${enc(PORTAL)}`)).toEqual({
      ok: true,
      portal: { startUrl: PORTAL, region: "ap-northeast-1" },
    });
  });

  it("refuses a portal only link whose region cannot be derived", () => {
    expect(parseSetupPayload(`v=2&sso_start_url=${enc(DIRECTORY)}`)).toEqual({
      ok: false,
      code: "SETUP_LINK_INVALID",
    });
  });

  it("reads a directory start URL when the region is given", () => {
    expect(
      parseSetupPayload(
        `v=2&sso_start_url=${enc(DIRECTORY)}&sso_region=us-east-1`,
      ),
    ).toEqual({
      ok: true,
      portal: { startUrl: DIRECTORY, region: "us-east-1" },
    });
  });

  it("refuses a portal only link with a non commercial region", () => {
    expect(
      parseSetupPayload(
        `v=2&sso_start_url=${enc(DIRECTORY)}&sso_region=cn-north-1`,
      ),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
  });

  it("reads a location with the default permission set when the role is omitted", () => {
    expect(
      parseSetupPayload(
        `v=2&sso_start_url=${enc(PORTAL)}&sso_account_id=${ACCOUNT}`,
      ),
    ).toEqual({ ok: true, location: LOCATION });
  });

  it("refuses a role without an account", () => {
    expect(
      parseSetupPayload(
        `v=2&sso_start_url=${enc(PORTAL)}&sso_role_name=ConfigReader`,
      ),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
  });

  it("refuses a location with an omitted region on a directory start URL", () => {
    expect(
      parseSetupPayload(
        `v=2&sso_start_url=${enc(DIRECTORY)}&sso_account_id=${ACCOUNT}`,
      ),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
  });

  it("refuses a present key with an empty value", () => {
    expect(
      parseSetupPayload(`v=2&sso_start_url=${enc(PORTAL)}&sso_region=`),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
    expect(
      parseSetupPayload(
        `v=2&sso_start_url=${enc(PORTAL)}&sso_account_id=${ACCOUNT}&sso_role_name=`,
      ),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
  });

  it("refuses unknown keys", () => {
    expect(
      parseSetupPayload(`v=2&sso_start_url=${enc(PORTAL)}&bogus=1`),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
  });
});

describe("setup link version 1", () => {
  it("refuses a link with a missing value", () => {
    expect(
      parseSetupPayload(
        `v=1&sso_start_url=${enc(PORTAL)}&sso_region=ap-northeast-1&sso_account_id=${ACCOUNT}`,
      ),
    ).toEqual({ ok: false, code: "SETUP_LINK_INVALID" });
  });
});
