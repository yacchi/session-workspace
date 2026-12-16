export const configurationCopyEn = {
  renewBeforeMinutesLabel: "Minutes before expiry to renew",
  renewBeforeMinutesHelp:
    "AWS sets when a session expires. Choose how many minutes before that to renew it.",
  renewalNoticeSecondsLabel: "Seconds to show it",
  renewalNoticeSecondsHelp: "0 keeps it on screen until you close it.",
  autoRefreshLabel: "Automatic Fetch interval",
  autoRefreshHelp:
    "How long to wait before fetching again. This applies to every provider.",
  autoRefreshDetail:
    "Only providers past the interval are fetched, when you open an AWS Console tab, the popup or the settings page. Nothing is fetched while none of them is open.",
  autoRefreshNames: {
    "0": "Off",
    "15": "15 minutes",
    "60": "1 hour",
    "360": "6 hours",
    "1440": "24 hours",
  },
  effectiveIntro:
    "The profiles in use now: every enabled provider and the manual configuration, run through the script. A profile that is not listed here is not used.",
  effectiveRefresh: "Refresh",
  effectiveEmpty:
    "No configuration is active yet. Fetch from a provider, or activate the manual configuration.",
  effectiveRevision: (revision: string) => `Configuration revision ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} switchable of ${total} profiles`,
  effectiveNotSwitchable:
    "There is no profile to switch to, so this configuration cannot switch roles.",
  effectiveFilter: "Filter profiles",
  effectiveColumnsSummary: "Columns shown",
  effectiveFilterHelp:
    "Filters by profile name, account, role, provider and tags. Separate words with spaces to show only profiles that match all of them.",
  effectiveFilterEmpty: "No profile matches the filter.",
  effectiveNoProfiles:
    "The script returned no profiles. Check what was fetched, or how the script filters profiles.",
  columnProfile: "Profile",
  columnDisplay: "Display name",
  columnAccountRole: "Account / role",
  columnAccountName: "Account name",
  columnColor: "color",
  columnTags: "Tags",
  columnOrigin: "Origin",
  columnRenew: "Auto-renew",
  columnUses: "Uses",
  columnUsesHelp: "Number of switches made from the popup on this device",
  columnUsable: "Usable",
  effectiveOriginManual: "Manual configuration",
  effectiveOriginDerived: "Produced by the script",
  effectiveOriginMultiple: (names: string) => `Several providers: ${names}`,
  effectiveOriginUnknown: (id: string) => `Unknown provider (${id})`,
  effectiveRenewOn: "On",
  effectiveRenewOff: "Off",
  effectiveUsable: "Usable",
  effectiveUnusable: "Not usable",
  effectiveBase: "Base profile (not a switch target)",
  effectiveSortBy: (column: string) => `Sort by ${column}`,
  effectiveResizeColumn: (column: string) => `Resize column ${column}`,
  effectiveResetWidths: "Reset column widths",
  effectiveShowAll: (shown: string, total: string) =>
    `Showing ${shown}. Show all ${total}`,
  effectiveNoColor: "No color set",
  effectiveColorOwn: "set in the profile",
  effectiveFromTag: (tag: string) => `from tag ${tag}`,
  effectivePriority: (value: string, tag: string | null) =>
    tag === null
      ? `sws_priority: ${value}`
      : `sws_priority: ${value}, from tag ${tag}`,
  effectiveNoAccountName: "No account name",
  effectiveNoDisplayName: "No display name",
  effectiveSourceProfile: (name: string) => `source_profile: ${name}`,
  effectiveDiagnosticsTitle: "Diagnostics not tied to a profile",
  effectiveFailed: "The effective configuration could not be read.",
  scriptSavedWithProvider:
    "JavaScript that builds the switch-role profiles from what is fetched and from the manual configuration, and decides what the popup shows. Change colors, filtering and display names here. One script is shared by every provider. It starts as the default script.",
  manualHelp:
    "Paste an INI and activate it. An AESR-format INI works as it is. This is separate from the providers and goes through the script together with every enabled provider.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activate configuration",
  manualDiagnosticLine: (line: string) => `Line ${line}:`,
  manualValidating: "Validating configuration…",
  manualActivated: "Configuration activated.",
  manualRejected: "The configuration has errors and was not activated.",
  manualNoUsableProfile:
    "There is no profile to activate. An [sso-session] section alone cannot be activated; add a [profile …] section that uses it.",
  manualFailed: "Configuration activation failed.",
  fieldInvalid: (label: string) => `${label} is invalid.`,
  originsRevoked:
    "Signed in, but the extension is not allowed to reach AWS. Press Connect to allow it again.",
  notConnectedYet:
    "Not connected yet. Press Connect, allow access to AWS, and sign in.",
  diagnosticsTitle: "Diagnostics",
  diagnosticsClear: "Clear diagnostics",
  diagnosticsRefresh: "Refresh diagnostics",
  diagnosticsEmpty: "No diagnostic events.",
  rejectionTitle: "Rejected configuration details",
  rejectionEmpty: "No rejected configuration.",
  severityLabel: (severity: string) => severity.toLowerCase(),
  sectionStorage: "Configuration sync",
  storageIntro:
    "Choose whether to keep the settings in this browser only or sync them to your other devices with Chrome sync. This choice itself is not synced.",
  storageSynced:
    "Synced: provider definitions, display settings, the manual configuration (INI), and the script.",
  storageNotSynced:
    "Not synced: credentials (the access token, the OIDC client secret, AWS temporary credentials), diagnostics, the session list, switches in progress, automatic renewal state, the approval window position, the section last opened on the settings page, and the configuration fetched from S3 (it can be fetched again from the provider definition).",
  storageMode: "Storage location",
  storageModeNames: {
    local: "This browser only",
    sync: "Chrome sync",
  },
  storageModeHelp:
    'With "Chrome sync", the settings are synced to your other devices signed in to the same Chrome profile.',
  storageApply: "Change storage location",
  storageSwitchedToSync:
    "Switched to Chrome sync and synced the current settings.",
  storageSwitchedToLocal:
    "Switched to this browser only. The synced settings were copied to this browser and left in Chrome sync for your other devices.",
  storageSwitchFailed: "Changing the storage location failed.",
  storageBudgetTitle: "Sync usage",
  storageBudgetItem: "Item",
  storageBudgetSize: "Compressed size",
  storageBudgetState: "State",
  storageBudgetTotal: (used: string, budget: string, quota: string) =>
    `Total ${used} of ${budget} used (Chrome sync limit ${quota})`,
  storageItemNames: {
    "configuration.manualIni": "Manual configuration (INI)",
    "configuration.script": "Script",
    "configuration.provider.settings": "Provider definitions",
    "settings.ui": "Display settings",
  },
  storageStateNames: {
    synced: "Synced",
    "local-mode": "This browser only",
    pending: "Not synced yet (sync space is not full)",
    "too-large": "Too large to sync; kept locally",
    "quota-exceeded": "Not synced: no sync space left",
    absent: "Not set",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Not synced because there is no sync space left (total ${used} of ${budget}). The space is used by ${filled}.`,
  storageQuotaNothingStored:
    "data other than this extension's items (written by other extensions or devices)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Some items could not be synced and are stored in this browser only: ${detail}`,
  storageRemoteChanged:
    "Settings changed on another device, so this page was refreshed.",
  storageLocalTitle: "Kept on this machine only",
  storageLocalSource: "Fetched source data",
  storageLocalCache: "Configuration from the script (cache)",
  storageLastRun: (when: string) => `Script last run: ${when}`,
  storageNeverRun: "The script has not run yet.",
  storageCacheStale: (code: string, when: string) =>
    `The script has been failing since ${when} (${code}). Using the configuration from its last successful run.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Save",
  scriptUnsaved: "You have unsaved changes. They take effect when you save.",
  scriptSaveNeedsTrial:
    'Press "Try without saving" first. Once it succeeds with the data on this device, you can save.',
  scriptRestoreDefault: "Restore the default",
  scriptRestoreDefaultHelp:
    "Discards your edits and restores the default script.",
  scriptRestoreConfirm: "Discard your edits and restore the default script?",
  scriptIsDefault: "This is still the default script.",
  scriptTypesTitle: "Type reference",
  scriptTypesHelp:
    "The types of the sources your script receives and the profiles it returns. Copy this file next to your script to get completion in your editor.",
  scriptTypesFile: (path: string) => `Bundled file: ${path}`,
  assistantEntry: "Write with AI",
  assistantTarget: (name: string) => `Request about: ${name}`,
  aiMessageHelp:
    'Press "Ask an AI agent" to copy a request, then paste it into an AI agent; this page answers the agent while it works. The agent reads the current settings and asks you, with examples, what you want to change. Answer it there. It can check and preview manual configurations and scripts, show you its proposals, and fetch the providers again. It adopts its own proposals only while "Let the AI adopt" is on; otherwise nothing is saved or activated until you adopt it. "Copy message" copies a message with the types, the current script and the shape of your input, to paste into an AI such as Claude Code or claude.ai.',
  aiMessageIncludeValues: "Include the actual input values",
  aiMessageValuesOff:
    "The message includes only the kinds and counts of the sources, and the shape and counts of the manual and effective configuration. Key names are included only for well-known keys (AWS configuration keys and this extension's keys); other keys are only counted. Profile names, values, preview failure details and diagnostic messages are left out, and the same applies to the preview results and context the agent receives. The current script is included as written. The message and what the agent receives go to the external service you paste them into.",
  aiMessageValuesOn:
    "Actual values, such as account IDs, role names, start URLs, profile names and the text of the manual configuration, are included in the message and in what the agent receives. Both go to the external service you paste them into.",
  aiMessageCopy: "Copy message",
  aiMessageCopied: "Message copied.",
  aiMessageCopyFailed: "Could not copy the message.",
  aiAgentButton: "Ask an AI agent",
  aiAgentStop: "Stop",
  aiAgentWaiting:
    "Waiting. The request was copied: paste it into an AI agent. Connection errors in the browser console are normal until the agent connects.",
  aiAgentConnected: (kind: string) => `Connected. Last request: ${kind}.`,
  aiAgentIdle:
    "Lost the connection to the agent. Ask the agent to check its connection and start it again if it stopped.",
  aiAgentKinds: {
    context: "reading the settings",
    inspect: "inspecting the input",
    preview: "running a preview",
    refresh: "fetching the providers",
    apply: "adopting a proposal",
  },
  aiAgentStopped: "Stopped.",
  aiAgentExpired: (minutes: number) =>
    `Stopped after ${minutes} minutes without activity. Press "Resume listening" to continue.`,
  aiAgentReplaced: "Replaced by a new request.",
  aiAgentResume: "Resume listening",
  aiAgentResumed: "Listening again.",
  aiAgentReloaded:
    'The page was reloaded, so it stopped listening. Press "Resume listening" to continue with the same request; you do not need to paste it again.',
  aiAgentRefused:
    "The program on this port refused this page, or is not the one for this request. It may be left over from an earlier request, or be another program. Give the agent the new request, or check that it is using the latest one.",
  aiAgentCopyFailed: "Could not copy the request, so no agent is waiting.",
  aiAgentPendingTitle: "A proposal from the AI (not adopted yet)",
  aiAgentPendingNote:
    'Adopting activates the manual configuration and saves the settings, providers and script, with the same checks as saving them yourself. Adopting providers may ask for permission to access their sources. "Adopt all" adopts them in this order: manual configuration, settings, providers, script.',
  aiProposalItems: {
    manualIni: "Manual configuration",
    settings: "Settings",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: changes from the editor (+ added, - removed)`,
  aiPlanDiff: (item: string) =>
    `${item}: changes from the current values (+ added, ~ changed, - removed)`,
  aiSettingsNone: "No settings change.",
  aiProvidersNone: "No providers are added, removed or changed.",
  aiProvidersEffect:
    "The effective configuration changes only after the providers are fetched again. Adopting does not fetch them.",
  aiPlanFailed: (code: string) => `Failed the checks: ${code}`,
  aiPlanUnavailable: "Could not work out the changes from the current values.",
  aiProposalSame: "Same as the editor.",
  aiEffectiveTitle: "Changes to the effective configuration",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profiles ${before.profileCount} → ${after.profileCount} (usable ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "No profiles are added, removed or changed.",
  aiEffectiveUnavailable: "Could not work out the changes.",
  aiAdoptItem: {
    manualIni: "Adopt the manual configuration",
    settings: "Adopt the settings",
    providers: "Adopt the providers",
    script: "Adopt the script",
  },
  aiAdoptAll: "Adopt all",
  aiAdopting: "Adopting…",
  aiAdopted: (item: string) => `${item} adopted.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item} was not adopted: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `${item} was not adopted because the manual configuration could not be adopted.`,
  aiAgentDiscard: "Discard",
  aiSignInRequest: (name: string) =>
    `The AI is waiting for you to sign in to "${name}" so it can fetch it again.`,
  aiSignInButton: "Sign in",
  aiDelegateLabel: "Let the AI adopt",
  aiDelegateNote:
    "While this is on, the AI can adopt its proposals without asking you. It does not adopt a provider that needs a permission you have not granted, adding or deleting a provider, or a change to where a provider reads from (its kind, sources, S3 URL, IAM Identity Center instance or endpoint); those stay pending until you adopt them. This turns off when the connection ends or drops, and is not saved.",
  aiAgentActed: (message: string) => `Done by the AI: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} needs access you have not granted yet, so it is pending. Press "Adopt the providers" to continue.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item} adds or deletes a provider, or changes where one reads from, so the AI left it for you. Press "Adopt the providers" to adopt it.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `The AI fetched the providers again (${succeeded} of ${total} succeeded).`,
  previewRun: "Try without saving",
  previewResultsTitle: "Trial run",
  previewNoProfiles:
    "This run produced no profiles. Check the script's filtering or the fetched data.",
  previewRunning: "Running the preview…",
  previewNotSaved:
    "This is a preview. The script was not saved, and the active configuration did not change.",
  previewSucceeded: "Preview finished. Nothing was saved.",
  previewFailed: "The preview failed. Nothing was saved.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Reported by the sandbox: ${detail}`,
  previewNoDetail: "No further details from the sandbox.",
  previewSources: (names: string) => `Sources used: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "This needs an action from you.",
    SCRIPT_SYNTAX_INVALID: "The script could not be loaded (syntax error).",
    SCRIPT_IMPORT_UNSUPPORTED: "Scripts cannot use import, eval or Function.",
    SCRIPT_INPUT_OVERSIZED: "The input is over the size limit.",
    SCRIPT_OUTPUT_INVALID: "The script returned a result in the wrong format.",
    SCRIPT_OUTPUT_OVERSIZED: "The script returned a result that is too large.",
    SCRIPT_NONDETERMINISTIC:
      "The same input gave different results. A script must return the same result every time.",
    SCRIPT_TIMEOUT:
      "The script ran longer than 2 seconds and was stopped. Check for an endless loop or heavy processing.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "The sandbox could not be prepared, so the script did not run.",
    SCRIPT_HOST_UNAVAILABLE:
      "No page could be prepared to run the script, so it did not run.",
    SCRIPT_MESSAGE_INVALID: "Received an invalid message from the sandbox.",
    SCRIPT_CONTRACT_MISMATCH:
      "The first argument is the list of sources; read sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "The run on the sample input failed.",
    SCRIPT_RESULT_INVALID:
      "The script threw an error, or its result could not be read as a configuration.",
    CONFIGURATION_CHANGED:
      "The active configuration changed while the script was running.",
    CONFIRMATION_REQUIRED: "Confirmation is required.",
    SCRIPT_SOURCE_MISSING:
      "Nothing has been fetched on this device yet. Fetch from a provider first.",
  } as Record<string, string>,
  save: "Save provider",
  connect: "Connect",
  reconnect: "Reconnect",
  fetch: "Fetch / refresh",
  disconnect: "Disconnect",
  retryStatus: "Retry",
  script: "Script",
  preview: "Preview sanitized sample",
  confirm: "Confirm and save",
  loading: "Working…",
  success: "Completed.",
  empty: "No changes.",
  cancelled: "Cancelled.",
  failure: "The operation failed.",
  portalFailures: {
    PORTAL_SIGN_IN_TIMEOUT:
      "Could not confirm sign-in to the AWS access portal. Sign in, then try again.",
    PORTAL_WINDOW_REFUSED: "Could not open the AWS access portal window.",
    PORTAL_API_BROKEN:
      "The AWS access portal returned an unexpected response, possibly because AWS changed it. You can switch to the OIDC method on the settings page for now.",
  },
};

export type ConfigurationCopy = typeof configurationCopyEn;
