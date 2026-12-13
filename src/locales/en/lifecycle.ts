import type {
  IssueDeclineCode,
  LifecycleActionState,
} from "../../domain/lifecycle";

export const lifecycleCopyEn = {
  loading: "Loading lifecycle actions…",
  empty: "No managed role lifecycle actions are available.",
  failure:
    "Lifecycle actions could not be loaded safely. Use the native AWS flow.",
  success: "Lifecycle actions loaded.",
  active: "Active",
  expired: "Expired",
  inactive: "Inactive",
  manual:
    "Use the configured source to complete AWS Switch Role manually, then return to the original tab and reload it.",
  different:
    "AWS recovered the role in a different session slot. Confirm again to open the preserved page in that verified slot.",
  acting: {
    signOut: {
      pending: "Signing out…",
      "awaiting-sign-in":
        "Signing out needs an Identity Center sign-in. Approve it in the window that opened and signing out continues.",
      completed: "Signed out.",
      "handed-off": "Handed over to AWS. Continue on the page it opened.",
      failed: "Could not sign out.",
    },
    resume: {
      pending: "Getting the session back…",
      "awaiting-sign-in":
        "Getting the session back needs an Identity Center sign-in. Approve it in the window that opened and it continues.",
      completed: "The session is back.",
      "handed-off": "Handed over to AWS. Continue on the page it opened.",
      failed: "Could not get the session back.",
    },
  } satisfies Record<
    "signOut" | "resume",
    Record<LifecycleActionState, string>
  >,
  actingRetry: "You can run it again.",
  actingNoRetry: "That act is no longer offered.",
  issueDeclineReason: {
    ISSUE_SIGN_IN_REQUIRED: "Identity Center needs to be connected again.",
    ISSUE_NOT_ISSUABLE: "This role cannot be opened by issuing.",
    ISSUE_SESSION_LIMIT: "AWS already holds as many sessions as it allows.",
    ISSUE_UNREACHABLE: "AWS or Identity Center did not answer.",
  } satisfies Record<Exclude<IssueDeclineCode, "ISSUE_DECLINED">, string>,
  issueDeclineSettingsHint: "Open the settings page for details.",
  signOut: "Sign out role",
  reactivate: "Reactivate role",
  returnToWorking: "Return to the working role",
  showManual: "Show manual recovery steps",
  confirmDifferent: "Open page in verified session",
  stateLine: (state: string) => `State: ${state}`,
  actionsFor: (label: string) => `Actions for ${label}`,
};

export type LifecycleCopy = typeof lifecycleCopyEn;
