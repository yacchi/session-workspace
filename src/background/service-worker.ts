import { browserUiLanguage } from "../infrastructure/browser-language";
import {
  addDefaultTagRules,
  DEFAULT_TAG_RULES_MARK_KEY,
} from "../application/default-tag-rules";
import {
  ChromeStorageLocalCount,
  ChromeStorageLocalFlag,
} from "../infrastructure/local-flag-repository";
import {
  CONSOLE_DEFAULTS_MIGRATION_MARK_KEY,
  migrateConsoleDefaults,
} from "../application/console-defaults-migration";
import type { ConsoleEnhancements } from "../domain/console-enhancements";
import { diagnosticErrorCategory } from "../domain/diagnostic-error-category";
import {
  cacheTagRules,
  ConfigurationService,
} from "../application/configuration-service";
import { ElevationCoordinator } from "../application/elevation-coordinator";
import { SessionService } from "../application/session-service";
import { SessionReconciler } from "../application/session-reconciler";
import { SESSION_DRIFT_DIAGNOSTIC_CODE } from "../domain/session-drift";
import { SessionLifecycleCoordinator } from "../application/session-lifecycle-coordinator";
import { isSupportedSwitchRoleUrl } from "../domain/aws-url";
import {
  consoleSessionKey,
  differentiatorOf,
  extractIdentitySlotKey,
  identifiedProfileName,
  nextExpiryWake,
  SESSION_EXPIRY_ALARM,
  type IdentitySlotKey,
} from "../domain/session";
import {
  isAwsTabUrl,
  needsSessionObservation,
  tabSessionAddress,
  type SessionObservationEvent,
  type SessionObservationReason,
  type TabSessionAddress,
  type TabSessionBinding,
} from "../domain/session-observation";
import { transitionEvidenceOf } from "../domain/session-projection";
import { accountOfSlotHost } from "../domain/same-account-entry";
import {
  accountNameFor,
  uniqueTabGroupTitles,
  type TabGroupOutcome,
} from "../domain/tab-grouping";
import { adoptOpenTabs } from "./adopt-open-tabs";
import { createTabBadges } from "./tab-badge";
import { offeredPortalOf } from "../application/portal-offer";
import {
  ChromeStorageDismissedPortalRepository,
  DISMISSED_PORTALS_STORAGE_KEY,
} from "../infrastructure/dismissed-portal-repository";
import { portalStartUrlOf } from "../domain/portal-tab-session";
import {
  chromeTabGroupBrowser,
  placeOpenTabs,
  placeTabInGroup,
} from "./tab-groups";
import { ChromeStorageIdentityCenterBaseRepository } from "../infrastructure/identity-center-base-repository";
import { ChromeStorageConfigurationRepository } from "../infrastructure/storage-repository";
import { ChromeStoragePendingTransitionRepository } from "../infrastructure/transition-repository";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../infrastructure/lifecycle-repository";
import { ChromeStorageSessionRegistryRepository } from "../infrastructure/session-registry-repository";
import { SnapshotCommitOwner } from "../infrastructure/snapshot-commit-owner";
import { ChromeSessionNotedOnceRepository } from "../infrastructure/noted-once-repository";
import { startKeepWarm } from "./keep-warm";
import { TabLoadedRepository } from "../infrastructure/tab-loaded-repository";
import { renewBeforeMs } from "../domain/ui-settings";
import {
  ChromeStorageUiSettingsRepository,
  UI_SETTINGS_STORAGE_KEY,
  watchTagRules,
} from "../infrastructure/ui-settings-repository";
import {
  ChromeElevationBrowser,
  ChromeLifecycleBrowser,
  ChromeRenewalBrowser,
  coordinateSessionWorkspace,
  observeSessionListing,
  querySupportedTabs,
  registerMessageRouter,
  SHARED_SESSION_LISTING,
} from "./message-router";
import { probeLifecycleTabs } from "./lifecycle-observation";
import { RenewalCoordinator } from "../application/renewal-coordinator";
import { ChromeRenewalAlarms } from "../infrastructure/renewal-alarms";
import { ChromeStorageRenewalRuntimeRepository } from "../infrastructure/renewal-runtime-repository";
import { ChromeStorageRenewalOperationRepository } from "../infrastructure/renewal-operation-repository";
import { SplitProviderAuthRuntimeStore } from "../infrastructure/provider-auth-runtime-repository";
import { ChromeIdentityCenterRedirectCapture } from "../infrastructure/identity-center-redirect-capture";
import { ChromeStorageProviderSignInHistory } from "../infrastructure/provider-sign-in-history";
import { purgeDurableProviderAuth } from "../infrastructure/provider-auth-durable-purge";
import { PressAwaitingAuthorization } from "../application/press-awaiting-authorization";
import { attemptReport, localOnlyArea } from "../infrastructure/storage-areas";
import {
  extensionVersionOf,
  type ExtensionVersion,
} from "../domain/extension-version";
import {
  ChromeSessionActsRepository,
  ChromeSessionProviderDiagnosticsRepository,
  teeSessionActs,
} from "../infrastructure/provider-diagnostics-repository";
import { ChromeEntryDecisionLogRepository } from "../infrastructure/entry-decision-repository";
import { createProviderDiagnosticEvent } from "../domain/provider-diagnostics";
import { createDiagnosticStateGate } from "../domain/diagnostic-state-gate";
import { enabledProviderSources } from "../domain/provider-integration";
import { syncRefusalDiagnosticCode } from "../domain/sync-storage";
import { ChromeStorageProviderBootstrapRepository } from "../infrastructure/provider-bootstrap-repository";
import { ChromeStorageProviderIntegrationSettingsRepository } from "../infrastructure/provider-integration-settings-repository";
import { ChromeOffscreenScriptRunner } from "../infrastructure/chrome-offscreen-script-runner";
import { DEFAULT_SCRIPT_SOURCE } from "../domain/default-script";
import { CachedSourceScript } from "../application/cached-source-script";
import { ChromeStorageScriptCacheRepository } from "../infrastructure/script-cache-repository";
import { ChromeStorageScriptRepository } from "../infrastructure/script-repository";
import { ProviderRuntimeController } from "./provider-runtime-controller";
import { createProviderRefreshRecorder } from "../application/provider-refresh-recorder";
import { ChromeStorageProviderRefreshStateRepository } from "../infrastructure/provider-refresh-state-repository";
import { installDevRecordings } from "./dev-recordings";
import { createSyncStack } from "../infrastructure/sync-stack";
import { reportSlowSessionListsTo } from "../infrastructure/console-session-listing";
import { observeSyncChanges } from "../infrastructure/sync-change-watcher";
import { requestUpdateCheckOnce } from "../infrastructure/update-check";
import { ChromeStorageManualIniRepository } from "../infrastructure/manual-ini-repository";
import { StorageModeService } from "../application/storage-mode-service";
import { rebuildFromManualIni } from "../application/manual-ini-rebuild";
import {
  migrateToConfigFile,
  requireConfigFileMigration,
} from "../application/config-file-migration";
import { ChromeStorageConfigFileMigrationState } from "../infrastructure/config-file-migration-state";
import {
  importRetiredSync,
  RETIRED_SYNC_IMPORT_ATTEMPTS_KEY,
  RETIRED_SYNC_IMPORT_MARK_KEY,
} from "../application/retired-sync-import";
import { OrganizationCoordinator } from "../application/organization-coordinator";
import {
  ChromeStorageOrganizationRepository,
  watchManagedOrganization,
} from "../infrastructure/organization-repository";
import { readOrganizationObject } from "../infrastructure/organization-bucket-reader";
import { createProviderDiagnosticEvent as diagnosticEvent } from "../domain/provider-diagnostics";

const redirectCapture = new ChromeIdentityCenterRedirectCapture();

const LAST_CONSOLE_SLOT_KEY = "session.lastConsoleSlot";
const rememberConsoleSlot = (slotKey: IdentitySlotKey): void => {
  void chrome.storage.session
    .set({ [LAST_CONSOLE_SLOT_KEY]: slotKey })
    .catch(() => undefined);
};
const lastConsoleSlot = async (): Promise<IdentitySlotKey | null> => {
  try {
    const value = (await chrome.storage.session.get(LAST_CONSOLE_SLOT_KEY))[
      LAST_CONSOLE_SLOT_KEY
    ];
    return extractIdentitySlotKey(String(value ?? ""));
  } catch {
    return null;
  }
};

const entryDecisions = new ChromeEntryDecisionLogRepository();
const providerDiagnostics = teeSessionActs(
  new ChromeSessionProviderDiagnosticsRepository(),
  new ChromeSessionActsRepository(),
);
const diagnosticStates = createDiagnosticStateGate();

reportSlowSessionListsTo((code, elapsedMs) => {
  attemptReport(() =>
    providerDiagnostics.append(
      diagnosticEvent({
        at: Date.now(),
        providerId: "session-listing",
        area: "session",
        level: code === "CONSOLE_SESSION_LIST_SLOW" ? "info" : "error",
        detail: { elapsedMs, endpoint: "signin:sessions/v1/list" },
        code,
      }),
    ),
  );
});
if (__ARW_DEV_SURFACE__) installDevRecordings();

const syncStack = createSyncStack({
  onUpdateRequired: requestUpdateCheckOnce(() =>
    chrome.runtime.requestUpdateCheck(),
  ),
  onOverflow: (note) => {
    attemptReport(() =>
      providerDiagnostics.append(
        diagnosticEvent({
          at: Date.now(),
          providerId: "storage-sync",
          area: "storage",
          level: "error",
          code: syncRefusalDiagnosticCode(note.state),
          detail: { key: note.key, bytes: note.bytes },
        }),
      ),
    );
  },
});
const manualIni = new ChromeStorageManualIniRepository(syncStack.area);
const storageModes = new StorageModeService(
  syncStack.local,
  syncStack.store,
  syncStack.modes,
  providerDiagnostics,
);
const configurationUiSettings = new ChromeStorageUiSettingsRepository(
  syncStack.local,
);
const tagRules = cacheTagRules(
  async () => (await configurationUiSettings.read()).settings,
);
const configuration = new ConfigurationService(
  new ChromeStorageConfigurationRepository(),
  tagRules.read,
  async () => ({
    settings: await providerSettings.read(),
    manualIni: await manualIni.read(),
  }),
);
let reconcile: (tabId?: number) => void = () => {};
let usesPortalSession: (providerId: string) => boolean = () => false;

const tabLoaded = new TabLoadedRepository(
  localOnlyArea(chrome.storage.session),
);
const providerAuth = new SplitProviderAuthRuntimeStore(
  localOnlyArea(chrome.storage.session),
  localOnlyArea(chrome.storage.local),
  (event) => {
    if (event === "read-ok" || event === "read-empty") return;
    attemptReport(() =>
      providerDiagnostics.append(
        createProviderDiagnosticEvent({
          at: Date.now(),
          providerId: "storage-provider-auth",
          area: "auth",
          level: event === "write" ? "info" : "error",
          code: `RUNTIME_${event.toUpperCase().replaceAll("-", "_")}`,
        }),
      ),
    );
  },
  (providerId) => usesPortalSession(providerId),
);
const history = new ChromeStorageProviderSignInHistory();
void purgeDurableProviderAuth({
  local: chrome.storage.local,
  session: chrome.storage.session,
  history,
  indexedDb: globalThis.indexedDB,
  now: Date.now,
}).catch(() => undefined);
const providerSettings = new ChromeStorageProviderIntegrationSettingsRepository(
  syncStack.local,
);
const installedScript = new ChromeStorageScriptRepository(syncStack.area);
const sourceScript = new CachedSourceScript(
  new ChromeOffscreenScriptRunner({
    functionSource: async () =>
      (await installedScript.read())?.source ?? DEFAULT_SCRIPT_SOURCE,
    previousIni: async () => (await configuration.getActive())?.rawIni ?? "",
  }),
  new ChromeStorageScriptCacheRepository(),
  {
    scriptSha256: async () => (await installedScript.read())?.sha256 ?? null,
    providerSources: async () =>
      enabledProviderSources(await providerSettings.read()),
    manualIni: () => manualIni.read(),
  },
  providerDiagnostics,
);
const uiSettings = new ChromeStorageUiSettingsRepository(syncStack.local);
const consoleEnhancements = async (): Promise<ConsoleEnhancements> =>
  (await uiSettings.read()).settings.consoleEnhancements;
const refreshStates = new ChromeStorageProviderRefreshStateRepository();
const refreshRecorder = createProviderRefreshRecorder({
  settings: async () => {
    await providerRuntime.whenReady();
    return providerRuntime.publicSettings();
  },
  refresh: (providerId) => providerRuntime.refreshProvider(providerId),
  connected: (providerId) => providerRuntime.connectedForRefresh(providerId),
  maxAge: async () =>
    (await uiSettings.read()).settings.providerCacheMaxAgeMinutes,
  states: refreshStates,
});
const providerRuntime: ProviderRuntimeController =
  new ProviderRuntimeController(
    configuration,
    providerSettings,
    new ChromeStorageProviderBootstrapRepository(),
    providerAuth,
    sourceScript,
    manualIni,
    () => reconcile(),
    undefined,
    undefined,
    undefined,
    refreshRecorder,
    refreshStates,
    undefined,
    history,
  );
const organizationRepository = new ChromeStorageOrganizationRepository();
const organization = new OrganizationCoordinator({
  repository: organizationRepository,
  ui: uiSettings,
  providers: {
    read: () => providerRuntime.publicSettings(),
    save: (settings) => providerRuntime.saveSettings(settings),
  },
  roles: (providerId) =>
    providerRuntime.organizationRoleCredentials(providerId),
  assignedRoles: (providerId, accountId) =>
    providerRuntime.listAssignedRoles(providerId, accountId),
  readObject: readOrganizationObject,
  now: Date.now,
});
providerRuntime.onSignedIn((providerId) => {
  void organization.signedIn(providerId).catch(() => undefined);
});
providerRuntime.onSettingsChanged(() => {
  void organization.reassert().catch(() => undefined);
});
watchManagedOrganization(() => {
  void organization.refresh().catch(() => undefined);
});
usesPortalSession = (providerId) =>
  providerRuntime.usesPortalSession(providerId);
let markStarted = (): void => undefined;
const startup = new Promise<void>((resolve) => {
  markStarted = resolve;
});
const startOrganization = async (): Promise<void> => {
  await organization.start().catch(() => undefined);
  markStarted();
};
const retiredSyncImportFlag = new ChromeStorageLocalFlag(
  RETIRED_SYNC_IMPORT_MARK_KEY,
);
const retiredSyncImportMark = {
  read: () => retiredSyncImportFlag.readOrThrow(),
  write: () => retiredSyncImportFlag.write(),
};
const retiredSyncImport = importRetiredSync({
  mode: () => syncStack.mode(),
  readRetired: (key) => syncStack.store.readRetired(key),
  removeRetired: () => syncStack.store.removeRetired(),
  providers: providerSettings,
  settings: uiSettings,
  mark: retiredSyncImportMark,
  attempts: new ChromeStorageLocalCount(RETIRED_SYNC_IMPORT_ATTEMPTS_KEY),
});
void providerRuntime.initialize(retiredSyncImport).then(startOrganization);
void syncStack.updateRequired();
const pressesAwaitingSignIn = new PressAwaitingAuthorization(
  (target) => providerRuntime.authorizeIssuing(target),
  providerDiagnostics,
  Date.now,
);
const snapshotCommits = new SnapshotCommitOwner();
const currentExtensionVersion = (): ExtensionVersion | null =>
  extensionVersionOf(chrome.runtime.getManifest().version);
const sessions = new SessionService(
  new SessionReconciler(
    undefined,
    (drift) => {
      for (const item of drift)
        attemptReport(() =>
          providerDiagnostics.append(
            diagnosticEvent({
              at: Date.now(),
              providerId: "session-registry",
              area: "session",
              level: "info",
              code: SESSION_DRIFT_DIAGNOSTIC_CODE[item.kind],
              detail: { status: item.status ?? "none" },
            }),
          ),
        );
    },
    (fences) => {
      for (const fence of fences)
        attemptReport(() =>
          providerDiagnostics.append(
            diagnosticEvent({
              at: Date.now(),
              providerId: "session-registry",
              area: "session",
              level: "info",
              code: "SESSION_CONTINUITY_FENCED",
              detail: {
                slot:
                  differentiatorOf(fence.identitySlotKey) ??
                  fence.identitySlotKey,
                decision: "advance",
                code: fence.boundary.reason,
                observedBefore: fence.boundary.observedAt,
                observedAfter: fence.observedAt,
              },
            }),
          ),
        );
    },
  ),
  new ChromeStorageSessionRegistryRepository(snapshotCommits, undefined, {
    diagnostics: providerDiagnostics,
    currentExtensionVersion,
    diagnosticStates,
  }),
);
const elevationBrowser = new ChromeElevationBrowser(
  providerDiagnostics,
  undefined,
  () =>
    sessions
      .records()
      .filter(
        (record) =>
          transitionEvidenceOf(record).provenance === "original" &&
          record.status === "active",
      )
      .map((record) => record.identitySlotKey),
  SHARED_SESSION_LISTING,
);

elevationBrowser.enableSessionIssuing({
  issuer: (profileName) => providerRuntime.issuingFor(profileName),
  base: new ChromeStorageIdentityCenterBaseRepository(chrome.storage.local),
  region: (profileName) => providerRuntime.identityCenterRegionFor(profileName),
  portalShortcut: (providerId) => providerRuntime.portalShortcutFor(providerId),
  roleRefused: (providerId) => {
    void refreshRecorder.roleRefused(providerId).catch(() => undefined);
  },
});

elevationBrowser.observeSessionsWith(() => {
  SHARED_SESSION_LISTING.forget();
  return observeSessionListing(sessions, configuration);
});

const transitions = new ChromeStoragePendingTransitionRepository(
  undefined,
  providerDiagnostics,
);

const elevation = new ElevationCoordinator(
  configuration,
  sessions,
  transitions,
  elevationBrowser,
  undefined,
  undefined,
  uiSettings,
  providerDiagnostics,
);
const lifecycleBrowser = new ChromeLifecycleBrowser(
  Date.now,
  SHARED_SESSION_LISTING,
  async (profileName) => {
    const result = await elevation.reissue(profileName);
    if (result.ok)
      await sessions
        .serialize(() =>
          observeSessionListing(
            sessions,
            configuration,
            SHARED_SESSION_LISTING,
            Date.now,
            true,
          ),
        )
        .catch(() => undefined);
    return result;
  },
  (code) => {
    attemptReport(() =>
      providerDiagnostics.append(
        diagnosticEvent({
          at: Date.now(),
          providerId: "session-lifecycle",
          area: "switch",
          level: "error",
          code: "MANUAL_REISSUE_DECLINED",
          detail: { code },
        }),
      ),
    );
  },
  (profileName) => elevation.canReissue(profileName),
  pressesAwaitingSignIn,
  async () => (await uiSettings.read()).settings.consoleEnhancements,
);
const lifecycleActions = new ChromeStorageLifecycleActionRepository(
  undefined,
  providerDiagnostics,
);
void lifecycleActions.settleAbandonedSignIns();
const lifecycle = new SessionLifecycleCoordinator(
  configuration,
  sessions,
  new ChromeStorageLifecycleRepository(undefined, providerDiagnostics),
  new ChromeStorageRecoveryRepository(undefined, providerDiagnostics),
  lifecycleActions,
  uiSettings,
  lifecycleBrowser,
  Date.now,
  () => crypto.randomUUID(),
  browserUiLanguage,
  (code, detail) => {
    void providerDiagnostics
      .append(
        diagnosticEvent({
          at: Date.now(),
          providerId: "session-lifecycle",
          area: "session",
          level: "info",
          code,
          detail,
        }),
      )
      .catch(() => undefined);
  },
  (decisions) => {
    void entryDecisions.save(decisions).catch(() => undefined);
  },
  new ChromeSessionNotedOnceRepository(localOnlyArea(chrome.storage.session)),
);
const renewalBrowser = new ChromeRenewalBrowser(
  async () => {
    const result = await sessionService.serialize(() =>
      coordinateSessionWorkspace(
        sessionService,
        configuration,
        true,
        undefined,
        consoleEnhancements,
      ),
    );
    return result.availability === "supported"
      ? sessionService.latestSnapshot()
      : null;
  },
  SHARED_SESSION_LISTING,
  async (profileName) => {
    const result = await elevation.reissue(profileName);
    return result.ok
      ? { ok: true, expiresAt: result.expiresAt }
      : { ok: false, code: result.code };
  },
);
const renewal = new RenewalCoordinator(
  configuration,
  new ChromeStorageSessionRegistryRepository(snapshotCommits, undefined, {
    diagnostics: providerDiagnostics,
    currentExtensionVersion,
    diagnosticStates,
  }),
  new ChromeStorageRenewalRuntimeRepository(undefined, providerDiagnostics),
  new ChromeRenewalAlarms(),
  async () =>
    renewBeforeMs((await uiSettings.read()).settings.renewBeforeMinutes),
  renewalBrowser,
  new ChromeStorageRenewalOperationRepository(undefined, providerDiagnostics),
  Date.now,
  () => crypto.randomUUID(),
  (code, detail) => {
    void providerDiagnostics
      .append(
        diagnosticEvent({
          at: Date.now(),
          providerId: "session-renewal",
          area: "session",
          level: "info",
          detail,
          code,
        }),
      )
      .catch(() => undefined);
  },
);
export const sessionService = registerMessageRouter(
  configuration,
  {
    onConfigurationActivated: () => reconcile(),
    onSubmitEvidence: (tabId) =>
      observeIfNeeded(tabId, { kind: "evidence" }, () => reconcile(tabId)),
  },
  {
    sessions,
    elevation,
    lifecycle,
    renewal,
    provider: providerRuntime,
    organization,
    pressesAwaitingSignIn,
    manualIni,
    identityCenterBase: new ChromeStorageIdentityCenterBaseRepository(
      chrome.storage.local,
    ),
    onProviderObserved: () => {
      void refreshRecorder.refreshStale().catch(() => undefined);
    },
    onSwitchAwaitingConfirmation: (tabId) => confirmAfterSwitch(tabId),
    consoleEnhancements,
    lastConsoleSlot,
    nameSessions: (slots) => nameSessionsForChooser(slots),
    onContentFailure: (where, category) => {
      void providerDiagnostics
        .append(
          diagnosticEvent({
            at: Date.now(),
            providerId: "content-script",
            area: "session",
            level: "error",
            code: "CONTENT_SCRIPT_FAILED",
            detail: { phase: where, status: category },
          }),
        )
        .catch(() => undefined);
    },
  },
);
reconcile = (tabId?: number) => {
  void sessionService
    .serialize(async () =>
      coordinateSessionWorkspace(
        sessionService,
        configuration,
        true,
        tabId,
        consoleEnhancements,
        undefined,
        await tabLoaded.read(),
        await lastConsoleSlot(),
      ),
    )
    .then(async (result) => {
      const snapshot = sessionService.latestSnapshot();
      if (result.availability === "supported" && snapshot)
        await lifecycle.observeSnapshot(snapshot, result.freshCurrent?.tabId);
      if (tabId !== undefined && result.availability === "supported") {
        if (result.freshCurrent?.tabId === tabId) {
          await sessionService.serialize(() =>
            elevation.confirmConsoleObservation(
              result.freshCurrent as NonNullable<typeof result.freshCurrent>,
            ),
          );
          await lifecycle.confirmReentryResult(result.freshCurrent);
          await renewal.confirmObservedRenewal(
            result.freshCurrent.tabId,
            result.freshCurrent.identitySlotKey,
            result.freshCurrent.identity,
            result.freshCurrent.observedAt,
          );
        }
      }
      const lapsedAt = Date.now();
      const lapsed = await sessionService.lapseExpired(lapsedAt);
      await lifecycle.noteLapsed(lapsed, lapsedAt);
      await lifecycle.noteEndedUnlapsed(sessions.records(), lapsedAt);
      const tabs =
        tabId === undefined
          ? await querySupportedTabs()
          : [{ id: tabId, url: "" }];
      await probeLifecycleTabs(
        tabs.map((tab) => tab.id),
        lifecycleBrowser,
        lifecycle,
      );
      await renewal.reconcileAll();
      const wake = nextExpiryWake(sessions.records());
      if (wake === null) await chrome.alarms.clear(SESSION_EXPIRY_ALARM);
      else await chrome.alarms.create(SESSION_EXPIRY_ALARM, { when: wake });
    })
    .catch((error: unknown) => {
      void providerDiagnostics
        .append(
          diagnosticEvent({
            at: Date.now(),
            providerId: "session",
            area: "session",
            level: "error",
            code: "RECONCILE_FAILED",
            detail: {
              status: diagnosticErrorCategory(error),
              ...(tabId === undefined ? {} : { tabId }),
            },
          }),
        )
        .catch(() => undefined);
    });
};

const CONFIRMATION_ATTEMPTS = 10;
const CONFIRMATION_INTERVAL_MS = 700;
const confirmAfterSwitch = (tabId: number): void => {
  void (async () => {
    for (let attempt = 0; attempt < CONFIRMATION_ATTEMPTS; attempt += 1) {
      await new Promise((resolve) =>
        setTimeout(resolve, CONFIRMATION_INTERVAL_MS),
      );
      let waiting: boolean;
      try {
        waiting = (await transitions.readAll(Date.now())).some(
          (item) =>
            item.consoleTabId === tabId && item.state === "switch_submitted",
        );
      } catch {
        return;
      }
      if (!waiting) return;
      reconcile(tabId);
    }
  })();
};

const SIGNIN_CLAIM_ATTEMPTS = 6;
const SIGNIN_CLAIM_INTERVAL_MS = 400;
const claimSignInTab = async (tabId: number, url: string): Promise<void> => {
  let renewalAsked = await renewal.claimsTemporaryTab(tabId);
  const [claimedReentry] = await Promise.all([
    lifecycle.prepareManualReentryTab(tabId),
    renewalAsked
      ? renewal.prepareTemporaryTab(tabId, url)
      : Promise.resolve(false),
  ]);
  await sessionService.serialize(() =>
    coordinateSessionWorkspace(
      sessionService,
      configuration,
      true,
      undefined,
      consoleEnhancements,
    ),
  );
  let claimed =
    claimedReentry ||
    (sessionService.latestSnapshot()
      ? await lifecycle.submitAuthorizedRecovery(tabId)
      : false);
  await renewal.reconcileAll();
  for (
    let attempt = 1;
    !claimed && attempt < SIGNIN_CLAIM_ATTEMPTS;
    attempt += 1
  ) {
    await new Promise((resolve) =>
      setTimeout(resolve, SIGNIN_CLAIM_INTERVAL_MS),
    );
    if (!renewalAsked && (await renewal.claimsTemporaryTab(tabId))) {
      renewalAsked = true;
      claimed = await renewal.prepareTemporaryTab(tabId, url);
      if (claimed) return;
    }
    claimed =
      (await lifecycle.prepareManualReentryTab(tabId)) ||
      (await lifecycle.submitAuthorizedRecovery(tabId));
  }
};

const configFileMigrationState = new ChromeStorageConfigFileMigrationState();
const derivesProjectProvider = async (): Promise<boolean> =>
  !(await configFileMigrationState.pending().catch(() => true));
observeSyncChanges(syncStack.ledger, (keys) => {
  void (async () => {
    await storageModes.pullAll(keys);
    if (keys.includes("configuration.manualIni")) {
      const rawIni = await manualIni.read();
      if (rawIni !== null) await configuration.activateManual(rawIni);
      await rebuildFromManualIni(
        {
          settings: uiSettings,
          organization: () => organizationRepository.read(),
          providers: {
            read: () => providerSettings.read(),
            save: (settings) => providerRuntime.saveSettings(settings),
          },
          derivesProject: derivesProjectProvider,
        },
        rawIni,
      ).catch(() => undefined);
      await providerRuntime.recompose();
    }
    reconcile();
  })();
});

const dismissedPortals = new ChromeStorageDismissedPortalRepository();
const tabBadges = createTabBadges(
  chrome.action,
  async (url) =>
    (await offeredPortalOf(url, {
      detecting: async () =>
        (await uiSettings.read()).settings.detectOpenPortals,
      providers: async () => (await providerSettings.read()).providers,
      manualIni: () => manualIni.read(),
      dismissed: () => dismissedPortals.read(),
    })) !== null,
);
const scanTabBadges = (portalsOnly: boolean): void => {
  void chrome.tabs
    .query({})
    .then((tabs) => {
      const open = tabs.filter((tab) => tab.incognito === false);
      return portalsOnly
        ? tabBadges.reflectPortalTabs(open)
        : tabBadges.reflectAll(open);
    })
    .catch(() => undefined);
};
scanTabBadges(false);
const PORTAL_OFFER_KEYS = [
  DISMISSED_PORTALS_STORAGE_KEY,
  UI_SETTINGS_STORAGE_KEY,
  "configuration.manualIni",
  "configuration.provider.settings",
];
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (
    areaName === "sync" ||
    (areaName === "local" && PORTAL_OFFER_KEYS.some((key) => key in changes))
  )
    scanTabBadges(true);
});
chrome.runtime.onInstalled.addListener(() => {
  void chrome.storage.local
    .set({ "extension.loadedAt": Date.now() })
    .catch(() => undefined);
});
chrome.runtime.onInstalled.addListener(() => void redirectCapture.ensure());
chrome.runtime.onInstalled.addListener(() => void manualIni.read());
chrome.runtime.onStartup.addListener(() => void redirectCapture.ensure());
const activate = async (text: string): Promise<boolean> => {
  if (!(await manualIni.writable())) return false;
  const result = await configuration.activateManual(text);
  if (!result.ok) return false;
  await manualIni.write(text).catch(() => undefined);
  await providerRuntime.recompose().catch(() => undefined);
  reconcile();
  return true;
};
const migrateConfigFile = (): Promise<unknown> =>
  migrateToConfigFile({
    readIni: () => manualIni.read(),
    settings: uiSettings,
    providers: {
      read: () => providerSettings.read(),
      save: (settings) => providerRuntime.saveSettings(settings),
    },
    activate,
    state: configFileMigrationState,
  });
void startup.then(migrateConfigFile);
chrome.runtime.onInstalled.addListener(() => {
  void startup.then(() =>
    addDefaultTagRules({
      settings: uiSettings,
      write: {
        store: uiSettings,
        appliedIni: () => manualIni.read(),
        activate,
      },
      mark: new ChromeStorageLocalFlag(DEFAULT_TAG_RULES_MARK_KEY),
    }),
  );
});
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason !== "update") return;
  void startup.then(() =>
    migrateConsoleDefaults(details.previousVersion, {
      settings: uiSettings,
      write: {
        store: uiSettings,
        appliedIni: () => manualIni.read(),
        activate,
      },
      organization: () => organizationRepository.read(),
      mark: new ChromeStorageLocalFlag(CONSOLE_DEFAULTS_MIGRATION_MARK_KEY),
    }),
  );
  void requireConfigFileMigration(
    details.previousVersion,
    configFileMigrationState,
  )
    .then(() => startup)
    .then(migrateConfigFile);
});
const listenForPermissionGrants = (): void => {
  try {
    chrome.permissions.onAdded.addListener(() => void redirectCapture.ensure());
  } catch {
    return;
  }
};
listenForPermissionGrants();
const keepWarm = startKeepWarm({
  ping: () => chrome.runtime.getPlatformInfo(),
  queryState: (seconds) => chrome.idle.queryState(seconds),
});
chrome.idle.onStateChanged.addListener((state) => {
  keepWarm.observe(state);
});
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === SESSION_EXPIRY_ALARM) {
    void reconcile();
    return;
  }
  if (alarm.name.startsWith("arw-renewal:"))
    void renewal.handleAlarm(alarm.name);
});

const tabGroupBrowser = chromeTabGroupBrowser();
type WantedTitle =
  | { title: string; ours: ReadonlySet<string> }
  | {
      title: null;
      reason: Extract<TabGroupOutcome, { placed: false }>["reason"];
    };

const wantedTabGroupTitle = async (url: string): Promise<WantedTitle> => {
  if (!(await consoleEnhancements()).tabGrouping)
    return { title: null, reason: "not-enabled" };
  const slotKey = extractIdentitySlotKey(url);
  if (!slotKey) return { title: null, reason: "not-a-session-tab" };
  const record = sessions
    .records()
    .find((item) => item.identitySlotKey === slotKey);
  const accountId = accountOfSlotHost(url) ?? record?.identity.accountId;
  if (!accountId) return { title: null, reason: "account-unnamed" };
  const profiles = Object.values(
    (await configuration.getActive())?.graph.profilesByName ?? {},
  );
  const namesByAccount = new Map<string, string>();
  for (const account of new Set(profiles.map((item) => item.accountRef))) {
    if (!account) continue;
    const name = accountNameFor({
      namesWritten: profiles
        .filter((item) => item.accountRef === account)
        .map((item) => item.accountName),
      accountAlias:
        account === accountId ? (record?.identity.accountName ?? null) : null,
    });
    if (name) namesByAccount.set(account, name);
  }
  const mine = namesByAccount.get(accountId);
  if (!mine) return { title: null, reason: "account-unnamed" };
  const titles = uniqueTabGroupTitles([...namesByAccount.values()]);
  const title = titles.get(mine);
  return title
    ? { title, ours: new Set(titles.values()) }
    : { title: null, reason: "account-unnamed" };
};

const nameSessionsForChooser = async (
  slots: ReadonlyArray<string>,
): Promise<ReadonlyArray<{ slot: string; name: string }>> => {
  if (!(await consoleEnhancements()).sessionChooserNames) return [];
  const records = sessions.records();
  const profiles = Object.values(
    (await configuration.getActive())?.graph.profilesByName ?? {},
  );
  const named: Array<{ slot: string; name: string }> = [];
  for (const slot of slots) {
    const record = records.find(
      (item) => item.identitySlotKey === `console.aws.amazon.com|${slot}`,
    );
    const accountId = slot.slice(0, 12);
    const name =
      (record ? identifiedProfileName(record) : null) ??
      accountNameFor({
        namesWritten: profiles
          .filter((item) => item.accountRef === accountId)
          .map((item) => item.accountName),
        accountAlias: record?.identity.accountName ?? null,
      });
    if (name) named.push({ slot, name });
  }
  return named;
};

const placeTab = (tabId: number, url: string): void => {
  void wantedTabGroupTitle(url)
    .then(async (wanted) => {
      const groupingChanged = diagnosticStates.changed(
        "tab-grouping",
        wanted.title === null && wanted.reason === "not-enabled"
          ? "not-enabled"
          : "enabled",
      );
      const outcome =
        wanted.title === null
          ? ({ placed: false, reason: wanted.reason } as const)
          : await placeTabInGroup(
              tabGroupBrowser,
              tabId,
              wanted.title,
              wanted.ours,
            );
      if (outcome.placed && outcome.moved)
        void providerDiagnostics
          .append(
            diagnosticEvent({
              at: Date.now(),
              providerId: "session-tab-groups",
              area: "session",
              level: "info",
              code: "TAB_REGROUPED",
              detail: { tabId },
            }),
          )
          .catch(() => undefined);
      if (
        !outcome.placed &&
        outcome.reason !== "already-filed" &&
        (outcome.reason !== "not-enabled" || groupingChanged)
      ) {
        void providerDiagnostics
          .append(
            diagnosticEvent({
              at: Date.now(),
              providerId: "session-tab-groups",
              area: "session",
              level: "info",
              code: "TAB_NOT_GROUPED",
              detail: { code: outcome.reason, tabId },
            }),
          )
          .catch(() => undefined);
      }
    })
    .catch(() => undefined);
};

const adoptConsoleTabs = (): Promise<number[]> =>
  adoptOpenTabs(
    {
      query: async () =>
        (await chrome.tabs.query({})).filter((tab) => tab.incognito === false),
      ping: (tabId) =>
        chrome.tabs.sendMessage(tabId, {
          protocolVersion: 1,
          requestId: "adopt-probe",
          type: "CONSOLE_OBSERVATION_REQUEST",
        }),
      inject: async (tabId, file) => {
        await chrome.scripting.executeScript({
          target: { tabId },
          files: [file],
        });
      },
    },
    (url) =>
      extractIdentitySlotKey(url) !== null || consoleSessionKey(url) !== null,
    "console-content-script.js",
  );

const sweepTabGroups = (): void => {
  void chrome.tabs
    .query({})
    .then((tabs) =>
      placeOpenTabs(
        tabGroupBrowser,
        tabs.filter((tab) => tab.incognito === false),
        async (url) => {
          const wanted = await wantedTabGroupTitle(url);
          return wanted.title === null
            ? null
            : { title: wanted.title, ours: wanted.ours };
        },
      ),
    )
    .catch(() => undefined);
};
void adoptConsoleTabs()
  .then(() => reconcile())
  .finally(() => sweepTabGroups());
chrome.storage.onChanged.addListener((changes) => {
  if (!(UI_SETTINGS_STORAGE_KEY in changes)) return;
  sweepTabGroups();
  void organization.reassert().catch(() => undefined);
});
watchTagRules((rules) => {
  tagRules.set(rules);
  reconcile();
});

const isElsewhere = (url: string | undefined): boolean =>
  typeof url === "string" && !isAwsTabUrl(url);

chrome.tabs.onAttached.addListener((tabId) => {
  void chrome.tabs
    .get(tabId)
    .then((tab) => {
      if (tab.incognito !== false) return;
      if (typeof tab.url === "string" && isAwsTabUrl(tab.url))
        placeTab(tabId, tab.url);
    })
    .catch(() => undefined);
});

const tabAddresses = new Map<number, TabSessionAddress>();
const bindingOf = (tabId: number): TabSessionBinding => ({
  was: tabAddresses.get(tabId) ?? { kind: "unknown" },
  claimed: sessions.records().some((record) => record.tabIds.includes(tabId)),
});
const noteWhyObserved = (reason: SessionObservationReason): void => {
  void providerDiagnostics
    .append(
      diagnosticEvent({
        at: Date.now(),
        providerId: "session-observation",
        area: "session",
        level: "info",
        code: "SESSION_OBSERVED",
        detail: { decision: reason },
      }),
    )
    .catch(() => undefined);
};
const observeIfNeeded = (
  tabId: number,
  event: SessionObservationEvent,
  observe: () => void,
): void => {
  const verdict = needsSessionObservation(bindingOf(tabId), event);
  if (event.kind !== "evidence")
    tabAddresses.set(tabId, tabSessionAddress(event.url));
  if (!verdict.observe) return;
  noteWhyObserved(verdict.reason);
  observe();
};

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (tab.incognito !== false) return;
  const url = changeInfo.url ?? tab.url;
  const elsewhere = isElsewhere(url);
  if (elsewhere && !changeInfo.url) return;
  if (elsewhere && (url === undefined || portalStartUrlOf(url) === null))
    void tabBadges.clearShown(tabId);
  else if (elsewhere || changeInfo.url || changeInfo.status === "complete")
    void tabBadges.reflect(tabId, tab.url);
  if (changeInfo.url) void lifecycle.cleanupTab(tabId, changeInfo.url);
  if (changeInfo.status === "complete" && url) {
    if (isSupportedSwitchRoleUrl(url)) {
      void claimSignInTab(tabId, url);
      return;
    }
  }
  if (
    changeInfo.url &&
    url &&
    !isSupportedSwitchRoleUrl(url) &&
    !extractIdentitySlotKey(url)
  )
    void renewal.cancelTemporaryTab(tabId, "reauth-required");
  if (!(changeInfo.status === "complete" || changeInfo.url)) return;
  const sessionUrl = url && consoleSessionKey(url) !== null ? url : null;
  if (sessionUrl) {
    if (changeInfo.status === "complete")
      void tabLoaded.note(tabId, Date.now());
    placeTab(tabId, sessionUrl);
    noteConsolePresence(sessionUrl);
  }
  observeIfNeeded(tabId, { kind: "navigated", url }, () =>
    sessionUrl ? reconcile(tabId) : reconcile(),
  );
});
const noteConsolePresence = (url: string | undefined): void => {
  if (typeof url !== "string") return;
  const slotKey = extractIdentitySlotKey(url);
  if (!slotKey) return;
  rememberConsoleSlot(slotKey);
  void renewal.noteUsed(slotKey).catch(() => undefined);
  void renewal.renewIfOverdue(slotKey).catch(() => undefined);
};

chrome.tabs.onActivated.addListener(({ tabId }) => {
  void chrome.tabs
    .get(tabId)
    .then((tab) => {
      if (tab.incognito !== false) return;
      if (isElsewhere(tab.url)) {
        if (typeof tab.url === "string" && portalStartUrlOf(tab.url) !== null)
          void tabBadges.reflect(tabId, tab.url);
        return;
      }
      void tabBadges.reflect(tabId, tab.url);
      observeIfNeeded(tabId, { kind: "activated", url: tab.url }, () => {
        noteConsolePresence(tab.url);
        void lifecycle
          .reloadSiblingOnActivation(tabId)
          .finally(() => reconcile(tabId));
      });
    })
    .catch(() => undefined);
});
chrome.windows?.onFocusChanged.addListener((windowId) => {
  if (windowId === chrome.windows.WINDOW_ID_NONE) return;
  void chrome.tabs
    .query({ active: true, windowId })
    .then((tabs) => {
      for (const tab of tabs) {
        const id = tab.id;
        if (typeof id !== "number") continue;
        if (tab.incognito !== false) continue;
        if (isElsewhere(tab.url)) continue;
        observeIfNeeded(id, { kind: "focusReturned", url: tab.url }, () =>
          noteConsolePresence(tab.url),
        );
      }
    })
    .catch(() => undefined);
});
chrome.tabs.onRemoved.addListener((tabId) => {
  const ours = bindingOf(tabId).claimed;
  tabAddresses.delete(tabId);
  void tabLoaded.forget(tabId);
  void Promise.all([
    lifecycle.cleanupTab(tabId),
    renewal.cancelTemporaryTab(tabId),
  ]).finally(() => {
    if (ours) reconcile();
  });
});
