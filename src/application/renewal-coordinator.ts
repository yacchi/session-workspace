import type { ConfigurationService } from "./configuration-service";
import type { SessionRegistryRepository } from "../infrastructure/session-registry-repository";
import {
  chooseRenewalSchedule,
  emptyRenewalRuntime,
  usedSinceLastRenewal,
  MAX_RENEWAL_REFUSALS,
  isLatchingRefusal,
  alreadyReportedUnscheduled,
  prunedRenewalLedgers,
  refusesRenewal,
  renewalAttentionRecord,
  renewalOperationStateOf,
  renewalPathTo,
  RENEWAL_OPERATION_SCHEMA_VERSION,
  RENEWAL_SCHEMA_VERSION,
  type RenewalRefusal,
  renewalAlarmName,
  validateRenewalExecution,
  type RenewalAttentionReason,
  type RenewalOperation,
  renewalSourcePlan,
  type RenewalRuntimeEntry,
  type RenewalRuntimeState,
} from "../domain/renewal";
import type { PendingTransitionFailureCode } from "../domain/transition";
import {
  diagnosticErrorCategory,
  type DiagnosticErrorCategory,
} from "../domain/diagnostic-error-category";
import type { RenewalAlarms } from "../infrastructure/renewal-alarms";
import type { RenewalRuntimeRepository } from "../infrastructure/renewal-runtime-repository";
import type { RenewalOperationRepository } from "../infrastructure/renewal-operation-repository";
import {
  advancedIncarnation,
  identifiedProfileName,
  resolveTransition,
  sameSessionInstance,
  sessionInstanceRef,
  sourceInstanceOf,
  sourceSlotKeyOf,
} from "../domain/session";
import { transitionEvidenceOf } from "../domain/session-projection";
import type {
  AwsSessionSnapshot,
  AwsSessionRecord,
  IdentitySlotKey,
  ObservedIdentity,
} from "../domain/session";
import {
  OneShotRenewalAuthorization,
  RENEWAL_AUTHORIZATION_PROTOCOL_VERSION,
  RENEWAL_AUTHORIZATION_TTL_MS,
  authorizeRenewalSubmission,
  type RenewalSubmissionAuthorization,
  type TrustedRenewalSenderContext,
} from "../domain/renewal-authorization";
import type { SwitchRolePreparationPayload } from "../shared/messages";
import {
  buildOfficialSwitchRoleUrl,
  declaredSourceMatcherOf,
  identityMatchesProfile,
  identityMatchesSourceMatcher,
} from "./elevation-service";
import { isSupportedOfficialRoleLinkUrl } from "../domain/aws-url";
import { opensByProjectEntry } from "../domain/project-entry";

const FRESH_SNAPSHOT_MS = 5_000;
const MINIMUM_RENEWAL_GAP_MS = 60_000;
export interface AutomaticRenewalPreparation {
  authorization: RenewalSubmissionAuthorization;
  preparation: SwitchRolePreparationPayload;
}
export type AutomaticRenewalPreparationResult =
  | { submittedAt: number }
  | { rejection: "signin-incompatible" | "authorization-rejected" };
export interface RenewalExecutionBrowser {
  observeFreshSnapshot(): Promise<AwsSessionSnapshot | null>;
  openTemporaryTab(): Promise<number | null>;
  navigateTemporaryTab(tabId: number, url: string): Promise<boolean>;
  renewInPlace?(input: {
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
  >;
  reissue(input: {
    profileName: string;
    targetIdentitySlotKey: IdentitySlotKey;
  }): Promise<
    | { ok: true; renewedAt: number; expiresAt: number | null }
    | { ok: false; code: PendingTransitionFailureCode }
  >;
  prepareAutomaticRenewal(
    tabId: number,
    payload: AutomaticRenewalPreparation,
  ): Promise<AutomaticRenewalPreparationResult | null>;
  closeTemporaryTab(tabId: number): Promise<void>;
  announceRenewal?(
    identitySlotKey: IdentitySlotKey,
    profileName: string,
  ): Promise<void>;
}

export type RenewalExecutionResult =
  | { kind: "ready-for-unit-b"; entry: RenewalRuntimeEntry }
  | { kind: "operation-started"; operation: RenewalOperation }
  | { kind: "confirmed"; profileName: string }
  | { kind: "cancelled"; reason: string };
export class RenewalCoordinator {
  private mutationTail: Promise<void> = Promise.resolve();
  private readonly authorizations = new OneShotRenewalAuthorization();
  private readonly issuedIds = new Set<string>();

  constructor(
    private readonly configuration: ConfigurationService,
    private readonly sessions: SessionRegistryRepository,
    private readonly runtime: RenewalRuntimeRepository,
    private readonly alarms: RenewalAlarms,
    private readonly renewBefore: () => Promise<number>,
    private readonly browser?: RenewalExecutionBrowser,
    private readonly operations?: RenewalOperationRepository,
    private readonly now: () => number = Date.now,
    private readonly id: () => string = () => crypto.randomUUID(),
    private readonly note?: (
      code: string,
      detail: {
        profile: string;
        code: string;
        status?: DiagnosticErrorCategory;
      },
    ) => void,
  ) {}
  async setPaused(paused: boolean): Promise<void> {
    return this.serializeMutation(() => this.setPausedMutation(paused));
  }
  private async setPausedMutation(paused: boolean): Promise<void> {
    const state = await this.runtime.read();
    state.paused = paused;
    if (paused) {
      await this.cancelAllOperationsMutation("context-changed");
      await this.cancelAll(state);
    } else await this.runtime.write(state);
  }
  async reconcileAll(now = Date.now()): Promise<void> {
    return this.serializeMutation(() => this.reconcileAllMutation(now));
  }
  private async reconcileAllMutation(now: number): Promise<void> {
    const state = await this.runtime.read();
    if (state.paused) {
      await this.cancelAll(state);
      return;
    }
    const active = await this.configuration.getActive();
    const records = await this.sessions.read(now);
    await this.cancelInvalidOperations(active, records, state.paused, now);
    const next: RenewalRuntimeState = {
      ...state,
      ...prunedRenewalLedgers(state, records.map(sessionInstanceRef)),
      entries: [],
      unscheduled: [],
    };
    const desired = records.flatMap((record) => {
      const profileName = identifiedProfileName(record);
      return record.status === "active" &&
        (record.tabIds.length > 0 ||
          transitionEvidenceOf(record).method === "issue") &&
        profileName !== null
        ? [{ record, profileName }]
        : [];
    });
    for (const { record, profileName } of desired) {
      const decision = active
        ? chooseRenewalSchedule(
            active,
            profileName,
            record,
            now,
            await this.renewBefore(),
          )
        : { kind: "none" as const, reason: "not-enabled" as const };
      const old = state.entries.find(
        (item) => item.target.identitySlotKey === record.identitySlotKey,
      );
      if (decision.kind !== "schedule") {
        if (old) await this.alarms.clear(old.alarmName);
        const unscheduled = {
          target: sessionInstanceRef(record),
          profileName,
          reason: decision.reason,
        };
        next.unscheduled.push(unscheduled);
        if (alreadyReportedUnscheduled(state.unscheduled, unscheduled))
          continue;
        this.note?.("RENEWAL_NOT_SCHEDULED", {
          profile: profileName,
          code: decision.reason,
        });
        continue;
      }
      const entry = this.entry(active!.revision, profileName, record, decision);
      if (refusesRenewal(next.refusals, entry)) {
        if (old) await this.alarms.clear(old.alarmName);
        continue;
      }
      if (old && old.alarmName !== entry.alarmName)
        await this.alarms.clear(old.alarmName);
      await this.alarms.clear(entry.alarmName);
      await this.alarms.create(entry.alarmName, entry.scheduledAt);
      next.entries.push(entry);
    }
    for (const old of state.entries)
      if (!next.entries.some((entry) => entry.alarmName === old.alarmName))
        await this.alarms.clear(old.alarmName);
    await this.runtime.write(next);
  }
  async schedule(
    profileName: string,
    now = Date.now(),
  ): Promise<RenewalExecutionResult> {
    return this.serializeMutation(() =>
      this.scheduleMutation(profileName, now),
    );
  }
  private async scheduleMutation(
    profileName: string,
    now: number,
  ): Promise<RenewalExecutionResult> {
    const active = await this.configuration.getActive();
    const records = await this.sessions.read(now);
    const record = records.find(
      (item) =>
        identifiedProfileName(item) === profileName && item.status === "active",
    );
    if (!active || !record)
      return { kind: "cancelled", reason: "missing-configuration-or-session" };
    const decision = chooseRenewalSchedule(
      active,
      profileName,
      record,
      now,
      await this.renewBefore(),
    );
    if (decision.kind !== "schedule")
      return { kind: "cancelled", reason: decision.reason };
    const state = await this.runtime.read();
    if (state.paused) return { kind: "cancelled", reason: "paused" };
    await this.cancelEntry(state, renewalAlarmName(record.identitySlotKey));
    const entry = this.entry(active.revision, profileName, record, decision);
    state.entries.push(entry);
    await this.alarms.create(entry.alarmName, entry.scheduledAt);
    await this.runtime.write(state);
    return { kind: "ready-for-unit-b", entry };
  }
  async noteUsed(key: IdentitySlotKey): Promise<void> {
    return this.serializeMutation(async () => {
      const at = this.now();
      const record = (await this.sessions.read(at)).find(
        (item) => item.identitySlotKey === key && item.status === "active",
      );
      if (!record) return;
      const target = sessionInstanceRef(record);
      const state = await this.runtime.read();
      state.lastUsedAt = [
        ...(state.lastUsedAt ?? []).filter(
          (item) => !sameSessionInstance(item.target, target),
        ),
        { target, at },
      ];
      await this.runtime.write(state);
    });
  }

  async renewIfOverdue(
    key: IdentitySlotKey,
  ): Promise<RenewalExecutionResult | null> {
    return this.serializeMutation(async () => {
      const state = await this.runtime.read();
      const entry = state.entries.find(
        (item) => item.target.identitySlotKey === key,
      );
      if (!entry || entry.scheduledAt > this.now()) return null;
      return this.handleAlarmMutation(entry.alarmName);
    });
  }
  async handleAlarm(name: string): Promise<RenewalExecutionResult> {
    return this.serializeMutation(() => this.handleAlarmMutation(name));
  }
  private async handleAlarmMutation(
    name: string,
  ): Promise<RenewalExecutionResult> {
    const state = await this.runtime.read();
    const entry = state.entries.find((item) => item.alarmName === name);
    if (!entry) return { kind: "cancelled", reason: "missing-runtime" };
    const previous = state.lastFiredAt.find(
      (item) => item.targetIdentitySlotKey === entry.target.identitySlotKey,
    )?.at;
    const firedAt = this.now();
    if (previous !== undefined && firedAt - previous < MINIMUM_RENEWAL_GAP_MS) {
      await this.cancelEntry(state, name);
      await this.latchRefusal(entry, "renewal-ineffective");
      await this.attention(entry, "target-unconfirmed");
      return { kind: "cancelled", reason: "renewal-ineffective" };
    }
    const record =
      (await this.sessions.read()).find(
        (item) => item.identitySlotKey === entry.target.identitySlotKey,
      ) ?? null;
    if (
      !usedSinceLastRenewal(
        (state.lastUsedAt ?? []).find((item) =>
          sameSessionInstance(item.target, entry.target),
        )?.at ?? null,
        previous ?? null,
        record ? transitionEvidenceOf(record).confirmedAssumedAt : null,
      )
    ) {
      this.note?.("RENEWAL_SKIPPED_NOT_IN_USE", {
        profile: entry.profileName,
        code: "not-in-use",
      });
      return { kind: "cancelled", reason: "not-in-use" };
    }
    state.lastFiredAt = [
      ...state.lastFiredAt.filter(
        (item) => item.targetIdentitySlotKey !== entry.target.identitySlotKey,
      ),
      { targetIdentitySlotKey: entry.target.identitySlotKey, at: firedAt },
    ];
    await this.runtime.write(state);
    const active = await this.configuration.getActive();
    const result = validateRenewalExecution(
      entry,
      active,
      record,
      state.paused,
    );
    if (!result.ok) {
      await this.cancelEntry(state, name);
      await this.cancelOperationsForAlarm(name, "context-changed");
      return { kind: "cancelled", reason: result.reason };
    }
    if (this.browser && this.operations)
      return this.startAutomaticRenewal(entry);
    return { kind: "ready-for-unit-b", entry };
  }

  private async startAutomaticRenewal(
    entry: RenewalRuntimeEntry,
  ): Promise<RenewalExecutionResult> {
    const snapshot = await this.browser!.observeFreshSnapshot();
    const [active, state, records] = await Promise.all([
      this.configuration.getActive(),
      this.runtime.read(),
      this.sessions.read(this.now()),
    ]);
    const target =
      records.find(
        (record) => record.identitySlotKey === entry.target.identitySlotKey,
      ) ?? null;
    const validation = validateRenewalExecution(
      entry,
      active,
      target,
      state.paused,
    );
    if (!validation.ok) {
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "context-changed");
      return { kind: "cancelled", reason: validation.reason };
    }
    if (entry.source === "reissue") {
      const again = await this.browser!.reissue({
        profileName: entry.profileName,
        targetIdentitySlotKey: entry.target.identitySlotKey,
      });
      if (!again.ok) {
        await this.cancelEntry(state, entry.alarmName);
        await this.attention(entry, "reauth-required");
        return { kind: "cancelled", reason: again.code };
      }
      return this.recordInPlaceRenewal(entry, again.renewedAt, again.expiresAt);
    }
    if (!snapshot || !this.snapshotIsFresh(snapshot)) {
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "capacity-unknown");
      return { kind: "cancelled", reason: "capacity-unknown" };
    }
    const configuredTarget = active!.graph.profilesByName[entry.profileName];
    const configuredSourceName = configuredTarget?.sourceProfileName;
    const configuredSource = configuredSourceName
      ? active!.graph.profilesByName[configuredSourceName]
      : null;
    if (
      !configuredTarget?.usable ||
      !configuredSourceName ||
      !configuredSource ||
      !this.hasFreshExactExecutionEvidence(
        entry,
        configuredTarget,
        configuredSource,
        records,
        snapshot,
        active!.graph.profilesByName,
      )
    ) {
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "source-unavailable");
      return { kind: "cancelled", reason: "source-unavailable" };
    }
    if (this.browser!.renewInPlace) {
      const target = records.find(
        (record) => record.identitySlotKey === entry.target.identitySlotKey,
      );
      const path = target ? renewalPathTo(target, records) : [];
      const hops = path.flatMap((hop, index) => {
        const below = path[index - 1];
        const hopProfileName = identifiedProfileName(hop);
        const profile = hopProfileName
          ? active!.graph.profilesByName[hopProfileName]
          : null;
        return below && profile
          ? [
              {
                sourceIdentitySlotKey: below.identitySlotKey,
                targetIdentitySlotKey: hop.identitySlotKey,
                accountRef: profile.accountRef,
                roleName: profile.roleName,
                displayName: profile.displayName,
                color: profile.color,
              },
            ]
          : [];
      });
      const applied: Array<{
        targetIdentitySlotKey: IdentitySlotKey;
        renewedAt: number;
      }> = [];
      let declined = false;
      for (const hop of hops) {
        const inPlace = await this.browser!.renewInPlace(hop);
        if (inPlace === null) {
          await this.recordRenewedHops(entry, applied);
          declined = true;
          break;
        }
        if (!inPlace.ok) {
          await this.recordRenewedHops(entry, applied);
          await this.cancelEntry(state, entry.alarmName);
          await this.attention(entry, "source-unavailable");
          return { kind: "cancelled", reason: inPlace.code };
        }
        applied.push({
          targetIdentitySlotKey: hop.targetIdentitySlotKey,
          renewedAt: inPlace.renewedAt,
        });
      }
      if (!declined && applied.length > 0) {
        const last = applied[applied.length - 1];
        await this.recordRenewedHops(entry, applied.slice(0, -1));
        return this.recordInPlaceRenewal(entry, last.renewedAt);
      }
    }
    if (snapshot.awsReportedSessionCount === null) {
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "capacity-unknown");
      return { kind: "cancelled", reason: "capacity-unknown" };
    }
    if (snapshot.awsReportedSessionCount >= 5) {
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "capacity-full");
      return { kind: "cancelled", reason: "capacity-full" };
    }
    let operationState = await this.operations!.read();
    for (const expired of operationState.operations.filter(
      (item) => item.expiresAt < this.now(),
    ))
      await this.cancelTemporaryTabMutation(
        expired.temporaryTabId,
        "confirmation-timeout",
      );
    operationState = await this.operations!.read();
    if (
      operationState.operations.some(
        (item) =>
          item.runtimeEntry.target.identitySlotKey ===
            entry.target.identitySlotKey && item.expiresAt >= this.now(),
      )
    )
      return { kind: "cancelled", reason: "operation-in-progress" };
    const nextOperationId = this.nextUniqueId(
      operationState.operations.map((item) => item.operationId),
    );
    if (!nextOperationId) {
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "context-changed");
      return { kind: "cancelled", reason: "operation-id-collision" };
    }
    const signinUrl = buildOfficialSwitchRoleUrl(
      configuredTarget.accountRef,
      configuredTarget.roleName,
    );
    const tabId = await this.browser!.openTemporaryTab();
    if (tabId === null) {
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "signin-incompatible");
      return { kind: "cancelled", reason: "temporary-tab-unavailable" };
    }
    const issuedAt = this.now();
    const operation: RenewalOperation = {
      schemaVersion: RENEWAL_OPERATION_SCHEMA_VERSION,
      operationId: nextOperationId,
      runtimeEntry: structuredClone(entry),
      temporaryTabId: tabId,
      signinUrl,
      issuedAt,
      expiresAt: issuedAt + RENEWAL_AUTHORIZATION_TTL_MS,
      submittedAt: null,
    };
    operationState.operations.push(operation);
    await this.operations!.write(operationState);
    if (!(await this.browser!.navigateTemporaryTab(tabId, signinUrl))) {
      await this.browser!.closeTemporaryTab(tabId);
      operationState.operations = operationState.operations.filter(
        (item) => item.operationId !== nextOperationId,
      );
      await this.operations!.write(operationState);
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "signin-incompatible");
      return { kind: "cancelled", reason: "temporary-tab-unavailable" };
    }
    return { kind: "operation-started", operation };
  }

  async claimsTemporaryTab(tabId: number): Promise<boolean> {
    if (!this.operations) return false;
    const state = await this.operations.read();
    return state.operations.some((item) => item.temporaryTabId === tabId);
  }

  async prepareTemporaryTab(tabId: number, url: string): Promise<boolean> {
    const payload = await this.serializeMutation(async () => {
      if (
        !this.browser ||
        !this.operations ||
        !isSupportedOfficialRoleLinkUrl(url)
      ) {
        await this.cancelTemporaryTabMutation(tabId, "reauth-required");
        return null;
      }
      const snapshot = await this.browser.observeFreshSnapshot();
      const operationState = await this.operations.read();
      const operation = operationState.operations.find(
        (item) => item.temporaryTabId === tabId,
      );
      if (!operation || operation.expiresAt < this.now()) {
        await this.cancelTemporaryTabMutation(tabId, "confirmation-timeout");
        return null;
      }
      const [active, runtime, records] = await Promise.all([
        this.configuration.getActive(),
        this.runtime.read(),
        this.sessions.read(this.now()),
      ]);
      const entry = runtime.entries.find(
        (item) => item.alarmName === operation.runtimeEntry.alarmName,
      );
      const targetRecord =
        records.find(
          (item) =>
            item.identitySlotKey ===
            operation.runtimeEntry.target.identitySlotKey,
        ) ?? null;
      const target =
        active?.graph.profilesByName[operation.runtimeEntry.profileName];
      const source = target?.sourceProfileName
        ? active?.graph.profilesByName[target.sourceProfileName]
        : null;
      if (
        url !== operation.signinUrl ||
        !snapshot ||
        !this.snapshotIsFresh(snapshot) ||
        snapshot.awsReportedSessionCount === null ||
        snapshot.awsReportedSessionCount >= 5 ||
        !entry ||
        JSON.stringify(entry) !== JSON.stringify(operation.runtimeEntry) ||
        !validateRenewalExecution(entry, active, targetRecord, runtime.paused)
          .ok ||
        !target?.usable ||
        !source ||
        !this.hasFreshExactExecutionEvidence(
          operation.runtimeEntry,
          target,
          source,
          records,
          snapshot,
          active?.graph.profilesByName ?? {},
        )
      ) {
        await this.cancelTemporaryTabMutation(tabId, "context-changed");
        return null;
      }
      const plan = renewalSourcePlan(entry, records, this.now());
      if (plan === null) {
        await this.cancelTemporaryTabMutation(tabId, "source-unavailable");
        return null;
      }
      const requestId = this.nextUniqueId([
        operation.operationId,
        ...operationState.operations.map((item) => item.operationId),
      ]);
      if (!requestId) {
        await this.cancelTemporaryTabMutation(tabId, "context-changed");
        return null;
      }
      const authorization: RenewalSubmissionAuthorization = {
        protocolVersion: RENEWAL_AUTHORIZATION_PROTOCOL_VERSION,
        operationId: operation.operationId,
        requestId,
        issuedAt: operation.issuedAt,
        expiresAt: operation.expiresAt,
        configurationRevision: entry.configurationRevision,
        profileName: entry.profileName,
        sourceInstance: plan.source,
        target: entry.target,
        generation: entry.generation,
        formTabId: tabId,
        signinUrl: operation.signinUrl,
        expectedAccountRef: target.accountRef,
        roleName: target.roleName,
      };
      return {
        authorization,
        preparation: {
          transitionId: operation.operationId,
          sourceProfileName: source.profileName,
          sourceIdentitySlotKey: sourceSlotKeyOf(plan.source),
          sourceAccountRef: source.accountRef,
          sourceRoleName: source.roleName,
          accountRef: target.accountRef,
          roleName: target.roleName,
          displayName: target.displayName,
          color: target.color,
          locale: "en",
        },
      } satisfies AutomaticRenewalPreparation;
    });
    if (!payload || !this.browser) return false;
    const submitted = await this.browser.prepareAutomaticRenewal(
      tabId,
      payload,
    );
    if (!submitted || "rejection" in submitted) {
      await this.cancelTemporaryTab(
        tabId,
        submitted?.rejection ?? "signin-incompatible",
      );
      return false;
    }
    return true;
  }

  async authorizeAutomaticSubmission(
    authorization: unknown,
    sender: TrustedRenewalSenderContext,
  ): Promise<{ ok: true; submittedAt: number } | { ok: false }> {
    return this.serializeMutation(async () => {
      if (!this.operations) return { ok: false };
      const operationState = await this.operations.read();
      const candidate =
        typeof authorization === "object" &&
        authorization !== null &&
        "operationId" in authorization
          ? operationState.operations.find(
              (item) =>
                item.operationId ===
                (authorization as { operationId: unknown }).operationId,
            )
          : undefined;
      if (!candidate || candidate.submittedAt !== null) return { ok: false };
      const snapshot = await this.browser?.observeFreshSnapshot();
      const [active, runtime, records] = await Promise.all([
        this.configuration.getActive(),
        this.runtime.read(),
        this.sessions.read(this.now()),
      ]);
      const entry = runtime.entries.find(
        (item) => item.alarmName === candidate.runtimeEntry.alarmName,
      );
      const target =
        active?.graph.profilesByName[candidate.runtimeEntry.profileName];
      const source = target?.sourceProfileName
        ? active?.graph.profilesByName[target.sourceProfileName]
        : null;
      const record = records.find(
        (item) =>
          item.identitySlotKey ===
          candidate.runtimeEntry.target.identitySlotKey,
      );
      if (
        !entry ||
        !target ||
        !source ||
        !record ||
        !snapshot ||
        !this.snapshotIsFresh(snapshot) ||
        snapshot.awsReportedSessionCount === null ||
        snapshot.awsReportedSessionCount >= 5 ||
        !validateRenewalExecution(entry, active, record, runtime.paused).ok ||
        !this.hasFreshExactExecutionEvidence(
          entry,
          target,
          source,
          records,
          snapshot,
          active?.graph.profilesByName ?? {},
        )
      )
        return { ok: false };
      const plan = renewalSourcePlan(entry, records, this.now());
      if (!plan) return { ok: false };
      const checked = authorizeRenewalSubmission(
        authorization,
        sender,
        {
          runtimeEntry: entry,
          sourceBinding: plan.source,
          formTabId: candidate.temporaryTabId,
          signinUrl: candidate.signinUrl,
          expectedAccountRef: target.accountRef,
          roleName: target.roleName,
        },
        this.now(),
      );
      if (!checked.ok) return { ok: false };
      return this.authorizations.run(
        checked.authorization,
        async () => {
          const current = await this.operations!.read();
          const exact = current.operations.find(
            (item) => item.operationId === candidate.operationId,
          );
          if (!exact || exact.submittedAt !== null) return { ok: false };
          const submittedAt = this.now();
          exact.submittedAt = submittedAt;
          await this.operations!.write(current);
          return { ok: true as const, submittedAt };
        },
        () => ({ ok: false as const }),
        this.now(),
      );
    });
  }

  async confirmObservedRenewal(
    tabId: number,
    identitySlotKey: IdentitySlotKey,
    identity: ObservedIdentity,
    observedAt: number,
  ): Promise<RenewalExecutionResult> {
    return this.serializeMutation(async () => {
      if (!this.operations || !this.browser)
        return { kind: "cancelled", reason: "unsupported" };
      const operationState = await this.operations.read();
      const operation = operationState.operations.find(
        (item) => item.temporaryTabId === tabId,
      );
      if (!operation?.submittedAt)
        return { kind: "cancelled", reason: "missing-operation" };
      const entry = operation.runtimeEntry;
      const active = await this.configuration.getActive();
      const target = active?.graph.profilesByName[entry.profileName];
      const runtime = await this.runtime.read();
      const currentEntry = runtime.entries.find(
        (item) => item.alarmName === entry.alarmName,
      );
      const records = await this.sessions.read(observedAt);
      const index = records.findIndex(
        (item) => item.identitySlotKey === entry.target.identitySlotKey,
      );
      const record = records[index];
      if (
        observedAt < operation.submittedAt ||
        observedAt > operation.expiresAt ||
        identitySlotKey !== entry.target.identitySlotKey ||
        !target ||
        !identityMatchesProfile(target, identity) ||
        !currentEntry ||
        JSON.stringify(currentEntry) !== JSON.stringify(entry) ||
        !record ||
        !validateRenewalExecution(entry, active, record, runtime.paused).ok
      ) {
        await this.cancelTemporaryTabMutation(tabId, "target-unconfirmed");
        return { kind: "cancelled", reason: "target-unconfirmed" };
      }
      const resolution = resolveTransition(
        record,
        { kind: "activation", expected: entry.target },
        operation.operationId,
        { requestedAt: operation.submittedAt, observedAt },
      );
      if (
        resolution.kind === "stale" ||
        (resolution.kind === "advance" &&
          record.generation !== entry.generation)
      ) {
        await this.cancelTemporaryTabMutation(tabId, "context-changed");
        return { kind: "cancelled", reason: "context-changed" };
      }
      const confirmed = {
        ...(resolution.kind === "advance"
          ? advancedIncarnation(record, observedAt, "in-place")
          : {}),
        confirmedAssumedAt: observedAt,
        lastRefreshedAt: observedAt,
        pendingContinuityBoundary: null,
        ...(record.expirationSource === "exact" && resolution.kind !== "advance"
          ? {}
          : { expiresAt: null, expirationSource: "chained-timer" as const }),
      };
      await this.sessions.commit(
        (current) =>
          current.map((item) =>
            item.identitySlotKey === entry.target.identitySlotKey
              ? {
                  ...item,
                  ...confirmed,
                  tabIds: item.tabIds.filter((id) => id !== tabId),
                }
              : item,
          ),
        observedAt,
      );
      await this.cancelEntry(runtime, entry.alarmName);
      operationState.operations = operationState.operations.filter(
        (item) => item.operationId !== operation.operationId,
      );
      await this.operations.write(operationState);
      await this.browser.closeTemporaryTab(tabId);
      await this.reconcileAllMutation(observedAt);
      return { kind: "confirmed", profileName: entry.profileName };
    });
  }

  async cancelTemporaryTab(
    tabId: number,
    reason: RenewalAttentionReason = "context-changed",
  ): Promise<void> {
    return this.serializeMutation(() =>
      this.cancelTemporaryTabMutation(tabId, reason),
    );
  }

  private async cancelTemporaryTabMutation(
    tabId: number,
    reason: RenewalAttentionReason,
  ): Promise<void> {
    if (!this.operations) return;
    const state = await this.operations.read();
    const operation = state.operations.find(
      (item) => item.temporaryTabId === tabId,
    );
    if (!operation) return;
    state.operations = state.operations.filter(
      (item) => item.operationId !== operation.operationId,
    );
    await this.operations.write(
      renewalOperationStateOf(state.operations, [
        ...state.attention,
        renewalAttentionRecord({
          profileName: operation.runtimeEntry.profileName,
          target: operation.runtimeEntry.target,
          reason,
          recordedAt: this.now(),
        }),
      ]),
    );
    const runtime = await this.runtime.read();
    await this.cancelEntry(runtime, operation.runtimeEntry.alarmName);
    await this.browser?.closeTemporaryTab(tabId);
  }

  async status() {
    return this.operations?.read();
  }

  private async attention(
    entry: RenewalRuntimeEntry,
    reason: RenewalAttentionReason,
  ): Promise<void> {
    if (isLatchingRefusal(reason)) await this.latchRefusal(entry, reason);
    if (!this.operations) return;
    const state = await this.operations.read();
    await this.operations.write(
      renewalOperationStateOf(state.operations, [
        ...state.attention,
        renewalAttentionRecord({
          profileName: entry.profileName,
          target: entry.target,
          reason,
          recordedAt: this.now(),
        }),
      ]),
    );
  }

  private async recordRenewedHops(
    entry: RenewalRuntimeEntry,
    hops: ReadonlyArray<{
      targetIdentitySlotKey: IdentitySlotKey;
      renewedAt: number;
    }>,
  ): Promise<void> {
    if (hops.length === 0) return;
    try {
      const fresh = await this.browser!.observeFreshSnapshot();
      for (const hop of hops) {
        const row = fresh
          ? [fresh.current, ...fresh.otherSessions].find(
              (candidate) =>
                candidate?.slotKey === hop.targetIdentitySlotKey &&
                candidate.expiresAt !== null,
            )
          : null;
        const expiry = row?.expiresAt
          ? { expiresAt: row.expiresAt, expirationSource: "exact" as const }
          : {};
        await this.sessions.commit(
          (current) =>
            current.map((item) =>
              item.identitySlotKey === hop.targetIdentitySlotKey
                ? {
                    ...item,
                    confirmedAssumedAt: hop.renewedAt,
                    lastRefreshedAt: hop.renewedAt,
                    ...expiry,
                  }
                : item,
            ),
          hop.renewedAt,
        );
      }
    } catch (error) {
      this.note?.("RENEWAL_RECORD_FAILED", {
        profile: entry.profileName,
        code: "recording the hops it renewed",
        status: diagnosticErrorCategory(error),
      });
    }
  }

  private async recordInPlaceRenewal(
    entry: RenewalRuntimeEntry,
    renewedAt: number,
    issuedExpiresAt: number | null = null,
  ): Promise<RenewalExecutionResult> {
    let step = "observing what AWS now lists";
    try {
      return await this.recordRenewalSteps(
        entry,
        renewedAt,
        (named) => {
          step = named;
        },
        issuedExpiresAt,
      );
    } catch (error) {
      this.note?.("RENEWAL_RECORD_FAILED", {
        profile: entry.profileName,
        code: step,
        status: diagnosticErrorCategory(error),
      });
      const state = await this.runtime.read();
      await this.cancelEntry(state, entry.alarmName);
      await this.latchRefusal(entry, "renewal-ineffective");
      return { kind: "cancelled", reason: "renewal-ineffective" };
    }
  }

  private async recordRenewalSteps(
    entry: RenewalRuntimeEntry,
    renewedAt: number,
    reached: (step: string) => void,
    issuedExpiresAt: number | null = null,
  ): Promise<RenewalExecutionResult> {
    const fresh = await this.browser!.observeFreshSnapshot();
    reached("reading the record it renewed");
    const records = await this.sessions.read(renewedAt);
    const index = records.findIndex(
      (record) => record.identitySlotKey === entry.target.identitySlotKey,
    );
    const record = records[index];
    if (!record) {
      const state = await this.runtime.read();
      await this.cancelEntry(state, entry.alarmName);
      await this.attention(entry, "context-changed");
      return { kind: "cancelled", reason: "context-changed" };
    }
    const row = fresh
      ? [fresh.current, ...fresh.otherSessions].find(
          (candidate) =>
            candidate?.slotKey === entry.target.identitySlotKey &&
            candidate.expiresAt !== null,
        )
      : null;
    const expiry = row?.expiresAt
      ? { expiresAt: row.expiresAt, expirationSource: "exact" as const }
      : issuedExpiresAt !== null
        ? { expiresAt: issuedExpiresAt, expirationSource: "issued" as const }
        : {};
    const renewed = {
      confirmedAssumedAt: renewedAt,
      lastRefreshedAt: renewedAt,
      ...expiry,
    };
    reached("writing the renewal down");
    await this.sessions.commit(
      (current) =>
        current.map((item) =>
          item.identitySlotKey === entry.target.identitySlotKey
            ? { ...item, ...renewed }
            : item,
        ),
      renewedAt,
    );
    reached("arming the next one");
    const state = await this.runtime.read();
    await this.cancelEntry(state, entry.alarmName);
    await this.reconcileAllMutation(renewedAt);
    await this.browser!.announceRenewal?.(
      entry.target.identitySlotKey,
      entry.profileName,
    ).catch(() => undefined);
    return { kind: "confirmed", profileName: entry.profileName };
  }

  private async latchRefusal(
    entry: RenewalRuntimeEntry,
    reason: RenewalRefusal["reason"],
  ): Promise<void> {
    const state = await this.runtime.read();
    if (refusesRenewal(state.refusals, entry)) return;
    await this.runtime.write({
      ...state,
      refusals: [
        ...state.refusals,
        {
          target: entry.target,
          generation: entry.generation,
          configurationRevision: entry.configurationRevision,
          reason,
        },
      ].slice(-MAX_RENEWAL_REFUSALS),
    });
  }

  private async cancelOperationsForAlarm(
    alarmName: string,
    reason: RenewalAttentionReason,
  ): Promise<void> {
    if (!this.operations) return;
    const state = await this.operations.read();
    const tabs = state.operations
      .filter((item) => item.runtimeEntry.alarmName === alarmName)
      .map((item) => item.temporaryTabId);
    for (const tabId of tabs)
      await this.cancelTemporaryTabMutation(tabId, reason);
  }

  private async cancelInvalidOperations(
    active: Awaited<ReturnType<ConfigurationService["getActive"]>>,
    records: AwsSessionRecord[],
    paused: boolean,
    now: number,
  ): Promise<void> {
    if (!this.operations) return;
    const state = await this.operations.read();
    for (const operation of [...state.operations]) {
      const target =
        records.find(
          (item) =>
            item.identitySlotKey ===
            operation.runtimeEntry.target.identitySlotKey,
        ) ?? null;
      const valid = validateRenewalExecution(
        operation.runtimeEntry,
        active,
        target,
        paused,
      );
      if (!valid.ok || operation.expiresAt < now)
        await this.cancelTemporaryTabMutation(
          operation.temporaryTabId,
          operation.expiresAt < now
            ? "confirmation-timeout"
            : "context-changed",
        );
    }
  }
  private async serializeMutation<T>(operation: () => Promise<T>): Promise<T> {
    const mutation = this.mutationTail.then(operation, operation);
    this.mutationTail = mutation.then(
      () => undefined,
      () => undefined,
    );
    return mutation;
  }
  private snapshotIsFresh(snapshot: AwsSessionSnapshot): boolean {
    const age = this.now() - snapshot.observedAt;
    return age >= 0 && age <= FRESH_SNAPSHOT_MS;
  }
  private hasFreshExactExecutionEvidence(
    entry: RenewalRuntimeEntry,
    target: NonNullable<
      Awaited<ReturnType<ConfigurationService["getActive"]>>
    >["graph"]["profilesByName"][string],
    source: NonNullable<
      Awaited<ReturnType<ConfigurationService["getActive"]>>
    >["graph"]["profilesByName"][string],
    records: ReadonlyArray<AwsSessionRecord>,
    snapshot: AwsSessionSnapshot,
    profilesByName: Parameters<typeof declaredSourceMatcherOf>[0],
  ): boolean {
    const sourceMatcher = declaredSourceMatcherOf(
      profilesByName,
      target.profileName,
    );
    const sourceIsSwitchTarget = source.usable && !opensByProjectEntry(source);
    const entrySourceSlotKey =
      entry.sourceInstance === null
        ? null
        : sourceSlotKeyOf(entry.sourceInstance);
    const sourceRecords = records.filter(
      (record) =>
        record.identitySlotKey === entrySourceSlotKey &&
        record.status === "active" &&
        (!sourceIsSwitchTarget ||
          identifiedProfileName(record) === source.profileName) &&
        sourceMatcher !== null &&
        identityMatchesSourceMatcher(sourceMatcher, record.identity),
    );
    const rows = [snapshot.current, ...snapshot.otherSessions].filter(
      (row): row is NonNullable<typeof row> => row !== null,
    );
    const sourceRows = rows.filter(
      (row) =>
        row.slotKey === entrySourceSlotKey &&
        sourceMatcher !== null &&
        identityMatchesSourceMatcher(sourceMatcher, row.identity),
    );
    const targetRows = rows.filter(
      (row) =>
        row.slotKey === entry.target.identitySlotKey &&
        identityMatchesProfile(target, row.identity),
    );
    return (
      sourceRecords.length === 1 &&
      sourceRows.length === 1 &&
      targetRows.length === 1
    );
  }
  private nextUniqueId(reserved: ReadonlyArray<string>): string | null {
    const unavailable = new Set([...reserved, ...this.issuedIds]);
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const candidate = this.id();
      if (!unavailable.has(candidate)) {
        this.issuedIds.add(candidate);
        if (this.issuedIds.size > 512) {
          const oldest = this.issuedIds.values().next().value as
            | string
            | undefined;
          if (oldest) this.issuedIds.delete(oldest);
        }
        return candidate;
      }
    }
    return null;
  }
  private async cancelAllOperationsMutation(
    reason: RenewalAttentionReason,
  ): Promise<void> {
    if (!this.operations) return;
    const state = await this.operations.read();
    const operations = [...state.operations];
    if (operations.length === 0) return;
    state.operations = [];
    await this.operations.write(
      renewalOperationStateOf(state.operations, [
        ...state.attention,
        ...operations.map((operation) =>
          renewalAttentionRecord({
            profileName: operation.runtimeEntry.profileName,
            target: operation.runtimeEntry.target,
            reason,
            recordedAt: this.now(),
          }),
        ),
      ]),
    );
    for (const operation of operations)
      await this.browser?.closeTemporaryTab(operation.temporaryTabId);
  }
  private entry(
    revision: number,
    profileName: string,
    record: import("../domain/session").AwsSessionRecord,
    decision: Extract<
      ReturnType<typeof chooseRenewalSchedule>,
      { kind: "schedule" }
    >,
  ): RenewalRuntimeEntry {
    return {
      schemaVersion: RENEWAL_SCHEMA_VERSION,
      alarmName: renewalAlarmName(record.identitySlotKey),
      configurationRevision: revision,
      profileName,
      generation: record.generation,
      target: sessionInstanceRef(record),
      sourceInstance: sourceInstanceOf(record),
      targetTabIds: [...record.tabIds],
      scheduledAt: decision.fireAt,
      expiresAt: decision.expiresAt,
      source: decision.source,
    };
  }
  private async cancelEntry(
    state: RenewalRuntimeState,
    name: string,
  ): Promise<void> {
    await this.alarms.clear(name);
    state.entries = state.entries.filter((entry) => entry.alarmName !== name);
    await this.runtime.write(state);
  }
  private async cancelAll(state: RenewalRuntimeState): Promise<void> {
    await Promise.all(
      state.entries.map((entry) => this.alarms.clear(entry.alarmName)),
    );
    await this.runtime.write({
      ...emptyRenewalRuntime(),
      paused: state.paused,
    });
  }
}
