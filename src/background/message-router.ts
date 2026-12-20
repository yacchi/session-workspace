import type { DiagnosticErrorCategory } from "../domain/diagnostic-error-category";
import { diagnostic } from "../domain/diagnostics";
import type { PortalShortcutAccess } from "../domain/portal-shortcut";
import { portalShortcutUrl } from "../domain/portal-shortcut";
import type { Locale } from "../domain/locale";
import { networkDeadline } from "../domain/network-deadline";
import { slotMoves } from "../domain/same-account-entry";
import {
  ConfigurationService,
  type TagRulesReader,
} from "../application/configuration-service";
import { SessionService } from "../application/session-service";
import {
  SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
  type ConsoleSessionIssueDispatch,
  type ConsoleSessionOpener,
  type ConsoleSessionIssueRequest,
  type ConsoleSessionIssueSpeculation,
  type ConsoleSessionIssueSpeculationRequest,
  type ConsoleSessionArrivalDispatch,
  type ConsoleSessionArrivalRequest,
  type ConsoleSwitchDispatch,
  type ConsoleSwitchTab,
  type ConsoleTabRefusal,
  type DeadEndLanding,
  type DirectSwitchRequest,
  type ElevationBrowser,
  type ElevationCoordinator,
  type IssueShape,
  type IssuedRoute,
  type ProjectEntryOpenRequest,
  type StartElevationResult,
} from "../application/elevation-coordinator";
import type {
  HeldPress,
  PressAwaitingAuthorization,
} from "../application/press-awaiting-authorization";
import { pressedTargetOf } from "../domain/approval-notice";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import type {
  LifecycleBrowser,
  SessionLifecycleCoordinator,
  SessionViewPressResult,
} from "../application/session-lifecycle-coordinator";
import {
  consoleSessionKey,
  differentiatorOf,
  extractIdentitySlotKey,
  SUPPORTED_CONSOLE_DOMAIN,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../domain/session";
import {
  DEFAULT_CONSOLE_ENHANCEMENTS,
  type ConsoleEnhancements,
} from "../domain/console-enhancements";
import {
  canIssueSession,
  CONSOLE_HOME_URL,
  identityCenterBaseOf,
  MAX_AWS_SESSIONS,
  type IdentityCenterBase,
  type ListedSession,
} from "../domain/console-federation";
import { roleArnFor } from "../domain/sts-assume-role";
import {
  sessionIssueRoleUnavailable,
  type ConsoleSessionIssuer,
  type SessionIssueFailureCode,
} from "../application/identity-center-session-issuer";
import { withSessionDifferentiator } from "../domain/console-switch";
import { deadEndOf, type DeadEnd } from "../domain/dead-end";
import {
  projectEntryUrl,
  type ProjectEntryLookup,
} from "../domain/project-entry";
import { readProjectEntry } from "../infrastructure/connected-accounts";
import {
  attachSessionSlot,
  CONSOLE_DESTINATION_HOME_NOTE,
  planConsoleNavigation,
  type ConsoleNavigationPlan,
} from "../domain/console-navigation";
import {
  SESSION_DRIFT_DIAGNOSTIC_CODE,
  witnessConsoleKind,
  witnessRenewal,
} from "../domain/session-drift";
import type { PendingTransitionFailureCode } from "../domain/transition";
import { BLANK_TAB_URL, PrismConsoleSessions } from "./console-protocols";
import { ChromeStorageConfigurationRepository } from "../infrastructure/storage-repository";
import { localOnlyArea } from "../infrastructure/storage-areas";
import { ChromeStorageUiSettingsRepository } from "../infrastructure/ui-settings-repository";
import type { ManualIniRepository } from "../infrastructure/manual-ini-repository";
import { activateManualThroughComposition } from "../application/manual-activation";
import {
  routeRequest,
  validateContentResponse,
  ELEVATION_PROTOCOL_VERSION,
  validateElevationRequest,
  validateConfigurationSender,
  validateRequest,
  validateSessionWorkspaceRequest,
  SESSION_WORKSPACE_PROTOCOL_VERSION,
  validateSessionSender,
  validateContentFailureRequest,
  validateSessionChooserNamesRequest,
  validateSessionChooserDeadEndRequest,
  validateSessionChooserOpenPopupRequest,
  validateSwitchRoleContentDiagnosticRequest,
  validateConsoleResumeRequest,
  validProfileName,
  validateSwitchRoleSubmitEvidenceRequest,
  validateSwitchRoleContentResponse,
  type ConsoleResumeResponse,
  type ConsoleSwitchPayload,
  type SwitchRoleContentDiagnosticResponse,
  type ConsoleObservationResult,
  type ElevationResponse,
  type Response as ConfigurationResponse,
  type SessionChooserDeadEndResponse,
  type SessionChooserOpenPopupResponse,
  type SessionDisplayLabelProjection,
  type SessionResponse,
  type SwitchRoleSubmitEvidenceResponse,
  type SessionWorkspaceSummary,
} from "../shared/messages";
import type { SessionWorkspaceSnapshot } from "../application/session-reconciler";
import {
  validateConsoleLifecycleResponse,
  validateExactRecoverySubmitResponse,
  type ExactRecoverySubmissionPayload,
} from "../shared/lifecycle-messages";
import {
  servesRegularRealm,
  verifiedRegularWindow,
  verifyWindowRealm,
  type RequestOrigin,
  type VerifiedRegularWindowRef,
} from "../domain/browsing-realm";
import {
  parseSessionViewRequest,
  SESSION_VIEW_PROTOCOL_VERSION,
  type SessionViewRefusalCode,
  type SessionViewResponse,
  type SessionViewSection,
} from "../shared/session-view-messages";
import type { AwsSessionRecord } from "../domain/session";
import {
  lifecycleTargetBinding,
  type LifecycleFailureCode,
} from "../domain/lifecycle";
import { BoundedMutationReplay } from "../shared/mutation-replay";
import {
  type AutomaticRenewalPreparation,
  type AutomaticRenewalPreparationResult,
  type RenewalExecutionBrowser,
  RenewalCoordinator,
} from "../application/renewal-coordinator";
import {
  validateAuthorizeAutomaticRenewalRequest,
  validatePrepareAutomaticRenewalResponse,
  validateRenewalStatusRequest,
  type AuthorizeAutomaticRenewalResponse,
  type RenewalStatusResponse,
} from "../shared/renewal-messages";
import type { AwsSessionSnapshot, ObservedSessionRow } from "../domain/session";
import {
  snapshotFromSessionListing,
  type ConsoleSessionListing,
  listedSessionForTarget,
  slotKeyOfDifferentiator,
} from "../domain/session-list-snapshot";
import { ConsoleSessionListingSource } from "../infrastructure/console-session-listing";
import type {
  IssuingChoice,
  ProviderRuntimeController,
} from "./provider-runtime-controller";
import {
  validateProviderActionRequest,
  validateWarmIssuingRequest,
  validateProviderExtensionAction,
  validateProviderExtensionSender,
} from "../shared/provider-messages";
import {
  validateIdentityCenterCallbackRequest,
  validateIdentityCenterCallbackSender,
  type IdentityCenterCallbackResponse,
} from "../shared/identity-center-callback-messages";
import {
  validateProviderIntegrationRequest,
  type ProviderIntegrationResponse,
} from "../shared/provider-integration-messages";
import { validateProviderScriptBridgeRequest } from "../shared/provider-script-bridge";
import {
  validateIdentityCenterBaseRequest,
  type IdentityCenterBaseResponse,
} from "../shared/identity-center-base-messages";
import {
  extensionPageOf,
  organizationSenderAllowed,
  validateOrganizationRequest,
} from "../shared/organization-messages";
import type {
  OrganizationRequestHandler,
  OrganizationResponse,
} from "../shared/organization-messages";

export const CONSOLE_TAB_READY_ATTEMPTS = 40;
export const CONSOLE_TAB_READY_INTERVAL_MS = 250;
export const LANDING_LIST_ATTEMPTS = 3;
export const LANDING_LIST_RETRY_MS = 400;
const LANDING_LOGIN_HINT_SLOT = /^(\d{12})-[a-z0-9]{1,64}$/;

const landedLoginHintSlot = (
  landed: string | null,
  accountRef: string,
): string | null => {
  if (landed === null) return null;
  let hint: string | null;
  try {
    hint = new URL(landed).searchParams.get("login_hint");
  } catch {
    return null;
  }
  if (hint === null) return null;
  const match = LANDING_LOGIN_HINT_SLOT.exec(hint);
  return match !== null && match[1] === accountRef ? hint : null;
};

export class MutationReplayCache extends BoundedMutationReplay {}
const replaySenderContext = (
  kind: "popup" | "details" | "options" | "signin",
  sender: chrome.runtime.MessageSender,
): string =>
  `${kind}:${sender.documentId ?? sender.url ?? "extension-context"}:${
    sender.tab?.id ?? "no-tab"
  }`;

export type MessageRouterHooks = {
  onConfigurationActivated?: () => void;
  onReconcile?: () => void;
  onSubmitEvidence?: (tabId: number) => void;
};
export type SupportedTab = { id: number; url: string };

const fromOptionsPage = (sender: chrome.runtime.MessageSender): boolean =>
  extensionPageOf(sender) === "options";

const fromDevSurface = (sender: chrome.runtime.MessageSender): boolean =>
  __ARW_DEV_SURFACE__ && fromOptionsPage(sender);

const readRequestOrigin = (windowId: number): Promise<RequestOrigin> =>
  verifyWindowRealm(windowId, (id) => chrome.windows.get(id));

type IssueAttempt =
  | {
      kind: "issued";
      loginUrl: string;
      expiresAt: number | null;
      shape: IssueShape;
    }
  | { kind: "refused"; code: SessionIssueFailureCode; status?: string }
  | { kind: "target-invalid" }
  | { kind: "base-unknown" }
  | { kind: "aborted" };

const deferred = <T>() => {
  let settle!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((resolve) => {
    settle = resolve;
  });
  return { promise, settle };
};

class IssueSpeculation implements ConsoleSessionIssueSpeculation {
  private readonly withdrawal = new AbortController();
  private readonly listing = deferred<ListedSession[] | null>();
  private readonly destination = deferred<string | null>();
  private adopted = false;
  private readonly started: Promise<{ attempt: Promise<IssueAttempt> } | null>;

  constructor(
    start: (
      listing: Promise<ListedSession[] | null>,
      destination: Promise<string | null>,
      signal: AbortSignal,
    ) => Promise<{ attempt: Promise<IssueAttempt> } | null>,
  ) {
    this.started = start(
      this.listing.promise,
      this.destination.promise,
      this.withdrawal.signal,
    ).catch(() => null);
    void this.started.then((started) =>
      started?.attempt.catch(() => undefined),
    );
  }

  async adopt(
    listing: Promise<ListedSession[] | null>,
    destination: Promise<string | null>,
  ): Promise<{
    attempt: Promise<IssueAttempt>;
    withdrawal: AbortController;
  } | null> {
    if (this.adopted || this.withdrawal.signal.aborted) return null;
    this.adopted = true;
    this.listing.settle(listing);
    this.destination.settle(destination);
    const started = await this.started;
    return started
      ? { attempt: started.attempt, withdrawal: this.withdrawal }
      : null;
  }

  abort(): void {
    if (this.adopted) return;
    this.withdrawal.abort();
    this.listing.settle(null);
    this.destination.settle(null);
  }
}

type ObservedExpiry =
  | {
      expired: true;
      observedAt: number;
      identitySlotKey: IdentitySlotKey;
      cause: "expired" | "signed-out";
    }
  | { expired: false }
  | null;

const observeExpiredTab = async (tabId: number): Promise<ObservedExpiry> => {
  const requestId = crypto.randomUUID();
  try {
    const raw: unknown = await chrome.tabs.sendMessage(tabId, {
      protocolVersion: 1,
      requestId,
      type: "OBSERVE_EXPIRED_STATE",
      payload: {},
    });
    const response = validateConsoleLifecycleResponse(raw, requestId);
    if (!response?.ok) return null;
    return response.result.kind === "expired"
      ? {
          expired: true,
          observedAt: response.result.observedAt,
          identitySlotKey: response.result.identitySlotKey as IdentitySlotKey,
          cause: response.result.cause,
        }
      : response.result.kind === "not_expired"
        ? { expired: false }
        : null;
  } catch {
    return null;
  }
};

export class ChromeElevationBrowser implements ElevationBrowser {
  private readonly prism = new PrismConsoleSessions({
    note: (code, tabId, level) => this.note(code, tabId, level),
    measureSwitch: (tabId, destination) =>
      this.measureSwitch(tabId, destination),
  });

  private issuing: {
    issuer: (profileName: string) => Promise<IssuingChoice>;
    base: {
      read(): Promise<IdentityCenterBase | null>;
      write(value: IdentityCenterBase): Promise<void>;
    };
    region?: (profileName: string) => Promise<string | null>;
    portalShortcut?: (providerId: string) => PortalShortcutAccess | null;
    roleRefused?: (providerId: string) => void;
  } | null = null;

  enableSessionIssuing(deps: NonNullable<typeof this.issuing>): void {
    this.issuing = deps;
  }

  private async choiceFor(profileName: string): Promise<IssuingChoice | null> {
    if (!this.issuing) return null;
    try {
      return await this.issuing.issuer(profileName);
    } catch {
      return null;
    }
  }

  private async regionFor(profileName: string): Promise<string | null> {
    try {
      return (await this.issuing?.region?.(profileName)) ?? null;
    } catch {
      return null;
    }
  }

  identityCenterRegion(profileName: string): Promise<string | null> {
    return this.regionFor(profileName);
  }

  private observing: (() => Promise<boolean>) | null = null;
  observeSessionsWith(observe: () => Promise<boolean>): void {
    this.observing = observe;
  }
  async observeSessions(): Promise<boolean> {
    if (!this.observing) return false;
    try {
      return await this.observing();
    } catch {
      return false;
    }
  }

  async canIssueConsoleSession(profileName: string): Promise<boolean> {
    if (!this.issuing) return false;
    return (await this.choiceFor(profileName))?.kind === "issuer";
  }

  async connectionMissing(profileName: string): Promise<boolean> {
    return (await this.choiceFor(profileName))?.kind === "no-connection";
  }

  private async consoleKind(): Promise<"multi" | "single" | "unknown"> {
    const listing = await this.listing.read();
    const decided =
      listing.kind === "listed"
        ? "multi"
        : listing.kind === "absent"
          ? "single"
          : "unknown";
    await this.witnessKind(decided);
    return decided;
  }

  private async witnessKind(
    decided: "multi" | "single" | "unknown",
  ): Promise<void> {
    let tabsCarrySlotLabels: boolean | null = null;
    try {
      const tabs = await queryConsoleTabs();
      tabsCarrySlotLabels =
        tabs.length === 0
          ? null
          : tabs.some((tab) => extractIdentitySlotKey(tab.url) !== null);
    } catch {
      tabsCarrySlotLabels = null;
    }
    for (const drift of witnessConsoleKind(decided, tabsCarrySlotLabels))
      this.note(SESSION_DRIFT_DIAGNOSTIC_CODE[drift.kind], -1);
  }

  private async listSessions(): Promise<ListedSession[] | null> {
    const listing = await this.listing.read();
    return listing.kind === "listed" ? [...listing.sessions] : null;
  }

  async deadEndOfTab(tabId: number): Promise<DeadEnd | null> {
    try {
      const tab = await chrome.tabs.get(tabId);
      return regularRealmTab(tab) ? deadEndOf(tab.url) : null;
    } catch {
      return null;
    }
  }

  async arriveAtConsoleSession(
    payload: ConsoleSessionArrivalRequest,
  ): Promise<ConsoleSessionArrivalDispatch | null> {
    const listed = await this.listSessions();
    if (listed === null) return null;
    const match = listedSessionForTarget(
      listed,
      payload.accountRef,
      payload.roleName,
    );
    if (!match) return null;
    return this.enterSlot(match.differentiator, {
      sourceWindow: payload.sourceWindow,
      region: payload.region,
      fallbackRegion:
        (await this.regionFor(payload.targetProfileName)) ?? "us-east-1",
      ...(payload.intoTab === undefined ? {} : { intoTab: payload.intoTab }),
      ...(payload.landing === undefined ? {} : { landing: payload.landing }),
    });
  }

  private async enterSlot(
    differentiator: string,
    destination: {
      sourceWindow: VerifiedRegularWindowRef | null;
      region: string | null;
      fallbackRegion: string;
      intoTab?: number;
      landing?: DeadEndLanding;
    },
  ): Promise<ConsoleSessionArrivalDispatch | null> {
    const asked = destination.sourceWindow;
    const source = asked ? await activeRegularTabIn(asked) : null;
    const landing = destination.landing;
    const intoTab = landing?.tabId ?? destination.intoTab;
    if (intoTab === undefined) {
      const shown = await this.showOpenTabOfSlot(differentiator, asked, source);
      if (shown !== null)
        return {
          ok: true,
          tabId: shown,
          arrivedAt: Date.now(),
          openedTab: false,
          differentiator,
        };
    }
    const plan = planConsoleNavigation(
      landing?.destination ?? source?.url ?? null,
      destination.region,
    );
    if (plan.kind === "home")
      this.note(CONSOLE_DESTINATION_HOME_NOTE[plan.reason], -1, "info");
    const url = attachSessionSlot(
      plan,
      differentiator,
      destination.fallbackRegion,
    );
    if (url === null) return null;
    if (intoTab !== undefined) {
      try {
        await chrome.tabs.update(
          intoTab,
          landing === undefined ? { url } : { url, active: true },
        );
        return {
          ok: true,
          tabId: intoTab,
          arrivedAt: Date.now(),
          openedTab: false,
          differentiator,
        };
      } catch {
        return null;
      }
    }
    try {
      const opened = await chrome.tabs.create({
        url,
        active: true,
        ...(source
          ? { openerTabId: source.id }
          : asked
            ? { windowId: asked.windowId }
            : {}),
      });
      if (typeof opened.id !== "number") return null;
      this.note("CONSOLE_SESSION_ARRIVED_IN_NEW_TAB", opened.id, "info");
      return {
        ok: true,
        tabId: opened.id,
        arrivedAt: Date.now(),
        openedTab: true,
        differentiator,
      };
    } catch {
      return null;
    }
  }

  private async showOpenTabOfSlot(
    differentiator: string,
    asked: VerifiedRegularWindowRef | null,
    source: { id: number; url: string } | null,
  ): Promise<number | null> {
    const slotKey = slotKeyOfDifferentiator(differentiator);
    if (slotKey === null) return null;
    let open: (chrome.tabs.Tab & { id: number; url: string })[];
    try {
      open = (await chrome.tabs.query({})).filter(
        (tab): tab is chrome.tabs.Tab & { id: number; url: string } =>
          regularRealmTab(tab) && consoleSessionKey(tab.url) === slotKey,
      );
    } catch {
      return null;
    }
    const rank = (tab: chrome.tabs.Tab & { id: number }): number =>
      tab.id === source?.id ? 0 : tab.windowId === asked?.windowId ? 1 : 2;
    const expiredFlags = await Promise.all(
      open.map(async (tab) => {
        try {
          return (await observeExpiredTab(tab.id))?.expired === true;
        } catch {
          return false;
        }
      }),
    );
    const candidates = open.map((tab, index) => ({
      tab,
      expired: expiredFlags[index] ?? false,
    }));
    const [chosen] = candidates.sort(
      (a, b) =>
        Number(a.expired) - Number(b.expired) ||
        rank(a.tab) - rank(b.tab) ||
        (b.tab.lastAccessed ?? 0) - (a.tab.lastAccessed ?? 0),
    );
    const tab = chosen?.tab;
    if (!tab) return null;
    try {
      await chrome.tabs.update(tab.id, { active: true });
    } catch {
      return null;
    }
    if (tab.windowId !== asked?.windowId)
      await chrome.windows
        .update(tab.windowId, { focused: true })
        .catch(() => undefined);
    this.note("CONSOLE_SESSION_ARRIVED_IN_OPEN_TAB", tab.id, "info");
    return tab.id;
  }

  async tabsOfSlot(
    slotKey: IdentitySlotKey,
  ): Promise<{ id: number; url: string }[]> {
    try {
      return (await querySupportedTabs()).filter(
        (tab) => consoleSessionKey(tab.url) === slotKey,
      );
    } catch {
      return [];
    }
  }

  async activeTabIn(
    sourceWindow: VerifiedRegularWindowRef,
  ): Promise<{ id: number; url: string } | null> {
    return activeRegularTabIn(sourceWindow);
  }

  async signOutSlot(slotKey: IdentitySlotKey): Promise<boolean> {
    const left = await this.prism.leave(slotKey, this.now);
    this.listing.forget?.();
    return left.ok;
  }

  async carryTabs(
    tabs: readonly { id: number; url: string }[],
    differentiator: string,
  ): Promise<number> {
    let moved = 0;
    for (const move of slotMoves(
      tabs,
      differentiator,
      withSessionDifferentiator,
    ))
      try {
        await chrome.tabs.update(move.id, { url: move.url });
        moved += 1;
      } catch {
        continue;
      }
    return moved;
  }

  async returnToBasis(
    sourceWindow: VerifiedRegularWindowRef | null,
  ): Promise<ConsoleSessionArrivalDispatch | null> {
    const kind = await this.consoleKind();
    if (kind === "unknown") return null;
    if (kind === "single") return { ok: false, code: "MULTI_SESSION_DISABLED" };
    const listed = await this.listSessions();
    if (listed === null) return null;
    const held = new Set(
      listed.flatMap((session) => {
        const key = slotKeyOfDifferentiator(session.differentiator);
        return key ? [key] : [];
      }),
    );
    const candidates = (this.basisSlots?.() ?? []).filter((key) =>
      held.has(key),
    );
    if (candidates.length !== 1) {
      this.note("CONSOLE_SWITCH_SOURCE_SESSION_UNAVAILABLE", -1);
      return { ok: false, code: "CONSOLE_SOURCE_SESSION_UNAVAILABLE" };
    }
    return this.enterSlot(differentiatorOf(candidates[0]) ?? "", {
      sourceWindow,
      region: null,
      fallbackRegion: "us-east-1",
    });
  }

  speculateConsoleSessionIssue(
    request: ConsoleSessionIssueSpeculationRequest,
  ): ConsoleSessionIssueSpeculation | null {
    const issuing = this.issuing;
    if (!issuing) return null;
    return new IssueSpeculation(async (listing, destination, signal) => {
      const choice = await issuing.issuer(request.targetProfileName);
      if (choice.kind !== "issuer" || signal.aborted) return null;
      if (this.portalShortcutOf(request.shape, choice.providerId) !== null)
        return null;
      return {
        attempt: this.attemptIssue(
          choice.issuer,
          issuing.base,
          request,
          destination,
          listing,
          signal,
        ),
      };
    });
  }

  private admissionOf(
    listing: Promise<ListedSession[] | null>,
  ): Promise<boolean> {
    return listing.then((listed) => {
      if (listed === null) {
        this.note("SESSION_ISSUE_CAPACITY_UNKNOWN", -1, "info");
        return true;
      }
      return canIssueSession({
        sessionCount: listed.length,
        capacity: MAX_AWS_SESSIONS,
      });
    });
  }

  lookUpProjectEntry(target: {
    accountRef: string;
    roleName: string;
  }): Promise<ProjectEntryLookup> {
    return readProjectEntry(target);
  }

  async openProjectEntry(
    payload: ProjectEntryOpenRequest,
  ): Promise<ConsoleSessionIssueDispatch | null> {
    const admitted = this.admissionOf(this.listSessions());
    admitted.catch(() => undefined);

    const asked = payload.quietly ? null : payload.sourceWindow;
    const landing = payload.landing;
    const plan = landing
      ? planConsoleNavigation(landing.destination, payload.region)
      : planConsoleNavigation(
          asked ? await activeRegularTabUrlIn(asked) : null,
          payload.region,
        );
    if (!(await admitted))
      return { ok: false, code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED" };
    if (plan.kind === "home")
      this.note(CONSOLE_DESTINATION_HOME_NOTE[plan.reason], -1, "info");
    const url = projectEntryUrl({
      ...payload.projectEntry,
      redirectUrl: plan.url,
    });
    if (url === null)
      return { ok: false, code: "CONSOLE_SWITCH_TARGET_INVALID" };
    return withOpener(
      await this.openShortcut(url, payload, "project"),
      "project-entry",
    );
  }

  async issueConsoleSession(
    payload: ConsoleSessionIssueRequest,
    speculation?: ConsoleSessionIssueSpeculation,
  ): Promise<ConsoleSessionIssueDispatch | null> {
    const issuing = this.issuing;
    if (!issuing) return null;
    const choice = await issuing.issuer(payload.targetProfileName);
    if (choice.kind === "unready") {
      this.note("SESSION_ISSUE_PROVIDER_UNREADY", -1, "info");
      return null;
    }
    if (choice.kind === "no-connection") {
      this.note("SESSION_ISSUE_NO_CONNECTION", -1, "info");
      return null;
    }
    const shortcut = this.portalShortcutOf(payload.shape, choice.providerId);
    const issuer = choice.issuer;
    const listing = this.listSessions();
    const admitted = this.admissionOf(listing);
    admitted.catch(() => undefined);

    const refusal = (
      code: SessionIssueFailureCode,
    ): ConsoleSessionIssueDispatch => ({
      ok: false,
      code:
        code === "SESSION_ISSUE_UNAUTHORIZED"
          ? "IDENTITY_CENTER_AUTHORIZATION_REQUIRED"
          : code === "SESSION_ISSUE_AUTHORIZATION_UNREACHABLE"
            ? "SOURCE_IDENTITY_UNAVAILABLE"
            : code === "SESSION_ISSUE_ROLE_REFUSED"
              ? "TARGET_IDENTITY_MISMATCH"
              : code === "SESSION_ISSUE_NOT_ASSIGNED"
                ? "TARGET_NOT_CONFIGURED"
                : "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
    });
    const noteIssueFailure = (
      code: SessionIssueFailureCode,
      status?: string,
    ): void => {
      this.note(code, -1, "error", status);
    };

    const asked = payload.quietly ? null : payload.sourceWindow;
    const landing = payload.landing;
    const identityRegion = await this.regionFor(payload.targetProfileName);
    const plan = landing
      ? planConsoleNavigation(landing.destination, payload.region)
      : planConsoleNavigation(
          asked ? await activeRegularTabUrlIn(asked) : null,
          payload.region ?? identityRegion,
        );
    if (shortcut !== null) {
      if (!(await admitted))
        return { ok: false, code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED" };
      if (plan.kind === "home")
        this.note(CONSOLE_DESTINATION_HOME_NOTE[plan.reason], -1, "info");
      const session = await shortcut.session();
      if (session.kind === "unready") {
        this.note("SESSION_ISSUE_PROVIDER_UNREADY", -1, "info");
        return null;
      }
      if (session.kind === "signed-out") {
        noteIssueFailure("SESSION_ISSUE_UNAUTHORIZED", "AUTHORIZATION_EXPIRED");
        return refusal("SESSION_ISSUE_UNAUTHORIZED");
      }
      if (session.kind === "failed") {
        noteIssueFailure(
          "SESSION_ISSUE_AUTHORIZATION_UNREACHABLE",
          session.code,
        );
        return refusal("SESSION_ISSUE_AUTHORIZATION_UNREACHABLE");
      }
      const url = portalShortcutUrl({
        startUrl: shortcut.startUrl,
        accountId: payload.accountRef,
        roleName: payload.identityCenterBase?.roleName ?? payload.roleName,
        destination: plan.url,
      });
      if (url === null)
        return { ok: false, code: "CONSOLE_SWITCH_TARGET_INVALID" };
      return withOpener(
        await this.openShortcut(url, payload, "assignment"),
        "portal-shortcut",
      );
    }
    const destination = admitted.then((ok) => (ok ? plan.url : null));
    destination.catch(() => undefined);

    const open = async (
      loginUrl: string,
      expiresAt: number | null,
      route: IssueShape,
    ): Promise<ConsoleSessionIssueDispatch> => {
      const intoTab = landing ? landing.tabId : payload.replacing?.intoTab;
      if (intoTab !== undefined) {
        return this.openReplacing(
          intoTab,
          async () => {
            const login = await this.federationLogin(loginUrl);
            if (!login.ok) return null;
            const issuedAt = Date.now();
            const url = await this.landingUrl(
              plan,
              await listing,
              payload,
              login.url,
              identityRegion ?? "us-east-1",
            );
            return { url, issuedAt };
          },
          expiresAt,
          route,
          landing !== undefined,
        );
      }
      if (payload.quietly) {
        return (await this.federationLogin(loginUrl)).ok
          ? { ok: true, tabId: null, issuedAt: Date.now(), expiresAt, route }
          : { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
      }
      const login = await this.federationLogin(loginUrl);
      if (!login.ok) {
        return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
      }
      const issuedAt = Date.now();
      const url = await this.landingUrl(
        plan,
        await listing,
        payload,
        login.url,
        identityRegion ?? "us-east-1",
      );
      try {
        const tab = await chrome.tabs.create({ url, active: true });
        return typeof tab.id === "number"
          ? { ok: true, tabId: tab.id, issuedAt, expiresAt, route }
          : { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" };
      } catch {
        return { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" };
      }
    };

    const adopted =
      speculation instanceof IssueSpeculation
        ? await speculation.adopt(listing, destination)
        : null;
    const withdrawal = adopted?.withdrawal ?? new AbortController();
    const attempt =
      adopted?.attempt ??
      this.attemptIssue(
        issuer,
        issuing.base,
        payload,
        destination,
        listing,
        withdrawal.signal,
      );
    attempt.catch(() => undefined);
    if (!(await admitted)) {
      withdrawal.abort();
      return { ok: false, code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED" };
    }
    if (plan.kind === "home")
      this.note(CONSOLE_DESTINATION_HOME_NOTE[plan.reason], -1, "info");
    const outcome = await attempt;
    switch (outcome.kind) {
      case "issued":
        return withOpener(
          await open(outcome.loginUrl, outcome.expiresAt, outcome.shape),
          "credentials",
        );
      case "refused":
        noteIssueFailure(outcome.code, outcome.status);
        if (sessionIssueRoleUnavailable(outcome.code))
          issuing.roleRefused?.(choice.providerId);
        return refusal(outcome.code);
      case "target-invalid":
        return { ok: false, code: "CONSOLE_SWITCH_TARGET_INVALID" };
      case "base-unknown":
        this.note("SESSION_ISSUE_BASE_UNKNOWN", -1, "info");
        return null;
      case "aborted":
        return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
    }
  }

  private async federationLogin(
    loginUrl: string,
  ): Promise<{ ok: boolean; url: string | null }> {
    try {
      const answered = await fetch(loginUrl, {
        credentials: "include",
        redirect: "follow",
        signal: networkDeadline(),
      });
      return { ok: answered.ok, url: answered.url || null };
    } catch {
      return { ok: false, url: null };
    }
  }

  private async readLandingList(): Promise<ListedSession[] | null> {
    for (let attempt = 1; attempt <= LANDING_LIST_ATTEMPTS; attempt += 1) {
      if (attempt > 1)
        await new Promise((resolve) =>
          setTimeout(resolve, LANDING_LIST_RETRY_MS),
        );
      this.listing.forget?.();
      const listed = await this.listSessions().catch(() => null);
      if (listed !== null) return listed;
    }
    return null;
  }

  private async landingUrl(
    plan: ConsoleNavigationPlan,
    before: ListedSession[] | null,
    target: { accountRef: string; roleName: string },
    landed: string | null,
    fallbackRegion: string,
  ): Promise<string> {
    const hinted = landedLoginHintSlot(landed, target.accountRef);
    if (hinted !== null) {
      const slotted = attachSessionSlot(plan, hinted, fallbackRegion);
      if (slotted !== null) return slotted;
    }
    const after = await this.readLandingList();
    if (after === null) {
      this.note("SESSION_ISSUE_LANDING_LIST_UNAVAILABLE", -1, "info");
      return plan.url;
    }
    const fresh =
      before === null
        ? after
        : after.filter(
            (session) =>
              !before.some(
                (known) => known.differentiator === session.differentiator,
              ),
          );
    const chosen =
      listedSessionForTarget(fresh, target.accountRef, target.roleName) ??
      listedSessionForTarget(after, target.accountRef, target.roleName);
    const slotted = chosen
      ? attachSessionSlot(plan, chosen.differentiator, fallbackRegion)
      : null;
    if (slotted !== null) return slotted;
    this.note("SESSION_ISSUE_LANDING_UNLISTED", -1, "info");
    return plan.url;
  }

  private async openReplacing(
    intoTab: number | null,
    reach: () => Promise<{ url: string; issuedAt: number } | null>,
    expiresAt: number | null,
    route: IssuedRoute,
    activate = false,
  ): Promise<ConsoleSessionIssueDispatch> {
    let before: string | null = null;
    if (intoTab !== null) {
      try {
        before = (await chrome.tabs.get(intoTab)).url ?? null;
      } catch {
        return { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" };
      }
    }
    const reached = await reach();
    if (reached === null) {
      return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
    }
    const { url, issuedAt } = reached;
    let tabId: number;
    try {
      if (intoTab === null) {
        const tab = await chrome.tabs.create({ url, active: true });
        if (typeof tab.id !== "number") {
          return { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" };
        }
        tabId = tab.id;
      } else {
        await chrome.tabs.update(
          intoTab,
          activate ? { url, active: true } : { url },
        );
        tabId = intoTab;
      }
    } catch {
      return { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" };
    }
    await awaitConsoleArrival(tabId, before);
    return { ok: true, tabId, issuedAt, expiresAt, route };
  }

  private portalShortcutOf(
    shape: IssueShape | undefined,
    providerId: string,
  ): PortalShortcutAccess | null {
    if (shape !== "assignment") return null;
    try {
      return this.issuing?.portalShortcut?.(providerId) ?? null;
    } catch {
      return null;
    }
  }

  private async openShortcut(
    url: string,
    payload: ConsoleSessionIssueRequest,
    route: IssuedRoute,
  ): Promise<ConsoleSessionIssueDispatch> {
    const intoTab = payload.landing
      ? payload.landing.tabId
      : payload.replacing?.intoTab;
    if (intoTab !== undefined) {
      return this.openReplacing(
        intoTab,
        async () => ({ url, issuedAt: Date.now() }),
        null,
        route,
        payload.landing !== undefined,
      );
    }
    const issuedAt = Date.now();
    let tabId: number;
    try {
      const tab = await chrome.tabs.create({ url, active: !payload.quietly });
      if (typeof tab.id !== "number") {
        return { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" };
      }
      tabId = tab.id;
    } catch {
      return { ok: false, code: "CONSOLE_TAB_UNAVAILABLE" };
    }
    if (!payload.quietly) {
      return {
        ok: true,
        tabId,
        issuedAt,
        expiresAt: null,
        route,
      };
    }
    const arrived = await awaitConsoleArrival(tabId, null);
    await chrome.tabs.remove(tabId).catch(() => undefined);
    return arrived
      ? {
          ok: true,
          tabId: null,
          issuedAt,
          expiresAt: null,
          route,
        }
      : { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
  }

  private async attemptIssue(
    issuer: ConsoleSessionIssuer,
    remembered: {
      read(): Promise<IdentityCenterBase | null>;
      write(value: IdentityCenterBase): Promise<void>;
    },
    payload: ConsoleSessionIssueSpeculationRequest,
    destination: Promise<string | null>,
    listing: Promise<ListedSession[] | null>,
    signal: AbortSignal,
  ): Promise<IssueAttempt> {
    if (signal.aborted) return { kind: "aborted" };
    if (payload.shape !== "assumed") {
      const direct = await issuer.issue(
        {
          accountId: payload.accountRef,
          roleName: payload.roleName,
          destination,
        },
        { signal },
      );
      if ("aborted" in direct) return { kind: "aborted" };
      if (direct.ok)
        return {
          kind: "issued",
          loginUrl: direct.loginUrl,
          expiresAt: direct.expiresAt ?? null,
          shape: "assignment",
        };
      if (
        payload.shape === "assignment" ||
        direct.code !== "SESSION_ISSUE_NOT_ASSIGNED"
      )
        return { kind: "refused", code: direct.code, status: direct.status };
    }

    const roleArn = roleArnFor(payload.accountRef, payload.roleName);
    if (roleArn === null) return { kind: "target-invalid" };
    const witnessed = listing.then(async (listed) => {
      if (signal.aborted) return null;
      const observed = listed ? identityCenterBaseOf(listed) : null;
      if (observed) await remembered.write(observed);
      return observed ?? (await remembered.read());
    });
    witnessed.catch(() => undefined);
    const witnessedName = witnessed.then(
      (witness) => witness?.sessionName ?? null,
    );
    witnessedName.catch(() => undefined);
    const declared = payload.identityCenterBase;
    const base = declared ? Promise.resolve(declared) : witnessed;
    const chained = await issuer.issue(
      base.then((known) =>
        known && !signal.aborted
          ? {
              accountId: known.accountId,
              roleName: known.roleName,
              assumeRoleArn: roleArn,
              roleSessionName: payload.roleSessionName ?? witnessedName,
              destination,
            }
          : null,
      ),
      { signal },
    );
    await witnessed;
    if (signal.aborted) return { kind: "aborted" };
    if (!(await base)) return { kind: "base-unknown" };
    if ("aborted" in chained) return { kind: "aborted" };
    if (!chained.ok)
      return { kind: "refused", code: chained.code, status: chained.status };
    return {
      kind: "issued",
      loginUrl: chained.loginUrl,
      expiresAt: chained.expiresAt ?? null,
      shape: "assumed",
    };
  }
  constructor(
    private readonly diagnostics?: ProviderDiagnosticsSink,
    private readonly now: () => number = Date.now,
    private readonly basisSlots?: () => readonly IdentitySlotKey[],
    private readonly listing: {
      read(): Promise<ConsoleSessionListing>;
      forget?(): void;
    } = new ConsoleSessionListingSource(),
  ) {}
  private note(
    code: string,
    tabId: number,
    level: "error" | "info" = "error",
    status?: string,
  ): void {
    void this.diagnostics
      ?.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
          area: "switch",
          level,
          code,
          detail: status === undefined ? { tabId } : { tabId, status },
        }),
      )
      .catch(() => undefined);
  }
  async resolveConsoleTab(
    sourceIdentitySlotKey: IdentitySlotKey | null,
    preferredSourceSlotKey: IdentitySlotKey | null = null,
  ): Promise<ConsoleSwitchTab | ConsoleTabRefusal | null> {
    const kind = await this.consoleKind();
    let multiSession = kind === "multi";
    const fromOpenTabs = async (): Promise<ConsoleSwitchTab | null> => {
      try {
        const tabs = await queryConsoleTabs();
        if (kind === "unknown")
          multiSession = tabs.some(
            (tab) => extractIdentitySlotKey(tab.url) !== null,
          );
        const usable = sourceIdentitySlotKey
          ? tabs.filter(
              (tab) => consoleSessionKey(tab.url) === sourceIdentitySlotKey,
            )
          : this.preferredFirst(
              this.basisFirst(await this.frontMostFirst(tabs)),
              preferredSourceSlotKey,
            );
        if (
          sourceIdentitySlotKey === null &&
          preferredSourceSlotKey !== null &&
          !tabs.some(
            (tab) => consoleSessionKey(tab.url) === preferredSourceSlotKey,
          )
        ) {
          const asPreferred = await this.askAsHeldSession(
            preferredSourceSlotKey,
          );
          if (asPreferred) return asPreferred;
        }
        const [existing] = usable;
        if (existing) return { tabId: existing.id, opened: false };
        return null;
      } catch {
        return null;
      }
    };
    const openTab = await fromOpenTabs();
    if (openTab) return openTab;
    if (multiSession) {
      const asHeld = await this.askAsHeldSession(
        sourceIdentitySlotKey ?? preferredSourceSlotKey,
      );
      if (asHeld) return asHeld;
      this.note("CONSOLE_SWITCH_SOURCE_SESSION_UNAVAILABLE", -1);
      return { refusedBecause: "CONSOLE_SOURCE_SESSION_UNAVAILABLE" };
    }
    return this.openConsoleTab(null);
  }

  private preferredFirst(
    tabs: readonly SupportedTab[],
    preferred: IdentitySlotKey | null,
  ): SupportedTab[] {
    if (!preferred) return [...tabs];
    const matching = tabs.filter(
      (tab) => consoleSessionKey(tab.url) === preferred,
    );
    return matching.length === 0
      ? [...tabs]
      : [...matching, ...tabs.filter((tab) => !matching.includes(tab))];
  }

  private basisFirst(tabs: readonly SupportedTab[]): SupportedTab[] {
    const basis = this.basisSlots?.() ?? [];
    if (basis.length === 0) return [...tabs];
    const known = new Set(basis);
    const preferred = tabs.filter((tab) => {
      const key = consoleSessionKey(tab.url);
      return key !== null && known.has(key);
    });
    return [...preferred, ...tabs.filter((tab) => !preferred.includes(tab))];
  }

  private async frontMostFirst(
    tabs: readonly SupportedTab[],
  ): Promise<SupportedTab[]> {
    const [active] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const front = tabs.find((tab) => tab.id === active?.id);
    return front ? [front, ...tabs.filter((tab) => tab !== front)] : [...tabs];
  }

  private async measureSwitch(
    tabId: number,
    destination: string,
  ): Promise<void> {
    try {
      const tab = await chrome.tabs.get(tabId);
      const asked =
        typeof tab.url === "string" ? extractIdentitySlotKey(tab.url) : null;
      const granted = extractIdentitySlotKey(destination);
      this.note(
        asked === null || granted === null
          ? "CONSOLE_SWITCH_SLOT_UNKNOWN"
          : asked === granted
            ? "CONSOLE_SWITCH_SLOT_REPLACED_IN_PLACE"
            : "CONSOLE_SWITCH_SLOT_SEPARATE",
        tabId,
        "info",
      );
    } catch {
      this.note("CONSOLE_SWITCH_SLOT_UNKNOWN", tabId, "info");
    }
  }

  private async askAsHeldSession(
    wanted: IdentitySlotKey | null,
  ): Promise<ConsoleSwitchTab | null> {
    if (!wanted) return null;
    const listed = await this.listSessions();
    const held = (listed ?? []).some(
      (session) => slotKeyOfDifferentiator(session.differentiator) === wanted,
    );
    if (!held) return null;
    const anywhere =
      (await this.anyConsoleTab()) ?? (await this.openBlankTab());
    if (!anywhere) return null;
    this.note(
      "CONSOLE_SWITCH_SOURCE_SESSION_OFFSCREEN",
      anywhere.tabId,
      "info",
    );
    return { ...anywhere, postToSlotKey: wanted };
  }

  private async anyConsoleTab(): Promise<ConsoleSwitchTab | null> {
    try {
      const tabs = await queryConsoleTabs();
      if (!tabs.length) return null;
      const [active] = await chrome.tabs
        .query({ active: true, lastFocusedWindow: true })
        .catch(() => []);
      const chosen =
        tabs.find((tab) => tab.id === active?.id) ?? (tabs[0] as SupportedTab);
      return { tabId: chosen.id, opened: false };
    } catch {
      return null;
    }
  }

  private async openBlankTab(): Promise<ConsoleSwitchTab | null> {
    try {
      const tab = await chrome.tabs.create({
        url: "about:blank",
        active: true,
      });
      return typeof tab.id === "number"
        ? { tabId: tab.id, opened: true }
        : null;
    } catch {
      this.note("CONSOLE_SWITCH_TAB_OPEN_FAILED", -1);
      return null;
    }
  }

  private async openConsoleTab(
    from: string | null,
  ): Promise<ConsoleSwitchTab | null> {
    try {
      const tab = await chrome.tabs.create({
        url: from ?? CONSOLE_HOME_URL,
        active: true,
      });
      if (typeof tab.id !== "number") return null;
      return (await this.awaitContentScript(tab.id))
        ? { tabId: tab.id, opened: from === null }
        : null;
    } catch {
      this.note("CONSOLE_SWITCH_TAB_OPEN_FAILED", -1);
      return null;
    }
  }
  private async awaitContentScript(tabId: number): Promise<boolean> {
    for (let attempt = 0; attempt < CONSOLE_TAB_READY_ATTEMPTS; attempt += 1) {
      if (await contentScriptAnswered(tabId)) return true;
      await new Promise((resolve) =>
        setTimeout(resolve, CONSOLE_TAB_READY_INTERVAL_MS),
      );
    }
    this.note("CONSOLE_SWITCH_TAB_NOT_READY", tabId);
    return false;
  }
  async submitConsoleSwitch(
    tabId: number,
    payload: ConsoleSwitchPayload,
    postToSlotKey: IdentitySlotKey | null = null,
    landing?: DeadEndLanding,
  ): Promise<ConsoleSwitchDispatch> {
    const kind = await this.consoleKind();
    const prismTab = await this.prism.pageOfTab(tabId);
    const looksMulti = postToSlotKey !== null || Boolean(prismTab?.slotKey);
    if (kind === "multi" || (kind === "unknown" && looksMulti)) {
      const slotKey = postToSlotKey ?? prismTab?.slotKey ?? null;
      if (slotKey === null) {
        this.note("CONSOLE_SWITCH_SOURCE_SESSION_UNAVAILABLE", tabId);
        return { ok: false, code: "CONSOLE_SOURCE_SESSION_UNAVAILABLE" };
      }
      const dispatch = await this.prism.submit(
        tabId,
        slotKey,
        landing?.destination ?? prismTab?.url ?? CONSOLE_HOME_URL,
        payload,
        landing?.tabId,
      );
      if (
        (!dispatch.ok || landing !== undefined) &&
        prismTab?.url === BLANK_TAB_URL
      )
        await chrome.tabs.remove(tabId).catch(() => undefined);
      return dispatch;
    }
    this.note("CONSOLE_SWITCH_SOURCE_SESSION_UNAVAILABLE", tabId);
    return { ok: false, code: "MULTI_SESSION_DISABLED" };
  }
}

export class ChromeRenewalBrowser implements RenewalExecutionBrowser {
  private readonly prism = new PrismConsoleSessions({
    note: () => undefined,
    measureSwitch: async () => undefined,
  });

  constructor(
    private readonly observe: () => Promise<AwsSessionSnapshot | null>,
    private readonly listing: {
      read(): Promise<ConsoleSessionListing>;
      forget?(): void;
    } = SHARED_SESSION_LISTING,
    private readonly issueAgain: (
      profileName: string,
    ) => Promise<{ ok: boolean; code?: string; expiresAt?: number | null }>,
    private readonly note?: (code: string) => void,
  ) {}

  async reissue(input: {
    profileName: string;
  }): Promise<
    | { ok: true; renewedAt: number; expiresAt: number | null }
    | { ok: false; code: PendingTransitionFailureCode }
  > {
    const answered = await this.issueAgain(input.profileName);
    if (answered.ok)
      return {
        ok: true,
        renewedAt: Date.now(),
        expiresAt: answered.expiresAt ?? null,
      };
    return {
      ok: false,
      code: (answered.code ??
        "CONSOLE_SWITCH_ENDPOINT_UNANSWERED") as PendingTransitionFailureCode,
    };
  }

  async renewInPlace(input: {
    sourceIdentitySlotKey: IdentitySlotKey;
    targetIdentitySlotKey: IdentitySlotKey;
    accountRef: string;
    roleName: string;
    displayName: string | null;
    color: string | null;
  }): Promise<
    | { ok: true; renewedAt: number }
    | { ok: false; code: PendingTransitionFailureCode }
    | null
  > {
    const listing = await this.listing.read();
    if (listing.kind !== "listed") return null;
    const before = this.rowOf(listing.sessions, input.targetIdentitySlotKey);
    const answer = await this.prism.renew(input.sourceIdentitySlotKey, {
      transitionId: crypto.randomUUID(),
      targetProfileName: input.roleName,
      accountRef: input.accountRef,
      roleName: input.roleName,
      displayName: input.displayName,
      color: input.color,
      region: null,
    });
    if (answer.ok) {
      this.listing.forget?.();
      await this.witnessRenewal(input.targetIdentitySlotKey, before);
    }
    return answer;
  }

  private rowOf(
    sessions: ReadonlyArray<ListedSession>,
    slotKey: IdentitySlotKey,
  ): ObservedSessionRow | null {
    const session = sessions.find(
      (candidate) =>
        slotKeyOfDifferentiator(candidate.differentiator) === slotKey,
    );
    return session
      ? {
          slotKey,
          identity: {
            accountId: null,
            accountName: session.accountAlias,
            principal: session.principalArn,
          },
          isCurrent: false,
          expiresAt: session.expiresAt,
          sessionId: session.sessionId,
          authenticatedAt: session.authenticatedAt,
        }
      : null;
  }

  private async witnessRenewal(
    slotKey: IdentitySlotKey,
    before: ObservedSessionRow | null,
  ): Promise<void> {
    try {
      const listing = await new ConsoleSessionListingSource().read();
      if (listing.kind !== "listed") return;
      for (const drift of witnessRenewal(
        slotKey,
        before,
        this.rowOf(listing.sessions, slotKey),
      ))
        this.note?.(SESSION_DRIFT_DIAGNOSTIC_CODE[drift.kind]);
    } catch {
      return;
    }
  }
  observeFreshSnapshot(): Promise<AwsSessionSnapshot | null> {
    return this.observe();
  }
  async openTemporaryTab(): Promise<number | null> {
    try {
      const tab = await chrome.tabs.create({
        url: "about:blank",
        active: false,
      });
      return typeof tab.id === "number" ? tab.id : null;
    } catch {
      return null;
    }
  }
  async navigateTemporaryTab(tabId: number, url: string): Promise<boolean> {
    try {
      await chrome.tabs.update(tabId, { url });
      return true;
    } catch {
      return false;
    }
  }
  async prepareAutomaticRenewal(
    tabId: number,
    payload: AutomaticRenewalPreparation,
  ): Promise<AutomaticRenewalPreparationResult | null> {
    const requestId = crypto.randomUUID();
    try {
      const raw: unknown = await chrome.tabs.sendMessage(tabId, {
        protocolVersion: 1,
        requestId,
        type: "PREPARE_AUTOMATIC_RENEWAL",
        payload,
      });
      const response = validatePrepareAutomaticRenewalResponse(raw, requestId);
      if (!response) return null;
      return response.ok
        ? { submittedAt: response.submittedAt }
        : {
            rejection:
              response.code === "AUTHORIZATION_REJECTED"
                ? "authorization-rejected"
                : "signin-incompatible",
          };
    } catch {
      return null;
    }
  }
  async closeTemporaryTab(tabId: number): Promise<void> {
    try {
      await chrome.tabs.remove(tabId);
    } catch {
      return;
    }
  }
}

export const SHARED_SESSION_LISTING = new ConsoleSessionListingSource();

export class ChromeLifecycleBrowser implements LifecycleBrowser {
  private readonly prism = new PrismConsoleSessions({
    note: () => undefined,
    measureSwitch: async () => undefined,
  });

  async signOutQuietly(
    target: AwsSessionRecord,
  ): Promise<{ tabId: number; verifiedAt: number } | null> {
    const listing = await this.listing.read();
    if (listing.kind !== "listed") return null;
    const left = await this.prism.leave(target.identitySlotKey, this.now);
    this.listing.forget?.();
    return left.ok ? { tabId: -1, verifiedAt: left.leftAt } : null;
  }

  constructor(
    private readonly now: () => number = Date.now,
    private readonly listing: {
      read(): Promise<ConsoleSessionListing>;
      forget?(): void;
    } = SHARED_SESSION_LISTING,
    private readonly issueAgain: (profileName: string) => Promise<{
      ok: boolean;
      code?: string;
      expiresAt?: number | null;
    }> = async () => ({ ok: false, code: "NO_ISSUER_WIRED" }),
    private readonly noteIssue?: (code: string) => void,
    private readonly canIssueAgain: (
      profileName: string,
    ) => Promise<boolean> = async () => false,
    private readonly pressesAwaitingSignIn?: Pick<
      PressAwaitingAuthorization,
      "hold"
    >,
    private readonly consoleEnhancements: () => Promise<ConsoleEnhancements> = async () =>
      DEFAULT_CONSOLE_ENHANCEMENTS,
  ) {}

  async reissue(
    profileName: string,
  ): Promise<
    | { ok: true; expiresAt: number | null }
    | { ok: false; code: LifecycleFailureCode; because?: string }
  > {
    const answered = await this.issueAgain(profileName);
    if (answered.ok) return { ok: true, expiresAt: answered.expiresAt ?? null };
    const because = answered.code ?? "ISSUE_UNANSWERED";
    this.noteIssue?.(because);
    return { ok: false, code: "ISSUE_DECLINED", because };
  }

  async canReissue(profileName: string): Promise<boolean> {
    return this.canIssueAgain(profileName);
  }

  awaitSignIn(press: HeldPress): boolean {
    return this.pressesAwaitingSignIn?.hold(press) ?? false;
  }

  async carryTabs(
    tabs: readonly { id: number; url: string }[],
    differentiator: string,
  ): Promise<number> {
    let moved = 0;
    const carry = async (id: number, url: string): Promise<boolean> => {
      try {
        await chrome.tabs.update(id, { url });
        return true;
      } catch {
        return false;
      }
    };
    for (const move of slotMoves(
      tabs,
      differentiator,
      withSessionDifferentiator,
    ))
      if (await carry(move.id, move.url)) moved += 1;
    return moved;
  }

  async openSignOutDialog(
    target: AwsSessionRecord,
    operationId: string,
  ): Promise<{ tabId: number; verifiedAt: number } | null> {
    const tabs = (await querySupportedTabs()).filter(
      (tab) => consoleSessionKey(tab.url) !== target.identitySlotKey,
    );
    if (
      !target.identity.accountId ||
      !target.identity.principal ||
      tabs.length === 0
    )
      return null;
    const tab = tabs[0];
    await chrome.tabs.update(tab.id, { active: true });
    const requestId = crypto.randomUUID();
    try {
      const raw: unknown = await chrome.tabs.sendMessage(tab.id, {
        protocolVersion: 1,
        requestId,
        type: "OPEN_EXACT_SIGN_OUT_DIALOG",
        payload: {
          operationId,
          identitySlotKey: target.identitySlotKey,
          accountId: target.identity.accountId,
          roleName: target.identity.principal.split("/").pop() ?? "",
        },
      });
      const response = validateConsoleLifecycleResponse(raw, requestId);
      return response?.ok &&
        response.result.kind === "dialog_verified" &&
        response.result.identitySlotKey === target.identitySlotKey
        ? { tabId: tab.id, verifiedAt: response.result.observedAt }
        : null;
    } catch {
      return null;
    }
  }
  async openOfficialRoleLink(
    url: string,
    active: boolean,
  ): Promise<number | null> {
    try {
      const tab = await chrome.tabs.create({ url, active });
      return typeof tab.id === "number" ? tab.id : null;
    } catch {
      return null;
    }
  }
  async prepareManualReentry(
    tabId: number,
    payload: {
      operationId: string;
      sourceProfileName: string;
      sourceIdentitySlotKey: IdentitySlotKey;
      sourceAccountRef: string;
      sourceRoleName: string;
      accountRef: string;
      roleName: string;
      displayName: string | null;
      color: string | null;
      locale: Locale;
    },
  ): Promise<boolean> {
    const requestId = crypto.randomUUID();
    try {
      const raw: unknown = await chrome.tabs.sendMessage(tabId, {
        protocolVersion: 1,
        requestId,
        type: "PREPARE_SWITCH_ROLE_FORM",
        payload: {
          transitionId: payload.operationId,
          sourceProfileName: payload.sourceProfileName,
          sourceIdentitySlotKey: payload.sourceIdentitySlotKey,
          sourceAccountRef: payload.sourceAccountRef,
          sourceRoleName: payload.sourceRoleName,
          accountRef: payload.accountRef,
          roleName: payload.roleName,
          displayName: payload.displayName,
          color: payload.color,
          locale: payload.locale,
        },
      });
      const response = validateSwitchRoleContentResponse(raw, requestId);
      return response?.ok === true && response.result.kind === "prepared";
    } catch {
      return false;
    }
  }
  async submitExactRecovery(
    tabId: number,
    payload: ExactRecoverySubmissionPayload,
  ): Promise<{ submittedAt: number } | null> {
    const requestId = crypto.randomUUID();
    try {
      const raw: unknown = await chrome.tabs.sendMessage(tabId, {
        protocolVersion: 1,
        requestId,
        type: "SUBMIT_EXACT_RECOVERY",
        payload,
      });
      const response = validateExactRecoverySubmitResponse(raw, requestId);
      return response?.ok ? { submittedAt: response.submittedAt } : null;
    } catch {
      return null;
    }
  }
  async observeFreshSessionSnapshot(
    excludedSlotKey: IdentitySlotKey,
  ): Promise<import("../domain/session").AwsSessionSnapshot | null> {
    const [listing, current] = await Promise.all([
      this.listing.read(),
      this.currentSessionOtherThan(excludedSlotKey),
    ]);
    return snapshotFromSessionListing(listing, current, Date.now());
  }
  private async currentSessionOtherThan(
    excludedSlotKey: IdentitySlotKey,
  ): Promise<ObservedSessionRow | null> {
    const tabs = (await querySupportedTabs()).filter(
      (tab) => consoleSessionKey(tab.url) !== excludedSlotKey,
    );
    for (const tab of tabs) {
      const result = await sendContent(tab.id, "CONSOLE_OBSERVATION_REQUEST");
      if (
        result.kind === "supported" &&
        result.value.current?.slotKey === consoleSessionKey(tab.url)
      )
        return result.value.current;
    }
    return null;
  }
  async tabUrl(tabId: number): Promise<string | null> {
    try {
      return (await chrome.tabs.get(tabId)).url ?? null;
    } catch {
      return null;
    }
  }
  async captureTabUrls(
    tabIds: ReadonlyArray<number>,
  ): Promise<Map<number, string>> {
    const result = new Map<number, string>();
    await Promise.all(
      tabIds.map(async (tabId) => {
        const url = await this.tabUrl(tabId);
        if (url) result.set(tabId, url);
      }),
    );
    return result;
  }
  async observeExpired(tabId: number): Promise<ObservedExpiry> {
    return observeExpiredTab(tabId);
  }
  async reloadTab(tabId: number): Promise<boolean> {
    try {
      await chrome.tabs.reload(tabId);
      return true;
    } catch {
      return false;
    }
  }
  async focusTab(tabId: number): Promise<void> {
    await chrome.tabs.update(tabId, { active: true });
  }
  async openConfirmedRecoveryPath(url: string): Promise<number | null> {
    try {
      const tab = await chrome.tabs.create({ url, active: true });
      return typeof tab.id === "number" ? tab.id : null;
    } catch {
      return null;
    }
  }
  async offerResume(
    identitySlotKey: IdentitySlotKey,
    profileName: string,
    locale: Locale,
  ): Promise<void> {
    if (!(await this.consoleEnhancements()).resumePrompt) return;
    let tabs: SupportedTab[];
    try {
      tabs = await querySupportedTabs();
    } catch {
      return;
    }
    for (const tab of tabs) {
      if (consoleSessionKey(tab.url) !== identitySlotKey) continue;
      await chrome.tabs
        .sendMessage(tab.id, {
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "SHOW_CONSOLE_RESUME_PROMPT",
          payload: { profileName, locale },
        })
        .catch(() => undefined);
    }
  }

  async announceSourceLapsed(
    identitySlotKey: IdentitySlotKey,
    sourceProfileName: string,
    locale: Locale,
  ): Promise<void> {
    if (!(await this.consoleEnhancements()).resumePrompt) {
      return;
    }
    let tabs: SupportedTab[];
    try {
      tabs = await querySupportedTabs();
    } catch {
      return;
    }
    for (const tab of tabs) {
      if (consoleSessionKey(tab.url) !== identitySlotKey) {
        continue;
      }
      await chrome.tabs
        .sendMessage(tab.id, {
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "SHOW_CONSOLE_SOURCE_LAPSED",
          payload: {
            sourceProfileName: validProfileName(sourceProfileName)
              ? sourceProfileName
              : null,
            locale,
          },
        })
        .catch(() => undefined);
    }
  }

  async announceResumed(
    identitySlotKey: IdentitySlotKey,
    locale: Locale,
  ): Promise<void> {
    let tabs: SupportedTab[];
    try {
      tabs = await querySupportedTabs();
    } catch {
      return;
    }
    for (const tab of tabs) {
      if (consoleSessionKey(tab.url) !== identitySlotKey) continue;
      await chrome.tabs
        .sendMessage(tab.id, {
          protocolVersion: 1,
          requestId: crypto.randomUUID(),
          type: "SHOW_CONSOLE_RESUMED",
          payload: { locale },
        })
        .catch(() => undefined);
    }
  }

  async announceReloading(tabId: number, locale: Locale): Promise<void> {
    await chrome.tabs
      .sendMessage(tabId, {
        protocolVersion: 1,
        requestId: crypto.randomUUID(),
        type: "SHOW_CONSOLE_RELOADING",
        payload: { locale },
      })
      .catch(() => undefined);
  }

  async openMultiSessionEnablement(): Promise<{
    tabId: number;
    verifiedAt: number;
  } | null> {
    const tabs = await querySupportedTabs();
    if (!tabs[0]) return null;
    await chrome.tabs.update(tabs[0].id, { active: true });
    const result = await sendContent(
      tabs[0].id,
      "OPEN_NATIVE_MULTI_SESSION_CONTROLS",
    );
    return result.kind === "supported"
      ? { tabId: tabs[0].id, verifiedAt: Date.now() }
      : null;
  }
}

export const queryConsoleTabs = async (): Promise<SupportedTab[]> =>
  (await chrome.tabs.query({})).flatMap((tab) =>
    regularRealmTab(tab) && isConsoleTabUrl(tab.url)
      ? [{ id: tab.id, url: tab.url }]
      : [],
  );

const regularRealmTab = (
  tab: chrome.tabs.Tab,
): tab is chrome.tabs.Tab & { id: number; url: string } =>
  typeof tab.id === "number" &&
  typeof tab.url === "string" &&
  tab.incognito === false;

const isConsoleTabUrl = (value: string): boolean => {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      !url.port &&
      (url.hostname === SUPPORTED_CONSOLE_DOMAIN ||
        url.hostname.endsWith(`.${SUPPORTED_CONSOLE_DOMAIN}`))
    );
  } catch {
    return false;
  }
};

const activeRegularTabIn = async (
  asked: VerifiedRegularWindowRef,
): Promise<{ id: number; url: string } | null> => {
  try {
    const tabs = await chrome.tabs.query({
      windowId: asked.windowId,
      active: true,
    });
    if (tabs.length !== 1) {
      return null;
    }
    const [active] = tabs;
    return regularRealmTab(active) && active.windowId === asked.windowId
      ? { id: active.id, url: active.url }
      : null;
  } catch {
    return null;
  }
};

const awaitConsoleArrival = async (
  tabId: number,
  before: string | null,
): Promise<boolean> => {
  let left = false;
  for (let attempt = 0; attempt < CONSOLE_TAB_READY_ATTEMPTS; attempt += 1) {
    let url: string | undefined;
    try {
      url = (await chrome.tabs.get(tabId)).url;
    } catch {
      return false;
    }
    const slotted = typeof url === "string" && extractIdentitySlotKey(url);
    if (slotted && (left || url !== before)) {
      return true;
    }
    if (!slotted) {
      left = true;
    }
    await new Promise((resolve) =>
      setTimeout(resolve, CONSOLE_TAB_READY_INTERVAL_MS),
    );
  }
  return false;
};

const activeRegularTabUrlIn = async (
  asked: VerifiedRegularWindowRef,
): Promise<string | null> => (await activeRegularTabIn(asked))?.url ?? null;

export const querySupportedTabs = async (): Promise<SupportedTab[]> =>
  (await chrome.tabs.query({})).flatMap((tab) =>
    regularRealmTab(tab) && consoleSessionKey(tab.url)
      ? [{ id: tab.id, url: tab.url }]
      : [],
  );

const summary = (
  workspace: SessionWorkspaceSnapshot | null,
): SessionWorkspaceSummary | null =>
  workspace && {
    ...workspace,
    sessions: workspace.sessions.map(
      ({ accountId, principal, tabCount, here, presence, label }) => ({
        accountId,
        principal,
        tabCount,
        here,
        presence,
        label: label
          ? {
              profileName: label.profileName,
              matchKind: label.matchKind,
              color: label.color,
              emphasis: label.emphasis,
              configurationRevision: label.configurationRevision,
            }
          : null,
      }),
    ),
  };

const CONTENT_ANSWER_DEADLINE_MS = 5_000;
const withinDeadline = (answer: Promise<unknown>): Promise<unknown> =>
  Promise.race([
    answer,
    new Promise<unknown>((resolve) =>
      setTimeout(() => resolve(null), CONTENT_ANSWER_DEADLINE_MS),
    ),
  ]);
const sendContent = async (
  tabId: number,
  type: "CONSOLE_OBSERVATION_REQUEST" | "OPEN_NATIVE_MULTI_SESSION_CONTROLS",
): Promise<ConsoleObservationResult> => {
  const requestId = crypto.randomUUID();
  try {
    const raw: unknown = await withinDeadline(
      chrome.tabs.sendMessage(tabId, {
        protocolVersion: 1,
        requestId,
        type,
        payload: {},
      }),
    );
    const response = validateContentResponse(raw, requestId);
    return response && "result" in response
      ? response.result
      : { kind: "temporarilyUnavailable" };
  } catch {
    return { kind: "temporarilyUnavailable" };
  }
};

const contentScriptAnswered = async (tabId: number): Promise<boolean> => {
  const requestId = crypto.randomUUID();
  try {
    const raw: unknown = await withinDeadline(
      chrome.tabs.sendMessage(tabId, {
        protocolVersion: 1,
        requestId,
        type: "CONSOLE_OBSERVATION_REQUEST",
        payload: {},
      }),
    );
    return validateContentResponse(raw, requestId) !== null;
  } catch {
    return false;
  }
};

export const distributeLabels = async (
  workspace: SessionWorkspaceSnapshot,
  revision: number,
  tabs: ReadonlyArray<SupportedTab>,
  visibleKeys?: ReadonlySet<string>,
  enhancements: ConsoleEnhancements = DEFAULT_CONSOLE_ENHANCEMENTS,
): Promise<void> => {
  const labels: SessionDisplayLabelProjection[] = workspace.sessions.flatMap(
    (session) =>
      session.label &&
      (!visibleKeys || visibleKeys.has(session.label.identitySlotKey))
        ? [
            {
              identitySlotKey: session.label.identitySlotKey,
              profileName: session.label.profileName,
              color: session.label.color,
              matchKind: session.label.matchKind,
              emphasis: session.label.emphasis,
              configurationRevision: session.label.configurationRevision,
            },
          ]
        : [],
  );
  await Promise.allSettled(
    tabs.map(async (tab) => {
      const requestId = crypto.randomUUID();
      const raw: unknown = await withinDeadline(
        chrome.tabs.sendMessage(tab.id, {
          protocolVersion: 1,
          requestId,
          type: "APPLY_SESSION_LABELS",
          payload: { labels, configurationRevision: revision, enhancements },
        }),
      );
      validateContentResponse(raw, requestId);
    }),
  );
};

export interface CoordinationResult {
  workspace: SessionWorkspaceSnapshot;
  availability: "supported" | "unsupported" | "temporarilyUnavailable";
  freshCurrent: {
    tabId: number;
    identitySlotKey: IdentitySlotKey;
    identity: ObservedIdentity;
    observedAt: number;
  } | null;
}

export const coordinateSessionWorkspace = async (
  sessions: SessionService,
  service: ConfigurationService,
  requestObservation: boolean,
  preferredTabId?: number,
  enhancements: () => Promise<ConsoleEnhancements> = async () =>
    DEFAULT_CONSOLE_ENHANCEMENTS,
  listing: { read(): Promise<ConsoleSessionListing> } = SHARED_SESSION_LISTING,
  loadedAt: ReadonlyMap<number, number> = new Map(),
  lastConsoleSlotKey: IdentitySlotKey | null = null,
): Promise<CoordinationResult> => {
  const [queriedTabs, active] = await Promise.all([
    querySupportedTabs(),
    service.getActive(),
  ]);
  const fallbackTabId = (
    await chrome.tabs
      .query({ active: true, lastFocusedWindow: true })
      .catch(() => [])
  )[0]?.id;
  const freshness = (tab: SupportedTab): number =>
    tab.id === preferredTabId
      ? Number.MAX_SAFE_INTEGER
      : (loadedAt.get(tab.id) ?? (tab.id === fallbackTabId ? 1 : 0));
  const tabs =
    preferredTabId === undefined &&
    loadedAt.size === 0 &&
    fallbackTabId === undefined
      ? queriedTabs
      : [...queriedTabs].sort(
          (left, right) => freshness(right) - freshness(left),
        );
  const profiles = active ? Object.values(active.graph.profilesByName) : [];
  const revision = active?.revision ?? 1;
  let availability: CoordinationResult["availability"] =
    "temporarilyUnavailable";
  let observation: ConsoleObservationResult | null = null;
  let freshCurrent: CoordinationResult["freshCurrent"] = null;
  if (requestObservation && tabs[0]) {
    observation = await sendContent(tabs[0].id, "CONSOLE_OBSERVATION_REQUEST");
    availability = observation.kind;
    if (observation.kind === "supported") {
      const senderKey = consoleSessionKey(tabs[0].url);
      if (
        !senderKey ||
        !observation.value.current ||
        observation.value.current.slotKey !== senderKey
      ) {
        observation = { kind: "unsupported", code: "AMBIGUOUS_SESSION" };
        availability = "unsupported";
      } else {
        freshCurrent = {
          tabId: tabs[0].id,
          identitySlotKey: observation.value.current.slotKey,
          identity: observation.value.current.identity,
          observedAt: observation.value.observedAt,
        };
      }
    }
  } else if (!requestObservation) {
    availability = sessions.getWorkspace()
      ? "supported"
      : "temporarilyUnavailable";
  } else if (!tabs.length) {
    availability = "unsupported";
  }
  const observed =
    observation?.kind === "supported"
      ? (snapshotFromSessionListing(
          await listing.read(),
          observation.value.current,
          observation.value.observedAt,
        ) ?? observation.value)
      : null;
  const frontUrl =
    queriedTabs.find((tab) => tab.id === fallbackTabId)?.url ?? null;
  const front =
    (frontUrl ? consoleSessionKey(frontUrl) : null) ?? lastConsoleSlotKey;
  const workspace = observed
    ? sessions.observe(observed, tabs, profiles, revision, front)
    : sessions.refresh(tabs, profiles, revision, front);
  await distributeLabels(
    workspace,
    revision,
    tabs,
    observation?.kind === "unsupported"
      ? new Set<string>()
      : sessions.visibleSlotKeys(),
    await enhancements(),
  );
  return { workspace, availability, freshCurrent };
};

export const observeSessionListing = async (
  sessions: SessionService,
  service: ConfigurationService,
  listing: {
    read(): Promise<ConsoleSessionListing>;
    forget?(): void;
  } = SHARED_SESSION_LISTING,
  now: () => number = Date.now,
  fresh = false,
): Promise<boolean> => {
  if (fresh) listing.forget?.();
  const [tabs, active, listed] = await Promise.all([
    querySupportedTabs(),
    service.getActive(),
    listing.read(),
  ]);
  const snapshot = snapshotFromSessionListing(listed, null, now());
  if (!snapshot) return false;
  sessions.observe(
    snapshot,
    tabs,
    active ? Object.values(active.graph.profilesByName) : [],
    active?.revision ?? 1,
  );
  return true;
};

const failure = (
  requestId: string,
  code:
    | "MESSAGE_INVALID"
    | "TEMPORARILY_UNAVAILABLE"
    | "UNSUPPORTED_SENDER"
    | "UNSUPPORTED_ADAPTER",
): SessionResponse => ({
  protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
  requestId,
  ok: false,
  code,
  workspace: null,
});

const tagRulesOf =
  (settings: ChromeStorageUiSettingsRepository): TagRulesReader =>
  async () =>
    (await settings.read()).settings;

export const registerMessageRouter = (
  service = new ConfigurationService(
    new ChromeStorageConfigurationRepository(),
    tagRulesOf(new ChromeStorageUiSettingsRepository(localOnlyArea())),
  ),
  hooks: MessageRouterHooks = {},
  runtime: {
    sessions?: SessionService;
    elevation: ElevationCoordinator;
    lifecycle: SessionLifecycleCoordinator;
    renewal?: RenewalCoordinator;
    provider?: ProviderRuntimeController;
    organization?: OrganizationRequestHandler;
    manualIni?: ManualIniRepository;
    onProviderObserved?: () => void;
    onSwitchAwaitingConfirmation?: (tabId: number) => void;
    consoleEnhancements?: () => Promise<ConsoleEnhancements>;
    onContentFailure?: (
      where: string,
      category: DiagnosticErrorCategory,
    ) => void;
    nameSessions?: (
      slots: ReadonlyArray<string>,
    ) => Promise<ReadonlyArray<{ slot: string; name: string }>>;
    lastConsoleSlot?: () => Promise<IdentitySlotKey | null>;
    pressesAwaitingSignIn?: Pick<PressAwaitingAuthorization, "hold">;
    identityCenterBase?: { read(): Promise<IdentityCenterBase | null> };
  },
): SessionService => {
  const mutationReplay = new MutationReplayCache();
  const tokenTaken = new Map<string, Promise<void>>();
  const sessions = runtime.sessions ?? new SessionService();
  const elevation = runtime.elevation;
  const lifecycle = runtime.lifecycle;
  const renewal = runtime.renewal;
  const providerRuntime = runtime.provider;
  const deadEndAvailable = async (accountId: string): Promise<boolean> => {
    const enhancements = runtime.consoleEnhancements
      ? await runtime.consoleEnhancements()
      : DEFAULT_CONSOLE_ENHANCEMENTS;
    if (!enhancements.sessionChooserNames) return false;
    const active = await service.getActive();
    return Object.values(active?.graph.profilesByName ?? {}).some(
      (profile) => profile.accountRef === accountId,
    );
  };
  const awaitingConfirmation = (
    result: StartElevationResult,
  ): StartElevationResult => {
    if (result.ok && result.transition.consoleTabId !== null) {
      runtime.onSwitchAwaitingConfirmation?.(result.transition.consoleTabId);
    }
    return result;
  };
  const directSwitch = async (
    request: DirectSwitchRequest,
  ): Promise<StartElevationResult> =>
    awaitingConfirmation(
      await sessions.serialize(() =>
        elevation.startDirect(
          request.targetProfileName,
          request.replaceSlotKey,
          request.sourceWindow,
          request.deadEndTabId ?? null,
        ),
      ),
    );
  const pressDirectSwitch = async (
    request: DirectSwitchRequest,
  ): Promise<StartElevationResult> => {
    const result = await directSwitch(request);
    if (result.ok || result.code !== "IDENTITY_CENTER_AUTHORIZATION_REQUIRED") {
      return result;
    }
    const active = await service.getActive().catch(() => null);
    const held =
      runtime.pressesAwaitingSignIn?.hold({
        target: pressedTargetOf(
          request.targetProfileName,
          active?.graph.profilesByName[request.targetProfileName],
        ),
        resume: async () => {
          await directSwitch({
            ...request,
            sourceWindow: request.sourceWindow
              ? verifiedRegularWindow(
                  await readRequestOrigin(request.sourceWindow.windowId),
                )
              : null,
          });
        },
      }) ?? false;
    return {
      ok: false,
      code: held
        ? "IDENTITY_CENTER_AUTHORIZATION_STARTED"
        : "SOURCE_IDENTITY_UNAVAILABLE",
    };
  };
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    const organizationRequest = validateOrganizationRequest(message);
    if (organizationRequest) {
      if (
        !runtime.organization ||
        !organizationSenderAllowed(
          organizationRequest.type,
          extensionPageOf(sender),
        )
      ) {
        sendResponse({
          protocolVersion: 1,
          requestId: organizationRequest.requestId,
          ok: false,
          code: "UNSUPPORTED_SENDER",
        } satisfies OrganizationResponse);
        return false;
      }
      void runtime.organization
        .handle(organizationRequest)
        .catch(
          () =>
            ({
              protocolVersion: 1,
              requestId: organizationRequest.requestId,
              ok: false,
              code: "FAILED",
            }) satisfies OrganizationResponse,
        )
        .then((response) => {
          try {
            sendResponse(response);
          } catch {
            return;
          }
        });
      return true;
    }
    if (validateProviderScriptBridgeRequest(message)) return false;
    const callbackRequest = validateIdentityCenterCallbackRequest(message);
    if (callbackRequest) {
      if (!providerRuntime || !validateIdentityCenterCallbackSender(sender)) {
        sendResponse({
          ok: false,
          code: "UNSUPPORTED_SENDER",
        } satisfies IdentityCenterCallbackResponse);
        return false;
      }
      void providerRuntime
        .completeIdentityCenterAuthorization(callbackRequest.payload)
        .catch(
          () =>
            ({
              ok: false,
              code: "TEMPORARILY_UNAVAILABLE",
            }) satisfies IdentityCenterCallbackResponse,
        )
        .then((response) => {
          try {
            sendResponse(response);
          } catch {
            return;
          }
        });
      return true;
    }
    const providerActionRequest = validateProviderActionRequest(message);
    if (providerActionRequest) {
      const action = validateProviderExtensionAction(message, sender);
      if (!providerRuntime || !action) {
        sendResponse({
          protocolVersion: 1,
          requestId: providerActionRequest.requestId,
          ok: false,
          code: "UNSUPPORTED_SENDER",
          status: null,
          settings: null,
        } satisfies ProviderIntegrationResponse);
        return false;
      }
      const execute = async (): Promise<ProviderIntegrationResponse> => {
        const result =
          action.type === "CONNECT_CONFIGURATION_PROVIDER"
            ? await providerRuntime.connect(action)
            : action.type === "FETCH_CONFIGURATION_PROVIDER"
              ? await providerRuntime.fetch(action)
              : action.type === "DISCONNECT_CONFIGURATION_PROVIDER"
                ? await providerRuntime.disconnect(action)
                : await providerRuntime.cancel(action);
        return {
          protocolVersion: 1,
          requestId: action.requestId,
          ok: result.ok,
          code: result.ok ? null : result.status.failureCode,
          status: result.status,
          settings: null,
        };
      };
      void mutationReplay
        .run(
          replaySenderContext("popup", sender),
          action,
          execute,
          () =>
            ({
              protocolVersion: 1,
              requestId: action.requestId,
              ok: false,
              code: "MESSAGE_INVALID",
              status: providerRuntime.status(),
              settings: null,
            }) satisfies ProviderIntegrationResponse,
        )
        .then(sendResponse)
        .catch(() =>
          sendResponse({
            protocolVersion: 1,
            requestId: action.requestId,
            ok: false,
            code: "TEMPORARILY_UNAVAILABLE",
            status: providerRuntime.status(),
            settings: null,
          } satisfies ProviderIntegrationResponse),
        );
      return true;
    }
    const providerRequest = validateProviderIntegrationRequest(message);
    if (providerRequest) {
      if (!providerRuntime || !validateProviderExtensionSender(sender)) {
        sendResponse({
          protocolVersion: 1,
          requestId: providerRequest.requestId,
          ok: false,
          code: "UNSUPPORTED_SENDER",
          status: null,
          settings: null,
        } satisfies ProviderIntegrationResponse);
        return false;
      }
      const page = extensionPageOf(sender);
      if (
        providerRequest.type === "GET_PROVIDER_STATUS" &&
        (page === "popup" || page === "options")
      )
        runtime.onProviderObserved?.();
      const execute = async (): Promise<ProviderIntegrationResponse> => {
        let recomposed = true;
        if (providerRequest.type === "SAVE_PROVIDER_SETTINGS")
          await providerRuntime.saveSettings(providerRequest.payload.settings);
        else if (providerRequest.type === "CLEAR_PROVIDER_DIAGNOSTICS")
          await providerRuntime.clearDiagnostics();
        else if (providerRequest.type === "RECOMPOSE_CONFIGURATION")
          recomposed = await providerRuntime.recompose();
        return {
          protocolVersion: 1,
          requestId: providerRequest.requestId,
          ok: recomposed,
          code: recomposed ? null : "RECOMPOSE_FAILED",
          status: providerRuntime.status(),
          settings:
            providerRequest.type === "GET_PROVIDER_STATUS" ||
            providerRequest.type === "SAVE_PROVIDER_SETTINGS"
              ? providerRuntime.publicSettings()
              : null,
          auth:
            providerRequest.type === "GET_PROVIDER_STATUS"
              ? await providerRuntime.authSummary()
              : null,
          auths:
            providerRequest.type === "GET_PROVIDER_STATUS"
              ? await providerRuntime.authSummaries()
              : null,
          refreshes:
            providerRequest.type === "GET_PROVIDER_STATUS"
              ? await providerRuntime.refreshSummaries()
              : null,
          diagnostics:
            providerRequest.type === "GET_PROVIDER_DIAGNOSTICS"
              ? await providerRuntime.diagnostics()
              : null,
          configurationDiagnostics:
            providerRequest.type === "GET_PROVIDER_DIAGNOSTICS"
              ? await providerRuntime.activationDiagnostics()
              : null,
          assignedRoles:
            providerRequest.type === "LIST_ASSIGNED_ROLES"
              ? await providerRuntime.listAssignedRoles(
                  providerRequest.payload.providerId,
                  providerRequest.payload.accountId,
                )
              : null,
          assignedAccounts:
            providerRequest.type === "LIST_ASSIGNED_ACCOUNTS"
              ? await providerRuntime.listAssignedAccounts(
                  providerRequest.payload.providerId,
                )
              : null,
        };
      };
      const readOnly =
        providerRequest.type === "GET_PROVIDER_STATUS" ||
        providerRequest.type === "GET_PROVIDER_DIAGNOSTICS" ||
        providerRequest.type === "LIST_ASSIGNED_ROLES" ||
        providerRequest.type === "LIST_ASSIGNED_ACCOUNTS";
      const respond = async (): Promise<ProviderIntegrationResponse> => {
        const ready = await providerRuntime.whenReady();
        if (!ready.ok)
          return {
            protocolVersion: 1,
            requestId: providerRequest.requestId,
            ok: false,
            code: ready.code,
            status: providerRuntime.status(),
            settings: null,
          };
        return readOnly
          ? execute()
          : mutationReplay.run(
              replaySenderContext("popup", sender),
              providerRequest,
              execute,
              () =>
                ({
                  protocolVersion: 1,
                  requestId: providerRequest.requestId,
                  ok: false,
                  code: "MESSAGE_INVALID",
                  status: providerRuntime.status(),
                  settings: null,
                }) satisfies ProviderIntegrationResponse,
            );
      };
      void respond()
        .then(sendResponse)
        .catch(() =>
          sendResponse({
            protocolVersion: 1,
            requestId: providerRequest.requestId,
            ok: false,
            code: "TEMPORARILY_UNAVAILABLE",
            status: providerRuntime.status(),
            settings: null,
          } satisfies ProviderIntegrationResponse),
        );
      return true;
    }
    const automatic = validateAuthorizeAutomaticRenewalRequest(message);
    if (automatic) {
      const tabId = sender.tab?.id;
      const url = sender.url;
      if (
        !renewal ||
        validateSessionSender(sender) !== "signin" ||
        typeof tabId !== "number" ||
        typeof url !== "string"
      ) {
        sendResponse({
          protocolVersion: 1,
          requestId: automatic.requestId,
          ok: false,
          submittedAt: null,
        } satisfies AuthorizeAutomaticRenewalResponse);
        return false;
      }
      const refusedRenewal = (): void =>
        sendResponse({
          protocolVersion: 1,
          requestId: automatic.requestId,
          ok: false,
          submittedAt: null,
        } satisfies AuthorizeAutomaticRenewalResponse);
      void renewal
        .authorizeAutomaticSubmission(automatic.payload.authorization, {
          tabId,
          url,
        })
        .then((result) => {
          const response: AuthorizeAutomaticRenewalResponse = result.ok
            ? {
                protocolVersion: 1,
                requestId: automatic.requestId,
                ok: true,
                submittedAt: result.submittedAt,
              }
            : {
                protocolVersion: 1,
                requestId: automatic.requestId,
                ok: false,
                submittedAt: null,
              };
          sendResponse(response);
        })
        .catch(() => refusedRenewal());
      return true;
    }
    if (validateWarmIssuingRequest(message)) {
      if (validateSessionSender(sender) === "popup") {
        for (const issuer of providerRuntime?.consoleSessionIssuers() ?? []) {
          void issuer.issue(Promise.resolve(null)).catch(() => undefined);
        }
      }
      return false;
    }
    const statusRequest = validateRenewalStatusRequest(message);
    if (statusRequest) {
      if (!renewal || validateSessionSender(sender) !== "popup") {
        sendResponse({
          protocolVersion: 1,
          requestId: statusRequest.requestId,
          ok: false,
          operations: null,
          attention: null,
        } satisfies RenewalStatusResponse);
        return false;
      }
      void renewal.status().then((state) =>
        sendResponse({
          protocolVersion: 1,
          requestId: statusRequest.requestId,
          ok: Boolean(state),
          operations: state?.operations ?? null,
          attention: state?.attention ?? null,
        } satisfies RenewalStatusResponse),
      );
      return true;
    }
    const viewRequest = parseSessionViewRequest(message);
    if (viewRequest) {
      const refusal = (
        requestId: string,
        code: SessionViewRefusalCode,
        locale: Locale | null,
      ): SessionViewResponse => ({
        protocolVersion: SESSION_VIEW_PROTOCOL_VERSION,
        requestId,
        ok: false,
        sections: [
          ...(locale === null
            ? []
            : [{ kind: "locale", locale } as SessionViewSection]),
          { kind: "refusal", code },
        ],
      });
      if (viewRequest.kind === "unsupported-version") {
        sendResponse(
          refusal(viewRequest.requestId, "UNSUPPORTED_VERSION", null),
        );
        return false;
      }
      const request = viewRequest.request;
      const viewSender = validateSessionSender(sender);
      if (viewSender !== "popup" && viewSender !== "details") {
        sendResponse(refusal(request.requestId, "UNSUPPORTED_SENDER", "en"));
        return false;
      }
      const viewContext = replaySenderContext(viewSender, sender);
      const priorTaken = tokenTaken.get(viewContext);
      let releaseToken: () => void = () => undefined;
      if (request.type !== "GET_SESSION_VIEW") {
        const own = new Promise<void>((resolve) => {
          releaseToken = resolve;
        });
        const gate = Promise.all([priorTaken, own]).then(() => undefined);
        tokenTaken.set(viewContext, gate);
        void gate.then(() => {
          if (tokenTaken.get(viewContext) === gate)
            tokenTaken.delete(viewContext);
        });
      }
      let responseLocale: Locale = "en";
      const execute = async (): Promise<SessionViewResponse> => {
        const locale = await lifecycle.locale();
        responseLocale = locale;
        const localeSection: SessionViewSection = { kind: "locale", locale };
        const origin: RequestOrigin = await readRequestOrigin(request.windowId);
        if (request.type === "GET_SESSION_VIEW") {
          await lifecycle.settleStrandedQuietSignOuts().catch(() => undefined);
          const view = await sessions.serialize(async () => {
            await observeSessionListing(sessions, service).catch(() => false);
            return lifecycle.sessionView(viewContext, origin);
          });
          return {
            protocolVersion: SESSION_VIEW_PROTOCOL_VERSION,
            requestId: request.requestId,
            ok: true,
            sections: [
              localeSection,
              { kind: "sessions", rows: view.rows },
              { kind: "recoveries", rows: view.recoveries },
              { kind: "actions", rows: view.actions },
            ],
          };
        }
        if (!servesRegularRealm(origin))
          return refusal(request.requestId, "CAPABILITY_REJECTED", locale);
        await sessions.serialize(() =>
          coordinateSessionWorkspace(
            sessions,
            service,
            true,
            undefined,
            runtime.consoleEnhancements,
          ),
        );
        const started = async (): Promise<SessionViewPressResult> => {
          if (request.type === "START_MULTI_SESSION_ENABLE") {
            releaseToken();
            return lifecycle.startMultiSessionEnable();
          }
          const authorizing = lifecycle.authorizeSessionViewCommand(
            request.payload.actionId,
            {
              senderContext: viewContext,
              kind: request.payload.kind,
              target: request.payload.target,
              source: request.payload.source,
            },
            origin,
          );
          releaseToken();
          const authorized = await authorizing;
          if (!authorized.ok) return { ok: false, code: "TARGET_UNSAFE" };
          const tabs =
            request.payload.kind === "RETURN_TO_WORKING_ROLE"
              ? await chrome.tabs.query({
                  active: true,
                  windowId: origin.windowId,
                })
              : [];
          return lifecycle.runSessionViewCommand(
            authorized.binding,
            tabs[0]?.id ?? null,
          );
        };
        const result = await started();
        if (!result.ok && result.code === "SIGN_IN_STARTED")
          return {
            protocolVersion: SESSION_VIEW_PROTOCOL_VERSION,
            requestId: request.requestId,
            ok: true,
            sections: [localeSection],
          };
        if (!result.ok)
          return refusal(
            request.requestId,
            result.code === "TARGET_UNSAFE"
              ? "CAPABILITY_REJECTED"
              : "OPERATION_REFUSED",
            locale,
          );
        const operation = result.operation;
        return {
          protocolVersion: SESSION_VIEW_PROTOCOL_VERSION,
          requestId: request.requestId,
          ok: true,
          sections: [
            localeSection,
            ...(operation === null
              ? []
              : [
                  {
                    kind: "operation",
                    operation: {
                      kind: operation.kind,
                      state: operation.state,
                      target: lifecycleTargetBinding(operation)?.target ?? null,
                    },
                  } as SessionViewSection,
                ]),
          ],
        };
      };
      const run = async (): Promise<SessionViewResponse> => {
        responseLocale = await lifecycle.locale();
        if (request.type === "GET_SESSION_VIEW") {
          await priorTaken;
          return execute();
        }
        return mutationReplay.run(viewContext, request, execute, () =>
          refusal(request.requestId, "MESSAGE_INVALID", responseLocale),
        );
      };
      const answer = (response: SessionViewResponse): void => {
        try {
          sendResponse(response);
        } catch {
          return;
        }
      };
      void run()
        .then(answer, () =>
          answer(
            refusal(
              request.requestId,
              "TEMPORARILY_UNAVAILABLE",
              responseLocale,
            ),
          ),
        )
        .finally(releaseToken);
      return true;
    }
    const chooserRequest = validateSessionChooserNamesRequest(message);
    if (chooserRequest) {
      const answer = (names: ReadonlyArray<{ slot: string; name: string }>) =>
        sendResponse({
          protocolVersion: 1,
          requestId: chooserRequest.requestId,
          ok: true,
          names,
        });
      if (
        validateSessionSender(sender) !== "chooser" ||
        !runtime.nameSessions
      ) {
        answer([]);
        return false;
      }
      void runtime
        .nameSessions(chooserRequest.payload.slots)
        .then(answer, () => answer([]));
      return true;
    }
    const deadEndRequest = validateSessionChooserDeadEndRequest(message);
    if (deadEndRequest) {
      const trusted = validateSessionSender(sender) === "chooser";
      const answerDeadEnd =
        async (): Promise<SessionChooserDeadEndResponse> => ({
          protocolVersion: 1,
          requestId: deadEndRequest.requestId,
          ok: true,
          available:
            trusted &&
            (await deadEndAvailable(deadEndRequest.payload.accountId)),
          locale: await lifecycle.locale(),
        });
      void answerDeadEnd()
        .catch(
          () =>
            ({
              protocolVersion: 1,
              requestId: deadEndRequest.requestId,
              ok: true,
              available: false,
              locale: "en",
            }) satisfies SessionChooserDeadEndResponse,
        )
        .then((response) => {
          try {
            sendResponse(response);
          } catch {
            return;
          }
        });
      return true;
    }
    const popupRequest = validateSessionChooserOpenPopupRequest(message);
    if (popupRequest) {
      const windowId = sender.tab?.windowId;
      const answerPopup = (ok: boolean): void => {
        try {
          sendResponse({
            protocolVersion: 1,
            requestId: popupRequest.requestId,
            ok,
          } satisfies SessionChooserOpenPopupResponse);
        } catch {
          return;
        }
      };
      if (
        validateSessionSender(sender) !== "chooser" ||
        typeof windowId !== "number"
      ) {
        answerPopup(false);
        return false;
      }
      void Promise.resolve()
        .then(() => chrome.action.openPopup({ windowId }))
        .then(
          () => answerPopup(true),
          () => answerPopup(false),
        );
      return true;
    }
    const failureRequest = validateContentFailureRequest(message);
    if (failureRequest) {
      if (validateSessionSender(sender) !== null)
        runtime.onContentFailure?.(
          failureRequest.payload.where,
          failureRequest.payload.category,
        );
      sendResponse({
        protocolVersion: 1,
        requestId: failureRequest.requestId,
        ok: true,
      });
      return false;
    }
    const resumeRequest = validateConsoleResumeRequest(message);
    if (resumeRequest) {
      const tabId = sender.tab?.id;
      const fromSlot = sender.tab?.url
        ? consoleSessionKey(sender.tab.url)
        : null;
      const refuseResume = (retryable: boolean): void =>
        sendResponse({
          protocolVersion: 1,
          requestId: resumeRequest.requestId,
          ok: false,
          retryable,
        } satisfies ConsoleResumeResponse);
      if (
        validateSessionSender(sender) !== "console" ||
        typeof tabId !== "number" ||
        fromSlot !== resumeRequest.payload.identitySlotKey
      ) {
        refuseResume(false);
        return false;
      }
      void lifecycle
        .resumeFromConsolePress(tabId, fromSlot)
        .then((result) =>
          result.state === "failed"
            ? refuseResume(result.retryable)
            : sendResponse({
                protocolVersion: 1,
                requestId: resumeRequest.requestId,
                ok: true,
                state: result.state,
              } satisfies ConsoleResumeResponse),
        )
        .catch(() => refuseResume(true));
      return true;
    }
    const contentDiagnostic =
      validateSwitchRoleContentDiagnosticRequest(message);
    if (contentDiagnostic) {
      const tabId = sender.tab?.id;
      if (
        validateSessionSender(sender) !== "signin" ||
        typeof tabId !== "number"
      ) {
        sendResponse({
          protocolVersion: 1,
          requestId: contentDiagnostic.requestId,
          ok: false,
        } satisfies SwitchRoleContentDiagnosticResponse);
        return false;
      }
      void elevation
        .recordFormDiagnostic(tabId, contentDiagnostic.payload)
        .then(() =>
          sendResponse({
            protocolVersion: 1,
            requestId: contentDiagnostic.requestId,
            ok: true,
          } satisfies SwitchRoleContentDiagnosticResponse),
        )
        .catch(() =>
          sendResponse({
            protocolVersion: 1,
            requestId: contentDiagnostic.requestId,
            ok: false,
          } satisfies SwitchRoleContentDiagnosticResponse),
        );
      return true;
    }
    const submitEvidence = validateSwitchRoleSubmitEvidenceRequest(message);
    if (submitEvidence) {
      const tabId = sender.tab?.id;
      if (
        validateSessionSender(sender) !== "signin" ||
        typeof tabId !== "number"
      ) {
        sendResponse({
          protocolVersion: 1,
          requestId: submitEvidence.requestId,
          ok: false,
        } satisfies SwitchRoleSubmitEvidenceResponse);
        return false;
      }
      const execute = async (): Promise<SwitchRoleSubmitEvidenceResponse> => {
        const ok = await lifecycle.recordManualSubmitEvidence(
          tabId,
          submitEvidence.payload,
        );
        if (ok) hooks.onSubmitEvidence?.(tabId);
        return {
          protocolVersion: 1,
          requestId: submitEvidence.requestId,
          ok,
        } satisfies SwitchRoleSubmitEvidenceResponse;
      };
      void mutationReplay
        .run(
          replaySenderContext("signin", sender),
          submitEvidence,
          execute,
          () => ({
            protocolVersion: 1,
            requestId: submitEvidence.requestId,
            ok: false,
          }),
        )
        .then(sendResponse)
        .catch(() =>
          sendResponse({
            protocolVersion: 1,
            requestId: submitEvidence.requestId,
            ok: false,
          } satisfies SwitchRoleSubmitEvidenceResponse),
        );
      return true;
    }
    const elevationRequest = validateElevationRequest(message);
    if (elevationRequest) {
      const refused = (
        code: Extract<ElevationResponse, { ok: false }>["code"],
      ): ElevationResponse => ({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: elevationRequest.requestId,
        ok: false,
        code,
        transition: null,
      });
      if (
        validateSessionSender(sender) !== "popup" &&
        !fromDevSurface(sender)
      ) {
        sendResponse(refused("UNSUPPORTED_SENDER"));
        return false;
      }
      const served = async (): Promise<ElevationResponse> => {
        const origin = await readRequestOrigin(elevationRequest.windowId);
        if (!servesRegularRealm(origin)) return refused("UNSUPPORTED_SENDER");
        if (elevationRequest.type === "START_RETURN_TO_BASIS") {
          const outcome = await sessions.serialize(() =>
            elevation.returnToBasis(verifiedRegularWindow(origin)),
          );
          return outcome.ok
            ? {
                protocolVersion: ELEVATION_PROTOCOL_VERSION,
                requestId: elevationRequest.requestId,
                ok: true,
                transition: null,
              }
            : refused(
                outcome.code as Extract<
                  ElevationResponse,
                  { ok: false }
                >["code"],
              );
        }
        const execute = async (): Promise<ElevationResponse> => {
          const result = await pressDirectSwitch({
            targetProfileName: elevationRequest.payload.targetProfileName,
            replaceSlotKey: elevationRequest.payload.replaceSlotKey ?? null,
            sourceWindow: verifiedRegularWindow(origin),
            ...(elevationRequest.payload.deadEndTabId === undefined
              ? {}
              : { deadEndTabId: elevationRequest.payload.deadEndTabId }),
          });
          return result.ok
            ? ({
                protocolVersion: ELEVATION_PROTOCOL_VERSION,
                requestId: elevationRequest.requestId,
                ok: true,
                transition: {
                  transitionId: result.transition.transitionId,
                  state: result.transition.state,
                  targetProfileName: result.transition.targetProfileName,
                  openedConsoleTab: result.openedConsoleTab,
                },
              } satisfies ElevationResponse)
            : ({
                protocolVersion: ELEVATION_PROTOCOL_VERSION,
                requestId: elevationRequest.requestId,
                ok: false,
                code: result.code,
                transition: null,
              } satisfies ElevationResponse);
        };
        return mutationReplay.run(
          replaySenderContext("popup", sender),
          elevationRequest,
          execute,
          () => refused("MESSAGE_INVALID"),
        );
      };
      void served()
        .then(sendResponse)
        .catch(() => sendResponse(refused("TEMPORARILY_UNAVAILABLE")));
      return true;
    }
    const identityBaseRequest = validateIdentityCenterBaseRequest(message);
    if (identityBaseRequest) {
      const refusal = (
        code: Extract<IdentityCenterBaseResponse, { ok: false }>["code"],
      ): IdentityCenterBaseResponse => ({
        protocolVersion: 1,
        requestId: identityBaseRequest.requestId,
        ok: false,
        code,
      });
      if (!runtime.identityCenterBase || !fromOptionsPage(sender)) {
        sendResponse(refusal("UNSUPPORTED_SENDER"));
        return false;
      }
      void runtime.identityCenterBase
        .read()
        .then(
          (base): IdentityCenterBaseResponse => ({
            protocolVersion: 1,
            requestId: identityBaseRequest.requestId,
            ok: true,
            base,
          }),
        )
        .catch(() => refusal("TEMPORARILY_UNAVAILABLE"))
        .then(sendResponse);
      return true;
    }
    const request = validateSessionWorkspaceRequest(message);
    if (!request) {
      const configurationRequest = validateRequest(message);
      const configurationSender = validateConfigurationSender(sender);
      const execute = async (): Promise<ConfigurationResponse> => {
        const manualIni = runtime.manualIni;
        if (
          configurationRequest?.type === "ACTIVATE_MANUAL_CONFIGURATION" &&
          configurationSender !== null &&
          manualIni &&
          !(await manualIni.writable())
        )
          return {
            protocolVersion: 1,
            requestId: configurationRequest.requestId,
            ok: false,
            diagnostics: [
              diagnostic(
                "SYNC_UPDATE_REQUIRED",
                "Settings written by a newer version of the extension are in sync. Update the extension.",
              ),
            ],
            active: null,
          };
        if (
          configurationRequest?.type === "ACTIVATE_MANUAL_CONFIGURATION" &&
          configurationSender !== null &&
          manualIni &&
          configurationRequest.payload.rawIni.trim() === ""
        ) {
          const requestId = configurationRequest.requestId;
          const written = await manualIni.write("").then(
            () => true,
            () => false,
          );
          if (!written)
            return {
              protocolVersion: 1,
              requestId,
              ok: false,
              diagnostics: [],
              active: null,
            };
          await runtime.provider?.recompose().catch(() => undefined);
          return { protocolVersion: 1, requestId, ok: true, active: null };
        }
        const provider = runtime.provider;
        const composition =
          configurationRequest?.type === "ACTIVATE_MANUAL_CONFIGURATION" &&
          configurationSender !== null &&
          manualIni &&
          provider
            ? await activateManualThroughComposition(
                {
                  readManualIni: () => manualIni.read(),
                  writeManualIni: (rawIni) =>
                    manualIni.write(rawIni).then(
                      () => true,
                      () => false,
                    ),
                  readActive: () => service.getActive(),
                  applyTagRules: (graph) => service.applyTagRules(graph),
                  recompose: () => provider.recompose(),
                },
                configurationRequest.payload.rawIni,
              )
            : ({ kind: "not-handled" } as const);
        if (
          configurationRequest &&
          (composition.kind === "settings-only" ||
            composition.kind === "recomposed")
        )
          return {
            protocolVersion: 1,
            requestId: configurationRequest.requestId,
            ok: true,
            active: composition.active,
          };
        const result = await routeRequest(
          service,
          message,
          sender,
          hooks.onConfigurationActivated,
        );
        if (
          configurationRequest?.type === "ACTIVATE_MANUAL_CONFIGURATION" &&
          composition.kind === "not-handled" &&
          result.ok
        ) {
          await runtime.manualIni
            ?.write(configurationRequest.payload.rawIni)
            .catch(() => undefined);
          await runtime.provider?.recompose().catch(() => undefined);
        }
        return result;
      };
      const response =
        configurationRequest?.type === "ACTIVATE_MANUAL_CONFIGURATION" &&
        configurationSender !== null
          ? mutationReplay.run(
              replaySenderContext(configurationSender, sender),
              configurationRequest,
              execute,
              () => ({
                protocolVersion: 1 as const,
                requestId: configurationRequest.requestId,
                ok: false as const,
                diagnostics: [],
                active: null,
              }),
            )
          : execute();
      void response.then(sendResponse);
      return true;
    }
    const senderKind = validateSessionSender(sender);
    const readsWorkspace =
      request.type === "GET_SESSION_WORKSPACE" ||
      request.type === "REFRESH_SESSION_WORKSPACE";
    const admitted =
      senderKind === "popup"
        ? readsWorkspace || request.type === "OPEN_NATIVE_MULTI_SESSION"
        : readsWorkspace &&
          (senderKind === "details" || fromDevSurface(sender));
    if (!admitted) {
      sendResponse(failure(request.requestId, "UNSUPPORTED_SENDER"));
      return false;
    }
    const served = async (): Promise<SessionResponse> => {
      const origin = await readRequestOrigin(request.windowId);
      if (!servesRegularRealm(origin))
        return failure(request.requestId, "UNSUPPORTED_SENDER");
      if (request.type === "OPEN_NATIVE_MULTI_SESSION") {
        const execute = async (): Promise<SessionResponse> => {
          const tabs = await querySupportedTabs();
          const tab = tabs[0];
          if (!tab) return failure(request.requestId, "UNSUPPORTED_ADAPTER");
          await chrome.tabs.update(tab.id, { active: true });
          const result = await sendContent(
            tab.id,
            "OPEN_NATIVE_MULTI_SESSION_CONTROLS",
          );
          return result.kind === "supported"
            ? {
                protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
                requestId: request.requestId,
                ok: true as const,
                workspace: summary(sessions.getWorkspace()),
              }
            : failure(
                request.requestId,
                result.kind === "unsupported"
                  ? "UNSUPPORTED_ADAPTER"
                  : "TEMPORARILY_UNAVAILABLE",
              );
        };
        return mutationReplay.run(
          replaySenderContext("popup", sender),
          request,
          execute,
          () => failure(request.requestId, "MESSAGE_INVALID"),
        );
      }
      const execute = async (): Promise<SessionResponse> => {
        const lastSlot = (await runtime.lastConsoleSlot?.()) ?? null;
        const result = await sessions.serialize(() =>
          coordinateSessionWorkspace(
            sessions,
            service,
            request.type === "REFRESH_SESSION_WORKSPACE",
            undefined,
            runtime.consoleEnhancements,
            undefined,
            undefined,
            lastSlot,
          ),
        );
        const response =
          request.type === "REFRESH_SESSION_WORKSPACE" &&
          result.availability !== "supported"
            ? failure(
                request.requestId,
                result.availability === "unsupported"
                  ? "UNSUPPORTED_ADAPTER"
                  : "TEMPORARILY_UNAVAILABLE",
              )
            : ({
                protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
                requestId: request.requestId,
                ok: true,
                workspace: summary(result.workspace),
              } satisfies SessionResponse);
        hooks.onReconcile?.();
        return response;
      };
      return request.type === "REFRESH_SESSION_WORKSPACE"
        ? mutationReplay.run(
            replaySenderContext(
              senderKind === "popup" || senderKind === "details"
                ? senderKind
                : "options",
              sender,
            ),
            request,
            execute,
            () => failure(request.requestId, "MESSAGE_INVALID"),
          )
        : execute();
    };
    void served()
      .then(sendResponse)
      .catch(() =>
        sendResponse(failure(request.requestId, "TEMPORARILY_UNAVAILABLE")),
      );
    return true;
  });
  return sessions;
};

const withOpener = (
  dispatch: ConsoleSessionIssueDispatch,
  opener: ConsoleSessionOpener,
): ConsoleSessionIssueDispatch =>
  dispatch.ok ? { ...dispatch, opener } : dispatch;
