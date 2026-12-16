export const resumePromptCopyEn = {
  offerLine: (profileName: string) => `The ${profileName} session has expired.`,
  offerAction: "Resume this role",
  sourceLapsed:
    "The session you switched from has also expired. Reopen it from the extension's popup.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `The session you switched from, ${sourceProfileName}, has also expired. Reopen ${sourceProfileName} from the extension's popup.`,
  pressed: "Resuming…",
  resumed: "Resumed. This page is still showing the old session.",
  reload: "Reload this page",
  reloading: "Reloading…",
  underWay: "Still resuming. Please wait.",
  awaitingSignIn:
    "You need to sign in to IAM Identity Center. Approve it in the window that opened to resume this role.",
  failed: "Could not resume.",
  retry: "Try again",
  usePopup: "Could not resume. Use the extension's popup instead.",
  stale: "The extension was updated. Resume from the extension's popup.",
};
export type ResumePromptCopy = typeof resumePromptCopyEn;
