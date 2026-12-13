import {
  SESSION_WORKSPACE_PROTOCOL_VERSION,
  validateSessionResponse,
  type SessionResponse,
  type SessionWorkspaceRequest,
} from "./shared/messages";
import {
  parseSessionViewResponse,
  SESSION_VIEW_PROTOCOL_VERSION,
  type SessionViewPayload,
  type SessionViewRequest,
} from "./shared/session-view-messages";
import "./session-details.css";
import { createSessionAdvancedSection } from "./application/session-advanced-section";
import type { LifecycleLocale } from "./application/lifecycle-view-controller";
import { popupCopy } from "./application/popup-localization";
import { requestFromBackground } from "./application/extension-request";
import {
  createThemeController,
  prefersDarkQuery,
} from "./application/theme-controller";
import {
  observeThemePreference,
  readThemePreference,
} from "./infrastructure/theme-preference-source";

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

let locale: LifecycleLocale = "en";
const root = document.querySelector("main");
if (!root) throw new Error("Session details root missing");
const heading = document.createElement("h1");
root.append(heading);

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
  return requestFromBackground({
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
const sendSessionView = async (
  type: SessionViewRequest["type"],
  payload:
    | Record<string, never>
    | Extract<
        SessionViewRequest,
        { type: "RUN_SESSION_VIEW_COMMAND" }
      >["payload"],
): Promise<SessionViewPayload> => {
  const asked = await named();
  return requestFromBackground({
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

const details = createSessionAdvancedSection({
  document,
  locale: () => locale,
  sendSession: (type) => sendSession(type),
  sendSessionView: (type, payload) => sendSessionView(type, payload),
  onLocale: (next) => {
    locale = next;
    applyLocale();
  },
});
root.append(details.element);

const applyLocale = (): void => {
  const title = popupCopy(locale).sessionDetails;
  document.documentElement.lang = locale;
  document.title = title;
  heading.textContent = title;
  details.applyLocale();
};
applyLocale();

void (async () => {
  await details.loadLifecycle();
  await details.loadWorkspace();
})();
