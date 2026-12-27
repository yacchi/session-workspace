import {
  validateResponse,
  ELEVATION_PROTOCOL_VERSION,
  validateElevationResponse,
  validateSessionResponse,
  SESSION_WORKSPACE_PROTOCOL_VERSION,
  type ElevationRequest,
  type ElevationResponse,
  type Response,
  type SessionResponse,
  type SessionWorkspaceRequest,
} from "./shared/messages";
import type { WarmIssuingRequest } from "./shared/provider-messages";
import "./popup.css";
import {
  accountIsConfigured,
  createProfileListSection,
} from "./application/profile-list-section";
import { createPopupViewControls } from "./application/popup-view-controls";
import {
  createPopupViewHooks,
  POPUP_VIEW_HOOK_FAILED,
} from "./application/popup-view-hooks";
import { createReturnToBasisControl } from "./application/return-to-basis-control";
import {
  createProfileFilterBar,
  createProfileTagFilter,
} from "./application/profile-filter-bar";
import {
  parseSessionViewResponse,
  SESSION_VIEW_PROTOCOL_VERSION,
  type SessionViewCommand,
  type SessionViewPayload,
  type SessionViewQuery,
  type SessionViewRequest,
  type SessionViewRow,
} from "./shared/session-view-messages";
import {
  issueDeclineLine,
  lifecycleCopy,
  lifecyclePressLine,
  pressLifecycleAction,
  withoutSpentSignOut,
} from "./application/lifecycle-view-controller";
import type { Locale } from "./domain/locale";
import { deadEndNotice, popupCopy } from "./application/popup-localization";
import { deadEndOf, type DeadEnd } from "./domain/dead-end";
import { createSyncStack } from "./infrastructure/sync-stack";
import { createPopupMultiSession } from "./application/popup-multi-session";
import { createPopupStatusLine } from "./application/popup-status-line";
import { watchPendingUpdate } from "./infrastructure/pending-update-repository";
import { ORGANIZATION_SECTION_LINK } from "./domain/options-section";
import { offeredPortalOf } from "./application/portal-offer";
import { createPopupPortalOffer } from "./application/popup-portal-offer";
import { ChromeStorageProviderIntegrationSettingsRepository } from "./infrastructure/provider-integration-settings-repository";
import { ChromeStorageDismissedPortalRepository } from "./infrastructure/dismissed-portal-repository";
import { createDirectSwitchRunner } from "./application/direct-switch-controller";
import { createSameAccountDialog } from "./application/same-account-dialog";
import { createShareConsoleUrlControl } from "./application/share-console-url";
import {
  accountOfSlotHost,
  sameAccountDecisionFor,
} from "./domain/same-account-entry";
import { differentiatorOf, extractIdentitySlotKey } from "./domain/session";
import { withSessionDifferentiator } from "./domain/console-switch";
import { SESSIONS_CHOOSER_URL } from "./domain/console-federation";
import {
  DEFAULT_SAME_ACCOUNT_ENTRY,
  DEFAULT_UI_SETTINGS,
  resolveUiLocale,
  type SameAccountEntry,
  type TagRuleSettings,
} from "./domain/ui-settings";
import { browserUiLanguage } from "./infrastructure/browser-language";
import type { ActiveConfiguration } from "./application/configuration-service";
import {
  requestFromBackground,
  type ExtensionRequestOptions,
} from "./application/extension-request";
import {
  probeWorker,
  createRestartButton,
  workerUnresponsiveText,
} from "./application/worker-liveness";
import { createGuideLink } from "./application/guide-link";
import {
  DEFAULT_PROFILE_ORDER,
  type ProfileOrder,
} from "./domain/profile-order";
import { EMPTY_PROFILE_USAGE } from "./domain/profile-usage";
import {
  ChromeStorageConfigurationRepository,
  type StoredConfiguration,
} from "./infrastructure/storage-repository";
import {
  ChromeStorageProfileUsageRepository,
  PROFILE_USAGE_STORAGE_KEY,
} from "./infrastructure/profile-usage-repository";
import { ChromeStorageTagSelectionRepository } from "./infrastructure/tag-selection-repository";
import { ChromeStorageScriptRepository } from "./infrastructure/script-repository";
import { SandboxScriptAdapter } from "./infrastructure/sandbox-script-adapter";
import {
  SandboxFrame,
  createSandboxFrameElement,
} from "./infrastructure/sandbox-frame";
import { ChromeStorageViewControlStateRepository } from "./infrastructure/view-control-state-repository";
import {
  ChromeStorageUiSettingsRepository,
  watchTagRules,
} from "./infrastructure/ui-settings-repository";
import { applyTagRules } from "./domain/tag-rules";
import { persistSettingsChange } from "./application/settings-change";
import { ChromeStorageManualIniRepository } from "./infrastructure/manual-ini-repository";
import {
  createThemeController,
  prefersDarkQuery,
} from "./application/theme-controller";
import {
  observeThemePreference,
  readThemePreference,
} from "./infrastructure/theme-preference-source";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticDetailKey,
  type ProviderDiagnosticLevel,
} from "./domain/provider-diagnostics";
import { ChromeSessionProviderDiagnosticsRepository } from "./infrastructure/provider-diagnostics-repository";
import { VIEW_HOOK_TIMEOUT_MS } from "./domain/view-hooks";

const scriptStartedAt = performance.now();
const theme = createThemeController({
  root: document.documentElement,
  media: prefersDarkQuery(),
});
observeThemePreference((preference) => {
  theme.set(preference);
});
void readThemePreference().then((preference) => {
  theme.set(preference);
});

let lifecycleLocale: Locale = "en";
let workerAnsweredLocale = false;
let selectedTags: readonly string[] = [];
let tabDeadEnd: { tabId: number; deadEnd: DeadEnd } | null = null;
let activeDeadEnd: { tabId: number; deadEnd: DeadEnd } | null = null;
const popupText = () => popupCopy(lifecycleLocale);
const root = document.querySelector("main");
if (!root) throw new Error("Popup root missing");
const side = document.createElement("div");
side.className = "popup-side";
const mainPane = document.createElement("div");
mainPane.className = "popup-main";
root.append(side, mainPane);

const head = document.createElement("div");
head.className = "popup-head";
const attention = document.createElement("div");
attention.className = "popup-attention";
const gap = document.createElement("div");
gap.className = "popup-side-gap";
const listRegion = document.createElement("div");
listRegion.className = "popup-list";
const tools = document.createElement("div");
tools.className = "popup-tools";
tools.hidden = true;
function applyTagSelection(tags: readonly string[]): void {
  selectedTags = tags;
  tagChips.setSelected(tags);
  profiles.setTagFilter(tags);
  profiles.render();
  void viewHooks.refresh();
  void tagSelectionStore.write(tags);
}
const tagChips = createProfileTagFilter({
  document,
  locale: () => lifecycleLocale,
  onSelect: (tags) => applyTagSelection(tags),
});
const viewControls = createPopupViewControls({
  document,
  onChange: (id, value) => viewHooks.setControl(id, value),
});
side.append(
  head,
  attention,
  gap,
  tools,
  viewControls.element,
  tagChips.element,
);

const heading = document.createElement("h1");
heading.textContent = "Session Workspace";
const titleRow = document.createElement("div");
titleRow.className = "popup-title-row";
titleRow.append(heading);
head.append(titleRow);
const status = document.createElement("p");
status.id = "status";
status.className = "popup-note";
status.setAttribute("role", "status");
attention.append(status);
const unresponsiveGuide = createGuideLink("en", "help#stays-on-loading");
unresponsiveGuide.element.hidden = true;
const restartButton = createRestartButton("en");
restartButton.element.hidden = true;
attention.append(restartButton.element, unresponsiveGuide.element);
const destination = document.createElement("div");
destination.id = "popup-destination";
destination.className = "popup-dead-end";
destination.hidden = true;
const destinationChoose = document.createElement("p");
const destinationAccount = document.createElement("p");
const destinationPath = document.createElement("p");
destinationPath.className = "popup-dead-end-path";
destination.append(destinationChoose, destinationAccount, destinationPath);
attention.append(destination);
const renderDestination = (): void => {
  const notice =
    activeDeadEnd === null
      ? null
      : deadEndNotice(lifecycleLocale, activeDeadEnd.deadEnd);
  destination.hidden = notice === null;
  destinationChoose.textContent = notice?.choose ?? "";
  destinationAccount.hidden = notice?.account == null;
  destinationAccount.textContent = notice?.account ?? "";
  destinationPath.textContent = notice?.path ?? "";
};
const showOptions = (): void => {
  chrome.runtime.openOptionsPage();
};
const openOptions = document.createElement("button");
openOptions.id = "popup-open-options";
openOptions.type = "button";
openOptions.className = "popup-settings";
openOptions.textContent = "\u2699\uFE0E";
openOptions.addEventListener("click", showOptions);
const profiles = createProfileListSection({
  document,
  locale: () => lifecycleLocale,
  onSwitch: (name) => runDirectSwitch(name),
  onEnterSession: (identitySlotKey) => void enterSession(identitySlotKey),
  onSignOut: (row, command) => void signOut(row, command),
  onClearTagFilter: () => applyTagSelection([]),
  viewport: listRegion,
});

const consoleHomeOf = (url: string): string => {
  const parsed = new URL(url);
  parsed.pathname = "/console/home";
  parsed.search = "";
  parsed.hash = "";
  return parsed.href;
};
async function enterSession(identitySlotKey: string): Promise<void> {
  if (refusedByUnresponsiveWorker()) return;
  const differentiator = differentiatorOf(identitySlotKey);
  if (!differentiator) return;
  try {
    const open = await chrome.tabs.query({});
    const anySlotTab = open.find(
      (tab) =>
        typeof tab.url === "string" && extractIdentitySlotKey(tab.url) !== null,
    );
    const rewritten = anySlotTab?.url
      ? withSessionDifferentiator(anySlotTab.url, differentiator)
      : null;
    await chrome.tabs.create({
      url: rewritten ? consoleHomeOf(rewritten) : SESSIONS_CHOOSER_URL,
      active: true,
    });
  } catch {
    return;
  }
}
const filters = createProfileFilterBar({
  document,
  locale: () => lifecycleLocale,
  onQuery: (query) => {
    profiles.setQuery(query);
    profiles.render();
  },
  onOrder: (order) => {
    profileOrder = order;
    profiles.setOrder(order);
    profiles.render();
    void viewHooks.refresh();
    void persistProfileOrder(order);
  },
  onNavigate: (key) => {
    if (key === "enter") return profiles.activateSelected();
    const rowId = profiles.moveSelection(key === "down" ? 1 : -1);
    if (rowId === null) return false;
    filters.setActiveRow(rowId);
    return true;
  },
});
const openExtensionPage = (path: string): void => {
  void chrome.tabs
    .create({ url: chrome.runtime.getURL(path) })
    .catch(() => undefined);
};
const statusLine = createPopupStatusLine({
  document,
  locale: () => lifecycleLocale,
  readUpdateRequired: () => syncStack.updateRequired(),
  openOptions: () => openExtensionPage(ORGANIZATION_SECTION_LINK),
});
watchPendingUpdate((version) => statusLine.setPendingUpdate(version));
const portalOffer = createPopupPortalOffer({
  document,
  locale: () => lifecycleLocale,
  offer: async () =>
    offeredPortalOf((await currentConsoleTab())?.url, {
      detecting: async () =>
        (await uiSettingsStore.read()).settings.detectOpenPortals,
      providers: async () =>
        (
          await new ChromeStorageProviderIntegrationSettingsRepository(
            syncStack.local,
          ).read()
        ).providers,
      manualIni: () => manualIniStore.read(),
      dismissed: () => new ChromeStorageDismissedPortalRepository().read(),
    }),
  open: openExtensionPage,
});
const multiSession = createPopupMultiSession({
  document,
  locale: () => lifecycleLocale,
  enable: () => sendSession("ENABLE_MULTI_SESSION"),
});
titleRow.append(openOptions);
head.append(statusLine.element, multiSession.element, portalOffer.element);
mainPane.append(filters.element, listRegion);
listRegion.append(profiles.list);
const returnToBasis = createReturnToBasisControl({
  document,
  locale: () => lifecycleLocale,
  returnToBasis: () => sendElevation("START_RETURN_TO_BASIS", {}),
});
const shareUrl = createShareConsoleUrlControl({
  document,
  locale: () => lifecycleLocale,
  readActiveTabUrl: async () => {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    return tab?.url ?? null;
  },
  writeClipboard: (text) => navigator.clipboard.writeText(text),
});
tools.append(returnToBasis.element, shareUrl.element);
const applyLocale = (): void => {
  document.documentElement.lang = lifecycleLocale;
  openOptions.setAttribute("aria-label", popupText().openSettings);
  statusLine.render();
  multiSession.render();
  portalOffer.render();
  renderDestination();
  filters.applyLocale();
  tagChips.applyLocale();
  sameAccountDialog.setLocale(lifecycleLocale);
  returnToBasis.applyLocale();
  shareUrl.applyLocale();
  profiles.render();
};
const requestIdOf = (message: unknown): string | null =>
  typeof message === "object" &&
  message !== null &&
  "requestId" in message &&
  typeof (message as { requestId?: unknown }).requestId === "string"
    ? (message as { requestId: string }).requestId
    : null;
const askWorker = async <T>(
  options: ExtensionRequestOptions<T>,
): Promise<T> => {
  const answer = await requestFromBackground(options);
  noteWorkerAnswer();
  return answer;
};
const send = (message: unknown): Promise<Response> =>
  askWorker({
    message: () => message,
    validate: (response: unknown) => {
      const requestId = requestIdOf(message);
      const validated = validateResponse(response);
      return validated && requestId && validated.requestId === requestId
        ? validated
        : null;
    },
    failure: "Message transport failed.",
  });
const windowId = chrome.windows
  .getCurrent()
  .then((window) => window.id ?? null)
  .catch(() => null);
const named = async (): Promise<number> => {
  const asked = await windowId;
  if (asked === null) throw new Error("Message transport failed.");
  return asked;
};
const sendSession = async (
  type: SessionWorkspaceRequest["type"],
): Promise<SessionResponse> => {
  const asked = await named();
  return askWorker({
    message: (requestId: string) => ({
      protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
      requestId,
      windowId: asked,
      type,
      payload: {},
    }),
    validate: (response: unknown, requestId: string) => {
      const validated = validateSessionResponse(response);
      return validated && validated.requestId === requestId ? validated : null;
    },
    failure: "Session message failed.",
  });
};
const sendElevation = async (
  type: "START_DIRECT_SWITCH" | "START_RETURN_TO_BASIS",
  payload: ElevationRequest["payload"],
): Promise<ElevationResponse> => {
  const asked = await named();
  return askWorker({
    message: (requestId: string) => ({
      protocolVersion: ELEVATION_PROTOCOL_VERSION,
      requestId,
      windowId: asked,
      type,
      payload,
    }),
    validate: (response: unknown, requestId: string) => {
      const validated = validateElevationResponse(response);
      return validated && validated.requestId === requestId ? validated : null;
    },
    failure: "Elevation message failed.",
  });
};
const sendSessionView = async (
  type: SessionViewRequest["type"],
  payload:
    | SessionViewQuery
    | Extract<
        SessionViewRequest,
        { type: "RUN_SESSION_VIEW_COMMAND" }
      >["payload"],
): Promise<SessionViewPayload> => {
  const asked = await named();
  return askWorker({
    message: (requestId: string) => ({
      protocolVersion: SESSION_VIEW_PROTOCOL_VERSION,
      requestId,
      windowId: asked,
      type,
      payload,
    }),
    validate: (response: unknown, requestId: string) => {
      const parsed = parseSessionViewResponse(response, requestId);
      return parsed.accepted ? parsed.value : null;
    },
    failure: "Session view message failed.",
  });
};
const popupDiagnostics = new ChromeSessionProviderDiagnosticsRepository();
const recordPopupDiagnostic = (
  level: ProviderDiagnosticLevel,
  code: string,
  detail?: Partial<Record<ProviderDiagnosticDetailKey, string | number>>,
): void => {
  try {
    void popupDiagnostics
      .append(
        createProviderDiagnosticEvent({
          at: Date.now(),
          providerId: "popup",
          area: "popup",
          level,
          code,
          detail,
        }),
      )
      .catch(() => undefined);
  } catch {
    return;
  }
};
const stringProperty = (
  value: unknown,
  key: "name" | "code",
): string | null => {
  const found =
    typeof value === "object" && value !== null
      ? (value as Record<string, unknown>)[key]
      : undefined;
  return typeof found === "string" && found.length > 0 ? found : null;
};
window.addEventListener("error", (event) => {
  const name = stringProperty(event.error, "name");
  recordPopupDiagnostic(
    "error",
    "POPUP_ERROR",
    name === null ? undefined : { code: name },
  );
});
window.addEventListener("unhandledrejection", (event) => {
  const name = stringProperty(event.reason, "name");
  recordPopupDiagnostic(
    "error",
    "POPUP_ERROR",
    name === null ? undefined : { code: name },
  );
});
let sessionAsks = 0;
let sessionsApplied = 0;
const loadSessions = async (
  step?: SessionViewQuery["step"],
): Promise<SessionViewPayload | null> => {
  sessionAsks += 1;
  const ask = sessionAsks;
  let view: SessionViewPayload;
  try {
    view = await sendSessionView("GET_SESSION_VIEW", step ? { step } : {});
  } catch (error) {
    const code = stringProperty(error, "code");
    recordPopupDiagnostic("error", "POPUP_VIEW_FAILED", {
      ...(code === null ? {} : { code }),
      ...(step ? { phase: step } : {}),
    });
    return null;
  }
  if (ask < sessionsApplied) return view;
  if (view.locale !== null) {
    workerAnsweredLocale = true;
    if (view.locale !== lifecycleLocale) {
      lifecycleLocale = view.locale;
      applyLocale();
    }
  }
  if (view.refusal !== null) return view;
  sessionsApplied = ask;
  profiles.setSessions(withoutSpentSignOut(view.rows, view.actions));
  profiles.render();
  filters.setActiveRow(profiles.selectedRowId());
  void viewHooks.refresh();
  return view;
};
const SIGN_OUT_LINE_MS = 6_000;
let signingOut = false;
let signOutLineTimer: ReturnType<typeof setTimeout> | null = null;
const sayAboutSignOut = (line: { text: string; alert: boolean }): void => {
  status.textContent = line.text;
  status.setAttribute("role", line.alert ? "alert" : "status");
  if (signOutLineTimer !== null) clearTimeout(signOutLineTimer);
  signOutLineTimer = setTimeout(() => {
    signOutLineTimer = null;
    if (status.textContent === line.text) status.textContent = "";
  }, SIGN_OUT_LINE_MS);
};
const sayIssueDecline = (view: SessionViewPayload | null): void => {
  if (view === null) return;
  const line = issueDeclineLine(view.rows, view.actions, lifecycleLocale);
  if (line === null || status.textContent !== "") return;
  status.textContent = line;
  status.setAttribute("role", "status");
};
async function signOut(
  row: SessionViewRow,
  command: SessionViewCommand,
): Promise<void> {
  if (refusedByUnresponsiveWorker()) return;
  if (signingOut) return;
  signingOut = true;
  sayAboutSignOut({
    text: lifecycleCopy(lifecycleLocale).acting.signOut.pending,
    alert: false,
  });
  try {
    const outcome = await pressLifecycleAction({
      send: (payload) => sendSessionView("RUN_SESSION_VIEW_COMMAND", payload),
      request: { command, target: row.instance, source: row.parent },
      reload: () => loadSessions(),
    });
    const view = await loadSessions();
    const line = lifecyclePressLine(
      outcome,
      view?.actions.find(
        (action) =>
          action.targetRowId === row.rowId && action.kind === "START_SIGN_OUT",
      ),
      lifecycleLocale,
      command.kind,
    );
    if (line) sayAboutSignOut(line);
    else status.textContent = "";
  } finally {
    signingOut = false;
  }
}
const loadReturnToBasis = async (): Promise<void> => {
  const response = await sendSession("GET_SESSION_WORKSPACE").catch(() => null);
  returnToBasis.render(
    Boolean(response?.ok && response.workspace?.canReturnToBasis),
  );
};
const loadMultiSession = async (): Promise<void> => {
  const response = await sendSession("READ_MULTI_SESSION").catch(() => null);
  if (response?.ok === true && response.multiSessionOff !== undefined)
    multiSession.show(response.multiSessionOff);
};
const offerMultiSession = (response: ElevationResponse): ElevationResponse => {
  if (!response.ok && response.code === "MULTI_SESSION_DISABLED")
    multiSession.show(true);
  return response;
};
const sameAccountDialog = createSameAccountDialog({
  document,
  locale: () => lifecycleLocale,
});
document.body.append(sameAccountDialog.element);

const directSwitch = createDirectSwitchRunner({
  get locale() {
    return lifecycleLocale;
  },
  send: (name, replaceSlotKey) =>
    activeDeadEnd !== null
      ? sendElevation("START_DIRECT_SWITCH", {
          targetProfileName: name,
          deadEndTabId: activeDeadEnd.tabId,
        }).then((response) => {
          if (response.ok) window.close();
          return offerMultiSession(response);
        })
      : sendElevation("START_DIRECT_SWITCH", {
          targetProfileName: name,
          ...(replaceSlotKey ? { replaceSlotKey } : {}),
        }).then(offerMultiSession),
  setStatus: (text, alert) => {
    status.textContent = text;
    status.setAttribute("role", alert ? "alert" : "status");
  },
});
async function runDirectSwitch(targetProfileName: string): Promise<void> {
  if (refusedByUnresponsiveWorker()) return;
  if (activeDeadEnd !== null) {
    void directSwitch.run(targetProfileName);
    return;
  }
  const target = activeConfiguration?.graph.profilesByName[targetProfileName];
  const current = await currentConsoleTab();
  const decision = sameAccountDecisionFor({
    entry: sameAccountEntry,
    currentSlotKey: current ? extractIdentitySlotKey(current.url) : null,
    currentAccountRef: current ? accountOfSlotHost(current.url) : null,
    targetAccountRef: target?.accountRef ?? null,
  });
  if (decision.kind !== "replace") {
    void directSwitch.run(targetProfileName);
    return;
  }
  const chosen =
    sameAccountEntry === "replace"
      ? { move: true, remember: false }
      : await sameAccountDialog.ask();
  if (chosen === null) return;
  if (chosen.remember)
    await persistSettingsChange(settingsWritePorts, {
      sameAccountEntry: chosen.move ? "replace" : "add",
    });
  void directSwitch.run(
    targetProfileName,
    chosen.move ? decision.slotKey : undefined,
  );
}

const currentConsoleTab = async (): Promise<{ url: string } | null> => {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      lastFocusedWindow: true,
    });
    return typeof tab?.url === "string" ? { url: tab.url } : null;
  } catch {
    return null;
  }
};
let workerUnresponsive = false;
let workerAnswered = false;
let configurationRead = false;
const showWorkerUnresponsive = (): void => {
  workerUnresponsive = true;
  root.hidden = false;
  status.textContent = workerUnresponsiveText(lifecycleLocale);
  status.setAttribute("role", "alert");
  unresponsiveGuide.setLocale(lifecycleLocale);
  unresponsiveGuide.element.hidden = false;
  restartButton.setLocale(lifecycleLocale);
  restartButton.element.hidden = false;
  if (!configurationRead) profiles.setUnreadable("WORKER_UNRESPONSIVE");
};
const clearStatus = (text: string): void => {
  if (status.textContent !== text) return;
  status.textContent = "";
  status.setAttribute("role", "status");
};
function noteWorkerAnswer(): void {
  workerAnswered = true;
  if (!workerUnresponsive) return;
  workerUnresponsive = false;
  unresponsiveGuide.element.hidden = true;
  restartButton.element.hidden = true;
  clearStatus(workerUnresponsiveText(lifecycleLocale));
}
function refusedByUnresponsiveWorker(): boolean {
  if (!workerUnresponsive) return false;
  showWorkerUnresponsive();
  void probeWorker().then((state) => {
    if (state === "answering") noteWorkerAnswer();
  });
  return true;
}
const configurationStore = new ChromeStorageConfigurationRepository();
let storedRead = configurationStore.readStored();
const latestStored = async (): Promise<StoredConfiguration> => {
  for (;;) {
    const asked = storedRead;
    const stored = await asked;
    if (asked === storedRead) return stored;
  }
};
const showConfiguration = (active: ActiveConfiguration | null): void => {
  activeConfiguration = active && withTagRules(active, tagRuleSettings);
  applyDeadEnd();
  profiles.setActive(activeConfiguration);
  filters.setActiveRow(profiles.selectedRowId());
  void viewHooks.refresh();
};
const load = async (): Promise<void> => {
  const loading = popupText().configurationLoading;
  status.setAttribute("role", "status");
  status.textContent = loading;
  await Promise.allSettled([
    loadProfileOrder(),
    loadCurrentAccount(),
    refreshActiveDeadEnd(),
  ]);
  const hooked = await viewHooks.declaresVisible();
  const stored = await latestStored();
  configurationRead = true;
  clearStatus(loading);
  if (stored.kind === "unreadable") {
    if (!workerUnresponsive) {
      status.textContent = popupText().configurationUnable;
      status.setAttribute("role", "alert");
    }
    profiles.setUnreadable("CONFIGURATION_UNREADABLE");
    return;
  }
  if (hooked) profiles.setVisibleProfiles("pending");
  showConfiguration(stored.kind === "active" ? stored.active : null);
  if (hooked && profiles.hookInput() !== null) await hooksApplied;
};
const reloadActive = async (): Promise<void> => {
  const stored = await latestStored();
  if (stored.kind !== "active") return;
  clearStatus(popupText().configurationUnable);
  showConfiguration(stored.active);
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !("configuration.active" in changes)) return;
  storedRead = configurationStore.readStored();
  if (configurationRead) void reloadActive();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !(PROFILE_USAGE_STORAGE_KEY in changes)) return;
  void profileUsageStore.read().then((usage) => profiles.setUsage(usage));
});
const syncStack = createSyncStack();
const uiSettingsStore = new ChromeStorageUiSettingsRepository(syncStack.local);
const manualIniStore = new ChromeStorageManualIniRepository(syncStack.area);
const settingsWritePorts = {
  store: uiSettingsStore,
  appliedIni: () => manualIniStore.read(),
  activate: (rawIni: string): Promise<boolean> =>
    send({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "ACTIVATE_MANUAL_CONFIGURATION",
      payload: { rawIni },
    }).then(
      (answer) => answer.ok,
      () => false,
    ),
};
const scriptStore = new ChromeStorageScriptRepository(syncStack.area);
const profileUsageStore = new ChromeStorageProfileUsageRepository();
const tagSelectionStore = new ChromeStorageTagSelectionRepository();
let noteHooksApplied: () => void = () => undefined;
const hooksApplied = new Promise<void>((done) => {
  noteHooksApplied = done;
});
const viewHooks = createPopupViewHooks({
  readSource: async () => (await scriptStore.read())?.source ?? null,
  executor: () =>
    new SandboxScriptAdapter(
      window,
      new SandboxFrame(createSandboxFrameElement, VIEW_HOOK_TIMEOUT_MS),
      undefined,
      VIEW_HOOK_TIMEOUT_MS,
    ),
  store: new ChromeStorageViewControlStateRepository(),
  input: () => profiles.hookInput(),
  apply: (names) => {
    profiles.setVisibleProfiles(names);
    profiles.render();
    filters.setActiveRow(profiles.selectedRowId());
    noteHooksApplied();
  },
  showControls: (controls, states) => viewControls.show(controls, states),
  record: ({ phase, code }) =>
    recordPopupDiagnostic("warn", POPUP_VIEW_HOOK_FAILED, { phase, code }),
});
let activeConfiguration: ActiveConfiguration | null = null;
let tagRuleSettings: TagRuleSettings | null = null;
const withTagRules = (
  active: ActiveConfiguration,
  settings: TagRuleSettings | null,
): ActiveConfiguration =>
  settings === null
    ? active
    : { ...active, graph: applyTagRules(active.graph, settings) };
let sameAccountEntry: SameAccountEntry = DEFAULT_SAME_ACCOUNT_ENTRY;
let profileOrder: ProfileOrder = DEFAULT_PROFILE_ORDER;
const persistProfileOrder = async (order: ProfileOrder): Promise<void> => {
  const outcome = await persistSettingsChange(settingsWritePorts, {
    profileOrder: order,
  });
  if (outcome.kind !== "refused") return;
  profileOrder = outcome.settings.profileOrder;
  filters.setOrder(profileOrder);
  profiles.setOrder(profileOrder);
  profiles.render();
};
const warmIssuingToken = (): void => {
  const message: WarmIssuingRequest = {
    protocolVersion: 1,
    requestId: crypto.randomUUID(),
    type: "WARM_ISSUING_TOKEN",
    payload: {},
  };
  try {
    void Promise.resolve(chrome.runtime.sendMessage(message)).catch(
      () => undefined,
    );
  } catch {
    return;
  }
};
const loadProfileOrder = async (): Promise<void> => {
  const [settings, usage, storedTags] = await Promise.all([
    uiSettingsStore.read().catch(() => null),
    profileUsageStore.read().catch(() => EMPTY_PROFILE_USAGE),
    tagSelectionStore.read(),
  ]);
  profileOrder = settings?.settings.profileOrder ?? DEFAULT_PROFILE_ORDER;
  sameAccountEntry =
    settings?.settings.sameAccountEntry ?? DEFAULT_SAME_ACCOUNT_ENTRY;
  if (settings !== null && !workerAnsweredLocale)
    lifecycleLocale = resolveUiLocale(
      settings.settings.locale,
      browserUiLanguage(),
    );
  warmIssuingToken();
  filters.setOrder(profileOrder);
  profiles.setOrder(profileOrder);
  const rulesFromThisRead =
    tagRuleSettings === null && settings?.malformed === false;
  selectedTags = storedTags;
  showTagRules(tagRuleSettings ?? settings?.settings ?? DEFAULT_UI_SETTINGS);
  if (rulesFromThisRead && selectedTags.length !== storedTags.length)
    void tagSelectionStore.write(selectedTags);
  profiles.setUsage(usage);
};
const showTagRules = (settings: TagRuleSettings): void => {
  tagRuleSettings = settings;
  const { tagRules } = settings;
  selectedTags = selectedTags.filter((tag) =>
    tagRules.some((rule) => rule.tag === tag),
  );
  profiles.setTagRules(tagRules);
  profiles.setTagFilter(selectedTags);
  tagChips.setRules(tagRules);
  tagChips.setSelected(selectedTags);
  if (activeConfiguration !== null) {
    activeConfiguration = withTagRules(activeConfiguration, settings);
    profiles.setActive(activeConfiguration);
    void viewHooks.refresh();
  } else {
    profiles.render();
  }
};
watchTagRules((settings) => {
  showTagRules(settings);
});

const activeDeadEndOf = async (): Promise<{
  tabId: number;
  deadEnd: DeadEnd;
} | null> => {
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    if (typeof tab?.url !== "string" || typeof tab.id !== "number") return null;
    const deadEnd = deadEndOf(tab.url);
    return deadEnd === null ? null : { tabId: tab.id, deadEnd };
  } catch {
    return null;
  }
};
const applyDeadEnd = (): void => {
  activeDeadEnd =
    tabDeadEnd !== null &&
    activeConfiguration &&
    !accountIsConfigured(
      activeConfiguration.graph.profilesByName,
      tabDeadEnd.deadEnd.accountId,
    )
      ? null
      : tabDeadEnd;
  profiles.setDeadEnd(
    activeDeadEnd?.deadEnd.accountId ?? null,
    activeDeadEnd !== null,
  );
  renderDestination();
};
const refreshActiveDeadEnd = async (): Promise<void> => {
  tabDeadEnd = await activeDeadEndOf();
  applyDeadEnd();
  profiles.render();
};

const loadCurrentAccount = async (): Promise<void> => {
  const tab = await currentConsoleTab();
  profiles.setCurrentAccount(tab ? accountOfSlotHost(tab.url) : null);
  profiles.setHere(tab ? extractIdentitySlotKey(tab.url) : null);
};

const TOOLS_DEADLINE_MS = 400;
const FIRST_PAINT_DEADLINE_MS = 1500;

root.hidden = true;
void (async () => {
  viewHooks.start();
  void probeWorker().then((state) => {
    if (state === "unresponsive" && !workerAnswered) showWorkerUnresponsive();
  });
  const held = loadSessions("held");
  const observed = loadSessions();
  const elapsedMs = (): number =>
    Math.round(performance.now() - scriptStartedAt);
  void observed.then((view) => {
    if (view !== null && view.refusal === null)
      recordPopupDiagnostic("info", "POPUP_SESSIONS_OBSERVED", {
        elapsedMs: elapsedMs(),
      });
  });
  const listed = load();
  let deadlineTimer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<"late">((done) => {
    deadlineTimer = setTimeout(() => done("late"), FIRST_PAINT_DEADLINE_MS);
  });
  const first = await Promise.race([
    listed.then(() => "settled" as const),
    deadline,
  ]);
  clearTimeout(deadlineTimer);
  applyLocale();
  root.hidden = false;
  recordPopupDiagnostic("info", "POPUP_PAINTED", {
    elapsedMs: elapsedMs(),
    startedMs: Math.round(scriptStartedAt),
    ...(first === "late" ? { decision: "late" } : {}),
  });
  filters.focus();
  const toolsReady = Promise.race([
    Promise.allSettled([loadReturnToBasis(), shareUrl.refresh()]),
    new Promise<void>((done) => setTimeout(done, TOOLS_DEADLINE_MS)),
  ]).then(() => {
    tools.hidden = false;
  });
  await Promise.all([
    listed.then(async () => {
      const [navigation] = performance.getEntriesByType("navigation") as
        | PerformanceNavigationTiming[]
        | [];
      recordPopupDiagnostic("info", "POPUP_LISTED", {
        elapsedMs: elapsedMs(),
        ...(navigation !== undefined && navigation.loadEventEnd > 0
          ? { loadedMs: Math.round(navigation.loadEventEnd) }
          : {}),
      });
      sayIssueDecline((await observed) ?? (await held));
    }),
    statusLine.load(),
    portalOffer.load(),
    loadMultiSession(),
    toolsReady,
  ]);
})();
