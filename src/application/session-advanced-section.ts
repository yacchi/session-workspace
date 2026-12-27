import { popupCopy } from "./popup-localization";
import {
  reduceSessionView,
  type SessionViewState,
} from "./session-workspace-controller";
import {
  lifecycleCopy,
  pressLifecycleAction,
  reduceLifecycleView,
  renderLifecycleView,
  type LifecycleActionRequest,
  type LifecycleViewState,
} from "./lifecycle-view-controller";
import type { Locale } from "../domain/locale";
import type {
  SessionResponse,
  SessionWorkspaceRequest,
} from "../shared/messages";
import type {
  SessionViewPayload,
  SessionViewRequest,
} from "../shared/session-view-messages";

export interface SessionAdvancedSectionDeps {
  document: Document;
  locale: () => Locale;
  sendSession: (
    type: SessionWorkspaceRequest["type"],
  ) => Promise<SessionResponse>;
  sendSessionView: (
    type: SessionViewRequest["type"],
    payload:
      | Record<string, never>
      | Extract<
          SessionViewRequest,
          { type: "RUN_SESSION_VIEW_COMMAND" }
        >["payload"],
  ) => Promise<SessionViewPayload>;
  onLocale: (locale: Locale) => void;
}

export interface SessionAdvancedSection {
  element: HTMLElement;
  applyLocale(): void;
  loadWorkspace(refresh?: boolean): Promise<void>;
  loadLifecycle(): Promise<void>;
}

export const createSessionAdvancedSection = (
  deps: SessionAdvancedSectionDeps,
): SessionAdvancedSection => {
  const { document } = deps;
  const copy = () => popupCopy(deps.locale());

  const element = document.createElement("div");
  element.className = "session-details";

  const workspace = document.createElement("section");
  workspace.className = "session-workspace";
  workspace.setAttribute("aria-labelledby", "session-workspace-title");
  const workspaceTitle = document.createElement("h2");
  workspaceTitle.id = "session-workspace-title";
  workspace.append(workspaceTitle);
  const workspaceStatus = document.createElement("p");
  workspaceStatus.setAttribute("role", "status");
  workspace.append(workspaceStatus);
  const workspaceBody = document.createElement("div");
  workspace.append(workspaceBody);
  const refreshSessions = document.createElement("button");
  refreshSessions.type = "button";
  workspace.append(refreshSessions);
  const nativeEnable = document.createElement("button");
  nativeEnable.type = "button";
  nativeEnable.hidden = true;
  workspace.append(nativeEnable);
  element.append(workspace);

  const lifecycleSection = document.createElement("section");
  lifecycleSection.className = "session-lifecycle";
  lifecycleSection.setAttribute("aria-labelledby", "lifecycle-title");
  const lifecycleTitle = document.createElement("h2");
  lifecycleTitle.id = "lifecycle-title";
  lifecycleSection.append(lifecycleTitle);
  const lifecycleStatus = document.createElement("p");
  lifecycleStatus.setAttribute("role", "status");
  lifecycleStatus.setAttribute("aria-live", "polite");
  lifecycleSection.append(lifecycleStatus);
  const lifecycleBody = document.createElement("div");
  lifecycleSection.append(lifecycleBody);
  element.append(lifecycleSection);

  let latestSessionRequest = 0;
  let sessionView: SessionViewState = { kind: "loading", token: 0 };
  let latestLifecycleRequest = 0;
  let lifecycleBusy = false;
  let lifecycleView: LifecycleViewState = { kind: "loading", token: 0 };
  let lifecycleFocusRowId: string | null = null;

  const applyLocale = (): void => {
    const text = copy();
    workspaceTitle.textContent = text.sessionWorkspace;
    refreshSessions.textContent = text.refreshSessions;
    nativeEnable.textContent = text.turnOnMultiSession;
    lifecycleTitle.textContent = text.lifecycleTitle;
  };
  applyLocale();

  const renderWorkspace = (response: SessionResponse): void => {
    const text = copy();
    workspaceBody.replaceChildren();
    if (!response.ok || !response.workspace) {
      nativeEnable.hidden = true;
      workspace.dataset.sessionState = "failure";
      workspaceStatus.textContent = text.sessionFailure;
      workspaceStatus.setAttribute("role", "alert");
      return;
    }
    const value = response.workspace;
    nativeEnable.hidden = value.multiSessionState !== "disabled";
    const live = value.sessions.filter(
      (session) => session.presence !== "unlisted",
    );
    if (!nativeEnable.hidden) {
      workspaceStatus.textContent = text.multiSessionRequiredNotice;
      workspaceStatus.setAttribute("role", "alert");
    } else {
      workspaceStatus.textContent = live.length
        ? text.observationsLoaded
        : text.noObservedSessions;
      workspaceStatus.setAttribute("role", "status");
    }
    workspace.dataset.sessionState = live.length ? "success" : "empty";
    if (!live.length) return;
    const list = document.createElement("ul");
    for (const session of live) {
      const item = document.createElement("li");
      const matchKind = session.label
        ? text.sessionMatchConfidence[session.label.matchKind]
        : null;
      item.textContent = session.label
        ? `${session.label.profileName} (${matchKind})`
        : text.unmatchedIdentity;
      if (session.here) {
        item.dataset.here = "true";
        const mark = document.createElement("span");
        mark.className = "session-details-here";
        mark.textContent = ` ${text.sessionHere}`;
        item.append(mark);
      }
      list.append(item);
    }
    workspaceBody.append(list);
  };

  const loadWorkspace = async (refresh = false): Promise<void> => {
    const text = copy();
    const token = ++latestSessionRequest;
    sessionView = { kind: "loading", token };
    workspace.dataset.sessionState = "loading";
    workspaceStatus.textContent = text.sessionLoading;
    workspaceStatus.setAttribute("role", "status");
    refreshSessions.disabled = true;
    try {
      const response = await deps.sendSession(
        refresh ? "REFRESH_SESSION_WORKSPACE" : "GET_SESSION_WORKSPACE",
      );
      sessionView = reduceSessionView(sessionView, token, response);
      if (token === latestSessionRequest) renderWorkspace(response);
    } catch {
      sessionView = reduceSessionView(sessionView, token, null);
      if (token === latestSessionRequest) {
        workspaceStatus.textContent = text.sessionFailure;
        workspaceStatus.setAttribute("role", "alert");
        workspaceBody.textContent = text.sessionFallback;
        workspace.dataset.sessionState = "failure";
      }
    } finally {
      if (token === latestSessionRequest) refreshSessions.disabled = false;
    }
  };

  refreshSessions.addEventListener("click", () => {
    void loadWorkspace(true);
  });
  nativeEnable.addEventListener("click", () => {
    void (async () => {
      nativeEnable.disabled = true;
      const response = await deps
        .sendSession("ENABLE_MULTI_SESSION")
        .catch(() => null);
      if (response?.ok === true && response.multiSessionOff === false) {
        const token = ++latestSessionRequest;
        sessionView = reduceSessionView(
          { kind: "loading", token },
          token,
          response,
        );
        renderWorkspace(response);
        refreshSessions.disabled = false;
      } else {
        workspaceStatus.textContent = copy().nativeEnableFallback;
        workspaceStatus.setAttribute("role", "alert");
      }
      nativeEnable.disabled = false;
    })();
  });

  const renderLifecycle = (
    state: LifecycleViewState,
    focusRowId?: string | null,
  ): void => {
    renderLifecycleView({
      document,
      section: lifecycleSection,
      status: lifecycleStatus,
      body: lifecycleBody,
      state,
      locale: deps.locale(),
      onAction: (request) => void runLifecycleAction(request),
      focusRowId,
    });
    if (lifecycleBusy) {
      const buttons = lifecycleBody.querySelectorAll("button");
      for (let index = 0; index < buttons.length; index++)
        buttons[index].disabled = true;
    }
  };

  async function runLifecycleAction(
    action: LifecycleActionRequest,
  ): Promise<void> {
    if (lifecycleBusy) return;
    lifecycleBusy = true;
    lifecycleFocusRowId = action.target.identitySlotKey;
    const buttons = lifecycleBody.querySelectorAll("button");
    for (let index = 0; index < buttons.length; index++)
      buttons[index].disabled = true;
    const lifecycle = lifecycleCopy(deps.locale());
    lifecycleStatus.textContent = copy().verifyingNative;
    let line: { text: string; role: "alert" | "status" } | null = null;
    try {
      const outcome = await pressLifecycleAction({
        send: (payload) =>
          deps.sendSessionView("RUN_SESSION_VIEW_COMMAND", payload),
        request: action,
        reload: loadLifecycle,
      });
      if (outcome === "refused")
        line = { text: lifecycle.failure, role: "alert" };
      else if (outcome === "manual")
        line = { text: lifecycle.manual, role: "status" };
    } finally {
      lifecycleBusy = false;
      await loadLifecycle();
    }
    if (line) {
      lifecycleStatus.textContent = line.text;
      lifecycleStatus.setAttribute("role", line.role);
    }
  }

  async function readLifecycle(): Promise<SessionViewPayload | null> {
    const token = ++latestLifecycleRequest;
    lifecycleView = { kind: "loading", token };
    renderLifecycle(lifecycleView);
    try {
      const response = await deps.sendSessionView("GET_SESSION_VIEW", {});
      if (token !== latestLifecycleRequest) return null;
      if (response.locale !== null) deps.onLocale(response.locale);
      lifecycleView = reduceLifecycleView(lifecycleView, token, response);
      renderLifecycle(lifecycleView, lifecycleFocusRowId);
      if (!lifecycleBusy) lifecycleFocusRowId = null;
      return response;
    } catch {
      if (token !== latestLifecycleRequest) return null;
      lifecycleView = reduceLifecycleView(lifecycleView, token, null);
      renderLifecycle(lifecycleView);
      return null;
    }
  }

  async function loadLifecycle(): Promise<void> {
    await readLifecycle();
  }

  return {
    element,
    applyLocale,
    loadWorkspace,
    loadLifecycle,
  };
};
