import type {
  PortalShortcutAccess,
  PortalShortcutSession,
} from "../domain/portal-shortcut";
import { networkDeadline } from "../domain/network-deadline";
import {
  fetchIdentitySignature,
  literalRolePatternName,
  resolveRolePatterns,
  shownCandidates,
  type RolePatternOutcome,
} from "../domain/fetch-identity-pattern";
import {
  listAssignedAccounts,
  listAssignedRoles,
  type AssignedAccount,
  type AssignedAccounts,
  type AssignedRoles,
} from "../application/assigned-roles";
const ASSIGNED_ROLES_TTL_MS = 60_000;
import {
  APPROVAL_NOTICE_PAGE,
  encodeApprovalNotice,
  signInReasonOf,
  type ApprovalNotice,
  type PressedTarget,
  type SignInReason,
} from "../domain/approval-notice";
import {
  ConfigurationProviderCoordinator,
  type ProviderCoordinatorResult,
  type ProviderCoordinatorStatus,
  type ProviderOperation,
  type ProviderSourceScriptGateway,
} from "../application/configuration-provider-coordinator";
import {
  PROJECT_LISTING_AUTHORIZATION,
  ProjectListingSource,
} from "../application/project-listing-source";
import { LoopbackConfigurationProvider } from "../application/loopback-configuration-provider";
import {
  ChromeOptionalLoopbackPermissionGateway,
  requestAndEnableLoopbackProvider,
} from "../application/loopback-host-permission";
import { ManualConfigurationProvider } from "../application/manual-configuration-provider";
import {
  S3ConfigurationProvider,
  type S3AuthorizationGateway,
} from "../application/s3-configuration-provider";
import {
  ChromeOptionalHostPermissionGateway,
  requestExactS3ProviderPermissions,
  type OptionalHostPermissionGateway,
} from "../application/s3-host-permission";
import {
  ChromeHostPermissionLedger,
  originsReturnedBy,
  returnHostPermissions,
} from "../application/host-permission-ledger";
import {
  IdentityCenterAuthorizationProvider,
  type IdentityCenterApprovalBrowser,
  type IdentityCenterAuthorizationStatus,
} from "../application/identity-center-authorization-provider";
import type {
  ActiveConfiguration,
  ConfigurationService,
} from "../application/configuration-service";
import { FetchIdentityCenterProtocolTransport } from "../infrastructure/identity-center-transport";
import {
  ChromeIdentityCenterAuthorizationStore,
  type IdentityCenterAuthorizationAreas,
  type IdentityCenterAuthorizationStore,
} from "../infrastructure/identity-center-authorization-store";
import { ChromeIdentityCenterRedirectCapture } from "../infrastructure/identity-center-redirect-capture";
import { IdentityCenterPendingAuthorizations } from "../application/identity-center-pending-authorization";
import type { IdentityCenterCallbackResponse } from "../shared/identity-center-callback-messages";
import type { LocalOnlyArea } from "../infrastructure/storage-areas";
import type { ProviderAuthRuntimeStore } from "../infrastructure/provider-auth-runtime-repository";
import type { ProviderBootstrapRepository } from "../infrastructure/provider-bootstrap-repository";
import { ChromeSessionProviderDiagnosticsRepository } from "../infrastructure/provider-diagnostics-repository";
import type { ProviderDiagnosticsRepository } from "../infrastructure/provider-diagnostics-repository";
import { ChromeSessionActivationDiagnosticsRepository } from "../infrastructure/activation-diagnostics-repository";
import type { ActivationDiagnosticsRepository } from "../infrastructure/activation-diagnostics-repository";
import {
  ChromeStorageApprovalWindowBoundsRepository,
  type ApprovalWindowBoundsRepository,
} from "../infrastructure/approval-window-bounds-repository";
import {
  rememberedApprovalWindowBoundsFrom,
  sameApprovalWindowBounds,
  type RememberedApprovalWindowBounds,
} from "../domain/approval-window-bounds";
import { capDiagnostics, type Diagnostic } from "../domain/diagnostics";
import type { ProviderIntegrationSettingsRepository } from "../infrastructure/provider-integration-settings-repository";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticDetailKey,
  type ProviderDiagnosticEvent,
} from "../domain/provider-diagnostics";
import {
  connectPermissionOrigins,
  missingPermissionOrigins,
  permissionOriginHosts,
} from "../application/provider-connect-permissions";
import {
  identityCenterMethodOf,
  sameAwsCredentialDeployment,
  type IdentityCenterCallback,
  type SignedInUser,
} from "../domain/identity-center-authorization";
import type {
  AssignmentsGateway,
  RoleCredentialsGateway,
} from "../domain/identity-center-access";
import { IdentityCenterPortalSessionProvider } from "../application/identity-center-portal-session";
import { FetchIdentityCenterPortalTransport } from "../infrastructure/identity-center-portal-transport";
import { PortalApiAssignmentsListing } from "../application/identity-center-portal-listing";
import type { ResolvedFetchIdentity } from "../domain/identity-center-from-config";
import { parseIni, type ParsedIni } from "../domain/ini";
import type { ManualIniRepository } from "../infrastructure/manual-ini-repository";
import {
  definedProviderSources,
  enabledProviderEntries,
  loopbackSettingsOf,
  MANUAL_PROVIDER_ID,
  providerEntryOf,
  providerSourcesSignature,
  s3SettingsOf,
  type ProviderEntry,
  type ProviderIntegrationSettings,
  type ProviderSourceKind,
} from "../domain/provider-integration";
import {
  issuingConnectionOf,
  issuingProviderIdOf,
} from "../domain/issuing-connection";
import {
  ConnectionConfigurationProvider,
  type ProviderSourceFetcher,
} from "../application/connection-configuration-provider";
import {
  IdentityCenterAssignmentsSource,
  oidcAssignments,
} from "../application/identity-center-assignments-source";
import {
  validateIdentityCenterAssignments,
  type IdentityCenterAssignments,
} from "../domain/identity-center-assignments";
import {
  IdentityCenterSessionIssuer,
  oidcRoleCredentials,
  type ConsoleSessionIssuer,
} from "../application/identity-center-session-issuer";
import { FetchAssumeRoleGateway } from "../infrastructure/assume-role-gateway";
import { readCappedJson } from "../infrastructure/capped-response";
import {
  deriveProviderAuthState,
  providerAuthStateAfterSessionEnd,
  type ConfigurationProvider,
  type ProviderAuthRuntime,
  type ProviderAuthState,
} from "../domain/configuration-provider";
import type { ProviderRefreshStateRepository } from "../infrastructure/provider-refresh-state-repository";
import { isProjectSignedOut } from "../domain/project-entry";
import type { ProviderRefreshRecorder } from "../application/provider-refresh-recorder";
import type {
  ProviderAuthSummary,
  ProviderRefreshSummary,
} from "../shared/provider-integration-messages";
import type { TrustedProviderExtensionAction } from "../shared/provider-messages";
import type { AuthorizationOutcome } from "../application/press-awaiting-authorization";
import type { ProviderSignInHistory } from "../infrastructure/provider-sign-in-history";

export const APPROVAL_WINDOW_WIDTH = 640;
export const APPROVAL_WINDOW_HEIGHT = 900;

export type ApprovalDiagnosticsRecorder = (
  code: string,
  detail: Partial<Record<ProviderDiagnosticDetailKey, string | number>>,
) => void;

export interface ApprovalWindowParentBounds {
  left?: number;
  top?: number;
  width?: number;
  height?: number;
}

export interface ApprovalWindowPosition {
  left: number;
  top: number;
}

export interface ApprovalWindowBounds {
  width: number;
  height: number;
  left?: number;
  top?: number;
}

export interface ApprovalWindowPreferredPosition {
  left?: number;
  top?: number;
}

export const approvalWindowBounds = (
  parent: ApprovalWindowParentBounds | null | undefined,
  width: number = APPROVAL_WINDOW_WIDTH,
  height: number = APPROVAL_WINDOW_HEIGHT,
  preferred?: ApprovalWindowPreferredPosition | null,
): ApprovalWindowBounds => {
  const parentWidth = parent?.width;
  const parentHeight = parent?.height;
  const fitted = {
    width: finite(parentWidth) ? Math.min(width, parentWidth) : width,
    height: finite(parentHeight) ? Math.min(height, parentHeight) : height,
  };
  const position = approvalWindowPosition(
    parent,
    fitted.width,
    fitted.height,
    preferred,
  );
  return position === null ? fitted : { ...fitted, ...position };
};

const approvalHost = (url: string): string => {
  try {
    return new URL(url).host;
  } catch {
    return "";
  }
};

const finite = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), Math.max(min, max));

export const approvalWindowPosition = (
  parent: ApprovalWindowParentBounds | null | undefined,
  width: number = APPROVAL_WINDOW_WIDTH,
  height: number = APPROVAL_WINDOW_HEIGHT,
  preferred?: ApprovalWindowPreferredPosition | null,
): ApprovalWindowPosition | null => {
  const left = parent?.left;
  const top = parent?.top;
  const parentWidth = parent?.width;
  const parentHeight = parent?.height;
  if (
    !finite(left) ||
    !finite(top) ||
    !finite(parentWidth) ||
    !finite(parentHeight)
  )
    return null;
  const preferredLeft = preferred?.left;
  const preferredTop = preferred?.top;
  return {
    left: Math.round(
      clamp(
        finite(preferredLeft)
          ? preferredLeft
          : left + (parentWidth - width) / 2,
        Math.max(0, left),
        Math.max(0, left + parentWidth - width),
      ),
    ),
    top: Math.round(
      clamp(
        finite(preferredTop) ? preferredTop : top + (parentHeight - height) / 2,
        Math.max(0, top),
        Math.max(0, top + parentHeight - height),
      ),
    ),
  };
};

const lazyArea = (area: () => chrome.storage.StorageArea): LocalOnlyArea => ({
  get: async (key) => area().get(key),
  set: async (items) => area().set(items),
  remove: async (key) => area().remove(key),
});

export const chromeIdentityCenterAuthorizationAreas =
  (): IdentityCenterAuthorizationAreas => ({
    local: lazyArea(() => chrome.storage.local),
    session: lazyArea(() => chrome.storage.session),
  });

export class ChromeIdentityCenterApprovalWindowBrowser
  implements IdentityCenterApprovalBrowser
{
  private windowId: number | null = null;
  private dismissedWindowId: number | null = null;
  private listening = false;
  private observingBounds = false;
  private remembered: RememberedApprovalWindowBounds | null = null;

  constructor(
    private readonly onWindowDismissed: () => void = () => undefined,
    private readonly record: ApprovalDiagnosticsRecorder = () => undefined,
    private readonly boundsRepository: ApprovalWindowBoundsRepository = new ChromeStorageApprovalWindowBoundsRepository(),
    private readonly noticeFor: (
      authorizeUrl: string,
    ) => ApprovalNotice | null = () => null,
    private readonly windowRecord: Pick<
      IdentityCenterAuthorizationStore,
      "readApprovalWindow" | "writeApprovalWindow" | "clearApprovalWindow"
    > | null = null,
  ) {
    this.listenForDismissal();
  }

  async openApproval(url: string): Promise<boolean> {
    this.listenForDismissal();
    this.observeBoundsChanges();
    this.remembered = await this.rememberedBounds();
    const bounds = await this.parentBounds(this.remembered);
    const notice = this.noticeFor(url);
    const fragment = notice === null ? null : encodeApprovalNotice(notice);
    try {
      const created = await chrome.windows.create({
        url:
          fragment === null
            ? url
            : `${chrome.runtime.getURL(APPROVAL_NOTICE_PAGE)}#${fragment}`,
        type: "popup",
        ...bounds,
        focused: true,
      });
      this.windowId = typeof created?.id === "number" ? created.id : null;
    } catch {
      this.windowId = null;
      return false;
    }
    const opened = this.windowId;
    if (opened !== null) {
      await this.windowRecord
        ?.writeApprovalWindow(opened)
        .catch(() => undefined);
    }
    this.record("APPROVAL_WINDOW_OPENED", {
      phase: "awaiting-approval",
      status: "window-opened",
    });
    if (fragment === null) {
      this.record("APPROVAL_PAGE_OPENED", {
        status: "approval-page-opened",
        host: approvalHost(url),
      });
    } else {
      this.record("APPROVAL_NOTICE_OPENED", {
        status: "notice-opened",
        host: approvalHost(url),
      });
    }
    return true;
  }

  async closeApproval(): Promise<void> {
    const inMemory = this.windowId;
    this.windowId = null;
    const windowId = inMemory ?? (await this.storedWindowId());
    if (windowId === null) {
      return;
    }
    await this.forgetStoredWindow();
    this.record("APPROVAL_WINDOW_CLOSED", { status: "window-closed" });
    try {
      await chrome.windows.remove(windowId);
    } catch {
      return;
    }
  }

  private async parentBounds(
    remembered: RememberedApprovalWindowBounds | null,
  ): Promise<ApprovalWindowBounds> {
    const width = remembered?.width ?? APPROVAL_WINDOW_WIDTH;
    const height = remembered?.height ?? APPROVAL_WINDOW_HEIGHT;
    try {
      return approvalWindowBounds(
        await chrome.windows.getCurrent(),
        width,
        height,
        remembered,
      );
    } catch {
      return { width, height };
    }
  }

  private async rememberedBounds(): Promise<RememberedApprovalWindowBounds | null> {
    try {
      return await this.boundsRepository.read();
    } catch {
      return null;
    }
  }

  private observeBoundsChanges(): void {
    if (this.observingBounds) return;
    this.observingBounds = true;
    try {
      chrome.windows.onBoundsChanged.addListener(
        (changed: chrome.windows.Window) => {
          this.rememberBounds(changed);
        },
      );
    } catch {
      this.observingBounds = false;
    }
  }

  private rememberBounds(changed: chrome.windows.Window | null): void {
    if (this.windowId === null || changed?.id !== this.windowId) return;
    const bounds = rememberedApprovalWindowBoundsFrom(changed);
    if (bounds === null || sameApprovalWindowBounds(bounds, this.remembered))
      return;
    void (async () => {
      try {
        await this.boundsRepository.write(bounds);
      } catch {
        return;
      }
      this.remembered = bounds;
      this.record("APPROVAL_WINDOW_BOUNDS_REMEMBERED", {
        status: "bounds-remembered",
      });
    })();
  }

  private async storedWindowId(): Promise<number | null> {
    try {
      return (await this.windowRecord?.readApprovalWindow()) ?? null;
    } catch {
      return null;
    }
  }

  private async forgetStoredWindow(): Promise<void> {
    try {
      await this.windowRecord?.clearApprovalWindow();
    } catch {
      return;
    }
  }

  private listenForDismissal(): void {
    if (this.listening) {
      return;
    }
    this.listening = true;
    try {
      chrome.windows.onRemoved.addListener((windowId: number) => {
        this.windowRemoved(windowId);
      });
    } catch {
      this.listening = false;
    }
  }

  private windowRemoved(windowId: number): void {
    if (this.windowId !== null) {
      if (windowId !== this.windowId) {
        return;
      }
      this.windowId = null;
      this.dismiss(windowId);
      return;
    }
    if (this.windowRecord !== null) {
      void this.storedWindowId().then((stored) => {
        if (stored === windowId && windowId !== this.dismissedWindowId) {
          this.dismiss(windowId);
        }
      });
    }
  }

  private dismiss(windowId: number): void {
    this.dismissedWindowId = windowId;
    void this.forgetStoredWindow();
    this.record("APPROVAL_WINDOW_DISMISSED", {
      status: "window-dismissed",
    });
    this.onWindowDismissed();
  }
}

export type RuntimeClearStatus = "deployment-changed" | "provider-removed";

export const PROVIDER_READY_TIMEOUT_MS = 5_000;

export type ProviderReadyState =
  | { ok: true }
  | {
      ok: false;
      code: "PROVIDER_NOT_READY" | "PROVIDER_INITIALIZATION_FAILED";
    };

export type IssuingChoice =
  | { kind: "issuer"; providerId: string; issuer: ConsoleSessionIssuer }
  | { kind: "unready" }
  | { kind: "no-connection" };

interface IssuingSources {
  revision: number;
  rawIni: string;
  active: ParsedIni;
  sessions: Map<string, Promise<readonly ParsedIni[]>>;
}

type IssuingAnswer = { choice: IssuingChoice; region: string | null };

const declined = (kind: "unready" | "no-connection"): IssuingAnswer => ({
  choice: { kind },
  region: null,
});

const signInOutcome = (
  ok: boolean,
  status: { phase: string; failureCode: string | null },
): AuthorizationOutcome =>
  ok && status.phase === "success"
    ? { ok: true }
    : { ok: false, code: status.failureCode ?? status.phase };

const failureOperation = (
  operation: ProviderOperation,
): Exclude<ProviderOperation, "cancel"> =>
  operation === "cancel" ? "fetch" : operation;

interface IdentityCenterConnection {
  authorization: S3AuthorizationGateway;
  roles: RoleCredentialsGateway;
  assignments: AssignmentsGateway;
  signedInUser: () => Promise<SignedInUser | null>;
}

type ReadyCoordinator =
  | { ok: true; coordinator: ConfigurationProviderCoordinator }
  | { ok: false; failure: Extract<ProviderCoordinatorResult, { ok: false }> };

const authInvalidatingChange = (
  previous: ProviderEntry,
  next: ProviderEntry,
): boolean => {
  if (previous.kind !== next.kind) return true;
  if (previous.kind === "s3" && next.kind === "s3")
    return !sameAwsCredentialDeployment(
      previous.awsDeployment,
      next.awsDeployment,
    );
  return (
    previous.kind === "loopback" &&
    next.kind === "loopback" &&
    previous.endpoint !== next.endpoint
  );
};

const parseAssignmentsText = (
  text: string,
): IdentityCenterAssignments | null => {
  try {
    const parsed: unknown = JSON.parse(text);
    return validateIdentityCenterAssignments(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export class ProviderRuntimeController {
  private settings: ProviderIntegrationSettings | null = null;
  private coordinator: ConfigurationProviderCoordinator | null = null;
  private ready: Promise<ProviderReadyState> | null = null;
  private readonly hostPermissions = new ChromeOptionalHostPermissionGateway();
  private readonly hostPermissionLedger = new ChromeHostPermissionLedger();
  private readonly loopbackPermissions =
    new ChromeOptionalLoopbackPermissionGateway();
  private readonly identityCenterStore: ChromeIdentityCenterAuthorizationStore;
  private readonly redirectCapture = new ChromeIdentityCenterRedirectCapture();
  private readonly pendingAuthorizations: IdentityCenterPendingAuthorizations;
  private readonly approvalBrowser: ChromeIdentityCenterApprovalWindowBrowser;
  private pressedSignIn: {
    providerId: string;
    target: PressedTarget;
    reason: SignInReason | null;
    told: boolean;
  } | null = null;
  private identityCenters = new Map<
    string,
    IdentityCenterAuthorizationProvider
  >();
  private portalSessions = new Map<
    string,
    IdentityCenterPortalSessionProvider
  >();
  private sessionIssuers = new Map<string, ConsoleSessionIssuer>();
  private readonly signedInListeners: ((providerId: string) => void)[] = [];
  private readonly assignmentsListeners: ((
    providerId: string,
    assignments: IdentityCenterAssignments,
  ) => void)[] = [];
  private readonly settingsChangedListeners: (() => void)[] = [];
  private organizationRoles = new Map<string, RoleCredentialsGateway>();
  private assignmentGateways = new Map<string, AssignmentsGateway>();
  private assignedRoleLists = new Map<
    string,
    { at: number; roles: Promise<AssignedRoles> }
  >();
  private assignedAccountLists = new Map<
    string,
    { at: number; accounts: Promise<AssignedAccounts> }
  >();
  private issuingSources: IssuingSources | null = null;

  onSignedIn(listener: (providerId: string) => void): void {
    this.signedInListeners.push(listener);
  }

  onAssignments(
    listener: (
      providerId: string,
      assignments: IdentityCenterAssignments,
    ) => void,
  ): void {
    this.assignmentsListeners.push(listener);
  }

  onSettingsChanged(listener: () => void): void {
    this.settingsChangedListeners.push(listener);
  }

  organizationRoleCredentials(
    providerId: string,
  ): RoleCredentialsGateway | null {
    return this.organizationRoles.get(providerId) ?? null;
  }

  consoleSessionIssuers(): ConsoleSessionIssuer[] {
    return enabledProviderEntries(this.settings).flatMap((entry) => {
      const issuer =
        entry.kind === "s3" ? this.sessionIssuers.get(entry.id) : undefined;
      return issuer === undefined ? [] : [issuer];
    });
  }

  async issuingFor(profileName: string): Promise<IssuingChoice> {
    return (await this.chooseIssuing(profileName)).choice;
  }

  async identityCenterRegionFor(profileName: string): Promise<string | null> {
    return (await this.chooseIssuing(profileName)).region;
  }

  private async chooseIssuing(profileName: string): Promise<IssuingAnswer> {
    try {
      const loaded = this.settings;
      if (loaded === null) {
        return declined("unready");
      }
      const active = await this.configuration.getActive();
      if (active === null) {
        return declined("no-connection");
      }
      const sources = this.issuingSourcesOf(active);
      const connection = issuingConnectionOf(
        active.graph,
        sources.active,
        profileName,
      );
      const sessionSources = new Map<string, readonly ParsedIni[]>();
      if (connection.kind === "session") {
        sessionSources.set(
          MANUAL_PROVIDER_ID,
          await this.sessionSource(sources, MANUAL_PROVIDER_ID),
        );
        const sourceId = connection.sourceId;
        if (
          sourceId !== null &&
          sourceId !== MANUAL_PROVIDER_ID &&
          providerEntryOf(this.settings, sourceId) !== null
        ) {
          sessionSources.set(
            sourceId,
            await this.sessionSource(sources, sourceId),
          );
        }
      }
      const settings = this.settings ?? loaded;
      const providerId = issuingProviderIdOf(
        settings,
        connection,
        sessionSources,
      );
      if (providerId === null) {
        return declined("no-connection");
      }
      const issuer = this.sessionIssuers.get(providerId);
      const entry = providerEntryOf(settings, providerId);
      if (issuer === undefined || entry?.kind !== "s3") {
        return declined("unready");
      }
      return {
        choice: { kind: "issuer", providerId, issuer },
        region: entry.awsDeployment.oidcRegion,
      };
    } catch {
      return declined("unready");
    }
  }

  private issuingSourcesOf(active: ActiveConfiguration): IssuingSources {
    if (
      this.issuingSources !== null &&
      this.issuingSources.revision === active.revision &&
      this.issuingSources.rawIni === active.rawIni
    ) {
      return this.issuingSources;
    }
    const sources: IssuingSources = {
      revision: active.revision,
      rawIni: active.rawIni,
      active: parseIni(active.rawIni, "tolerant", { allowNoProfiles: true }),
      sessions: new Map(),
    };
    this.issuingSources = sources;
    return sources;
  }

  private sessionSource(
    sources: IssuingSources,
    key: string,
  ): Promise<readonly ParsedIni[]> {
    const known = sources.sessions.get(key);
    if (known !== undefined) {
      return known;
    }
    const pending: Promise<readonly ParsedIni[]> = this.sessionTexts(key).then(
      (texts) =>
        texts.flatMap((text): ParsedIni[] => {
          try {
            return [parseIni(text, "tolerant")];
          } catch {
            return [];
          }
        }),
      () => {
        if (sources.sessions.get(key) === pending) {
          sources.sessions.delete(key);
        }
        return [];
      },
    );
    sources.sessions.set(key, pending);
    return pending;
  }

  private observedAssignmentsSource(
    providerId: string,
    source: IdentityCenterAssignmentsSource,
  ): ProviderSourceFetcher {
    return {
      sourceKind: source.sourceKind,
      fetch: async () => {
        const result = await source.fetch();
        if (result.kind === "candidate") {
          const assignments = parseAssignmentsText(result.candidate.sourceText);
          if (assignments !== null)
            this.notifyListeners(
              this.assignmentsListeners,
              providerId,
              assignments,
            );
        }
        return result;
      },
    };
  }

  private async sessionTexts(key: string): Promise<string[]> {
    if (key === MANUAL_PROVIDER_ID) {
      const raw = (await this.manualIni?.read()) ?? null;
      return raw === null ? [] : [raw];
    }
    return ((await this.script.contributors?.()) ?? []).flatMap((source) =>
      source.providerId === key &&
      source.kind !== "identity-center" &&
      source.kind !== "project"
        ? [source.text]
        : [],
    );
  }

  usesPortalSession(providerId: string): boolean {
    const entry = providerEntryOf(this.settings, providerId);
    return (
      entry?.kind === "s3" &&
      identityCenterMethodOf(entry.awsDeployment) === "portal-session"
    );
  }

  private portalShortcutTarget(providerId: string): {
    startUrl: string;
    provider: IdentityCenterPortalSessionProvider;
  } | null {
    const entry = providerEntryOf(this.settings, providerId);
    if (
      entry?.kind !== "s3" ||
      !entry.enabled ||
      identityCenterMethodOf(entry.awsDeployment) !== "portal-session"
    ) {
      return null;
    }
    const provider = this.portalSessions.get(providerId);
    if (provider === undefined) return null;
    return { startUrl: entry.awsDeployment.startUrl, provider };
  }

  portalShortcutFor(providerId: string): PortalShortcutAccess | null {
    try {
      const target = this.portalShortcutTarget(providerId);
      if (target === null) return null;
      const startUrl = target.startUrl;
      return {
        startUrl,
        session: () => this.portalShortcutSession(providerId, startUrl),
      };
    } catch {
      return null;
    }
  }

  private async portalShortcutSession(
    providerId: string,
    startUrl: string,
  ): Promise<PortalShortcutSession> {
    try {
      const target = this.portalShortcutTarget(providerId);
      if (target === null || target.startUrl !== startUrl) {
        return { kind: "unready" };
      }
      return await target.provider.shortcutSession();
    } catch {
      return { kind: "unready" };
    }
  }

  private assignedRolesForEntry(
    entry: Extract<ProviderEntry, { kind: "s3" }>,
    accountId: string,
    fresh = false,
  ): Promise<AssignedRoles> {
    const key = `${entry.id}|${accountId}`;
    const held = this.assignedRoleLists.get(key);
    if (
      !fresh &&
      held !== undefined &&
      this.now() - held.at < ASSIGNED_ROLES_TTL_MS
    ) {
      return held.roles;
    }
    const gateway = this.assignmentGateways.get(entry.id);
    const roles: Promise<AssignedRoles> =
      gateway === undefined
        ? Promise.resolve({ ok: false, code: "NO_CONNECTION" })
        : gateway.assignmentsAccess().then(
            (access) =>
              access.ok
                ? listAssignedRoles(
                    access,
                    accountId,
                    identityCenterMethodOf(entry.awsDeployment) !==
                      "portal-session",
                  )
                : { ok: false as const, code: access.code },
            () => ({ ok: false as const, code: "ASSIGNMENTS_FAILED" }),
          );
    this.assignedRoleLists.set(key, { at: this.now(), roles });
    void roles.then((result) => {
      if (!result.ok && this.assignedRoleLists.get(key)?.roles === roles) {
        this.assignedRoleLists.delete(key);
      }
    });
    return roles;
  }

  async listAssignedRoles(
    providerId: string,
    accountId: string,
    fresh = false,
  ): Promise<string[] | null> {
    const entry = providerEntryOf(this.settings, providerId);
    if (entry === null || entry.kind !== "s3") return null;
    const assigned = await this.assignedRolesForEntry(entry, accountId, fresh);
    return assigned.ok ? assigned.roles.slice(0, 100) : null;
  }

  private assignedAccountsForEntry(
    entry: Extract<ProviderEntry, { kind: "s3" }>,
  ): Promise<AssignedAccounts> {
    const held = this.assignedAccountLists.get(entry.id);
    if (held !== undefined && this.now() - held.at < ASSIGNED_ROLES_TTL_MS) {
      return held.accounts;
    }
    const gateway = this.assignmentGateways.get(entry.id);
    const accounts: Promise<AssignedAccounts> =
      gateway === undefined
        ? Promise.resolve({ ok: false, code: "NO_CONNECTION" })
        : gateway.assignmentsAccess().then(
            (access) =>
              access.ok
                ? listAssignedAccounts(access)
                : { ok: false as const, code: access.code },
            () => ({ ok: false as const, code: "ASSIGNMENTS_FAILED" }),
          );
    this.assignedAccountLists.set(entry.id, { at: this.now(), accounts });
    void accounts.then((result) => {
      if (
        !result.ok &&
        this.assignedAccountLists.get(entry.id)?.accounts === accounts
      ) {
        this.assignedAccountLists.delete(entry.id);
      }
    });
    return accounts;
  }

  async listAssignedAccounts(
    providerId: string,
  ): Promise<AssignedAccount[] | null> {
    const entry = providerEntryOf(this.settings, providerId);
    if (entry === null || entry.kind !== "s3") return null;
    const assigned = await this.assignedAccountsForEntry(entry);
    return assigned.ok ? assigned.accounts : null;
  }

  private async resolveFetchIdentity(
    entry: Extract<ProviderEntry, { kind: "s3" }>,
  ): Promise<ResolvedFetchIdentity | null> {
    const identity = entry.sources.includes("s3") ? entry.fetchIdentity : null;
    if (identity === null) return null;
    const literal = literalRolePatternName(identity.rolePatterns);
    if (literal !== null)
      return {
        accountId: identity.accountId,
        roleName: literal,
        patternIndex: 0,
      };
    const assigned = await this.assignedRolesForEntry(
      entry,
      identity.accountId,
    );
    if (!assigned.ok) return null;
    const outcome = resolveRolePatterns(identity.rolePatterns, assigned.roles);
    const shown: RolePatternOutcome =
      outcome.kind === "resolved"
        ? outcome
        : { ...outcome, candidates: shownCandidates(outcome.candidates) };
    await this.authRuntime
      .for(entry.id)
      .writeFetchIdentity?.({
        signature: fetchIdentitySignature(
          identity.accountId,
          identity.rolePatterns,
        ),
        accountId: identity.accountId,
        outcome: shown,
      })
      .catch(() => undefined);
    return outcome.kind === "resolved"
      ? {
          accountId: identity.accountId,
          roleName: outcome.roleName,
          patternIndex: identity.rolePatterns.indexOf(outcome.pattern),
        }
      : null;
  }

  constructor(
    private readonly configuration: ConfigurationService,
    private readonly settingsRepository: ProviderIntegrationSettingsRepository,
    private readonly bootstrap: ProviderBootstrapRepository,
    private readonly authRuntime: ProviderAuthRuntimeStore,
    private readonly script: ProviderSourceScriptGateway,
    private readonly manualIni?: ManualIniRepository,
    private readonly onActivated?: () => void,
    private readonly diagnosticsRepository: ProviderDiagnosticsRepository = new ChromeSessionProviderDiagnosticsRepository(),
    private readonly activationDiagnosticsRepository: ActivationDiagnosticsRepository = new ChromeSessionActivationDiagnosticsRepository(),
    private readonly now: () => number = Date.now,
    private readonly refreshRecorder: Pick<
      ProviderRefreshRecorder,
      "recordFetch" | "authorized"
    > | null = null,
    private readonly refreshStates: ProviderRefreshStateRepository | null = null,
    private readonly readyTimeoutMs: number = PROVIDER_READY_TIMEOUT_MS,
    private readonly signInHistory: ProviderSignInHistory | null = null,
    identityCenterAreas: IdentityCenterAuthorizationAreas = chromeIdentityCenterAuthorizationAreas(),
  ) {
    this.identityCenterStore = new ChromeIdentityCenterAuthorizationStore(
      identityCenterAreas,
    );
    this.pendingAuthorizations = new IdentityCenterPendingAuthorizations(
      this.identityCenterStore,
    );
    this.approvalBrowser = new ChromeIdentityCenterApprovalWindowBrowser(
      () => this.cancelDismissedApproval(),
      (code, detail) => this.recordApprovalEvent(code, detail),
      undefined,
      (url) => this.noticeFor(url),
      this.identityCenterStore,
    );
  }

  async recompose(): Promise<boolean> {
    if (!this.script.compose) return false;
    try {
      const composed = await this.script.compose([]);
      if (!composed.ok) return false;
      const activation = await this.configuration.activateProvided(
        composed.rawIni,
      );
      if (activation.ok) this.onActivated?.();
      return activation.ok;
    } catch {
      return false;
    }
  }

  async recomposeIfChanged(): Promise<boolean> {
    if (!this.script.compose) return false;
    try {
      const composed = await this.script.compose([]);
      if (!composed.ok) return false;
      const { changed, result } =
        await this.configuration.activateProvidedIfChanged(composed.rawIni);
      if (changed && result.ok) this.onActivated?.();
      return result.ok;
    } catch {
      return false;
    }
  }

  initialize(after?: Promise<unknown>): Promise<void> {
    const loaded = after ? after.then(() => this.load()) : this.load();
    this.ready = loaded.then(
      () => ({ ok: true }) as ProviderReadyState,
      async (error: unknown) => {
        await this.recordInitializationFailure(error);
        return {
          ok: false,
          code: "PROVIDER_INITIALIZATION_FAILED",
        } as ProviderReadyState;
      },
    );
    return this.ready.then(() => undefined);
  }

  private async load(): Promise<void> {
    void this.pendingAuthorizations.sweep().catch(() => undefined);
    this.settings = await this.settingsRepository.read();
    await this.retainStoredSources();
    this.rebuild();
    this.notifyListeners(this.settingsChangedListeners);
  }

  whenReady(): Promise<ProviderReadyState> {
    const ready = this.ready;
    if (ready === null)
      return Promise.resolve({ ok: false, code: "PROVIDER_NOT_READY" });
    return new Promise<ProviderReadyState>((resolve) => {
      const timer = setTimeout(
        () => resolve({ ok: false, code: "PROVIDER_NOT_READY" }),
        this.readyTimeoutMs,
      );
      void ready.then((state) => {
        clearTimeout(timer);
        resolve(state);
      });
    });
  }

  private async readyCoordinator(
    providerId: string,
    operation: ProviderOperation,
  ): Promise<ReadyCoordinator> {
    const state = await this.whenReady();
    if (!state.ok) {
      await this.recordStartupFailure(providerId, operation, state.code);
      return {
        ok: false,
        failure: this.syntheticFailure(
          providerId,
          state.code,
          failureOperation(operation),
        ),
      };
    }
    const coordinator = this.coordinator;
    return coordinator === null
      ? {
          ok: false,
          failure: this.syntheticFailure(
            providerId,
            "PROVIDER_UNAVAILABLE",
            failureOperation(operation),
          ),
        }
      : { ok: true, coordinator };
  }

  private async recordInitializationFailure(error: unknown): Promise<void> {
    try {
      await this.diagnosticsRepository.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId: "provider-runtime",
          area: "storage",
          level: "error",
          code: "PROVIDER_INITIALIZATION_FAILED",
          detail: {
            status: error instanceof Error ? error.name : typeof error,
          },
        }),
      );
    } catch {
      return;
    }
  }

  private async recordStartupFailure(
    providerId: string,
    operation: ProviderOperation,
    code: string,
  ): Promise<void> {
    try {
      await this.diagnosticsRepository.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId,
          area: "fetch",
          level: "error",
          code,
          detail: { operation, status: "startup" },
        }),
      );
    } catch {
      return;
    }
  }

  async saveSettings(settings: ProviderIntegrationSettings): Promise<void> {
    const state = await this.whenReady();
    if (!state.ok) throw new Error(state.code);
    const previous = this.settings;
    if (previous)
      for (const entry of previous.providers) {
        const next = providerEntryOf(settings, entry.id);
        if (next === null) {
          await this.forgetProvider(entry.id, "provider-removed");
          continue;
        }
        if (authInvalidatingChange(entry, next))
          await this.clearProviderAuth(entry.id, "deployment-changed");
      }
    await this.settingsRepository.write(settings);
    this.settings = structuredClone(settings);
    if (previous)
      await returnHostPermissions(
        originsReturnedBy(previous, settings),
        settings,
        this.hostPermissionLedger,
      );
    await this.retainStoredSources();
    this.rebuild();
    if (
      previous &&
      providerSourcesSignature(previous) !== providerSourcesSignature(settings)
    )
      await this.reapplyStoredSource();
    this.notifyListeners(this.settingsChangedListeners);
  }

  private notifyListeners<Args extends unknown[]>(
    listeners: ((...args: Args) => unknown)[],
    ...args: Args
  ): void {
    for (const listener of listeners) {
      try {
        const result: unknown = listener(...args);
        if (result instanceof Promise) void result.catch(() => undefined);
      } catch {
        continue;
      }
    }
  }

  private async forgetProvider(
    providerId: string,
    status: RuntimeClearStatus,
  ): Promise<void> {
    await this.clearProviderAuth(providerId, status);
    try {
      await this.script.forget?.(providerId);
    } catch {
      return;
    }
  }

  private async clearProviderAuth(
    providerId: string,
    status: RuntimeClearStatus,
  ): Promise<void> {
    await this.pendingAuthorizations.abandon(providerId);
    await this.authRuntime.clear(providerId);
    await this.signInHistory?.forget(providerId);
    this.identityCenters.delete(providerId);
    this.portalSessions.delete(providerId);
    await this.recordRuntimeClear(providerId, status);
  }

  private async retainStoredSources(): Promise<void> {
    try {
      await this.script.retain?.(definedProviderSources(this.settings));
    } catch {
      return;
    }
  }

  private async reapplyStoredSource(): Promise<void> {
    try {
      const resolved = await this.script.resolveStored?.();
      if (!resolved) return;
      if (!resolved.ok) {
        await this.diagnosticsRepository
          .append(
            createProviderDiagnosticEvent({
              at: this.now(),
              providerId:
                enabledProviderEntries(this.settings)[0]?.id ?? "manual",
              area: "fetch",
              level: "error",
              code: "SCRIPT_REAPPLY_FAILED",
              detail: { code: resolved.code },
            }),
          )
          .catch(() => undefined);
        return;
      }
      const activation = await this.configuration.activateProvided(
        resolved.rawIni,
      );
      if (activation.ok) this.onActivated?.();
    } catch {
      return;
    }
  }

  publicSettings(): ProviderIntegrationSettings | null {
    return this.settings ? structuredClone(this.settings) : null;
  }

  status(): ProviderCoordinatorStatus | null {
    return this.coordinator?.status() ?? null;
  }

  diagnostics(): Promise<ProviderDiagnosticEvent[]> {
    return this.diagnosticsRepository.read();
  }

  activationDiagnostics(): Promise<Diagnostic[]> {
    return this.activationDiagnosticsRepository.read();
  }

  async clearDiagnostics(): Promise<void> {
    await this.diagnosticsRepository.clear();
    await this.activationDiagnosticsRepository.clear();
  }

  async authSummaries(): Promise<ProviderAuthSummary[]> {
    await this.whenReady();
    const entries = this.settings?.providers ?? [];
    const summaries: ProviderAuthSummary[] = [];
    for (const entry of entries)
      summaries.push(await this.authSummaryOf(entry));
    return summaries;
  }

  async authSummary(providerId?: string): Promise<ProviderAuthSummary | null> {
    await this.whenReady();
    const settings = this.settings;
    if (!settings) return null;
    const named =
      providerId === undefined ? null : providerEntryOf(settings, providerId);
    if (named) return this.authSummaryOf(named);
    const pending = settings.providers.find((entry) => {
      const phase = this.connectionStatus(entry.id)?.phase ?? null;
      return phase !== null && phase !== "idle";
    });
    const entry = pending ?? settings.providers[0] ?? null;
    return entry === null ? null : this.authSummaryOf(entry);
  }

  private async readAuthState(providerId: string): Promise<{
    runtime: ProviderAuthRuntime | null;
    identityStatus: IdentityCenterAuthorizationStatus | null;
    lastFailure: string | null;
    authState: ProviderAuthState;
  }> {
    const runtimeRepository = this.authRuntime.for(providerId);
    const runtime = await runtimeRepository.read().catch(() => null);
    const identityStatus = this.connectionStatus(providerId);
    const lastFailure =
      identityStatus?.failureCode ??
      (await runtimeRepository.readLastFailure())?.code ??
      null;
    const authState = providerAuthStateAfterSessionEnd(
      deriveProviderAuthState(runtime, this.now(), providerId),
      lastFailure,
    );
    return { runtime, identityStatus, lastFailure, authState };
  }

  private async authSummaryOf(
    entry: ProviderEntry,
  ): Promise<ProviderAuthSummary> {
    const method = entry.kind === "s3" ? "identity-center" : null;
    const read = await this.readAuthState(entry.id);
    const { runtime, identityStatus, lastFailure } = read;
    const approval = identityStatus?.approval ?? null;
    const origins =
      this.settings === null
        ? []
        : connectPermissionOrigins(this.settings, entry.id);
    const missing = await missingPermissionOrigins(
      origins,
      this.hostPermissions,
    );
    const authState: ProviderAuthState =
      entry.kind === "loopback"
        ? missing.length === 0
          ? "connected"
          : "not-connected"
        : read.authState;
    return {
      schemaVersion: 1,
      providerId: entry.id,
      method,
      originsGranted: missing.length === 0,
      phase: identityStatus?.phase ?? null,
      approval: approval === null ? null : { deadline: approval.deadline },
      authState,
      expiresAt:
        authState === "not-connected" ? null : (runtime?.expiresAt ?? null),
      failureCode: lastFailure,
      ...(method === "identity-center" && authState === "connected"
        ? {
            signedIn:
              (await this.authRuntime.for(entry.id).readSignedIn?.()) ?? null,
            fetchIdentity:
              (await this.authRuntime.for(entry.id).readFetchIdentity?.()) ??
              null,
          }
        : {}),
    };
  }

  private connecting = new Map<string, Promise<ProviderCoordinatorResult>>();

  connect(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    return this.trackConnecting(
      action.payload.providerId,
      this.connectOnce(action),
    );
  }

  private trackConnecting(
    providerId: string,
    attempt: Promise<ProviderCoordinatorResult>,
  ): Promise<ProviderCoordinatorResult> {
    this.connecting.set(providerId, attempt);
    const forget = (): void => {
      if (this.connecting.get(providerId) === attempt) {
        this.connecting.delete(providerId);
      }
    };
    attempt.then(forget, forget);
    return attempt;
  }

  async completeIdentityCenterAuthorization(
    callback: IdentityCenterCallback,
  ): Promise<IdentityCenterCallbackResponse> {
    try {
      const ready = await this.whenReady();
      if (!ready.ok) {
        return { ok: false, code: ready.code };
      }
      const delivery = await this.pendingAuthorizations.deliver(callback);
      if (delivery.kind === "rejected") {
        return { ok: false, code: "AUTHORIZATION_STATE_REJECTED" };
      }
      const answer = await (async (): Promise<AuthorizationOutcome> => {
        if (delivery.kind === "live") {
          const attempt = this.connecting.get(delivery.providerId);
          if (attempt === undefined) {
            return { ok: false, code: "PROVIDER_UNAVAILABLE" };
          }
          const result = await attempt;
          return signInOutcome(result.ok, result.status);
        }
        const identityCenter = this.identityCenters.get(
          delivery.pending.providerId,
        );
        if (identityCenter === undefined) {
          return { ok: false, code: "PROVIDER_UNAVAILABLE" };
        }
        const result = await identityCenter.finishAuthorization(
          delivery.pending,
          delivery.callback,
        );
        if (result.kind === "connected") {
          await this.recordSignedIn(delivery.pending.providerId);
        }
        return signInOutcome(
          result.kind === "connected",
          identityCenter.status(),
        );
      })();
      if (answer.ok) {
        await this.approvalBrowser.closeApproval();
      }
      return answer;
    } catch {
      return { ok: false, code: "TEMPORARILY_UNAVAILABLE" };
    }
  }

  authorizeIssuing(
    target: PressedTarget,
  ): Promise<AuthorizationOutcome> | null {
    if (
      !enabledProviderEntries(this.settings).some(
        (entry) => entry.kind === "s3",
      )
    ) {
      return null;
    }
    return this.authorizeChosen(target);
  }

  private async authorizeChosen(
    target: PressedTarget,
  ): Promise<AuthorizationOutcome> {
    const { choice } = await this.chooseIssuing(target.profileName);
    if (choice.kind === "no-connection") {
      return { ok: false, code: "SESSION_ISSUE_NO_CONNECTION" };
    }
    if (choice.kind === "unready") {
      return { ok: false, code: "PROVIDER_UNAVAILABLE" };
    }
    const attempt =
      this.connecting.get(choice.providerId) ??
      this.trackConnecting(
        choice.providerId,
        this.pressedConnect(choice.providerId, target),
      );
    const result = await attempt;
    return signInOutcome(result.ok, result.status);
  }

  private async pressedConnect(
    providerId: string,
    target: PressedTarget,
  ): Promise<ProviderCoordinatorResult> {
    const reason = await this.signInReasonFor(providerId);
    const pressed = { providerId, target, reason, told: false };
    this.pressedSignIn = pressed;
    try {
      return await this.connectOnce(this.connectActionFor(providerId));
    } finally {
      if (this.pressedSignIn === pressed) this.pressedSignIn = null;
    }
  }

  private connectActionFor(providerId: string): TrustedProviderExtensionAction {
    return {
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "CONNECT_CONFIGURATION_PROVIDER",
      payload: { providerId },
    } as unknown as TrustedProviderExtensionAction;
  }

  private async signInReasonFor(
    providerId: string,
  ): Promise<SignInReason | null> {
    try {
      const { authState } = await this.readAuthState(providerId);
      const signedInBefore =
        (await this.signInHistory?.signedInBefore(providerId)) ?? false;
      return signInReasonOf({ authState, signedInBefore });
    } catch {
      return "required";
    }
  }

  private noticeFor(url: string): ApprovalNotice | null {
    const pressed = this.pressedSignIn;
    if (pressed === null || pressed.told) return null;
    const status = this.identityCenters.get(pressed.providerId)?.status();
    if (
      status?.phase !== "awaiting-approval" ||
      status.approval.authorizeUrl !== url
    ) {
      return null;
    }
    pressed.told = true;
    if (pressed.reason === null) return null;
    return {
      target: pressed.target,
      reason: pressed.reason,
      authorizeUrl: url,
    };
  }

  private async connectOnce(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const providerId = action.payload.providerId;
    const ready = await this.readyCoordinator(providerId, "connect");
    if (!ready.ok) return ready.failure;
    const coordinator = ready.coordinator;
    const settings = this.settings;
    const entry = providerEntryOf(settings, providerId);
    if (!settings || !entry)
      return this.syntheticFailure(providerId, "PROVIDER_UNAVAILABLE");
    if (entry.kind === "project") return coordinator.connect(action);
    const origins = connectPermissionOrigins(settings, providerId);
    if (entry.kind === "s3") {
      const permission = await requestExactS3ProviderPermissions(
        s3SettingsOf(entry),
        action,
        true,
        this.hostPermissions,
        entry.awsDeployment,
      );
      await this.recordPermissionOutcome(
        providerId,
        origins,
        permission.ok ? null : permission.code,
        this.hostPermissions,
      );
      if (!permission.ok)
        return this.syntheticFailure(providerId, permission.code);
      const result = await this.recordOperationOutcome(
        providerId,
        "connect",
        coordinator.connect(action),
      );
      if (result?.ok) await this.approvalBrowser.closeApproval();
      if (result?.ok && result.status.phase === "success") {
        await this.recordSignedIn(providerId);
      }
      return result;
    }
    const permission = await requestAndEnableLoopbackProvider(
      entry.endpoint,
      action,
      true,
      this.loopbackPermissions,
      providerId,
    );
    await this.recordPermissionOutcome(
      providerId,
      origins,
      permission.ok ? null : permission.code,
      null,
    );
    if (!permission.ok)
      return this.syntheticFailure(providerId, permission.code);
    return coordinator.connect(action);
  }

  private async recordSignedIn(providerId: string): Promise<void> {
    await this.signInHistory?.remember(providerId, this.now());
    void this.refreshRecorder?.authorized(providerId).catch(() => undefined);
    this.notifyListeners(this.signedInListeners, providerId);
  }

  private cancelDismissedApproval(): void {
    for (const identityCenter of this.identityCenters.values()) {
      if (identityCenter.status().phase === "awaiting-approval") {
        void identityCenter.cancel().catch(() => undefined);
      }
    }
    for (const portal of this.portalSessions.values()) {
      if (portal.status().phase === "awaiting-approval") {
        void portal.cancel().catch(() => undefined);
      }
    }
    void this.abandonPendingSignIns().catch(() => undefined);
  }

  private async abandonPendingSignIns(): Promise<void> {
    for (const pending of await this.identityCenterStore.listPending()) {
      await this.pendingAuthorizations.abandon(pending.providerId);
    }
  }

  private recordApprovalEvent(
    code: string,
    detail: Partial<Record<ProviderDiagnosticDetailKey, string | number>>,
  ): void {
    void this.diagnosticsRepository
      .append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId: this.approvingProviderId(),
          area: "auth",
          level: "info",
          code,
          detail,
        }),
      )
      .catch(() => undefined);
  }

  async fetch(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const first = await this.fetchOnce(action);
    const providerId = action.payload.providerId;
    if (first.ok || !this.fetchNeedsSignIn(providerId, first)) {
      return first;
    }
    const signIn =
      this.connecting.get(providerId) ??
      this.trackConnecting(
        providerId,
        this.connectOnce(this.connectActionFor(providerId)),
      );
    const result = await signIn;
    if (!result.ok || result.status.phase !== "success") return result;
    return this.fetchOnce(action);
  }

  private fetchNeedsSignIn(
    providerId: string,
    result: ProviderCoordinatorResult,
  ): boolean {
    const entry = providerEntryOf(this.settings, providerId);
    return entry?.kind === "s3" && this.isSignInLapse(result);
  }

  private async fetchOnce(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const providerId = action.payload.providerId;
    const ready = await this.readyCoordinator(providerId, "fetch");
    if (!ready.ok) return ready.failure;
    const watchLapse = await this.hasStoredOidcRecord(providerId);
    const result = await this.recordOperationOutcome(
      providerId,
      "fetch",
      ready.coordinator.fetchAndActivate(action),
    );
    if (watchLapse && this.isSignInLapse(result)) {
      await this.authRuntime
        .for(providerId)
        .writeLastFailure({
          schemaVersion: 1,
          providerId,
          code: "AUTHORIZATION_EXPIRED",
          at: this.now(),
        })
        .catch(() => undefined);
    }
    return result;
  }

  private async hasStoredOidcRecord(providerId: string): Promise<boolean> {
    const entry = providerEntryOf(this.settings, providerId);
    if (
      entry?.kind !== "s3" ||
      identityCenterMethodOf(entry.awsDeployment) !== "oidc"
    ) {
      return false;
    }
    return (
      (await this.authRuntime
        .for(providerId)
        .read()
        .catch(() => null)) !== null
    );
  }

  private isSignInLapse(result: ProviderCoordinatorResult): boolean {
    return (
      !result.ok &&
      (result.status.failureCode === "AUTH_FAILED" ||
        result.status.failureCode === "AUTHORIZATION_EXPIRED")
    );
  }

  async refreshProvider(providerId: string): Promise<boolean> {
    const action = {
      protocolVersion: 1,
      requestId: crypto.randomUUID(),
      type: "FETCH_CONFIGURATION_PROVIDER",
      payload: { providerId },
    } as unknown as TrustedProviderExtensionAction;
    return (await this.fetchOnce(action)).ok;
  }

  async connectedForRefresh(providerId: string): Promise<boolean> {
    await this.whenReady();
    const entry = providerEntryOf(this.settings, providerId);
    if (entry === null || !entry.enabled) return false;
    if (entry.kind === "project") {
      const state = (await this.refreshStates?.read())?.[providerId] ?? null;
      return state?.lastSuccessAt != null && !isProjectSignedOut(state);
    }
    const auth = await this.authSummaryOf(entry);
    return auth.authState === "connected" && auth.originsGranted !== false;
  }

  async refreshSummaries(): Promise<ProviderRefreshSummary[]> {
    await this.whenReady();
    const states = (await this.refreshStates?.read()) ?? {};
    return (this.settings?.providers ?? []).map((entry) => {
      const state = states[entry.id] ?? null;
      return {
        schemaVersion: 1,
        providerId: entry.id,
        lastAttemptAt: state?.lastAttemptAt ?? null,
        lastOutcome: state?.lastOutcome ?? null,
        lastSuccessAt: state?.lastSuccessAt ?? null,
        lastFailureCode: state?.lastFailureCode ?? null,
      } satisfies ProviderRefreshSummary;
    });
  }

  async disconnect(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const providerId = action.payload.providerId;
    const ready = await this.readyCoordinator(providerId, "disconnect");
    if (!ready.ok) return ready.failure;
    return this.recordOperationOutcome(
      providerId,
      "disconnect",
      ready.coordinator.disconnect(action),
    );
  }

  private async recordOutcomeDiagnostics(
    providerId: string,
    operation: "connect" | "fetch" | "disconnect",
    result: ProviderCoordinatorResult,
  ): Promise<void> {
    const code = result.ok
      ? "OPERATION_OK"
      : (result.status.failureCode ?? result.status.phase.toUpperCase());
    const activation = result.ok ? null : result.activation;
    if (result.ok || (activation !== null && activation.ok))
      await this.activationDiagnosticsRepository.clear();
    else if (activation !== null && !activation.ok)
      await this.activationDiagnosticsRepository.write(
        capDiagnostics(activation.diagnostics),
      );
    const status =
      code !== "CANDIDATE_INVALID"
        ? undefined
        : activation === null
          ? "candidate-rejected"
          : activation.ok
            ? "activation-ok"
            : activation.diagnostics
                .map((entry) => entry.code)
                .slice(0, 3)
                .join(",") || "activation-failed";
    await this.diagnosticsRepository.append(
      createProviderDiagnosticEvent({
        at: this.now(),
        providerId,
        area: "fetch",
        level: result.ok ? "info" : "error",
        code,
        detail: {
          operation,
          phase: result.status.phase,
          ...(status === undefined ? {} : { status }),
        },
      }),
    );
    if (activation !== null && !activation.ok)
      for (const entry of activation.diagnostics.slice(0, 5))
        await this.diagnosticsRepository.append(
          createProviderDiagnosticEvent({
            at: this.now(),
            providerId,
            area: "fetch",
            level: entry.severity === "error" ? "error" : "info",
            code: entry.code,
            detail: {
              ...(entry.profile === undefined
                ? {}
                : { profile: entry.profile }),
              ...(entry.key === undefined ? {} : { key: entry.key }),
            },
          }),
        );
  }

  private async recordOperationOutcome(
    providerId: string,
    operation: "connect" | "fetch" | "disconnect",
    pending: Promise<ProviderCoordinatorResult>,
  ): Promise<ProviderCoordinatorResult> {
    const result = await pending;
    await this.recordOutcomeDiagnostics(providerId, operation, result).catch(
      () => undefined,
    );
    if (operation === "fetch")
      try {
        await this.refreshRecorder?.recordFetch(
          providerId,
          result.ok,
          result.ok
            ? null
            : (result.status.failureCode ?? "PROVIDER_UNAVAILABLE"),
        );
      } catch {
        return result;
      }
    return result;
  }

  async cancel(
    action: TrustedProviderExtensionAction,
  ): Promise<ProviderCoordinatorResult> {
    const providerId = action.payload.providerId;
    const ready = await this.readyCoordinator(providerId, "cancel");
    return ready.ok ? ready.coordinator.cancel(action) : ready.failure;
  }

  private async fetchJson(url: string, signal?: AbortSignal): Promise<unknown> {
    const response = await fetch(url, {
      credentials: "omit",
      cache: "no-store",
      redirect: "error",
      referrerPolicy: "no-referrer",
      signal: signal
        ? AbortSignal.any([networkDeadline(), signal])
        : networkDeadline(),
    });
    const read = await readCappedJson(response);
    if (!read.ok) throw new Error(read.code);
    return read.value;
  }

  private connectionStatus(
    providerId: string,
  ): IdentityCenterAuthorizationStatus | null {
    return (
      this.identityCenters.get(providerId)?.status() ??
      this.portalSessions.get(providerId)?.status() ??
      null
    );
  }

  private identityCenterConnection(
    entry: Extract<ProviderEntry, { kind: "s3" }>,
  ): IdentityCenterConnection {
    if (identityCenterMethodOf(entry.awsDeployment) === "portal-session") {
      const transport = new FetchIdentityCenterPortalTransport();
      const portal = new IdentityCenterPortalSessionProvider(
        entry.id,
        entry.awsDeployment,
        {
          transport,
          listing: new PortalApiAssignmentsListing(transport),
          browser: this.approvalBrowser,
          authRuntime: this.authRuntime.for(entry.id),
          diagnostics: this.diagnosticsRepository,
          fetchIdentity: () => this.resolveFetchIdentity(entry),
          listsAssignments: entry.sources.includes("identity-center"),
          now: this.now,
        },
      );
      this.identityCenters.delete(entry.id);
      this.portalSessions.set(entry.id, portal);
      this.assignmentGateways.set(entry.id, portal);
      return {
        authorization: portal,
        roles: portal,
        assignments: portal,
        signedInUser: () => portal.signedInUser(),
      };
    }
    const transport = new FetchIdentityCenterProtocolTransport();
    const identityCenter = new IdentityCenterAuthorizationProvider(
      entry.id,
      entry.awsDeployment,
      this.approvalBrowser,
      transport,
      this.authRuntime.for(entry.id),
      this.diagnosticsRepository,
      {
        clients: this.identityCenterStore,
        pending: this.pendingAuthorizations,
        redirect: this.redirectCapture,
      },
      () => this.resolveFetchIdentity(entry),
      this.now,
    );
    this.portalSessions.delete(entry.id);
    this.identityCenters.set(entry.id, identityCenter);
    const assignments = oidcAssignments(identityCenter, transport);
    this.assignmentGateways.set(entry.id, assignments);
    return {
      authorization: identityCenter,
      roles: oidcRoleCredentials(identityCenter, transport),
      assignments,
      signedInUser: async () =>
        (await this.authRuntime.for(entry.id).readSignedIn?.()) ?? null,
    };
  }

  private rebuild(): void {
    if (!this.settings) return;
    const settings = this.settings;
    const providers: ConfigurationProvider[] = [
      new ManualConfigurationProvider(async () => null),
    ];
    this.identityCenters = new Map(
      [...this.identityCenters].filter(([providerId]) =>
        settings.providers.some((entry) => entry.id === providerId),
      ),
    );
    this.portalSessions = new Map(
      [...this.portalSessions].filter(([providerId]) =>
        settings.providers.some((entry) => entry.id === providerId),
      ),
    );
    this.sessionIssuers = new Map();
    this.organizationRoles = new Map();
    this.assignedRoleLists = new Map();
    this.assignedAccountLists = new Map();
    for (const entry of enabledProviderEntries(settings)) {
      if (entry.kind === "s3") {
        const connection = this.identityCenterConnection(entry);
        this.organizationRoles.set(entry.id, connection.roles);
        this.sessionIssuers.set(
          entry.id,
          new IdentityCenterSessionIssuer(
            connection.roles,
            (url, signal) => this.fetchJson(url, signal),
            new FetchAssumeRoleGateway(),
          ),
        );
        const s3Provider = new S3ConfigurationProvider(
          s3SettingsOf(entry),
          connection.authorization,
          this.hostPermissions,
          undefined,
          undefined,
          undefined,
          undefined,
          (reason) => {
            void this.diagnosticsRepository
              .append(
                createProviderDiagnosticEvent({
                  at: this.now(),
                  providerId: entry.id,
                  area: "fetch",
                  level: "error",
                  code: "AUTH_FAILED",
                  detail: { source: "s3", status: reason },
                }),
              )
              .catch(() => undefined);
          },
          connection.signedInUser,
        );
        const sources: ProviderSourceFetcher[] = [];
        if (entry.sources.includes("identity-center"))
          sources.push(
            this.observedAssignmentsSource(
              entry.id,
              new IdentityCenterAssignmentsSource(
                entry.id,
                connection.assignments,
                this.now,
              ),
            ),
          );
        if (entry.sources.includes("s3"))
          sources.push({
            sourceKind: "s3",
            fetch: (authRuntime) => s3Provider.fetchCandidate(authRuntime),
          });
        providers.push(
          new ConnectionConfigurationProvider(
            entry.id,
            entry.name,
            sources,
            s3Provider,
            (sourceKind, code) =>
              this.recordSourceFailure(entry.id, sourceKind, code),
          ),
        );
        continue;
      }
      if (entry.kind === "project") {
        providers.push(
          new ConnectionConfigurationProvider(
            entry.id,
            entry.name,
            [new ProjectListingSource(entry.id)],
            PROJECT_LISTING_AUTHORIZATION,
            (sourceKind, code) =>
              this.recordSourceFailure(entry.id, sourceKind, code),
          ),
        );
        continue;
      }
      const loopback = new LoopbackConfigurationProvider(
        loopbackSettingsOf(entry),
        this.loopbackPermissions,
      );
      providers.push(
        new ConnectionConfigurationProvider(
          entry.id,
          entry.name,
          [
            {
              sourceKind: "loopback",
              fetch: (authRuntime) => loopback.fetchCandidate(authRuntime),
            },
          ],
          loopback,
          (sourceKind, code) =>
            this.recordSourceFailure(entry.id, sourceKind, code),
        ),
      );
    }
    this.coordinator = new ConfigurationProviderCoordinator(
      providers,
      this.configuration,
      this.bootstrap,
      this.authRuntime,
      Date.now,
      this.onActivated,
      this.script,
    );
  }

  private recordSourceFailure(
    providerId: string,
    sourceKind: ProviderSourceKind,
    code: string,
  ): void {
    void this.diagnosticsRepository
      .append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId,
          area: "fetch",
          level: "error",
          code: "SOURCE_FETCH_FAILED",
          detail: { source: sourceKind, code },
        }),
      )
      .catch(() => undefined);
  }

  private approvingProviderId(): string {
    for (const [providerId, identityCenter] of this.identityCenters)
      if (identityCenter.status().phase !== "idle") return providerId;
    for (const [providerId, portal] of this.portalSessions)
      if (portal.status().phase !== "idle") return providerId;
    return this.settings?.providers[0]?.id ?? "manual";
  }

  private async recordPermissionOutcome(
    providerId: string,
    origins: string[],
    failureCode: string | null,
    gateway: OptionalHostPermissionGateway | null,
  ): Promise<void> {
    if (failureCode === null) {
      await this.appendPermissionEvent(
        providerId,
        "info",
        "PERMISSION_VERIFIED",
      );
      return;
    }
    const missing = gateway
      ? await missingPermissionOrigins(origins, gateway)
      : origins;
    const hosts = permissionOriginHosts(missing.length > 0 ? missing : origins);
    if (hosts.length === 0) {
      await this.appendPermissionEvent(providerId, "error", failureCode);
      return;
    }
    for (const host of hosts)
      await this.appendPermissionEvent(providerId, "error", failureCode, host);
  }

  private async recordRuntimeClear(
    providerId: string,
    status: RuntimeClearStatus,
  ): Promise<void> {
    try {
      await this.diagnosticsRepository.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId,
          area: "auth",
          level: "info",
          code: "RUNTIME_CLEAR_ON_DEPLOYMENT_CHANGE",
          detail: { status },
        }),
      );
    } catch {
      return;
    }
  }

  private async appendPermissionEvent(
    providerId: string,
    level: "info" | "error",
    code: string,
    host?: string,
  ): Promise<void> {
    try {
      await this.diagnosticsRepository.append(
        createProviderDiagnosticEvent({
          at: this.now(),
          providerId,
          area: "permission",
          level,
          code,
          ...(host === undefined ? {} : { detail: { host } }),
        }),
      );
    } catch {
      return;
    }
  }

  private syntheticFailure(
    providerId: string,
    failureCode: string,
    operation: Exclude<ProviderOperation, "cancel"> = "connect",
  ): Extract<ProviderCoordinatorResult, { ok: false }> {
    return {
      ok: false,
      status: {
        schemaVersion: 1,
        phase: "failure",
        providerId,
        operation,
        candidate: null,
        failureCode,
      },
      activation: null,
    };
  }
}
