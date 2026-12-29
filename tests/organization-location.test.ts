import { describe, expect, it } from "vitest";
import {
  formatSetupPayload,
  organizationBucketName,
  organizationBucketOrigin,
  organizationObjectUrl,
  parseManagedLocation,
  parseSetupPayload,
  sameOrganizationBucket,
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
  rolePatterns: ["ConfigReader"],
};

const TWO_PATTERN_LOCATION: OrganizationLocation = {
  ...LOCATION,
  rolePatterns: ["ConfigReader", "User*"],
};

const MAX_LOCATION: OrganizationLocation = {
  startUrl: `https://example.awsapps.com/${"~".repeat(512 - "https://example.awsapps.com/".length)}`,
  region: "us-east-1",
  accountId: "111122223333",
  rolePatterns: Array.from({ length: 8 }, (_, index) =>
    "+=@".charAt(index % 3).repeat(64),
  ),
};

const MANAGED_OBJECT = {
  sso_start_url: "https://example.awsapps.com/start",
  sso_region: "us-east-1",
  sso_account_id: "111122223333",
  sso_role_name: "ConfigReader, User*",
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

  it("reads a comma separated list of permission set patterns", () => {
    expect(
      parseSetupPayload(
        PAYLOAD.replace(
          "sso_role_name=ConfigReader",
          "sso_role_name=ConfigReader%2C%20%20User*",
        ),
      ),
    ).toEqual({ ok: true, location: TWO_PATTERN_LOCATION });
  });

  it("rejects an empty pattern, an empty list, too many patterns, long or spaced patterns", () => {
    const withRoleName = (value: string) =>
      parseSetupPayload(
        PAYLOAD.replace("sso_role_name=ConfigReader", `sso_role_name=${value}`),
      );
    expect(withRoleName("A%2C%2C%20B")).toEqual(invalid);
    expect(withRoleName("")).toEqual(invalid);
    expect(
      withRoleName("A%2C%20B%2C%20C%2C%20D%2C%20E%2C%20F%2C%20G%2C%20H%2C%20I"),
    ).toEqual(invalid);
    expect(withRoleName("a".repeat(65))).toEqual(invalid);
    expect(withRoleName("Config%20Reader")).toEqual(invalid);
  });

  it("rejects a repeated key even when the values are equal", () => {
    expect(parseSetupPayload(`${PAYLOAD}&sso_region=us-east-1`)).toEqual(
      invalid,
    );
  });

  it("reports a newer version before checking the other keys", () => {
    expect(parseSetupPayload("v=3")).toEqual(newer);
    expect(parseSetupPayload("v=3&bogus=1")).toEqual(newer);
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

  it("accepts text up to 8192 characters and rejects longer text, even when it would read as a newer version", () => {
    const padding = "v=3&pad=";
    const atLimit = `${padding}${"x".repeat(8192 - padding.length)}`;
    expect(atLimit.length).toBe(8192);
    expect(parseSetupPayload(atLimit)).toEqual(newer);

    const overLimit = `${padding}${"x".repeat(8193 - padding.length)}`;
    expect(overLimit.length).toBe(8193);
    expect(parseSetupPayload(overLimit)).toEqual(invalid);
  });

  it("reads the longest location that formatSetupPayload can produce", () => {
    const payload = formatSetupPayload(MAX_LOCATION);
    expect(payload.length).toBeGreaterThan(2048);
    expect(parseSetupPayload(payload)).toEqual({
      ok: true,
      location: MAX_LOCATION,
    });
  });
});

describe("a document outside the default bucket", () => {
  const V2 = PAYLOAD.replace("v=1", "v=2");
  const read = (extra: Record<string, string>) =>
    parseSetupPayload(`${V2}&${new URLSearchParams(extra)}`);
  const INVALID = { ok: false, code: "SETUP_LINK_INVALID" };

  it("reads the bucket, its own region and the key, and writes them back", () => {
    const parsed = read({
      sws_s3_url: "s3://example-config/aws/session workspace.json",
      sws_s3_region: "eu-west-1",
    });
    if (!parsed.ok || !("location" in parsed)) throw new Error("not read");
    expect(parsed.location.object).toEqual({
      bucket: "example-config",
      region: "eu-west-1",
      key: "aws/session workspace.json",
    });
    expect(organizationObjectUrl(parsed.location).href).toBe(
      "https://example-config.s3.eu-west-1.amazonaws.com/aws/session%20workspace.json",
    );
    expect(organizationBucketOrigin(parsed.location)).toBe(
      "https://example-config.s3.eu-west-1.amazonaws.com/*",
    );
    expect(parseSetupPayload(formatSetupPayload(parsed.location))).toEqual(
      parsed,
    );
    expect(sameOrganizationLocation(parsed.location, LOCATION)).toBe(false);
  });

  it("uses the portal's region when none is given, and drops the default place", () => {
    expect(read({ sws_s3_url: "s3://example-config/a.json" })).toMatchObject({
      location: { object: { region: "us-east-1" } },
    });
    expect(
      read({
        sws_s3_url: `s3://${organizationBucketName(LOCATION)}/organization.json`,
      }),
    ).toEqual({ ok: true, location: LOCATION });
  });

  it.each([
    { sws_s3_region: "eu-west-1" },
    { sws_s3_url: "s3://example-config" },
    { sws_s3_url: "https://example.com/a.json" },
    { sws_s3_url: "s3://example-config/${user}.json" },
    { sws_s3_url: "s3://example-config/a.json", sws_s3_region: "nowhere" },
    {
      sws_s3_url: "https://example-config.s3.eu-west-1.amazonaws.com/a.json",
      sws_s3_region: "us-east-1",
    },
  ])("refuses %j", (extra) => {
    expect(read(extra as Record<string, string>)).toEqual(INVALID);
  });

  it("needs the account that owns the bucket", () => {
    expect(
      parseSetupPayload(
        `v=2&${new URLSearchParams({
          sso_start_url: LOCATION.startUrl,
          sso_region: LOCATION.region,
          sws_s3_url: "s3://example-config/a.json",
        })}`,
      ),
    ).toEqual(INVALID);
  });
});

describe("formatSetupPayload", () => {
  it("writes the four values in the setup payload order", () => {
    expect(formatSetupPayload(TWO_PATTERN_LOCATION)).toBe(
      "v=1&sso_start_url=https%3A%2F%2Fexample.awsapps.com%2Fstart&sso_region=us-east-1&sso_account_id=111122223333&sso_role_name=ConfigReader%2C+User*",
    );
  });

  it("round-trips through parseSetupPayload", () => {
    for (const location of [LOCATION, TWO_PATTERN_LOCATION, MAX_LOCATION]) {
      expect(parseSetupPayload(formatSetupPayload(location))).toEqual({
        ok: true,
        location,
      });
    }
  });
});

describe("parseManagedLocation", () => {
  it("reads the four managed string values", () => {
    expect(parseManagedLocation(MANAGED_OBJECT)).toEqual(TWO_PATTERN_LOCATION);
  });

  it("returns null for values that are not exactly the four string keys", () => {
    expect(parseManagedLocation(null)).toBeNull();
    expect(parseManagedLocation(undefined)).toBeNull();
    expect(parseManagedLocation("text")).toBeNull();
    expect(parseManagedLocation([])).toBeNull();

    const missing: Record<string, unknown> = { ...MANAGED_OBJECT };
    delete missing.sso_role_name;
    expect(parseManagedLocation(missing)).toBeNull();
    expect(parseManagedLocation({ ...MANAGED_OBJECT, v: "1" })).toBeNull();
    expect(
      parseManagedLocation({ ...MANAGED_OBJECT, sso_account_id: 111122223333 }),
    ).toBeNull();
    expect(
      parseManagedLocation({
        ...MANAGED_OBJECT,
        sso_role_name: ["ConfigReader"],
      }),
    ).toBeNull();
  });

  it("applies the same field checks as the setup payload", () => {
    expect(
      parseManagedLocation({ ...MANAGED_OBJECT, sso_region: "cn-north-1" }),
    ).toBeNull();
    expect(
      parseManagedLocation({
        ...MANAGED_OBJECT,
        sso_region: "ap-northeast-southwest-central-1",
      }),
    ).toBeNull();
    expect(
      parseManagedLocation({ ...MANAGED_OBJECT, sso_role_name: "A,,B" }),
    ).toBeNull();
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
    delete missing.rolePatterns;
    expect(validateOrganizationLocation(missing)).toBe(false);
    expect(validateOrganizationLocation({ ...LOCATION, roleName: "x" })).toBe(
      false,
    );
  });

  it("rejects empty or non-array permission set patterns", () => {
    expect(
      validateOrganizationLocation({ ...LOCATION, rolePatterns: [] }),
    ).toBe(false);
    expect(
      validateOrganizationLocation({
        ...LOCATION,
        rolePatterns: "ConfigReader",
      }),
    ).toBe(false);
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
      sameOrganizationLocation(LOCATION, {
        ...LOCATION,
        rolePatterns: ["Other"],
      }),
    ).toBe(false);
  });

  it("compares permission set patterns by order and length", () => {
    expect(
      sameOrganizationLocation(TWO_PATTERN_LOCATION, {
        ...TWO_PATTERN_LOCATION,
        rolePatterns: [...TWO_PATTERN_LOCATION.rolePatterns],
      }),
    ).toBe(true);
    expect(
      sameOrganizationLocation(TWO_PATTERN_LOCATION, {
        ...TWO_PATTERN_LOCATION,
        rolePatterns: ["User*", "ConfigReader"],
      }),
    ).toBe(false);
    expect(
      sameOrganizationLocation(TWO_PATTERN_LOCATION, {
        ...TWO_PATTERN_LOCATION,
        rolePatterns: ["ConfigReader"],
      }),
    ).toBe(false);
  });
});

describe("organization bucket and object addresses", () => {
  it("names the regional bucket and derives the object and permission URLs", () => {
    expect(organizationBucketName(LOCATION)).toBe(
      "session-workspace-111122223333-us-east-1-an",
    );
    expect(organizationObjectUrl(LOCATION).href).toBe(
      "https://session-workspace-111122223333-us-east-1-an.s3.us-east-1.amazonaws.com/organization.json",
    );
    expect(organizationBucketOrigin(LOCATION)).toBe(
      "https://session-workspace-111122223333-us-east-1-an.s3.us-east-1.amazonaws.com/*",
    );
  });
});

describe("sameOrganizationBucket", () => {
  it("tells a bucket a link names from the default one of the same account", () => {
    const base = {
      startUrl: "https://example.awsapps.com/start",
      region: "us-east-1",
      accountId: "111122223333",
      rolePatterns: ["ConfigReader"],
    };
    const named = {
      ...base,
      object: {
        bucket: "example-config",
        region: "us-east-1",
        key: "aws/settings.json",
      },
    };
    expect(sameOrganizationBucket(base, { ...base, rolePatterns: ["*"] })).toBe(
      true,
    );
    expect(sameOrganizationBucket(base, named)).toBe(false);
  });
});
