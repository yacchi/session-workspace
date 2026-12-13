import { describe, expect, it, vi } from "vitest";
import {
  authorizeRenewalSubmission,
  OneShotRenewalAuthorization,
  validateRenewalSubmissionAuthorization,
  type RenewalAuthorizationContext,
  type RenewalSubmissionAuthorization,
} from "./renewal-authorization";
import { RENEWAL_SCHEMA_VERSION } from "./renewal";
import { legacySlotSourceRef } from "./session";

const base: RenewalSubmissionAuthorization = {
  protocolVersion: 2,
  operationId: "operation-1",
  requestId: "request-1",
  issuedAt: 1_000,
  expiresAt: 61_000,
  configurationRevision: 2,
  profileName: "production",
  sourceInstance: legacySlotSourceRef("console.aws.amazon.com|source"),
  target: {
    identitySlotKey: "console.aws.amazon.com|target",
    activationEpoch: 4,
  },
  generation: 3,
  formTabId: 17,
  signinUrl:
    "https://signin.aws.amazon.com/switchrole?account=123456789012&roleName=Admin",
  expectedAccountRef: "123456789012",
  roleName: "Admin",
};

const context: RenewalAuthorizationContext = {
  runtimeEntry: {
    schemaVersion: RENEWAL_SCHEMA_VERSION,
    alarmName: "arw-renewal:console.aws.amazon.com|target",
    configurationRevision: 2,
    profileName: "production",
    generation: 3,
    target: {
      identitySlotKey: "console.aws.amazon.com|target",
      activationEpoch: 4,
    },
    sourceInstance: legacySlotSourceRef("console.aws.amazon.com|source"),
    targetTabIds: [7],
    scheduledAt: 900,
    expiresAt: 61_000,
    source: "exact-expiry",
  },
  // What the action was allowed to bind at the moment it was taken. The entry
  // above names the slot alone; this is the plan re-derived from the session in
  // it now, and it is what the authorization is checked against.
  sourceBinding: legacySlotSourceRef("console.aws.amazon.com|source"),
  formTabId: 17,
  signinUrl: base.signinUrl,
  expectedAccountRef: base.expectedAccountRef,
  roleName: base.roleName,
};

describe("renewal submission authorization", () => {
  it("requires the exact bounded protocol shape", () => {
    expect(validateRenewalSubmissionAuthorization(base)).toBe(true);
    expect(
      validateRenewalSubmissionAuthorization({ ...base, extra: true }),
    ).toBe(false);
    expect(
      validateRenewalSubmissionAuthorization({ ...base, expiresAt: 61_001 }),
    ).toBe(false);
    expect(
      validateRenewalSubmissionAuthorization({
        ...base,
        signinUrl: `${base.signinUrl}&x=1`,
      }),
    ).toBe(false);
    expect(
      validateRenewalSubmissionAuthorization({
        ...base,
        signinUrl: `${base.signinUrl}#fragment`,
      }),
    ).toBe(false);
    expect(
      validateRenewalSubmissionAuthorization({
        ...base,
        signinUrl: "https://signin.aws.amazon.com/switchrole",
      }),
    ).toBe(false);
  });

  it("requires trusted, exact sender and current runtime context", () => {
    expect(
      authorizeRenewalSubmission(
        base,
        { tabId: 17, url: base.signinUrl },
        context,
        1_000,
      ),
    ).toEqual({ ok: true, authorization: base });
    expect(
      authorizeRenewalSubmission(
        base,
        { tabId: 18, url: base.signinUrl },
        context,
        1_000,
      ),
    ).toEqual({ ok: false, reason: "stale-context" });
    expect(
      authorizeRenewalSubmission(
        base,
        { tabId: 17, url: base.signinUrl },
        context,
        61_001,
      ),
    ).toEqual({ ok: false, reason: "expired" });
  });

  it.each([
    ["configuration", { configurationRevision: 3 }, "stale-context"],
    ["profile", { profileName: "wrong" }, "stale-context"],
    [
      "source slot",
      { sourceInstance: legacySlotSourceRef("console.aws.amazon.com|wrong") },
      "stale-context",
    ],
    [
      "target slot",
      {
        target: {
          identitySlotKey: "console.aws.amazon.com|wrong",
          activationEpoch: 4,
        },
      },
      "stale-context",
    ],
    ["generation", { generation: 4 }, "stale-context"],
    [
      "activation epoch",
      {
        target: {
          identitySlotKey: "console.aws.amazon.com|target",
          activationEpoch: 5,
        },
      },
      "stale-context",
    ],
    ["form tab", { formTabId: 18 }, "stale-context"],
    [
      "target account",
      { expectedAccountRef: "999999999999" },
      "invalid-request",
    ],
    ["target role", { roleName: "Wrong" }, "invalid-request"],
  ] as const)("rejects a stale %s binding", (_name, changed, reason) => {
    expect(
      authorizeRenewalSubmission(
        { ...base, ...changed },
        { tabId: 17, url: base.signinUrl },
        context,
        1_000,
      ),
    ).toEqual({ ok: false, reason });
  });

  it("rejects wrong origin, wrong canonical URL, and both TTL boundaries", () => {
    expect(
      authorizeRenewalSubmission(
        base,
        { tabId: 17, url: "https://example.test/switchrole" },
        context,
        1_000,
      ),
    ).toEqual({ ok: false, reason: "untrusted-sender" });
    expect(
      authorizeRenewalSubmission(
        base,
        { tabId: 17, url: `${base.signinUrl}&reauth=1` },
        context,
        1_000,
      ),
    ).toEqual({ ok: false, reason: "untrusted-sender" });
    const wrongTargetUrl =
      "https://signin.aws.amazon.com/switchrole?account=999999999999&roleName=Wrong";
    expect(
      authorizeRenewalSubmission(
        { ...base, signinUrl: wrongTargetUrl },
        { tabId: 17, url: wrongTargetUrl },
        context,
        1_000,
      ),
    ).toEqual({ ok: false, reason: "invalid-request" });
    expect(
      authorizeRenewalSubmission(
        base,
        { tabId: 17, url: base.signinUrl },
        context,
        999,
      ),
    ).toEqual({ ok: false, reason: "expired" });
    expect(
      authorizeRenewalSubmission(
        base,
        { tabId: 17, url: base.signinUrl },
        context,
        61_001,
      ),
    ).toEqual({ ok: false, reason: "expired" });
  });

  it("is concurrent, bounded, one-shot, and collision-safe", async () => {
    const replay = new OneShotRenewalAuthorization();
    const execute = vi.fn(async () => "submitted");
    const first = replay.run(base, execute, () => "collision", 1_000);
    const duplicate = replay.run(base, execute, () => "collision", 1_000);
    expect(await Promise.all([first, duplicate])).toEqual([
      "submitted",
      "submitted",
    ]);
    expect(execute).toHaveBeenCalledTimes(1);
    expect(
      await replay.run(
        { ...base, roleName: "ReadOnly" },
        execute,
        () => "collision",
        1_000,
      ),
    ).toBe("collision");
    expect(
      await replay.run(
        { ...base, requestId: "request-2" },
        execute,
        () => "collision",
        1_000,
      ),
    ).toBe("submitted");
    expect(
      await replay.run(
        base,
        () => "expired-entry",
        () => "collision",
        61_001,
      ),
    ).toBe("expired-entry");
  });
});
