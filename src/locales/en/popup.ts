export const popupCopyEn = {
  openSettings: "Open settings page",
  statusConnectedFor: (span: string) => `Connected (${span} left)`,
  statusPortalBroken: "Portal API unavailable (switch in settings)",
  statusConnecting: "Connecting…",
  statusAuth: "Authorization expired — pressing a role approves again",
  statusAuthPortal: "Sign-in needed — pressing a role signs in",
  statusNotConnected: "Not connected — press Connect on the settings page",
  statusFetchFailed: "Settings fetch failed",
  statusProjectSignedOut: "Not signed in to projects",
  statusUnreadable: "Status unavailable",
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
  sessionWorkspace: "Session workspace",
  refreshSessions: "Refresh session observations",
  nativeMultiSession: "Open native multi-session controls",
  lifecycleTitle: "Session lifecycle",
  noActiveConfiguration: "No active configuration",
  pasteConfiguration:
    "No active configuration. Paste an INI file on the settings page, or fetch it from a provider.",
  noMatchingProfiles: "No matching usable profiles.",
  hiddenUntilSearch: (count: number) =>
    count === 1
      ? "1 profile appears when you search."
      : `${count} profiles appear when you search.`,
  currentAccountGroup: (account: string) => `This account (${account})`,
  otherAccountsGroup: "Other accounts",
  switchProfile: (name: string) => `Switch role to ${name}`,
  enterSession: (name: string) => `Go to the ${name} session`,
  switchAlreadyStarting: (name: string) =>
    `A switch to ${name} is already starting. Wait for it to finish.`,
  sessionRemaining: (span: string) => `${span} left`,
  sessionParentClosed: "The session this was reached from is not open",
  sessionInferredProfile: "inferred",
  sessionInferredProfileHelp:
    "This profile is the only one in the configuration in force that answers to this identity. It was not confirmed by a recorded switch.",
  runningSessionsGroup: "Open sessions",
  nativeFallback: (code: string) => `Native/manual fallback required: ${code}.`,
  manualSwitchRole:
    "Open AWS Switch Role manually and verify the source, account, and IAM role.",
  switchSubmitted: "The role switch was submitted in the AWS Console.",
  switchSubmittedInNewTab:
    "No AWS Console tab was open, so one was opened and the switch was submitted there.",
  noConsoleTab:
    "No AWS Console page could be opened. Open the Console and try again.",
  noSourceSession:
    "The session this switch is made from is not open. A multi-session Console only answers a switch from that session, so open its tab and try again.",
  identityCenterUnavailable:
    "Identity Center could not issue this session. Check the Identity Center connection, then try again.",
  noConnection:
    "This profile's sso-session has no connection (Provider). Add one under Providers in the settings page.",
  projectListUnreadable:
    "The list of your AWS projects could not be read. Sign in to AWS, then press it again.",
  identityCenterAuthorizationStarted: (name: string) =>
    `Identity Center needs you to sign in, so an approval window has opened. Approve it there and ${name} opens afterwards.`,
  sessionLimitReached:
    "AWS is at its concurrent session limit (five, counting the one you signed in with). Sign one out, then switch.",
  switchUnauthorized:
    "AWS answered that the session this switch was made from may not assume that role. Check the profile's source_profile, or open a session that can assume it.",
  endpointUnanswered:
    "AWS never answered this switch. That is not a refusal — those arrive promptly and in words — so check the connection and try again.",
  multiSessionRequiredNotice:
    "This AWS Console has multi-session disabled. This extension requires it, so no role can be switched until it is enabled.",
  multiSessionRequired:
    "This AWS Console has multi-session disabled. This extension requires it, so the switch was not made. Open the AWS controls from Session details on the settings page and enable it.",
  nativeFormFailure:
    "The role switch could not be submitted. Use the native AWS flow.",
  observationsLoaded: "Session observations loaded.",
  noObservedSessions: "No sessions were observed.",
  unknown: "unknown",
  unmatchedIdentity: "Unmatched or ambiguous AWS identity",
  sessionHere: "The tab you are on",
  shareConsoleUrl: "Copy share URL",
  shareConsoleUrlCopied:
    "Copied the URL without its slot. AWS sends whoever opens it to their own session.",
  shareConsoleUrlFailure: (url: string) =>
    `The clipboard could not be written. Copy this URL by hand: ${url}`,
  deadEndChooseRole: "Choose a role on the right to open this link",
  returnToBasis: "Back to the basis",
  returnToBasisHelp:
    "Leaves the role and returns to the identity it was assumed from.",
  returnToBasisFailure:
    "Could not go back to the basis. Use the Console's own switchback.",
  sessionMatchConfidence: {
    confirmed: "Confirmed",
    "unique-inferred": "Uniquely inferred",
  },
  sessionLoading: "Loading session observations…",
  sessionFailure: "Session observations failed; use the native AWS menu.",
  sessionFallback:
    "Manual fallback is available in a supported AWS Console tab.",
  nativeEnableGuidance:
    "Use the native AWS control to enable multi-session, then refresh.",
  nativeEnableFallback:
    "Open the native AWS account menu and enable multi-session manually.",
  verifyingNative: "Verifying the native AWS surface…",
  configurationLoading: "Loading configuration…",
  configurationLoaded: "Configuration loaded.",
  configurationUnreadable:
    "The stored configuration could not be read. Reopen this window in a moment — nothing has been deleted.",
  configurationUnable: "Unable to load configuration.",
  activeRevision: (revision: number, mode: string) =>
    `Active revision ${revision} · ${mode} mode`,
  noActiveRevision: "No active revision",
  sameAccountDialogTitle: "Another role of the account you are in",
  sameAccountDialogMessage:
    "Close the session you are looking at and go there? Your open pages are carried to the new session and the session count does not grow. Adding opens it alongside, as before.",
  sameAccountDialogRemember: "Remember this choice",
  sameAccountDialogRememberHelp:
    "You can change it later on the settings page.",
  sameAccountDialogAdd: "Open alongside",
  sameAccountDialogMove: "Close and go there",
};
export type PopupCopy = typeof popupCopyEn;
