import { describe, expect, it } from "vitest";
import {
  validateConsoleLifecycleRequest,
  validateConsoleLifecycleResponse,
  validateExactRecoverySubmitRequest,
  validateExactRecoverySubmitResponse,
} from "../src/shared/lifecycle-messages";
import { parseSessionViewRequest } from "../src/shared/session-view-messages";

// WHICH KEYS, NOT HOW MANY.
//
// These validators counted keys: `Object.keys(value).length === 4`. Nothing
// tested that, so a message with the right number of wrong fields passed and
// no test noticed. The counts are derived from the types now, and these are
// the cases that tell a count from a shape.
const popupAction = () => ({
  protocolVersion: 2 as const,
  requestId: "action",
  windowId: 11,
  type: "RUN_SESSION_VIEW_COMMAND" as const,
  payload: {
    actionId: "action-1",
    kind: "START_SIGN_OUT" as const,
    target: {
      identitySlotKey: "console.aws.amazon.com|target",
      activationEpoch: 1,
    },
    source: null,
  },
});
const recovery = () => ({
  protocolVersion: 1 as const,
  requestId: "recovery",
  type: "SUBMIT_EXACT_RECOVERY" as const,
  payload: {
    operationId: "operation",
    sourceIdentitySlotKey: "console.aws.amazon.com|source",
    sourceAccountRef: "111111111111",
    sourceRoleName: "MainRole",
    accountRef: "222222222222",
    roleName: "WorkingRole",
    displayName: null,
    color: null,
    evidenceObservedAt: 1_000,
    locale: "en" as const,
  },
});

describe("the lifecycle messages", () => {
  it("accepts exactly what the types declare", () => {
    expect(parseSessionViewRequest(popupAction())?.kind).toBe("request");
    expect(validateExactRecoverySubmitRequest(recovery())).not.toBeNull();
    expect(
      validateConsoleLifecycleRequest({
        protocolVersion: 1,
        requestId: "observe",
        type: "OBSERVE_EXPIRED_STATE",
        payload: {},
      }),
    ).not.toBeNull();
  });

  it("takes the held step of a session view and no other", () => {
    const view = (payload: unknown) =>
      parseSessionViewRequest({
        protocolVersion: 2,
        requestId: "view",
        windowId: 11,
        type: "GET_SESSION_VIEW",
        payload,
      });
    expect(view({})?.kind).toBe("request");
    expect(view({ step: "held" })?.kind).toBe("request");
    expect(view({ step: "observed" })).toBeNull();
    expect(view({ step: "held", extra: true })).toBeNull();
  });

  it("refuses a payload field nobody declared", () => {
    const action = popupAction();
    expect(
      parseSessionViewRequest({
        ...action,
        payload: { ...action.payload, extra: true },
      }),
    ).toBeNull();
    const submit = recovery();
    expect(
      validateExactRecoverySubmitRequest({
        ...submit,
        payload: { ...submit.payload, extra: true },
      }),
    ).toBeNull();
    // An empty payload is a shape too.
    expect(
      validateConsoleLifecycleRequest({
        protocolVersion: 1,
        requestId: "observe",
        type: "OBSERVE_EXPIRED_STATE",
        payload: { extra: true },
      }),
    ).toBeNull();
  });

  it("refuses a declared payload field that is missing, even when the count still matches", () => {
    const action = popupAction();
    // Four keys, as before — but one of them the wrong one.
    expect(
      parseSessionViewRequest({
        ...action,
        payload: { ...action.payload, source: undefined, somethingElse: null },
      }),
    ).toBeNull();
    // Every declared field valid, and one more beside them: only the key set
    // sees this, because each field check below passes.
    const submit = recovery();
    expect(
      validateExactRecoverySubmitRequest({
        ...submit,
        payload: { ...submit.payload, spare: "en" },
      }),
    ).toBeNull();
  });

  it("tells the two branches of a response apart by their keys", () => {
    expect(
      validateExactRecoverySubmitResponse(
        { protocolVersion: 1, requestId: "r", ok: true, submittedAt: 5 },
        "r",
      ),
    ).not.toBeNull();
    // Four keys, `ok: true`, and a `code` where the `submittedAt` belongs.
    expect(
      validateExactRecoverySubmitResponse(
        { protocolVersion: 1, requestId: "r", ok: true, code: "FORM_STALE" },
        "r",
      ),
    ).toBeNull();
    expect(
      validateConsoleLifecycleResponse(
        {
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          result: { kind: "not_expired" },
        },
        "r",
      ),
    ).not.toBeNull();
    expect(
      validateConsoleLifecycleResponse(
        {
          protocolVersion: 1,
          requestId: "r",
          ok: true,
          result: { kind: "not_expired", observedAt: 1 },
        },
        "r",
      ),
    ).toBeNull();
  });

  it("answers a version it does not implement apart from a message it cannot read", () => {
    // Two different things, and only one of them may be acted on. A request of
    // the wrong version is well formed and addressed to another protocol; the
    // sender is told so rather than being served by a downgrade.
    expect(
      parseSessionViewRequest({ ...popupAction(), protocolVersion: 1 }),
    ).toEqual({ kind: "unsupported-version", requestId: "action" });
    expect(
      parseSessionViewRequest({ ...popupAction(), protocolVersion: 3 }),
    ).toEqual({ kind: "unsupported-version", requestId: "action" });
    // Not this protocol at all: there is nobody to answer.
    expect(
      parseSessionViewRequest({
        ...popupAction(),
        type: "GET_LIFECYCLE_ACTIONS",
      }),
    ).toBeNull();
  });
});
