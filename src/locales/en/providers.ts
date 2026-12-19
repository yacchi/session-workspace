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
  sourceKindHelp: {
    "identity-center":
      "Reads the accounts and roles assigned to you in this IAM Identity Center. It has no settings.",
    s3: "Reads one configuration object from S3. Enter its S3 URL below.",
  },
  authStateNames: {
    connected: "Connected",
    unreachable: "Cannot reach AWS",
    expired: "Expired",
    "not-connected": "Not connected",
  },
  providersIntro:
    "Providers fetch the configuration for the script. Each enabled provider is passed to the script as a source. The config file is not a provider and has its own menu entry.",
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
  refreshAllHelp:
    "Fetches from every enabled provider and runs the script again. Each row shows its own result.",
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
  providerTooLarge:
    "The provider list is too large to sync. Shorten the names, S3 keys or start URLs, or remove a provider.",
  columnName: "Name",
  columnKind: "Kind",
  columnTarget: "Target",
  portal: "Portal",
  columnAuth: "Auth",
  columnSources: "Data sources",
  providerSources: "Data sources",
  providerSourcesHelp:
    "What to fetch from this connection. If you choose both, the script receives two sources from this provider.",
  providerSourcesRequired: "Choose at least one data source.",
  providerSourcesNone: "None",
  providerTags: "Tags",
  editorAddTitle: "Add a provider",
  detailsTitle: "Provider details",
  detailsSettingsTitle: "Settings",
  providerName: "Name",
  providerNameHelp:
    "The name shown in the list. Renaming keeps the sign-in and the fetched data.",
  providerNameFromSession:
    "The name of the sso-session in the config file. To rename it, edit the config file.",
  saveAndConnect: "Save and connect",
  s3ListAfterConnect:
    "After you connect, you can choose the account and the permission set from a list.",
  providerKind: "Kind",
  providerKindHelp:
    "S3 signs in with IAM Identity Center. Local service is an HTTP endpoint on 127.0.0.1.",
  projectKindHelp:
    'Reads the AWS projects (Builder ID) this browser is signed in to. No token is stored. A browser can have only one, and it is always named "AWS projects". It fetches once when you save it.',
  providerEnabled: "Enabled",
  providerEnabledHelp:
    "A disabled provider keeps its settings, but it is not fetched and is not passed to the script.",
  cancel: "Cancel",
  stateDisabled: "Disabled",
  stateSignedOut: "Not signed in",
  stateNotFetched: "Not fetched yet",
  uri: "S3 URL (s3://bucket/key)",
  uriHelp:
    "The configuration object, as s3://<bucket>/<key> or https://<bucket>.s3.<region>.amazonaws.com/<key>. Saving asks for access to that bucket's regional host only.",
  s3Region: "Bucket region",
  s3RegionHelp:
    "The region the bucket is in. It defaults to the sso-session's sso_region. With an https://<bucket>.s3.<region>.amazonaws.com/<key> URL, the region in the URL is used.",
  s3RegionDefaultChoice: (region: string) => `Default (${region})`,
  s3RegionOther: "Enter a region",
  s3RegionTyped: "Region",
  bucketRegionElsewhere: (region: string) =>
    `The bucket is in ${region}. Correct the region and save again.`,
  bucketRegionUnverified:
    "The bucket's region could not be confirmed. Check the bucket name and region, then save again.",
  startUrl: "IAM Identity Center start URL",
  startUrlHelp: "For example https://example.awsapps.com/start",
  oidcRegion: "OIDC region",
  oidcRegionHelp:
    "Region of the IAM Identity Center instance, for example ap-northeast-1.",
  accountId: "AWS account ID (12 digits)",
  accountIdHelp: "The account that owns the role reading the object.",
  roleName: "Permission set",
  accountChoice: "AWS account",
  accountChoicePlaceholder: "Choose an account",
  accountChoiceOther: "Enter an account ID",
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
    "Choose from the [sso-session …] sections in the config file. Sessions whose IAM Identity Center is already added are not listed.",
  identityCenterMethod: "Connection method",
  identityCenterMethodHelp:
    "Portal session uses your browser's AWS access portal sign-in; the extension stores no token. OIDC also uses your browser's IAM Identity Center sign-in and stores only the client registration and a one-hour access token, with no refresh token. After the token expires, your next action opens the approval window again, and it closes by itself while you are still signed in. If the portal API stops working, you can switch to OIDC temporarily.",
  identityCenterMethodPortal: "Portal session (default)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "This start URL is in the awsapps.com form, so only OIDC is available. To use the portal session, change sso_start_url in the config file to the app.aws form (https://ssoins-….portal.<region>.app.aws). You can find that URL in sso_start_url in ~/.aws/config or in the IAM Identity Center console settings.",
  identityCenterPortalUnavailable:
    "The portal session needs a start URL in the app.aws form (https://ssoins-….portal.<region>.app.aws).",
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
    "When a tab shows an IAM Identity Center portal that is not configured yet, offer to add it here, on the toolbar icon and in the popup.",
  providerCacheMaxAgeLabel: "Minutes before the list is fetched again",
  providerCacheManual: "Manual only",
  providerCacheMaxAgeHelp:
    "When the popup or the options page opens, a provider last fetched longer ago than this is fetched again. Right after a sign-in or a connect, and on a manual refresh, providers are always fetched.",
  portalTabDialogTitle: "Add the portal",
  portalTabDialogMessage: (startUrl: string) =>
    `Adds an [sso-session …] section with sso_start_url = ${startUrl} to the config file, then continues to adding the provider.`,
  portalTabSessionName: "sso-session name",
  portalTabAddFailed: (name: string) =>
    `[sso-session ${name}] could not be added to the config file.`,
  providersRefreshed: (updated: string) =>
    `Updated ${updated} provider(s) from the config file.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} provider(s) use an sso-session that is no longer in the config file. Nothing was deleted. Add the session back or remove the provider.`,
  providersUnlinked: (unlinked: string) =>
    `${unlinked} provider(s) no longer have an [sso-session] in the config file. They are kept, and saving one adds it back.`,
  roleNameHelp:
    "Name of the IAM Identity Center permission set that reads the object. It can contain *, and you can list several separated by commas. The first pattern that matches exactly one assigned permission set is used.",
  signedInAs: "Signed in as",
  keyVariables: "Variables for the S3 key",
  keyVariablesHelp:
    "Use these in the key of the S3 URL, for example users/{sso_user_name}/roles.ini. Each fetch fills them in with the signed-in user's values.",
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Its provider does not read S3 until this is fixed.`,
  iniS3ProblemNames: {
    "key-unknown": "It has an sws_s3_ key the extension does not know.",
    "url-invalid": "sws_s3_url is not an S3 URL (s3://bucket/key).",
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
  pendingHelp:
    "Connect asks for access to its IAM Identity Center and S3 bucket, then signs in. Nothing is saved or fetched until you allow it.",
  pendingHelpIdentityCenter:
    "Connect asks for access to its IAM Identity Center, then signs in. Nothing is saved or fetched until you allow it.",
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
  lastFetchLocal: "Recorded in this browser only. Not synced.",
  loopback: "Local service URL",
  loopbackHelp: "For example http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace settings",
  optionsIntro:
    "Manage providers, the config file and the diagnostics log here. The popup shows only connection state and actions.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Config file",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Set up with AI",
  sectionEffective: "Effective configuration",
  sectionTags: "Tags",
  tagsIntro:
    "Rules apply from the top. Among the rules that match a profile's tags, the highest one sets its color and sort weight. A profile's own color and sws_priority override every rule; for colors, the setting below can let the rules win.",
  tagPreferColorLabel: "Let tag colors override a profile's own color",
  tagPreferColorHelp:
    "When on, a profile that matches a rule with a color takes the rule's color even when it has its own color. Use it when every profile has a color, as configurations brought over from AESR do. Sort weights are not affected.",
  tagsDetail:
    'Profiles with a tag set to "List only when searching" stay off the popup list until you search or pick the tag in the popup. Colors show in the popup list and in the AWS Console header. Sort weights apply only when the popup is sorted by sws_priority.',
  tagRulesTitle: "Rules",
  tagRulesEmpty:
    "No rules yet. Pick a tag from the list below, or type a tag name to add one.",
  tagRuleListed: "Listing",
  tagListingNames: {
    always: "Always list",
    search: "List only when searching",
  },
  tagRuleListedSearchHint:
    "Profiles with this tag stay off the popup list until you search, or pick the tag in the popup.",
  tagRuleColor: "Color",
  tagRuleNoColor: "No color",
  tagRuleColorCode: "Color code",
  tagRuleColorInvalid: "Enter a color code such as #1a73e8.",
  tagRulePriority: "Sort weight (sws_priority)",
  tagRulePriorityHelp: "Leave empty for no weight.",
  tagRulePriorityInvalid: (limit: number) =>
    `Enter a whole number from -${limit} to ${limit}.`,
  tagRuleMoveUp: "Up",
  tagRuleMoveUpFor: (tag: string) => `Move the ${tag} rule up`,
  tagRuleMoveDown: "Down",
  tagRuleMoveDownFor: (tag: string) => `Move the ${tag} rule down`,
  tagRuleDelete: "Delete",
  tagRuleDeleteFor: (tag: string) => `Delete the ${tag} rule`,
  tagAddLabel: "Tag name",
  tagAddHelp:
    "Lowercase letters, digits, '.', '_' and '-', up to 32 characters. A new rule starts as \"Always list\".",
  tagAddButton: "Add rule",
  tagAddInvalid:
    "A tag name is lowercase letters, digits, '.', '_' and '-', up to 32 characters.",
  tagAddDuplicate: (tag: string) => `There is already a rule for ${tag}.`,
  tagAddFull: (limit: number) => `There can be at most ${limit} rules.`,
  tagsInConfigTitle: "Tags in the configuration",
  tagsInConfigHelp:
    "Tags on the profiles in the effective configuration, with how many profiles have each. You can add a rule for any tag.",
  tagsInConfigEmpty:
    "No tags in the configuration yet. Write them in a profile's sws_tags and they appear here.",
  tagCount: (count: number) => `${count} profiles`,
  tagHasRule: "Has a rule",
  tagAddRuleFor: (tag: string) => `Add a rule for ${tag}`,
  optionsMenu: "Settings sections",
  optionsVersion: (version: string) => `Version ${version}`,
  optionsProposalMark: "Proposal pending",
  sectionAppearance: "General",
  appearanceTitle: "Display",
  appearanceIntro: "How this settings page and the popup look.",
  sectionSession: "Sessions",
  sessionIntro: "How sessions are created and kept when you switch roles.",
  sectionConsole: "AWS Console",
  stateReportTitle: "Share this extension's state",
  stateReportIntro:
    "Paste this when you report a problem. It includes profile names, account IDs and role names as they are. It does not include credentials or tokens.",
  stateReportCopy: "Copy",
  stateReportRefresh: "Refresh",
  stateReportSave: "Save to a file",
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
    "Continues a switched role's session automatically and renews it before it expires. When off, sessions are renewed and continued only when you ask.",
  detailsSummary: "Details",
  helpButtonLabel: (name: string) => `About "${name}"`,
  featureHelp: {
    sameAccountRole:
      "Pick another role in the same account in the popup, and you are asked whether to open it alongside the current session or to close the current session and go there. Opened alongside, both sessions stay open side by side.",
    resume:
      "When a session expires, the page shows a button to resume the role. Nothing happens until you press it. Pressing it resumes the role and opens the same page again.",
    sessionsSideBySide: (tabGroupingName: string) =>
      `Switching to a role in another account opens a new session, so production and development can stay open at the same time. The AWS Console header shows each profile's color. While "${tabGroupingName}" is on, each account's tabs stay in a tab group of their own.`,
    tagFilter:
      "Tags that have a rule appear at the bottom of the popup's left column. Press tags to list only the profiles that have all of them, and press a tag again to take it out. Your selection stays on this device.",
  },
  consoleEnhancementsLabel: "Changes made to the AWS Console",
  consoleEnhancementsHelp:
    "Changes this extension makes to AWS Console pages. You can turn each one off.",
  consoleEnhancementNames: {
    headerTint: "Tint the header with the profile's color",
    quietSignOut: "Keep the tab you are viewing when you sign out",
    renewalNotice: "Show a notice when a session is renewed in the background",
    japaneseMenuFit: "Fit the account menu in Japanese",
    tabGrouping: "Group Console tabs by account",
    sessionChooserNames: "Show profile names on AWS's session chooser",
    signedOutDialogGuard:
      "Don't move to another session when the expired-session dialog is dismissed",
    resumePrompt: "Show a resume button on expired pages",
  },
  consoleEnhancementHelp: {
    headerTint:
      "If the profile you switch to has a color, the Console header uses it.",
    quietSignOut:
      "AWS opens its session chooser after every sign-out. When on, this happens in a background tab and the page you are on stays open.",
    renewalNotice:
      "Renewing a session changes nothing on the page. When on, the page shows a notice that the session was renewed.",
    japaneseMenuFit:
      "In Japanese, AWS's account menu is wider than its box, so the buttons at its edge can't be reached without scrolling. When on, the menu widens to fit.",
    tabGrouping:
      "Groups Console tabs by account, named after aws_account_name or, if there is none, the AWS account alias. Accounts with neither are not grouped.",
    sessionChooserNames:
      "AWS's session chooser lists sessions by account ID and role. This adds the profile name at the top of each card and changes nothing else.",
    signedOutDialogGuard:
      "When a session expires, AWS shows a dialog. Clicking outside it or pressing Esc moves the tab to another open session without asking. When on, those do nothing. The dialog's sign-in button reloads the same page.",
    resumePrompt:
      'Shows a "Resume this role" button on a page whose session has expired. When off, you can still resume from the popup.',
  },
  consoleEnhancementDetail: {
    renewalNotice: "The notice is there so you remember that sessions expire.",
    tabGrouping: "Tabs in groups you created yourself are not moved.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "Switch from an open session in the same account",
  sameAccountSwitchingHelp:
    "If the source_profile session is not open, but exactly one session in the same account is, the switch is made from that one.",
  sameAccountSwitchingDetail:
    "In ~/.aws/config, a role_arn is reached from its source_profile, and by default the switch is made from there. This setting grants no extra permissions: the request is the same one the Console's Switch Role page sends, and the role's trust policy still decides. Only which of your sessions sends it changes.",
  sameAccountEntryLegend: "When you pick another role in the same account",
  sameAccountEntryHelp:
    "What happens when you pick a role in the same account as the current tab. Picking a role in another account still adds a session, as before.",
  sameAccountEntryNames: {
    ask: "Ask each time",
    add: "Add a session (as before)",
    replace: "Replace the session",
  },
  sameAccountEntryHelps: {
    ask: "Choose between adding and replacing each time. This is the default.",
    add: "AWS's default. Each role opens as its own session, so you have one more session.",
    replace:
      "Closes the current session, switches, and opens the same page in the new session. The number of sessions stays the same.",
  },
  sameAccountEntryDetail: {
    ask: "Replacing closes a session, so it should not happen without asking.",
    replace:
      "The switch still starts from the source session, so roles do not need to trust each other.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes}m`,
  spanHoursMinutes: (hours: number, minutes: number) => `${hours}h ${minutes}m`,
  spanDays: (days: number) => (days === 1 ? "1 day" : `${days} days`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};

export type ProvidersCopy = typeof providersCopyEn;
