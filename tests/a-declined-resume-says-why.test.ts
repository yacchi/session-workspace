import { describe, expect, it } from "vitest";
import {
  issueDeclineLine,
  lifecycleActionLine,
} from "../src/application/lifecycle-view-controller";
import type { LifecycleFailureCode } from "../src/domain/lifecycle";
import type { Locale } from "../src/domain/locale";
import {
  extractIdentitySlotKey,
  type IdentitySlotKey,
} from "../src/domain/session";
import type { LifecycleActionViewRow } from "../src/shared/session-view-messages";

const slot = (name: string): IdentitySlotKey =>
  extractIdentitySlotKey(`https://${name}.us-east-1.console.aws.amazon.com/`)!;

const expiredRow = { rowId: slot("target-slot"), status: "expired" } as const;
const activeRow = { rowId: slot("target-slot"), status: "active" } as const;

const resumeFailure = (
  failureCode: LifecycleFailureCode | null,
  overrides: Partial<LifecycleActionViewRow> = {},
): LifecycleActionViewRow => ({
  targetRowId: slot("target-slot"),
  target: { identitySlotKey: slot("target-slot"), activationEpoch: 1 },
  kind: "RETURN_TO_WORKING_ROLE",
  state: "failed",
  failureCode,
  retry: true,
  ...overrides,
});

const declineSentences: Array<{
  code:
    | "ISSUE_SIGN_IN_REQUIRED"
    | "ISSUE_NOT_ISSUABLE"
    | "ISSUE_SESSION_LIMIT"
    | "ISSUE_UNREACHABLE";
  locale: Locale;
  reason: string;
}> = [
  {
    code: "ISSUE_SIGN_IN_REQUIRED",
    locale: "ja",
    reason: "IAM Identity Center への再接続が必要です。",
  },
  {
    code: "ISSUE_SIGN_IN_REQUIRED",
    locale: "en",
    reason: "Identity Center needs to be connected again.",
  },
  {
    code: "ISSUE_NOT_ISSUABLE",
    locale: "ja",
    reason: "このロールは発行では開けません。",
  },
  {
    code: "ISSUE_NOT_ISSUABLE",
    locale: "en",
    reason: "This role cannot be opened by issuing.",
  },
  {
    code: "ISSUE_SESSION_LIMIT",
    locale: "ja",
    reason: "AWS が同時に持てるセッションの上限に達しています。",
  },
  {
    code: "ISSUE_SESSION_LIMIT",
    locale: "en",
    reason: "AWS already holds as many sessions as it allows.",
  },
  {
    code: "ISSUE_UNREACHABLE",
    locale: "ja",
    reason: "AWS または IAM Identity Center から応答がありませんでした。",
  },
  {
    code: "ISSUE_UNREACHABLE",
    locale: "en",
    reason: "AWS or Identity Center did not answer.",
  },
];

describe("popup line for a declined resume", () => {
  it.each(declineSentences)(
    "says the reason for $code in $locale",
    ({ code, locale, reason }) => {
      const failed =
        locale === "ja"
          ? "再開できませんでした。"
          : "Could not get the session back.";
      expect(
        issueDeclineLine([expiredRow], [resumeFailure(code)], locale),
      ).toBe(`${failed} ${reason}`);
    },
  );

  it("points at the settings page when the decline has no reason of its own", () => {
    expect(
      issueDeclineLine([expiredRow], [resumeFailure("ISSUE_DECLINED")], "en"),
    ).toBe(
      "Could not get the session back. Open the settings page for details.",
    );
  });

  it("says nothing once the session is back", () => {
    expect(
      issueDeclineLine([activeRow], [resumeFailure("ISSUE_UNREACHABLE")], "en"),
    ).toBeNull();
  });

  it("says nothing when the failed resume names no row on the list", () => {
    expect(
      issueDeclineLine([], [resumeFailure("ISSUE_UNREACHABLE")], "en"),
    ).toBeNull();
    expect(
      issueDeclineLine(
        [{ rowId: slot("other-slot"), status: "expired" }],
        [resumeFailure("ISSUE_UNREACHABLE")],
        "en",
      ),
    ).toBeNull();
  });

  it("says nothing for a failure that is not a declined resume", () => {
    const rows = [expiredRow];
    expect(
      issueDeclineLine(rows, [resumeFailure("AWS_STATE_UNCONFIRMED")], "en"),
    ).toBeNull();
    expect(issueDeclineLine(rows, [resumeFailure(null)], "en")).toBeNull();
    expect(
      issueDeclineLine(
        rows,
        [
          resumeFailure("ISSUE_UNREACHABLE", {
            kind: "START_SIGN_OUT",
          }),
        ],
        "en",
      ),
    ).toBeNull();
    expect(
      issueDeclineLine(
        rows,
        [
          resumeFailure("ISSUE_UNREACHABLE", {
            kind: "START_HARD_REACTIVATION",
          }),
        ],
        "en",
      ),
    ).toBeNull();
    expect(
      issueDeclineLine(
        rows,
        [resumeFailure("ISSUE_UNREACHABLE", { state: "pending" })],
        "en",
      ),
    ).toBeNull();
  });

  it("skips a qualifying action whose row is active and uses the next one", () => {
    const onActiveRow = resumeFailure("ISSUE_UNREACHABLE", {
      targetRowId: slot("active-slot"),
    });
    const onExpiredRow = resumeFailure("ISSUE_NOT_ISSUABLE");
    expect(
      issueDeclineLine(
        [{ rowId: slot("active-slot"), status: "active" }, expiredRow],
        [onActiveRow, onExpiredRow],
        "en",
      ),
    ).toBe(
      "Could not get the session back. This role cannot be opened by issuing.",
    );
  });
});

describe("options page line for a declined resume", () => {
  it("says the reason, then whether the act can be run again", () => {
    expect(
      lifecycleActionLine(
        resumeFailure("ISSUE_UNREACHABLE", { retry: true }),
        "en",
      ),
    ).toBe(
      "Could not get the session back. AWS or Identity Center did not answer. You can run it again.",
    );
    expect(
      lifecycleActionLine(
        resumeFailure("ISSUE_NOT_ISSUABLE", { retry: false }),
        "ja",
      ),
    ).toBe(
      "再開できませんでした。 このロールは発行では開けません。 同じ操作はもう選べません。",
    );
  });

  it("keeps the plain failure line for a declined resume with no reason", () => {
    expect(
      lifecycleActionLine(
        resumeFailure("ISSUE_DECLINED", { retry: true }),
        "en",
      ),
    ).toBe("Could not get the session back. You can run it again.");
  });
});
