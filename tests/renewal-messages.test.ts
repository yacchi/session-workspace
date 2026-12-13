import { describe, expect, it } from "vitest";
import {
  validateAuthorizeAutomaticRenewalRequest,
  validatePrepareAutomaticRenewalRequest,
  validateRenewalStatusRequest,
} from "../src/shared/renewal-messages";
import { legacySlotSourceRef } from "../src/domain/session";

// THE CONTRACT BETWEEN THE PAGE AND THE WORKER, which had no test at all.
//
// It was checked by counting keys — `Object.keys(value).length === 4` — and a
// count cannot say which keys, so nothing here was pinned: a message with the
// right number of wrong fields passed. The counts are now derived from the
// types, and these are the cases that tell the two apart.
const authorization = {
  protocolVersion: 2 as const,
  operationId: "operation",
  requestId: "authorization",
  issuedAt: 1_000,
  expiresAt: 61_000,
  configurationRevision: 1,
  profileName: "target",
  sourceInstance: legacySlotSourceRef("console.aws.amazon.com|source"),
  target: {
    identitySlotKey: "console.aws.amazon.com|target",
    activationEpoch: 1,
  },
  generation: 1,
  formTabId: 99,
  signinUrl:
    "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=WorkingRole",
  expectedAccountRef: "222222222222",
  roleName: "WorkingRole",
};
const preparation = {
  transitionId: "operation",
  sourceProfileName: "source",
  sourceIdentitySlotKey: "console.aws.amazon.com|source",
  sourceAccountRef: "111111111111",
  sourceRoleName: "MainRole",
  accountRef: "222222222222",
  roleName: "WorkingRole",
  displayName: null,
  color: null,
  locale: "en" as const,
};
const prepare = () => ({
  protocolVersion: 1 as const,
  requestId: "prepare",
  type: "PREPARE_AUTOMATIC_RENEWAL" as const,
  payload: { authorization, preparation },
});

describe("the automatic renewal messages", () => {
  it("accepts exactly the fields the type declares", () => {
    expect(validatePrepareAutomaticRenewalRequest(prepare())).not.toBeNull();
    expect(
      validateAuthorizeAutomaticRenewalRequest({
        protocolVersion: 1,
        requestId: "authorize",
        type: "AUTHORIZE_AUTOMATIC_RENEWAL",
        payload: { authorization },
      }),
    ).not.toBeNull();
    expect(
      validateRenewalStatusRequest({
        protocolVersion: 1,
        requestId: "status",
        type: "GET_RENEWAL_STATUS",
        payload: {},
      }),
    ).not.toBeNull();
  });

  it("refuses a field nobody declared, at either level", () => {
    expect(
      validatePrepareAutomaticRenewalRequest({ ...prepare(), extra: true }),
    ).toBeNull();
    const message = prepare();
    expect(
      validatePrepareAutomaticRenewalRequest({
        ...message,
        payload: { ...message.payload, extra: true },
      }),
    ).toBeNull();
    // The empty payload is a shape too: it may not quietly grow one.
    expect(
      validateRenewalStatusRequest({
        protocolVersion: 1,
        requestId: "status",
        type: "GET_RENEWAL_STATUS",
        payload: { extra: true },
      }),
    ).toBeNull();
  });

  it("refuses a declared field that is missing", () => {
    const { payload, ...rest } = prepare();
    expect(
      validatePrepareAutomaticRenewalRequest({
        ...rest,
        payload: { authorization: payload.authorization },
      }),
    ).toBeNull();
    expect(validatePrepareAutomaticRenewalRequest(rest)).toBeNull();
  });
});
