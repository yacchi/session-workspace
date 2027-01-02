import type { SignedInUser } from "./domain/identity-center-authorization";
import type { ProviderAuthSummary } from "./shared/provider-integration-messages";
import { resolveUiLocale } from "./domain/ui-settings";
import { browserUiLanguage } from "./infrastructure/browser-language";
import { attachScriptHighlight } from "./application/script-editor-highlight";
import { createIniLinks } from "./application/ini-links";
import { attachIniHighlight } from "./application/ini-editor-highlight";
import { attachIniPasteGuard } from "./application/ini-paste-guard-control";
import { createScriptTypesPanel } from "./application/script-types-panel";
import { organizationBucketOrigin } from "./domain/organization-location";
import { organizationCopy } from "./application/organization-copy";
import {
  createOrganizationSettingsSection,
  organizationSectionAvailable,
} from "./application/organization-settings-section";
import { createOrganizationSetupCodeField } from "./application/organization-setup-code-field";
import {
  createOrganizationSetupView,
  type OrganizationFlowView,
} from "./application/organization-setup-view";
import { createOrganizationCheckView } from "./application/organization-check-view";
import { createSitePreviewView } from "./application/site-preview-view";
import { createSiteShareView } from "./application/site-share-view";
import type { SetupPorts } from "./application/organization-setup-flow";
import type { OrganizationDocument } from "./domain/organization-document";
import {
  requestedSetupLinkOf,
  setupLinkPage,
  setupLinkSectionOf,
  type SetupLink,
} from "./domain/setup-link-page";
import {
  sendOrganizationCheckRequest,
  sendOrganizationRequest,
} from "./shared/organization-messages";
import { sendSiteBridgePageRequest } from "./shared/site-bridge-messages";
import {
  applyOrganizationAndConnect,
  connectConfigurationProvider,
  readProviderConnections,
  type ApplyConnectOutcome,
} from "./application/organization-apply-connect";
import { ChromeOptionalHostPermissionGateway } from "./application/s3-host-permission";
import {
  ChromeStorageProviderIntegrationSettingsRepository,
  watchProviderSettings,
} from "./infrastructure/provider-integration-settings-repository";
import {
  ChromeStorageOrganizationRepository,
  watchOrganizationRecord,
} from "./infrastructure/organization-repository";
import {
  EMPTY_ORGANIZATION_RECORD,
  organizationMarks,
  type OrganizationRecord,
} from "./domain/organization-record";
import {
  discoveredOrganizationOffers,
  iniOrganizationOffers,
} from "./application/organization-offers";
import type { ParsedIni } from "./domain/ini";
import "./options.css";
import {
  createProviderDiagnosticsSection,
  createProviderStatusPanel,
} from "./application/provider-status-panel";
import {
  formatConfigurationDiagnostic,
  formatStorageBytes,
  describeProviderTerminal,
  failureText,
  providerCopy,
  providerEntryDisplayName,
  providerMessageFailureCode,
  sendProviderMessage,
  sendProviderMessageWithRetry,
} from "./application/provider-ui";
import type { Locale } from "./domain/locale";
import { createProviderListSection } from "./application/provider-list-section";
import { draftWithAddedSection } from "./domain/ini-draft";
import { requestedPortalOf } from "./domain/portal-tab-session";
import { createHostAccessSection } from "./application/host-access-section";
import { createUpdateNoticeSection } from "./application/update-notice";
import { ChromeHostPermissionLedger } from "./application/host-permission-ledger";
import {
  ELEVATION_PROTOCOL_VERSION,
  SESSION_DETAILS_PAGE,
  validateResponse,
  type ElevationRequest,
  type Response,
} from "./shared/messages";
import {
  IDENTITY_CENTER_BASE_MESSAGE,
  validateIdentityCenterBaseResponse,
} from "./shared/identity-center-base-messages";
import type { IdentityCenterBase } from "./domain/console-federation";
import {
  MANUAL_PROVIDER_ID,
  PROVIDER_INTEGRATION_SCHEMA_VERSION,
  enabledProviderSources,
  providersTagging,
  providerEntryOf,
  providerEntryTags,
  type ProviderEntry,
  type ProviderIntegrationSettings,
} from "./domain/provider-integration";
import {
  ChromeStorageUiSettingsRepository,
  watchTagRules,
} from "./infrastructure/ui-settings-repository";
import {
  createThemeController,
  prefersDarkQuery,
} from "./application/theme-controller";
import { createAppearanceSettingsSection } from "./application/appearance-settings-section";
import { createConsoleSettingsSection } from "./application/console-settings-section";
import { createSessionSettingsSection } from "./application/session-settings-section";
import {
  createSettingsIniNotes,
  type SettingsIniChangeFailure,
} from "./application/settings-ini-notes";
import {
  persistSettingsChange,
  type SettingsChangeOutcome,
  type SettingsWritePorts,
} from "./application/settings-change";
import {
  pullSettingsIni,
  reportLinksOf,
} from "./application/manual-settings-refresh";
import {
  chromeSessionDetailsWindowApi,
  createSessionDetailsOpener,
} from "./application/session-details-window";
import { popupCopy } from "./application/popup-localization";
import { observeThemePreference } from "./infrastructure/theme-preference-source";
import {
  DEFAULT_UI_SETTINGS,
  type TagRuleSettings,
  type UiSettings,
} from "./domain/ui-settings";
import {
  providerFetchEvent,
  redactAssistantEvent,
  signInEvents,
  signInFailedEvent,
  type AssistantEvent,
  type AssistantEventSource,
} from "./application/assistant-event";
import { ChromeSessionProviderDiagnosticsRepository } from "./infrastructure/provider-diagnostics-repository";
import { createStateReportSection } from "./application/state-report-section";
import { collectStateReport } from "./application/state-report";
import {
  probeWorker,
  createRestartButton,
  workerUnresponsiveText,
} from "./application/worker-liveness";
import { ChromeStorageSessionRegistryReader } from "./infrastructure/session-registry-repository";
import { consoleSessionKey } from "./domain/session";
import {
  ChromeStorageManualIniRepository,
  MANUAL_INI_STORAGE_KEY,
} from "./infrastructure/manual-ini-repository";
import { migrateS3ProfileKeys } from "./domain/s3-profile-migration";
import {
  fillConfigFile,
  type ConfigFileFillOutcome,
} from "./application/config-file-fill";
import { ChromeStorageConfigFileFillRepository } from "./infrastructure/config-file-fill-repository";
import { ChromeStorageConfigFileMigrationState } from "./infrastructure/config-file-migration-state";
import { ChromeStorageLocalFlag } from "./infrastructure/local-flag-repository";
import { RETIRED_SYNC_IMPORT_MARK_KEY } from "./application/retired-sync-import";
import { createSyncStack } from "./infrastructure/sync-stack";
import { observeSyncChanges } from "./infrastructure/sync-change-watcher";
import { StorageModeService } from "./application/storage-mode-service";
import { createStorageModePanel } from "./application/storage-mode-panel";
import { readScriptCacheStatus } from "./application/cached-source-script";
import { ChromeStorageScriptCacheRepository } from "./infrastructure/script-cache-repository";
import { releaseUrl } from "./application/release-link";
import { createGuideLink } from "./application/guide-link";
import { createOptionsHelp } from "./application/options-help";
import {
  createOptionsSectionShell,
  type OptionsSectionLabels,
} from "./application/options-section-shell";
import {
  DEFAULT_OPTIONS_SECTION,
  requestedSectionOf,
} from "./domain/options-section";
import { ChromeStorageOptionsSectionRepository } from "./infrastructure/options-section-repository";
import {
  DEFAULT_SCRIPT_SOURCE,
  isDefaultScriptSource,
} from "./domain/default-script";
import { ScriptService } from "./application/script-service";
import { createEffectiveConfigurationSection } from "./application/effective-configuration-section";
import { createTagsSettingsSection } from "./application/tags-settings-section";
import { createScriptPreviewPanel } from "./application/script-preview-panel";
import { createScriptAiMessagePanel } from "./application/script-ai-message-panel";
import { buildScriptAiMessage } from "./application/script-ai-message";
import {
  buildAgentPrompt,
  createAgentCredentials,
} from "./application/script-agent-bridge";
import { createAgentSessionController } from "./application/script-agent-session";
import {
  clearAgentAttachment,
  readAgentAttachment,
  writeAgentAttachment,
} from "./application/script-agent-attachment";
import {
  agentInspectReply,
  buildAgentContextReply,
  buildAssistantPreviewReply,
  effectiveProfilesOf,
  expectationFailuresReply,
} from "./application/assistant-reply";
import {
  diffEffectiveConfiguration,
  type AdoptResult,
  type AgentProposal,
  type EffectiveDelta,
} from "./application/assistant-proposal";
import {
  ScriptPreview,
  scriptPreviewSources,
} from "./application/script-preview";
import { ScriptInspection } from "./application/script-inspection";
import {
  cacheTagRules,
  ConfigurationService,
  inspectConfiguration,
} from "./application/configuration-service";
import { MAX_SCRIPT_SOURCE_BYTES, sha256Hex } from "./domain/script";
import {
  buildEffectiveConfiguration,
  profileNamesOfIni,
  profileNamesOfSource,
  type EffectiveConfiguration,
  type EffectiveContribution,
} from "./domain/effective-configuration";
import type { Diagnostic } from "./domain/diagnostics";
import {
  iniProfileNames,
  locateIniLine,
  locateIniProfile,
} from "./domain/ini-location";
import {
  appliedManualTextOf,
  createManualProviderLink,
  createManualProviderRefresh,
  manualConfigurationOf,
  type ManualProviderRefreshPorts,
} from "./application/manual-provider-refresh";
import type { WorkflowGraph } from "./domain/configuration";
import { ChromeStorageConfigurationRepository } from "./infrastructure/storage-repository";
import { ChromeStorageScriptRepository } from "./infrastructure/script-repository";
import { ChromeStorageDismissedPortalRepository } from "./infrastructure/dismissed-portal-repository";
import {
  ChromeStorageProfileUsageRepository,
  PROFILE_USAGE_STORAGE_KEY,
} from "./infrastructure/profile-usage-repository";
import { SandboxScriptAdapter } from "./infrastructure/sandbox-script-adapter";
import { SandboxFrame } from "./infrastructure/sandbox-frame";

const root = document.querySelector("main");
if (!root) throw new Error("Options root missing");

const theme = createThemeController({
  root: document.documentElement,
  media: prefersDarkQuery(),
});

let locale: Locale = "en";
const copy = () => providerCopy(locale);

const header = document.createElement("header");
header.className = "options-header";
const heading = document.createElement("h1");
header.append(heading);
root.append(header);

const sectionLabels = (): OptionsSectionLabels => {
  const text = copy();
  return {
    menu: text.optionsMenu,
    proposalMark: text.optionsProposalMark,
    sections: {
      appearance: text.sectionAppearance,
      providers: text.sectionProvider,
      manual: text.sectionManual,
      tags: text.sectionTags,
      script: text.sectionScript,
      effective: text.sectionEffective,
      assistant: text.sectionAssistant,
      storage: text.sectionStorage,
      organization: organizationCopy(locale).title,
      diagnostics: text.sectionDiagnostics,
    },
  };
};
const rememberedSection = new ChromeStorageOptionsSectionRepository();
const shell = createOptionsSectionShell({
  labels: sectionLabels(),
  onSelect: (section) => {
    void rememberedSection.write(section);
    if (section === "script") scriptTypes.remeasure();
    if (section === "tags") void tags.refresh();
  },
});
shell.setAvailable("organization", false);
root.append(shell.element);
const versionNote = document.createElement("p");
versionNote.className = "options-version";
const versionLink = document.createElement("a");
versionLink.href = releaseUrl(chrome.runtime.getManifest().version);
versionLink.target = "_blank";
versionLink.rel = "noopener noreferrer";
versionNote.append(versionLink);
const updateNotice = createUpdateNoticeSection({
  document,
  locale: () => locale,
});
versionNote.append(updateNotice.element);
void updateNotice.load();
shell.side.append(versionNote);
if (__ARW_DEV_SURFACE__) {
  void (async () => {
    const { createDevSurface } = await import("./application/dev-surface");
    document.body.append(
      createDevSurface({
        document,
        setRecordings: async (recordings) => {
          if (recordings === null)
            await chrome.storage.session.remove("dev.recordings");
          else
            await chrome.storage.session.set({ "dev.recordings": recordings });
        },
        startDirectSwitch: async (targetProfileName) => {
          const asked = await chrome.windows
            .getCurrent()
            .then((window) => window.id ?? null)
            .catch(() => null);
          if (asked === null) return { ok: false, code: "UNSUPPORTED_SENDER" };
          return new Promise((resolve) => {
            chrome.runtime.sendMessage(
              {
                protocolVersion: ELEVATION_PROTOCOL_VERSION,
                requestId: `dev-${Date.now()}`,
                windowId: asked,
                type: "START_DIRECT_SWITCH",
                payload: { targetProfileName },
              } satisfies ElevationRequest,
              (response: { ok?: boolean; code?: string } | undefined) =>
                resolve({
                  ok: response?.ok === true,
                  code: response?.code,
                }),
            );
          });
        },
      }).element,
    );
  })();
}

const settingsIniNotes = createSettingsIniNotes({ locale });
const appearance = createAppearanceSettingsSection({
  locale,
  theme: theme.preference(),
  onThemeChange: (preference) => {
    theme.set(preference);
    void persistUiSettings({ theme: preference });
  },
  onLocaleChange: (next) => {
    locale = resolveUiLocale(next, browserUiLanguage());
    applyLocale();
    void persistUiSettings({ locale: next });
  },
});
shell.panelOf("appearance").append(appearance.element);

const session = createSessionSettingsSection({
  locale,
  lifecycleAutomationEnabled: DEFAULT_UI_SETTINGS.lifecycleAutomationEnabled,
  sameAccountSwitching: DEFAULT_UI_SETTINGS.sameAccountSwitching,
  sameAccountEntry: DEFAULT_UI_SETTINGS.sameAccountEntry,
  onLifecycleAutomationChange: (enabled) => {
    void persistUiSettings({ lifecycleAutomationEnabled: enabled });
  },
  onSameAccountSwitchingChange: (enabled) => {
    void persistUiSettings({ sameAccountSwitching: enabled });
  },
  onSameAccountEntryChange: (entry) => {
    void persistUiSettings({ sameAccountEntry: entry });
  },
});
shell.panelOf("appearance").append(session.element);
shell.panelOf("appearance").append(settingsIniNotes.element("session"));

const consoleSettings = createConsoleSettingsSection({
  locale,
  consoleEnhancements: DEFAULT_UI_SETTINGS.consoleEnhancements,
  onConsoleEnhancementsChange: (value) => {
    void persistUiSettings({ consoleEnhancements: value });
  },
});
const hostAccess = createHostAccessSection({
  locale,
  ledger: new ChromeHostPermissionLedger(),
});
shell.panelOf("appearance").append(consoleSettings.element);
shell.panelOf("appearance").append(settingsIniNotes.element("appearance"));
shell.panelOf("appearance").append(hostAccess.element);
void hostAccess.refresh();

const providerList = createProviderListSection({
  locale,
  detectOpenPortals: DEFAULT_UI_SETTINGS.detectOpenPortals,
  onDetectOpenPortalsChange: (detect) => {
    void persistUiSettings({ detectOpenPortals: detect });
  },
  providerCacheMaxAge: DEFAULT_UI_SETTINGS.providerCacheMaxAgeMinutes,
  onProviderCacheMaxAgeChange: (value) => {
    void persistUiSettings({ providerCacheMaxAgeMinutes: value });
  },
  onSave: async (providers) => {
    const saved = await saveProviders(providers);
    if (saved !== null) void announce({ type: "saved", item: "providers" });
    return saved;
  },
  onManualWriteBack: (text) => writeManualBack(text),
  onListAssignedRoles: async (providerId, accountId) => {
    try {
      const response = await sendProviderMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "LIST_ASSIGNED_ROLES",
        payload: { providerId, accountId },
      });
      return response?.assignedRoles ?? null;
    } catch {
      return null;
    }
  },
  onListAssignedAccounts: async (providerId) => {
    try {
      const response = await sendProviderMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "LIST_ASSIGNED_ACCOUNTS",
        payload: { providerId },
      });
      return response?.assignedAccounts ?? null;
    } catch {
      return null;
    }
  },
  onSelect: (providerId) => {
    panel.selectProvider(providerId);
  },
  onConnect: () => {
    void panel.connect();
  },
  onConnectGranted: () => panel.connectGranted(),
  onDisconnect: () => {
    void panel.disconnect();
  },
  onRefreshProvider: async (providerId) => {
    panel.selectProvider(providerId);
    const outcome = await panel.refreshProvider(providerId);
    void announceFetch(providerId, outcome.ok, outcome.code, "user");
    return outcome;
  },
  onRefreshSettled: () => panel.settle(),
  onRetryLoad: () => {
    void panel.load();
  },
  onListTabUrls: async () =>
    (await chrome.tabs.query({})).flatMap((tab) =>
      typeof tab.url === "string" ? [tab.url] : [],
    ),
  portalDismissals: new ChromeStorageDismissedPortalRepository(),
});
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible")
    void providerList.refreshPortalTabs();
});
shell.panelOf("providers").append(providerList.element);
shell.panelOf("providers").append(providerList.settingsElement);
shell.panelOf("providers").append(settingsIniNotes.element("providers"));
const organizationHosts = new ChromeOptionalHostPermissionGateway();
const applyOrganization = async (
  document: OrganizationDocument,
  checkedAt: number,
): Promise<ApplyConnectOutcome> => {
  const outcome = await applyOrganizationAndConnect(
    {
      requestOrigins: (origins) => organizationHosts.request(origins),
      approve: async (at) =>
        (
          await sendOrganizationRequest({
            protocolVersion: 1,
            requestId: crypto.randomUUID(),
            type: "ORGANIZATION_APPROVE",
            payload: { checkedAt: at },
          })
        )?.ok === true,
      readConnections: readProviderConnections,
      connect: connectConfigurationProvider,
    },
    document,
    checkedAt,
  );
  if (outcome.applied) void panel.settle();
  return outcome;
};
const organizationSection = createOrganizationSettingsSection({
  locale,
  send: sendOrganizationRequest,
  apply: applyOrganization,
  onOpenScript: (source) => {
    fillScriptEditor(source);
    renderScriptSaveable();
    shell.select("script");
  },
  onOpenSetup: (payload) => {
    openSetupInPlace(payload);
  },
});
shell.panelOf("organization").append(organizationSection.element);

let shownFlow: {
  view: OrganizationFlowView;
  section: ReturnType<typeof setupLinkSectionOf>;
} | null = null;
const removeFlow = (): void => {
  if (shownFlow === null) return;
  const { view, section } = shownFlow;
  shownFlow = null;
  view.stop();
  view.element.remove();
  if (section === "organization")
    shell.panelOf(section).replaceChildren(organizationSection.element);
};
const closeFlow = (): void => {
  removeFlow();
  renderOrganization();
};
const readStoredSettings = async (): Promise<{
  ui: UiSettings;
  providers: ProviderIntegrationSettings;
} | null> => {
  const { settings: ui, malformed } = await uiSettings.read();
  return malformed
    ? null
    : { ui, providers: await providerSettingsStore.read() };
};
const flowPorts: SetupPorts = {
  readProviders: async () =>
    (await readProviderConnections())?.settings ?? null,
  saveProviders: async (settings) =>
    (await saveProviders(settings.providers)) !== null,
  connect: async (providerId) => {
    const connected = await connectConfigurationProvider(providerId);
    void panel.settle();
    return connected;
  },
  requestOrigins: (origins) => organizationHosts.request(origins),
  send: sendOrganizationRequest,
  readRecord: () => organizationRepository.read(),
  watchRecord: (onChange) => watchOrganizationRecord(onChange),
  apply: (document, checkedAt) => {
    const outcome = applyOrganization(document, checkedAt);
    organizationSection.followApply(outcome);
    return outcome;
  },
  installedScriptSha256: async () => (await scriptStore.read())?.sha256 ?? null,
  readManualIni: () => manualIniStore.readState(),
  writeManualIni: async (text) => {
    const stored = (await manualIniStore.read()) ?? "";
    return writeManualBack(text, (draft) =>
      draftWithAddedSection(draft, stored, text),
    );
  },
  openSetupLink: (payload) => {
    openSetupInPlace(payload);
  },
  close: closeFlow,
};
const createFlowView = ({ kind, payload }: SetupLink): OrganizationFlowView => {
  switch (kind) {
    case "setup":
      return createOrganizationSetupView({
        locale,
        fragment: payload,
        ports: flowPorts,
      });
    case "check":
      return createOrganizationCheckView({
        locale,
        fragment: payload,
        ports: {
          readProviders: flowPorts.readProviders,
          readConnections: readProviderConnections,
          requestOrigins: flowPorts.requestOrigins,
          check: sendOrganizationCheckRequest,
          openSetupInNewTab: (portal) => {
            void chrome.tabs.create({
              url: chrome.runtime.getURL(
                setupLinkPage({ kind: "setup", payload: portal }),
              ),
            });
          },
          close: closeFlow,
        },
      });
    case "share":
      return createSiteShareView({
        locale,
        ports: {
          isPending: async () =>
            (
              await sendSiteBridgePageRequest({
                type: "SITE_BRIDGE_SHARE_CHECK",
                ticket: payload,
              })
            ).ok,
          readSettings: readStoredSettings,
          approve: async (document) =>
            (
              await sendSiteBridgePageRequest({
                type: "SITE_BRIDGE_SHARE_APPROVE",
                ticket: payload,
                document,
              })
            ).ok,
          decline: async () =>
            (
              await sendSiteBridgePageRequest({
                type: "SITE_BRIDGE_SHARE_DECLINE",
                ticket: payload,
              })
            ).ok,
          close: closeFlow,
        },
      });
    case "preview":
      return createSitePreviewView({
        locale,
        ports: {
          takeDraft: async () =>
            (
              await sendSiteBridgePageRequest({
                type: "SITE_BRIDGE_DRAFT_TAKE",
                id: payload,
              })
            ).document ?? null,
          readState: async () => {
            const settings = await readStoredSettings();
            if (settings === null) return null;
            const graph = (await configurationStore.read())?.graph ?? null;
            return {
              ...settings,
              graph,
              contributions: await effectiveContributions(
                graph,
                undefined,
                settings.providers,
              ),
            };
          },
          close: closeFlow,
        },
      });
  }
};
const openFlow = (link: SetupLink, options?: { focus: boolean }): void => {
  removeFlow();
  const section = setupLinkSectionOf(link);
  const view = createFlowView(link);
  shownFlow = { view, section };
  const host = shell.panelOf(section);
  if (section === "organization") host.replaceChildren(view.element);
  else host.prepend(view.element);
  renderOrganization();
  shell.select(section, options);
  host.scrollTop = 0;
  void view.start();
};
const openSetupInPlace = (payload: string): void => {
  openFlow({ kind: "setup", payload }, { focus: true });
};
const setupCodeField = createOrganizationSetupCodeField({
  locale,
  onOpenSetup: openSetupInPlace,
});

const panelHost = document.createElement("div");
providerList.element.append(panelHost);

interface Field {
  caption: HTMLSpanElement;
  help: HTMLParagraphElement;
  error: HTMLParagraphElement;
}
const fields = new Map<HTMLElement, Field>();
const field = (id: string, control: HTMLTextAreaElement): HTMLDivElement => {
  control.id = id;
  const wrapper = document.createElement("div");
  wrapper.className = "options-field";
  const label = document.createElement("label");
  label.htmlFor = id;
  const caption = document.createElement("span");
  label.append(caption, control);
  const help = document.createElement("p");
  help.id = `${id}-help`;
  help.className = "field-help";
  const error = document.createElement("p");
  error.id = `${id}-error`;
  error.className = "field-error";
  error.setAttribute("role", "alert");
  control.setAttribute("aria-describedby", `${help.id} ${error.id}`);
  wrapper.append(label, help, error);
  fields.set(control, { caption, help, error });
  return wrapper;
};
const showFieldError = (control: HTMLElement, message: string | null): void => {
  const entry = fields.get(control);
  if (!entry) return;
  entry.error.textContent = message ?? "";
  if (message) control.setAttribute("aria-invalid", "true");
  else control.removeAttribute("aria-invalid");
};

const scriptSection = document.createElement("section");
scriptSection.className = "options-section";
scriptSection.setAttribute("aria-labelledby", "options-script-title");
const scriptTitle = document.createElement("h2");
scriptTitle.id = "options-script-title";
const scriptGuide = createGuideLink(locale, "customize#script");
const scriptTitleRow = document.createElement("div");
scriptTitleRow.className = "options-row";
scriptTitleRow.append(scriptTitle, scriptGuide.element);
scriptSection.append(scriptTitleRow);
const scriptNotice = document.createElement("p");
scriptNotice.id = "options-script-notice";
scriptNotice.className = "options-intro options-row";
const scriptNoticeText = document.createElement("span");
scriptNotice.append(scriptNoticeText);
scriptSection.append(scriptNotice);
let lastPreview: {
  attempted: string;
  result: Awaited<ReturnType<ScriptPreview["run"]>>;
} | null = null;
const assistantEntry = document.createElement("button");
assistantEntry.id = "options-script-assistant";
assistantEntry.type = "button";
assistantEntry.addEventListener("click", () => {
  aiMessagePanel.setTarget("script");
  shell.select("assistant");
});
scriptNotice.append(assistantEntry);
let proposalPending = false;
let requestPending = false;
const paintAssistantMark = (): void =>
  shell.setMark("assistant", proposalPending || requestPending);

const aiMessagePanel = createScriptAiMessagePanel({
  locale,
  writeText: (message) => navigator.clipboard.writeText(message),
  build: async (includeValues) => {
    const input = await readScriptInput().catch(() => null);
    const failed =
      lastPreview !== null && !lastPreview.result.ok ? lastPreview : null;
    return buildScriptAiMessage({
      includeValues,
      browserLanguage: chrome.i18n.getUILanguage(),
      currentScript: scriptEditor.value,
      diagnostic:
        failed && !failed.result.ok
          ? {
              code: failed.result.code,
              detail: failed.result.detail,
              forCurrentScript: failed.attempted === scriptEditor.value,
            }
          : null,
      input,
    });
  },
  current: {
    manualIni: () => iniEditor.value,
    script: () => scriptEditor.value,
  },
  onEvent: (event) => {
    void announce(event);
  },
  onProposalChange: (change) => {
    proposalPending = change === "arrived";
    paintAssistantMark();
  },
  onRequestChange: (pending) => {
    requestPending = pending;
    paintAssistantMark();
  },
  onSignIn: (providerId) => {
    panel.selectProvider(providerId);
    void panel.connect();
  },
  adopters: {
    manualIni: async (rawIni) => {
      const result = await activateManualConfiguration(rawIni);
      await refreshEffective();
      return result;
    },
    script: async (source) => {
      const result = await saveScript(source);
      if (result.ok) {
        fillScriptEditor(source);
        void previewPanel.run();
      }
      await Promise.allSettled([diagnostics.refresh(), refreshEffective()]);
      return result;
    },
  },
  agent: {
    start: async (target) => {
      const credentials = createAgentCredentials();
      await navigator.clipboard.writeText(
        buildAgentPrompt({
          target,
          browserLanguage: chrome.i18n.getUILanguage(),
          config: {
            ...credentials,
            origin: `chrome-extension://${chrome.runtime.id}`,
          },
        }),
      );
      agentSession.start(credentials);
    },
    stop: () => agentSession.stop(),
    resume: () => agentSession.resume(),
  },
});
shell.panelOf("assistant").append(aiMessagePanel.element);
const scriptSaveHint = document.createElement("p");
scriptSaveHint.id = "options-script-save-hint";
scriptSaveHint.className = "field-help";
const scriptDirty = document.createElement("p");
scriptDirty.id = "options-script-dirty";
scriptDirty.className = "field-help options-unsaved";
scriptDirty.hidden = true;
let installedScriptSource: string | null = null;
let previewedSource: string | null = null;
const renderScriptSaveable = (): void => {
  const text = copy();
  const ready =
    previewedSource !== null && previewedSource === scriptEditor.value;
  saveScriptButton.disabled = !ready;
  scriptSaveHint.hidden = ready;
  scriptSaveHint.textContent = text.scriptSaveNeedsTrial;
};

const renderScriptDirty = (): void => {
  scriptDirty.textContent = copy().scriptUnsaved;
  scriptDirty.hidden =
    installedScriptSource === null ||
    scriptEditor.value === installedScriptSource;
};

const scriptEditor = document.createElement("textarea");
scriptEditor.rows = 18;
scriptEditor.spellcheck = false;
const scriptEditorField = field("provider-script", scriptEditor);
scriptEditorField.className = "options-field";
const scriptWorkbench = document.createElement("div");
scriptWorkbench.className = "script-workbench";
const scriptTypes = createScriptTypesPanel({
  locale,
});
scriptWorkbench.append(scriptEditorField, scriptTypes.element);
scriptSection.append(scriptWorkbench);
const scriptSize = document.createElement("span");
scriptSize.id = "provider-script-size";
scriptSize.className = "script-size";
const scriptCaptionLabel = document.createElement("span");
{
  const scriptField = fields.get(scriptEditor);
  scriptField?.caption.classList.add("script-caption");
  scriptField?.caption.append(scriptCaptionLabel, scriptSize);
}

const renderScriptSize = (): void => {
  const bytes = new TextEncoder().encode(scriptEditor.value).byteLength;
  scriptSize.textContent = copy().scriptSize(
    formatStorageBytes(bytes),
    formatStorageBytes(MAX_SCRIPT_SOURCE_BYTES),
    Math.min(999, Math.round((bytes / MAX_SCRIPT_SOURCE_BYTES) * 100)),
  );
  scriptSize.classList.toggle(
    "script-size-over",
    bytes > MAX_SCRIPT_SOURCE_BYTES,
  );
};
scriptEditor.addEventListener("input", () => {
  renderScriptSize();
  renderScriptDirty();
  renderScriptSaveable();
  aiMessagePanel.refreshProposal();
});
const scriptHighlight = attachScriptHighlight(scriptEditor);
{
  const frame = scriptEditor.parentElement;
  if (frame) scriptTypes.followHeightOf(frame);
}
const fillScriptEditor = (source: string): void => {
  scriptEditor.value = source;
  renderScriptSize();
  renderScriptDirty();
  scriptHighlight.refresh();
  aiMessagePanel.refreshProposal();
};
const scriptActions = document.createElement("div");
scriptActions.className = "options-actions";
const saveScriptButton = document.createElement("button");
saveScriptButton.id = "provider-script-save";
saveScriptButton.type = "button";
const restoreScriptButton = document.createElement("button");
restoreScriptButton.id = "provider-script-restore";
restoreScriptButton.type = "button";
restoreScriptButton.addEventListener("click", () => {
  if (
    scriptEditor.value.trim().length > 0 &&
    !isDefaultScriptSource(scriptEditor.value) &&
    !window.confirm(copy().scriptRestoreConfirm)
  )
    return;
  fillScriptEditor(DEFAULT_SCRIPT_SOURCE);
  renderScriptSize();
  setScriptStatus(copy().scriptIsDefault);
  scriptEditor.focus();
});
scriptActions.append(saveScriptButton, restoreScriptButton);
scriptSection.append(scriptActions);
scriptSection.append(scriptSaveHint);
scriptSection.append(scriptDirty);
const scriptStatus = document.createElement("p");
scriptStatus.id = "options-script-status";
scriptStatus.className = "options-status";
scriptStatus.setAttribute("role", "status");
scriptStatus.setAttribute("aria-live", "polite");
scriptSection.append(scriptStatus);
const setScriptStatus = (text: string, alert = false): void => {
  scriptStatus.textContent = text;
  scriptStatus.setAttribute("role", alert ? "alert" : "status");
};
const scriptPreviewHost = document.createElement("div");
scriptSection.append(scriptPreviewHost);

shell.panelOf("script").append(scriptSection);

const manual = document.createElement("section");
manual.className = "options-section";
manual.setAttribute("aria-labelledby", "options-manual-title");
const manualTitle = document.createElement("h2");
manualTitle.id = "options-manual-title";
const manualHelp = createOptionsHelp("options-help-manual", []);
const manualTitleRow = document.createElement("div");
manualTitleRow.className = "options-row";
manualTitleRow.append(manualTitle, manualHelp.element);
const manualIntro = document.createElement("p");
manualIntro.id = "ini-help";
manualIntro.className = "options-intro";
manual.append(manualTitleRow, manualIntro);
const manualLabel = document.createElement("label");
manualLabel.htmlFor = "ini";
manual.append(manualLabel);
const iniEditor = document.createElement("textarea");
iniEditor.id = "ini";
iniEditor.rows = 14;
iniEditor.className = "options-editor";
iniEditor.spellcheck = false;
iniEditor.setAttribute(
  "aria-describedby",
  "ini-help options-help-manual-text ini-status",
);
manual.append(iniEditor);
const iniLinks = createIniLinks({
  readIni: () => manualIniStore.read(),
  providers: () => currentProviderEntries() ?? [],
  tagRules: async () => (await tagRulesCache.read()).tagRules,
  changed: () => iniHighlight.refresh(),
});
const iniHighlight = attachIniHighlight(iniEditor, {
  isLinked: iniLinks.isLinked,
  mark: () => copy().configFileSyncedMark,
});
const iniPasteGuard = attachIniPasteGuard(iniEditor, {
  isLinked: iniLinks.isLinked,
  text: () => ({
    kept: copy().configFilePasteKept,
    undo: copy().configFilePasteUndo,
  }),
});
manual.append(iniPasteGuard.element);
let shownManualIni = "";
const setIniEditorText = (value: string): void => {
  iniEditor.value = value;
  shownManualIni = iniEditor.value;
  iniHighlight.refresh();
  iniPasteGuard.withdraw();
};
const manualStatus = document.createElement("p");
manualStatus.id = "ini-status";
manualStatus.setAttribute("role", "status");
manualStatus.setAttribute("aria-live", "polite");
manual.append(manualStatus);
const manualDiagnostics = document.createElement("ul");
manualDiagnostics.id = "ini-diagnostics";
manualDiagnostics.className = "diagnostics-log manual-diagnostics";
manualDiagnostics.setAttribute("aria-live", "polite");
manual.append(manualDiagnostics);
const renderManualDiagnostics = (
  all: readonly Diagnostic[],
  rejected = false,
): void => {
  const text = iniEditor.value;
  const declared = new Set(iniProfileNames(text));
  const items = rejected
    ? all
    : all.filter(
        (item) => item.profile !== undefined && declared.has(item.profile),
      );
  manualDiagnostics.replaceChildren(
    ...items.map((item) => {
      const entry = document.createElement("li");
      const tied = item.profile !== undefined && declared.has(item.profile);
      const where = tied
        ? item.line === undefined
          ? locateIniProfile(text, item.profile ?? "", item.key)
          : locateIniLine(text, item.line)
        : item.line === undefined
          ? null
          : locateIniLine(text, item.line);
      const button = document.createElement("button");
      button.type = "button";
      button.className = "manual-diagnostic";
      button.textContent = where
        ? `${copy().manualDiagnosticLine(String(where.line))} ${formatConfigurationDiagnostic(locale, item)}`
        : formatConfigurationDiagnostic(locale, item);
      button.disabled = where === null;
      if (where)
        button.addEventListener("click", () => {
          iniEditor.focus();
          iniEditor.setSelectionRange(where.start, where.end);
          const lineHeight =
            iniEditor.scrollHeight / (text.split("\n").length || 1);
          iniEditor.scrollTop = Math.max(0, (where.line - 3) * lineHeight);
        });
      entry.append(button);
      return entry;
    }),
  );
};
const manualActions = document.createElement("div");
manualActions.className = "options-actions";
const activateConfiguration = document.createElement("button");
activateConfiguration.id = "config-activate";
activateConfiguration.type = "button";
manualActions.append(activateConfiguration);
manual.append(manualActions);
shell.panelOf("manual").append(manual);
iniEditor.addEventListener("input", () => {
  aiMessagePanel.refreshProposal();
});

const syncStack = createSyncStack();
const manualIniStore = new ChromeStorageManualIniRepository(syncStack.area);
const providerSettingsStore =
  new ChromeStorageProviderIntegrationSettingsRepository(syncStack.local);
const storageModes = new StorageModeService(
  syncStack.local,
  syncStack.store,
  syncStack.modes,
  new ChromeSessionProviderDiagnosticsRepository(),
);
const sandboxFrame = new SandboxFrame();
const scriptStore = new ChromeStorageScriptRepository(syncStack.area);
const configurationUiSettings = new ChromeStorageUiSettingsRepository(
  syncStack.local,
);
const tagRulesCache = cacheTagRules(
  async () => (await configurationUiSettings.read()).settings,
);
const configurationStore = new ChromeStorageConfigurationRepository();
const configurationService = new ConfigurationService(
  configurationStore,
  tagRulesCache.read,
);
const scriptExecutor = new SandboxScriptAdapter(
  window,
  sandboxFrame,
  undefined,
  undefined,
  new ChromeSessionProviderDiagnosticsRepository(),
);
const scriptService = new ScriptService(
  configurationService,
  scriptStore,
  scriptExecutor,
);

const scriptCache = new ChromeStorageScriptCacheRepository();
const profileUsageStore = new ChromeStorageProfileUsageRepository();
const storagePanel = createStorageModePanel({
  locale,
  loadBudget: () => storageModes.budget(),
  onSwitch: (mode) => storageModes.switchTo(mode),
  loadScriptCache: () =>
    readScriptCacheStatus(scriptCache, enabledProviderSources(latestSettings)),
});
shell.panelOf("storage").append(storagePanel.element);

const diagnostics = createProviderDiagnosticsSection({ locale });
shell.panelOf("diagnostics").append(diagnostics.element);

const stateReport = createStateReportSection({
  locale,
  collect: () =>
    collectStateReport({
      local: chrome.storage.local,
      session: chrome.storage.session,
      product: {
        version: chrome.runtime.getManifest().version,
        revision: __ARW_PRODUCT_REVISION__,
        commit: __ARW_VCS_REVISION__,
        modified: __ARW_VCS_MODIFIED__,
      },
      now: Date.now,
      worker: () => probeWorker(),
      serviceWorker: async () => {
        const registration = navigator.serviceWorker?.getRegistration();
        if (registration === undefined) return "unknown";
        return (await registration) ? "present" : "absent";
      },
      inspectStore: new ChromeStorageSessionRegistryReader(),
      iniLinks: async () =>
        reportLinksOf(
          await manualIniStore.read(),
          (await uiSettings.read()).settings.tagRules,
        ),
      providers: async () => {
        try {
          const response = await sendProviderMessageWithRetry({
            protocolVersion: 1,
            requestId: crypto.randomUUID(),
            type: "GET_PROVIDER_STATUS",
            payload: {},
          });
          if (!response) return null;
          const settings = response.settings?.providers ?? [];
          const auths = response.auths ?? [];
          const refreshes = response.refreshes ?? [];
          return settings.map((provider) => {
            const auth = auths.find((item) => item.providerId === provider.id);
            const refresh = refreshes.find(
              (item) => item.providerId === provider.id,
            );
            return {
              id: provider.id,
              name: provider.name,
              kind: provider.kind,
              enabled: provider.enabled,
              method: auth?.method ?? null,
              authState: auth?.authState ?? null,
              originsGranted: auth?.originsGranted ?? null,
              expiresAt: auth?.expiresAt ?? null,
              phase: auth?.phase ?? null,
              failureCode: auth?.failureCode ?? null,
              fetch: refresh
                ? {
                    lastAttemptAt: refresh.lastAttemptAt,
                    lastOutcome: refresh.lastOutcome,
                    lastSuccessAt: refresh.lastSuccessAt,
                    lastFailureCode: refresh.lastFailureCode,
                  }
                : null,
              derivedFrom: provider.kind === "s3" ? provider.derivedFrom : null,
              tags: providerEntryTags(provider),
            };
          });
        } catch {
          return null;
        }
      },
      tabs: async () => {
        const all = await chrome.tabs.query({}).catch(() => []);
        const groups = new Map<number, string>();
        for (const group of await chrome.tabGroups
          .query({})
          .catch(() => [] as chrome.tabGroups.TabGroup[]))
          if (group.title) groups.set(group.id, group.title);
        const here = await chrome.storage.session
          .get("session.lastConsoleSlot")
          .then((value) => value["session.lastConsoleSlot"])
          .catch(() => undefined);
        return {
          open: all.length,
          here: typeof here === "string" ? here : null,
          console: all.flatMap((tab) => {
            const slot =
              typeof tab.url === "string" ? consoleSessionKey(tab.url) : null;
            return typeof tab.id === "number" && slot !== null
              ? [
                  {
                    id: tab.id,
                    slot,
                    group: groups.get(tab.groupId ?? -1) ?? null,
                  },
                ]
              : [];
          }),
        };
      },
    }),
  writeClipboard: (value) => navigator.clipboard.writeText(value),
  whenTheReaderReturns: (comeBack) => {
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible") comeBack();
    });
    window.addEventListener("focus", () => comeBack());
  },
  saveFile: (name, value) => {
    const url = URL.createObjectURL(
      new Blob([value], { type: "text/plain;charset=utf-8" }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  },
});
shell.panelOf("diagnostics").append(stateReport.element);

const openSessionDetails = createSessionDetailsOpener(
  chromeSessionDetailsWindowApi,
  chrome.runtime.getURL(SESSION_DETAILS_PAGE),
);
const sessionDetailsSection = document.createElement("section");
sessionDetailsSection.id = "options-session-details-section";
sessionDetailsSection.className = "options-section";
sessionDetailsSection.setAttribute(
  "aria-labelledby",
  "options-session-details-title",
);
const sessionDetailsTitle = document.createElement("h2");
sessionDetailsTitle.id = "options-session-details-title";
const sessionDetailsIntro = document.createElement("p");
sessionDetailsIntro.className = "options-intro";
const sessionDetailsActions = document.createElement("div");
sessionDetailsActions.className = "options-actions";
const sessionDetails = document.createElement("button");
sessionDetails.type = "button";
sessionDetails.id = "options-session-details";
sessionDetails.addEventListener("click", () => {
  void openSessionDetails().catch(() => undefined);
});
sessionDetailsActions.append(sessionDetails);
sessionDetailsSection.append(
  sessionDetailsTitle,
  sessionDetailsIntro,
  sessionDetailsActions,
);
shell.panelOf("diagnostics").append(sessionDetailsSection);

const effectiveContributions = async (
  graph: WorkflowGraph | null,
  proposedManualIni?: string | null,
  settings: ProviderIntegrationSettings | null = latestSettings,
): Promise<EffectiveContribution[]> => {
  const contributions: EffectiveContribution[] = [];
  const manualIni =
    proposedManualIni === undefined
      ? await manualIniStore.read()
      : proposedManualIni;
  if (manualIni)
    contributions.push({
      sourceId: MANUAL_PROVIDER_ID,
      kind: "manual",
      profileNames: profileNamesOfIni(manualIni),
    });
  for (const source of await scriptCache.readSources(
    enabledProviderSources(settings),
  ))
    contributions.push({
      sourceId: source.providerId,
      kind: "provider",
      profileNames: profileNamesOfIni(source.sourceText),
    });
  const known = new Set(
    (settings?.providers ?? []).map((provider) => provider.id),
  );
  const declared = new Map<string, string[]>();
  for (const profile of Object.values(graph?.profilesByName ?? {})) {
    const sourceId = profile.arwSource;
    if (sourceId === null || !known.has(sourceId)) continue;
    declared.set(sourceId, [
      ...(declared.get(sourceId) ?? []),
      profile.profileName,
    ]);
  }
  for (const [sourceId, profileNames] of declared)
    contributions.push({ sourceId, kind: "provider", profileNames });
  return contributions;
};

let workerUnresponsive = false;
const rejectionDiagnostics = async (): Promise<Diagnostic[]> => {
  if (workerUnresponsive) return [];
  try {
    const response = await sendProviderMessage({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "GET_PROVIDER_DIAGNOSTICS",
      payload: {},
    });
    return response?.configurationDiagnostics ?? [];
  } catch {
    return [];
  }
};

const projectConfiguration = async (
  graph: WorkflowGraph | null,
  revision: number | null,
  manualIni?: string | null,
): Promise<EffectiveConfiguration> =>
  buildEffectiveConfiguration({
    graph: graph && (await configurationService.applyTagRules(graph)),
    revision,
    contributions: await effectiveContributions(graph, manualIni),
    rejections: await rejectionDiagnostics(),
    usage: await profileUsageStore.read(),
  });

const sourceLabel = (sourceId: string): string => {
  const text = copy();
  if (sourceId === MANUAL_PROVIDER_ID) return text.effectiveOriginManual;
  const entry = latestSettings
    ? providerEntryOf(latestSettings, sourceId)
    : null;
  return entry
    ? providerEntryDisplayName(text, entry)
    : text.effectiveOriginUnknown(sourceId);
};

const effective = createEffectiveConfigurationSection({
  locale,
  sourceLabel,
  load: async () => {
    const active = await configurationService.getActive();
    return projectConfiguration(
      active?.graph ?? null,
      active?.revision ?? null,
    );
  },
  columns: DEFAULT_UI_SETTINGS.effectiveColumns,
  onColumnsChange: (columns) => {
    void persistUiSettings({ effectiveColumns: columns });
  },
});
shell.panelOf("effective").append(effective.element);
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !(PROFILE_USAGE_STORAGE_KEY in changes)) return;
  void effective.refresh();
});
let tagRuleSettings: TagRuleSettings = DEFAULT_UI_SETTINGS;
const rememberTagRuleSettings = (next: TagRuleSettings): void => {
  tagRuleSettings = {
    tagRules: next.tagRules,
    preferTagColor: next.preferTagColor,
  };
  tagRulesCache.set(tagRuleSettings);
  effective.setTagRules(tagRuleSettings.tagRules);
};
const adoptTagRuleSettings = (next: TagRuleSettings): void => {
  rememberTagRuleSettings(next);
  void iniLinks.refresh();
  void effective.refresh();
  void tags.refresh();
};
let ownTagWrites = 0;
const persistTagSettings = async (
  patch: Partial<TagRuleSettings>,
): Promise<void> => {
  ownTagWrites += 1;
  try {
    await persistUiSettings(patch);
  } finally {
    ownTagWrites -= 1;
  }
};
watchTagRules((settings) => {
  if (ownTagWrites > 0) return;
  adoptTagRuleSettings(settings);
  tags.setRules(settings.tagRules);
  tags.setPreferTagColor(settings.preferTagColor);
});

let latestSettings: ProviderIntegrationSettings | null = null;
const tags = createTagsSettingsSection({
  locale,
  rules: DEFAULT_UI_SETTINGS.tagRules,
  preferTagColor: DEFAULT_UI_SETTINGS.preferTagColor,
  loadProfiles: async () =>
    Object.values(
      (await configurationService.getActive())?.graph.profilesByName ?? {},
    ),
  providersTagging: (tag) => providersTagging(latestSettings, tag),
  onRulesChange: (rules) => {
    adoptTagRuleSettings({ ...tagRuleSettings, tagRules: rules });
    void persistTagSettings({ tagRules: rules });
  },
  onPreferTagColorChange: (preferTagColor) => {
    adoptTagRuleSettings({ ...tagRuleSettings, preferTagColor });
    void persistTagSettings({ preferTagColor });
  },
});
shell.panelOf("tags").append(tags.element);
shell.panelOf("tags").append(settingsIniNotes.element("tags"));

const refreshEffective = async (): Promise<void> => {
  await Promise.allSettled([effective.refresh(), tags.refresh()]);
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !("configuration.active" in changes)) return;
  void refreshEffective();
});

const scriptSourcesWith = (manualIni?: string | null) =>
  scriptPreviewSources({
    repository: scriptCache,
    providerSources: async () => enabledProviderSources(latestSettings),
    savedManualIni: () => manualIniStore.read(),
    previousIni: async () =>
      (await configurationService.getActive())?.rawIni ?? "",
    manualIni,
    settings: () => latestSettings,
  });
const readScriptInput = (manualIni?: string | null) =>
  scriptSourcesWith(manualIni).read();
const scriptPreview = new ScriptPreview(scriptExecutor, scriptSourcesWith());
const scriptInspection = new ScriptInspection(
  scriptExecutor,
  scriptSourcesWith(),
);
const previewPanel = createScriptPreviewPanel({
  locale,
  sourceLabel,
  run: async () => {
    const attempted = scriptEditor.value;
    lastPreview = {
      attempted,
      result: {
        ok: false,
        code: "SCRIPT_SANDBOX_UNAVAILABLE",
        detail: null,
      },
    };
    const result = await scriptPreview.run(attempted);
    previewedSource = result.ok ? attempted : null;
    renderScriptSaveable();
    const view = result.ok
      ? await projectConfiguration(result.graph, null)
      : null;
    lastPreview = { attempted, result };
    return { result, view };
  },
});
scriptActions.prepend(previewPanel.runButton);
scriptPreviewHost.append(previewPanel.element);

const effectiveDeltaOf = async (
  graph: WorkflowGraph,
  manualIni: string | undefined,
): Promise<EffectiveDelta | null> => {
  try {
    const active = await configurationService.getActive();
    const [before, after] = await Promise.all([
      projectConfiguration(active?.graph ?? null, active?.revision ?? null),
      projectConfiguration(graph, null, manualIni),
    ]);
    return diffEffectiveConfiguration(before, after);
  } catch {
    return null;
  }
};

let latestAuths: readonly ProviderAuthSummary[] = [];

const providerSignedInContext = (): Record<string, SignedInUser | null> =>
  Object.fromEntries(
    latestAuths.flatMap((auth) =>
      auth.providerId !== null && auth.method === "identity-center"
        ? [[auth.providerId, auth.signedIn ?? null]]
        : [],
    ),
  );

const currentProviderEntries = (): ProviderEntry[] | null =>
  latestSettings === null ? null : latestSettings.providers;

const readSignedIn = (): Promise<IdentityCenterBase | null> =>
  new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    chrome.runtime.sendMessage(
      { protocolVersion: 1, requestId, type: IDENTITY_CENTER_BASE_MESSAGE },
      (raw: unknown) => {
        const response = chrome.runtime.lastError
          ? null
          : validateIdentityCenterBaseResponse(raw, requestId);
        resolve(response?.ok === true ? response.base : null);
      },
    );
  });

const evaluateProposal = async (proposal: AgentProposal) => {
  const manualIni =
    proposal.manualIni === undefined
      ? null
      : inspectConfiguration(proposal.manualIni, "strict", true);
  const script =
    proposal.script ??
    (await scriptStore.read())?.source ??
    DEFAULT_SCRIPT_SOURCE;
  const scriptResult = await new ScriptPreview(
    scriptExecutor,
    scriptSourcesWith(proposal.manualIni),
  ).run(script);
  const delta = scriptResult.ok
    ? await effectiveDeltaOf(scriptResult.graph, proposal.manualIni)
    : null;
  return {
    manualIni,
    script: scriptResult,
    delta,
  };
};

const agentSession = createAgentSessionController({
  handlers: {
    context: async () => {
      const includeValues = aiMessagePanel.includeValues();
      const active = await configurationService.getActive().catch(() => null);
      return buildAgentContextReply({
        extensionVersion: chrome.runtime.getManifest().version,
        script: scriptEditor.value,
        input: await readScriptInput().catch(() => null),
        manualIni: iniEditor.value,
        settings: (await uiSettings.read()).settings,
        providers: currentProviderEntries(),
        effective: await projectConfiguration(
          active?.graph ?? null,
          active?.revision ?? null,
        ).catch(() => null),
        signedIn: await readSignedIn().catch(() => null),
        providerSignedIn: providerSignedInContext(),
        includeValues,
      });
    },
    inspect: async (script) =>
      agentInspectReply({
        includeValues: aiMessagePanel.includeValues(),
        run: async () => {
          const active = await configurationService.getActive();
          return scriptInspection.run(
            script,
            effectiveProfilesOf(
              await projectConfiguration(
                active?.graph ?? null,
                active?.revision ?? null,
              ),
            ),
          );
        },
      }),
    preview: async (proposal) => {
      const evaluated = await evaluateProposal(proposal);
      return buildAssistantPreviewReply({
        proposal,
        includeValues: aiMessagePanel.includeValues(),
        ...evaluated,
      });
    },
    apply: async (proposal) => {
      const evaluated = await evaluateProposal(proposal).catch(() => null);
      return aiMessagePanel.applyByAgent({
        proposal,
        delta: evaluated?.delta ?? null,
      });
    },
    refresh: async (providerId) => {
      const entries = currentProviderEntries() ?? [];
      const targets =
        providerId === null
          ? entries.filter((entry) => entry.enabled)
          : entries.filter((entry) => entry.id === providerId);
      if (providerId !== null && targets.length === 0)
        return { kind: "refresh", ok: false, code: "PROVIDER_NOT_FOUND" };
      const providers = [];
      for (const entry of targets) {
        const outcome = await panel.refreshProvider(entry.id);
        const profileCount = outcome.ok
          ? await providerProfileCount(entry.id)
          : undefined;
        providers.push({
          providerId: entry.id,
          ok: outcome.ok,
          ...(profileCount === undefined ? {} : { profileCount }),
          ...(outcome.code === null ? {} : { code: outcome.code }),
          ...(outcome.code === "AUTH_FAILED"
            ? { signInRequired: true, askedUser: true }
            : {}),
        });
        if (outcome.code === "AUTH_FAILED")
          aiMessagePanel.requestSignIn({
            providerId: entry.id,
            name: entry.name,
          });
        else if (outcome.ok) aiMessagePanel.clearSignIn(entry.id);
        await announceFetch(entry.id, outcome.ok, outcome.code, "ai");
      }
      await panel.settle();
      aiMessagePanel.noteAgentActivity(
        copy().aiAgentRefreshed(
          providers.filter((result) => result.ok).length,
          providers.length,
        ),
      );
      const expectations = expectationFailuresReply(
        await expectationFailuresOfCache(),
        aiMessagePanel.includeValues(),
      );
      return {
        kind: "refresh",
        ok: true,
        providers,
        ...(expectations === null ? {} : { expectations }),
      };
    },
  },
  onState: (state) => {
    aiMessagePanel.setAgentState(state);
    if (
      state.phase === "ended" &&
      (state.reason === "stopped" || state.reason === "expired")
    )
      void clearAgentAttachment(chrome.storage.session);
  },
  onAttachment: (attachment) => {
    void writeAgentAttachment(chrome.storage.session, attachment);
  },
  onConnectionLost: () => aiMessagePanel.revokeDelegation(),
});

const announce = (event: AssistantEvent): Promise<void> =>
  agentSession.notify(
    redactAssistantEvent(event, aiMessagePanel.includeValues()),
  );

void readAgentAttachment(chrome.storage.session, Date.now()).then(
  (attachment) => {
    if (attachment === null) return;
    const { port, secret, proof } = attachment;
    agentSession.restore({ port, secret, proof });
  },
  () => undefined,
);

const providerProfileCount = async (
  providerId: string,
): Promise<number | undefined> => {
  try {
    const active = await configurationService.getActive();
    return active === null
      ? undefined
      : profileNamesOfSource(active.graph, providerId).length;
  } catch {
    return undefined;
  }
};

const expectationFailuresOfCache = async (): Promise<string[]> =>
  (await scriptCache.readCache().catch(() => null))?.expectationFailures ?? [];

const announceFetch = async (
  providerId: string,
  ok: boolean,
  code: string | null,
  source: AssistantEventSource,
): Promise<void> => {
  const profileCount = ok ? await providerProfileCount(providerId) : undefined;
  const expectationFailures = ok
    ? await expectationFailuresOfCache()
    : undefined;
  await announce(
    providerFetchEvent({
      providerId,
      ok,
      code,
      profileCount,
      expectationFailures,
      source,
    }),
  );
};

const panel = createProviderStatusPanel({
  locale,
  onSettings: (settings) => adoptSettings(settings),
  onBusy: (busy) => {
    saveScriptButton.disabled = busy;
    providerList.setBusy(busy);
  },
  onAuths: (auths) => {
    const before = latestAuths;
    latestAuths = auths;
    providerList.setAuths(auths);
    for (const auth of auths)
      if (auth.providerId !== null && auth.authState === "connected")
        aiMessagePanel.clearSignIn(auth.providerId);
    for (const event of signInEvents(before, auths)) void announce(event);
  },
  onSignInFailed: (providerId, code) => {
    void announce(signInFailedEvent({ providerId, code }));
  },
  onRefreshes: (refreshes) => providerList.setRefreshes(refreshes),
  onStatus: (text, alert) => providerList.setStatus(text, alert),
  onSettingsUnavailable: (code) => providerList.setUnreadable(code),
  onOperationSettled: async () => {
    await diagnostics.refresh();
    await refreshEffective();
  },
});
panelHost.append(panel.element);

let savedManualConfiguration: ParsedIni | null = null;
function adoptSettings(settings: ProviderIntegrationSettings): void {
  latestSettings = settings;
  providerList.setSettings(settings);
  hostAccess.setSettings(settings);
  void iniLinks.refresh();
  void tags.refresh();
  renderOrganization();
}

const applyLocale = (): void => {
  const text = copy();
  document.documentElement.lang = locale;
  document.title = text.optionsTitle;
  heading.textContent = text.optionsTitle;
  versionLink.textContent = text.optionsVersion(
    chrome.runtime.getManifest().version,
  );
  updateNotice.render();
  manualTitle.textContent = text.sectionManual;
  manualLabel.textContent = text.manualFieldLabel;
  manualIntro.textContent = text.manualIntro;
  manualHelp.setText(text.helpButtonLabel(text.sectionManual), text.manualHelp);
  iniEditor.placeholder = text.manualPlaceholder;
  iniHighlight.refresh();
  activateConfiguration.textContent = text.manualActivate;
  scriptTitle.textContent = text.sectionScript;
  assistantEntry.textContent = text.assistantEntry;
  scriptNoticeText.textContent = text.scriptSavedWithProvider;
  scriptGuide.setLocale(locale);
  scriptTypes.setLocale(locale);
  renderScriptSize();
  restoreScriptButton.textContent = text.scriptRestoreDefault;
  restoreScriptButton.title = text.scriptRestoreDefaultHelp;
  saveScriptButton.textContent = text.scriptSave;
  renderScriptDirty();
  renderScriptSaveable();
  shell.setLabels(sectionLabels());
  const scriptField = fields.get(scriptEditor);
  if (scriptField) scriptCaptionLabel.textContent = text.script;
  appearance.setLocale(locale);
  session.setLocale(locale);
  sessionDetailsTitle.textContent = popupCopy(locale).sessionDetails;
  sessionDetailsIntro.textContent = text.sessionDetailsIntro;
  sessionDetails.textContent = text.sessionDetailsOpen;
  consoleSettings.setLocale(locale);
  previewPanel.setLocale(locale);
  aiMessagePanel.setLocale(locale);
  effective.setLocale(locale);
  tags.setLocale(locale);
  panel.setLocale(locale);
  providerList.setLocale(locale);
  settingsIniNotes.setLocale(locale);
  organizationSection.setLocale(locale);
  setupCodeField.setLocale(locale);
  hostAccess.setLocale(locale);
  diagnostics.setLocale(locale);
  stateReport.setLocale(locale);
  storagePanel.setLocale(locale);
};

const saveDefinition = async (
  providers: ProviderEntry[],
): Promise<ProviderIntegrationSettings | null> => {
  const response = await sendProviderMessage({
    protocolVersion: 1,
    requestId: crypto.randomUUID(),
    type: "SAVE_PROVIDER_SETTINGS",
    payload: {
      settings: {
        schemaVersion: PROVIDER_INTEGRATION_SCHEMA_VERSION,
        providers,
      },
    },
  });
  if (!response) return null;
  panel.rememberSettings(response.settings);
  const result = describeProviderTerminal(copy(), response);
  panel.setStatus(result.text, result.alert);
  await panel.refreshAuth();
  return response.ok ? (response.settings ?? null) : null;
};

const saveProviders = async (
  providers: ProviderEntry[],
): Promise<ProviderIntegrationSettings | null> => {
  try {
    return await saveDefinition(providers);
  } catch (error) {
    panel.setStatus(
      failureText(
        copy(),
        providerMessageFailureCode(error) ?? "PROVIDER_SAVE_FAILED",
      ),
      true,
    );
    return null;
  }
};

const recomposeConfiguration = async (): Promise<void> => {
  try {
    await sendProviderMessage({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "RECOMPOSE_CONFIGURATION",
      payload: {},
    });
  } catch {
    return;
  }
};

const saveScript = async (
  source: string = scriptEditor.value,
): Promise<AdoptResult> => {
  const text = copy();
  if (workerUnresponsive && !scriptEditorPrefilled) {
    setScriptStatus(text.failure, true);
    return { ok: false, reason: text.failure };
  }
  const fromEditor = source === scriptEditor.value;
  if (fromEditor) showFieldError(scriptEditor, null);
  saveScriptButton.disabled = true;
  setScriptStatus(text.loading);
  const installed = async (status: string): Promise<AdoptResult> => {
    await recomposeConfiguration();
    installedScriptSource = source;
    installedScriptSha256 = (await scriptStore.read())?.sha256 ?? null;
    renderOrganization();
    renderScriptDirty();
    setScriptStatus(status);
    return { ok: true };
  };
  const refused = (code: string): AdoptResult => {
    if (code === "SYNC_UPDATE_REQUIRED") {
      if (fromEditor)
        showFieldError(scriptEditor, text.saveRefusedUpdateRequired);
      setScriptStatus(text.saveRefusedUpdateRequired, true);
      return { ok: false, reason: text.saveRefusedUpdateRequired };
    }
    if (fromEditor) {
      showFieldError(scriptEditor, code);
      scriptEditor.focus();
    }
    setScriptStatus(text.failure, true);
    return { ok: false, reason: code };
  };
  try {
    const { sources } = await readScriptInput();
    const first = await scriptService.save({
      functionSource: source,
      sources,
      explicitUserAction: true,
      confirmation: null,
    });
    if (first.ok) return await installed(text.empty);
    if (!first.confirmation || first.preview === null)
      return refused(first.code);
    const second = await scriptService.save({
      functionSource: source,
      sources,
      explicitUserAction: true,
      confirmation: first.confirmation,
    });
    return second.ok ? await installed(text.success) : refused(second.code);
  } catch {
    setScriptStatus(text.failure, true);
    return { ok: false, reason: text.failure };
  } finally {
    renderScriptSaveable();
    applyLocale();
  }
};
saveScriptButton.addEventListener("click", () => {
  void saveScript().then(async (result) => {
    if (!result.ok) return;
    await Promise.allSettled([diagnostics.refresh(), refreshEffective()]);
    void announce({ type: "saved", item: "script" });
  });
});

let scriptEditorPrefilled = false;
const loadInstalledScript = async (): Promise<void> => {
  if (scriptEditorPrefilled) return;
  const installed = await scriptStore.read();
  installedScriptSource = installed?.source ?? DEFAULT_SCRIPT_SOURCE;
  installedScriptSha256 = installed?.sha256 ?? null;
  if (scriptEditor.value.length === 0) fillScriptEditor(installedScriptSource);
  renderScriptSize();
  renderScriptDirty();
  scriptEditorPrefilled = true;
  renderOrganization();
};

const sendConfiguration = (
  type: "GET_ACTIVE_CONFIGURATION" | "ACTIVATE_MANUAL_CONFIGURATION",
  payload: Record<string, never> | { rawIni: string },
): Promise<Response> =>
  new Promise((resolve, reject) => {
    const requestId = crypto.randomUUID();
    chrome.runtime.sendMessage(
      { protocolVersion: 1, requestId, type, payload },
      (raw: unknown) => {
        const validated = validateResponse(raw);
        if (
          chrome.runtime.lastError ||
          !validated ||
          validated.requestId !== requestId
        )
          reject(new Error("Configuration message failed."));
        else resolve(validated);
      },
    );
  });

let savedManualIniRead = false;
const loadActiveConfiguration = async (): Promise<void> => {
  try {
    const result = await sendConfiguration("GET_ACTIVE_CONFIGURATION", {});
    if (!result.ok) throw new Error("Active configuration unavailable.");
    const state = await manualIniStore.readState();
    const stored = state.kind === "text" ? state.text : null;
    setIniEditorText(stored ?? result.active?.rawIni ?? "");
    const parsed = manualConfigurationOf(iniEditor.value);
    const applied = appliedManualTextOf(stored);
    adoptSavedManualIni(stored);
    savedManualIniRead = true;
    providerList.setManualConfiguration(
      parsed,
      applied,
      state.kind === "unreadable",
    );
    void deriveFromConfiguration(parsed, applied, stored);
  } catch {
    showConfigurationFailure();
  }
};
const loadSavedManualIniWithoutWorker = async (): Promise<void> => {
  try {
    const state = await manualIniStore.readState();
    const stored = state.kind === "text" ? state.text : null;
    setIniEditorText(stored ?? "");
    const parsed = manualConfigurationOf(iniEditor.value);
    const applied = appliedManualTextOf(stored);
    adoptSavedManualIni(stored);
    savedManualIniRead = true;
    providerList.setManualConfiguration(
      parsed,
      applied,
      state.kind === "unreadable",
    );
  } catch {
    showConfigurationFailure();
  }
};

const RETIRED_SYNC_IMPORT_WAIT_MS = 5_000;

const deriveFromConfiguration = async (
  parsed: ParsedIni | null,
  applied: string | null,
  stored: string | null,
): Promise<void> => {
  try {
    if (await retiredSyncImported.whenSet(RETIRED_SYNC_IMPORT_WAIT_MS)) {
      if (applied !== null) await linkManualProviders(parsed);
      await pullManualSettings(stored);
      showConfigFileFill(
        await fillConfigFile({
          readIni: () => manualIniStore.read(),
          readSettings: async () => (await uiSettings.read()).settings,
          providers: currentProviderEntries,
          activate: (text) => writeManualBack(text),
          filled: configFileFill,
        }),
      );
    }
    void iniLinks.refresh();
  } catch {
    showConfigurationFailure();
  }
};

const showConfigurationFailure = (): void => {
  manualStatus.textContent = copy().failure;
  manualStatus.setAttribute("role", "alert");
};

const manualProviderPorts: ManualProviderRefreshPorts = {
  settings: () => latestSettings,
  copy,
  setStatus: (text, alert) => providerList.setStatus(text, alert),
  save: saveProviders,
  adopt: adoptSettings,
  derivesProject: async () =>
    !(await configFileMigration.pending().catch(() => true)),
};
const refreshManualProviders = createManualProviderRefresh(manualProviderPorts);
const linkManualProviders = createManualProviderLink(manualProviderPorts);
const configFileFill = new ChromeStorageConfigFileFillRepository();
const configFileMigration = new ChromeStorageConfigFileMigrationState();
const retiredSyncImported = new ChromeStorageLocalFlag(
  RETIRED_SYNC_IMPORT_MARK_KEY,
);
const showConfigFileFill = (outcome: ConfigFileFillOutcome): void => {
  const text = copy();
  if (outcome.kind === "filled" && outcome.count > 0) {
    manualStatus.textContent = text.configFileFilled(outcome.count);
    manualStatus.setAttribute("role", "status");
  } else if (outcome.kind === "refused") {
    manualStatus.textContent = text.iniSettingsWriteBackRefused(
      outcome.section,
    );
    manualStatus.setAttribute("role", "alert");
  } else if (outcome.kind === "failed") {
    manualStatus.textContent = text.manualFailed;
    manualStatus.setAttribute("role", "alert");
  }
};

const refreshProvidersFromManualConfiguration = async (
  rawIni: string,
): Promise<void> => {
  adoptSavedManualIni(rawIni);
  const parsed = manualConfigurationOf(rawIni);
  providerList.setManualConfiguration(parsed, appliedManualTextOf(rawIni));
  await refreshManualProviders(parsed, appliedManualTextOf(rawIni) !== null);
  await pullManualSettings(rawIni);
};

const MAX_REASON_DIAGNOSTICS = 3;
const activateManualConfiguration = async (
  rawIni: string = iniEditor.value,
  draftAfter?: (draft: string) => string,
): Promise<AdoptResult> => {
  if (workerUnresponsive && !savedManualIniRead) {
    showConfigurationFailure();
    return { ok: false, reason: copy().failure };
  }
  activateConfiguration.disabled = true;
  const text = copy();
  const fromEditor = rawIni === iniEditor.value;
  const report = (message: string, alert: boolean): void => {
    manualStatus.textContent = message;
    manualStatus.setAttribute("role", alert ? "alert" : "status");
  };
  report(text.manualValidating, false);
  try {
    const result = await sendConfiguration("ACTIVATE_MANUAL_CONFIGURATION", {
      rawIni,
    });
    if (result.ok) {
      const kept = migrateS3ProfileKeys(rawIni);
      const draft =
        draftAfter !== undefined && iniEditor.value !== shownManualIni
          ? draftAfter(iniEditor.value)
          : null;
      setIniEditorText(kept);
      if (draft !== null) {
        iniEditor.value = draft;
        iniHighlight.refresh();
      }
      report(text.manualActivated, false);
      await refreshProvidersFromManualConfiguration(kept);
      void iniLinks.refresh();
      renderManualDiagnostics(result.active?.diagnostics ?? []);
      return { ok: true };
    }
    if (
      result.diagnostics.some((item) => item.code === "SYNC_UPDATE_REQUIRED")
    ) {
      report(text.saveRefusedUpdateRequired, true);
      return { ok: false, reason: text.saveRefusedUpdateRequired };
    }
    if (fromEditor) {
      report(
        result.diagnostics.some((item) => item.code === "NO_USABLE_PROFILE")
          ? `${text.manualRejected} ${text.manualNoUsableProfile}`
          : text.manualRejected,
        true,
      );
      renderManualDiagnostics(result.diagnostics, true);
      iniEditor.focus();
    } else report("", false);
    return {
      ok: false,
      reason:
        result.diagnostics
          .slice(0, MAX_REASON_DIAGNOSTICS)
          .map((item) => `${item.code}: ${item.message}`)
          .join(" ") || text.manualRejected,
    };
  } catch {
    if (fromEditor) {
      report(text.manualFailed, true);
      iniEditor.focus();
    } else report("", false);
    return { ok: false, reason: text.manualFailed };
  } finally {
    activateConfiguration.disabled = false;
    await diagnostics.refresh();
  }
};
activateConfiguration.addEventListener("click", () => {
  void activateManualConfiguration().then((result) => {
    if (result.ok) void announce({ type: "saved", item: "manualIni" });
  });
});

const adoptStoredManualIni = async (
  keepDraft: boolean,
): Promise<string | null> => {
  const state = await manualIniStore.readState();
  const rawIni = state.kind === "text" ? state.text : null;
  if (rawIni !== null) {
    if (!keepDraft || iniEditor.value === shownManualIni)
      setIniEditorText(rawIni);
    providerList.setManualConfiguration(
      manualConfigurationOf(rawIni),
      appliedManualTextOf(rawIni),
    );
  } else if (state.kind === "unreadable") {
    providerList.setManualConfiguration(null, null, true);
  }
  adoptSavedManualIni(rawIni);
  return rawIni;
};

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !(MANUAL_INI_STORAGE_KEY in changes)) return;
  void syncStack.mode().then((mode) => {
    if (mode !== "sync") void adoptStoredManualIni(true);
  });
});

observeSyncChanges(syncStack.ledger, () => {
  void (async () => {
    const rawIni = await adoptStoredManualIni(false);
    await pullManualSettings(rawIni);
    void iniLinks.refresh();
    await panel.refreshAuth();
    await diagnostics.refresh();
    await refreshEffective();
    await storagePanel.notifyRemoteChange();
  })();
});

const uiSettings = new ChromeStorageUiSettingsRepository(syncStack.local);
const writeManualBack = async (
  text: string,
  draftAfter?: (draft: string) => string,
): Promise<boolean> => {
  try {
    const result = await activateManualConfiguration(text, draftAfter);
    if (result.ok) void announce({ type: "saved", item: "manualIni" });
    return result.ok;
  } catch {
    return false;
  }
};
const settingsWritePorts: SettingsWritePorts = {
  store: uiSettings,
  appliedIni: () => manualIniStore.read(),
  activate: (text) => writeManualBack(text),
};
const changeFailureOf = (
  outcome: SettingsChangeOutcome,
): SettingsIniChangeFailure | null =>
  outcome.kind === "refused" || outcome.kind === "ini-failed"
    ? { kind: outcome.kind, section: outcome.section }
    : null;
const persistUiSettings = async (patch: Partial<UiSettings>): Promise<void> => {
  const outcome = await persistSettingsChange(settingsWritePorts, patch);
  settingsIniNotes.showChange(patch, changeFailureOf(outcome));
  if (outcome.kind === "refused") {
    reflectUiSettings(outcome.settings);
    if (patch.tagRules !== undefined || patch.preferTagColor !== undefined)
      adoptTagRuleSettings(outcome.settings);
    return;
  }
  if (outcome.kind === "saved" || outcome.kind === "ini-failed")
    void announce({ type: "saved", item: "settings" });
};
manual.append(settingsIniNotes.element("manual"));
manual.append(setupCodeField.element);

observeThemePreference((preference) => {
  if (preference === theme.preference()) return;
  theme.set(preference);
  appearance.setTheme(preference);
});

const reflectUiSettings = (settings: UiSettings): void => {
  locale = resolveUiLocale(settings.locale, browserUiLanguage());
  appearance.setLocalePreference(settings.locale);
  theme.set(settings.theme);
  appearance.setTheme(settings.theme);
  session.setLifecycleAutomation(settings.lifecycleAutomationEnabled);
  session.setSameAccountSwitching(settings.sameAccountSwitching);
  session.setSameAccountEntry(settings.sameAccountEntry);
  consoleSettings.setConsoleEnhancements(settings.consoleEnhancements);
  effective.setColumns(settings.effectiveColumns);
  tags.setRules(settings.tagRules);
  tags.setPreferTagColor(settings.preferTagColor);
  rememberTagRuleSettings(settings);
  providerList.setDetectOpenPortals(settings.detectOpenPortals);
  providerList.setProviderCacheMaxAge(settings.providerCacheMaxAgeMinutes);
  applyLocale();
  renderOrganization();
};

const organizationRepository = new ChromeStorageOrganizationRepository();
let organizationRecord: OrganizationRecord = EMPTY_ORGANIZATION_RECORD;
const pullManualSettings = async (rawIni: string | null): Promise<void> => {
  const outcome = await pullSettingsIni(
    {
      store: uiSettings,
      marks: () => organizationMarks(organizationRecord),
    },
    rawIni,
  );
  settingsIniNotes.showPull(outcome);
  if (outcome.settings !== null) reflectUiSettings(outcome.settings);
};
let organizationScriptSha256: string | null = null;
let installedScriptSha256: string | null = null;
let organizationTurn = 0;
const renderOrganization = (): void => {
  const iniOffers = iniOrganizationOffers(
    savedManualConfiguration,
    latestSettings,
  );
  const offers = [
    ...iniOffers,
    ...discoveredOrganizationOffers(
      organizationRecord,
      latestSettings,
      iniOffers,
    ),
  ];
  organizationSection.show({
    record: organizationRecord,
    offers,
    installedScriptSha256,
    scriptSha256: organizationScriptSha256,
  });
  shell.setAvailable(
    "organization",
    shownFlow?.section === "organization" ||
      organizationSectionAvailable(organizationRecord, offers),
  );
  const marks = organizationMarks(organizationRecord);
  appearance.setAdministered(marks);
  session.setAdministered(marks);
  consoleSettings.setAdministered(marks);
  tags.setAdministered(marks);
  providerList.setAdministered(marks);
};
const adoptSavedManualIni = (rawIni: string | null): void => {
  savedManualConfiguration =
    appliedManualTextOf(rawIni) === null
      ? null
      : manualConfigurationOf(rawIni ?? "");
  renderOrganization();
};
const adoptOrganizationRecord = async (
  record: OrganizationRecord,
): Promise<void> => {
  const turn = ++organizationTurn;
  const source = record.document?.script?.source;
  const hash = source === undefined ? null : await sha256Hex(source);
  if (turn !== organizationTurn) return;
  organizationRecord = record;
  organizationScriptSha256 = hash;
  hostAccess.setOrganizationOrigin(
    record.setup === null
      ? null
      : organizationBucketOrigin(record.setup.location),
  );
  renderOrganization();
};
const loadOrganizationRecord = async (): Promise<void> => {
  const turn = organizationTurn;
  const record = await organizationRepository.read();
  if (turn === organizationTurn) await adoptOrganizationRecord(record);
};
watchOrganizationRecord((record) => {
  void adoptOrganizationRecord(record);
  void panel.refreshAuth();
});
watchProviderSettings(() => {
  void panel.refreshAuth();
});

const workerNotice = document.createElement("p");
workerNotice.id = "worker-unresponsive";
workerNotice.hidden = true;
root.prepend(workerNotice);
const showWorkerUnresponsive = (): void => {
  workerUnresponsive = true;
  workerNotice.textContent = `${workerUnresponsiveText(locale)} `;
  workerNotice.append(
    createGuideLink(locale, "help#stays-on-loading").element,
    createRestartButton(locale).element,
  );
  workerNotice.setAttribute("role", "alert");
  workerNotice.hidden = false;
  panel.setBusy(false);
  panel.reportUnreadable("WORKER_UNRESPONSIVE");
  providerList.setUnreadable("WORKER_UNRESPONSIVE");
};

const requestedPortal = requestedPortalOf(location.hash);
const requestedSetupLink =
  window.top === window ? requestedSetupLinkOf(location.hash) : null;
const requestedSection =
  requestedSetupLink !== null
    ? setupLinkSectionOf(requestedSetupLink)
    : requestedSectionOf(location.hash);
if (location.hash !== "")
  history.replaceState(null, "", location.pathname + location.search);

void (async () => {
  const liveness = probeWorker();
  const { settings } = await uiSettings.read();
  reflectUiSettings(settings);
  const remembered =
    requestedPortal !== null
      ? "providers"
      : (requestedSection ?? (await rememberedSection.read()));
  if (remembered !== "organization") shell.select(remembered);
  const answering = (await liveness) === "answering";
  if (answering && requestedSetupLink !== null) openFlow(requestedSetupLink);
  if (answering) await panel.load();
  else {
    showWorkerUnresponsive();
    latestSettings = await providerSettingsStore.read();
  }
  await Promise.allSettled([
    answering ? loadActiveConfiguration() : loadSavedManualIniWithoutWorker(),
    loadInstalledScript(),
    loadOrganizationRecord(),
    answering ? diagnostics.refresh() : Promise.resolve(),
    stateReport.refresh(),
    refreshEffective(),
    storagePanel.refresh(),
  ]);
  if (
    remembered === "organization" &&
    shownFlow === null &&
    shell.selected() === DEFAULT_OPTIONS_SECTION
  )
    shell.select(remembered);
  if (requestedPortal !== null && answering)
    await providerList.openRequestedPortal(requestedPortal);
})();
