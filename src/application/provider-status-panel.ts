import {
  providerEntryOf,
  type ProviderIntegrationSettings,
} from "../domain/provider-integration";
import type { ProviderDiagnosticEvent } from "../domain/provider-diagnostics";
import {
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS,
  IDENTITY_CENTER_TIMEOUT_MS,
  identityCenterMethodOf,
} from "../domain/identity-center-authorization";
import type {
  ProviderAuthSummary,
  ProviderRefreshSummary,
} from "../shared/provider-integration-messages";
import {
  ChromeOptionalHostPermissionGateway,
  type OptionalHostPermissionGateway,
} from "./s3-host-permission";
import type { ConnectAttempt } from "./pending-provider-connect";
import {
  connectPermissionOrigins,
  ensureConnectPermissions,
} from "./provider-connect-permissions";
import type { Diagnostic } from "../domain/diagnostics";
import type { Locale } from "../domain/locale";
import {
  describeProviderPhase,
  describeProviderTerminal,
  failureText,
  formatConfigurationDiagnostic,
  formatProviderDiagnostic,
  providerCopy,
  providerEntryDisplayName,
  providerMessageFailureCode,
  sendProviderMessage,
  sendProviderMessageWithRetry,
} from "./provider-ui";
import {
  describeAbsence,
  failedRead,
  loaded,
  readValue,
  unread,
  type ReadState,
} from "../domain/read-state";

const PROVIDER_STARTUP_RETRY_MS = 400;

class ProviderStatusUnavailable extends Error {
  constructor(readonly reported: string | null) {
    super(reported ?? "Provider state unavailable.");
    this.name = "ProviderStatusUnavailable";
  }
}

export interface ProviderStatusPanelOptions {
  locale: Locale;
  onSettings?: (settings: ProviderIntegrationSettings) => void;
  onBusy?: (busy: boolean) => void;
  onOperationSettled?: () => Promise<void> | void;
  onAuths?: (auths: readonly ProviderAuthSummary[]) => void;
  onRefreshes?: (refreshes: readonly ProviderRefreshSummary[]) => void;
  onStatus?: (text: string, alert: boolean) => void;
  onSettingsUnavailable?: (code: string) => void;
  onSignInFailed?: (providerId: string, code: string) => void;
  permissions?: OptionalHostPermissionGateway;
}

export interface ProviderStatusPanel {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  setStatus(text: string, alert?: boolean): void;
  setBusy(busy: boolean): void;
  savedSettings(): ProviderIntegrationSettings | null;
  rememberSettings(settings: ProviderIntegrationSettings | null): void;
  reportUnreadable(code: string): void;
  selectedProviderId(): string | null;
  selectProvider(providerId: string): void;
  refreshAuth(): Promise<void>;
  connect(): Promise<void>;
  connectGranted(): Promise<ConnectAttempt>;
  disconnect(): Promise<void>;
  refreshProvider(providerId: string): Promise<ProviderOperationOutcome>;
  settle(): Promise<void>;
  load(): Promise<void>;
}

export interface ProviderOperationOutcome {
  ok: boolean;
  text: string;
  code: string | null;
}

const terminalCode = (
  response: NonNullable<Awaited<ReturnType<typeof sendProviderMessage>>>,
): string | null =>
  response.ok
    ? null
    : (response.status?.failureCode ?? response.code ?? "UNSPECIFIED_FAILURE");

export interface ProviderDiagnosticsSection {
  readonly element: HTMLElement;
  setLocale(locale: Locale): void;
  refresh(): Promise<void>;
}

export const createProviderDiagnosticsSection = (options: {
  locale: Locale;
}): ProviderDiagnosticsSection => {
  let locale = options.locale;
  const copy = () => providerCopy(locale);

  const section = document.createElement("section");
  section.id = "provider-diagnostics";
  section.className = "options-section provider-diagnostics";
  section.setAttribute("aria-labelledby", "provider-diagnostics-title");
  const title = document.createElement("h2");
  title.id = "provider-diagnostics-title";
  section.append(title);
  const actions = document.createElement("div");
  actions.className = "options-actions";
  const refreshDiagnostics = document.createElement("button");
  refreshDiagnostics.id = "provider-diagnostics-refresh";
  const clearDiagnostics = document.createElement("button");
  clearDiagnostics.id = "provider-diagnostics-clear";
  for (const button of [refreshDiagnostics, clearDiagnostics]) {
    button.type = "button";
    actions.append(button);
  }
  section.append(actions);
  const eventList = document.createElement("ul");
  eventList.id = "provider-diagnostics-list";
  eventList.className = "diagnostics-log";
  eventList.setAttribute("aria-live", "polite");
  section.append(eventList);
  const rejectionTitle = document.createElement("h3");
  rejectionTitle.id = "provider-rejection-title";
  section.append(rejectionTitle);
  const rejectionList = document.createElement("ul");
  rejectionList.id = "provider-rejection-list";
  rejectionList.className = "diagnostics-log";
  rejectionList.setAttribute("aria-live", "polite");
  section.append(rejectionList);

  const renderLines = (list: HTMLElement, lines: string[]): void => {
    list.replaceChildren();
    for (const line of lines) {
      const item = document.createElement("li");
      item.textContent = line;
      list.append(item);
    }
  };
  const render = (
    events: readonly ProviderDiagnosticEvent[],
    rejections: readonly Diagnostic[],
  ): void => {
    const text = copy();
    renderLines(
      eventList,
      events.length === 0
        ? [text.diagnosticsEmpty]
        : [...events].reverse().map(formatProviderDiagnostic),
    );
    renderLines(
      rejectionList,
      rejections.length === 0
        ? [text.rejectionEmpty]
        : rejections.map((item) => formatConfigurationDiagnostic(locale, item)),
    );
  };
  const refresh = async (): Promise<void> => {
    try {
      const response = await sendProviderMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "GET_PROVIDER_DIAGNOSTICS",
        payload: {},
      });
      render(
        response?.diagnostics ?? [],
        response?.configurationDiagnostics ?? [],
      );
    } catch {
      render([], []);
    }
  };
  refreshDiagnostics.addEventListener("click", () => {
    void refresh();
  });
  clearDiagnostics.addEventListener("click", () => {
    void (async () => {
      clearDiagnostics.disabled = true;
      try {
        await sendProviderMessage({
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "CLEAR_PROVIDER_DIAGNOSTICS",
          payload: {},
        });
      } catch {
        return;
      } finally {
        clearDiagnostics.disabled = false;
        await refresh();
      }
    })();
  });

  const setLocale = (next: Locale): void => {
    locale = next;
    const text = copy();
    title.textContent = text.diagnosticsTitle;
    rejectionTitle.textContent = text.rejectionTitle;
    refreshDiagnostics.textContent = text.diagnosticsRefresh;
    clearDiagnostics.textContent = text.diagnosticsClear;
  };
  setLocale(locale);
  render([], []);

  return { element: section, setLocale, refresh };
};

const MAX_SIGN_IN_WAIT_MS =
  IDENTITY_CENTER_AUTHORIZATION_TTL_MS + 4 * IDENTITY_CENTER_TIMEOUT_MS;

export const CONNECT_RESPONSE_DEADLINE_MS =
  MAX_SIGN_IN_WAIT_MS + IDENTITY_CENTER_TIMEOUT_MS;

const EXPIRED = Symbol("expired");

export const createProviderStatusPanel = (
  options: ProviderStatusPanelOptions,
): ProviderStatusPanel => {
  let locale = options.locale;
  const copy = () => providerCopy(locale);
  const gateway =
    options.permissions ?? new ChromeOptionalHostPermissionGateway();
  let providerState: ReadState<ProviderIntegrationSettings> = unread();
  let retriedAfterStartup = false;
  const savedProviderSettings = (): ProviderIntegrationSettings | null =>
    readValue(providerState);
  let latestAuths: ProviderAuthSummary[] = [];
  let signInRunning = false;

  const section = document.createElement("section");
  section.id = "provider-status-panel";
  section.className = "provider-activity";
  const selectedLabel = document.createElement("label");
  selectedLabel.htmlFor = "provider-selected";
  selectedLabel.className = "provider-selected-label";
  const selectedProvider = document.createElement("select");
  selectedProvider.id = "provider-selected";
  selectedLabel.append(selectedProvider);
  const selectedHelp = document.createElement("p");
  selectedHelp.id = "provider-selected-help";
  selectedHelp.className = "field-help";
  selectedProvider.setAttribute("aria-describedby", selectedHelp.id);
  const absenceLine = document.createElement("p");
  absenceLine.id = "provider-absence";
  absenceLine.className = "field-help";
  section.append(absenceLine);
  const connectProvider = document.createElement("button");
  connectProvider.id = "provider-connect";
  const fetchProvider = document.createElement("button");
  fetchProvider.id = "provider-fetch";
  const disconnectProvider = document.createElement("button");
  disconnectProvider.id = "provider-disconnect";
  const retryStatus = document.createElement("button");
  retryStatus.id = "provider-retry";
  retryStatus.type = "button";
  retryStatus.hidden = true;
  retryStatus.addEventListener("click", () => {
    void load();
  });
  for (const button of [connectProvider, fetchProvider, disconnectProvider])
    button.type = "button";

  const setStatus = (text: string, alert = false): void => {
    options.onStatus?.(text, alert);
  };
  const setBusy = (busy: boolean): void => {
    for (const button of [connectProvider, fetchProvider, disconnectProvider])
      button.disabled = busy;
    options.onBusy?.(busy);
  };
  const selectedProviderId = (): string | null =>
    selectedProvider.value.length > 0 ? selectedProvider.value : null;
  const selectedEntry = () =>
    providerEntryOf(savedProviderSettings(), selectedProviderId());
  const portalAwaiting = (
    auth: ProviderAuthSummary | null | undefined,
  ): boolean => {
    if (auth?.phase !== "awaiting-approval") {
      return false;
    }
    const entry = providerEntryOf(savedProviderSettings(), auth.providerId);
    return (
      entry?.kind === "s3" &&
      identityCenterMethodOf(entry.awsDeployment) === "portal-session"
    );
  };
  const renderConnectLabel = (
    auth: ProviderAuthSummary | null | undefined,
  ): void => {
    connectProvider.textContent =
      auth && auth.authState !== "not-connected"
        ? copy().reconnect
        : copy().connect;
  };
  const rememberSettings = (
    settings: ProviderIntegrationSettings | null,
  ): void => {
    if (!settings) return;
    providerState = loaded(settings);
    options.onSettings?.(settings);
    renderSelection();
  };
  const renderSelection = (): void => {
    const text = copy();
    const previous = selectedProvider.value;
    const entries = savedProviderSettings()?.providers ?? [];
    selectedProvider.replaceChildren();
    for (const entry of entries)
      selectedProvider.append(
        new Option(providerEntryDisplayName(text, entry), entry.id),
      );
    selectedProvider.value = entries.some((entry) => entry.id === previous)
      ? previous
      : (entries[0]?.id ?? "");
    renderConnectLabel(
      latestAuths.find((auth) => auth.providerId === selectedProviderId()),
    );
    selectedProvider.disabled = entries.length === 0;
    selectedLabel.title =
      entries.length === 0 ? text.providersNone : text.select;
    for (const button of [connectProvider, fetchProvider, disconnectProvider])
      button.disabled = entries.length === 0;
    const absence = describeAbsence(
      providerState,
      {
        loading: text.loading,
        unreadable: text.providersUnreadable,
        empty: text.providersNone,
      },
      (value) => value.providers.length === 0,
    );
    absenceLine.textContent = absence?.text ?? "";
    absenceLine.hidden = absence === null;
    retryStatus.hidden = !absence?.retryable;
    for (const button of [connectProvider, fetchProvider, disconnectProvider])
      button.hidden = absence?.retryable === true;
  };
  const selectProvider = (providerId: string): void => {
    selectedProvider.value = providerId;
    renderAuth(
      latestAuths.find((auth) => auth.providerId === providerId) ?? null,
    );
  };
  const renderAuth = (auth: ProviderAuthSummary | null | undefined): void => {
    renderConnectLabel(auth);
  };
  const refreshAuth = async (
    passed: () => boolean = () => false,
  ): Promise<void> => {
    try {
      const response = await sendProviderMessageWithRetry({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "GET_PROVIDER_STATUS",
        payload: {},
      });
      if (passed()) return;
      rememberSettings(response?.settings ?? null);
      latestAuths = response?.auths ?? [];
      options.onRefreshes?.(response?.refreshes ?? []);
      renderAuth(authOfSelection(response?.auth ?? null));
      options.onAuths?.(latestAuths);
    } catch (error) {
      if (passed()) return;
      renderAuth(null);
      setStatus(
        failureText(
          copy(),
          providerMessageFailureCode(error) ?? "PROVIDER_STATUS_UNREADABLE",
        ),
        true,
      );
    }
  };
  const authOfSelection = (
    active: ProviderAuthSummary | null | undefined,
  ): ProviderAuthSummary | null => {
    if (active && active.phase !== null && active.phase !== "idle")
      return active;
    const providerId = selectedProviderId();
    return (
      latestAuths.find((auth) => auth.providerId === providerId) ??
      active ??
      null
    );
  };
  const terminal = (
    response: NonNullable<Awaited<ReturnType<typeof sendProviderMessage>>>,
  ): void => {
    const result = describeProviderTerminal(copy(), response);
    setStatus(result.text, result.alert);
    if (result.alert) connectProvider.focus();
  };
  const attemptOf = (
    response: NonNullable<Awaited<ReturnType<typeof sendProviderMessage>>>,
  ): ConnectAttempt => ({
    ok: response.ok && response.status?.phase === "success",
    ...describeProviderTerminal(copy(), response),
  });
  const unavailableAttempt = (): ConnectAttempt => ({
    ok: false,
    text: failureText(copy(), "TEMPORARILY_UNAVAILABLE"),
    alert: true,
  });
  const waitCompletion = async (
    timeoutMs: number,
    intervalMs: number,
    passed: () => boolean = () => false,
  ): Promise<void> => {
    const started = Date.now();
    let budgetMs = timeoutMs;
    while (!passed() && Date.now() - started < budgetMs) {
      await new Promise((resolve) => setTimeout(resolve, intervalMs));
      if (passed()) return;
      const response = await sendProviderMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "GET_PROVIDER_STATUS",
        payload: {},
      });
      if (passed()) return;
      if (!response) return;
      latestAuths = response.auths ?? [];
      options.onRefreshes?.(response.refreshes ?? []);
      renderAuth(authOfSelection(response.auth));
      options.onAuths?.(latestAuths);
      const pending =
        response.auth?.phase === "awaiting-approval"
          ? response.auth.approval
          : null;
      if (pending)
        budgetMs = Math.min(
          MAX_SIGN_IN_WAIT_MS,
          Math.max(budgetMs, pending.deadline - started),
        );
      const phase = describeProviderPhase(copy(), response.status);
      if (phase?.terminal) {
        setStatus(phase.text, phase.alert);
        return;
      }
      if (portalAwaiting(response.auth)) {
        setStatus(copy().portalAwaitingSignIn);
      } else if (phase) {
        setStatus(phase.text, phase.alert);
      }
    }
    if (passed()) return;
    setStatus(failureText(copy(), "TIMEOUT"), true);
  };
  const action = async (
    type:
      | "CONNECT_CONFIGURATION_PROVIDER"
      | "FETCH_CONFIGURATION_PROVIDER"
      | "DISCONNECT_CONFIGURATION_PROVIDER",
  ): Promise<ConnectAttempt> => {
    setBusy(true);
    setStatus(copy().loading);
    let attempt: ConnectAttempt;
    try {
      const response = await sendProviderMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type,
        payload: { providerId: selectedProviderId() ?? "" },
      });
      if (!response) throw new Error("Provider response missing.");
      terminal(response);
      attempt = attemptOf(response);
    } catch {
      setStatus(failureText(copy(), "TEMPORARILY_UNAVAILABLE"), true);
      connectProvider.focus();
      attempt = unavailableAttempt();
    } finally {
      setBusy(false);
      await refreshAuth();
      await options.onOperationSettled?.();
    }
    return attempt;
  };
  const refreshProvider = async (
    providerId: string,
  ): Promise<ProviderOperationOutcome> => {
    try {
      const response = await sendProviderMessage({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "FETCH_CONFIGURATION_PROVIDER",
        payload: { providerId },
      });
      if (!response) throw new Error("Provider response missing.");
      const result = describeProviderTerminal(copy(), response);
      return {
        ok: !result.alert,
        text: result.text,
        code: terminalCode(response),
      };
    } catch {
      return {
        ok: false,
        text: failureText(copy(), "TEMPORARILY_UNAVAILABLE"),
        code: "TEMPORARILY_UNAVAILABLE",
      };
    }
  };
  const settle = async (): Promise<void> => {
    await refreshAuth();
    await options.onOperationSettled?.();
  };
  const signInToIdentityCenter = async (): Promise<ConnectAttempt> => {
    if (signInRunning) return { ok: false, text: "", alert: false };
    signInRunning = true;
    setBusy(true);
    setStatus(copy().loading);
    const providerId = selectedProviderId() ?? "";
    let fired = false;
    let expire = (): void => {};
    const expired = new Promise<typeof EXPIRED>(
      (resolve) => (expire = () => resolve(EXPIRED)),
    );
    const timer = setTimeout(() => {
      fired = true;
      expire();
    }, CONNECT_RESPONSE_DEADLINE_MS);
    const passed = (): boolean => fired;
    const within = <T>(p: Promise<T>): Promise<T | typeof EXPIRED> =>
      Promise.race([p, expired]);
    const pending = sendProviderMessage({
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "CONNECT_CONFIGURATION_PROVIDER",
      payload: { providerId },
    }).catch(() => null);
    let attempt = unavailableAttempt();
    try {
      await within(waitCompletion(MAX_SIGN_IN_WAIT_MS, 1_000, passed));
      const response = await within(pending);
      if (response === EXPIRED) {
        setStatus(failureText(copy(), "TIMEOUT"), true);
        connectProvider.focus();
        options.onSignInFailed?.(providerId, "TIMEOUT");
        attempt = {
          ok: false,
          text: failureText(copy(), "TIMEOUT"),
          alert: true,
        };
      } else if (response) {
        terminal(response);
        if (!response.ok)
          options.onSignInFailed?.(
            providerId,
            terminalCode(response) ?? "UNSPECIFIED_FAILURE",
          );
        attempt = attemptOf(response);
      }
    } finally {
      signInRunning = false;
      setBusy(false);
      try {
        if (!passed() && (await within(refreshAuth(passed))) !== EXPIRED)
          await within(Promise.resolve(options.onOperationSettled?.()));
      } finally {
        clearTimeout(timer);
      }
    }
    return attempt;
  };
  const resumeSignIn = async (): Promise<void> => {
    if (signInRunning) return;
    signInRunning = true;
    setBusy(true);
    try {
      await waitCompletion(MAX_SIGN_IN_WAIT_MS, 1_000);
    } finally {
      signInRunning = false;
      setBusy(false);
      await refreshAuth();
      await options.onOperationSettled?.();
    }
  };
  const grantConnectPermissions = async (): Promise<boolean> => {
    const result = await ensureConnectPermissions(
      connectPermissionOrigins(
        savedProviderSettings(),
        selectedProviderId() ?? "",
      ),
      gateway,
    );
    if (result.ok) return true;
    setStatus(failureText(copy(), result.code), true);
    connectProvider.focus();
    return false;
  };
  const connectSelected = (): Promise<ConnectAttempt> =>
    selectedEntry()?.kind === "s3"
      ? signInToIdentityCenter()
      : action("CONNECT_CONFIGURATION_PROVIDER");
  const connect = async (): Promise<void> => {
    if (selectedProviderId() === null) {
      setStatus(failureText(copy(), "PROVIDER_NOT_SELECTED"), true);
      return;
    }
    if (!(await grantConnectPermissions())) return;
    await connectSelected();
  };
  const connectGranted = async (): Promise<ConnectAttempt> => {
    if (selectedProviderId() === null) {
      const text = failureText(copy(), "PROVIDER_NOT_SELECTED");
      setStatus(text, true);
      return { ok: false, text, alert: true };
    }
    return connectSelected();
  };
  connectProvider.addEventListener("click", () => {
    void (async () => {
      await connect();
    })();
  });
  fetchProvider.addEventListener("click", () => {
    void action("FETCH_CONFIGURATION_PROVIDER");
  });
  disconnectProvider.addEventListener("click", () => {
    void action("DISCONNECT_CONFIGURATION_PROVIDER");
  });

  const setLocale = (next: Locale): void => {
    locale = next;
    const text = copy();
    selectedLabel.title = text.select;
    selectedHelp.textContent = text.selectHelp;
    fetchProvider.textContent = text.fetch;
    disconnectProvider.textContent = text.disconnect;
    retryStatus.textContent = text.retryStatus;
    renderSelection();
  };
  setLocale(locale);

  const load = async (): Promise<void> => {
    try {
      const response = await sendProviderMessageWithRetry({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "GET_PROVIDER_STATUS",
        payload: {},
      });
      if (!response?.ok || !response.settings)
        throw new ProviderStatusUnavailable(
          typeof response?.code === "string" ? response.code : null,
        );
      rememberSettings(response.settings);
      latestAuths = response.auths ?? [];
      options.onRefreshes?.(response.refreshes ?? []);
      renderAuth(authOfSelection(response.auth));
      options.onAuths?.(latestAuths);
      setStatus("");
      if (response.auth?.phase === "awaiting-approval") void resumeSignIn();
    } catch (error) {
      const code =
        providerMessageFailureCode(error) ??
        (error instanceof ProviderStatusUnavailable ? error.reported : null) ??
        "PROVIDER_STATUS_UNREADABLE";
      if (code === "PROVIDER_NOT_READY" && !retriedAfterStartup) {
        retriedAfterStartup = true;
        setStatus("");
        globalThis.setTimeout(() => void load(), PROVIDER_STARTUP_RETRY_MS);
        return;
      }
      providerState = failedRead(code);
      renderAuth(null);
      renderSelection();
      setStatus(failureText(copy(), code), true);
      options.onSettingsUnavailable?.(code);
    }
  };

  return {
    element: section,
    setLocale,
    setStatus,
    setBusy,
    savedSettings: savedProviderSettings,
    reportUnreadable: (code) => {
      providerState = failedRead(code);
      renderSelection();
    },
    rememberSettings,
    selectedProviderId,
    selectProvider,
    refreshAuth,
    connect,
    connectGranted,
    disconnect: async () => {
      await action("DISCONNECT_CONFIGURATION_PROVIDER");
    },
    refreshProvider,
    settle,
    load,
  };
};
