export const providersCopyEn = {
  select: "Provider to act on",
  selectHelp: "The provider that Connect, Fetch and Disconnect apply to.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Local service",
    project: "AWS projects (Builder ID)",
  },
  projectProviderName: "AWS projects",
  sourceKindNames: {
    "identity-center": "Identity Center API (accounts and roles)",
    s3: "S3 object",
    loopback: "Local service",
    project: "Project list",
  },
  authStateNames: {
    connected: "Connected",
    unreachable: "Cannot reach AWS",
    expired: "Expired",
    "not-connected": "Not connected",
  },
  providersIntro: "The providers your configuration is fetched from.",
  providersHelp: "Each enabled provider is passed to the script as a source.",
  providersEmpty: "No providers configured yet.",
  providersUnreadable:
    "The provider list could not be read. Nothing has been deleted.",
  providersNone: "No provider is configured.",
  providerAdd: "Add provider",
  providerRemove: "Remove",
  providerRemoveTitle: "Remove provider",
  providerRemoveConfirm: (name: string) =>
    `Remove the provider "${name}"? Its sign-in and fetched data are removed too.`,
  providerRemoveSession: (session: string) =>
    `Its [sso-session ${session}] section in the config file is removed too.`,
  rowDetails: "Details",
  rowEnable: "Turn on",
  rowRunning: "In progress",
  rowSignIn: "Sign in",
  listStatusScope: "Provider list:",
  refreshAll: "Refresh all",
  refreshRunning: "Refreshing…",
  refreshSkipped: "Skipped: disabled.",
  refreshNone: "No provider is enabled. Turn one on first.",
  refreshSummary: (result: {
    ok: number;
    failed: number;
    skipped: number;
  }): string => {
    const attempted = result.ok + result.failed;
    const parts = [
      `Refreshed ${result.ok} of ${attempted} enabled provider${attempted === 1 ? "" : "s"}.`,
    ];
    if (result.failed > 0)
      parts.push(`${result.failed} failed. Each row shows why.`);
    if (result.skipped > 0)
      parts.push(
        `${result.skipped} disabled provider${result.skipped === 1 ? " was" : "s were"} skipped.`,
      );
    return parts.join(" ");
  },
  detailsEdit: "Edit settings",
  detailsClose: "Close",
  discardTitle: "Discard changes",
  discardMessage:
    "You have unsaved changes. Discard them and go back to the details?",
  discardKeep: "Keep editing",
  discardConfirm: "Discard changes",
  providerListFull: (limit: number) =>
    `There can be at most ${limit} providers. Remove a provider first.`,
  columnName: "Name",
  columnKind: "Kind",
  columnTarget: "Target",
  portal: "Portal",
  columnAuth: "Auth",
  columnSources: "Data sources",
  providerSources: "Data sources",
  providerSourcesHelp:
    "Choose what to read; each one you choose reaches the script as a source.",
  providerSourcesRequired: "Choose at least one data source.",
  providerSourcesNone: "None",
  providerTags: "Tags",
  editorAddTitle: "Add a provider",
  detailsTitle: "Provider details",
  detailsSettingsTitle: "Settings",
  providerName: "Name",
  providerNameHelp: "The name shown in the list.",
  providerNameFromSession:
    "The name of the [sso-session]. Change it in the config file.",
  saveAndConnect: "Save and connect",
  s3ListAfterConnect:
    "After you connect, you can choose the account and the permission set from a list.",
  providerKind: "Kind",
  projectKindHelp:
    "Reads the AWS projects (Builder ID) this browser is signed in to.",
  providerEnabled: "Enabled",
  providerEnabledHelp: "While off, it is not fetched or passed to the script.",
  cancel: "Cancel",
  stateDisabled: "Disabled",
  stateSignedOut: "Not signed in",
  stateNotFetched: "Not fetched yet",
  uri: "S3 URL (s3://bucket/key)",
  uriHelp:
    "Enter s3://<bucket>/<key> (https://<bucket>.s3.<region>.amazonaws.com/<key> also works).",
  s3Region: "Bucket region",
  s3RegionHelp: "The bucket's region. It defaults to sso_region.",
  s3RegionDefaultChoice: (region: string) => `Default (${region})`,
  s3RegionOther: "Enter a region",
  s3RegionTyped: "Region",
  bucketRegionElsewhere: (region: string) =>
    `The bucket is in ${region}. Correct the region and save again.`,
  bucketRegionUnverified:
    "The bucket's region could not be confirmed. Check the bucket name and region, then save again.",
  startUrl: "IAM Identity Center start URL",
  oidcRegion: "OIDC region",
  accountId: "AWS account ID (12 digits)",
  accountIdHelp: "The account that owns the role reading the object.",
  roleNameNote: "The permission set that reads the object.",
  roleName: "Permission set",
  accountChoice: "AWS account",
  accountChoicePlaceholder: "Choose an account",
  accountChoiceOther: "Enter an account ID",
  s3UrlPerRole: "Use a separate S3 URL for each permission set",
  s3UrlPerRoleNote:
    "The first row that matches an assigned permission set is used.",
  s3UrlRowAdd: "Add a permission set",
  s3UrlsDiffer: "All S3 URLs must use the same bucket and region.",
  roleChoice: "Assigned permission sets",
  roleChoicePlaceholder: "Choose to fill in the field below",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Connects to ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] in the config file. Connects to ${startUrl} (${region}). Change it there.`,
  identityCenterSessionHelp:
    "Choose the [sso-session] in the config file for an IAM Identity Center not added yet.",
  identityCenterMethod: "Connection method",
  identityCenterMethodHelp:
    "Portal session is the default; OIDC is for when the portal API does not work.",
  identityCenterMethodPortal: "Portal session (default)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "Only OIDC works with this start URL. To use the portal session, set sso_start_url to the app.aws form.",
  portalAwaitingSignIn:
    "The AWS access portal opened in a new window. After you sign in, the window closes and the action continues.",
  portalSessionRemaining: "Portal session remaining",
  portalBroken:
    "The AWS access portal API returned an unexpected response. You can switch to OIDC temporarily.",
  portalSwitchToOidc: "Switch to OIDC temporarily",
  portalSwitchedToOidc:
    'Switched to OIDC. Sign in with Connect. To go back to the portal session, change "Connection method" in "Edit settings".',
  identityCenterNoSession:
    "No sso-session is left to add. Add an [sso-session …] section to the config file and activate it first.",
  portalTabNotice: (startUrl: string) =>
    `You can add the IAM Identity Center portal that is open in a tab (${startUrl}).`,
  portalTabAdd: "Add",
  portalTabDismiss: "Don't add",
  portalTabStop: "Don't show again",
  detectOpenPortalsLabel: "Detect open IAM Identity Center portals",
  detectOpenPortalsHelp:
    "Offers to add an IAM Identity Center portal that is open in a tab but not configured yet.",
  providerCacheMaxAgeLabel: "Minutes before the list is fetched again",
  providerCacheManual: "Manual only",
  providerCacheMaxAgeHelp:
    "When the popup or this page opens, a provider fetched longer ago than this is fetched again.",
  portalTabDialogTitle: "Add the portal",
  portalTabDialogMessage: (startUrl: string) =>
    `Add this IAM Identity Center portal as a provider and connect to it? ${startUrl}`,
  providersRefreshed: (updated: string) =>
    `Updated ${updated} provider(s) from the config file.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} provider(s) use an sso-session that is no longer in the config file. Nothing was deleted. Add the session back or remove the provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} provider(s) no longer have an [sso-session] in the config file. They are kept, and saving one adds it back.`,
  roleNameHelp:
    "It can contain *, and you can list several separated by commas.",
  signedInAs: "Signed in as",
  keyVariables: "Variables for the S3 key",
  keyVariablesHelp:
    "Use these in the S3 key, for example users/{sso_user_name}/roles.ini.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Its provider does not read S3 until this is fixed.`,
  iniS3ProblemNames: {
    "key-unknown": "It has an sws_s3_ key the extension does not know.",
    "url-invalid": "sws_s3_url is not an S3 URL (s3://bucket/key).",
    "url-count-differs":
      "sws_s3_url must have one URL, or one for each permission set in sws_s3_role_name.",
    "urls-differ":
      "The URLs in sws_s3_url must use the same bucket and region.",
    "region-invalid": "The S3 region is not one the extension can read from.",
    "profile-retired":
      "sws_s3_profile is no longer read. Use sws_s3_account_id and sws_s3_role_name instead.",
    "pattern-incomplete":
      "sws_s3_account_id and sws_s3_role_name must be set together.",
    "pattern-invalid":
      "sws_s3_account_id is not a 12-digit account ID, or sws_s3_role_name is not a comma-separated list of up to 8 permission set names that may contain *.",
  },
  fetchResolved: (roleName: string, pattern: string) =>
    `${roleName} (matched ${pattern})`,
  fetchNoMatch: (patterns: string, candidates: string) =>
    `No assigned permission set matches ${patterns}. Assigned: ${candidates}. The S3 object is not fetched.`,
  fetchAmbiguous: (pattern: string, candidates: string) =>
    `${pattern} matches more than one permission set: ${candidates}. The S3 object is not fetched.`,
  fetchNoneAssigned: "none",
  fetchNotSet:
    "Not set. Edit the provider and set the account and permission set. The S3 object is not fetched until then.",
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url has ${token}, which is not one of the variables {sso_user_name}, {sso_email} and {sso_attr:<key>}.`,
  iniSourcesProblem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} sws_sources is not used until this is fixed.`,
  iniSourcesProblemNames: {
    "sources-empty": "sws_sources is empty.",
    "sources-s3-without-url": "sws_sources has s3, but there is no sws_s3_url.",
  },
  iniSourcesUnknown: (token: string) =>
    `sws_sources has ${token}, which is not identity-center or s3.`,
  iniTagsInvalid: (session: string, token: string) =>
    `[sso-session ${session}]: sws_tags has ${token}, which is not a tag (lowercase letters, digits, '.', '_' and '-', up to 32 characters). It is ignored.`,
  iniTagsOverflow: (session: string, max: number) =>
    `[sso-session ${session}]: sws_tags has more than ${max} tags. The rest are ignored.`,
  iniS3Declared: (session: string) =>
    `Set by [sso-session ${session}] in the config file. Change it there.`,
  iniWriteBack: (session: string) =>
    `Linked to [sso-session ${session}] in the config file. Saving also updates it there.`,
  iniWriteBackRefused: (session: string) =>
    `This change cannot be written to [sso-session ${session}] in the config file, so nothing was saved.`,
  iniWriteBackFailed: (session: string) =>
    `The change was saved, but [sso-session ${session}] in the config file could not be updated.`,
  iniSessionNameTaken: (name: string) =>
    `The config file already has [sso-session ${name}]. Choose another name.`,
  iniSessionNameUnusable:
    "This name cannot be used for an [sso-session] in the config file. Do not use ], # or ;.",
  iniNoticeOtherIdentityCenter: (session: string) =>
    `The config file has [sso-session ${session}] for a different IAM Identity Center, so it is not linked to this provider.`,
  iniNoticeNameDiffers: (session: string) =>
    `[sso-session ${session}] in the config file is for this IAM Identity Center, but it is not used because its name is different.`,
  pendingState: "Waiting to connect",
  pendingFromManual: (session: string) =>
    `From [sso-session ${session}] in the config file.`,
  pendingHelp: "Connect asks for access, then signs in.",
  iniSettingsWriteBackRefused: (section: string) =>
    `This change cannot be written to [${section}] in the config file, so nothing was saved.`,
  iniSettingsWriteBackFailed: (section: string) =>
    `The change was saved, but [${section}] in the config file could not be updated.`,
  iniSettingsUpdated: (count: number) =>
    `Updated ${count} tag rule(s) or setting(s) from the config file.`,
  iniTagRulesFull: (count: number, max: number) =>
    `${count} tag rule(s) in the config file were not added because there are already ${max} rules.`,
  iniSettingsProblem: (where: string) =>
    `${where} in the config file is not used because this name or value is not recognized.`,
  configFileFilled: (count: number) =>
    `Added ${count} provider(s), tag rule(s) or setting(s) to the config file.`,
  configFileSyncedMark: "Synced",
  configFilePasteKept: (count: number) =>
    `Kept ${count} synced section(s) at the end.`,
  configFilePasteUndo: "Undo",
  sessionRemaining: "Session remaining",
  lastFetch: "Last Fetch",
  lastFetchNever: "Never fetched.",
  lastFetchOk: (when: string) => `Succeeded ${when}.`,
  lastFetchFailed: (when: string, code: string) => `Failed ${when} (${code}).`,
  lastFetchFailedBecause: (when: string, reason: string, code: string) =>
    `Failed ${when}: ${reason} (${code}).`,
  fetchFailureReasons: {
    STATUS_REJECTED:
      "the server answered with an error status; for S3, check that an object exists at that bucket and key",
    ACCESS_DENIED:
      "access was denied; check that the role has the s3:GetObject permission. Without s3:ListBucket, S3 also answers this way for a missing object",
    CONTENT_TYPE_REJECTED:
      "the Content-Type is not one that is read as text (for example text/plain)",
    CONTENT_LENGTH_REJECTED:
      "the body is too large, compressed, or its size does not match Content-Length",
    UTF8_REJECTED: "the body is not UTF-8 text",
  },
  lastFetchLastSuccess: (when: string) => `Last succeeded ${when}.`,
  loopback: "Local service URL",
  loopbackHelp: "For example http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace settings",
  sectionProvider: "Providers",
  providerSettingsTitle: "Provider settings",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Config file",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Set up with AI",
  sectionEffective: "Effective configuration",
  sectionTags: "Tags",
  tagsIntro:
    "For each tag, set the color, the sort weight and how its profiles are listed.",
  tagPreferColorLabel: "Let tag colors override a profile's own color",
  tagPreferColorHelp:
    "When on, a rule's color wins over a profile's own color.",
  tagsDetail:
    'The highest matching rule sets a profile\'s color and sort weight. Profiles with a "List only when searching" tag appear only when you search or pick the tag.',
  tagRulesTitle: "Rules",
  tagRulesEmpty: "No rules yet.",
  tagRuleTag: "Tag",
  tagRuleActions: "Actions",
  tagRuleListed: "Listing",
  tagListingNames: {
    always: "Always list",
    search: "List only when searching",
  },
  tagRuleColor: "Color",
  tagRuleNoColor: "No color",
  tagRuleColorCode: "Color code",
  tagRuleColorInvalid: "Enter a color code such as #1a73e8.",
  tagRulePriority: "Sort weight",
  tagRulePriorityHelp:
    "Written to the config file as sws_priority. Leave empty for no weight.",
  tagRulePriorityNone: "None",
  tagMatch: "Attach when",
  tagMatchNone: "Not automatically",
  tagMatchProvider: "Attached from the Provider name",
  tagFromProvider: (names: string) =>
    `Attached from the name of the Provider “${names}”.`,
  tagMatchHint:
    "Roles that meet the condition get the tag automatically. Example: Account(`*prod*`) && Role(`*Admin*`). * is any text, && is and, || is or, ! is not.",
  tagMatchCount: (count: number) => `Matching roles: ${count}`,
  tagMatchProblems: {
    syntax: (position: number) =>
      `Check near character ${position}. Example: Account(\`*prod*\`)`,
    function: (position: number) =>
      `The name at character ${position} is not available. Use Account or Role.`,
    limit: () =>
      "The condition is too long, or its parentheses are nested too deeply.",
  },
  tagRuleControlFor: (control: string, tag: string) => `${control} for ${tag}`,
  tagRulePriorityInvalid: (limit: number) =>
    `Enter a whole number from -${limit} to ${limit}.`,
  tagRuleMoveUpFor: (tag: string) => `Move the ${tag} rule up`,
  tagRuleMoveDownFor: (tag: string) => `Move the ${tag} rule down`,
  tagRuleDelete: "Delete",
  tagRuleDeleteFor: (tag: string) => `Delete the ${tag} rule`,
  tagRuleReorderFor: (tag: string) => `Reorder the ${tag} rule`,
  tagRuleMovedTo: (tag: string, position: number) =>
    `Moved ${tag} to position ${position}.`,
  tagAddLabel: "Tag name",
  tagAddHelp:
    "Lowercase letters, digits, '.', '_' and '-', up to 32 characters.",
  tagAddButton: "Add rule",
  tagAddInvalid:
    "A tag name is lowercase letters, digits, '.', '_' and '-', up to 32 characters.",
  tagAddDuplicate: (tag: string) => `There is already a rule for ${tag}.`,
  tagAddFull: (limit: number) => `There can be at most ${limit} rules.`,
  tagProfileCount: "Profiles",
  tagProfileCountHelp:
    "How many profiles in the effective configuration have this tag.",
  tagAddRuleFor: (tag: string) => `Add a rule for ${tag}`,
  optionsMenu: "Settings sections",
  optionsVersion: (version: string) => `Version ${version}`,
  optionsProposalMark: "Proposal pending",
  sectionAppearance: "General",
  appearanceTitle: "Display",
  sectionSession: "Sessions",
  sectionDiagnostics: "Diagnostics",
  sessionDetailsIntro: "Opens the list of open sessions in a separate window.",
  sessionDetailsOpen: "Open",
  sectionConsole: "AWS Console",
  stateReportTitle: "Share this extension's state",
  stateReportIntro:
    "When you report a problem, share this text. Profile, account, role and user names are replaced with placeholders such as profile-1, and the same name always gets the same placeholder. It contains no credentials or tokens.",
  stateReportNames: "Include real names",
  stateReportNamesHint:
    "Profile names, account IDs, role names, and the names or email addresses of users are included. Do not post it in a public place.",
  stateReportCopy: "Copy",
  stateReportRefresh: "Refresh",
  stateReportSave: "Save to a file",
  stateReportProblem: "Report a problem",
  stateReportSaved: (name: string) => `Saved to your downloads as ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Saved to your downloads as ${name}. The name is on your clipboard.`,
  stateReportCopied: "Copied.",
  stateReportCopyFailed:
    "Could not write to the clipboard. Copy the text from the box below.",
  stateReportFailed: "Could not read the state.",
  themeLabel: "Appearance",
  themeNames: {
    system: "Match the browser",
    light: "Light",
    dark: "Dark",
  },
  localeLabel: "Language",
  localeSystem: "Match the browser",
  lifecycleAutomationLabel: "Session automation",
  lifecycleAutomationHelp:
    "Lets the extension sign out, resume expired sessions and act on sessions in the list.",
  helpButtonLabel: (name: string) => `About "${name}"`,
  featureHelp: {
    sameAccountRole:
      "Picking another role in the same account asks whether to open it alongside the current session or replace it.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Roles in other accounts open as separate sessions, so you can keep several open. While "${tabGroupingName}" is on, each account gets its own tab group.`,
    tagFilter:
      "Press tags at the bottom of the popup's left column to list only the profiles that have all of them.",
  },
  consoleEnhancementNames: {
    headerTint: "Tint the header with the profile's color",
    quietSignOut: "Keep the tab you are viewing when you sign out",
    japaneseMenuFit: "Fit the account menu in Japanese",
    tabGrouping: "Group Console tabs by account",
    sessionChooserNames: "Show profile names on AWS's session chooser",
    askBeforeSoleSession:
      "Show the session chooser for links without an account, even with only one session",
    signedOutDialogGuard:
      "Don't move to another session when the expired-session dialog is dismissed",
    resumePrompt: "Show a resume button on expired pages",
  },
  consoleEnhancementHelp: {
    headerTint: "Colors the Console header with the profile's color.",
    quietSignOut:
      "Opens AWS's session chooser in a background tab after sign-out, so your page stays open.",
    japaneseMenuFit:
      "Widens AWS's account menu to fit its content in Japanese.",
    tabGrouping:
      "Groups Console tabs by account; groups you made yourself are left alone.",
    sessionChooserNames:
      "Adds the profile name to each card on AWS's session chooser.",
    askBeforeSoleSession:
      "When a Console link has no account and only one session is open, AWS's session chooser is shown instead of entering that session.",
    signedOutDialogGuard:
      "Clicking outside the expired-session dialog or pressing Esc no longer moves you to another session.",
    resumePrompt:
      "An expired page shows a button to resume the role; nothing happens until you press it.",
  },
  sameAccountSwitchingLabel: "Switch from an open session in the same account",
  sameAccountSwitchingHelp:
    "Without an open source_profile session, switches from the one open session in the same account.",
  sameAccountEntryLegend: "When you pick another role in the same account",
  sameAccountEntryNames: {
    ask: "Ask each time",
    add: "Add a session (as before)",
    replace: "Replace the session",
  },
  sameAccountEntryHelps: {
    add: "Opens each role as its own session.",
    replace: "Closes the current session, switches, and reopens your page.",
  },
  spanMinutes: (minutes: number) => `${minutes}m`,
  spanHoursMinutes: (hours: number, minutes: number) => `${hours}h ${minutes}m`,
  spanDays: (days: number) => (days === 1 ? "1 day" : `${days} days`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};

export type ProvidersCopy = typeof providersCopyEn;
