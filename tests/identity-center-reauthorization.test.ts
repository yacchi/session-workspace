import { describe, expect, it } from "vitest";
import {
  createIdentityCenterAuthRuntime,
  IC_ACCESS_TOKEN_MARGIN_MS,
  type CreateTokenResponse,
} from "../src/domain/identity-center-authorization";
import { sessionDeadlineInSight } from "../src/application/provider-ui";
import {
  MAX_PROVIDER_AUTH_LIFETIME_MS,
  validateProviderAuthRuntime,
} from "../src/domain/configuration-provider";

const HOUR = 60 * 60 * 1_000;
const DAY = 24 * HOUR;
const now = Date.parse("2025-01-02T03:04:05.000Z");

const tokens: CreateTokenResponse = {
  accessToken: "sanitized-access-token",
  tokenType: "Bearer",
  expiresIn: 3_600,
};

describe("how long an OIDC sign-in record lives", () => {
  it("lasts for the access token's lifetime less the margin", () => {
    const runtime = createIdentityCenterAuthRuntime("s3-config", tokens, now);
    expect(runtime?.issuedAt).toBe(now);
    expect(runtime?.expiresAt).toBe(
      now + 3_600 * 1_000 - IC_ACCESS_TOKEN_MARGIN_MS,
    );
    expect(validateProviderAuthRuntime(runtime)).toBe(true);
  });

  it("gives null when the access token does not outlast the margin", () => {
    expect(
      createIdentityCenterAuthRuntime(
        "s3-config",
        { ...tokens, expiresIn: 300 },
        now,
      ),
    ).toBeNull();
    expect(
      createIdentityCenterAuthRuntime(
        "s3-config",
        { ...tokens, expiresIn: 1 },
        now,
      ),
    ).toBeNull();
  });

  it("counts the expiry in seconds", () => {
    const runtime = createIdentityCenterAuthRuntime(
      "s3-config",
      { ...tokens, expiresIn: 301 },
      now,
    );
    expect(runtime?.expiresAt).toBe(now + 1_000);
  });

  it("keeps no refresh token, even when AWS sends one", () => {
    const withRefresh = createIdentityCenterAuthRuntime(
      "s3-config",
      { ...tokens, refreshToken: "sanitized-refresh-token" },
      now,
    );
    const without = createIdentityCenterAuthRuntime("s3-config", tokens, now);
    expect(withRefresh).toEqual(without);
    expect(withRefresh?.opaqueToken).toBeNull();
    expect(withRefresh?.proofKey).toBeNull();
    expect(JSON.stringify(withRefresh)).not.toContain(
      "sanitized-refresh-token",
    );
  });

  it("gives null for an invalid provider id, start time or token response", () => {
    expect(createIdentityCenterAuthRuntime("S3", tokens, now)).toBeNull();
    expect(createIdentityCenterAuthRuntime("s3-config", tokens, 0)).toBeNull();
    expect(
      createIdentityCenterAuthRuntime("s3-config", tokens, 1.5),
    ).toBeNull();
    expect(
      createIdentityCenterAuthRuntime(
        "s3-config",
        { ...tokens, expiresIn: 0 },
        now,
      ),
    ).toBeNull();
  });
});

describe("when the sign-in deadline is shown", () => {
  it("shows a countdown only when the deadline is within 30 days", () => {
    expect(
      sessionDeadlineInSight(now + MAX_PROVIDER_AUTH_LIFETIME_MS, now),
    ).toBe(false);
    expect(sessionDeadlineInSight(now + 30 * DAY, now)).toBe(true);
    expect(sessionDeadlineInSight(now + 2 * HOUR, now)).toBe(true);
  });
});
