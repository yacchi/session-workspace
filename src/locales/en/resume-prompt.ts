export const resumePromptCopyEn = {
  offerLine: (profileName: string) => `The ${profileName} session has expired.`,
  offerAction: "Resume this role",
  sourceLapsed:
    "The session before it has also expired. Reopen it from the popup.",
  sourceLapsedNamed: (sourceProfileName: string) =>
    `The session before it, ${sourceProfileName}, has also expired. Reopen ${sourceProfileName} from the popup.`,
  pressed: "Resuming…",
  resumed: "Resumed. This page is still showing the old session.",
  reload: "Reload this page",
  reloading: "Reloading…",
  underWay: "The resume is still going.",
  awaitingSignIn:
    "A sign-in to Identity Center is needed. An approval window has opened; approve it to resume this role.",
  failed: "Could not resume.",
  retry: "Try again",
  usePopup: "Could not resume. Use the extension's popup instead.",
  stale: "The extension was updated. Resume from the extension's popup.",
};
export type ResumePromptCopy = typeof resumePromptCopyEn;
