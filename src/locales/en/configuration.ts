export const configurationCopyEn = {
  renewBeforeMinutesLabel: "Minutes before expiry to renew",
  renewBeforeMinutesHelp: "How many minutes before AWS's expiry to renew.",
  effectiveIntro:
    "The profiles in use now: the enabled providers and the config file, run through the script. A profile not listed here is not used.",
  effectiveRefresh: "Refresh",
  effectiveEmpty:
    "No configuration is active yet. Fetch from a provider, or activate the config file.",
  effectiveRevision: (revision: string) => `Configuration revision ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} switchable of ${total} profiles`,
  effectiveNotSwitchable:
    "There is no profile to switch to, so this configuration cannot switch roles.",
  effectiveFilter: "Filter profiles",
  effectiveColumnsSummary: "Columns shown",
  effectiveFilterPlaceholder: "Name, account, role, provider, tags",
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
  effectiveOriginManual: "Config file",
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
    "JavaScript that builds the profiles from what is fetched and the config file, and decides what the popup shows. Change colors, filtering and display names here.",
  manualIntro:
    "Settings changed from their defaults, IAM Identity Center providers and tag rules, written as INI.",
  manualHelp:
    "Written as INI (AESR format works too); activating it keeps the other panels in step.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activate configuration",
  manualDiagnosticLine: (line: string) => `Line ${line}:`,
  manualValidating: "Validating configuration…",
  manualActivated: "Configuration activated.",
  saveRefusedUpdateRequired:
    "Settings written by a newer version of the extension are in sync, so this can't be saved. Update the extension.",
  manualRejected: "The configuration has errors and was not activated.",
  manualNoUsableProfile:
    "There is no profile to activate. An [sso-session] section alone cannot be activated; add a [profile …] section that uses it.",
  manualFailed: "Configuration activation failed.",
  fieldInvalid: (label: string) => `${label} is invalid.`,
  originsRevoked:
    "Signed in, but the extension is not allowed to reach AWS. Press Connect to allow it again.",
  notConnectedYet:
    "Not connected yet. Press Connect, allow access to AWS, and sign in.",
  diagnosticsTitle: "Diagnostic log",
  diagnosticsClear: "Clear diagnostics",
  diagnosticsRefresh: "Refresh diagnostics",
  diagnosticsEmpty: "No diagnostic events.",
  rejectionTitle: "Rejected configuration details",
  rejectionEmpty: "No rejected configuration.",
  severityLabel: (severity: string) => severity.toLowerCase(),
  sectionStorage: "Configuration sync",
  storageIntro:
    "Keep the settings in this browser only, or sync them to your other devices with Chrome sync.",
  storageMode: "Storage location",
  storageModeHelp: "This choice itself is not synced.",
  storageModeNames: {
    local: "This browser only",
    sync: "Chrome sync",
  },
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
  storageBudgetTotal: (used: string, budget: string) =>
    `Total ${used} of ${budget} used`,
  storageItemNames: {
    "configuration.manualIni": "Config file",
    "configuration.script": "Script",
  },
  storageStateNames: {
    synced: "Synced",
    "local-mode": "This browser only",
    pending: "Not synced yet (sync space is not full)",
    "quota-exceeded": "Not synced: no sync space left",
    "update-required":
      "Synced data was written by a newer version of the extension. Update the extension.",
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
    "The script's input and output types; copy the file to get completion in your editor.",
  scriptTypesFile: (path: string) => `Bundled file: ${path}`,
  assistantEntry: "Write with AI",
  assistantTarget: (name: string) => `Request about: ${name}`,
  aiMessageHelp: "Copy a request and paste it into an AI agent.",
  aiMessageIncludeValues: "Include the actual input values",
  aiMessageValuesOff:
    "Actual values are left out. The message goes to the external service you paste it into.",
  aiMessageValuesOn:
    "Actual values, such as account IDs and profile names, also go to the external service you paste into.",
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
    "Adopting saves it, with the same checks as saving it yourself.",
  aiProposalItems: {
    manualIni: "Config file",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: changes from the editor (+ added, - removed)`,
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
    manualIni: "Adopt the config file",
    script: "Adopt the script",
  },
  aiAdoptAll: "Adopt all",
  aiAdopting: "Adopting…",
  aiAdopted: (item: string) => `${item} adopted.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item} was not adopted: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `${item} was not adopted because the config file could not be adopted.`,
  aiAgentDiscard: "Discard",
  aiSignInRequest: (name: string) =>
    `The AI is waiting for you to sign in to "${name}" so it can fetch it again.`,
  aiSignInButton: "Sign in",
  aiDelegateLabel: "Let the AI adopt",
  aiDelegateNote:
    "While on, the AI adopts without asking. It turns off when the connection ends and is not saved.",
  aiAgentActed: (message: string) => `Done by the AI: ${message}`,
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
