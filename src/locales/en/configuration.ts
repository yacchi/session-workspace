export const configurationCopyEn = {
  renewBeforeMinutesLabel: "Minutes before expiry to renew",
  renewBeforeMinutesHelp:
    "AWS decides how long a session lasts. This decides how far before its end to renew it.",
  renewalNoticeSecondsLabel: "Seconds to show it",
  renewalNoticeSecondsHelp: "Zero leaves it until it is dismissed.",
  autoRefreshLabel: "Automatic Fetch interval",
  autoRefreshHelp: "How stale the configuration may get, for every provider.",
  autoRefreshDetail:
    "The fetch itself happens when the extension is about to be used — an AWS Console tab opening, the popup opening, the options page opening — and only for a provider that is overdue. Nothing is fetched while nobody is using it.",
  autoRefreshNames: {
    "0": "Off",
    "15": "15 minutes",
    "60": "1 hour",
    "360": "6 hours",
    "1440": "24 hours",
  },
  effectiveIntro:
    "The profiles actually in use: every enabled provider and the manual configuration, run through the script. A profile that is not listed here is used nowhere.",
  effectiveRefresh: "Refresh",
  effectiveEmpty:
    "No configuration is active yet. Fetch from a provider, or activate the manual configuration.",
  effectiveRevision: (revision: string) => `Configuration revision ${revision}`,
  effectiveSummary: (usable: string, total: string) =>
    `${usable} switchable of ${total} profiles`,
  effectiveNotSwitchable:
    "No usable switchable profile: nothing can be switched to with this configuration.",
  effectiveFilter: "Filter profiles",
  effectiveColumnsSummary: "Columns shown",
  effectiveFilterHelp:
    "Matches the profile name, account, role, origin, and tags. Separate words with spaces to require all of them.",
  effectiveFilterEmpty: "No profile matches the filter.",
  effectiveNoProfiles:
    "The script left no profiles at all. Check what was fetched, or the filtering the script does.",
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
  effectiveColorOwn: "own",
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
    "JavaScript that turns what is fetched — and what you typed yourself — into switch-role profiles, and shapes the popup. Its pipeline does the conversion: every source goes through it, so colouring, filtering and display names are all decided there. The optional controls and visibleProfiles choose the popup's controls and the profiles it lists. It belongs to the provider definition and is shared by every provider, never held per provider. A default is installed for you.",
  manualHelp:
    "Paste an INI and activate it. An AESR-format INI can be pasted as it is. This is not one of the providers: it stands beside them and is always available. Whatever you paste here goes through the script together with every enabled provider and takes part in the effective configuration.",
  manualPlaceholder:
    "[profile example]\nrole_arn = arn:aws:iam::123456789012:role/ReadOnly",
  manualActivate: "Activate configuration",
  manualDiagnosticLine: (line: string) => `Line ${line}:`,
  manualValidating: "Validating configuration…",
  manualActivated: "Configuration activated.",
  manualRejected: "Configuration was rejected.",
  manualNoUsableProfile:
    "There is no profile to activate. An [sso-session] section alone cannot be activated; add a [profile …] section that uses it.",
  manualFailed: "Configuration activation failed.",
  fieldInvalid: (label: string) => `${label} is invalid.`,
  originsRevoked:
    "Signed in, but this connection is not allowed to reach AWS. Press Connect to allow it again.",
  notConnectedYet:
    "Not connected yet. Pressing Connect asks for permission to reach AWS and for sign-in.",
  diagnosticsTitle: "Diagnostics",
  diagnosticsClear: "Clear diagnostics",
  diagnosticsRefresh: "Refresh diagnostics",
  diagnosticsEmpty: "No diagnostic events.",
  rejectionTitle: "Rejected configuration details",
  rejectionEmpty: "No rejected configuration.",
  severityLabel: (severity: string) => severity.toLowerCase(),
  sectionStorage: "Configuration sync",
  storageIntro:
    "Choose whether configuration stays in this browser only or follows you to your other machines through Chrome sync. The choice itself belongs to this browser profile and is never synced.",
  storageSynced:
    "Synced: provider definitions, display settings, the manual configuration (INI), and the script.",
  storageNotSynced:
    "Never synced: the authorization runtime (the access token, the OIDC client secret, AWS temporary credentials), diagnostics, the session registry, pending transitions, automatic renewal state, the approval window position, the settings section last opened on this page, and the configuration fetched from S3 (it is re-fetched from its definition).",
  storageMode: "Storage location",
  storageModeNames: {
    local: "This browser only",
    sync: "Chrome sync",
  },
  storageModeHelp:
    "With Chrome sync, the settings above follow every machine signed into the same Chrome profile.",
  storageApply: "Change storage location",
  storageSwitchedToSync:
    "Switched to Chrome sync. The current configuration was uploaded.",
  storageSwitchedToLocal:
    "Switched to this browser only. The synced values were copied down and nothing is written to sync any more. The synced copy was left in place so your other machines keep working.",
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
    pending: "Not written to sync yet (not a space problem)",
    "too-large": "Too large to sync; kept locally",
    "quota-exceeded": "No sync space left; kept locally",
    absent: "Not set",
  },
  storageQuotaRefused: (used: string, budget: string, filled: string) =>
    `Kept locally because the synced area is full (total ${used} of ${budget}). It is filled by ${filled}.`,
  storageQuotaNothingStored:
    "no item of this extension (something else is using the synced area)",
  storageQuotaConsumer: (name: string, size: string) => `${name} ${size}`,
  storageHeldLocally: (detail: string) =>
    `Some items could not be synced and are stored on this browser only: ${detail}`,
  storageRemoteChanged:
    "Configuration changed on another machine; this page was refreshed.",
  storageLocalTitle: "Kept on this machine only",
  storageLocalSource: "Fetched source payload",
  storageLocalCache: "Configuration from the script (cache)",
  storageLastRun: (when: string) => `Script last run: ${when}`,
  storageNeverRun: "The script has not run yet.",
  storageCacheStale: (code: string, when: string) =>
    `The script has been failing since ${when} (${code}). The configuration in use is the last one that worked.`,
  scriptSize: (used: string, limit: string, percent: number) =>
    `${used} / ${limit} (${percent}%)`,
  scriptSave: "Save",
  scriptUnsaved: "Unsaved changes. Nothing here runs until you save it.",
  scriptSaveNeedsTrial:
    'Run "Try without saving" first. A script is installed once it has been shown to work on your real sources.',
  scriptRestoreDefault: "Restore the default",
  scriptRestoreDefaultHelp:
    "Discards your edits and puts back the script the extension ships with.",
  scriptRestoreConfirm:
    "Discard the script in the editor and restore the default?",
  scriptIsDefault: "This is still the default script.",
  scriptTypesTitle: "Type reference",
  scriptTypesHelp:
    "The sources your script is handed and the profiles it returns. This is the file the extension ships, verbatim, so a copy of it beside your script gives your editor the same types.",
  scriptTypesFile: (path: string) => `Shipped as ${path}`,
  assistantEntry: "Write with AI",
  assistantTarget: (name: string) => `Request about: ${name}`,
  aiMessageHelp:
    'Pressing "Ask an AI agent" copies one request for the agent to paste, and this page answers the agent. The agent reads the current settings and asks you what you want, with concrete examples; answer it there. The agent can check and preview proposed manual configurations and scripts on your real input, show what it proposes, and fetch the providers again. Only while "Let the AI adopt" is on can it also adopt its own proposals; otherwise a proposal is never saved or activated until you adopt it yourself. "Copy message" builds a message with the types, the current script and the shape of the input attached, for an AI such as Claude Code or claude.ai.',
  aiMessageIncludeValues: "Include the actual input values",
  aiMessageValuesOff:
    "Only the kinds and counts of the sources, and the shape and counts of the manual and effective configuration, are included. Key names are included only for well-known keys (AWS configuration keys and this extension's own keys); other keys are counted without their names. Profile names, values, the details of a preview failure and the text of diagnostics are not. The preview results and context the agent receives follow the same rule. The current script goes in as written. The copied message and what the agent receives go to whatever external service you paste them into.",
  aiMessageValuesOn:
    "Actual values such as account IDs, role names, start URLs and profile names, and the text of the manual configuration, go into the message and into the results the agent receives. The copied message and those results go to whatever external service you paste them into.",
  aiMessageCopy: "Copy message",
  aiMessageCopied: "Message copied.",
  aiMessageCopyFailed: "Could not copy the message.",
  aiAgentButton: "Ask an AI agent",
  aiAgentStop: "Stop",
  aiAgentWaiting:
    "Waiting: the request was copied. Paste it into an AI agent. (Connection failures in the console before the AI starts the bridge (serve) are normal.)",
  aiAgentConnected: (kind: string) => `Connected. Last request: ${kind}.`,
  aiAgentIdle:
    "Lost the connection to the bridge (serve). Ask the AI to check that serve is running and to start it again if it stopped.",
  aiAgentKinds: {
    context: "reading the context",
    inspect: "an input inspection",
    preview: "a preview run",
    refresh: "a provider refresh",
    apply: "an adoption",
  },
  aiAgentStopped: "Stopped.",
  aiAgentExpired: (minutes: number) =>
    `Ended after ${minutes} minutes without activity. Press "Resume listening" to continue.`,
  aiAgentReplaced: "Replaced by a new request.",
  aiAgentResume: "Resume listening",
  aiAgentResumed: "Listening again.",
  aiAgentReloaded:
    'The page was reloaded, so it is not listening now. Press "Resume listening" to continue with the same request; there is no new request to paste.',
  aiAgentRefused:
    "The program answering on the port refused this page, or could not prove that it is the bridge for this request. It may be the bridge from an old request, or another program. Give the AI the new request, or check that the request the AI is using is the latest.",
  aiAgentCopyFailed: "The request could not be copied, so no agent is waiting.",
  aiAgentPendingTitle: "A proposal from the AI (not adopted yet)",
  aiAgentPendingNote:
    "Adopting activates the manual configuration, saves the settings and the providers, and saves the script, through the same checks as saving them yourself. Adopting a provider may ask for permission to reach its source. Adopting all does the manual configuration first, then the settings, the providers and the script.",
  aiProposalItems: {
    manualIni: "Manual configuration",
    settings: "Settings",
    providers: "Providers",
    script: "Script",
  },
  aiProposalDiff: (item: string) =>
    `${item}: differences from the editor (+ added, - removed)`,
  aiPlanDiff: (item: string) =>
    `${item}: differences from the current values (+ added, ~ changed, - removed)`,
  aiSettingsNone: "No setting would change.",
  aiProvidersNone: "No provider is added, removed or changed.",
  aiProvidersEffect:
    "The effective configuration does not change until the providers are fetched again after adoption. Adopting does not fetch.",
  aiPlanFailed: (code: string) => `Did not pass the checks: ${code}`,
  aiPlanUnavailable:
    "The difference from the current values could not be worked out.",
  aiProposalSame: "Same as the editor.",
  aiEffectiveTitle: "How the effective configuration changes",
  aiEffectiveCounts: (
    before: { profileCount: number; usableCount: number },
    after: { profileCount: number; usableCount: number },
  ) =>
    `Profiles ${before.profileCount} → ${after.profileCount} (usable ${before.usableCount} → ${after.usableCount})`,
  aiEffectiveNone: "No profile is added, removed or changed.",
  aiEffectiveUnavailable: "The change could not be worked out.",
  aiAdoptItem: {
    manualIni: "Adopt the manual configuration",
    settings: "Adopt the settings",
    providers: "Adopt the providers",
    script: "Adopt the script",
  },
  aiAdoptAll: "Adopt both",
  aiAdopting: "Adopting…",
  aiAdopted: (item: string) => `${item} adopted.`,
  aiAdoptFailed: (item: string, reason: string) =>
    `${item} was not adopted: ${reason}`,
  aiAdoptSkipped: (item: string) =>
    `${item} was not adopted, because the manual configuration could not be.`,
  aiAgentDiscard: "Discard",
  aiSignInRequest: (name: string) =>
    `The AI is waiting for you to sign in to "${name}" to fetch it again.`,
  aiSignInButton: "Sign in",
  aiDelegateLabel: "Let the AI adopt",
  aiDelegateNote:
    "While this is on, the AI can adopt proposals without asking me. A provider that needs a permission I have not granted is left pending. Adding a provider, deleting one and changing where a provider reads from (its kind, sources, S3 location, IAM Identity Center deployment or endpoint) are never adopted by the AI; they stay pending until I adopt them. It turns off when the connection ends or drops, and is not saved.",
  aiAgentActed: (message: string) => `Done by the AI: ${message}`,
  aiAdoptHeld: (item: string) =>
    `${item} needs access you have not granted yet, so it was left pending. Press "Adopt the providers" to continue.`,
  aiAdoptNeedsConfirmation: (item: string) =>
    `${item}: adding, deleting or changing where a provider reads from needs your own adoption, so it was left pending. Press "Adopt the providers" to continue.`,
  aiAgentRefreshed: (succeeded: number, total: number) =>
    `The AI fetched the providers again (${succeeded} of ${total} succeeded).`,
  previewRun: "Try without saving",
  previewResultsTitle: "Trial run",
  previewNoProfiles:
    "This run produced no profiles. Check the script's filtering, or what the sources actually hold.",
  previewRunning: "Running the preview…",
  previewNotSaved:
    "This is a preview. The script was not installed, and the active configuration, the cache and the fetch state were all left untouched.",
  previewSucceeded: "Preview run. Nothing was saved.",
  previewFailed: "The preview failed. Nothing was saved.",
  previewReason: (code: string, reason: string) => `${code} — ${reason}`,
  previewDetail: (detail: string) => `Reported by the sandbox: ${detail}`,
  previewNoDetail: "The sandbox reported nothing beyond the code.",
  previewSources: (names: string) => `Sources used: ${names}`,
  scriptFailureNames: {
    EXPLICIT_ACTION_REQUIRED: "An explicit user action is required.",
    SCRIPT_SYNTAX_INVALID:
      "The script could not be compiled into a function (syntax error).",
    SCRIPT_IMPORT_UNSUPPORTED:
      "import, eval and Function are not available to a script.",
    SCRIPT_INPUT_OVERSIZED: "The input exceeds the size limit.",
    SCRIPT_OUTPUT_INVALID: "The returned result is not a valid shape.",
    SCRIPT_OUTPUT_OVERSIZED: "The returned result is too large.",
    SCRIPT_NONDETERMINISTIC:
      "The same input produced two different results; a script has to be reproducible.",
    SCRIPT_TIMEOUT:
      "The run exceeded the two-second budget and was stopped. Look for an endless loop or heavy work.",
    SCRIPT_SANDBOX_UNAVAILABLE:
      "The sandbox could not be prepared, so the run never started.",
    SCRIPT_HOST_UNAVAILABLE:
      "No page could be prepared to run the script, so the run never started.",
    SCRIPT_MESSAGE_INVALID: "The exchange with the sandbox was not valid.",
    SCRIPT_CONTRACT_MISMATCH:
      "The first argument is the collection of sources; read sources[i].text.",
    SCRIPT_SAMPLE_FAILED: "The run against the sample input failed.",
    SCRIPT_RESULT_INVALID:
      "The script threw, or its result could not be read as a configuration.",
    CONFIGURATION_CHANGED: "The active configuration changed during the run.",
    CONFIRMATION_REQUIRED: "Confirmation is required.",
    SCRIPT_SOURCE_MISSING:
      "This machine holds no fetched payload yet. Fetch from a provider first.",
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
      "Could not confirm the AWS access portal sign-in. Sign in, then press again.",
    PORTAL_WINDOW_REFUSED: "Could not open the AWS access portal window.",
    PORTAL_API_BROKEN:
      "The AWS access portal API returned a response other than expected (possibly a change on the AWS side). You can switch to the OIDC method temporarily on the settings page.",
  },
};

export type ConfigurationCopy = typeof configurationCopyEn;
