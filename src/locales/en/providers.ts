interface IniOmissionNames {
  provider: string;
  session: string;
}

export const providersCopyEn = {
  select: "Provider to act on",
  selectHelp: "The provider that Connect, Fetch and Disconnect apply to.",
  kindNames: {
    s3: "IAM Identity Center",
    loopback: "Native local service",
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
      "Reads the accounts and roles assigned in the IAM Identity Center this connection authorizes through. It has no settings of its own.",
    s3: "Reads one configuration object from S3. The address it reads is set below.",
  },
  authStateNames: {
    connected: "Connected",
    unreachable: "Cannot reach AWS",
    expired: "Expired",
    "not-connected": "Not connected",
  },
  providersIntro:
    "The configured configuration providers. Every enabled provider contributes exactly one source to the script. The manual configuration has its own entry in the menu.",
  providersEmpty: "No providers configured yet.",
  providersUnreadable:
    "The provider list could not be read. Nothing has been deleted.",
  providersNone: "No provider is configured.",
  providerAdd: "Add provider",
  providerRemove: "Remove",
  providerRemoveTitle: "Remove provider",
  providerRemoveConfirm: (name: string) =>
    `Remove the provider "${name}"? Its authorization and its fetched data are removed with it.`,
  rowDetails: "Details",
  rowEnable: "Turn on",
  rowRunning: "In progress",
  rowSignIn: "Sign in",
  listStatusScope: "Provider list:",
  refreshAll: "Refresh all",
  refreshAllHelp:
    "Fetches from every enabled provider and runs the script again. Each provider reports its own outcome in its row.",
  refreshRunning: "Refreshing…",
  refreshSkipped: "Skipped: disabled.",
  refreshNone: "No enabled provider to refresh. Enable one first.",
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
      parts.push(
        `${result.failed} failed — each failure is reported in its own row.`,
      );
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
    "This edit has unsaved changes. Discard them and go back to the details?",
  discardKeep: "Keep editing",
  discardConfirm: "Discard changes",
  providerTooLarge:
    "The provider list would exceed the size that can be synced. Shorten the names, S3 keys or start URLs, or remove a provider.",
  columnName: "Name",
  columnKind: "Kind",
  columnTarget: "Target",
  portal: "Portal",
  columnAuth: "Auth",
  columnSources: "Data sources",
  providerSources: "Data sources",
  providerSourcesHelp:
    "What this connection reads. Each source you enable contributes one entry to the script, so a connection with both contributes two.",
  providerSourcesRequired:
    "Choose at least one data source. A connection that reads nothing fetches nothing.",
  providerSourcesNone: "None",
  editorAddTitle: "Add a provider",
  detailsTitle: "Provider details",
  detailsSettingsTitle: "Settings",
  providerName: "Name",
  providerNameHelp:
    "The name shown in the list. Renaming a provider never costs it its authorization or its fetched data.",
  providerKind: "Kind",
  providerKindHelp:
    "S3 authorizes through IAM Identity Center. A native local service is an HTTP endpoint on 127.0.0.1.",
  projectKindHelp:
    'Reads the AWS projects (Builder ID) this browser is signed in to. It holds no token. A browser has at most one, always named "AWS projects". Saving it fetches once right away.',
  providerEnabled: "Enabled",
  providerEnabledHelp:
    "A disabled provider keeps its definition but is never fetched from and never reaches the script.",
  cancel: "Cancel",
  stateDisabled: "Disabled",
  stateSignedOut: "Not signed in",
  stateNotFetched: "Not fetched yet",
  uri: "S3 URI (s3://bucket/key)",
  uriHelp:
    "The exact configuration object, as s3://<bucket>/<key> or https://<bucket>.s3.<region>.amazonaws.com/<key>. Saving requests permission for the bucket's regional host only.",
  s3Region: "Bucket region",
  s3RegionHelp:
    "The region the bucket is in. It starts as the sso-session's sso_region. When the S3 location is given as https://<bucket>.s3.<region>.amazonaws.com/<key>, the region in that URL is used.",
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
  roleName: "Role name",
  identityCenterSession: "sso-session",
  identityCenterSessionSummary: (startUrl: string, region: string) =>
    `Connects to ${startUrl} (${region}).`,
  identityCenterSessionSummaryNamed: (
    sessionName: string,
    startUrl: string,
    region: string,
  ) =>
    `[sso-session ${sessionName}] of the manual configuration. Connects to ${startUrl} (${region}). Change it there.`,
  identityCenterSessionHelp:
    "Chosen from the [sso-session …] sections of the manual configuration. Sessions whose IAM Identity Center is already added are not listed.",
  identityCenterMethod: "Connection method",
  identityCenterMethodHelp:
    "The portal session borrows the AWS access portal session your browser already has; the extension holds no token. OIDC also borrows the browser's IAM Identity Center sign-in. It keeps only the client registration and a one-hour access token, and no refresh token. When the token has lapsed, your next action opens the approval window again, which closes by itself while that sign-in lasts. When the portal's API stops working, you can switch to OIDC temporarily.",
  identityCenterMethodPortal: "Portal session (default)",
  identityCenterMethodOidc: "OIDC",
  identityCenterPortalNeedsAppAws:
    "This start URL has the awsapps.com form, so only OIDC is available. To use the portal session, set the manually configured sso_start_url to the app.aws form (https://ssoins-….portal.<region>.app.aws). You can confirm that URL in sso_start_url in ~/.aws/config or in the IAM Identity Center console settings.",
  identityCenterPortalUnavailable:
    "The portal session works with a start URL of the app.aws form (https://ssoins-….portal.<region>.app.aws).",
  portalAwaitingSignIn:
    "Opened the AWS access portal in a separate window. Once you sign in, the window closes by itself and the operation continues.",
  portalSessionRemaining: "Portal session remaining",
  portalBroken:
    "The AWS access portal API returned a response other than expected. It may have stopped working after a change on the AWS side. You can switch to the OIDC method temporarily.",
  portalSwitchToOidc: "Switch to OIDC temporarily",
  portalSwitchedToOidc:
    'Switched to the OIDC method. Sign in with Connect. To return to the portal session, choose "Connection method" again in the detail editing.',
  identityCenterNoSession:
    "There is no sso-session left to add. Write one into the manual configuration and activate it first.",
  fetchAssignmentLegacy: (accountId: string, roleName: string) =>
    `An older setting names account ${accountId}, role ${roleName} directly. Picking a profile replaces it.`,
  providersRefreshed: (updated: string) =>
    `Updated ${updated} provider(s) from the manual configuration.`,
  providersOrphaned: (orphaned: string) =>
    `${orphaned} provider(s) name an sso-session the manual configuration no longer has. Nothing was deleted — put the session back, or remove the provider.`,
  fetchProfile: "Profile to read as",
  fetchProfileHelp:
    "The name of a [profile …] in the manual configuration. A role that is not a permission set is reachable through the chain that profile already describes. Required when reading S3. A provider whose account and role were set by an earlier version keeps using them while this is empty.",
  roleNameHelp:
    "IAM Identity Center permission set name; it needs read access to the object.",
  signedInAs: "Signed in as",
  keyVariables: "Variables for the S3 key",
  keyVariablesHelp:
    "Write one in the key of the S3 address, for example users/{sso_user_name}/roles.ini. Each fetch fills it with this connection's value.",
  resolvedKey: "S3 key read",
  resolvedKeyUnavailable:
    "Not filled in yet. Connect, or check the variables in the key.",
  copyAsIni: "Copy as INI",
  copyAllAsIni: "Copy all as INI",
  iniCopied:
    "Copied as INI. Paste it into the manual configuration and activate it. Nothing takes effect until you press Connect or Import there.",
  iniCopyFailed: "Could not write to the clipboard.",
  iniNothingToCopy: "Nothing here can be written as INI.",
  iniPasteCaution:
    "This text is for the manual configuration of this extension. In ~/.aws/config, some tools and SDKs, such as AWS Extend Switch Roles and the AWS SDK for Java, take its [sws-…] sections for profiles or warn or fail on them.",
  iniOmissions: {
    "not-identity-center": ({ provider }: IniOmissionNames) =>
      `${provider}: only IAM Identity Center providers can be written as INI, so it was left out.`,
    "s3-profile-missing": ({ provider, session }: IniOmissionNames) =>
      `${provider}: its S3 object is read as an account and role rather than a profile, so sws_s3_profile is not written. Add it to [sso-session ${session}] before pasting.`,
    "method-not-default": ({ provider, session }: IniOmissionNames) =>
      `${provider}: the connection method is not written; a provider added from [sso-session ${session}] starts with the default method.`,
    "identity-center-source-off": ({ provider, session }: IniOmissionNames) =>
      `${provider}: a provider added from [sso-session ${session}] also reads the Identity Center API.`,
    "name-not-kept": ({ provider, session }: IniOmissionNames) =>
      `${provider}: written as [sso-session ${session}], so a provider added from it is named ${session}.`,
  },
  iniS3Problem: (session: string, problem: string) =>
    `[sso-session ${session}]: ${problem} Its provider does not read S3 until this is fixed.`,
  iniS3ProblemNames: {
    "key-unknown": "It has an sws_s3_ key the extension does not know.",
    "url-invalid": "sws_s3_url is not an S3 address (s3://bucket/key).",
    "region-invalid":
      "The S3 region is not a Region the extension can read from.",
    "profile-missing": "sws_s3_profile is missing.",
    "profile-unresolved":
      "sws_s3_profile names no profile that reaches a permission set.",
  },
  iniS3KeyVariableInvalid: (token: string) =>
    `sws_s3_url has ${token}, which is not one of the variables {sso_user_name}, {sso_email} and {sso_attr:<key>}.`,
  iniS3Declared: (session: string) =>
    `Set by [sso-session ${session}] in the manual configuration. Change it there.`,
  pendingState: "Waiting to connect",
  pendingFromManual: (session: string) =>
    `From [sso-session ${session}] in the manual configuration.`,
  pendingHelp:
    "Connect asks for access to its IAM Identity Center and S3 bucket, then signs in. Nothing is saved or fetched before you allow it.",
  settingsImportTitle: "Tag rules and settings in the manual configuration",
  settingsImportIntro:
    "The manual configuration holds tag rules or settings that differ from yours. Nothing changes until you import them.",
  settingsImportChange: (label: string, before: string, after: string) =>
    `${label}: ${before} → ${after}`,
  settingsImportNone: "Not set",
  settingsImportAction: "Import",
  settingsImportProblem: (where: string) =>
    `${where} is not imported: the extension does not know this name or value.`,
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
      "access was denied; check that the role may read the object (s3:GetObject). Without s3:ListBucket, S3 also answers this way for a missing object",
    CONTENT_TYPE_REJECTED:
      "the Content-Type is not one that is read as text (for example text/plain)",
    CONTENT_LENGTH_REJECTED:
      "the body is too large, compressed, or not the length it declared",
    UTF8_REJECTED: "the body is not UTF-8 text",
  },
  lastFetchLastSuccess: (when: string) => `Last succeeded ${when}.`,
  lastFetchLocal: "Recorded on this browser only; it is not synced.",
  loopback: "Local service URL",
  loopbackHelp: "For example http://127.0.0.1:8765/config",
  optionsTitle: "Session Workspace settings",
  optionsIntro:
    "Manage the configuration provider, the manual configuration, and the diagnostics log here. The popup shows connection state and actions only.",
  sectionProvider: "Providers",
  sectionIdentityCenter: "IAM Identity Center",
  sectionManual: "Manual configuration",
  manualFieldLabel: "INI",
  sectionScript: "Script",
  sectionAssistant: "Set up with AI",
  sectionEffective: "Effective configuration",
  sectionTags: "Tags",
  tagsIntro:
    "Settings for tags. Rules are read from the top down: among the rules that match a profile's tags, the one higher in the list sets its colour and sort weight. A profile's own color and sws_priority win over every rule.",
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
    "Lowercase letters, digits, '.', '_' and '-', up to 32 characters. A new rule starts as Always list.",
  tagAddButton: "Add rule",
  tagAddInvalid:
    "A tag name is lowercase letters, digits, '.', '_' and '-', up to 32 characters.",
  tagAddDuplicate: (tag: string) => `There is already a rule for ${tag}.`,
  tagAddFull: (limit: number) => `There can be at most ${limit} rules.`,
  tagsInConfigTitle: "Tags in the configuration",
  tagsInConfigHelp:
    "The tags carried by the profiles in the effective configuration, with how many profiles carry each. A tag without a rule can still get one.",
  tagsInConfigEmpty:
    "No tags in the configuration yet. Write them in a profile's sws_tags and they appear here.",
  tagCount: (count: number) => `${count} profiles`,
  tagHasRule: "Has a rule",
  tagAddRuleFor: (tag: string) => `Add a rule for ${tag}`,
  optionsMenu: "Settings sections",
  optionsProposalMark: "Proposal pending",
  sectionAppearance: "General",
  appearanceTitle: "Display",
  appearanceIntro: "How this settings page and the popup look.",
  sectionSession: "Sessions",
  sessionIntro:
    "How a session is made, and how it is kept, when you switch roles.",
  sectionConsole: "AWS Console",
  stateReportTitle: "Share this extension's state",
  stateReportIntro:
    "Paste this when reporting a fault. It carries your profile names, account numbers and role names as they are. It carries no credentials and no tokens.",
  stateReportCopy: "Copy",
  stateReportRefresh: "Read again",
  stateReportSave: "Save to a file",
  stateReportSaved: (name: string) => `Saved to your downloads as ${name}.`,
  stateReportSavedNameCopied: (name: string) =>
    `Saved to your downloads as ${name}. The name is on your clipboard.`,
  stateReportCopied: "Copied.",
  stateReportCopyFailed:
    "The clipboard could not be written. Copy it by hand from the box below.",
  stateReportFailed: "The state could not be read.",
  themeLabel: "Appearance",
  themeNames: {
    system: "Follow the browser",
    light: "Light",
    dark: "Dark",
  },
  localeLabel: "Language",
  localeSystem: "Match the browser",
  lifecycleAutomationLabel: "Session automation",
  lifecycleAutomationHelp:
    "Carry a switched role's session forward on its own, and renew it before it expires. With this off, renewing and carrying a session forward happen only when you ask for them.",
  detailsSummary: "Details",
  consoleEnhancementsLabel: "Changes made to the AWS Console",
  consoleEnhancementsHelp:
    "What this extension changes about the AWS Console's own pages. Each can be turned off on its own.",
  consoleEnhancementNames: {
    headerTint: "Tint the header with the profile's colour",
    quietSignOut: "Sign out without taking the tab you are reading",
    renewalNotice: "Say so when a session was renewed in the background",
    japaneseMenuFit:
      "Let the account menu fit its contents in Japanese (works around AWS)",
    tabGrouping: "Gather Console tabs into Chrome's tab groups",
    sessionChooserNames: "Put the profile's name on AWS's session chooser",
    signedOutDialogGuard:
      "Don't move the tab to another session when the expired-session dialog is dismissed",
    resumePrompt: "Show a resume button on lapsed pages",
  },
  consoleEnhancementHelp: {
    headerTint:
      "Where the profile has a colour, tints the Console header with it.",
    quietSignOut:
      "AWS ends every sign-out on its session chooser. With this on, that happens in a background tab and the page you were reading stays where it is.",
    renewalNotice:
      "The renewal itself is invisible: nothing on the page changes and the tab is already on the new session.",
    japaneseMenuFit:
      "With the Console in Japanese, AWS's account menu overflows its own width and the buttons at its edge cannot be reached without scrolling it. Turning this on lets that element grow to the width of its contents.",
    tabGrouping:
      "With several sessions open, the tab strip does not say which tab is which account. This gathers them per account, named by `aws_account_name` or, failing that, by AWS's own account alias. An account with neither is not grouped. Off by default.",
    sessionChooserNames:
      "AWS's chooser lists sessions by account number, in groups of four, and by role. The name you keep them by is the profile's, so it is added at the top of each card. Nothing AWS put there is changed.",
    signedOutDialogGuard:
      "When a session expires, AWS shows a dialog, and dismissing it by clicking outside it or pressing Escape moves the tab to another live session without asking. With this on, those dismissals do nothing. The dialog's sign-in button reloads the page instead, so AWS's own session chooser decides.",
    resumePrompt:
      "Puts a resume button on a page whose session has expired. With this off the expiry is still recorded, so the extension's popup can still resume the session.",
  },
  consoleEnhancementDetail: {
    renewalNotice:
      "Being invisible is the reason to say something: in silence you would learn that AWS Consoles do not expire, and find out otherwise on the first browser without this extension.",
    japaneseMenuFit:
      "It is off by default because what it fixes is AWS's own markup — everything else on this list touches only what this extension put on the page. The overflow was measured with no extension installed. It gives no size, only relaxes a limit, so the day AWS fixes the layout this stops mattering rather than starting to fight it.",
    tabGrouping:
      "It is off by default because what it reaches into is the browser rather than a page. The tab strip is the reader's own furniture, arranged by them and shared with every other tab they have open, and rearranging it for somebody who did not ask is a larger liberty than anything else here takes. The name is always decided per account, which is what keeps the number of groups from ever exceeding the number of accounts open. Where two profiles of one account disagree about the name, neither is chosen and the account is not grouped. A tab in a group the reader made is left where it is. A tab in a group this feature named is re-filed when its session moves to another account — left half-filed, the tab strip starts saying something untrue about that tab. A tab dragged to another window is put back, because Chrome removed it from its group on the way.",
  } as Record<string, string | undefined>,
  sameAccountSwitchingLabel: "Switch from an open session in the same account",
  sameAccountSwitchingHelp:
    "When the declared source_profile is not open and exactly one open session is already in the target's account, the switch is posted from that one instead — so ReadOnly to Admin inside one account works as it reads.",
  sameAccountSwitchingDetail:
    "~/.aws/config says a role_arn is reached from its source_profile, and by default that is where the switch is posted from. This grants nothing: the request is the one the Console's own switch-role page would make, and the same trust policy decides it. Only which of your own sessions posts it changes.",
  sameAccountEntryLegend: "Picking a role of the account already on screen",
  sameAccountEntryHelp:
    "What happens when the role you pick belongs to the same account as the tab in front of you. Picking another account always adds a session, as before.",
  sameAccountEntryNames: {
    ask: "Ask each time",
    add: "Add a session (as before)",
    replace: "Replace the session",
  },
  sameAccountEntryHelps: {
    ask: "Choose between adding and replacing at the moment it matters. The default.",
    add: "What prism does on its own. Every role is given a slot of its own, so the hostname changes and you hold one more session.",
    replace:
      "Closes the session you are looking at, switches, and carries the open page to the new session's host. The path is kept and the session count does not grow.",
  },
  sameAccountEntryDetail: {
    ask: "Replacing closes a session, which should not happen unannounced — and left off, nobody would ever find it.",
    replace:
      "The switch is still made from the base, so no role has to trust another — which is what makes this manageable where there are hundreds of accounts.",
  } as Record<string, string | undefined>,
  spanMinutes: (minutes: number) => `${minutes}m`,
  spanHoursMinutes: (hours: number, minutes: number) => `${hours}h ${minutes}m`,
  spanDays: (days: number) => (days === 1 ? "1 day" : `${days} days`),
  signedInNameEmail: (name: string, email: string) => `${name} (${email})`,
};

export type ProvidersCopy = typeof providersCopyEn;
