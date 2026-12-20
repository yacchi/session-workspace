export const popupCopyEn = {
  openSettings: "Open settings page",
  statusConnectedFor: (span: string) => `Connected (${span} left)`,
  statusPortalBroken:
    "AWS access portal unavailable (switch to OIDC in settings)",
  statusConnecting: "Connecting…",
  statusAuth: "Sign-in expired (choose a role to sign in again)",
  statusAuthPortal: "Sign-in needed (choose a role to sign in)",
  statusNotConnected: `Not connected (press "Connect" on the settings page)`,
  statusFetchFailed: "Settings fetch failed",
  statusProjectSignedOut: "Not signed in to projects",
  statusUnreadable: "Status unavailable",
  statusUpdateRequired:
    "Synced data is from a newer version. Update the extension.",
  portalOfferAdd: "You can add this portal as a provider",
  searchProfiles: "Search usable profiles",
  searchPlaceholder: "Profile, role, or account",
  profileOrderLabel: "Order",
  profileOrderNames: {
    name: "By name",
    usage: "Most used",
    priority: "By sws_priority",
  } as Record<string, string>,
  tagFilterLabel: "Filter by tag",
  initialSelection: "Initial selection",
  sessionDetails: "Session details",
  sessionWorkspace: "AWS Console sessions",
  refreshSessions: "Refresh sessions",
  nativeMultiSession: "Open AWS multi-session settings",
  lifecycleTitle: "Session lifecycle",
  noActiveConfiguration: "No active configuration",
  pasteConfiguration:
    "No active configuration. Paste an INI file on the settings page, or fetch it from a provider.",
  noMatchingProfiles: "No matching usable profiles.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 profile appears when you search."
      : `${count} profiles appear when you search.`,
  noProfileWithAllTags: "No profile has all the selected tags.",
  matchesOutsideTags: (count: number) =>
    count === 1
      ? "1 profile matches outside the selected tags."
      : `${count} profiles match outside the selected tags.`,
  currentAccountGroup: (account: string) => `This account (${account})`,
  otherAccountsGroup: "Other accounts",
  switchProfile: (name: string) => `Switch role to ${name}`,
  enterSession: (name: string) => `Go to the ${name} session`,
  switchAlreadyStarting: (name: string) =>
    `A switch to ${name} is already starting. Wait for it to finish.`,
  sessionRemaining: (span: string) => `${span} left`,
  sessionParentClosed: "The session you switched from is not open",
  sessionInferredProfile: "inferred",
  sessionInferredProfileHelp:
    "The only profile in the current configuration that matches this session. Not confirmed by a recorded switch.",
  runningSessionsGroup: "Open sessions",
  nativeFallback: (code: string) =>
    `Could not switch here. Use Switch Role in the AWS Console (${code}).`,
  manualSwitchRole:
    "Open Switch Role in the AWS Console, check the source, account, and IAM role, then switch.",
  switchSubmitted: "The role switch was submitted in the AWS Console.",
  switchSubmittedInNewTab:
    "No AWS Console tab was open, so a new one was opened for the switch.",
  noConsoleTab: "Could not open the AWS Console. Open it and try again.",
  noSourceSession:
    "The session you switch from is not open. Open its tab and try again.",
  identityCenterUnavailable:
    "Could not get credentials from IAM Identity Center. Check its connection on the settings page and try again.",
  noConnection:
    "This profile's sso-session has no provider. Add one under Providers on the settings page.",
  projectListUnreadable:
    "Could not read your AWS projects. Sign in to AWS and try again.",
  identityCenterAuthorizationStarted: (name: string) =>
    `A sign-in window for IAM Identity Center has opened. Approve it there and ${name} opens.`,
  sessionLimitReached:
    "AWS has reached its limit of five sessions at a time, including the one you signed in with. Sign out of one, then switch.",
  switchUnauthorized:
    "AWS says the session you switch from cannot assume this role. Check the profile's source_profile, or open a session that can assume it.",
  endpointUnanswered:
    "AWS did not respond to the switch. Check your network and try again.",
  multiSessionRequiredNotice:
    "Multi-session is off in this AWS Console. Turn it on to switch roles.",
  multiSessionRequired: `Multi-session is off in this AWS Console, so the role was not switched. On the settings page, open "Session details" and turn on multi-session.`,
  nativeFormFailure:
    "Could not submit the role switch. Use Switch Role in the AWS Console.",
  observationsLoaded: "Sessions loaded.",
  noObservedSessions: "No open sessions.",
  unknown: "unknown",
  unmatchedIdentity: "No matching profile",
  sessionHere: "The tab you are on",
  shareConsoleUrl: "Copy share URL",
  shareConsoleUrlCopied:
    "URL copied. Anyone who opens it lands in their own session.",
  shareConsoleUrlFailure: (url: string) =>
    `Could not copy to the clipboard. Copy this URL yourself: ${url}`,
  deadEndChooseRole: "Choose a role on the right to open this link",
  returnToBasis: "Switch back",
  returnToBasisHelp:
    "Leave this role and go back to the user or role you signed in with.",
  returnToBasisFailure:
    "Could not switch back. Use Switch back in the AWS Console.",
  sessionMatchConfidence: {
    confirmed: "Confirmed",
    "unique-inferred": "Inferred",
  },
  sessionLoading: "Loading sessions…",
  sessionFailure:
    "Could not load sessions. Use the account menu in the AWS Console.",
  sessionFallback: "You can switch roles by hand in an AWS Console tab.",
  nativeEnableGuidance:
    "Turn on multi-session in the AWS Console, then refresh.",
  nativeEnableFallback:
    "Open the account menu in the AWS Console and turn on multi-session there.",
  verifyingNative: "Checking the AWS Console…",
  configurationLoading: "Loading configuration…",
  configurationLoaded: "Configuration loaded.",
  configurationUnreadable:
    "Could not read the saved configuration. Reopen this window in a moment. Nothing has been deleted.",
  configurationUnable: "Unable to load configuration.",
  activeRevision: (revision: number, mode: string) =>
    `Active revision ${revision} · ${mode} mode`,
  noActiveRevision: "No active revision",
  sameAccountDialogTitle: "Another role in this account",
  sameAccountDialogMessage: `Close this session and open the role in its place? Your open pages move to the new session, and the session count stays the same. "Open alongside" opens it as an extra session.`,
  sameAccountDialogRemember: "Remember this choice",
  sameAccountDialogRememberHelp:
    "You can change it later on the settings page.",
  sameAccountDialogAdd: "Open alongside",
  sameAccountDialogMove: "Close and go there",
};
export type PopupCopy = typeof popupCopyEn;
