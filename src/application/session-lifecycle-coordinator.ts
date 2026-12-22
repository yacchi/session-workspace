import type { Locale } from "../domain/locale";
import { resolveUiLocale } from "../domain/ui-settings";
import type {
  ActiveConfiguration,
  ConfigurationService,
} from "./configuration-service";
import {
  buildOfficialSwitchRoleUrl,
  identityMatchesProfile,
} from "./elevation-service";
import type { SessionService } from "./session-service";
import type { HeldPress } from "./press-awaiting-authorization";
import { pressedTargetOf } from "../domain/approval-notice";
import { differentiatorOf } from "../domain/session";
import {
  acceptedLifecycleAction,
  advanceLifecycleOperation,
  awaitingSignInLifecycleAction,
  createLifecycleOperation,
  lifecycleTargetBinding,
  createRecovery,
  issueDeclineCode,
  LIFECYCLE_ACTION_COMPLETION,
  RECOVERY_TTL_MS,
  settledLifecycleAction,
  type LifecycleActionCompletionMode,
  type LifecycleActionRecord,
  type LifecycleActionSettlement,
  type LifecycleFailureCode,
  type PendingLifecycleOperation,
  type PendingRecovery,
  TAB_RECOVERY_SCHEMA_VERSION,
  type TabRecoveryState,
} from "../domain/lifecycle";
import {
  extractIdentitySlotKey,
  identifiedProfileName,
  isRolePrincipal,
  isSingleSessionKey,
  landingWitnessFrom,
  lapsedByOwnExpiry,
  mergedIdentity,
  sameSessionInstance,
  sessionBindingMismatch,
  sessionBindingOf,
  sessionInstanceRef,
  listedSlotOccupancy,
  reportedSlotOccupancy,
  type AwsSessionSnapshot,
  type AwsSessionRecord,
  type ConfirmedTransitionTarget,
  type IdentitySlotKey,
  type ObservedIdentity,
  type SessionInstanceRef,
} from "../domain/session";
import {
  entryDecisionsOf,
  type EntryDecisionRecord,
} from "../domain/entry-decision-log";
import {
  resolveSessionProfile,
  type ProfileIdentity,
  type SessionResolution,
} from "../domain/session-resolution";
import { profileIdentitiesOf } from "./session-label-service";
import {
  attributionAgainst,
  entryPlansOf,
  ISSUER_OBSERVATION_TTL_MS,
  transitionEvidenceOf,
  type EntryPlanInput,
  type IssuerCapabilityObservation,
} from "../domain/session-projection";
import type {
  LifecycleActionRepository,
  LifecycleRepository,
  RecoveryRepository,
} from "../infrastructure/lifecycle-repository";
import {
  MemoryNotedOnceStore,
  type NotedOnceStore,
} from "../infrastructure/noted-once-repository";
import type { ChromeStorageUiSettingsRepository } from "../infrastructure/ui-settings-repository";
import type { ExactRecoverySubmissionPayload } from "../shared/lifecycle-messages";
import type {
  LifecycleActionViewRow,
  RecoveryViewRow,
  SessionViewCommand,
  SessionViewRow,
} from "../shared/session-view-messages";
import {
  isRowedStatus,
  lifecycleActionViewRowsOf,
  recoveryViewCommandKindsOf,
  recoveryViewRowsOf,
  sessionViewCommandKindsOf,
  sessionViewRowsOf,
} from "./session-view-projection";
import {
  capabilityRefusal,
  SessionViewCapabilityBroker,
  type RecoveryBinding,
  type SessionViewCapabilityBinding,
  type SessionViewCapabilityClaim,
  type SessionViewCapabilityRefusal,
  type SessionViewCapabilitySession,
  type SessionViewCapabilityWorld,
} from "./session-view-capability";
import { isSupportedSwitchRoleUrl } from "../domain/aws-url";
import type { RequestOrigin } from "../domain/browsing-realm";

const FRESH_EVIDENCE_MS = 5_000;
const RECOVERY_SUBMIT_EVIDENCE_MS = 1_000;
const ACTION_TTL_MS = 5 * 60 * 1000;
const ACTION_LIMIT = 512;
const RELOAD_ANNOUNCE_CAP_MS = 500;

export interface LifecycleBrowser {
  openSignOutDialog(
    target: AwsSessionRecord,
    operationId: string,
  ): Promise<{ tabId: number; verifiedAt: number } | null>;
  signOutQuietly?(
    target: AwsSessionRecord,
    operationId: string,
  ): Promise<{ tabId: number; verifiedAt: number } | null>;
  openOfficialRoleLink(url: string, active: boolean): Promise<number | null>;
  prepareManualReentry(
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
  ): Promise<boolean>;
  submitExactRecovery(
    tabId: number,
    payload: ExactRecoverySubmissionPayload,
  ): Promise<{ submittedAt: number } | null>;
  observeFreshSessionSnapshot(
    excludedSlotKey: IdentitySlotKey,
  ): Promise<AwsSessionSnapshot | null>;
  tabUrl(tabId: number): Promise<string | null>;
  captureTabUrls(tabIds: ReadonlyArray<number>): Promise<Map<number, string>>;
  observeExpired(tabId: number): Promise<
    | {
        expired: true;
        observedAt: number;
        identitySlotKey: IdentitySlotKey;
        cause: "expired" | "signed-out";
      }
    | { expired: false }
    | null
  >;
  reloadTab(tabId: number): Promise<boolean>;
  focusTab(tabId: number): Promise<void>;
  openConfirmedRecoveryPath(url: string): Promise<number | null>;
  openMultiSessionEnablement(): Promise<{
    tabId: number;
    verifiedAt: number;
  } | null>;
  offerResume?(
    identitySlotKey: IdentitySlotKey,
    profileName: string,
    locale: Locale,
  ): Promise<void>;
  announceSourceLapsed?(
    identitySlotKey: IdentitySlotKey,
    sourceProfileName: string,
    locale: Locale,
  ): Promise<void>;
  announceResumed?(
    identitySlotKey: IdentitySlotKey,
    locale: Locale,
  ): Promise<void>;
  announceReloading?(tabId: number, locale: Locale): Promise<void>;
  reissue(
    profileName: string,
  ): Promise<
    | { ok: true; expiresAt?: number | null }
    | { ok: false; code: LifecycleFailureCode; because?: string }
  >;
  canReissue?(profileName: string): Promise<boolean>;
  carryTabs?(
    tabs: readonly { id: number; url: string }[],
    differentiator: string,
  ): Promise<number>;
  awaitSignIn?(press: HeldPress): boolean;
}

export type LifecycleStartResult =
  | { ok: true; operation: PendingLifecycleOperation | null }
  | { ok: false; code: LifecycleFailureCode; reason?: string }
  | { ok: false; code: "ISSUE_DECLINED"; signInFor: string };

export type SessionViewPressResult =
  | LifecycleStartResult
  | { ok: false; code: "SIGN_IN_STARTED" };

const isSignInRefusal = (
  result: LifecycleStartResult,
): result is { ok: false; code: "ISSUE_DECLINED"; signInFor: string } =>
  !result.ok && "signInFor" in result;

const isSignInRequired = (refusal: { because?: string }): boolean =>
  refusal.because === "IDENTITY_CENTER_AUTHORIZATION_REQUIRED";

interface ConsolePress {
  tabId: number;
  identitySlotKey: IdentitySlotKey;
  pressedAt: number;
  pending: PendingRecovery | null;
  expiredRecord: AwsSessionRecord | undefined;
  accepted: LifecycleActionRecord | null;
}

export type ConsoleResumePressResult =
  | { state: "resumed" }
  | { state: "under-way" }
  | { state: "awaiting-sign-in" }
  | { state: "failed"; retryable: boolean };

const roleRecord = (record: AwsSessionRecord): boolean =>
  Boolean(
    record.identity.accountId &&
      /^\d{12}$/.test(record.identity.accountId) &&
      isRolePrincipal(record.identity.principal),
  );

const lifecycleActionSettlement = (
  mode: LifecycleActionCompletionMode,
  result: LifecycleStartResult,
): LifecycleActionSettlement | null => {
  if (!result.ok) return { state: "failed", failureCode: result.code };
  if (result.operation === null) return { state: "completed" };
  if (result.operation.state === "confirmed") return { state: "completed" };
  if (result.operation.failureCode !== null)
    return { state: "failed", failureCode: result.operation.failureCode };
  return mode === "page-handoff" ? { state: "handed-off" } : null;
};

const endOf = (
  record: Pick<AwsSessionRecord, "expiresAt"> | undefined | null,
  fallback: number,
): number => Math.min(fallback, record?.expiresAt ?? fallback);

const lateSeconds = (expiresAt: number | null, observedAt: number): number =>
  expiresAt === null
    ? 0
    : Math.max(0, Math.floor((observedAt - expiresAt) / 1000));

export class SessionLifecycleCoordinator {
  private coordinatorMutationQueue: Promise<void> = Promise.resolve();
  private readonly reissuedAt = new Map<IdentitySlotKey, number>();

  private refilledAfter(
    identitySlotKey: IdentitySlotKey,
    since: number,
  ): boolean {
    const refilled = this.reissuedAt.get(identitySlotKey);
    return refilled !== undefined && refilled >= since;
  }
  private reloadQueue: Promise<void> = Promise.resolve();
  private readonly viewCapabilities = new SessionViewCapabilityBroker(
    () => this.now(),
    () => this.id(),
    ACTION_TTL_MS,
    ACTION_LIMIT,
  );
  constructor(
    private readonly configuration: ConfigurationService,
    private readonly sessions: SessionService,
    private readonly lifecycle: LifecycleRepository,
    private readonly recovery: RecoveryRepository,
    private readonly actions: LifecycleActionRepository,
    private readonly settings: ChromeStorageUiSettingsRepository,
    private readonly browser: LifecycleBrowser,
    private readonly now: () => number = Date.now,
    private readonly id: () => string = () => crypto.randomUUID(),
    private readonly browserLanguage: () => string | null = () => null,
    private readonly note: (
      code: string,
      detail: Record<string, string | number>,
    ) => void = () => undefined,
    private readonly recordDecisions: (
      decisions: ReadonlyArray<EntryDecisionRecord>,
    ) => void = () => undefined,
    private readonly notedOnce: NotedOnceStore = new MemoryNotedOnceStore(),
  ) {}

  private noteLandingDecision(
    operationId: string,
    target: IdentitySlotKey,
    branch: ConfirmedTransitionTarget["kind"],
    decision: "advance" | "attach" | "already" | "reject",
    reads: { before: number | null; after: number | null },
    reason?: string,
  ): void {
    this.note("SESSION_LANDING_DECIDED", {
      operation: operationId,
      slot: differentiatorOf(target) ?? target,
      branch,
      decision,
      ...(reads.before === null ? {} : { observedBefore: reads.before }),
      ...(reads.after === null ? {} : { observedAfter: reads.after }),
      ...(reason === undefined ? {} : { code: reason }),
    });
  }

  private async firstInIncarnation(
    code: string,
    record: Pick<AwsSessionRecord, "identitySlotKey" | "activationEpoch">,
    reason = "",
  ): Promise<boolean> {
    return this.notedOnce.first(
      `${code}#${record.identitySlotKey}#${record.activationEpoch}#${reason}`,
    );
  }

  private async noteUnoffered(
    key: IdentitySlotKey,
    record: Pick<
      AwsSessionRecord,
      | "identitySlotKey"
      | "activationEpoch"
      | "matchConfidence"
      | "matchedProfileName"
    >,
    reason: string,
    extra: Record<string, string | number> = {},
  ): Promise<void> {
    if (
      !(await this.firstInIncarnation(
        "SESSION_LAPSE_UNOFFERED",
        record,
        reason,
      ))
    )
      return;
    const profile = identifiedProfileName(record);
    this.note("SESSION_LAPSE_UNOFFERED", {
      slot: differentiatorOf(key) ?? key,
      reason,
      ...(profile === null ? {} : { profile }),
      ...extra,
    });
  }

  private postableSourcesFor(
    profileName: string | null,
    active: ActiveConfiguration,
  ): AwsSessionRecord[] {
    if (profileName === null) return [];
    const visible = this.sessions.visibleSlotKeys();
    return this.sessions
      .records()
      .filter(
        (record) =>
          record.status === "active" &&
          visible.has(record.identitySlotKey) &&
          this.resolutionOf(record, active).entryProfileName === profileName,
      );
  }

  private async serializeCoordinatorMutation<T>(
    mutation: () => Promise<T>,
  ): Promise<T> {
    let result!: T;
    const run = async () => {
      result = await mutation();
    };
    this.coordinatorMutationQueue = this.coordinatorMutationQueue.then(
      run,
      run,
    );
    await this.coordinatorMutationQueue;
    return result;
  }

  private profileIdentities(active: ActiveConfiguration): ProfileIdentity[] {
    return profileIdentitiesOf(Object.values(active.graph.profilesByName));
  }

  private entryPlanInput(
    active: ActiveConfiguration,
    issuerCapabilitiesByProfile: ReadonlyMap<
      string,
      IssuerCapabilityObservation
    >,
  ): EntryPlanInput {
    return {
      observedAt: this.now(),
      configurationRevision: active.revision,
      profileIdentities: this.profileIdentities(active),
      usableProfileNames: new Set(
        Object.entries(active.graph.profilesByName)
          .filter(([, profile]) => profile.usable)
          .map(([name]) => name),
      ),
      issuerCapabilitiesByProfile,
    };
  }

  private resolutionOf(
    record: Pick<
      AwsSessionRecord,
      "identity" | "matchConfidence" | "matchedProfileName"
    >,
    active: ActiveConfiguration,
  ): SessionResolution {
    return resolveSessionProfile(
      record.identity,
      record,
      this.profileIdentities(active),
    );
  }

  private async issuerCapabilities(
    records: ReadonlyArray<AwsSessionRecord>,
    active: ActiveConfiguration | null,
  ): Promise<Map<string, IssuerCapabilityObservation>> {
    const capabilities = new Map<string, IssuerCapabilityObservation>();
    const ask = this.browser.canReissue?.bind(this.browser);
    const names = new Set(
      active === null
        ? []
        : records.flatMap((record) => {
            const name = this.resolutionOf(record, active).entryProfileName;
            return name === null ? [] : [name];
          }),
    );
    for (const name of names) {
      capabilities.set(
        name,
        ask === undefined
          ? { capability: "unknown", observedAt: null, expiresAt: null }
          : {
              capability: (await ask(name)) ? "available" : "unavailable",
              observedAt: this.now(),
              expiresAt: this.now() + ISSUER_OBSERVATION_TTL_MS,
            },
      );
    }
    return capabilities;
  }

  async sessionView(
    senderContext: string,
    origin: RequestOrigin,
    step: "held" | "observed" = "observed",
  ): Promise<{
    rows: SessionViewRow[];
    recoveries: RecoveryViewRow[];
    actions: LifecycleActionViewRow[];
  }> {
    if (!origin.verified || origin.realm === "incognito") {
      this.viewCapabilities.revokeFor(senderContext);
      return { rows: [], recoveries: [], actions: [] };
    }
    const [active, setting, recoveryState, actionState] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
      this.recovery.read(this.now()),
      this.actions.read(this.now()),
    ]);
    if (!active) return { rows: [], recoveries: [], actions: [] };
    const automated =
      !setting.malformed && setting.settings.lifecycleAutomationEnabled;
    const records = this.sessions.records();
    const plans = entryPlansOf(
      records,
      this.entryPlanInput(
        active,
        await this.issuerCapabilities(records, active),
      ),
    );
    if (step === "observed")
      this.recordDecisions(entryDecisionsOf(plans.values()));
    const issue =
      step === "observed"
        ? this.viewCapabilities.replaceFor(senderContext)
        : this.viewCapabilities.issueHeld.bind(this.viewCapabilities);
    const attribution = attributionAgainst(
      new Set(Object.keys(active.graph.profilesByName)),
    );
    const history = new Set(
      records
        .filter(
          (record) => record.status === "expired" && record.tabIds.length === 0,
        )
        .map((record) => record.identitySlotKey),
    );
    const drawn = new Map(
      [...plans].filter(([slotKey]) => !history.has(slotKey)),
    );
    const rows = sessionViewRowsOf(
      records,
      drawn,
      attribution,
      (record, plan) =>
        !automated
          ? []
          : sessionViewCommandKindsOf(record, plan).map(
              (kind): SessionViewCommand => ({
                kind,
                actionId: issue({
                  senderContext,
                  realm: origin.realm,
                  windowId: origin.windowId,
                  kind,
                  target: sessionInstanceRef(record),
                  source: plan.source,
                  configurationRevision: active.revision,
                  route: plan.route,
                  entry:
                    kind === "START_SIGN_OUT"
                      ? null
                      : {
                          basis: plan.resolution.basis,
                          entryProfileName: plan.resolution.entryProfileName,
                        },
                  status: record.status as SessionViewRow["status"],
                  generation: record.generation,
                  recovery: null,
                }),
              }),
            ),
    );
    const bySlot = new Map(
      records.map((record) => [record.identitySlotKey, record]),
    );
    const recoveries = recoveryViewRowsOf(
      recoveryState.recoveries,
      rows,
      (recovery) => {
        const record = bySlot.get(recovery.targetIdentitySlotKey);
        const plan = plans.get(recovery.targetIdentitySlotKey);
        if (!automated || !record || !plan || !isRowedStatus(record.status))
          return [];
        return recoveryViewCommandKindsOf(recovery).map(
          (kind): SessionViewCommand => ({
            kind,
            actionId: issue({
              senderContext,
              realm: origin.realm,
              windowId: origin.windowId,
              kind,
              target: {
                identitySlotKey: recovery.targetIdentitySlotKey,
                activationEpoch: recovery.activationEpochBefore,
              },
              source: null,
              configurationRevision: active.revision,
              route: plan.route,
              entry: null,
              status: record.status as SessionViewRow["status"],
              generation: record.generation,
              recovery: {
                operationId: recovery.operationId,
                state: recovery.state,
              },
            }),
          }),
        );
      },
    );
    return {
      rows,
      recoveries,
      actions: lifecycleActionViewRowsOf(actionState, rows, recoveries),
    };
  }

  private sessionViewSession(
    binding: SessionViewCapabilityBinding,
    active: ActiveConfiguration | null,
    issuerCapabilities: ReadonlyMap<string, IssuerCapabilityObservation>,
  ): SessionViewCapabilitySession {
    if (!active) return { held: false };
    const records = this.sessions.records();
    const record = records.find(
      (candidate) =>
        candidate.identitySlotKey === binding.target.identitySlotKey,
    );
    const plan = entryPlansOf(
      records,
      this.entryPlanInput(active, issuerCapabilities),
    ).get(binding.target.identitySlotKey);
    if (!record || !plan || !isRowedStatus(record.status))
      return { held: false };
    return {
      held: true,
      instance: sessionInstanceRef(record),
      generation: record.generation,
      status: record.status,
      route: plan.route,
      entry:
        binding.entry === null
          ? null
          : {
              basis: plan.resolution.basis,
              entryProfileName: plan.resolution.entryProfileName,
            },
      configurationRevision: active.revision,
    };
  }

  private async sessionViewWorld(
    binding: SessionViewCapabilityBinding,
    origin: RequestOrigin,
  ): Promise<SessionViewCapabilityWorld> {
    const [active, setting, recoveryState] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
      this.recovery.read(this.now()),
    ]);
    const issuerCapabilities = await this.issuerCapabilities(
      this.sessions.records(),
      active,
    );
    const pending = recoveryState.recoveries.find(
      (item) =>
        item.targetIdentitySlotKey === binding.target.identitySlotKey &&
        item.expiresAt > this.now(),
    );
    const recovery: RecoveryBinding | null = pending
      ? { operationId: pending.operationId, state: pending.state }
      : null;
    return {
      origin,
      automationEnabled:
        !setting.malformed && setting.settings.lifecycleAutomationEnabled,
      session: this.sessionViewSession(binding, active, issuerCapabilities),
      recovery,
    };
  }

  async authorizeSessionViewCommand(
    actionId: string,
    claim: SessionViewCapabilityClaim,
    origin: RequestOrigin,
  ): Promise<
    | { ok: true; binding: SessionViewCapabilityBinding }
    | { ok: false; refusal: SessionViewCapabilityRefusal }
  > {
    const binding = this.viewCapabilities.claim(actionId);
    if (!binding) {
      this.note("SESSION_VIEW_COMMAND_REFUSED", {
        kind: claim.kind,
        code: "unknown-token",
      });
      return { ok: false, refusal: "unknown-token" };
    }
    const refusal = capabilityRefusal(
      binding,
      claim,
      await this.sessionViewWorld(binding, origin),
      this.now(),
    );
    if (refusal !== null)
      this.note("SESSION_VIEW_COMMAND_REFUSED", {
        kind: claim.kind,
        code: refusal,
      });
    return refusal === null ? { ok: true, binding } : { ok: false, refusal };
  }

  private async boundRecovery(
    binding: SessionViewCapabilityBinding,
  ): Promise<PendingRecovery | null> {
    if (binding.recovery === null) return null;
    const [state, active] = await Promise.all([
      this.recovery.read(this.now()),
      this.configuration.getActive(),
    ]);
    const recovery = state.recoveries.find(
      (item) => item.operationId === binding.recovery?.operationId,
    );
    if (!recovery || !active) return null;
    const usable =
      recovery.state === binding.recovery.state &&
      recovery.targetIdentitySlotKey === binding.target.identitySlotKey &&
      recovery.activationEpochBefore === binding.target.activationEpoch &&
      active.graph.profilesByName[recovery.targetProfileName]?.usable === true;
    return usable ? recovery : null;
  }

  async runSessionViewCommand(
    binding: SessionViewCapabilityBinding,
    activeTabId: number | null,
  ): Promise<SessionViewPressResult> {
    const accepted = acceptedLifecycleAction({
      operationId: this.id(),
      kind: binding.kind,
      targetIdentitySlotKey: binding.target.identitySlotKey,
      activationEpoch: binding.target.activationEpoch,
      acceptedAt: this.now(),
    });
    await this.actions.save(accepted, this.now()).catch(() => undefined);
    try {
      const result = await this.pressSessionViewCommand(
        binding,
        activeTabId,
        accepted,
        true,
      );
      if (!result.ok && result.code !== "SIGN_IN_STARTED")
        this.note("SESSION_VIEW_COMMAND_REFUSED", {
          kind: binding.kind,
          code: result.code,
          ...("reason" in result && result.reason
            ? { reason: result.reason }
            : {}),
        });
      return result;
    } catch (error) {
      const reason = error instanceof Error ? error.message : "";
      this.note("SESSION_VIEW_COMMAND_FAILED", {
        kind: binding.kind,
        code: /^[A-Z][A-Z_]{1,63}$/.test(reason) ? reason : "UNEXPECTED",
      });
      throw error;
    }
  }

  private async pressSessionViewCommand(
    binding: SessionViewCapabilityBinding,
    activeTabId: number | null,
    accepted: LifecycleActionRecord,
    mayHold: boolean,
  ): Promise<SessionViewPressResult> {
    const result = await this.carryOutSessionViewCommand(binding, activeTabId);
    if (
      mayHold &&
      isSignInRefusal(result) &&
      (await this.holdForSignIn(
        accepted,
        result.signInFor,
        async () => {
          await this.pressSessionViewCommand(
            binding,
            activeTabId,
            accepted,
            false,
          );
        },
        () =>
          this.actions
            .save(
              settledLifecycleAction(
                accepted,
                { state: "failed", failureCode: "ISSUE_DECLINED" },
                this.now(),
              ),
              this.now(),
            )
            .catch(() => undefined),
      ))
    )
      return { ok: false, code: "SIGN_IN_STARTED" };
    const settlement = lifecycleActionSettlement(
      LIFECYCLE_ACTION_COMPLETION[binding.kind],
      result,
    );
    if (settlement)
      await this.actions
        .save(
          settledLifecycleAction(accepted, settlement, this.now()),
          this.now(),
        )
        .catch(() => undefined);
    return result;
  }

  private async holdForSignIn(
    record: LifecycleActionRecord | null,
    signInFor: string,
    resume: () => Promise<void>,
    dropped: () => Promise<void>,
  ): Promise<boolean> {
    if (!this.browser.awaitSignIn) return false;
    if (record !== null)
      await this.actions
        .save(awaitingSignInLifecycleAction(record, this.now()), this.now())
        .catch(() => undefined);
    const active = await this.configuration.getActive().catch(() => null);
    try {
      return this.browser.awaitSignIn({
        target: pressedTargetOf(
          signInFor,
          active?.graph.profilesByName[signInFor],
        ),
        resume,
        dropped,
      });
    } catch {
      return false;
    }
  }

  private async carryOutSessionViewCommand(
    binding: SessionViewCapabilityBinding,
    activeTabId: number | null,
  ): Promise<LifecycleStartResult> {
    const slot = binding.target.identitySlotKey;
    if (
      binding.kind === "CONFIRM_DIFFERENT_SLOT_RECOVERY" ||
      binding.kind === "SHOW_MANUAL_RECOVERY"
    ) {
      const recovery = await this.boundRecovery(binding);
      if (recovery === null) return { ok: false, code: "TARGET_UNSAFE" };
      if (binding.kind === "SHOW_MANUAL_RECOVERY")
        return this.manualRecoveryFallback(recovery.operationId);
      return (await this.confirmDifferentSlotRecovery(recovery.operationId))
        ? { ok: true, operation: null }
        : { ok: false, code: "RETURN_URL_CHANGED" };
    }
    if (binding.kind === "RETURN_TO_WORKING_ROLE") {
      return activeTabId === null
        ? { ok: false, code: "TARGET_UNSAFE" }
        : this.authorizeRecovery(activeTabId, slot);
    }
    if (binding.kind === "START_SIGN_OUT")
      return this.startSignOut(binding.target);
    const profileName = binding.entry?.entryProfileName ?? null;
    if (profileName === null) return { ok: false, code: "TARGET_UNSAFE" };
    return this.startHardReactivation(profileName, slot);
  }

  async locale(): Promise<Locale> {
    const result = await this.settings.read();
    return resolveUiLocale(result.settings.locale, this.browserLanguage());
  }

  private uniqueTarget(
    profileName: string,
    active: ActiveConfiguration,
    states: ReadonlySet<AwsSessionRecord["status"]>,
    identitySlotKey?: IdentitySlotKey,
  ): AwsSessionRecord | null {
    const matches = this.sessions
      .records()
      .filter(
        (record) =>
          this.resolutionOf(record, active).entryProfileName === profileName &&
          (identitySlotKey === undefined ||
            record.identitySlotKey === identitySlotKey) &&
          states.has(record.status) &&
          roleRecord(record),
      );
    return matches.length === 1 ? matches[0] : null;
  }

  async startSignOut(
    target: SessionInstanceRef,
  ): Promise<LifecycleStartResult> {
    return this.serializeCoordinatorMutation(() =>
      this.startSignOutUnlocked(target),
    );
  }

  private async startSignOutUnlocked(
    wanted: SessionInstanceRef,
  ): Promise<LifecycleStartResult> {
    const [active, setting] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
    ]);
    if (!active || !setting.settings.lifecycleAutomationEnabled)
      return { ok: false, code: "ADAPTER_UNSUPPORTED" };
    const target =
      this.sessions
        .records()
        .find(
          (record) =>
            record.status === "active" &&
            sameSessionInstance(sessionInstanceRef(record), wanted),
        ) ?? null;
    const snapshot = this.sessions.latestSnapshot();
    const rows = snapshot
      ? [
          ...(snapshot.current ? [snapshot.current] : []),
          ...snapshot.otherSessions,
        ]
      : [];
    const visibleMatches = rows.filter(
      (row) =>
        target !== null &&
        row.slotKey === target.identitySlotKey &&
        snapshot !== null &&
        !mergedIdentity(
          {
            identity: target.identity,
            sessionId: target.sessionId,
            observedAt: target.identityObservedAt,
          },
          {
            identity: row.identity,
            sessionId: row.sessionId ?? null,
            observedAt: snapshot.observedAt,
          },
        ).replaced,
    );
    const counted =
      target !== null && !isSingleSessionKey(target.identitySlotKey);
    const unsafe = (reason: string): LifecycleStartResult => ({
      ok: false,
      code: "TARGET_UNSAFE",
      reason,
    });
    if (!target) return unsafe("not-active");
    if (!isRolePrincipal(target.identity.principal))
      return unsafe("not-a-role");
    if (!snapshot) return unsafe("no-listing");
    if (
      snapshot.observedAt > this.now() ||
      this.now() - snapshot.observedAt > FRESH_EVIDENCE_MS
    )
      return unsafe("listing-stale");
    if (visibleMatches.length !== 1) return unsafe("not-visible");
    if (counted && snapshot.awsReportedSessionCount === null)
      return unsafe("count-unknown");
    let operation = createLifecycleOperation({
      operationId: this.id(),
      kind: "sign_out",
      configurationRevision: active.revision,
      targetIdentitySlotKey: target.identitySlotKey,
      generationBefore: target.generation,
      activationEpochBefore: target.activationEpoch,
      requestedAt: this.now(),
    });
    operation = {
      ...operation,
      evidence: {
        ...operation.evidence,
        snapshotObservedAt: snapshot.observedAt,
        awsReportedCountBefore: snapshot.awsReportedSessionCount,
        targetPresentBefore: true,
      },
    };
    await this.lifecycle.save(operation, this.now());
    const current = await this.configuration.getActive();
    if (!current || current.revision !== operation.configurationRevision) {
      operation = advanceLifecycleOperation(operation, "manual_fallback", {
        failureCode: "CONFIGURATION_CHANGED",
      });
      await this.lifecycle.save(operation, this.now());
      return { ok: true, operation };
    }
    const quietly =
      setting.settings.consoleEnhancements.quietSignOut &&
      this.browser.signOutQuietly;
    const dialog = await Promise.resolve(
      quietly
        ? this.browser.signOutQuietly?.(target, operation.operationId)
        : this.browser.openSignOutDialog(target, operation.operationId),
    ).catch(() => null);
    if (!dialog) {
      operation = advanceLifecycleOperation(operation, "manual_fallback", {
        failureCode: "NATIVE_CONTROL_UNAVAILABLE",
      });
      await this.lifecycle.save(operation, this.now());
      return { ok: true, operation };
    }
    operation = advanceLifecycleOperation(operation, "native_control_opened", {
      ...(dialog.tabId >= 0 ? { nativeTabId: dialog.tabId } : {}),
    });
    await this.lifecycle.save(operation, this.now());
    operation = advanceLifecycleOperation(operation, "awaiting_user_action", {
      evidence: {
        ...operation.evidence,
        dialogTargetVerifiedAt: dialog.verifiedAt,
      },
    });
    await this.lifecycle.save(operation, this.now());
    if (dialog.tabId < 0)
      operation = await this.settleQuietSignOut(operation, target);
    return { ok: true, operation };
  }

  private async settleQuietSignOut(
    operation: PendingLifecycleOperation,
    target: AwsSessionRecord,
  ): Promise<PendingLifecycleOperation> {
    const snapshot = await this.browser
      .observeFreshSessionSnapshot(target.identitySlotKey)
      .catch(() => null);
    if (!snapshot?.enumerated) return operation;
    const listed = [snapshot.current, ...snapshot.otherSessions].some(
      (row) => row?.slotKey === target.identitySlotKey,
    );
    return this.sessions.serialize(async () => {
      if (listed) {
        const failed = advanceLifecycleOperation(operation, "manual_fallback", {
          failureCode: "AWS_STATE_UNCONFIRMED",
        });
        await this.lifecycle.save(failed, this.now());
        return failed;
      }
      return (await this.confirmSignOutFrom(operation, snapshot)) ?? operation;
    });
  }

  async observeSnapshot(
    snapshot: AwsSessionSnapshot,
    evidenceTabId?: number,
  ): Promise<void> {
    return this.serializeCoordinatorMutation(() =>
      this.observeSnapshotUnlocked(snapshot, evidenceTabId),
    );
  }

  private async observeSnapshotUnlocked(
    snapshot: AwsSessionSnapshot,
    evidenceTabId?: number,
  ): Promise<void> {
    await this.sessions.serialize(async () => {
      const operations = await this.lifecycle.read(this.now());
      for (let operation of operations) {
        if (
          operation.kind === "multi_session_enable" &&
          operation.state === "awaiting_user_action" &&
          operation.nativeTabId === evidenceTabId &&
          operation.evidence.nativeControlVerifiedAt !== null &&
          snapshot.observedAt > operation.evidence.nativeControlVerifiedAt &&
          snapshot.multiSessionState === "enabled" &&
          snapshot.current !== null
        ) {
          operation = advanceLifecycleOperation(
            operation,
            "aws_state_observed",
            {
              evidence: {
                ...operation.evidence,
                snapshotObservedAt: snapshot.observedAt,
              },
            },
          );
          await this.lifecycle.save(operation, this.now());
          operation = advanceLifecycleOperation(operation, "confirmed");
          await this.lifecycle.save(operation, this.now());
          continue;
        }
        await this.confirmSignOutFrom(operation, snapshot);
      }
    });
  }

  async settleStrandedQuietSignOuts(): Promise<void> {
    return this.serializeCoordinatorMutation(async () => {
      const stranded = (await this.lifecycle.read(this.now())).filter(
        (operation) =>
          operation.kind === "sign_out" &&
          operation.state === "awaiting_user_action" &&
          operation.nativeTabId === null &&
          operation.targetIdentitySlotKey !== null &&
          !isSingleSessionKey(operation.targetIdentitySlotKey),
      );
      if (stranded.length === 0) return;
      const snapshot = await this.browser
        .observeFreshSessionSnapshot(
          stranded[0].targetIdentitySlotKey as IdentitySlotKey,
        )
        .catch(() => null);
      if (snapshot) await this.observeSnapshotUnlocked(snapshot);
    });
  }

  private async confirmSignOutFrom(
    operation: PendingLifecycleOperation,
    snapshot: AwsSessionSnapshot,
  ): Promise<PendingLifecycleOperation | null> {
    const single =
      operation.targetIdentitySlotKey !== null &&
      isSingleSessionKey(operation.targetIdentitySlotKey);
    if (
      operation.kind !== "sign_out" ||
      operation.state !== "awaiting_user_action" ||
      !operation.targetIdentitySlotKey ||
      (!single && operation.evidence.awsReportedCountBefore === null) ||
      operation.evidence.dialogTargetVerifiedAt === null ||
      snapshot.observedAt > this.now() ||
      this.now() - snapshot.observedAt > FRESH_EVIDENCE_MS ||
      (operation.nativeTabId === null
        ? snapshot.observedAt < operation.evidence.dialogTargetVerifiedAt
        : snapshot.observedAt <= operation.evidence.dialogTargetVerifiedAt)
    )
      return null;
    const keys = new Set(
      [snapshot.current, ...snapshot.otherSessions].flatMap((row) =>
        row ? [row.slotKey] : [],
      ),
    );
    const gone = single
      ? operation.generationBefore !== null &&
        this.sessions
          .records()
          .some(
            (record) =>
              record.identitySlotKey === operation.targetIdentitySlotKey &&
              record.generation > (operation.generationBefore as number),
          )
      : !keys.has(operation.targetIdentitySlotKey) &&
        snapshot.awsReportedSessionCount !== null &&
        snapshot.awsReportedSessionCount <
          (operation.evidence.awsReportedCountBefore as number);
    if (!gone) return null;
    const targetIdentitySlotKey = operation.targetIdentitySlotKey;
    let observed = advanceLifecycleOperation(operation, "aws_state_observed", {
      evidence: {
        ...operation.evidence,
        snapshotObservedAt: snapshot.observedAt,
        awsReportedCountAfter: snapshot.awsReportedSessionCount,
        targetPresentAfter: false,
      },
    });
    await this.lifecycle.save(observed, this.now());
    if (!single) {
      const held = this.sessions
        .records()
        .find((record) => record.identitySlotKey === targetIdentitySlotKey);
      if (held && held.status !== "inactive")
        this.sessions.confirmDeactivate(
          targetIdentitySlotKey,
          snapshot.observedAt,
        );
    }
    observed = advanceLifecycleOperation(observed, "confirmed");
    await this.lifecycle.save(observed, this.now());
    return observed;
  }

  async startHardReactivation(
    profileName: string,
    identitySlotKey?: IdentitySlotKey,
  ): Promise<LifecycleStartResult> {
    return this.serializeCoordinatorMutation(() =>
      this.startHardReactivationUnlocked(profileName, identitySlotKey),
    );
  }

  private async startHardReactivationUnlocked(
    profileName: string,
    identitySlotKey?: IdentitySlotKey,
  ): Promise<LifecycleStartResult> {
    const [active, setting] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
    ]);
    if (!active || !setting.settings.lifecycleAutomationEnabled)
      return { ok: false, code: "ADAPTER_UNSUPPORTED" };
    const target = this.uniqueTarget(
      profileName,
      active,
      new Set(["inactive"]),
      identitySlotKey,
    );
    const profile = active.graph.profilesByName[profileName];
    if (!target || !profile?.usable)
      return { ok: false, code: "TARGET_UNSAFE" };
    const sourceName = profile.sourceProfileName;
    if (!sourceName || !profile.sourceIdentityMatcher)
      return { ok: false, code: "SOURCE_UNAVAILABLE" };
    const sources = this.postableSourcesFor(sourceName, active);
    if (sources.length !== 1)
      return {
        ok: false,
        code: sources.length > 1 ? "SOURCE_AMBIGUOUS" : "SOURCE_UNAVAILABLE",
      };
    const sourceProfile = active.graph.profilesByName[sourceName];
    if (!sourceProfile) return { ok: false, code: "SOURCE_UNAVAILABLE" };
    let operation = createLifecycleOperation({
      operationId: this.id(),
      kind: "hard_renewal",
      configurationRevision: active.revision,
      targetProfileName: profileName,
      targetIdentitySlotKey: target.identitySlotKey,
      generationBefore: target.generation,
      activationEpochBefore: target.activationEpoch,
      requestedAt: this.now(),
    });
    await this.lifecycle.save(operation, this.now());
    const freshSnapshot = await this.browser.observeFreshSessionSnapshot(
      target.identitySlotKey,
    );
    const [current, currentSetting] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
    ]);
    const checkedAt = this.now();
    const visibleSources = freshSnapshot
      ? [freshSnapshot.current, ...freshSnapshot.otherSessions].filter(
          (row) =>
            row?.slotKey === sources[0].identitySlotKey &&
            identityMatchesProfile(sourceProfile, row.identity),
        )
      : [];
    if (
      !current ||
      current.revision !== active.revision ||
      currentSetting.malformed ||
      !currentSetting.settings.lifecycleAutomationEnabled ||
      !freshSnapshot ||
      freshSnapshot.observedAt > checkedAt ||
      checkedAt - freshSnapshot.observedAt > RECOVERY_SUBMIT_EVIDENCE_MS ||
      freshSnapshot.awsReportedSessionCount === null ||
      freshSnapshot.awsReportedSessionCount >= 5 ||
      visibleSources.length !== 1
    ) {
      operation = advanceLifecycleOperation(operation, "manual_fallback", {
        failureCode: "SOURCE_UNAVAILABLE",
      });
      await this.lifecycle.save(operation, checkedAt);
      return { ok: true, operation };
    }
    const tabId = await this.browser
      .openOfficialRoleLink(
        buildOfficialSwitchRoleUrl(profile.accountRef, profile.roleName),
        true,
      )
      .catch(() => null);
    if (tabId === null) {
      operation = advanceLifecycleOperation(operation, "manual_fallback", {
        failureCode: "ADAPTER_UNSUPPORTED",
      });
      await this.lifecycle.save(operation, this.now());
      return { ok: true, operation };
    }
    operation = advanceLifecycleOperation(operation, "native_control_opened", {
      nativeTabId: tabId,
    });
    await this.lifecycle.save(operation, this.now());
    return { ok: true, operation };
  }

  async prepareManualReentryTab(tabId: number): Promise<boolean> {
    return this.serializeCoordinatorMutation(() =>
      this.prepareManualReentryTabUnlocked(tabId),
    );
  }

  private async prepareManualReentryTabUnlocked(
    tabId: number,
  ): Promise<boolean> {
    const [initialActive, initialSetting] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
    ]);
    if (
      !initialActive ||
      initialSetting.malformed ||
      !initialSetting.settings.lifecycleAutomationEnabled
    )
      return false;
    const candidates = (await this.lifecycle.read(this.now())).filter(
      (operation) =>
        operation.nativeTabId === tabId &&
        operation.state === "native_control_opened" &&
        operation.kind === "hard_renewal" &&
        operation.configurationRevision === initialActive.revision &&
        operation.targetProfileName &&
        operation.targetIdentitySlotKey,
    );
    if (candidates.length !== 1) return false;
    let operation = candidates[0];
    const fail = async (code: LifecycleFailureCode): Promise<false> => {
      operation = advanceLifecycleOperation(operation, "manual_fallback", {
        failureCode: code,
      });
      await this.lifecycle.save(operation, this.now());
      return false;
    };
    const profile =
      initialActive.graph.profilesByName[operation.targetProfileName as string];
    const bound = lifecycleTargetBinding(operation);
    const target = this.sessions
      .records()
      .find(
        (record) =>
          bound !== null &&
          sessionBindingMismatch(bound, sessionBindingOf(record)) === null &&
          (operation.kind === "hard_renewal"
            ? record.status === "inactive"
            : record.status === "active" || record.status === "expired"),
      );
    const sourceName = profile?.sourceProfileName;
    const sourceProfile = sourceName
      ? initialActive.graph.profilesByName[sourceName]
      : null;
    const sources = this.postableSourcesFor(sourceName ?? null, initialActive);
    if (
      !profile?.usable ||
      !target ||
      !sourceName ||
      !sourceProfile ||
      sources.length !== 1
    )
      return fail("SOURCE_UNAVAILABLE");
    const freshSnapshot = await this.browser.observeFreshSessionSnapshot(
      target.identitySlotKey,
    );
    const [active, setting, formUrl] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
      this.browser.tabUrl(tabId),
    ]);
    const checkedAt = this.now();
    const visibleSources = freshSnapshot
      ? [freshSnapshot.current, ...freshSnapshot.otherSessions].filter(
          (row) =>
            row?.slotKey === sources[0].identitySlotKey &&
            identityMatchesProfile(sourceProfile, row.identity),
        )
      : [];
    let parsedForm: URL | null = null;
    try {
      parsedForm =
        formUrl && isSupportedSwitchRoleUrl(formUrl) ? new URL(formUrl) : null;
    } catch {
      parsedForm = null;
    }
    if (
      !active ||
      active.revision !== initialActive.revision ||
      setting.malformed ||
      !setting.settings.lifecycleAutomationEnabled ||
      !freshSnapshot ||
      freshSnapshot.observedAt > checkedAt ||
      checkedAt - freshSnapshot.observedAt > RECOVERY_SUBMIT_EVIDENCE_MS ||
      visibleSources.length !== 1 ||
      !parsedForm ||
      parsedForm.searchParams.get("account") !== profile.accountRef ||
      parsedForm.searchParams.get("roleName") !== profile.roleName
    )
      return fail(
        !active || active.revision !== initialActive.revision
          ? "CONFIGURATION_CHANGED"
          : "SOURCE_UNAVAILABLE",
      );
    const prepared = await this.browser.prepareManualReentry(tabId, {
      operationId: operation.operationId,
      sourceProfileName: sourceName,
      sourceIdentitySlotKey: sources[0].identitySlotKey,
      sourceAccountRef: sourceProfile.accountRef,
      sourceRoleName: sourceProfile.roleName,
      accountRef: profile.accountRef,
      roleName: profile.roleName,
      displayName: profile.displayName,
      color: profile.color,
      locale: resolveUiLocale(setting.settings.locale, this.browserLanguage()),
    });
    if (!prepared) {
      operation = advanceLifecycleOperation(operation, "manual_fallback", {
        failureCode: "ADAPTER_UNSUPPORTED",
      });
      await this.lifecycle.save(operation, this.now());
      return false;
    }
    operation = advanceLifecycleOperation(operation, "awaiting_user_action");
    await this.lifecycle.save(operation, this.now());
    return true;
  }

  async recordManualSubmitEvidence(
    tabId: number,
    input: {
      transitionId: string;
      valid: boolean;
      sourceIdentitySlotKey: string | null;
    },
  ): Promise<boolean> {
    return this.serializeCoordinatorMutation(() =>
      this.recordManualSubmitEvidenceUnlocked(tabId, input),
    );
  }

  private async recordManualSubmitEvidenceUnlocked(
    tabId: number,
    input: {
      transitionId: string;
      valid: boolean;
      sourceIdentitySlotKey: string | null;
    },
  ): Promise<boolean> {
    if (!input.valid || !input.sourceIdentitySlotKey) return false;
    const [active, setting] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
    ]);
    if (
      !active ||
      setting.malformed ||
      !setting.settings.lifecycleAutomationEnabled
    )
      return false;
    const candidates = (await this.lifecycle.read(this.now())).filter(
      (operation) =>
        operation.operationId === input.transitionId &&
        operation.nativeTabId === tabId &&
        operation.state === "awaiting_user_action" &&
        operation.kind === "hard_renewal" &&
        operation.evidence.formVerifiedAt === null &&
        operation.configurationRevision === active.revision,
    );
    if (candidates.length !== 1) return false;
    const operation = candidates[0];
    const profile =
      active.graph.profilesByName[operation.targetProfileName ?? ""];
    const sourceProfile = profile?.sourceProfileName
      ? active.graph.profilesByName[profile.sourceProfileName]
      : null;
    const sources = this.postableSourcesFor(
      profile?.sourceProfileName ?? null,
      active,
    ).filter(
      (record) =>
        record.identitySlotKey === input.sourceIdentitySlotKey &&
        sourceProfile &&
        identityMatchesProfile(sourceProfile, record.identity),
    );
    if (sources.length !== 1) return false;
    await this.lifecycle.save(
      {
        ...operation,
        evidence: {
          ...operation.evidence,
          formVerifiedAt: this.now(),
        },
      },
      this.now(),
    );
    return true;
  }

  async observeExpired(
    tabId: number,
    url: string,
    observedAt: number,
    cause: "expired" | "signed-out" = "expired",
  ): Promise<PendingRecovery | null> {
    return this.serializeCoordinatorMutation(() =>
      this.observeExpiredUnlocked(tabId, url, observedAt, cause),
    );
  }

  private async observeExpiredUnlocked(
    tabId: number,
    url: string,
    observedAt: number,
    cause: "expired" | "signed-out",
  ): Promise<PendingRecovery | null> {
    const key = extractIdentitySlotKey(url);
    if (!key) return null;
    const target = this.sessions
      .records()
      .find(
        (record) =>
          record.identitySlotKey === key &&
          record.tabIds.includes(tabId) &&
          identifiedProfileName(record) !== null,
      );
    if (!target || !identifiedProfileName(target)) return null;
    if (
      cause === "signed-out" &&
      !(target.expiresAt !== null && target.expiresAt <= observedAt)
    )
      return null;
    if (this.refilledAfter(key, endOf(target, observedAt))) return null;
    const urls = await this.browser.captureTabUrls(target.tabIds);
    if (urls.get(tabId) !== url) return null;
    await this.sessions.serialize(() => {
      this.sessions.markExpired(key, observedAt);
    });
    return this.recordLapse(key, target, urls, { tabId, url }, observedAt);
  }

  async noteLapsed(
    records: ReadonlyArray<AwsSessionRecord>,
    observedAt: number,
  ): Promise<void> {
    for (const record of records) {
      if (!identifiedProfileName(record)) {
        await this.noteUnoffered(record.identitySlotKey, record, "unnamed", {
          confidence: record.matchConfidence,
        });
        continue;
      }
      if (record.tabIds.length === 0) {
        await this.noteUnoffered(record.identitySlotKey, record, "no-tab");
        continue;
      }
      const urls = await this.browser.captureTabUrls(record.tabIds);
      const waiting = [...urls].find(
        ([, url]) => extractIdentitySlotKey(url) === record.identitySlotKey,
      );
      if (!waiting) {
        await this.noteUnoffered(
          record.identitySlotKey,
          record,
          "page-elsewhere",
          {
            tabs: record.tabIds.length,
          },
        );
        continue;
      }
      if (await this.firstInIncarnation("SESSION_LAPSED", record))
        this.note("SESSION_LAPSED", {
          profile: identifiedProfileName(record) as string,
          tabs: record.tabIds.length,
          late: lateSeconds(record.expiresAt, observedAt),
        });
      await this.serializeCoordinatorMutation(() =>
        this.recordLapse(
          record.identitySlotKey,
          record,
          urls,
          { tabId: waiting[0], url: waiting[1] },
          observedAt,
        ),
      );
    }
  }

  async noteEndedUnlapsed(
    records: ReadonlyArray<AwsSessionRecord>,
    observedAt: number,
  ): Promise<void> {
    try {
      for (const record of records) {
        const profile = identifiedProfileName(record);
        if (
          record.status !== "ended" ||
          profile === null ||
          record.tabIds.length === 0 ||
          lapsedByOwnExpiry(record, observedAt)
        )
          continue;
        if (!(await this.firstInIncarnation("SESSION_ENDED_UNLAPSED", record)))
          continue;
        this.note("SESSION_ENDED_UNLAPSED", {
          slot:
            differentiatorOf(record.identitySlotKey) ?? record.identitySlotKey,
          profile,
          source: record.expirationSource,
          expiresIn:
            record.expiresAt === null
              ? "none"
              : Math.floor((record.expiresAt - observedAt) / 60_000),
        });
      }
    } catch {
      return;
    }
  }

  private async recordLapse(
    key: IdentitySlotKey,
    target: AwsSessionRecord,
    urls: ReadonlyMap<number, string>,
    initiating: { tabId: number; url: string },
    observedAt: number,
  ): Promise<PendingRecovery | null> {
    if (!identifiedProfileName(target)) return null;
    if (this.refilledAfter(key, endOf(target, observedAt))) {
      await this.noteUnoffered(key, target, "refilled");
      return null;
    }
    let recovery = await this.recovery.mutate((state) => {
      const existing = state.recoveries.find(
        (item) => item.targetIdentitySlotKey === key,
      );
      const expiresAt = existing?.expiresAt ?? observedAt + RECOVERY_TTL_MS;
      for (const associatedTabId of target.tabIds) {
        const capturedUrl = urls.get(associatedTabId);
        if (!capturedUrl || extractIdentitySlotKey(capturedUrl) !== key)
          continue;
        const previous = state.tabs.find(
          (item) => item.tabId === associatedTabId,
        );
        const next = this.tabRecoveryStateOf(
          associatedTabId,
          key,
          capturedUrl,
          observedAt,
          target.activationEpoch,
          expiresAt,
          previous,
        );
        const index = state.tabs.findIndex(
          (item) => item.tabId === associatedTabId,
        );
        if (index < 0) state.tabs.push(next);
        else state.tabs[index] = next;
      }
      if (existing) return structuredClone(existing);
      const created = createRecovery({
        operationId: this.id(),
        tabId: initiating.tabId,
        targetProfileName: identifiedProfileName(target) as string,
        targetIdentitySlotKey: key,
        generationBefore: target.generation,
        activationEpochBefore: target.activationEpoch,
        returnUrl: initiating.url,
        capturedAt: observedAt,
      });
      state.recoveries.push(created);
      return structuredClone(created);
    }, observedAt);

    const active = await this.configuration.getActive();
    const profile = active?.graph.profilesByName[recovery.targetProfileName];
    const sourceName = profile?.sourceProfileName ?? null;
    const sources = active
      ? this.postableSourcesFor(sourceName ?? null, active)
      : [];
    if (active && profile?.usable && sourceName && sources.length === 1)
      recovery = await this.recovery.mutate((state) => {
        const index = state.recoveries.findIndex(
          (item) => item.operationId === recovery.operationId,
        );
        if (index < 0) return recovery;
        state.recoveries[index] = {
          ...state.recoveries[index],
          sourceProfileName: sourceName,
          sourceIdentitySlotKey: sources[0].identitySlotKey,
          configurationRevision: active.revision,
        };
        return structuredClone(state.recoveries[index]);
      }, observedAt);
    const setting = await this.settings.read();
    if (!active) {
      await this.noteUnoffered(key, target, "no-configuration");
      return recovery;
    }
    if (!setting.settings.lifecycleAutomationEnabled) {
      await this.noteUnoffered(key, target, "automation-off");
      return recovery;
    }
    if (recovery.state !== "detected") {
      await this.noteUnoffered(key, target, "not-detected", {
        state: recovery.state,
      });
      return recovery;
    }
    if (recovery.consumedAt !== null) {
      await this.noteUnoffered(key, target, "consumed");
      return recovery;
    }
    const route = await this.pressRoute(recovery, active);
    if (route.kind === "refused") {
      await this.noteUnoffered(key, target, "refused", { code: route.code });
      if (
        route.code === "SOURCE_UNAVAILABLE" &&
        profile?.usable &&
        sourceName !== null &&
        sources.length === 0
      ) {
        await this.browser
          .announceSourceLapsed?.(key, sourceName, await this.locale())
          .catch(() => undefined);
        if (
          setting.settings.consoleEnhancements.resumePrompt &&
          this.browser.announceSourceLapsed &&
          (await this.firstInIncarnation(
            "SESSION_SOURCE_REOPEN_ADVISED",
            target,
          ))
        ) {
          this.note("SESSION_SOURCE_REOPEN_ADVISED", {
            slot: differentiatorOf(key) ?? key,
            profile: recovery.targetProfileName,
            source: sourceName,
          });
        }
      }
      return recovery;
    }
    await this.browser
      .offerResume?.(key, recovery.targetProfileName, await this.locale())
      .catch(() => undefined);
    if (!setting.settings.consoleEnhancements.resumePrompt)
      await this.noteUnoffered(key, target, "prompt-off");
    else if (
      this.browser.offerResume &&
      (await this.firstInIncarnation("SESSION_RESUME_OFFERED", target))
    )
      this.note("SESSION_RESUME_OFFERED", {
        slot: differentiatorOf(key) ?? key,
        profile: recovery.targetProfileName,
      });
    return recovery;
  }

  async authorizeRecovery(
    tabId: number,
    identitySlotKey?: IdentitySlotKey,
  ): Promise<LifecycleStartResult> {
    return this.serializeCoordinatorMutation(() =>
      this.authorizeRecoveryUnlocked(tabId, identitySlotKey, false),
    );
  }

  async resumeFromConsolePress(
    tabId: number,
    identitySlotKey: IdentitySlotKey,
  ): Promise<ConsoleResumePressResult> {
    const pressedAt = this.now();
    const pending = await this.pendingPressTarget(identitySlotKey);
    const expiredRecord = this.sessions
      .records()
      .find(
        (record) =>
          record.identitySlotKey === identitySlotKey &&
          record.status === "expired",
      );
    this.note("CONSOLE_RESUME_PRESSED", {
      slot: differentiatorOf(identitySlotKey) ?? identitySlotKey,
      tabId,
    });
    const accepted =
      pending === null
        ? null
        : acceptedLifecycleAction({
            operationId: this.id(),
            kind: "RETURN_TO_WORKING_ROLE",
            targetIdentitySlotKey: identitySlotKey,
            activationEpoch: pending.activationEpochBefore,
            acceptedAt: this.now(),
          });
    if (accepted)
      await this.actions.save(accepted, this.now()).catch(() => undefined);
    return this.answerConsolePress(
      { tabId, identitySlotKey, pressedAt, pending, expiredRecord, accepted },
      true,
    );
  }

  private async answerConsolePress(
    press: ConsolePress,
    mayHold: boolean,
  ): Promise<ConsoleResumePressResult> {
    const {
      tabId,
      identitySlotKey,
      pressedAt,
      pending,
      expiredRecord,
      accepted,
    } = press;
    await this.refreshPressedTabUrl(tabId);
    const expiredEpoch =
      pending?.activationEpochBefore ?? expiredRecord?.activationEpoch ?? null;
    const resume = async (signInFor: string): Promise<void> => {
      const answer = await this.answerConsolePress(press, false);
      const locale = await this.locale();
      if (answer.state === "resumed")
        await this.browser
          .announceResumed?.(identitySlotKey, locale)
          .catch(() => undefined);
      else if (answer.state === "failed")
        await this.browser
          .offerResume?.(identitySlotKey, signInFor, locale)
          .catch(() => undefined);
    };
    const dropped = async (signInFor: string): Promise<void> => {
      if (accepted)
        await this.actions
          .save(
            settledLifecycleAction(
              accepted,
              { state: "failed", failureCode: "ISSUE_DECLINED" },
              this.now(),
            ),
            this.now(),
          )
          .catch(() => undefined);
      await this.browser
        .offerResume?.(identitySlotKey, signInFor, await this.locale())
        .catch(() => undefined);
    };
    const hold = async (signInFor: string): Promise<boolean> => {
      if (
        !mayHold ||
        !(await this.holdForSignIn(
          accepted,
          signInFor,
          () => resume(signInFor),
          () => dropped(signInFor),
        ))
      )
        return false;
      this.note("CONSOLE_RESUME_AWAITING_SIGN_IN", {
        slot: differentiatorOf(identitySlotKey) ?? identitySlotKey,
      });
      return true;
    };
    if (pending === null && expiredRecord) {
      const reissued = await this.reissueFromPress(
        tabId,
        identitySlotKey,
        pressedAt,
        hold,
      );
      if (reissued) return reissued;
    }
    const lapsedEpoch =
      pending?.activationEpochBefore ??
      (expiredRecord ? null : await this.resumedLapseOf(identitySlotKey));
    const refilledSincePending =
      lapsedEpoch !== null &&
      this.sessions
        .records()
        .some(
          (record) =>
            record.identitySlotKey === identitySlotKey &&
            record.status === "active" &&
            record.expiresAt !== null &&
            record.expiresAt > pressedAt &&
            record.activationEpoch > lapsedEpoch,
        );
    if (pending !== null && refilledSincePending)
      await this.recovery.mutate((state) => {
        const item = state.recoveries.find(
          (candidate) =>
            candidate.operationId === pending.operationId &&
            candidate.state === "detected" &&
            candidate.consumedAt === null,
        );
        if (item) item.state = "completed";
      }, this.now());
    const refusedOrDone: LifecycleStartResult = refilledSincePending
      ? { ok: true, operation: null }
      : await this.serializeCoordinatorMutation(() =>
          this.authorizeRecoveryUnlocked(tabId, identitySlotKey, true),
        );
    if (isSignInRefusal(refusedOrDone) && (await hold(refusedOrDone.signInFor)))
      return { state: "awaiting-sign-in" };
    const declined =
      !refusedOrDone.ok || refusedOrDone.operation?.state === "manual_fallback";
    const refilled = this.reissuedAt.get(identitySlotKey);
    const sameSlot =
      refilledSincePending ||
      (declined &&
        this.sessions
          .records()
          .some(
            (record) =>
              record.identitySlotKey === identitySlotKey &&
              record.status === "active" &&
              (expiredEpoch !== null
                ? record.activationEpoch > expiredEpoch
                : refilled !== undefined &&
                  record.expiresAt !== null &&
                  record.expiresAt > pressedAt),
          ));
    const landed =
      !declined || sameSlot
        ? undefined
        : await this.landedElsewhereSince(
            identitySlotKey,
            pending?.targetProfileName ?? null,
            expiredRecord,
            pressedAt,
          );
    const back = sameSlot || landed !== undefined;
    const backIn = landed?.identitySlotKey ?? identitySlotKey;
    if (back && (declined || refilledSincePending))
      this.note("CONSOLE_RESUME_ALREADY_BACK", {
        slot: differentiatorOf(backIn) ?? backIn,
        code: refusedOrDone.ok
          ? (refusedOrDone.operation?.failureCode ?? "REFILLED")
          : refusedOrDone.code,
      });
    const result: LifecycleStartResult = back
      ? { ok: true, operation: null }
      : refusedOrDone;
    const settlement = lifecycleActionSettlement(
      LIFECYCLE_ACTION_COMPLETION.RETURN_TO_WORKING_ROLE,
      result,
    );
    if (accepted && settlement)
      await this.actions
        .save(
          settledLifecycleAction(accepted, settlement, this.now()),
          this.now(),
        )
        .catch(() => undefined);
    if (settlement === null || settlement.state === "handed-off")
      return { state: "under-way" };
    if (settlement.state === "completed") return { state: "resumed" };
    this.note("CONSOLE_RESUME_REFUSED", {
      slot: differentiatorOf(identitySlotKey) ?? identitySlotKey,
      code: settlement.failureCode,
    });
    return {
      state: "failed",
      retryable: (await this.pendingPressTarget(identitySlotKey)) !== null,
    };
  }

  private async refreshPressedTabUrl(tabId: number): Promise<void> {
    const captured = await this.browser.captureTabUrls([tabId]);
    const url = captured.get(tabId);
    if (!url) return;
    const key = extractIdentitySlotKey(url);
    await this.recovery.mutate((state) => {
      const tab = state.tabs.find((item) => item.tabId === tabId);
      if (!tab || key !== tab.identitySlotKey) return;
      tab.capturedUrl = url;
    }, this.now());
  }

  private tabRecoveryStateOf(
    tabId: number,
    identitySlotKey: IdentitySlotKey,
    capturedUrl: string,
    observedAt: number,
    expiredAtActivationEpoch: number,
    expiresAt: number,
    previous?: TabRecoveryState,
    restorePending = previous?.restorePending ?? false,
  ): TabRecoveryState {
    return {
      schemaVersion: TAB_RECOVERY_SCHEMA_VERSION,
      tabId,
      identitySlotKey,
      capturedUrl,
      capturedAt: previous?.capturedAt ?? observedAt,
      expiresAt,
      expiredAtActivationEpoch,
      restorePending,
      lastReloadedActivationEpoch:
        previous?.lastReloadedActivationEpoch ?? null,
      lastReloadedAt: previous?.lastReloadedAt ?? null,
      lastExpiredObservationAt: observedAt,
    };
  }

  private async reissueFromPress(
    tabId: number,
    identitySlotKey: IdentitySlotKey,
    pressedAt: number,
    hold: (signInFor: string) => Promise<boolean>,
  ): Promise<ConsoleResumePressResult | null> {
    const slot = differentiatorOf(identitySlotKey) ?? identitySlotKey;
    const outcome = await this.serializeCoordinatorMutation(async () => {
      const target = this.sessions
        .records()
        .find(
          (record) =>
            record.identitySlotKey === identitySlotKey &&
            record.status === "expired",
        );
      if (this.refilledAfter(identitySlotKey, endOf(target, pressedAt)))
        return { kind: "refilled" as const };
      if (!target) return null;
      const active = await this.configuration.getActive();
      const profileName = this.pressedProfileNameOf(target, active);
      if (profileName === null) return null;
      if (this.liveElsewhere(identitySlotKey, profileName, active, null))
        return { kind: "elsewhere" as const, profileName };
      if (
        transitionEvidenceOf(target).method !== "issue" &&
        !(await this.issuable(profileName))
      )
        return null;
      const captured = await this.browser.captureTabUrls([tabId]);
      await this.recovery.mutate((state) => {
        if (state.tabs.some((item) => item.tabId === tabId)) return;
        const capturedUrl = captured.get(tabId);
        if (
          !capturedUrl ||
          extractIdentitySlotKey(capturedUrl) !== identitySlotKey
        )
          return;
        state.tabs.push(
          this.tabRecoveryStateOf(
            tabId,
            identitySlotKey,
            capturedUrl,
            pressedAt,
            target.activationEpoch,
            pressedAt + RECOVERY_TTL_MS,
            undefined,
            true,
          ),
        );
      }, pressedAt);
      return {
        kind: "issued" as const,
        profileName,
        activationEpoch: target.activationEpoch,
        result: await this.reissueInPlace(
          profileName,
          identitySlotKey,
          tabId,
          true,
        ),
      };
    });
    if (outcome === null) return null;
    if (outcome.kind === "refilled") {
      this.note("CONSOLE_RESUME_ALREADY_BACK", { slot });
      return { state: "resumed" };
    }
    if (outcome.kind === "elsewhere") {
      this.note("CONSOLE_RESUME_ALREADY_BACK", {
        slot,
        profile: outcome.profileName,
      });
      return { state: "resumed" };
    }
    if (outcome.result.ok) {
      this.note("CONSOLE_RESUME_REISSUED", {
        slot,
        profile: outcome.profileName,
      });
      return { state: "resumed" };
    }
    if (isSignInRequired(outcome.result) && (await hold(outcome.profileName)))
      return { state: "awaiting-sign-in" };
    await this.actions
      .save(
        settledLifecycleAction(
          acceptedLifecycleAction({
            operationId: this.id(),
            kind: "RETURN_TO_WORKING_ROLE",
            targetIdentitySlotKey: identitySlotKey,
            activationEpoch: outcome.activationEpoch,
            acceptedAt: pressedAt,
          }),
          { state: "failed", failureCode: issueDeclineCode(outcome.result) },
          this.now(),
        ),
        this.now(),
      )
      .catch(() => undefined);
    this.note("CONSOLE_RESUME_REFUSED", {
      slot,
      code: outcome.result.because ?? outcome.result.code,
    });
    return { state: "failed", retryable: true };
  }

  private async landedElsewhereSince(
    identitySlotKey: IdentitySlotKey,
    recoveryProfileName: string | null,
    expiredRecord: AwsSessionRecord | undefined,
    since: number,
  ): Promise<AwsSessionRecord | undefined> {
    const active = await this.configuration.getActive();
    const profileName =
      recoveryProfileName ??
      (expiredRecord ? this.pressedProfileNameOf(expiredRecord, active) : null);
    return profileName === null
      ? undefined
      : this.liveElsewhere(identitySlotKey, profileName, active, since);
  }

  private pressedProfileNameOf(
    target: AwsSessionRecord,
    active: ActiveConfiguration | null,
  ): string | null {
    const resolution = active ? this.resolutionOf(target, active) : null;
    return (
      identifiedProfileName(target) ??
      (resolution?.basis === "unique-identity-match"
        ? resolution.entryProfileName
        : null)
    );
  }

  private liveElsewhere(
    identitySlotKey: IdentitySlotKey,
    profileName: string,
    active: ActiveConfiguration | null,
    since: number | null,
  ): AwsSessionRecord | undefined {
    const profile = active?.graph.profilesByName[profileName];
    return this.sessions
      .records()
      .find(
        (record) =>
          record.identitySlotKey !== identitySlotKey &&
          record.status === "active" &&
          (since === null || record.incarnationAt >= since) &&
          (identifiedProfileName(record) === profileName ||
            (profile !== undefined &&
              identityMatchesProfile(profile, record.identity))),
      );
  }

  private async resumedLapseOf(
    identitySlotKey: IdentitySlotKey,
  ): Promise<number | null> {
    const resumed = (await this.actions.read(this.now())).filter(
      (action) =>
        action.kind === "RETURN_TO_WORKING_ROLE" &&
        action.targetIdentitySlotKey === identitySlotKey &&
        action.state === "completed",
    );
    return resumed.length === 0
      ? null
      : Math.max(...resumed.map((action) => action.activationEpoch));
  }

  private async pendingPressTarget(
    identitySlotKey: IdentitySlotKey,
  ): Promise<PendingRecovery | null> {
    const state = await this.recovery.read(this.now());
    return (
      state.recoveries.find(
        (item) =>
          item.targetIdentitySlotKey === identitySlotKey &&
          item.state === "detected" &&
          item.consumedAt === null,
      ) ?? null
    );
  }

  private async reissueInPlace(
    profileName: string,
    identitySlotKey: IdentitySlotKey,
    reloadTabId: number | null,
    endsPress: boolean,
  ): Promise<
    { ok: true } | { ok: false; code: LifecycleFailureCode; because?: string }
  > {
    const before = this.sessions
      .records()
      .find((record) => record.identitySlotKey === identitySlotKey);
    const carrying = await this.browser.captureTabUrls(before?.tabIds ?? []);
    const occupancyBefore = listedSlotOccupancy(
      this.sessions.latestSnapshot(),
      this.sessions.records(),
    );
    const alreadyHere = new Set(
      (occupancyBefore ? occupancyBefore.live : this.sessions.records())
        .map((item) => item.identitySlotKey)
        .filter((key) => key !== identitySlotKey),
    );
    const requestedAt = this.now();
    const again = await this.browser.reissue(profileName);
    if (!again.ok) return again;
    this.reissuedAt.set(identitySlotKey, this.now());
    const active = await this.configuration.getActive();
    const profile = active?.graph.profilesByName[profileName];
    let carriedElsewhere: ReadonlySet<number> = new Set();
    const landed = profile
      ? this.sessions
          .records()
          .find(
            (record) =>
              record.status === "active" &&
              !alreadyHere.has(record.identitySlotKey) &&
              identityMatchesProfile(profile, record.identity),
          )
      : undefined;
    if (landed) {
      const differentiator = differentiatorOf(landed.identitySlotKey);
      if (differentiator && carrying.size > 0) {
        await this.browser.carryTabs?.(
          [...carrying].map(([id, url]) => ({ id, url })),
          differentiator,
        );
        if (landed.identitySlotKey !== identitySlotKey)
          carriedElsewhere = new Set(carrying.keys());
      }
      const resumed =
        landed.identitySlotKey === identitySlotKey ? before : undefined;
      const occupancyAfter = listedSlotOccupancy(
        this.sessions.latestSnapshot(),
        this.sessions.records(),
      );
      const witness = resumed
        ? null
        : landingWitnessFrom(
            occupancyBefore,
            occupancyAfter,
            landed.identitySlotKey,
          );
      const confirmedTarget: ConfirmedTransitionTarget | null = resumed
        ? { kind: "activation", expected: sessionInstanceRef(resumed) }
        : landed.identitySlotKey === identitySlotKey || !witness
          ? null
          : {
              kind: "landing",
              identitySlotKey: landed.identitySlotKey,
              witness,
            };
      const operationId = this.id();
      const reads = {
        before: occupancyBefore?.observedAt ?? null,
        after: occupancyAfter?.observedAt ?? null,
      };
      if (!confirmedTarget)
        this.noteLandingDecision(
          operationId,
          landed.identitySlotKey,
          "landing",
          "reject",
          reads,
          "unwitnessed",
        );
      else {
        const confirmed = await this.sessions.serialize(() =>
          this.sessions.confirmTransition(
            confirmedTarget,
            {
              targetProfileName: profileName,
              credentialSourceProfileName: null,
              credentialSourceSlotKey: null,
              credentialOrigin: "issue",
              transitionId: operationId,
              confirmedAssumedAt: this.now(),
              issuedExpiresAt: again.expiresAt ?? null,
            },
            {
              requestedAt,
              observedAt: this.now(),
              sessionId: landed.sessionId,
              identity: landed.identity,
            },
          ),
        );
        this.noteLandingDecision(
          operationId,
          landed.identitySlotKey,
          confirmedTarget.kind,
          confirmed.kind === "stale" ? "reject" : confirmed.kind,
          reads,
          confirmed.kind === "stale" ? confirmed.reason : undefined,
        );
      }
    }
    const at = this.now();
    await this.recovery.mutate((current) => {
      current.recoveries = current.recoveries.filter(
        (item) => item.targetIdentitySlotKey !== identitySlotKey,
      );
      for (const tab of current.tabs)
        if (
          tab.identitySlotKey === identitySlotKey &&
          !carriedElsewhere.has(tab.tabId)
        )
          tab.restorePending = true;
    }, at);
    const epoch = this.sessions
      .records()
      .find(
        (record) => record.identitySlotKey === identitySlotKey,
      )?.activationEpoch;
    if (
      epoch !== undefined &&
      reloadTabId !== null &&
      !carriedElsewhere.has(reloadTabId)
    )
      await this.reloadIfSafe(reloadTabId, epoch, true, endsPress);
    return { ok: true };
  }

  private async issuable(profileName: string): Promise<boolean> {
    return (await this.browser.canReissue?.(profileName)) ?? false;
  }

  private async authorizeRecoveryUnlocked(
    tabId: number,
    identitySlotKey: IdentitySlotKey | undefined,
    endsPress: boolean,
  ): Promise<LifecycleStartResult> {
    const [active, setting, state] = await Promise.all([
      this.configuration.getActive(),
      this.settings.read(),
      this.recovery.read(this.now()),
    ]);
    if (!active || !setting.settings.lifecycleAutomationEnabled)
      return { ok: false, code: "ADAPTER_UNSUPPORTED" };
    const candidates = state.recoveries.filter(
      (item) =>
        (item.initiatingTabId === tabId ||
          (identitySlotKey !== undefined &&
            item.targetIdentitySlotKey === identitySlotKey)) &&
        (identitySlotKey === undefined ||
          item.targetIdentitySlotKey === identitySlotKey) &&
        item.state === "detected" &&
        item.consumedAt === null,
    );
    if (candidates.length !== 1) return { ok: false, code: "TARGET_AMBIGUOUS" };
    let recovery = candidates[0];
    const manualFallback = async (
      code: LifecycleFailureCode,
    ): Promise<LifecycleStartResult> => {
      recovery = await this.recovery.mutate((current) => {
        const item = current.recoveries.find(
          (candidate) =>
            candidate.operationId === recovery.operationId &&
            (candidate.state === "detected" ||
              candidate.state === "authorized") &&
            candidate.consumedAt === null,
        );
        if (!item) return recovery;
        item.state = "manual_fallback";
        item.failureCode = code;
        return structuredClone(item);
      }, this.now());
      const operation = advanceLifecycleOperation(
        createLifecycleOperation({
          operationId: recovery.operationId,
          kind: "expired_recovery",
          configurationRevision: active.revision,
          targetProfileName: recovery.targetProfileName,
          targetIdentitySlotKey: recovery.targetIdentitySlotKey,
          generationBefore: recovery.generationBefore,
          activationEpochBefore: recovery.activationEpochBefore,
          nativeTabId: recovery.reentryTabId ?? undefined,
          requestedAt: recovery.capturedAt,
        }),
        "manual_fallback",
        { failureCode: code },
      );
      return { ok: true, operation };
    };
    const route = await this.pressRoute(recovery, active);
    if (route.kind === "refused") return manualFallback(route.code);
    if (route.kind === "reissue") {
      const again = await this.reissueInPlace(
        recovery.targetProfileName,
        recovery.targetIdentitySlotKey,
        recovery.initiatingTabId,
        endsPress,
      );
      if (!again.ok) {
        if (isSignInRequired(again))
          return {
            ok: false,
            code: "ISSUE_DECLINED",
            signInFor: recovery.targetProfileName,
          };
        return manualFallback(issueDeclineCode(again));
      }
      return { ok: true, operation: null };
    }
    const { profile } = route;
    const authorizedAt = this.now();
    recovery = await this.recovery.mutate((current) => {
      const index = current.recoveries.findIndex(
        (item) =>
          item.operationId === recovery.operationId &&
          item.state === "detected" &&
          item.consumedAt === null,
      );
      if (index < 0) throw new Error("RECOVERY_ALREADY_IN_PROGRESS");
      current.recoveries[index] = {
        ...current.recoveries[index],
        state: "authorized",
        authorizedAt,
      };
      return structuredClone(current.recoveries[index]);
    }, authorizedAt);
    const reentryTabId = await this.browser
      .openOfficialRoleLink(
        buildOfficialSwitchRoleUrl(profile.accountRef, profile.roleName),
        true,
      )
      .catch(() => null);
    if (reentryTabId === null) return manualFallback("ADAPTER_UNSUPPORTED");
    await this.recovery.mutate((current) => {
      const index = current.recoveries.findIndex(
        (item) => item.operationId === recovery.operationId,
      );
      if (index >= 0)
        current.recoveries[index] = {
          ...current.recoveries[index],
          state: "switching",
          reentryTabId,
        };
    }, this.now());
    const operation = createLifecycleOperation({
      operationId: recovery.operationId,
      kind: "expired_recovery",
      configurationRevision: active.revision,
      targetProfileName: recovery.targetProfileName,
      targetIdentitySlotKey: recovery.targetIdentitySlotKey,
      generationBefore: recovery.generationBefore,
      activationEpochBefore: recovery.activationEpochBefore,
      nativeTabId: reentryTabId,
      requestedAt: authorizedAt,
    });
    return { ok: true, operation };
  }

  private async pressRoute(
    recovery: PendingRecovery,
    active: ActiveConfiguration,
  ): Promise<
    | { kind: "refused"; code: LifecycleFailureCode }
    | { kind: "reissue" }
    | {
        kind: "switch";
        profile: ActiveConfiguration["graph"]["profilesByName"][string];
      }
  > {
    const bound = lifecycleTargetBinding(recovery);
    const target = this.sessions
      .records()
      .find(
        (record) =>
          record.status === "expired" &&
          bound !== null &&
          sessionBindingMismatch(bound, sessionBindingOf(record)) === null,
      );
    const profile = active.graph.profilesByName[recovery.targetProfileName];
    if (!target || !profile?.usable)
      return { kind: "refused", code: "SOURCE_UNAVAILABLE" };
    if (
      transitionEvidenceOf(target).method === "issue" ||
      (await this.issuable(recovery.targetProfileName))
    )
      return { kind: "reissue" };
    if (
      recovery.configurationRevision !== active.revision ||
      !recovery.sourceIdentitySlotKey ||
      !recovery.sourceProfileName
    )
      return { kind: "refused", code: "SOURCE_UNAVAILABLE" };
    const workspace = this.sessions.getWorkspace();
    if (
      workspace?.awsReportedSessionCount === null ||
      workspace?.awsReportedSessionCount === undefined ||
      workspace.awsReportedSessionCount >= 5
    )
      return { kind: "refused", code: "CAPACITY_UNAVAILABLE" };
    return { kind: "switch", profile };
  }

  async submitAuthorizedRecovery(reentryTabId: number): Promise<boolean> {
    return this.serializeCoordinatorMutation(() =>
      this.sessions.serialize(async () => {
        let result = false;
        const initial = await this.recovery.read(this.now());
        const initialCandidates = initial.recoveries.filter(
          (item) =>
            item.reentryTabId === reentryTabId &&
            item.state === "switching" &&
            item.consumedAt === null,
        );
        if (initialCandidates.length !== 1) return result;
        const initialItem = initialCandidates[0];
        const formUrlBeforeEvidence = await this.browser.tabUrl(reentryTabId);
        if (
          !formUrlBeforeEvidence ||
          !isSupportedSwitchRoleUrl(formUrlBeforeEvidence)
        )
          return result;
        const freshSnapshot = await this.browser.observeFreshSessionSnapshot(
          initialItem.targetIdentitySlotKey,
        );
        const [active, setting, formUrlValue] = await Promise.all([
          this.configuration.getActive(),
          this.settings.read(),
          this.browser.tabUrl(reentryTabId),
        ]);
        const gateNow = this.now();
        if (
          !active ||
          setting.malformed ||
          !setting.settings.lifecycleAutomationEnabled ||
          !formUrlValue ||
          formUrlValue !== formUrlBeforeEvidence ||
          !isSupportedSwitchRoleUrl(formUrlValue) ||
          !freshSnapshot ||
          freshSnapshot.observedAt > gateNow ||
          gateNow - freshSnapshot.observedAt > RECOVERY_SUBMIT_EVIDENCE_MS
        )
          return result;
        const formUrl = new URL(formUrlValue);
        let payload: ExactRecoverySubmissionPayload | null = null;
        let operationId: string | null = null;
        await this.recovery.mutate((state) => {
          const candidates = state.recoveries.filter(
            (item) =>
              item.operationId === initialItem.operationId &&
              item.reentryTabId === reentryTabId &&
              item.state === "switching" &&
              item.consumedAt === null &&
              item.configurationRevision === active.revision &&
              item.authorizedAt !== null &&
              item.expiresAt > gateNow,
          );
          if (candidates.length !== 1) return;
          const item = candidates[0];
          const profile = active.graph.profilesByName[item.targetProfileName];
          const sourceProfile = item.sourceProfileName
            ? active.graph.profilesByName[item.sourceProfileName]
            : null;
          const bound = lifecycleTargetBinding(item);
          const target = this.sessions
            .records()
            .find(
              (record) =>
                record.status === "expired" &&
                bound !== null &&
                sessionBindingMismatch(bound, sessionBindingOf(record)) ===
                  null,
            );
          const visibleSources = [
            freshSnapshot.current,
            ...freshSnapshot.otherSessions,
          ].filter(
            (row) =>
              row?.slotKey === item.sourceIdentitySlotKey &&
              sourceProfile &&
              identityMatchesProfile(sourceProfile, row.identity),
          );
          const source = this.sessions
            .records()
            .filter(
              (record) =>
                record.identitySlotKey === item.sourceIdentitySlotKey &&
                record.status === "active" &&
                identifiedProfileName(record) === item.sourceProfileName &&
                sourceProfile &&
                identityMatchesProfile(sourceProfile, record.identity),
            );
          if (
            !profile?.usable ||
            !sourceProfile ||
            !/^\d{12}$/.test(sourceProfile.accountRef) ||
            !target ||
            source.length !== 1 ||
            visibleSources.length !== 1 ||
            freshSnapshot.awsReportedSessionCount === null ||
            freshSnapshot.awsReportedSessionCount >= 5 ||
            formUrl.searchParams.get("account") !== profile.accountRef ||
            formUrl.searchParams.get("roleName") !== profile.roleName
          )
            return;
          item.formVerifiedAt = freshSnapshot.observedAt;
          item.consumedAt = gateNow;
          item.occupancyBefore = listedSlotOccupancy(
            freshSnapshot,
            this.sessions.records(),
          );
          operationId = item.operationId;
          payload = {
            operationId: item.operationId,
            sourceIdentitySlotKey:
              item.sourceIdentitySlotKey as IdentitySlotKey,
            sourceAccountRef: sourceProfile.accountRef,
            sourceRoleName: sourceProfile.roleName,
            accountRef: profile.accountRef,
            roleName: profile.roleName,
            displayName: profile.displayName,
            color: profile.color,
            evidenceObservedAt: freshSnapshot.observedAt,
            locale: resolveUiLocale(
              setting.settings.locale,
              this.browserLanguage(),
            ),
          };
        }, gateNow);
        if (!payload || !operationId) return result;
        const submitted = await this.browser.submitExactRecovery(
          reentryTabId,
          payload,
        );
        if (!submitted) return result;
        await this.recovery.mutate((state) => {
          const item = state.recoveries.find(
            (candidate) =>
              candidate.operationId === operationId &&
              candidate.state === "switching" &&
              candidate.consumedAt !== null &&
              candidate.submittedAt === null,
          );
          if (item) item.submittedAt = submitted.submittedAt;
        }, submitted.submittedAt);
        result = true;
        return result;
      }),
    );
  }

  async confirmReentryResult(input: {
    tabId: number;
    identitySlotKey: IdentitySlotKey;
    identity: ObservedIdentity;
    observedAt: number;
  }): Promise<boolean> {
    return this.serializeCoordinatorMutation(async () => {
      const active = await this.configuration.getActive();
      if (!active) return false;
      const recoveryState = await this.recovery.read(input.observedAt);
      const matches = recoveryState.recoveries.filter(
        (item) =>
          item.reentryTabId === input.tabId &&
          item.state === "switching" &&
          item.consumedAt !== null &&
          item.submittedAt !== null &&
          item.formVerifiedAt !== null &&
          input.observedAt >= item.submittedAt &&
          input.observedAt - item.submittedAt <= 5 * 60 * 1000 &&
          item.configurationRevision === active.revision,
      );
      if (matches.length !== 1) return this.confirmManualReentryResult(input);
      const item = matches[0];
      const profile = active.graph.profilesByName[item.targetProfileName];
      if (!profile || !identityMatchesProfile(profile, input.identity))
        return false;
      if (input.identitySlotKey !== item.targetIdentitySlotKey) {
        const different = await this.sessions.serialize(() => {
          const observed = this.sessions
            .records()
            .find(
              (record) =>
                record.identitySlotKey === input.identitySlotKey &&
                record.tabIds.includes(input.tabId) &&
                record.status === "active" &&
                identityMatchesProfile(profile, record.identity),
            );
          if (
            !observed ||
            !item.sourceProfileName ||
            !item.sourceIdentitySlotKey
          )
            return null;
          const occupancyAfter = reportedSlotOccupancy(
            input,
            this.sessions.records(),
          );
          const reads = {
            before: item.occupancyBefore?.observedAt ?? null,
            after: occupancyAfter.observedAt,
          };
          const witness = landingWitnessFrom(
            item.occupancyBefore,
            occupancyAfter,
            input.identitySlotKey,
          );
          if (!witness) {
            this.noteLandingDecision(
              item.operationId,
              input.identitySlotKey,
              "landing",
              "reject",
              reads,
              "unwitnessed",
            );
            return null;
          }
          const confirmed = this.sessions.confirmTransition(
            {
              kind: "landing",
              identitySlotKey: input.identitySlotKey,
              witness,
            },
            {
              targetProfileName: item.targetProfileName,
              credentialSourceProfileName: item.sourceProfileName,
              credentialSourceSlotKey: item.sourceIdentitySlotKey,
              transitionId: item.operationId,
              confirmedAssumedAt: input.observedAt,
            },
            {
              requestedAt: item.submittedAt ?? input.observedAt,
              observedAt: input.observedAt,
              sessionId: observed.sessionId,
              identity: input.identity,
            },
          );
          this.noteLandingDecision(
            item.operationId,
            input.identitySlotKey,
            "landing",
            confirmed.kind === "stale" ? "reject" : confirmed.kind,
            reads,
            confirmed.kind === "stale" ? confirmed.reason : undefined,
          );
          return confirmed.kind === "stale" ? null : confirmed.record;
        });
        if (!different) return false;
        await this.recovery.mutate((state) => {
          const candidate = state.recoveries.find(
            (value) =>
              value.operationId === item.operationId &&
              value.state === "switching" &&
              value.consumedAt === item.consumedAt &&
              value.submittedAt === item.submittedAt,
          );
          if (!candidate) return;
          Object.assign(candidate, {
            state: "manual_fallback" as const,
            targetConfirmedAt: input.observedAt,
            resultingIdentitySlotKey: input.identitySlotKey,
            failureCode: "RESULT_SLOT_CHANGED" as const,
          });
        }, input.observedAt);
        return false;
      }
      const confirmed = await this.sessions.serialize(() =>
        this.sessions.confirmInPlaceReentry(
          {
            identitySlotKey: item.targetIdentitySlotKey,
            activationEpoch: item.activationEpochBefore,
          },
          item.generationBefore,
          {
            requestedAt: item.submittedAt ?? input.observedAt,
            observedAt: input.observedAt,
          },
        ),
      );
      if (!confirmed) return false;
      let initiatingTabId: number | null = null;
      let recorded = false;
      await this.recovery.mutate((state) => {
        const candidate = state.recoveries.find(
          (value) =>
            value.operationId === item.operationId &&
            value.state === "switching" &&
            value.consumedAt === item.consumedAt &&
            value.submittedAt === item.submittedAt,
        );
        if (!candidate) return;
        candidate.state = "target-confirmed";
        candidate.targetConfirmedAt = input.observedAt;
        candidate.resultingIdentitySlotKey = input.identitySlotKey;
        for (const tab of state.tabs)
          if (tab.identitySlotKey === item.targetIdentitySlotKey)
            tab.restorePending = true;
        initiatingTabId = item.initiatingTabId;
        recorded = true;
      }, input.observedAt);
      if (!recorded || initiatingTabId === null) return false;
      return this.reloadIfSafe(
        initiatingTabId,
        confirmed.activationEpoch,
        true,
        false,
      );
    });
  }

  async confirmDifferentSlotRecovery(operationId: string): Promise<boolean> {
    return this.serializeCoordinatorMutation(() =>
      this.sessions.serialize(async () => {
        let result = false;
        const state = await this.recovery.read(this.now());
        const candidates = state.recoveries.filter(
          (item) =>
            item.state === "manual_fallback" &&
            item.operationId === operationId &&
            item.failureCode === "RESULT_SLOT_CHANGED" &&
            item.resultingIdentitySlotKey !== null &&
            item.targetConfirmedAt !== null &&
            item.differentSlotConfirmedAt === null,
        );
        if (candidates.length !== 1) return result;
        const item = candidates[0];
        if (item.reentryTabId === null || !item.resultingIdentitySlotKey)
          return result;
        const [active, setting, currentState, contextUrl] = await Promise.all([
          this.configuration.getActive(),
          this.settings.read(),
          this.recovery.read(this.now()),
          this.browser.tabUrl(item.reentryTabId),
        ]);
        const current = currentState.recoveries.filter(
          (candidate) =>
            candidate.operationId === item.operationId &&
            candidate.state === "manual_fallback" &&
            candidate.failureCode === "RESULT_SLOT_CHANGED" &&
            candidate.differentSlotConfirmedAt === null,
        );
        const currentItem = current[0];
        const profile = active?.graph.profilesByName[item.targetProfileName];
        const confirmedTarget = this.sessions
          .records()
          .filter(
            (record) =>
              record.identitySlotKey === item.resultingIdentitySlotKey &&
              record.status === "active" &&
              transitionEvidenceOf(record).provenance === "managed_role" &&
              record.tabIds.includes(item.reentryTabId as number) &&
              profile &&
              identityMatchesProfile(profile, record.identity),
          );
        if (
          !active ||
          setting.malformed ||
          !setting.settings.lifecycleAutomationEnabled ||
          current.length !== 1 ||
          !currentItem ||
          active.revision !== currentItem.configurationRevision ||
          !profile?.usable ||
          confirmedTarget.length !== 1 ||
          !contextUrl ||
          extractIdentitySlotKey(contextUrl) !==
            item.resultingIdentitySlotKey ||
          extractIdentitySlotKey(currentItem.returnUrl) !==
            item.targetIdentitySlotKey
        )
          return result;
        const preserved = new URL(currentItem.returnUrl);
        const context = new URL(contextUrl);
        const resultLabel = item.resultingIdentitySlotKey.split("|")[1];
        const preservedLabels = preserved.hostname.split(".");
        const contextLabels = context.hostname.split(".");
        if (
          !resultLabel ||
          preservedLabels.length < 3 ||
          contextLabels[0] !== resultLabel
        )
          return result;
        preservedLabels[0] = resultLabel;
        preserved.hostname = preservedLabels.join(".");
        if (extractIdentitySlotKey(preserved) !== item.resultingIdentitySlotKey)
          return result;
        const opened = await this.browser.openConfirmedRecoveryPath(
          preserved.toString(),
        );
        if (opened === null) return result;
        const confirmedAt = this.now();
        await this.recovery.mutate((current) => {
          const candidate = current.recoveries.find(
            (recovery) =>
              recovery.operationId === item.operationId &&
              recovery.state === "manual_fallback" &&
              recovery.failureCode === "RESULT_SLOT_CHANGED" &&
              recovery.resultingIdentitySlotKey ===
                item.resultingIdentitySlotKey,
          );
          if (!candidate) return;
          candidate.differentSlotConfirmedAt = confirmedAt;
          candidate.failureCode = null;
          candidate.state = "completed";
          current.tabs = current.tabs.filter(
            (tab) => tab.identitySlotKey !== item.targetIdentitySlotKey,
          );
        }, confirmedAt);
        result = true;
        return result;
      }),
    );
  }

  async manualRecoveryFallback(
    operationId: string,
  ): Promise<LifecycleStartResult> {
    const active = await this.configuration.getActive();
    const state = await this.recovery.read(this.now());
    const candidates = state.recoveries.filter(
      (item) =>
        item.state === "manual_fallback" &&
        item.operationId === operationId &&
        item.failureCode !== "RESULT_SLOT_CHANGED",
    );
    if (!active || candidates.length !== 1)
      return { ok: false, code: "TARGET_AMBIGUOUS" };
    const recovery = candidates[0];
    const operation = advanceLifecycleOperation(
      createLifecycleOperation({
        operationId: recovery.operationId,
        kind: "expired_recovery",
        configurationRevision: active.revision,
        targetProfileName: recovery.targetProfileName,
        targetIdentitySlotKey: recovery.targetIdentitySlotKey,
        generationBefore: recovery.generationBefore,
        activationEpochBefore: recovery.activationEpochBefore,
        requestedAt: recovery.capturedAt,
      }),
      "manual_fallback",
      { failureCode: recovery.failureCode ?? "SOURCE_UNAVAILABLE" },
    );
    return { ok: true, operation };
  }

  private async confirmManualReentryResult(input: {
    tabId: number;
    identitySlotKey: IdentitySlotKey;
    identity: ObservedIdentity;
    observedAt: number;
  }): Promise<boolean> {
    const active = await this.configuration.getActive();
    if (!active) return false;
    const candidates = (await this.lifecycle.read(this.now())).filter(
      (operation) =>
        operation.nativeTabId === input.tabId &&
        operation.state === "awaiting_user_action" &&
        operation.kind === "hard_renewal" &&
        operation.evidence.formVerifiedAt !== null &&
        input.observedAt >= (operation.evidence.formVerifiedAt ?? Infinity) &&
        operation.configurationRevision === active.revision,
    );
    if (candidates.length !== 1) return false;
    let operation = candidates[0];
    const profile =
      active.graph.profilesByName[operation.targetProfileName ?? ""];
    if (
      !profile?.usable ||
      !identityMatchesProfile(profile, input.identity) ||
      input.identitySlotKey !== operation.targetIdentitySlotKey ||
      operation.generationBefore === null ||
      operation.activationEpochBefore === null
    )
      return false;
    const witness = {
      requestedAt: operation.evidence.formVerifiedAt ?? input.observedAt,
      observedAt: input.observedAt,
    };
    const changed = await this.sessions.serialize(() =>
      operation.kind === "hard_renewal"
        ? this.sessions.confirmReactivation(
            {
              identitySlotKey: input.identitySlotKey,
              activationEpoch: operation.activationEpochBefore as number,
            },
            operation.generationBefore as number,
            witness,
          )
        : this.sessions.confirmInPlaceReentry(
            {
              identitySlotKey: input.identitySlotKey,
              activationEpoch: operation.activationEpochBefore as number,
            },
            operation.generationBefore as number,
            witness,
          ),
    );
    if (
      !changed ||
      changed.activationEpoch !== operation.activationEpochBefore + 1
    )
      return false;
    operation = advanceLifecycleOperation(operation, "aws_state_observed", {
      evidence: {
        ...operation.evidence,
        resultObservedAt: input.observedAt,
        resultIdentitySlotKey: input.identitySlotKey,
      },
    });
    await this.lifecycle.save(operation, this.now());
    operation = advanceLifecycleOperation(operation, "confirmed");
    await this.lifecycle.save(operation, this.now());
    return true;
  }

  async reloadSiblingOnActivation(tabId: number): Promise<boolean> {
    const record = this.sessions
      .records()
      .find((candidate) => candidate.tabIds.includes(tabId));
    return record
      ? this.reloadIfSafe(tabId, record.activationEpoch, false, false)
      : false;
  }

  private async announceReloading(tabId: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cap = new Promise<void>((settle) => {
      timer = setTimeout(() => settle(), RELOAD_ANNOUNCE_CAP_MS);
    });
    const send = this.locale()
      .then((locale) => this.browser.announceReloading?.(tabId, locale))
      .catch(() => undefined);
    try {
      await Promise.race([send, cap]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async reloadIfSafe(
    tabId: number,
    activationEpoch: number,
    focus: boolean,
    endsPress: boolean,
  ): Promise<boolean> {
    let result = false;
    const declined = (decision: string): void => {
      this.note("CONSOLE_RELOAD_DECLINED", { decision, tabId });
    };
    const gate = async () => {
      const state = await this.recovery.read(this.now());
      const tab = state.tabs.find((item) => item.tabId === tabId);
      if (!tab) return declined("no-record");
      if (!tab.restorePending) return declined("not-pending");
      if (activationEpoch <= tab.expiredAtActivationEpoch)
        return declined("epoch-not-advanced");
      if (tab.lastReloadedActivationEpoch === activationEpoch)
        return declined("already-reloaded");
      const [url, expired] = await Promise.all([
        this.browser.tabUrl(tabId),
        this.browser.observeExpired(tabId),
      ]);
      const cleanup = async (decision: string): Promise<void> => {
        await this.cleanupTab(tabId, url ?? undefined);
        declined(decision);
      };
      if (url === null || expired === null) return cleanup("unobservable");
      if (url !== tab.capturedUrl) return cleanup("url-changed");
      if (extractIdentitySlotKey(url) !== tab.identitySlotKey)
        return cleanup("slot-mismatch");
      if (!expired.expired) return cleanup("not-expired");
      if (expired.identitySlotKey !== tab.identitySlotKey)
        return cleanup("slot-mismatch");
      if (focus) await this.browser.focusTab(tabId);
      if (endsPress) await this.announceReloading(tabId);
      if (!(await this.browser.reloadTab(tabId)))
        return declined("reload-failed");
      const reloadedAt = this.now();
      await this.recovery.mutate((current) => {
        const candidate = current.tabs.find((item) => item.tabId === tabId);
        if (
          !candidate ||
          !candidate.restorePending ||
          candidate.lastReloadedActivationEpoch === activationEpoch
        )
          return;
        candidate.lastReloadedActivationEpoch = activationEpoch;
        candidate.lastReloadedAt = reloadedAt;
      }, reloadedAt);
      result = true;
    };
    this.reloadQueue = this.reloadQueue.then(gate, gate);
    await this.reloadQueue;
    return result;
  }

  async cleanupTab(tabId: number, currentUrl?: string): Promise<void> {
    await this.recovery.mutate((state) => {
      state.tabs = state.tabs.filter(
        (tab) =>
          tab.tabId !== tabId ||
          (currentUrl !== undefined && tab.capturedUrl === currentUrl),
      );
    }, this.now());
  }

  async observeRecoveredTab(
    tabId: number,
    observedAt: number,
    currentUrl: string,
  ): Promise<void> {
    await this.recovery.mutate((state) => {
      const tab = state.tabs.find((item) => item.tabId === tabId);
      if (
        !tab ||
        !tab.restorePending ||
        tab.lastReloadedActivationEpoch === null ||
        tab.lastReloadedAt === null ||
        observedAt < tab.lastReloadedAt ||
        currentUrl !== tab.capturedUrl ||
        extractIdentitySlotKey(currentUrl) !== tab.identitySlotKey
      )
        return;
      const identitySlotKey = tab.identitySlotKey;
      state.tabs = state.tabs.filter((item) => item.tabId !== tabId);
      const stillPending = state.tabs.some(
        (item) => item.identitySlotKey === identitySlotKey,
      );
      if (!stillPending)
        for (const recovery of state.recoveries)
          if (
            recovery.targetIdentitySlotKey === identitySlotKey &&
            recovery.state === "target-confirmed"
          )
            recovery.state = "completed";
    }, this.now());
  }

  async startMultiSessionEnable(): Promise<LifecycleStartResult> {
    return this.serializeCoordinatorMutation(() =>
      this.startMultiSessionEnableUnlocked(),
    );
  }

  private async startMultiSessionEnableUnlocked(): Promise<LifecycleStartResult> {
    const active = await this.configuration.getActive();
    const setting = await this.settings.read();
    if (
      !active ||
      !setting.settings.lifecycleAutomationEnabled ||
      this.sessions.getWorkspace()?.multiSessionState !== "disabled"
    )
      return { ok: false, code: "ADAPTER_UNSUPPORTED" };
    const surface = await this.browser.openMultiSessionEnablement();
    if (!surface) return { ok: false, code: "NATIVE_CONTROL_UNAVAILABLE" };
    let operation = createLifecycleOperation({
      operationId: this.id(),
      kind: "multi_session_enable",
      configurationRevision: active.revision,
      nativeTabId: surface.tabId,
      requestedAt: surface.verifiedAt,
    });
    operation = advanceLifecycleOperation(operation, "native_control_opened");
    await this.lifecycle.save(operation, this.now());
    operation = advanceLifecycleOperation(operation, "awaiting_user_action", {
      evidence: {
        ...operation.evidence,
        nativeControlVerifiedAt: surface.verifiedAt,
      },
    });
    await this.lifecycle.save(operation, this.now());
    return { ok: true, operation };
  }
}
