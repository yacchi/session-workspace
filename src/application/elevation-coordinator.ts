import type { ConfigurationService } from "./configuration-service";
import {
  evaluateDirectSwitch,
  identityMatchesProfile,
  namedByUnconfirmedLandings,
} from "./elevation-service";
import { sessionRouteLabel, type SessionRoute } from "../domain/session-route";
import type { SessionService } from "./session-service";
import {
  advancePendingTransition,
  createPendingTransition,
  observedTheUnchangedSource,
  recordSubmitVerification,
  type PendingTransition,
  type PendingTransitionFailureCode,
} from "../domain/transition";
import type { VerifiedRegularWindowRef } from "../domain/browsing-realm";
import type { ConsoleSwitchTokenSource } from "../domain/console-switch";
import type { DeadEnd } from "../domain/dead-end";
import { diagnosticErrorCategory } from "../domain/diagnostic-error-category";
import type {
  ProjectEntryLookup,
  ProjectEntryMaterial,
} from "../domain/project-entry";
import {
  canIssueSession,
  CONSOLE_HOME_URL,
  MAX_AWS_SESSIONS,
} from "../domain/console-federation";
import type { PendingTransitionRepository } from "../infrastructure/transition-repository";
import { attemptReport } from "../infrastructure/storage-areas";
import type { ConsoleSwitchPayload } from "../shared/messages";
import {
  differentiatorOf,
  instanceSourceRef,
  landingWitnessFrom,
  occupantOf,
  sessionBindingMismatch,
  sessionInstanceRef,
  listedSlotOccupancy,
  reportedSlotOccupancy,
  type ConfirmedTransitionTarget,
  type IdentitySlotKey,
  type ObservedIdentity,
  type SessionInstanceRef,
  type SlotOccupancy,
  identifiedProfileName,
} from "../domain/session";
import {
  createProviderDiagnosticEvent,
  type ProviderDiagnosticDetailKey,
  type ProviderDiagnosticLevel,
  type ProviderDiagnosticsSink,
} from "../domain/provider-diagnostics";
import type { SwitchRoleContentDiagnosticRequest } from "../shared/messages";
import type { ChromeStorageUiSettingsRepository } from "../infrastructure/ui-settings-repository";

const IDENTITY_CENTER_ROOTED: ReadonlySet<SessionRoute["entry"]> = new Set([
  "assignment",
  "assumed-from-assignment",
]);

const grantingStrategyOf = (
  route: SessionRoute,
): "issue" | "post-from-declared" | "as-configured" =>
  route.entry === "project" ||
  route.entry === "assignment" ||
  (route.entry === "assumed-from-assignment" && (route.hops ?? 0) <= 1)
    ? "issue"
    : route.entry === "assumed-from-assignment"
      ? "post-from-declared"
      : "as-configured";

const issueShapeOf = (route: SessionRoute): IssueShape | undefined =>
  route.entry === "assignment"
    ? "assignment"
    : route.entry === "assumed-from-assignment" && route.hops === 1
      ? "assumed"
      : undefined;

type ReplaceOrder = "issue-first" | "sign-out-first";

export const SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID = "switch-role";

export interface ConsoleSwitchTab {
  tabId: number;
  opened: boolean;
  postToSlotKey?: IdentitySlotKey | null;
}
export interface ConsoleTabRefusal {
  refusedBecause: "CONSOLE_SOURCE_SESSION_UNAVAILABLE";
}
export const isConsoleTabRefusal = (
  value: ConsoleSwitchTab | ConsoleTabRefusal | null,
): value is ConsoleTabRefusal => value !== null && "refusedBecause" in value;
export type ConsoleSwitchDispatch =
  | {
      ok: true;
      submittedAt: number;
      tokenSource?: ConsoleSwitchTokenSource;
      landedTabId?: number | null;
      postedFromSlotKey?: IdentitySlotKey | null;
    }
  | { ok: false; code: PendingTransitionFailureCode };

export interface DeadEndLanding {
  tabId: number;
  destination: string;
}

export interface ElevationBrowser {
  deadEndOfTab?(tabId: number): Promise<DeadEnd | null>;
  resolveConsoleTab(
    sourceIdentitySlotKey: IdentitySlotKey | null,
    preferredSourceSlotKey?: IdentitySlotKey | null,
  ): Promise<ConsoleSwitchTab | ConsoleTabRefusal | null>;
  submitConsoleSwitch(
    tabId: number,
    payload: ConsoleSwitchPayload,
    postToSlotKey?: IdentitySlotKey | null,
    landing?: DeadEndLanding,
  ): Promise<ConsoleSwitchDispatch>;
  issueConsoleSession?(
    payload: ConsoleSessionIssueRequest,
    speculation?: ConsoleSessionIssueSpeculation,
  ): Promise<ConsoleSessionIssueDispatch | null>;
  speculateConsoleSessionIssue?(
    request: ConsoleSessionIssueSpeculationRequest,
  ): ConsoleSessionIssueSpeculation | null;
  lookUpProjectEntry?(target: {
    accountRef: string;
    roleName: string;
  }): Promise<ProjectEntryLookup>;
  openProjectEntry?(
    payload: ProjectEntryOpenRequest,
  ): Promise<ConsoleSessionIssueDispatch | null>;
  canIssueConsoleSession?(profileName: string): Promise<boolean>;
  connectionMissing?(profileName: string): Promise<boolean>;
  identityCenterRegion?(profileName: string): Promise<string | null>;
  observeSessions?(): Promise<boolean>;
  arriveAtConsoleSession?(
    payload: ConsoleSessionArrivalRequest,
  ): Promise<ConsoleSessionArrivalDispatch | null>;
  returnToBasis?(
    sourceWindow: VerifiedRegularWindowRef | null,
  ): Promise<ConsoleSessionArrivalDispatch | null>;

  tabsOfSlot?(slotKey: IdentitySlotKey): Promise<{ id: number; url: string }[]>;
  activeTabIn?(
    sourceWindow: VerifiedRegularWindowRef,
  ): Promise<{ id: number; url: string } | null>;
  signOutSlot?(slotKey: IdentitySlotKey): Promise<boolean>;
  carryTabs?(
    tabs: readonly { id: number; url: string }[],
    differentiator: string,
  ): Promise<number>;
}

export interface ConsoleSessionArrivalRequest extends ConsoleSwitchPayload {
  sourceWindow: VerifiedRegularWindowRef | null;
  intoTab?: number;
  landing?: DeadEndLanding;
}

export type ConsoleSessionIssueSpeculationRequest = Pick<
  ConsoleSessionIssueRequest,
  | "targetProfileName"
  | "accountRef"
  | "roleName"
  | "identityCenterBase"
  | "roleSessionName"
  | "shape"
>;

export interface ConsoleSessionIssueSpeculation {
  abort(): void;
}

export interface ConsoleSessionIssueRequest extends ConsoleSwitchPayload {
  identityCenterBase: { accountId: string; roleName: string } | null;
  roleSessionName: string | null;
  sourceWindow: VerifiedRegularWindowRef | null;
  quietly?: boolean;
  replacing?: { intoTab: number | null };
  landing?: DeadEndLanding;
  shape?: IssueShape;
}

export interface ProjectEntryOpenRequest extends ConsoleSessionIssueRequest {
  projectEntry: ProjectEntryMaterial;
}

export type IssueShape = "assignment" | "assumed";

export type IssuedRoute = IssueShape | "project";

export type ConsoleSessionIssueDispatch =
  | {
      ok: true;
      tabId: number | null;
      issuedAt: number;
      expiresAt?: number | null;
      route?: IssuedRoute;
      opener?: ConsoleSessionOpener;
    }
  | { ok: false; code: PendingTransitionFailureCode };

export type ConsoleSessionOpener =
  | "portal-shortcut"
  | "credentials"
  | "project-entry";

export type ConsoleSessionArrivalDispatch =
  | {
      ok: true;
      tabId: number;
      arrivedAt: number;
      openedTab: boolean;
      differentiator?: string;
    }
  | { ok: false; code: PendingTransitionFailureCode };

export type ReissueResult =
  | { ok: true; expiresAt: number | null }
  | { ok: false; code: PendingTransitionFailureCode };

export type StartElevationResult =
  | {
      ok: true;
      transition: PendingTransition;
      openedConsoleTab: boolean;
    }
  | { ok: false; code: PendingTransitionFailureCode };

export interface FreshConsoleIdentityEvidence {
  tabId: number;
  identitySlotKey: IdentitySlotKey;
  identity: ObservedIdentity;
  observedAt: number;
}

export interface DirectSwitchRequest {
  targetProfileName: string;
  replaceSlotKey: IdentitySlotKey | null;
  sourceWindow: VerifiedRegularWindowRef | null;
  deadEndTabId?: number;
}

export class ElevationCoordinator {
  constructor(
    private readonly configuration: ConfigurationService,
    private readonly sessions: SessionService,
    private readonly transitions: PendingTransitionRepository,
    private readonly browser: ElevationBrowser,
    private readonly now: () => number = Date.now,
    private readonly id: () => string = () => crypto.randomUUID(),
    private readonly settings?: ChromeStorageUiSettingsRepository,
    private readonly diagnostics?: ProviderDiagnosticsSink,
  ) {}

  private async destinationRegion(
    region: string | null,
    route: SessionRoute,
    profileName: string,
  ): Promise<string | null> {
    if (region) return region;
    if (!IDENTITY_CENTER_ROOTED.has(route.entry)) return null;
    try {
      return (await this.browser.identityCenterRegion?.(profileName)) ?? null;
    } catch {
      return null;
    }
  }

  private async sameAccountSwitchingEnabled(): Promise<boolean> {
    try {
      const read = await this.settings?.read();
      return read?.settings.sameAccountSwitching ?? true;
    } catch {
      return true;
    }
  }

  private async connectionMissing(profileName: string): Promise<boolean> {
    try {
      return (await this.browser.connectionMissing?.(profileName)) ?? false;
    } catch {
      return false;
    }
  }

  private async issuingRefusal(
    profileName: string,
  ): Promise<"SESSION_ISSUE_NO_CONNECTION" | "SOURCE_IDENTITY_UNAVAILABLE"> {
    if (await this.connectionMissing(profileName)) {
      return "SESSION_ISSUE_NO_CONNECTION";
    }
    return "SOURCE_IDENTITY_UNAVAILABLE";
  }

  private async occupancyBeforeInstruction(): Promise<SlotOccupancy | null> {
    return (await this.lookBeforeInstruction())
      ? this.listedOccupancy(null)
      : null;
  }

  private async lookBeforeInstruction(): Promise<boolean> {
    return !this.browser.observeSessions || this.browser.observeSessions();
  }

  private listedOccupancy(
    except: IdentitySlotKey | null,
  ): SlotOccupancy | null {
    return listedSlotOccupancy(
      this.sessions.latestSnapshot(),
      this.sessions
        .records()
        .filter((record) => record.identitySlotKey !== except),
    );
  }

  private note(
    code: string,
    detail: Partial<Record<ProviderDiagnosticDetailKey, string | number>>,
    level: ProviderDiagnosticLevel = "error",
  ): void {
    const event = createProviderDiagnosticEvent({
      at: this.now(),
      providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
      area: "switch",
      level,
      code,
      detail,
    });
    attemptReport(() => this.diagnostics?.append(event));
  }

  private refuse(
    targetProfileName: string,
    code: PendingTransitionFailureCode,
  ): { ok: false; code: PendingTransitionFailureCode } {
    this.note("SWITCH_ROLE_START_REFUSED", {
      profile: targetProfileName,
      code,
    });
    return { ok: false, code };
  }

  private async projectEntryFor(
    targetProfileName: string,
    target: { accountRef: string; roleName: string },
  ): Promise<
    | { ok: true; material: ProjectEntryMaterial }
    | { ok: false; code: PendingTransitionFailureCode }
  > {
    if (!this.browser.lookUpProjectEntry)
      return this.refuse(targetProfileName, "TARGET_PROFILE_UNUSABLE");
    const lookup: ProjectEntryLookup = await this.browser
      .lookUpProjectEntry({
        accountRef: target.accountRef,
        roleName: target.roleName,
      })
      .catch((error: unknown) => ({
        kind: "unavailable" as const,
        status: diagnosticErrorCategory(error),
      }));
    if (lookup.kind === "listed")
      return { ok: true, material: lookup.material };
    if (lookup.kind === "not-listed") {
      this.note(
        "PROJECT_ENTRY_NOT_LISTED",
        { profile: targetProfileName },
        "info",
      );
      return this.refuse(targetProfileName, "TARGET_PROFILE_UNUSABLE");
    }
    this.note("PROJECT_ENTRY_UNAVAILABLE", {
      profile: targetProfileName,
      status: lookup.status,
    });
    return this.refuse(targetProfileName, "PROJECT_ENTRY_UNAVAILABLE");
  }

  async canReissue(targetProfileName: string): Promise<boolean> {
    if (!(await this.browser.canIssueConsoleSession?.(targetProfileName)))
      return false;
    const active = await this.configuration.getActive();
    if (!active) return false;
    const option = evaluateDirectSwitch(
      active,
      targetProfileName,
      this.sessions.records(),
      this.sessions.visibleSlotKeys(),
      await this.sameAccountSwitchingEnabled(),
    );
    if (!option) return false;
    if (grantingStrategyOf(option.route) === "post-from-declared") return false;
    return Boolean(option.canContinue);
  }

  async reissue(targetProfileName: string): Promise<ReissueResult> {
    const active = await this.configuration.getActive();
    if (!active)
      return this.refuse(targetProfileName, "CONFIGURATION_UNAVAILABLE");
    const evaluated = evaluateDirectSwitch(
      active,
      targetProfileName,
      this.sessions.records(),
      this.sessions.visibleSlotKeys(),
      await this.sameAccountSwitchingEnabled(),
    );
    if (!evaluated)
      return this.refuse(targetProfileName, "TARGET_NOT_CONFIGURED");
    if (grantingStrategyOf(evaluated.route) === "post-from-declared")
      return this.refuse(targetProfileName, "TARGET_NOT_CONFIGURED");
    const option = {
      ...evaluated,
      region: await this.destinationRegion(
        evaluated.region,
        evaluated.route,
        targetProfileName,
      ),
    };
    if (!option.canContinue)
      return this.refuse(
        targetProfileName,
        option.failureCode ?? "TARGET_PROFILE_UNUSABLE",
      );
    const entry =
      option.route.entry === "project"
        ? await this.projectEntryFor(targetProfileName, option)
        : null;
    if (entry && !entry.ok) return entry;
    const opening = entry
      ? { ...option, projectEntry: entry.material }
      : option;
    const issued = await this.issue(
      { ...opening, quietly: true },
      active.revision,
      null,
    );
    if (!issued) return { ok: false, code: "TARGET_NOT_CONFIGURED" };
    if (!issued.ok) return issued;
    return {
      ok: true,
      expiresAt: issued.transition.issuedExpiresAt ?? null,
    };
  }

  async startDirect(
    targetProfileName: string,
    replaceSlotKey: IdentitySlotKey | null = null,
    sourceWindow: VerifiedRegularWindowRef | null = null,
    deadEndTabId: number | null = null,
  ): Promise<StartElevationResult> {
    const active = await this.configuration.getActive();
    if (!active)
      return this.refuse(targetProfileName, "CONFIGURATION_UNAVAILABLE");
    if (this.sessions.getWorkspace()?.multiSessionState === "disabled") {
      await this.browser.observeSessions?.();
      if (this.sessions.getWorkspace()?.multiSessionState === "disabled")
        return this.refuse(targetProfileName, "MULTI_SESSION_DISABLED");
    }
    const sameAccountFallback = await this.sameAccountSwitchingEnabled();
    const landings = await this.transitions.readAll(this.now());
    const evaluateNow = () =>
      evaluateDirectSwitch(
        active,
        targetProfileName,
        namedByUnconfirmedLandings(
          this.sessions.records(),
          landings,
          active.graph.profilesByName,
        ),
        this.sessions.visibleSlotKeys(),
        sameAccountFallback,
      );
    let evaluated = evaluateNow();
    if (
      evaluated?.canContinue &&
      evaluated.route.entry === "chain" &&
      !replaceSlotKey &&
      evaluated.sourceChoice !== "declared-source" &&
      this.browser.observeSessions
    ) {
      await this.browser.observeSessions();
      evaluated = evaluateNow();
    }
    if (!evaluated)
      return this.refuse(targetProfileName, "TARGET_NOT_CONFIGURED");
    if (!evaluated.canContinue)
      return this.refuse(
        targetProfileName,
        evaluated.failureCode ?? "TARGET_PROFILE_UNUSABLE",
      );
    const landing =
      deadEndTabId === null
        ? null
        : await this.deadEndLanding(deadEndTabId, evaluated.accountRef);
    if (deadEndTabId !== null && landing === null)
      return this.refuse(targetProfileName, "CONSOLE_SWITCH_TARGET_INVALID");
    const option = {
      ...evaluated,
      region:
        landing && landing.destination !== CONSOLE_HOME_URL
          ? evaluated.region
          : await this.destinationRegion(
              evaluated.region,
              evaluated.route,
              targetProfileName,
            ),
    };
    const projectRoot = option.route.entry === "project";
    const strategy = grantingStrategyOf(option.route);
    if (replaceSlotKey) {
      const held = this.sessions
        .records()
        .find((record) => record.identitySlotKey === replaceSlotKey);
      if (
        held?.status === "active" &&
        identityMatchesProfile(option, held.identity)
      ) {
        this.note(
          "SWITCH_ROLE_REPLACE_SKIPPED_SAME_ROLE",
          {
            profile: option.targetProfileName,
            slot: differentiatorOf(replaceSlotKey) ?? replaceSlotKey,
          },
          "info",
        );
        replaceSlotKey = null;
      }
    }
    let carrying: { id: number; url: string }[] = [];
    let reader: { id: number; url: string } | null = null;
    if (replaceSlotKey) {
      const canIssue = projectRoot
        ? true
        : strategy === "post-from-declared"
          ? false
          : ((await this.browser.canIssueConsoleSession?.(targetProfileName)) ??
            false);
      if (strategy === "issue" && !canIssue)
        return this.refuse(
          targetProfileName,
          await this.issuingRefusal(targetProfileName),
        );
      const grantedWithoutPosting =
        option.sourceChoice === "declared-source" || canIssue;
      if (!grantedWithoutPosting) {
        this.note(
          "SWITCH_ROLE_REPLACE_SOURCE_UNDECLARED",
          { profile: option.targetProfileName, via: option.sourceChoice },
          "info",
        );
        return this.refuse(
          targetProfileName,
          "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
        );
      }
      carrying = (await this.browser.tabsOfSlot?.(replaceSlotKey)) ?? [];
      const front = sourceWindow
        ? ((await this.browser.activeTabIn?.(sourceWindow)) ?? null)
        : null;
      if (front && carrying.some((tab) => tab.id === front.id)) {
        reader = front;
      }
    }
    const readerId = reader?.id;
    const others = carrying.filter((tab) => tab.id !== readerId);
    const posts =
      strategy === "post-from-declared" ||
      (strategy === "as-configured" &&
        !replaceSlotKey &&
        option.sourceChoice !== "none");
    const shape = issueShapeOf(option.route);
    const speculation =
      strategy === "issue" &&
      shape !== undefined &&
      !this.sessions
        .records()
        .some(
          (record) =>
            record.status === "active" &&
            identityMatchesProfile(option, record.identity),
        )
        ? (this.browser.speculateConsoleSessionIssue?.({
            targetProfileName: option.targetProfileName,
            accountRef: option.accountRef,
            roleName: option.roleName,
            identityCenterBase: option.identityCenterBase,
            roleSessionName: option.roleSessionName,
            shape,
          }) ?? null)
        : null;
    try {
      const looked = posts ? null : await this.lookBeforeInstruction();
      let seen =
        looked === null
          ? undefined
          : {
              all: looked ? this.listedOccupancy(null) : null,
              replaced: looked ? this.listedOccupancy(replaceSlotKey) : null,
            };
      const arrived = await this.arrive(
        option,
        active.revision,
        sourceWindow,
        others,
        seen?.all,
        replaceSlotKey ? { slotKey: replaceSlotKey, carrying, reader } : null,
        landing,
      );
      if (arrived) return arrived;
      const entry = projectRoot
        ? await this.projectEntryFor(targetProfileName, option)
        : null;
      if (entry && !entry.ok) return entry;
      const opening = entry
        ? { ...option, projectEntry: entry.material }
        : option;
      const post = (): Promise<StartElevationResult> => {
        this.note(
          "SWITCH_ROLE_POSTING",
          {
            profile: option.targetProfileName,
            via: option.sourceChoice,
            route: sessionRouteLabel(option.route),
          },
          "info",
        );
        return this.submitFromConsole(
          {
            configurationRevision: active.revision,
            sourceProfileName: null,
            targetProfileName: option.targetProfileName,
            sourceIdentitySlotKey: null,
            preferredSourceSlotKey: option.preferredSourceSlotKey,
            carryTabs: carrying,
            region: option.region,
          },
          option.accountRef,
          option.roleName,
          option.displayName,
          option.color,
          landing,
        );
      };
      const postReplacing = async (): Promise<StartElevationResult> => {
        if (replaceSlotKey) {
          this.noteReplacing(option, carrying, "sign-out-first");
          await this.leaveReplaced(replaceSlotKey);
        }
        return post();
      };
      if (strategy === "post-from-declared") {
        return option.sourceChoice === "declared-source"
          ? postReplacing()
          : this.refuse(
              targetProfileName,
              "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
            );
      }
      if (posts) {
        return post();
      }
      const order = replaceSlotKey ? this.replaceOrderOf(looked) : null;
      if (replaceSlotKey && order) {
        this.noteReplacing(option, carrying, order);
      }
      if (replaceSlotKey && order === "sign-out-first") {
        const left = await this.leaveReplaced(replaceSlotKey);
        if (left === "held" || left === "failed") {
          return this.refuse(
            targetProfileName,
            "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
          );
        }
        if (left === "left") {
          const fresh = this.listedOccupancy(null);
          seen = { all: fresh, replaced: fresh };
        }
      }
      const before =
        replaceSlotKey && seen && this.browser.observeSessions !== undefined
          ? order === "issue-first"
            ? seen.all
            : seen.replaced
          : null;
      const quietly = before !== null && reader === null && carrying.length > 0;
      const issued = await this.issue(
        quietly
          ? { ...opening, quietly: true }
          : replaceSlotKey
            ? { ...opening, replacing: { intoTab: reader?.id ?? null } }
            : landing
              ? { ...opening, landing }
              : opening,
        active.revision,
        sourceWindow,
        others,
        seen?.all,
        speculation ?? undefined,
      );
      if (issued) {
        const landed =
          before !== null && issued.ok
            ? await this.landListedIssue(
                option,
                others,
                before,
                issued.transition,
                order,
              )
            : false;
        if (replaceSlotKey && order === "issue-first" && issued.ok) {
          if (landed) {
            await this.leaveReplaced(replaceSlotKey);
          } else {
            this.note(
              "SWITCH_ROLE_REPLACE_KEPT",
              {
                profile: option.targetProfileName,
                slot: differentiatorOf(replaceSlotKey) ?? replaceSlotKey,
              },
              "info",
            );
          }
        }
        return issued;
      }
      if (projectRoot)
        return this.refuse(targetProfileName, "TARGET_PROFILE_UNUSABLE");
      if (strategy === "issue")
        return this.refuse(
          targetProfileName,
          await this.issuingRefusal(targetProfileName),
        );
      return order === "issue-first" ? postReplacing() : post();
    } finally {
      speculation?.abort();
    }
  }

  private async deadEndLanding(
    tabId: number,
    accountRef: string,
  ): Promise<DeadEndLanding | null> {
    const deadEnd = (await this.browser.deadEndOfTab?.(tabId)) ?? null;
    if (deadEnd === null) return null;
    if (deadEnd.accountId !== null && deadEnd.accountId !== accountRef)
      return null;
    return { tabId, destination: deadEnd.destination };
  }

  private async arrive(
    option: {
      targetProfileName: string;
      accountRef: string;
      roleName: string;
      displayName: string | null;
      color: string | null;
      region: string | null;
    },
    configurationRevision: number,
    sourceWindow: VerifiedRegularWindowRef | null,
    carrying: readonly { id: number; url: string }[] = [],
    seen?: SlotOccupancy | null,
    leaving: {
      slotKey: IdentitySlotKey;
      carrying: readonly { id: number; url: string }[];
      reader: { id: number; url: string } | null;
    } | null = null,
    landing: DeadEndLanding | null = null,
  ): Promise<StartElevationResult | null> {
    const intoTab = leaving?.reader?.id;
    if (!this.browser.arriveAtConsoleSession) return null;
    const dispatch = await this.browser.arriveAtConsoleSession({
      transitionId: this.id(),
      targetProfileName: option.targetProfileName,
      accountRef: option.accountRef,
      roleName: option.roleName,
      displayName: option.displayName,
      color: option.color,
      region: option.region,
      sourceWindow,
      ...(intoTab === undefined ? {} : { intoTab }),
      ...(landing === null ? {} : { landing }),
    });
    if (dispatch === null) return null;

    const occupancyBefore =
      seen === undefined ? await this.occupancyBeforeInstruction() : seen;
    let transition: PendingTransition;
    try {
      transition = createPendingTransition({
        transitionId: this.id(),
        configurationRevision,
        sourceProfileName: null,
        targetProfileName: option.targetProfileName,
        sourceIdentitySlotKey: null,
        origin: "switch",
        accountRef: option.accountRef,
        roleName: option.roleName,
        requestedAt: this.now(),
        occupancyBefore,
      });
    } catch {
      return this.refuse(option.targetProfileName, "TARGET_PROFILE_UNUSABLE");
    }
    await this.transitions.save(transition, this.now());
    if (!dispatch.ok) {
      transition = advancePendingTransition(transition, "manual_fallback", {
        failureCode: dispatch.code,
      });
      await this.transitions.save(transition, this.now());
      this.note("CONSOLE_SESSION_ARRIVAL_REFUSED", {
        profile: option.targetProfileName,
        code: dispatch.code,
      });
      return { ok: false, code: dispatch.code };
    }
    if (carrying.length > 0 && dispatch.differentiator)
      await this.browser.carryTabs?.(carrying, dispatch.differentiator);
    transition = advancePendingTransition(transition, "console_tab_selected", {
      consoleTabId: dispatch.tabId,
    });
    await this.transitions.save(transition, this.now());
    transition = this.submitted(
      transition,
      dispatch.arrivedAt,
      dispatch.tabId,
      null,
    );
    await this.transitions.save(transition, this.now());
    this.note(
      "CONSOLE_SESSION_ARRIVED",
      { profile: option.targetProfileName, tabId: dispatch.tabId },
      "info",
    );
    if (
      leaving &&
      dispatch.differentiator !== undefined &&
      dispatch.differentiator !== differentiatorOf(leaving.slotKey)
    ) {
      this.noteReplacing(option, leaving.carrying, "issue-first");
      await this.leaveReplaced(leaving.slotKey);
    }
    return { ok: true, transition, openedConsoleTab: dispatch.openedTab };
  }

  async returnToBasis(
    sourceWindow: VerifiedRegularWindowRef | null = null,
  ): Promise<{ ok: true; tabId: number } | { ok: false; code: string }> {
    if (!this.browser.returnToBasis)
      return { ok: false, code: "ADAPTER_UNSUPPORTED" };
    const dispatch = await this.browser.returnToBasis(sourceWindow);
    if (dispatch === null) return { ok: false, code: "ADAPTER_UNSUPPORTED" };
    if (!dispatch.ok) {
      this.note("CONSOLE_RETURN_TO_BASIS_REFUSED", { code: dispatch.code });
      return { ok: false, code: dispatch.code };
    }
    this.note("CONSOLE_RETURNED_TO_BASIS", { tabId: dispatch.tabId }, "info");
    return { ok: true, tabId: dispatch.tabId };
  }

  private async issue(
    option: {
      targetProfileName: string;
      accountRef: string;
      roleName: string;
      displayName: string | null;
      color: string | null;
      identityCenterBase: { accountId: string; roleName: string } | null;
      roleSessionName: string | null;
      region: string | null;
      route: SessionRoute;
      quietly?: boolean;
      replacing?: { intoTab: number | null };
      landing?: DeadEndLanding;
      projectEntry?: ProjectEntryMaterial;
    },
    configurationRevision: number,
    sourceWindow: VerifiedRegularWindowRef | null,
    carrying: readonly { id: number; url: string }[] = [],
    seen?: SlotOccupancy | null,
    speculation?: ConsoleSessionIssueSpeculation,
  ): Promise<StartElevationResult | null> {
    if (
      option.projectEntry
        ? !this.browser.openProjectEntry
        : !this.browser.issueConsoleSession
    )
      return null;
    const requestedAt = this.now();
    const occupancyBefore =
      seen === undefined ? await this.occupancyBeforeInstruction() : seen;
    const shape = issueShapeOf(option.route);
    const payload: ConsoleSessionIssueRequest = {
      transitionId: this.id(),
      targetProfileName: option.targetProfileName,
      accountRef: option.accountRef,
      roleName: option.roleName,
      displayName: option.displayName,
      color: option.color,
      identityCenterBase: option.identityCenterBase,
      roleSessionName: option.roleSessionName,
      region: option.region,
      sourceWindow,
      ...(option.quietly ? { quietly: true } : {}),
      ...(option.replacing ? { replacing: option.replacing } : {}),
      ...(option.landing ? { landing: option.landing } : {}),
      ...(shape ? { shape } : {}),
    };
    const dispatch = await (option.projectEntry
      ? this.browser.openProjectEntry?.({
          ...payload,
          projectEntry: option.projectEntry,
        })
      : speculation
        ? this.browser.issueConsoleSession?.(payload, speculation)
        : this.browser.issueConsoleSession?.(payload));
    if (!dispatch) return null;

    let step = "creating the transition";
    let transition: PendingTransition;
    try {
      transition = createPendingTransition({
        transitionId: this.id(),
        configurationRevision,
        sourceProfileName: null,
        targetProfileName: option.targetProfileName,
        sourceIdentitySlotKey: null,
        origin: "issue",
        accountRef: option.accountRef,
        roleName: option.roleName,
        requestedAt,
        occupancyBefore,
        carryTabs: carrying,
        issuedExpiresAt: dispatch.ok ? (dispatch.expiresAt ?? null) : null,
      });
    } catch {
      return this.refuse(option.targetProfileName, "TARGET_PROFILE_UNUSABLE");
    }
    try {
      step = "recording the request";
      await this.transitions.save(transition, this.now());
      if (!dispatch.ok) {
        transition = advancePendingTransition(transition, "manual_fallback", {
          failureCode: dispatch.code,
        });
        await this.transitions.save(transition, this.now());
        this.note("CONSOLE_SESSION_ISSUE_REFUSED", {
          profile: option.targetProfileName,
          code: dispatch.code,
        });
        return { ok: false, code: dispatch.code };
      }
      step = "recording the destination";
      transition = advancePendingTransition(
        transition,
        "console_tab_selected",
        {
          consoleTabId: dispatch.tabId,
        },
      );
      await this.transitions.save(transition, this.now());
      step = "recording the submission";
      transition = advancePendingTransition(transition, "switch_submitted");
      transition = recordSubmitVerification(
        transition,
        null,
        Math.min(
          Math.max(dispatch.issuedAt, transition.requestedAt),
          transition.expiresAt - 1,
        ),
      );
      await this.transitions.save(transition, this.now());
      this.note(
        "CONSOLE_SESSION_ISSUED",
        {
          profile: option.targetProfileName,
          route: dispatch.route ?? "unknown",
          via: dispatch.opener ?? "unknown",
          tabId: dispatch.tabId ?? "none",
        },
        "info",
      );
      return {
        ok: true,
        transition,
        openedConsoleTab: dispatch.tabId !== null,
      };
    } catch (error) {
      this.note("CONSOLE_SESSION_ISSUE_FAILED", {
        profile: option.targetProfileName,
        phase: step,
        status: diagnosticErrorCategory(error),
      });
      return { ok: false, code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED" };
    }
  }

  private async landListedIssue(
    option: { targetProfileName: string },
    carrying: readonly { id: number; url: string }[],
    before: SlotOccupancy,
    transition: PendingTransition,
    order: ReplaceOrder | null,
  ): Promise<boolean> {
    const unknown = (): false => {
      this.note(
        "CONSOLE_SESSION_LANDING_UNKNOWN",
        { profile: option.targetProfileName },
        "info",
      );
      return false;
    };
    if (!(await this.browser.observeSessions?.())) return unknown();
    const active = await this.configuration.getActive();
    const profile = active?.graph.profilesByName[option.targetProfileName];
    const after = listedSlotOccupancy(
      this.sessions.latestSnapshot(),
      this.sessions.records(),
    );
    if (!after) return unknown();
    const landed = profile
      ? this.sessions
          .records()
          .find(
            (record) =>
              record.status === "active" &&
              occupantOf(before, record.identitySlotKey) === null &&
              identityMatchesProfile(profile, record.identity),
          )
      : undefined;
    if (!landed) return unknown();
    const witness = landingWitnessFrom(before, after, landed.identitySlotKey);
    if (!witness) return unknown();
    const differentiator = differentiatorOf(landed.identitySlotKey);
    if (differentiator && carrying.length > 0)
      await this.browser.carryTabs?.(carrying, differentiator);
    const confirmation = this.sessions.confirmTransition(
      { kind: "landing", identitySlotKey: landed.identitySlotKey, witness },
      {
        targetProfileName: option.targetProfileName,
        credentialSourceProfileName: null,
        credentialSourceSlotKey: null,
        credentialOrigin: "issue",
        transitionId: transition.transitionId,
        confirmedAssumedAt: this.now(),
      },
      {
        requestedAt: transition.requestedAt,
        observedAt: this.now(),
        sessionId: landed.sessionId,
        identity: landed.identity,
      },
    );
    await this.transitions.remove(transition.transitionId);
    if (confirmation.kind === "stale") {
      this.note(
        "CONSOLE_SESSION_LANDING_REFUSED",
        {
          profile: option.targetProfileName,
          slot: differentiator ?? landed.identitySlotKey,
          code: confirmation.reason,
        },
        "info",
      );
      return false;
    }
    this.note(
      "CONSOLE_SESSION_LANDED",
      {
        profile: option.targetProfileName,
        slot: differentiator ?? landed.identitySlotKey,
        count: carrying.length,
        ...(order ? { order } : {}),
        observedBefore: witness.beforeObservedAt,
        observedAfter: witness.afterObservedAt,
      },
      "info",
    );
    return true;
  }

  private replaceOrderOf(looked: boolean | null): ReplaceOrder {
    const count = looked
      ? (this.sessions.latestSnapshot()?.awsReportedSessionCount ?? null)
      : null;
    return count !== null &&
      !canIssueSession({ sessionCount: count, capacity: MAX_AWS_SESSIONS })
      ? "sign-out-first"
      : "issue-first";
  }

  private noteReplacing(
    option: { targetProfileName: string },
    carrying: readonly { id: number; url: string }[],
    order: ReplaceOrder,
  ): void {
    this.note(
      "SWITCH_ROLE_REPLACING",
      { profile: option.targetProfileName, count: carrying.length, order },
      "info",
    );
  }

  private async leaveReplaced(
    slotKey: IdentitySlotKey,
  ): Promise<"left" | "held" | "unconfirmed" | "failed"> {
    const acted = await Promise.resolve(this.browser.signOutSlot?.(slotKey))
      .then((answer) => answer ?? false)
      .catch(() => false);
    const slot = differentiatorOf(slotKey) ?? slotKey;
    const read = await Promise.resolve(this.browser.observeSessions?.())
      .then((answer) => answer ?? false)
      .catch(() => false);
    const snapshot = read ? this.sessions.latestSnapshot() : null;
    if (!snapshot?.enumerated) {
      this.note("SWITCH_ROLE_REPLACE_SIGN_OUT_UNCONFIRMED", {
        slot,
        code: acted ? "LISTING_UNREADABLE" : "SIGN_OUT_UNANSWERED",
      });
      return acted ? "unconfirmed" : "failed";
    }
    const held = [snapshot.current, ...snapshot.otherSessions].some(
      (row) => row?.slotKey === slotKey,
    );
    if (held) {
      this.note("SWITCH_ROLE_REPLACE_SIGN_OUT_UNCONFIRMED", {
        slot,
        code: "AWS_STATE_UNCONFIRMED",
      });
      return "held";
    }
    this.sessions.confirmDeactivate(slotKey, this.now());
    this.note("SWITCH_ROLE_REPLACE_SIGNED_OUT", { slot }, "info");
    return "left";
  }

  private async submitFromConsole(
    input: {
      configurationRevision: number;
      sourceProfileName: string | null;
      targetProfileName: string;
      sourceIdentitySlotKey: IdentitySlotKey | null;
      preferredSourceSlotKey?: IdentitySlotKey | null;
      carryTabs?: readonly { id: number; url: string }[];
      region: string | null;
    },
    accountRef: string,
    roleName: string,
    displayName: string | null,
    color: string | null,
    landing: DeadEndLanding | null = null,
  ): Promise<StartElevationResult> {
    const occupancyBefore = await this.occupancyBeforeInstruction();
    let transition: PendingTransition;
    try {
      transition = createPendingTransition({
        transitionId: this.id(),
        ...input,
        expectedSource: this.heldSource(input.sourceIdentitySlotKey),
        origin: "switch",
        accountRef,
        roleName,
        requestedAt: this.now(),
        occupancyBefore,
      });
    } catch {
      return this.refuse(input.targetProfileName, "TARGET_PROFILE_UNUSABLE");
    }
    await this.transitions.save(transition, this.now());

    const resolved = await this.browser.resolveConsoleTab(
      input.sourceIdentitySlotKey,
      input.preferredSourceSlotKey ?? null,
    );
    if (resolved === null || isConsoleTabRefusal(resolved)) {
      const code =
        resolved === null
          ? ("CONSOLE_TAB_UNAVAILABLE" as const)
          : resolved.refusedBecause;
      transition = advancePendingTransition(transition, "manual_fallback", {
        failureCode: code,
      });
      await this.transitions.save(transition, this.now());
      this.note("CONSOLE_SWITCH_TAB_UNAVAILABLE", {
        profile: transition.targetProfileName,
        code,
      });
      return { ok: false, code };
    }
    const target = resolved;
    if (target.opened)
      this.note(
        "CONSOLE_SWITCH_TAB_OPENED",
        { profile: transition.targetProfileName, tabId: target.tabId },
        "info",
      );
    transition = advancePendingTransition(transition, "console_tab_selected", {
      consoleTabId: target.tabId,
    });
    await this.transitions.save(transition, this.now());

    const payload: ConsoleSwitchPayload = {
      transitionId: transition.transitionId,
      targetProfileName: transition.targetProfileName,
      accountRef: transition.accountRef,
      roleName: transition.roleName,
      displayName,
      color,
      region: input.region,
    };
    const postToSlotKey = target.postToSlotKey ?? null;
    const dispatch = await (landing === null
      ? this.browser.submitConsoleSwitch(target.tabId, payload, postToSlotKey)
      : this.browser.submitConsoleSwitch(
          target.tabId,
          payload,
          postToSlotKey,
          landing,
        ));
    if (!dispatch.ok) {
      await this.abandon(transition, dispatch.code);
      return { ok: false, code: dispatch.code };
    }
    const destinationTabId = dispatch.landedTabId ?? null;
    transition = this.submitted(
      transition,
      dispatch.submittedAt,
      destinationTabId ?? target.tabId,
      transition.sourceIdentitySlotKey,
      dispatch.postedFromSlotKey ?? null,
    );
    if (this.sourceMoved(transition)) {
      await this.abandon(transition, "SWITCH_ROLE_SOURCE_MISMATCH");
      return { ok: false, code: "SWITCH_ROLE_SOURCE_MISMATCH" };
    }
    await this.transitions.save(transition, this.now());
    this.note(
      "CONSOLE_SWITCH_SUBMITTED",
      {
        profile: transition.targetProfileName,
        tabId: target.tabId,
        ...(destinationTabId === null ? {} : { landedTabId: destinationTabId }),
        ...(dispatch.tokenSource ? { tokenSource: dispatch.tokenSource } : {}),
      },
      "info",
    );
    return {
      ok: true,
      transition,
      openedConsoleTab: target.opened || destinationTabId !== null,
    };
  }

  private heldSource(
    sourceIdentitySlotKey: IdentitySlotKey | null,
  ): SessionInstanceRef | null {
    if (sourceIdentitySlotKey === null) return null;
    const record = this.sessions
      .records()
      .find(
        (candidate) =>
          candidate.identitySlotKey === sourceIdentitySlotKey &&
          candidate.status === "active",
      );
    return record ? sessionInstanceRef(record) : null;
  }

  private sourceMoved(transition: PendingTransition): boolean {
    const expected = transition.expectedSource;
    if (expected === null) return false;
    const held = this.heldSource(expected.identitySlotKey);
    return (
      sessionBindingMismatch(
        { target: expected, sourceInstance: instanceSourceRef(expected) },
        {
          target: expected,
          sourceInstance: held === null ? null : instanceSourceRef(held),
        },
      ) === "stale-source"
    );
  }

  private submitted(
    transition: PendingTransition,
    at: number,
    watching: number,
    verifiedSourceIdentitySlotKey: IdentitySlotKey | null,
    postedFromIdentitySlotKey: IdentitySlotKey | null = null,
  ): PendingTransition {
    const advanced = advancePendingTransition(transition, "switch_submitted", {
      consoleTabId: watching,
      postedFromIdentitySlotKey,
    });
    return recordSubmitVerification(
      advanced,
      verifiedSourceIdentitySlotKey,
      Math.min(Math.max(at, advanced.requestedAt), advanced.expiresAt - 1),
    );
  }

  private async abandon(
    transition: PendingTransition,
    failureCode: PendingTransitionFailureCode,
  ): Promise<PendingTransition> {
    const abandoned = advancePendingTransition(transition, "manual_fallback", {
      failureCode,
    });
    await this.transitions.save(abandoned, this.now());
    this.note("CONSOLE_SWITCH_NOT_SUBMITTED", {
      profile: abandoned.targetProfileName,
      code: failureCode,
    });
    return abandoned;
  }

  async recordFormDiagnostic(
    tabId: number,
    payload: SwitchRoleContentDiagnosticRequest["payload"],
  ): Promise<void> {
    this.note(
      payload.code,
      {
        ...(payload.failureCode ? { code: payload.failureCode } : {}),
        ...(payload.field ? { field: payload.field } : {}),
        status: payload.formFound ? "form-found" : "form-missing",
        tabId,
      },
      payload.code === "SWITCH_ROLE_CONTENT_PREPARED" ? "info" : "error",
    );
  }

  async confirmConsoleObservation(
    evidence: FreshConsoleIdentityEvidence,
  ): Promise<PendingTransition | null> {
    const candidates = (await this.transitions.readAll(this.now())).filter(
      (item) =>
        item.consoleTabId === evidence.tabId &&
        item.state === "switch_submitted",
    );
    if (candidates.length !== 1) return null;
    let transition = candidates[0];
    const active = await this.configuration.getActive();
    const target = active?.graph.profilesByName[transition.targetProfileName];
    if (
      !active ||
      !target ||
      target.accountRef !== transition.accountRef ||
      target.roleName !== transition.roleName
    )
      return null;
    if (
      transition.submitVerifiedAt === null ||
      transition.verifiedSourceIdentitySlotKey !==
        transition.sourceIdentitySlotKey ||
      evidence.observedAt < transition.submitVerifiedAt ||
      evidence.observedAt - transition.submitVerifiedAt > 5 * 60 * 1000
    )
      return null;
    const matchingProfiles = Object.values(active.graph.profilesByName).filter(
      (profile) =>
        profile.usable && identityMatchesProfile(profile, evidence.identity),
    );
    if (
      !matchingProfiles.some(
        (profile) => profile.profileName === target.profileName,
      ) ||
      observedTheUnchangedSource(
        evidence.identitySlotKey,
        transition.sourceIdentitySlotKey,
      )
    )
      return null;
    if (matchingProfiles.length > 1)
      this.note(
        "CONSOLE_IDENTITY_AMBIGUOUS",
        { profile: target.profileName, count: matchingProfiles.length },
        "info",
      );
    const result = this.sessions
      .records()
      .find(
        (record) =>
          record.identitySlotKey === evidence.identitySlotKey &&
          record.tabIds.includes(evidence.tabId) &&
          identityMatchesProfile(target, record.identity),
      );
    if (!result) return null;

    transition = advancePendingTransition(transition, "console_observed", {
      resultingIdentitySlotKey: evidence.identitySlotKey,
    });
    await this.transitions.save(transition, this.now());
    if (transition.carryTabs?.length) {
      const differentiator = differentiatorOf(evidence.identitySlotKey);
      if (differentiator)
        await this.browser.carryTabs?.(transition.carryTabs, differentiator);
    }
    const confirmedAt = this.now();
    const postedFrom = transition.postedFromIdentitySlotKey;
    const postedFromProfileName =
      postedFrom === null
        ? null
        : (this.sessions
            .records()
            .filter((record) => record.identitySlotKey === postedFrom)
            .map(identifiedProfileName)
            .find((name) => name !== null) ?? null);
    const credentialSourceProfileName =
      transition.sourceProfileName === null
        ? postedFromProfileName
        : (target.sourceProfileName ?? transition.sourceProfileName);
    const credentialSourceSlotKey =
      transition.sourceIdentitySlotKey ?? postedFrom;
    const occupancyBefore = transition.occupancyBefore;
    const heldBefore = occupancyBefore
      ? occupantOf(occupancyBefore, evidence.identitySlotKey)
      : null;
    const landingWitness = landingWitnessFrom(
      occupancyBefore,
      reportedSlotOccupancy(evidence, this.sessions.records()),
      evidence.identitySlotKey,
    );
    const confirmedTarget: ConfirmedTransitionTarget | null = heldBefore
      ? { kind: "activation", expected: sessionInstanceRef(heldBefore) }
      : landingWitness
        ? {
            kind: "landing",
            identitySlotKey: evidence.identitySlotKey,
            witness: landingWitness,
          }
        : null;
    if (!confirmedTarget) {
      this.note("CONSOLE_SESSION_LANDING_UNWITNESSED", {
        profile: target.profileName,
        slot:
          differentiatorOf(evidence.identitySlotKey) ??
          evidence.identitySlotKey,
      });
      return null;
    }
    const confirmation = this.sessions.confirmTransition(
      confirmedTarget,
      {
        targetProfileName: target.profileName,
        credentialSourceProfileName,
        credentialSourceSlotKey,
        credentialSourceActivationEpoch:
          transition.expectedSource &&
          transition.expectedSource.identitySlotKey === credentialSourceSlotKey
            ? transition.expectedSource.activationEpoch
            : null,
        credentialOrigin: transition.origin,
        issuedExpiresAt: transition.issuedExpiresAt ?? null,
        transitionId: transition.transitionId,
        confirmedAssumedAt: confirmedAt,
      },
      {
        requestedAt: transition.requestedAt,
        observedAt: confirmedAt,
        identity: evidence.identity,
      },
    );
    if (confirmation.kind === "stale")
      this.note("CONSOLE_SESSION_LANDING_REFUSED", {
        profile: target.profileName,
        slot:
          differentiatorOf(evidence.identitySlotKey) ??
          evidence.identitySlotKey,
        code: confirmation.reason,
        decision: confirmedTarget.kind,
      });
    transition = advancePendingTransition(transition, "confirmed", {
      resultingIdentitySlotKey: evidence.identitySlotKey,
      confirmedAssumedAt: confirmedAt,
    });
    await this.transitions.save(transition, this.now());
    return transition;
  }
}
