import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";

export const lifecycleCopyEn = {
  loading: "Loading actions…",
  empty: "No roles have actions available.",
  failure: "Could not load the actions. Use the AWS Console instead.",
  success: "Actions loaded.",
  active: "Active",
  expired: "Expired",
  inactive: "Inactive",
  manual:
    "Use the source you configured to do AWS Switch Role manually, then return to the original tab and reload it.",
  different:
    'AWS reopened this role in another session. To open the original page in that session, press "Open page in the other session".',
  acting: {
    signOut: {
      pending: "Signing out…",
      "awaiting-sign-in":
        "Signing out needs a sign-in to IAM Identity Center. Approve it in the window that opened, and signing out continues.",
      completed: "Signed out.",
      "handed-off": "The AWS page is open. Continue there.",
      failed: "Could not sign out.",
    },
    resume: {
      pending: "Resuming…",
      "awaiting-sign-in":
        "Resuming needs a sign-in to IAM Identity Center. Approve it in the window that opened, and resuming continues.",
      completed: "Resumed.",
      "handed-off": "The AWS page is open. Continue there.",
      failed: "Could not resume.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "Try again.",
  actingNoRetry: "This action is no longer available.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "You need to sign in to IAM Identity Center.",
    ISSUE_NOT_ISSUABLE: "The extension cannot open this role directly.",
    ISSUE_SESSION_LIMIT:
      "You have reached the number of sessions AWS allows at the same time.",
    ISSUE_UNREACHABLE: "AWS or IAM Identity Center did not respond.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "Open the settings page for details.",
  signOut: "Sign out of role",
  reactivate: "Reopen role",
  returnToWorking: "Return to the working role",
  showManual: "Show manual steps",
  confirmDifferent: "Open page in the other session",
  stateLine: (state: string) => `State: ${state}`,
  actionsFor: (label: string) => `Actions for ${label}`,
};

export type LifecycleCopy = typeof lifecycleCopyEn;
