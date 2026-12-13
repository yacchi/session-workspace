import { describe, expect, it } from "vitest";
import {
  acceptedLifecycleAction,
  isIssueDeclineCode,
  issueDeclineCode,
  settledLifecycleAction,
  validateLifecycleAction,
  type LifecycleFailureCode,
} from "../src/domain/lifecycle";
import {
  extractIdentitySlotKey,
  type IdentitySlotKey,
} from "../src/domain/session";

const slotKey: IdentitySlotKey = extractIdentitySlotKey(
  "https://source-slot.us-east-1.console.aws.amazon.com/",
)!;

describe("an issue decline names its reason", () => {
  it.each([
    ["IDENTITY_CENTER_AUTHORIZATION_REQUIRED", "ISSUE_SIGN_IN_REQUIRED"],
    ["TARGET_NOT_CONFIGURED", "ISSUE_NOT_ISSUABLE"],
    ["CONSOLE_SWITCH_SESSION_LIMIT_REACHED", "ISSUE_SESSION_LIMIT"],
    ["SOURCE_IDENTITY_UNAVAILABLE", "ISSUE_UNREACHABLE"],
    ["CONSOLE_SWITCH_ENDPOINT_UNANSWERED", "ISSUE_UNREACHABLE"],
  ])("maps the refusal reason %s to %s", (because, expected) => {
    expect(issueDeclineCode({ code: "ISSUE_DECLINED", because })).toBe(
      expected,
    );
  });

  it.each([
    ["an unknown reason", "SOMETHING_ELSE"],
    ["an empty reason", ""],
    ["a prototype property name", "toString"],
  ])("keeps ISSUE_DECLINED for %s", (_label, because) => {
    expect(issueDeclineCode({ code: "ISSUE_DECLINED", because })).toBe(
      "ISSUE_DECLINED",
    );
  });

  it("keeps ISSUE_DECLINED when no reason is given", () => {
    expect(issueDeclineCode({ code: "ISSUE_DECLINED" })).toBe("ISSUE_DECLINED");
  });

  it("passes a code other than ISSUE_DECLINED through unchanged", () => {
    expect(
      issueDeclineCode({
        code: "OPERATION_EXPIRED",
        because: "TARGET_NOT_CONFIGURED",
      }),
    ).toBe("OPERATION_EXPIRED");
  });

  it.each([
    "ISSUE_DECLINED",
    "ISSUE_SIGN_IN_REQUIRED",
    "ISSUE_NOT_ISSUABLE",
    "ISSUE_SESSION_LIMIT",
    "ISSUE_UNREACHABLE",
  ])("recognises %s as an issue decline code", (code) => {
    expect(isIssueDeclineCode(code as LifecycleFailureCode)).toBe(true);
  });

  it.each(["OPERATION_EXPIRED", "FORM_STALE", null])(
    "does not recognise %s as an issue decline code",
    (code) => {
      expect(isIssueDeclineCode(code as LifecycleFailureCode | null)).toBe(
        false,
      );
    },
  );

  it.each([
    "ISSUE_SIGN_IN_REQUIRED",
    "ISSUE_NOT_ISSUABLE",
    "ISSUE_SESSION_LIMIT",
    "ISSUE_UNREACHABLE",
  ] as const)("stores a failed resume action carrying %s", (code) => {
    const action = settledLifecycleAction(
      acceptedLifecycleAction({
        operationId: "op-1",
        kind: "RETURN_TO_WORKING_ROLE",
        targetIdentitySlotKey: slotKey,
        activationEpoch: 1,
        acceptedAt: 1_000,
      }),
      { state: "failed", failureCode: code },
      2_000,
    );
    expect(validateLifecycleAction(action)).toBe(true);
  });
});
