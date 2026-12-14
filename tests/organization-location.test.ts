import { describe, expect, it } from "vitest";
import {
  ORGANIZATION_DOCUMENT_KEY,
  organizationBucketName,
  organizationBucketOrigin,
  organizationObjectUrl,
  parseSetupPayload,
  sameOrganizationLocation,
  validateOrganizationLocation,
  type OrganizationLocation,
} from "../src/domain/organization-location";

const PAYLOAD =
  "v=1&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1&sso_account_id=111122223333&sso_role_name=ConfigReader";

const LOCATION: OrganizationLocation = {
  startUrl: "https://example.awsapps.com/start",
  region: "us-east-1",
  accountId: "111122223333",
  roleName: "ConfigReader",
};

const invalid = { ok: false, code: "SETUP_LINK_INVALID" };
const newer = { ok: false, code: "SETUP_LINK_NEWER" };

describe("parseSetupPayload", () => {
  it("reads a payload with or without the leading hash", () => {
    expect(parseSetupPayload(PAYLOAD)).toEqual({
      ok: true,
      location: LOCATION,
    });
    expect(parseSetupPayload(`#${PAYLOAD}`)).toEqual({
      ok: true,
      location: LOCATION,
    });
  });

  it("rejects a repeated key even when the values are equal", () => {
    expect(parseSetupPayload(`${PAYLOAD}&sso_region=us-east-1`)).toEqual(
      invalid,
    );
  });

  it("reports a newer version before checking the other keys", () => {
    expect(parseSetupPayload("v=2")).toEqual(newer);
    expect(parseSetupPayload("v=2&bogus=1")).toEqual(newer);
  });

  it("rejects a duplicated version key as invalid rather than newer", () => {
    expect(parseSetupPayload("v=2&v=2")).toEqual(invalid);
  });

  it("rejects an unknown key, a missing key and malformed versions", () => {
    expect(parseSetupPayload(`${PAYLOAD}&bogus=1`)).toEqual(invalid);
    expect(
      parseSetupPayload(PAYLOAD.replace("&sso_role_name=ConfigReader", "")),
    ).toEqual(invalid);
    expect(parseSetupPayload(PAYLOAD.replace("v=1", "v=01"))).toEqual(invalid);
    expect(parseSetupPayload(PAYLOAD.replace("v=1", "v=0"))).toEqual(invalid);
    expect(parseSetupPayload(PAYLOAD.replace("v=1", "v=abc"))).toEqual(invalid);
    expect(parseSetupPayload("")).toEqual(invalid);
  });

  it("validates the start url after decoding", () => {
    expect(
      parseSetupPayload(
        PAYLOAD.replace(
          "https%3A%2F%2Fexample.awsapps.com%2Fstart",
          "http%3A%2F%2Fexample.awsapps.com%2Fstart",
        ),
      ),
    ).toEqual(invalid);
  });

  it("rejects regions outside the commercial partition", () => {
    expect(
      parseSetupPayload(PAYLOAD.replace("us-east-1", "cn-north-1")),
    ).toEqual(invalid);
    expect(
      parseSetupPayload(PAYLOAD.replace("us-east-1", "us-gov-west-1")),
    ).toEqual(invalid);
  });

  it("rejects a region whose bucket name would exceed 63 characters", () => {
    expect(
      parseSetupPayload(
        PAYLOAD.replace("us-east-1", "ap-northeast-southwest-central-1"),
      ),
    ).toEqual(invalid);
  });

  it("strips only one leading hash", () => {
    expect(parseSetupPayload(`##${PAYLOAD}`)).toEqual(invalid);
  });

  it("rejects text longer than 2048 characters, even when it would read as a newer version", () => {
    const padded = `v=2&pad=${"x".repeat(2049 - "v=2&pad=".length)}`;
    expect(padded.length).toBe(2049);
    expect(parseSetupPayload(padded)).toEqual(invalid);
  });
});

describe("validateOrganizationLocation", () => {
  it("accepts exactly the four location fields", () => {
    expect(validateOrganizationLocation(LOCATION)).toBe(true);
  });

  it("rejects an extra key or a missing key", () => {
    expect(validateOrganizationLocation({ ...LOCATION, extra: "1" })).toBe(
      false,
    );
    const missing: Record<string, unknown> = { ...LOCATION };
    delete missing.roleName;
    expect(validateOrganizationLocation(missing)).toBe(false);
  });
});

describe("sameOrganizationLocation", () => {
  it("is false when any single field differs", () => {
    expect(sameOrganizationLocation(LOCATION, { ...LOCATION })).toBe(true);
    expect(
      sameOrganizationLocation(LOCATION, {
        ...LOCATION,
        startUrl: "https://other.awsapps.com/start",
      }),
    ).toBe(false);
    expect(
      sameOrganizationLocation(LOCATION, { ...LOCATION, region: "eu-west-1" }),
    ).toBe(false);
    expect(
      sameOrganizationLocation(LOCATION, {
        ...LOCATION,
        accountId: "210987654321",
      }),
    ).toBe(false);
    expect(
      sameOrganizationLocation(LOCATION, { ...LOCATION, roleName: "Other" }),
    ).toBe(false);
  });
});

describe("organization bucket and object addresses", () => {
  it("names the regional bucket and derives the object and permission URLs", () => {
    expect(organizationBucketName(LOCATION)).toBe(
      "session-workspace-111122223333-us-east-1-an",
    );
    expect(
      organizationObjectUrl(LOCATION, ORGANIZATION_DOCUMENT_KEY).href,
    ).toBe(
      "https://session-workspace-111122223333-us-east-1-an.s3.us-east-1.amazonaws.com/organization.json",
    );
    expect(organizationBucketOrigin(LOCATION)).toBe(
      "https://session-workspace-111122223333-us-east-1-an.s3.us-east-1.amazonaws.com/*",
    );
  });
});
