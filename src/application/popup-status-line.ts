import type {
  ProviderEntry,
  ProviderIntegrationSettings,
} from "../domain/provider-integration";
import { identityCenterMethodOf } from "../domain/identity-center-authorization";
import type { Locale } from "../domain/locale";
import { isProjectSignedOut } from "../domain/project-entry";
import {
  EMPTY_ORGANIZATION_RECORD,
  organizationPolicyPending,
  type OrganizationRecord,
} from "../domain/organization-record";
import type {
  ProviderAuthSummary,
  ProviderRefreshSummary,
} from "../shared/provider-integration-messages";
import {
  failedRead,
  loaded,
  unread,
  type ReadState,
} from "../domain/read-state";
import { ChromeStorageOrganizationRepository } from "../infrastructure/organization-repository";
import { organizationCopy } from "./organization-copy";
import { popupCopy } from "./popup-localization";
import {
  portalSessionRemaining,
  providerMessageFailureCode,
  sendProviderMessageWithRetry,
  sessionDeadlineInSight,
} from "./provider-ui";

export interface ProviderStatusRead {
  settings: ProviderIntegrationSettings;
  auths: readonly ProviderAuthSummary[];
  refreshes: readonly ProviderRefreshSummary[];
}

type StateKey =
  | "unreadable"
  | "portalBroken"
  | "authExpired"
  | "notConnected"
  | "projectSignedOut"
  | "fetchFailed"
  | "connecting"
  | "connected"
  | "noProvider";

const SEVERITY: Record<StateKey, number> = {
  unreadable: 8,
  portalBroken: 7,
  authExpired: 6,
  notConnected: 5,
  projectSignedOut: 4,
  fetchFailed: 3,
  connecting: 2,
  connected: 1,
  noProvider: 0,
};

const portalSessionEntry = (entry: ProviderEntry): boolean =>
  entry.kind === "s3" &&
  entry.awsDeployment !== undefined &&
  identityCenterMethodOf(entry.awsDeployment) === "portal-session";

class StatusRefused extends Error {
  constructor(readonly reported: string | null) {
    super(reported ?? "Provider state unavailable.");
  }
}

export interface PopupStatus {
  text: string;
  problem: boolean;
  review?: true;
}

export const describePopupStatus = (input: {
  locale: Locale;
  read: ReadState<ProviderStatusRead>;
  organization?: OrganizationRecord;
  portalOffered?: boolean;
  nowMs?: number;
}): PopupStatus => {
  const status = describeProviderStatus(input);
  return status.text === "" &&
    input.portalOffered === true &&
    input.read.kind === "loaded"
    ? { text: popupCopy(input.locale).statusPortalOffer, problem: false }
    : status;
};

const describeProviderStatus = (input: {
  locale: Locale;
  read: ReadState<ProviderStatusRead>;
  organization?: OrganizationRecord;
  nowMs?: number;
}): PopupStatus => {
  const { locale, read } = input;
  const now = input.nowMs ?? Date.now();
  const copy = popupCopy(locale);
  const line = (text: string, problem: boolean): PopupStatus => ({
    text,
    problem,
  });
  const review =
    input.organization !== undefined &&
    (input.organization.status === "awaiting-review" ||
      organizationPolicyPending(input.organization));
  const reviewLine: PopupStatus = {
    text: organizationCopy(locale).popupReview,
    problem: false,
    review: true,
  };
  if (read.kind === "unread") return { text: "", problem: false };
  if (read.kind === "failed") return line(copy.statusUnreadable, true);

  const { settings, auths, refreshes } = read.value;
  const live = settings.providers.filter((entry) => entry.enabled);
  if (live.length === 0) return review ? reviewLine : line("", false);

  let worst: StateKey = "connected";
  let authExpiredEntry: ProviderEntry | null = null;
  for (const entry of live) {
    const auth = auths.find((item) => item.providerId === entry.id);
    const refresh = refreshes.find((item) => item.providerId === entry.id);
    const signsIn = entry.kind === "s3";
    const connecting =
      auth?.phase === "preparing" || auth?.phase === "awaiting-approval";
    const authLapsed =
      signsIn &&
      !connecting &&
      auth !== undefined &&
      (auth.authState === "expired" ||
        (auth.authState === "connected" && auth.originsGranted === false));
    const neverConnected =
      signsIn &&
      !connecting &&
      (auth === undefined || auth.authState === "not-connected");
    const projectSignedOut =
      entry.kind === "project" && isProjectSignedOut(refresh);
    const fetchFailed = refresh?.lastOutcome === "failed";
    const portalBroken =
      (auth?.failureCode === "PORTAL_API_BROKEN" ||
        refresh?.lastFailureCode === "PORTAL_API_BROKEN") &&
      portalSessionEntry(entry);
    const state: StateKey = portalBroken
      ? "portalBroken"
      : authLapsed
        ? "authExpired"
        : neverConnected
          ? "notConnected"
          : projectSignedOut
            ? "projectSignedOut"
            : fetchFailed
              ? "fetchFailed"
              : connecting
                ? "connecting"
                : "connected";
    if (SEVERITY[state] > SEVERITY[worst]) {
      worst = state;
      if (state === "authExpired") authExpiredEntry = entry;
    }
  }
  const earliestDeadline = (): number | null => {
    let earliest: number | null = null;
    for (const entry of live) {
      const auth = auths.find((item) => item.providerId === entry.id);
      if (auth?.authState !== "connected" || auth.expiresAt === null) continue;
      const deadline = auth.expiresAt;
      if (!sessionDeadlineInSight(deadline, now)) continue;
      if (!portalSessionEntry(entry)) continue;
      if (earliest === null || deadline < earliest) earliest = deadline;
    }
    return earliest;
  };
  if (review && (worst === "connecting" || worst === "connected"))
    return reviewLine;
  const deadline = worst === "connected" ? earliestDeadline() : null;
  const text =
    worst === "portalBroken"
      ? copy.statusPortalBroken
      : worst === "authExpired"
        ? authExpiredEntry !== null && portalSessionEntry(authExpiredEntry)
          ? copy.statusAuthPortal
          : copy.statusAuth
        : worst === "notConnected"
          ? copy.statusNotConnected
          : worst === "projectSignedOut"
            ? copy.statusProjectSignedOut
            : worst === "fetchFailed"
              ? copy.statusFetchFailed
              : worst === "connecting"
                ? copy.statusConnecting
                : deadline !== null
                  ? copy.statusConnectedFor(
                      portalSessionRemaining(deadline, locale, now),
                    )
                  : "";
  return line(
    text,
    worst === "portalBroken" ||
      worst === "authExpired" ||
      worst === "notConnected" ||
      worst === "projectSignedOut" ||
      worst === "fetchFailed",
  );
};

export interface PopupStatusLine {
  readonly element: HTMLElement;
  load(): Promise<void>;
  render(): void;
}

export const createPopupStatusLine = (options: {
  document: Document;
  locale: () => Locale;
  send?: typeof sendProviderMessageWithRetry;
  retryDelayMs?: number;
  readOrganization?: () => Promise<OrganizationRecord>;
  offersPortal?: (providers: readonly ProviderEntry[]) => Promise<boolean>;
  openOptions?: () => void;
}): PopupStatusLine => {
  const send = options.send ?? sendProviderMessageWithRetry;
  const readOrganization =
    options.readOrganization ??
    (() => new ChromeStorageOrganizationRepository().read());
  const openOptions =
    options.openOptions ??
    (() => {
      chrome.runtime.openOptionsPage();
    });
  const element = options.document.createElement("p");
  element.id = "popup-status-line";
  element.className = "popup-status-line";
  element.setAttribute("role", "status");
  let read: ReadState<ProviderStatusRead> = unread();
  let organization: OrganizationRecord = EMPTY_ORGANIZATION_RECORD;
  let shown: PopupStatus = { text: "", problem: false };
  let portalOffered = false;
  let retriedAfterStartup = false;

  const render = (): void => {
    const status = describePopupStatus({
      locale: options.locale(),
      read,
      organization,
      portalOffered,
    });
    shown = status;
    element.textContent = status.text;
    element.hidden = status.text === "";
    element.classList.toggle("problem", status.problem);
    element.classList.toggle("review", status.review === true);
    if (status.review === true) element.setAttribute("tabindex", "0");
    else element.removeAttribute("tabindex");
  };
  const readRecord = async (): Promise<OrganizationRecord> => {
    try {
      return await readOrganization();
    } catch {
      return EMPTY_ORGANIZATION_RECORD;
    }
  };
  const loadProviderStatus = async (): Promise<void> => {
    try {
      const response = await send({
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "GET_PROVIDER_STATUS",
        payload: {},
      });
      if (!response?.ok || !response.settings)
        throw new StatusRefused(
          typeof response?.code === "string" ? response.code : null,
        );
      read = loaded({
        settings: response.settings,
        auths: response.auths ?? [],
        refreshes: response.refreshes ?? [],
      });
    } catch (error) {
      const code =
        providerMessageFailureCode(error) ??
        (error instanceof StatusRefused ? error.reported : null) ??
        "PROVIDER_STATUS_UNREADABLE";
      if (code === "PROVIDER_NOT_READY" && !retriedAfterStartup) {
        retriedAfterStartup = true;
        await new Promise((done) =>
          setTimeout(done, options.retryDelayMs ?? 400),
        );
        return loadProviderStatus();
      }
      read = failedRead(code);
    }
  };
  const load = async (): Promise<void> => {
    const [record] = await Promise.all([readRecord(), loadProviderStatus()]);
    organization = record;
    portalOffered =
      read.kind === "loaded" && options.offersPortal !== undefined
        ? await options
            .offersPortal(read.value.settings.providers)
            .catch(() => false)
        : false;
    render();
  };
  const activate = (): void => {
    if (shown.review === true) openOptions();
  };
  element.addEventListener("click", activate);
  element.addEventListener("keydown", (event) => {
    if (shown.review !== true) return;
    if (event.key !== "Enter" && event.key !== " ") return;
    event.preventDefault();
    openOptions();
  });
  render();
  return { element, load, render };
};
