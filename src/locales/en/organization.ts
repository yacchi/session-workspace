export const organizationCopyEn = {
  title: "Organization",
  intro: "Settings your organization's administrator distributes.",
  setupCodeSummary: "If you cannot open a setup link",
  setupCodeLabel: "Paste the link your administrator gave you",
  setupCodeContinue: "Continue",
  fromSetup: (accountId: string, startUrl: string) =>
    `Reads from account ${accountId} after you sign in at ${startUrl}`,
  fromPolicy: "From your browser's policy",
  policyOffer:
    "Your browser's policy names where your organization's settings are.",
  iniOffer: (sessionName: string) =>
    `The [sso-session ${sessionName}] section of your config file names where your organization's settings are.`,
  discoveredOffer:
    "Your administrator has assigned you the permission set that provides your organization's settings.",
  permissionSets: (patterns: string) => `Permission set: ${patterns}`,
  setUp: "Set up",
  connectFirst: (sessionName: string) =>
    `Connect the provider ${sessionName} first, then set up.`,
  status: {
    "waiting-for-sign-in":
      "Sign in to the provider to read your organization's settings.",
    "not-assigned":
      "The settings account is not assigned to you, so its settings are not read.",
    "permission-set-ambiguous":
      "More than one of your permission sets in the settings account matches, so its settings are not read.",
    unreadable: "Could not read your organization's settings.",
    "no-document": "Your organization has not published settings.",
    "document-invalid":
      "Your organization's settings are not in a valid format. Nothing was applied.",
    "document-newer":
      "To use your organization's settings, update this extension to a newer version.",
    "awaiting-review":
      "Your organization's settings are waiting for your review.",
    applied: "Applied.",
  },
  checkedAt: (time: string) => `Last checked ${time}`,
  refresh: "Check again",
  forget: "Stop using",
  forgetHelp: "The provider and the values already applied stay.",
  reviewIntro:
    'You cannot change "Fixed" values while they are applied; you can change "Recommended" ones later.',
  apply: "Apply",
  notConnected:
    "Some providers from your organization are not connected. Connect them from the provider list in the settings.",
  fixed: "Fixed",
  recommended: "Recommended",
  settingsHeading: "Settings",
  tagRulesHeading: "Tag rules",
  providersHeading: "Providers",
  scriptHeading: "Script",
  scriptOffered:
    "Your organization offers this script. It runs only after you adopt it in the script editor.",
  scriptAdopted: "Your script is the one your organization offers.",
  openScript: "Open in the script editor",
  skipped: (count: number) =>
    `${count} items were over the limit and were not added.`,
  administered: "Set by your administrator",
  fromOrganization: "From your organization",
  popupReview: "Organization settings are waiting for your review",
  popupDiscovered: "Your organization provides settings for this extension",
  setup: {
    title: "Set up your organization",
    intro:
      "This lets the extension read the settings your organization distributes. Nothing changes until you approve.",
    startUrl: "Start URL",
    region: "Region",
    account: "Settings account",
    role: "Permission set",
    bucket: "Bucket",
    adding: "A provider for this start URL will be added.",
    existing: "A provider for this start URL already exists and will be used.",
    approve: "Approve and sign in",
    cancel: "Cancel",
    invalid: "This setup link is not valid.",
    newer: "To use this setup link, update this extension to a newer version.",
    permissionDenied: "The permission was declined. Nothing was added.",
    full: "The provider list is full. Remove a provider and open the setup link again.",
    disabled:
      "The provider for this start URL is turned off. Turn it on from the settings page and open the setup link again.",
    failed: "The provider could not be added.",
    signingIn: "Sign in in the window that opened.",
    signInAgain: "Sign in again",
    reading: "Reading your organization's settings…",
    applied:
      "Your organization's settings were applied. You can close this tab.",
    openSettings: "Open the settings",
    portalIntro:
      "This adds the portal below to the extension. Nothing changes until you approve.",
    portalAdding:
      "The portal will be added. You sign in to it after you approve.",
    portalExisting:
      "The portal is already added and will be used. You sign in to it after you approve.",
    portalAdded: "The portal was added. Sign in in the window that opened.",
    portalConnected: "Connected to the portal.",
  },
  check: {
    title: "Check the link",
    intro:
      "Checks whether this link lets you read the settings. Nothing is saved or applied.",
    portalOnly: "This link only adds the portal, so there is nothing to check.",
    needsPortal:
      "Add the portal and sign in to it first. Nothing is checked until then.",
    addPortal: "Add the portal",
    button: "Check",
    checking: "Checking…",
    notSignedIn: "Sign in to the portal first, then check again.",
    assignmentsUnreadable:
      "Could not read the permission sets assigned to you. Check again.",
    refused:
      "The connected provider does not match this link's portal, so nothing was read.",
    failed: "The check could not be completed.",
    patternsHeading: "Permission sets in the link",
    notAssigned: "Not assigned to you, so not checked.",
    ambiguousPattern:
      "More than one permission set matches this pattern. A member who holds the same ones is stopped here.",
    readsHeading: "Permission sets checked",
    readable: "Can be read.",
    truncated: (max: number) =>
      `Only the first ${max} permission sets were checked.`,
    selectedUsed: (roleName: string) => `You would use ${roleName}.`,
    selectedNone: "None of the permission sets in the link is assigned to you.",
    selectedAmbiguous:
      "More than one of your permission sets matches, so you would be stopped here.",
    success: "This link can read the settings.",
    warning: "Some permission sets cannot read the settings. See below.",
    closing:
      "This check cannot tell whether each member is assigned one of these permission sets.",
  },
};

export type OrganizationCopy = typeof organizationCopyEn;
