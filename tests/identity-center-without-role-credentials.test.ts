import { describe, expect, it } from "vitest";

import { createIdentityCenterAuthRuntime } from "../src/domain/identity-center-authorization";

// SIGNING IN IS NOT GETTING A ROLE SESSION.
//
// A connection whose only source is the Identity Center reads what the person
// can reach with the access token alone. AWS credentials are what reads an S3
// object, and asking for them anyway made two outcomes into one: a role the
// person is not assigned reported as a failure to SIGN IN, on a sign-in that
// had just succeeded.

const issuedAt = 1_700_000_000_000;

const tokens = {
  accessToken: "access-token-value",
  expiresIn: 3600,
  tokenType: "Bearer",
};

describe("a connection that reads no S3 object", () => {
  it("becomes a runtime that holds no AWS credentials and no token", () => {
    const runtime = createIdentityCenterAuthRuntime(
      "s3-abcd",
      tokens,
      issuedAt,
    );

    expect(runtime).not.toBeNull();
    expect(Object.keys(runtime ?? {}).sort()).toEqual([
      "authorizationState",
      "expiresAt",
      "issuedAt",
      "opaqueToken",
      "proofKey",
      "providerId",
      "schemaVersion",
    ]);
    expect(runtime?.opaqueToken).toBeNull();
    expect(runtime?.proofKey).toBeNull();
  });
});
