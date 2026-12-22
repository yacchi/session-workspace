import { describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  SessionLifecycleCoordinator,
  type LifecycleBrowser,
} from "../src/application/session-lifecycle-coordinator";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import { parseIni } from "../src/domain/ini";
import {
  differentiatorOf,
  extractIdentitySlotKey,
  SINGLE_CONSOLE_SESSION_KEY,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import type { SessionRegistryRepository } from "../src/infrastructure/session-registry-repository";
import type { ExactRecoverySubmissionPayload } from "../src/shared/lifecycle-messages";
import type {
  LifecycleFailureCode,
  RecoveryState,
} from "../src/domain/lifecycle";
import type { SessionViewCapabilityBinding } from "../src/application/session-view-capability";
import type { ElevationCoordinator } from "../src/application/elevation-coordinator";
import { registerMessageRouter } from "../src/background/message-router";
import type { SessionInstanceRef } from "../src/domain/session";
import type {
  SessionViewCommandKind,
  SessionViewResponse,
  SessionViewRow,
} from "../src/shared/session-view-messages";
import { createProviderDiagnosticEvent } from "../src/domain/provider-diagnostics";
import type { EntryDecisionRecord } from "../src/domain/entry-decision-log";
import {
  ChromeSessionNotedOnceRepository,
  type NotedOnceStore,
} from "../src/infrastructure/noted-once-repository";
import type { LocalOnlyArea } from "../src/infrastructure/storage-areas";
import {
  renderStateReport,
  type StateReport,
} from "../src/domain/state-report";
import { blankStoreSection } from "./session-snapshot-surfaces";
import { fromPrivateWindow, fromRegularWindow } from "./verified-windows";

// Everything a paste can hold, emptied — so a test can put one act in it and
// read back exactly what a reader would see.
const blankLifecycleReport: StateReport = {
  generatedAt: 2_000,
  loadedAt: null,
  product: { version: "0", revision: "0", commit: null, modified: null },
  worker: "answering",
  serviceWorker: "unknown",
  settings: null,
  configuration: null,
  providers: null,
  tabs: { open: 0, here: null, console: [] },
  store: blankStoreSection(),
  profilesOfInterest: [],
  sessions: [],
  entry: { kind: "never-evaluated" },
  lifecycle: [],
  recoveries: [],
  diagnostics: [],
  acts: [],
};

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/WorkingRole
`;
const graph = resolveConfiguration(parseIni(rawIni));
const active: ActiveConfiguration = {
  schemaVersion: 1,
  rawIni,
  revision: 4,
  graph,
  diagnostics: graph.diagnostics,
};
const multiTargetRawIni = `${rawIni}
[other]
source_profile = credential
role_arn = arn:aws:iam::333333333333:role/OtherRole
`;
const multiTargetGraph = resolveConfiguration(parseIni(multiTargetRawIni));
const multiTargetActive: ActiveConfiguration = {
  schemaVersion: 1,
  rawIni: multiTargetRawIni,
  revision: 5,
  graph: multiTargetGraph,
  diagnostics: multiTargetGraph.diagnostics,
};
const sourceKey = extractIdentitySlotKey(
  "https://source-slot.us-east-1.console.aws.amazon.com/",
)!;
const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const oldTargetKey = extractIdentitySlotKey(
  "https://old-target-slot.us-east-1.console.aws.amazon.com/",
)!;
const otherTargetKey = extractIdentitySlotKey(
  "https://other-target-slot.us-east-1.console.aws.amazon.com/",
)!;
const sourceIdentity: ObservedIdentity = {
  accountId: "111111111111",
  accountName: "Main",
  principal: "arn:aws:iam::111111111111:role/MainRole",
};
const targetIdentity: ObservedIdentity = {
  accountId: "222222222222",
  accountName: null,
  principal: "arn:aws:iam::222222222222:role/WorkingRole",
};
const row = (
  key: IdentitySlotKey,
  identity: ObservedIdentity,
  isCurrent: boolean,
) => ({
  slotKey: key,
  identity,
  isCurrent,
  expiresAt: null,
});
const snapshot = (
  observedAt: number,
  includeTarget = true,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current: row(sourceKey, sourceIdentity, true),
  otherSessions: includeTarget ? [row(targetKey, targetIdentity, false)] : [],
  awsReportedSessionCount: includeTarget ? 2 : 1,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

class BrowserFake implements LifecycleBrowser {
  urls = new Map<number, string>([
    [7, "https://source-slot.us-east-1.console.aws.amazon.com/"],
    [8, "https://target-slot.us-east-1.console.aws.amazon.com/service/one"],
    [9, "https://target-slot.us-east-1.console.aws.amazon.com/service/two"],
  ]);
  expired = new Set([8, 9]);
  opened: string[] = [];
  submitted: ExactRecoverySubmissionPayload[] = [];
  prepared: Array<{
    sourceAccountRef: string;
    sourceRoleName: string;
    sourceIdentitySlotKey: IdentitySlotKey;
  }> = [];
  reloaded: number[] = [];
  focused: number[] = [];
  recoveryPaths: string[] = [];
  freshSnapshot: AwsSessionSnapshot | null = snapshot(170);
  freshSnapshotHook: (() => void) | null = null;
  submitHook: (() => Promise<void>) | null = null;
  signOutOpens = 0;
  signOutTargets: IdentitySlotKey[] = [];
  async openSignOutDialog(target: AwsSessionRecord) {
    this.signOutOpens++;
    this.signOutTargets.push(target.identitySlotKey);
    return { tabId: 7, verifiedAt: 110 };
  }
  async openOfficialRoleLink(url: string) {
    this.opened.push(url);
    this.urls.set(99, url);
    return 99;
  }
  async prepareManualReentry(
    _tabId: number,
    payload: {
      sourceAccountRef: string;
      sourceRoleName: string;
      sourceIdentitySlotKey: IdentitySlotKey;
    },
  ) {
    this.prepared.push(structuredClone(payload));
    return true;
  }
  async submitExactRecovery(
    _tabId: number,
    payload: ExactRecoverySubmissionPayload,
  ) {
    await this.submitHook?.();
    this.submitted.push(structuredClone(payload));
    return { submittedAt: payload.evidenceObservedAt + 1 };
  }
  async observeFreshSessionSnapshot() {
    this.freshSnapshotHook?.();
    return this.freshSnapshot;
  }
  async tabUrl(tabId: number) {
    return this.urls.get(tabId) ?? null;
  }
  async captureTabUrls(tabIds: ReadonlyArray<number>) {
    return new Map(
      tabIds.flatMap((tabId) => {
        const url = this.urls.get(tabId);
        return url ? [[tabId, url] as const] : [];
      }),
    );
  }
  async observeExpired(tabId: number) {
    const url = this.urls.get(tabId);
    const key = url ? extractIdentitySlotKey(url) : null;
    return this.expired.has(tabId) && key
      ? {
          expired: true as const,
          observedAt: 200,
          identitySlotKey: key,
          cause: "expired" as const,
        }
      : { expired: false as const };
  }
  reissued: string[] = [];
  reissueAnswer:
    | { ok: true }
    | { ok: false; code: LifecycleFailureCode; because?: string } = {
    ok: true,
  };
  // What the issuer does to the world, for a test that needs the session to
  // appear the way a real one does: DURING the call, not before it.
  reissueHook: (() => void | Promise<void>) | null = null;
  async reissue(profileName: string) {
    this.reissued.push(profileName);
    await this.reissueHook?.();
    return this.reissueAnswer;
  }
  // Whether Identity Center would answer for a profile. Empty by default, so a
  // test that means to exercise the issue route has to say so.
  issuableProfiles = new Set<string>();
  // A PROPERTY, so a test can take the port away: a build with no issuer wired
  // is a third answer, not a refusal, and there is no other way to be one.
  canReissue?: (profileName: string) => Promise<boolean> = async (
    profileName: string,
  ) => this.issuableProfiles.has(profileName);
  carried: Array<{ tabs: number[]; differentiator: string }> = [];
  async carryTabs(
    tabs: readonly { id: number; url: string }[],
    differentiator: string,
  ) {
    this.carried.push({ tabs: tabs.map((tab) => tab.id), differentiator });
    return tabs.length;
  }
  resumeOffers: Array<{ key: IdentitySlotKey; profileName: string }> = [];
  async offerResume(key: IdentitySlotKey, profileName: string) {
    this.resumeOffers.push({ key, profileName });
  }
  sourceLapsedNotices: Array<{
    key: IdentitySlotKey;
    sourceProfileName: string;
    locale: string;
  }> = [];
  announceSourceLapsed?: (
    key: IdentitySlotKey,
    sourceProfileName: string,
    locale: "en" | "ja",
  ) => Promise<void> = async (key, sourceProfileName, locale) => {
    this.sourceLapsedNotices.push({ key, sourceProfileName, locale });
  };
  announced: Array<{ key: IdentitySlotKey; locale: string }> = [];
  async announceResumed(key: IdentitySlotKey, locale: string) {
    this.announced.push({ key, locale });
  }
  async reloadTab(tabId: number) {
    this.reloaded.push(tabId);
    return true;
  }
  async focusTab(tabId: number) {
    this.focused.push(tabId);
  }
  async openConfirmedRecoveryPath(url: string) {
    this.recoveryPaths.push(url);
    return 101;
  }
  async openMultiSessionEnablement(): Promise<{
    tabId: number;
    verifiedAt: number;
  } | null> {
    return { tabId: 7, verifiedAt: 100 };
  }
}

// The same world with one session instead of three: a Console that publishes no
// list, whose only slot is `~single`, and where leaving a role replaces what
// that slot holds rather than removing it.
const singleSnapshot = (
  observedAt: number,
  identity: ObservedIdentity = targetIdentity,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current: row(SINGLE_CONSOLE_SESSION_KEY, identity, true),
  otherSessions: [],
  // A page cannot say how many sessions the browser holds, and on this Console
  // the list that could is a 404. Never a number, which is exactly the case the
  // count-based guards used to refuse without saying so.
  awsReportedSessionCount: null,
  canAddIdentity: null,
  multiSessionState: "unknown",
  enumerated: false,
  diagnostics: [],
});

// WHAT SURVIVES THE WORKER. MV3 destroys it between events, and the next one
// starts from whatever was last committed — so a write that reached only memory
// is a write the next worker never saw. Seeded from the harness's own registry
// on the first read, because the harness builds its world before anything has
// been committed.
class StoredRegistry implements SessionRegistryRepository {
  stored: AwsSessionRecord[] | null = null;
  seed: () => AwsSessionRecord[] = () => [];
  async read(): Promise<AwsSessionRecord[]> {
    return structuredClone(this.stored ?? this.seed());
  }
  async commit(
    mutate: (current: AwsSessionRecord[]) => AwsSessionRecord[],
  ): Promise<AwsSessionRecord[]> {
    this.stored = structuredClone([...mutate(await this.read())]);
    return structuredClone(this.stored);
  }
}

const harness = (single = false, repository?: SessionRegistryRepository) => {
  let activeValue: ActiveConfiguration | null = structuredClone(active);
  const configuration = new ConfigurationService({
    read: async () => structuredClone(activeValue),
    write: async (value) => {
      activeValue = structuredClone(value);
    },
  });
  const reconciler = new SessionReconciler();
  const sessions = new SessionService(reconciler, repository);
  const activeKey = single ? SINGLE_CONSOLE_SESSION_KEY : targetKey;
  sessions.observe(
    single ? singleSnapshot(100) : snapshot(100),
    single
      ? [{ id: 8, url: "https://us-east-1.console.aws.amazon.com/service/one" }]
      : [
          {
            id: 7,
            url: "https://source-slot.us-east-1.console.aws.amazon.com/",
          },
          {
            id: 8,
            url: "https://target-slot.us-east-1.console.aws.amazon.com/service/one",
          },
          {
            id: 9,
            url: "https://target-slot.us-east-1.console.aws.amazon.com/service/two",
          },
        ],
    Object.values(active.graph.profilesByName),
    active.revision,
  );
  if (!single) {
    const source = sessions
      .records()
      .find((record) => record.identitySlotKey === sourceKey)!;
    source.matchedProfileName = "credential";
    source.matchConfidence = "confirmed";
  }
  const target = sessions
    .records()
    .find((record) => record.identitySlotKey === activeKey)!;
  target.matchedProfileName = "working";
  target.matchConfidence = "confirmed";
  target.originalProvenance = "managed_role";
  const local = new MemoryArea();
  const ephemeral = new MemoryArea();
  const lifecycleStorage = new ChromeStorageLifecycleRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  let lifecycleSaveHook: (() => void) | null = null;
  const lifecycle = {
    read: (now?: number) => lifecycleStorage.read(now),
    save: async (
      operation: Parameters<typeof lifecycleStorage.save>[0],
      now?: number,
    ) => {
      await lifecycleStorage.save(operation, now);
      const hook = lifecycleSaveHook;
      lifecycleSaveHook = null;
      hook?.();
    },
  };
  const recovery = new ChromeStorageRecoveryRepository(
    ephemeral as unknown as chrome.storage.StorageArea,
  );
  const actions = new ChromeStorageLifecycleActionRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const settings = new ChromeStorageUiSettingsRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const browser = new BrowserFake();
  let now = 100;
  let sequence = 0;
  const acts: Array<{ code: string; detail: Record<string, string | number> }> =
    [];
  let decisions: ReadonlyArray<EntryDecisionRecord> = [];
  const notedOnceArea = new MemoryArea();
  const build = (noted: NotedOnceStore) =>
    new SessionLifecycleCoordinator(
      configuration,
      sessions,
      lifecycle,
      recovery,
      actions,
      settings,
      browser,
      () => now,
      () => `operation-${++sequence}`,
      () => null,
      (code, detail) => acts.push({ code, detail }),
      (recorded) => {
        decisions = recorded;
      },
      noted,
    );
  const coordinator = build(
    new ChromeSessionNotedOnceRepository(
      notedOnceArea as unknown as LocalOnlyArea,
    ),
  );
  return {
    notedOnceArea,
    wake: (limit?: number) =>
      build(
        new ChromeSessionNotedOnceRepository(
          notedOnceArea as unknown as LocalOnlyArea,
          limit,
        ),
      ),
    configuration,
    reconciler,
    sessions,
    lifecycle,
    recovery,
    browser,
    coordinator,
    acts,
    decisionsOf: (slot: IdentitySlotKey) =>
      decisions.find((item) => item.target.identitySlotKey === slot),
    setNow: (value: number) => {
      now = value;
    },
    setActive: (value: ActiveConfiguration) => {
      activeValue = structuredClone(value);
    },
    setSettings: (enabled: boolean, locale: "en" | "ja" = "en") => {
      local.value["settings.ui"] = {
        schemaVersion: 1,
        lifecycleAutomationEnabled: enabled,
        locale,
      };
    },
    setRawSettings: (value: unknown) => {
      local.value["settings.ui"] = structuredClone(value);
    },
    setLifecycleSaveHook: (hook: () => void) => {
      lifecycleSaveHook = hook;
    },
  };
};

// THE SESSION IN A SLOT, in the form a capability names it. Sign-out is asked
// for an instance and never for a name, so a test that wants to sign one out
// has to name one the same way the popup's token does.
const instanceIn = (
  h: ReturnType<typeof harness>,
  key: IdentitySlotKey,
): SessionInstanceRef => {
  const record = h.sessions
    .records()
    .find((item) => item.identitySlotKey === key)!;
  return { identitySlotKey: key, activationEpoch: record.activationEpoch };
};

type RouterListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean;

const lifecycleRouter = (
  h: ReturnType<typeof harness>,
  preserveRecords = false,
) => {
  const listeners: RouterListener[] = [];
  // EVERY TIME THE ROUTER WENT TO THE BROWSER. A request that must cost
  // nothing is checked against this rather than against its own answer.
  let browserReads = 0;
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener: (listener: RouterListener) => listeners.push(listener),
        },
      },
      tabs: {
        query: async () => {
          browserReads += 1;
          return preserveRecords
            ? []
            : [
                {
                  id: 7,
                  url: "https://source-slot.us-east-1.console.aws.amazon.com/",
                },
                {
                  id: 8,
                  url: "https://target-slot.us-east-1.console.aws.amazon.com/service/one",
                },
                {
                  id: 9,
                  url: "https://target-slot.us-east-1.console.aws.amazon.com/service/two",
                },
              ];
        },
        sendMessage: async (
          tabId: number,
          message: { requestId: string; type: string },
        ) => {
          browserReads += 1;
          return message.type === "CONSOLE_OBSERVATION_REQUEST"
            ? {
                protocolVersion: 1,
                requestId: message.requestId,
                ok: true,
                result: snapshot(100),
              }
            : {
                protocolVersion: 1,
                requestId: message.requestId,
                ok: true,
                appliedRevision: active.revision,
              };
        },
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      // TWO WINDOWS AND NOTHING ELSE: 11 is an ordinary one, 12 is a private
      // one, and any other number is a window that has been closed —
      // `chrome.windows.get` rejects for those, and so does this.
      windows: {
        get: async (windowId: number) => {
          if (windowId === 11) return { id: 11, incognito: false };
          if (windowId === 12) return { id: 12, incognito: true };
          throw new Error("No window with id " + String(windowId));
        },
      },
    },
  });
  registerMessageRouter(
    h.configuration,
    {},
    {
      sessions: h.sessions,
      lifecycle: h.coordinator,
      // This suite exercises the lifecycle routes only; the router now demands
      // both coordinators rather than building one against a storage area it
      // would have to guess.
      elevation: {} as ElevationCoordinator,
    },
  );
  const sender = (documentId = "popup-document") => ({
    id: "test-extension",
    documentId,
    url: "chrome-extension://test-extension/popup.html",
  });
  const dispatch = (
    message: unknown,
    context = sender(),
  ): Promise<SessionViewResponse> =>
    new Promise((resolve) => {
      if (!listeners[0]) throw new Error("router listener was not registered");
      listeners[0](message, context, (response) =>
        resolve(response as SessionViewResponse),
      );
    });
  return { dispatch, sender, browserReads: () => browserReads };
};

const viewRequest = (requestId: string, windowId = 11) => ({
  protocolVersion: 2 as const,
  requestId,
  windowId,
  type: "GET_SESSION_VIEW" as const,
  payload: {},
});
const runRequest = (
  requestId: string,
  kind: SessionViewCommandKind,
  actionId: string,
  target: SessionInstanceRef,
  source: SessionInstanceRef | null = null,
  windowId = 11,
) => ({
  protocolVersion: 2 as const,
  requestId,
  windowId,
  type: "RUN_SESSION_VIEW_COMMAND" as const,
  payload: { actionId, kind, target, source },
});
const rowsOf = (response: SessionViewResponse): SessionViewRow[] => {
  const section = response.sections.find((item) => item.kind === "sessions");
  return section?.kind === "sessions" ? section.rows : [];
};
const localeOf = (response: SessionViewResponse): string | undefined => {
  const section = response.sections.find((item) => item.kind === "locale");
  return section?.kind === "locale" ? section.locale : undefined;
};
const refusalOf = (response: SessionViewResponse): string | undefined => {
  const section = response.sections.find((item) => item.kind === "refusal");
  return section?.kind === "refusal" ? section.code : undefined;
};
// The row a profile is running in, and the token on it for one act. Named
// through the ROW rather than through a profile, because that is the only way
// this wire lets a caller say which session it means.
const rowFor = (response: SessionViewResponse, profileName: string | null) =>
  rowsOf(response).find((row) => row.profileName === profileName);
const tokenOn = (
  row: SessionViewRow | undefined,
  kind: SessionViewCommandKind,
) => row?.commands.find((command) => command.kind === kind)?.actionId;

describe("Phase 4 targeted lifecycle integration", () => {
  // THE LIST IS NOT AN ACT, so the setting that governs acting does not silence
  // it. It used to: the whole answer was refused, and with it the locale, so a
  // reader who had turned the automation off got an empty panel in the wrong
  // language and no way to see what was running.
  it.each(["en", "ja"] as const)(
    "still says what is running in %s when the automation is off",
    async (locale) => {
      const h = harness();
      h.setSettings(false, locale);
      const response = await lifecycleRouter(h).dispatch(
        viewRequest(`disabled-${locale}`),
      );
      expect(response.ok).toBe(true);
      expect(localeOf(response)).toBe(locale);
      expect(rowsOf(response).length).toBeGreaterThan(0);
      // And offers nothing on any of it: a token is a right to drive.
      expect(rowsOf(response).flatMap((row) => row.commands)).toEqual([]);
    },
  );

  it.each(["en", "ja"] as const)(
    "returns the safely resolved %s locale for malformed settings",
    async (locale) => {
      const h = harness();
      h.setRawSettings({
        schemaVersion: 1,
        lifecycleAutomationEnabled: "no",
        locale,
      });
      const response = await lifecycleRouter(h).dispatch(
        viewRequest(`malformed-${locale}`),
      );
      expect(localeOf(response)).toBe(locale);
      // A record this build cannot read is read as "off", so nothing is
      // offered — the same answer as having been turned off on purpose.
      expect(rowsOf(response).flatMap((row) => row.commands)).toEqual([]);
    },
  );

  it("issues opaque per-button capabilities and consumes the exact instance binding", async () => {
    const h = harness();
    const view = await h.coordinator.sessionView(
      "popup:document:tab",
      fromRegularWindow,
    );
    const row = view.rows.find((item) => item.profileName === "working")!;
    const actionId = tokenOn(row, "START_SIGN_OUT");
    expect(actionId).toBeTruthy();
    expect(actionId).not.toContain("working");
    const claim = {
      senderContext: "popup:document:tab",
      kind: "START_SIGN_OUT" as const,
      target: row.instance,
      source: row.parent,
    };
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        actionId as string,
        {
          ...claim,
          senderContext: "popup:other-document:tab",
        },
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "sender" });
    // A FRESH LIST FOR THE NEXT PRESS. The token above is spent whatever came
    // of it: taking it out before anything is awaited is what stops two presses
    // of the same button from both getting through.
    const again = await h.coordinator.sessionView(
      "popup:document:tab",
      fromRegularWindow,
    );
    const second = tokenOn(
      again.rows.find((item) => item.profileName === "working"),
      "START_SIGN_OUT",
    ) as string;
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        second,
        claim,
        fromRegularWindow,
      ),
    ).toMatchObject({ ok: true });
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        second,
        claim,
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "unknown-token" });
  });

  // AWS REUSES A SLOT. Sign a session out, enter one again, and the second is
  // addressed by the same key as the first — so a capability handed to a page
  // before that happened still names a live slot afterwards, and redeeming it
  // acts on a session the reader never chose.
  //
  // The activation epoch is the only thing that tells the two apart, and it is
  // what a capability now carries with the key rather than beside it.
  it("does not let a capability reach the session that replaced the one it named", async () => {
    const h = harness();
    const rowFor = async () =>
      (
        await h.coordinator.sessionView("popup:document:tab", fromRegularWindow)
      ).rows.find((item) => item.profileName === "working")!;
    const staleRow = await rowFor();
    const stale = tokenOn(staleRow, "START_SIGN_OUT") as string;
    const before = h.sessions
      .records()
      .find((record) => record.identitySlotKey === targetKey)!;
    // The same slot, entered again: a new activation, and nothing else about
    // the record moves — not its generation, not its tabs, not its status.
    expect(
      h.sessions.confirmInPlaceReentry(
        {
          identitySlotKey: targetKey,
          activationEpoch: before.activationEpoch,
        },
        before.generation,
        { requestedAt: 250, observedAt: 300 },
      ),
    ).not.toBeNull();

    expect(
      await h.coordinator.authorizeSessionViewCommand(
        stale,
        {
          senderContext: "popup:document:tab",
          kind: "START_SIGN_OUT",
          target: staleRow.instance,
          source: staleRow.parent,
        },
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "activation" });
    // And the slot is not poisoned: a capability issued for the session that
    // is there NOW works, which is what says the epoch was the reason.
    const fresh = await rowFor();
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        tokenOn(fresh, "START_SIGN_OUT") as string,
        {
          senderContext: "popup:document:tab",
          kind: "START_SIGN_OUT",
          target: fresh.instance,
          source: fresh.parent,
        },
        fromRegularWindow,
      ),
    ).toMatchObject({ ok: true });
  });

  it("serializes concurrent authorization as a one-shot capability claim", async () => {
    const h = harness();
    h.setSettings(true);
    const row = (
      await h.coordinator.sessionView(
        "popup-document:no-tab",
        fromRegularWindow,
      )
    ).rows.find((item) => item.profileName === "working")!;
    const actionId = tokenOn(row, "START_SIGN_OUT") as string;
    const claim = {
      senderContext: "popup-document:no-tab",
      kind: "START_SIGN_OUT" as const,
      target: row.instance,
      source: row.parent,
    };
    const [first, second] = await Promise.all([
      h.coordinator.authorizeSessionViewCommand(
        actionId,
        claim,
        fromRegularWindow,
      ),
      h.coordinator.authorizeSessionViewCommand(
        actionId,
        claim,
        fromRegularWindow,
      ),
    ]);
    expect([first, second].filter((result) => result.ok)).toHaveLength(1);
    expect([first, second].filter((result) => !result.ok)).toEqual([
      { ok: false, refusal: "unknown-token" },
    ]);
  });

  it("proves lifecycle capability safety through the registered router path", async () => {
    const h = harness();
    h.setSettings(true);
    const router = lifecycleRouter(h);
    const listed = await router.dispatch(viewRequest("list"));
    expect(listed.ok).toBe(true);
    const row = rowFor(listed, "working")!;
    const actionId = tokenOn(row, "START_SIGN_OUT");
    expect(actionId).toBeTruthy();

    // The token names a session; a request that restates a different one is
    // refused before anything is opened.
    const rejected = await router.dispatch(
      runRequest(
        "wrong-session",
        "START_SIGN_OUT",
        actionId as string,
        { identitySlotKey: sourceKey, activationEpoch: 1 },
        row.parent,
      ),
    );
    expect(refusalOf(rejected)).toBe("CAPABILITY_REJECTED");
    expect(h.browser.signOutOpens).toBe(0);

    // A refused press spends its token, so the next one is asked for again.
    const relisted = await router.dispatch(viewRequest("list-again"));
    const second = rowFor(relisted, "working")!;
    const wrongDocument = await router.dispatch(
      runRequest(
        "wrong-document",
        "START_SIGN_OUT",
        tokenOn(second, "START_SIGN_OUT") as string,
        second.instance,
        second.parent,
      ),
      router.sender("other-document"),
    );
    expect(refusalOf(wrongDocument)).toBe("CAPABILITY_REJECTED");
    expect(h.browser.signOutOpens).toBe(0);

    const third = rowFor(
      await router.dispatch(viewRequest("list-third")),
      "working",
    )!;
    const success = await router.dispatch(
      runRequest(
        "exact-slot",
        "START_SIGN_OUT",
        tokenOn(third, "START_SIGN_OUT") as string,
        third.instance,
        third.parent,
      ),
    );
    expect(success.ok).toBe(true);
    expect(h.browser.signOutOpens).toBe(1);
  });

  it("keeps two inactive-profile capabilities distinct through the router", async () => {
    const h = harness();
    h.setSettings(true);
    h.setActive(multiTargetActive);
    const [source, working] = h.sessions.records();
    working.status = "inactive";
    working.tabIds = [9];
    // The recorded edge, because entering again is posting a switch and a plan
    // that cannot name the session to post FROM declines — see `EntryPlan`.
    working.originalProvenance = "managed_role";
    working.credentialOrigin = "switch";
    working.credentialSourceSlotKey = sourceKey;
    working.credentialSourceProfileName = "credential";
    const other: AwsSessionRecord = structuredClone(working);
    other.identitySlotKey = otherTargetKey;
    other.identity = {
      accountId: "333333333333",
      accountName: null,
      principal: "arn:aws:iam::333333333333:role/OtherRole",
    };
    other.matchedProfileName = "other";
    other.tabIds = [10];
    h.reconciler.registry.replace([source, working, other]);

    const router = lifecycleRouter(h);
    const listed = await router.dispatch(viewRequest("list-two-inactive"));
    const workingRow = rowFor(listed, "working")!;
    const otherRow = rowFor(listed, "other")!;
    const workingAction = tokenOn(workingRow, "START_HARD_REACTIVATION");
    const otherAction = tokenOn(otherRow, "START_HARD_REACTIVATION");
    expect(workingAction).toBeTruthy();
    expect(otherAction).toBeTruthy();
    expect(workingAction).not.toBe(otherAction);

    const rejected = await router.dispatch(
      runRequest(
        "cross-inactive-profile",
        "START_HARD_REACTIVATION",
        workingAction as string,
        otherRow.instance,
        otherRow.parent,
      ),
    );
    expect(refusalOf(rejected)).toBe("CAPABILITY_REJECTED");
    expect(h.browser.opened).toEqual([]);
  });

  it("targets the active slot when one profile also has an old expired slot", async () => {
    const h = harness();
    h.setSettings(true);
    const [source, activeTarget] = h.sessions.records();
    const oldExpired: AwsSessionRecord = structuredClone(activeTarget);
    oldExpired.identitySlotKey = oldTargetKey;
    oldExpired.status = "expired";
    oldExpired.tabIds = [10];
    oldExpired.activationEpoch = Math.max(1, activeTarget.activationEpoch - 1);
    h.reconciler.registry.replace([source, activeTarget, oldExpired]);

    const router = lifecycleRouter(h);
    const listed = await router.dispatch(
      viewRequest("list-same-profile-slots"),
    );
    const sameProfileRows = rowsOf(listed).filter(
      (item) => item.profileName === "working",
    );
    expect(sameProfileRows).toHaveLength(2);
    const activeRow = sameProfileRows.find((item) => item.status === "active")!;

    const result = await router.dispatch(
      runRequest(
        "sign-out-active-slot",
        "START_SIGN_OUT",
        tokenOn(activeRow, "START_SIGN_OUT") as string,
        activeRow.instance,
        activeRow.parent,
      ),
    );
    expect(result.ok).toBe(true);
    expect(h.browser.signOutTargets).toEqual([targetKey]);
  });

  it("rejects a router capability after its configuration revision changes", async () => {
    const h = harness();
    h.setSettings(true);
    const router = lifecycleRouter(h);
    const listed = await router.dispatch(viewRequest("list-revision"));
    const row = rowFor(listed, "working")!;
    h.setActive({ ...active, revision: active.revision + 1 });
    const rejected = await router.dispatch(
      runRequest(
        "stale-revision",
        "START_SIGN_OUT",
        tokenOn(row, "START_SIGN_OUT") as string,
        row.instance,
        row.parent,
      ),
    );
    expect(refusalOf(rejected)).toBe("CAPABILITY_REJECTED");
    expect(h.browser.signOutOpens).toBe(0);
  });

  it("rejects a router capability after status, generation, and epoch change", async () => {
    const h = harness();
    h.setSettings(true);
    const router = lifecycleRouter(h);
    const listed = await router.dispatch(viewRequest("list-state-change"));
    const row = rowFor(listed, "working")!;
    h.sessions.markExpired(targetKey, 200);
    h.sessions.confirmReactivation(
      { identitySlotKey: targetKey, activationEpoch: 1 },
      1,
      { requestedAt: 0, observedAt: 201 },
    );
    const rejected = await router.dispatch(
      runRequest(
        "stale-state-change",
        "START_SIGN_OUT",
        tokenOn(row, "START_SIGN_OUT") as string,
        row.instance,
        row.parent,
      ),
    );
    expect(refusalOf(rejected)).toBe("CAPABILITY_REJECTED");
    expect(h.browser.signOutOpens).toBe(0);
  });

  it("allows only one side effect for concurrent different router requestIds", async () => {
    const h = harness();
    h.setSettings(true);
    const router = lifecycleRouter(h);
    const listed = await router.dispatch(viewRequest("list-concurrent"));
    const row = rowFor(listed, "working")!;
    const actionId = tokenOn(row, "START_SIGN_OUT") as string;
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = h.browser.openSignOutDialog.bind(h.browser);
    h.browser.openSignOutDialog = async (...args) => {
      await held;
      return original(...args);
    };
    const first = router.dispatch(
      runRequest(
        "different-one",
        "START_SIGN_OUT",
        actionId,
        row.instance,
        row.parent,
      ),
    );
    const second = router.dispatch(
      runRequest(
        "different-two",
        "START_SIGN_OUT",
        actionId,
        row.instance,
        row.parent,
      ),
    );
    await Promise.resolve();
    release();
    const results = await Promise.all([first, second]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok)).toHaveLength(1);
    expect(h.browser.signOutOpens).toBe(1);
  });

  it("shares exact router replay results and rejects same-id payload collisions", async () => {
    const h = harness();
    h.setSettings(true, "ja");
    const router = lifecycleRouter(h);
    const listed = await router.dispatch(viewRequest("list-replay"));
    const row = rowFor(listed, "working")!;
    const request = runRequest(
      "one-shot",
      "START_SIGN_OUT",
      tokenOn(row, "START_SIGN_OUT") as string,
      row.instance,
      row.parent,
    );
    const first = router.dispatch(request);
    const duplicate = router.dispatch(request);
    const collision = await router.dispatch({
      ...request,
      payload: {
        ...request.payload,
        kind: "START_HARD_REACTIVATION" as const,
      },
    });
    expect(localeOf(collision)).toBe("ja");
    expect(refusalOf(collision)).toBe("MESSAGE_INVALID");
    const results = await Promise.all([first, duplicate]);
    expect(results[0]).toEqual(results[1]);
    expect(localeOf(results[0])).toBe("ja");
    expect(h.browser.signOutOpens).toBe(1);
  });

  // WHAT THE ACT IS CHECKED AGAINST IS THE SESSION, and how it was born is not
  // part of it. The old guard demanded `managed_role` provenance, which only a
  // session confirmed against a profile can ever earn — so the rows ④-1 gave a
  // sign-out to precisely because nothing names them could never spend it.
  it("ends a session no profile names, which is the row that most needs it", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.matchedProfileName = null;
    target.matchConfidence = "unknown";
    target.originalProvenance = "unknown";

    expect(
      await h.coordinator.startSignOut(instanceIn(h, targetKey)),
    ).toMatchObject({
      ok: true,
      operation: { kind: "sign_out", state: "awaiting_user_action" },
    });
    expect(h.browser.signOutTargets).toEqual([targetKey]);
  });

  // NOT NAMING A PROFILE IS NOT THE SAME AS NOT KNOWING WHAT THE SESSION IS.
  //
  // ④ moved the target of this act from a profile to a session instance, and
  // the gate went out with the name. That widened the act as well as its
  // addressing: the basis — the IAM user the browser is signed in as — is a
  // row like any other, and "sign out" of it is signing out of AWS.
  //
  // So the gate is positive evidence that the identity IS a role. The three
  // that were tried and refused are recorded in `sessionViewCommandKindsOf`;
  // what they have in common is reasoning from an ABSENCE.
  it("offers nothing on the basis, and still offers it on a role nothing names", async () => {
    const h = harness();
    const basis = h.sessions
      .records()
      .find((item) => item.identitySlotKey === sourceKey)!;
    // Replaced rather than mutated: the fixtures hand the same identity object
    // to every harness, and writing through it leaks into the next test.
    basis.identity = {
      ...basis.identity,
      principal: "arn:aws:iam::111111111111:user/reader",
    };
    const nameless = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    nameless.matchedProfileName = null;
    nameless.matchConfidence = "unknown";
    nameless.originalProvenance = "unknown";

    const { rows } = await h.coordinator.sessionView(
      "popup",
      fromRegularWindow,
    );
    const basisRow = rows.find((item) => item.rowId === sourceKey)!;
    const namelessRow = rows.find((item) => item.rowId === targetKey)!;

    // Drawn — AWS shows it, and a list that leaves it out reads as the
    // extension having lost track.
    expect(basisRow.commands).toEqual([]);
    expect(namelessRow.commands.map((command) => command.kind)).toContain(
      "START_SIGN_OUT",
    );
  });

  // Nothing has been observed that says this is a role, so nothing is offered.
  // `provenance !== "original"` was the gate that got this wrong: provenance is
  // `unknown` exactly when the principal cannot be read, so it admits the one
  // case it was meant to judge.
  it("offers nothing on a row whose principal it cannot read", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.identity = { ...target.identity, principal: null };

    const { rows } = await h.coordinator.sessionView(
      "popup",
      fromRegularWindow,
    );

    expect(rows.find((item) => item.rowId === targetKey)!.commands).toEqual([]);
  });

  // THE ROW IS NOT EVIDENCE ABOUT THE SESSION THE ACT FINDS. A token is minted
  // beside a role; by the time it is spent AWS may have put the basis in that
  // slot, and the check has to be made against the record as it stands.
  it("ends nothing when the slot now holds an IAM user", async () => {
    const h = harness();
    h.setNow(120);
    h.sessions.observe(
      {
        ...snapshot(120),
        otherSessions: [
          row(
            targetKey,
            {
              accountId: "111111111111",
              accountName: null,
              principal: "arn:aws:iam::111111111111:user/reader",
            },
            false,
          ),
        ],
      },
      [],
      Object.values(active.graph.profilesByName),
      active.revision,
    );

    expect(await h.coordinator.startSignOut(instanceIn(h, targetKey))).toEqual({
      ok: false,
      code: "TARGET_UNSAFE",
      reason: "not-a-role",
    });
    expect(h.browser.signOutOpens).toBe(0);
    expect(await h.lifecycle.read(121)).toEqual([]);
  });

  // The same arrangement with a ROLE in the slot, so the refusal above is read
  // as being about the principal and not about the freshness or the ref.
  it("ends it when the slot now holds a role nothing names", async () => {
    const h = harness();
    h.setNow(120);
    h.sessions.observe(
      {
        ...snapshot(120),
        otherSessions: [
          row(
            targetKey,
            {
              accountId: "111111111111",
              accountName: null,
              principal: "arn:aws:sts::111111111111:assumed-role/Other/reader",
            },
            false,
          ),
        ],
      },
      [],
      Object.values(active.graph.profilesByName),
      active.revision,
    );

    expect(
      await h.coordinator.startSignOut(instanceIn(h, targetKey)),
    ).toMatchObject({
      ok: true,
      operation: { kind: "sign_out", state: "awaiting_user_action" },
    });
  });

  // THE WHOLE WAY THROUGH, because "the row offers it" and "the act runs" were
  // two different answers for exactly this row. The token is the one the list
  // handed out, and it is spent the way the popup spends it.
  it("carries a nameless row's sign-out from the list all the way to the dialog", async () => {
    const h = harness();
    h.setSettings(true);
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.matchedProfileName = null;
    target.matchConfidence = "unknown";
    target.originalProvenance = "unknown";
    const router = lifecycleRouter(h, true);
    const listed = await router.dispatch(viewRequest("list-nameless"));
    const row = rowFor(listed, null)!;

    expect(row.rowId).toBe(targetKey);
    const actionId = tokenOn(row, "START_SIGN_OUT");
    expect(actionId).toBeTypeOf("string");

    const answer = await router.dispatch(
      runRequest(
        "run-nameless",
        "START_SIGN_OUT",
        actionId as string,
        row.instance,
        row.parent,
      ),
    );

    expect(refusalOf(answer)).toBeUndefined();
    expect(h.browser.signOutTargets).toEqual([targetKey]);
  });

  // A token minted against the session that WAS in this slot, spent after AWS
  // refilled it. Nothing is asked of AWS and nothing is written: the ref names
  // an activation, and this is a different one.
  it("ends nothing when the slot has been refilled since the token was minted", async () => {
    const h = harness();
    const stale = instanceIn(h, targetKey);
    h.sessions.markExpired(targetKey, 200);
    h.sessions.confirmReactivation({ ...stale }, 1, {
      requestedAt: 0,
      observedAt: 201,
    });

    expect(await h.coordinator.startSignOut(stale)).toMatchObject({
      ok: false,
      code: "TARGET_UNSAFE",
    });
    expect(h.browser.signOutOpens).toBe(0);
    expect(await h.lifecycle.read(101)).toEqual([]);
  });

  // AWS REFILLED A SLOT THIS EXTENSION HAD SIGNED OUT, for the same identity.
  // The record said ended while the slot ran, and the sign-out pressed on it
  // was refused with nothing saying why.
  describe("a slot re-issued after a confirmed sign-out", () => {
    const listedAgain = (observedAt: number, expiresAt: number | null) => ({
      ...snapshot(observedAt),
      otherSessions: [{ ...row(targetKey, targetIdentity, false), expiresAt }],
    });
    const observeInto = (
      h: ReturnType<typeof harness>,
      listing: AwsSessionSnapshot,
    ) =>
      h.sessions.observe(
        listing,
        [],
        Object.values(active.graph.profilesByName),
        active.revision,
      );
    const statusOf = (h: ReturnType<typeof harness>) =>
      h.sessions.records().find((item) => item.identitySlotKey === targetKey)!;

    it("revives the record as a new activation and lets the sign-out through", async () => {
      const h = harness();
      const before = statusOf(h).activationEpoch;
      h.sessions.confirmDeactivate(targetKey, 80);
      expect(statusOf(h).status).toBe("inactive");

      observeInto(h, listedAgain(90, 10_000));

      expect(statusOf(h).status).toBe("active");
      expect(statusOf(h).activationEpoch).toBe(before + 1);
      expect(
        await h.coordinator.startSignOut(instanceIn(h, targetKey)),
      ).toMatchObject({ ok: true, operation: { kind: "sign_out" } });
    });

    it.each([
      ["a list read from before the sign-out", listedAgain(70, 10_000)],
      ["the very read that confirmed it", listedAgain(80, 10_000)],
      ["an expiry that has already passed", listedAgain(90, 85)],
      ["a listing with no expiry", listedAgain(90, null)],
      ["a list that does not hold the slot", snapshot(90, false)],
    ])("leaves the record ended on %s", (_name, listing) => {
      const h = harness();
      h.sessions.confirmDeactivate(targetKey, 80);

      observeInto(h, listing);

      expect(statusOf(h).status).toBe("inactive");
    });

    it("refuses a sign-out on a record that is still ended, and says which check refused", async () => {
      const h = harness();
      const stale = instanceIn(h, targetKey);
      h.sessions.confirmDeactivate(targetKey, 80);

      expect(await h.coordinator.startSignOut(stale)).toEqual({
        ok: false,
        code: "TARGET_UNSAFE",
        reason: "not-active",
      });
      await h.coordinator.runSessionViewCommand(
        {
          kind: "START_SIGN_OUT",
          target: stale,
        } as SessionViewCapabilityBinding,
        null,
      );
      expect(
        h.acts.find((item) => item.code === "SESSION_VIEW_COMMAND_REFUSED")
          ?.detail,
      ).toEqual({
        kind: "START_SIGN_OUT",
        code: "TARGET_UNSAFE",
        reason: "not-active",
      });
    });
  });

  // The same slot key, a session of another profile. The record's own identity
  // is the witness, so nothing here depends on which profile either is.
  it("ends nothing when another profile's session is what the slot now holds", async () => {
    const h = harness();
    const stale = instanceIn(h, targetKey);
    h.sessions.observe(
      {
        ...snapshot(300),
        otherSessions: [
          row(
            targetKey,
            {
              accountId: "333333333333",
              accountName: null,
              principal: "arn:aws:iam::333333333333:role/OtherRole",
            },
            false,
          ),
        ],
      },
      [],
      Object.values(active.graph.profilesByName),
      active.revision,
    );

    expect(await h.coordinator.startSignOut(stale)).toMatchObject({
      ok: false,
      code: "TARGET_UNSAFE",
    });
    expect(h.browser.signOutOpens).toBe(0);
    expect(await h.lifecycle.read(101)).toEqual([]);
  });

  it("re-reads configuration immediately before opening Sign out and rejects drift", async () => {
    const h = harness();
    const changed = structuredClone(active);
    changed.revision = 5;
    h.setLifecycleSaveHook(() => h.setActive(changed));
    expect(
      await h.coordinator.startSignOut(instanceIn(h, targetKey)),
    ).toMatchObject({
      ok: true,
      operation: {
        state: "manual_fallback",
        failureCode: "CONFIGURATION_CHANGED",
      },
    });
    expect(h.browser.signOutOpens).toBe(0);
  });

  it("confirms Sign out only from a fresh exact disappearance and count decrease", async () => {
    const h = harness();
    const started = await h.coordinator.startSignOut(instanceIn(h, targetKey));
    expect(started).toMatchObject({
      ok: true,
      operation: { kind: "sign_out", state: "awaiting_user_action" },
    });
    h.setNow(120);
    await h.coordinator.observeSnapshot({
      ...snapshot(120),
      awsReportedSessionCount: 2,
    });
    expect(
      h.sessions.records().find((item) => item.identitySlotKey === targetKey)
        ?.status,
    ).toBe("active");
    h.setNow(121);
    await h.coordinator.observeSnapshot(snapshot(121, false));
    expect(
      h.sessions.records().find((item) => item.identitySlotKey === targetKey)
        ?.status,
    ).toBe("inactive");
  });

  // Leaving the role where there is only one session to leave.
  //
  // Both of the old guards were multi-session shapes wearing safety clothes.
  // The target was looked for in `otherSessions` — but there you sign out a
  // slot you are NOT reading, and here the session being left is the one the
  // page is showing. And the count was required to drop — but there is one
  // session, so it is 1 before and 1 after, and nothing publishes it anyway.
  // Together they refused every legacy sign-out without ever saying why.
  describe("Signing out where the Console holds one session", () => {
    it("is allowed, even though nothing publishes a session count", async () => {
      const h = harness(true);

      await expect(
        h.coordinator.startSignOut(instanceIn(h, SINGLE_CONSOLE_SESSION_KEY)),
      ).resolves.toMatchObject({
        ok: true,
        operation: { kind: "sign_out", state: "awaiting_user_action" },
      });
    });

    // What "gone" looks like here. The slot does not disappear — it is the only
    // one — so the witness is the identity moving, which the registry records by
    // bumping the record's generation.
    it("is confirmed when the slot comes back holding somebody else", async () => {
      const h = harness(true);
      await h.coordinator.startSignOut(
        instanceIn(h, SINGLE_CONSOLE_SESSION_KEY),
      );
      // The repository drops terminal operations on read, so what state it
      // ended in is only visible as it is written.
      const states: string[] = [];
      const save = h.lifecycle.save;
      h.lifecycle.save = async (operation, now) => {
        states.push(operation.state);
        return save(operation, now);
      };

      // Still the role. Nothing has happened yet.
      h.setNow(120);
      await h.coordinator.observeSnapshot(singleSnapshot(120));
      const record = () =>
        h.sessions
          .records()
          .find((item) => item.identitySlotKey === SINGLE_CONSOLE_SESSION_KEY)!;
      expect(record().matchedProfileName).toBe("working");

      // Back at the basis: the same slot, a different identity.
      h.setNow(121);
      const basis: ObservedIdentity = {
        accountId: "111111111111",
        accountName: "Main",
        principal: "arn:aws:iam::111111111111:user/someone",
      };
      h.sessions.observe(
        singleSnapshot(121, basis),
        [
          {
            id: 8,
            url: "https://us-east-1.console.aws.amazon.com/service/one",
          },
        ],
        Object.values(active.graph.profilesByName),
        active.revision,
      );
      await h.coordinator.observeSnapshot(singleSnapshot(121, basis));

      // The record is not deactivated — it is active, holding the basis. What
      // deactivation was for is taking the role's claims off it, and displacing
      // the identity already did that.
      expect(record().status).toBe("active");
      expect(record().matchedProfileName).toBeNull();
      expect(states).toContain("confirmed");
      expect(states).not.toContain("manual_fallback");
    });
  });

  it("rejects hard reactivation when fresh source identity or configuration drifts", async () => {
    const mismatch = harness();
    mismatch.sessions.confirmDeactivate(targetKey, 105);
    mismatch.browser.freshSnapshot = {
      ...snapshot(100),
      current: row(
        sourceKey,
        { ...sourceIdentity, accountId: "333333333333" },
        true,
      ),
    };
    expect(
      await mismatch.coordinator.startHardReactivation("working"),
    ).toMatchObject({
      ok: true,
      operation: {
        state: "manual_fallback",
        failureCode: "SOURCE_UNAVAILABLE",
      },
    });
    expect(mismatch.browser.opened).toEqual([]);

    const drift = harness();
    drift.sessions.confirmDeactivate(targetKey, 105);
    drift.browser.freshSnapshot = snapshot(100);
    const changed = structuredClone(active);
    changed.revision = 5;
    drift.browser.freshSnapshotHook = () => drift.setActive(changed);
    expect(
      await drift.coordinator.startHardReactivation("working"),
    ).toMatchObject({
      ok: true,
      operation: { state: "manual_fallback" },
    });
    expect(drift.browser.opened).toEqual([]);
  });

  // A DIRECT SWITCH MAKES A SESSION TOO.
  //
  // It confirms which profile the session is and deliberately withholds the
  // `managed_role` claim, because it never identified a session it was posted
  // from. The list demanded that claim, so a live, confirmed, one-tab session
  // sat there with no remaining time, no renewal and no sign-out — next to an
  // issued session in the same window that had all three.
  // 実測 2026-08-24, from a state report.
  it("lists a session made by a direct switch, which claims no chain", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.originalProvenance = "unknown";
    target.credentialOrigin = "switch";

    const row = (
      await h.coordinator.sessionView("popup", fromRegularWindow)
    ).rows.find((item) => item.rowId === targetKey)!;

    expect(row.profileName).toBe("working");
    expect(row.expiresAt).not.toBeUndefined();
    expect(row.commands.map((command) => command.kind)).toContain(
      "START_SIGN_OUT",
    );
  });

  // EVERY CARD IS A THING TO DO, and a session that ended with no page left on
  // it is not one — it is history, and the way back to that role is the profile
  // list. `ended` used to keep those out by accident; reading a passed expiry as
  // the stated cause removed the accident and the popup filled with sessions
  // from previous days. 実測 2026-08-24: five cards for two profiles, three of
  // them dead since the day before.
  it("leaves out an expired session no page is waiting on", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [];

    expect(
      (await h.coordinator.sessionView("popup", fromRegularWindow)).rows.map(
        (row) => row.profileName,
      ),
    ).not.toContain("working");
  });

  it("keeps the one whose pages are still on it", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];

    expect(
      (await h.coordinator.sessionView("popup", fromRegularWindow)).rows.map(
        (row) => row.profileName,
      ),
    ).toContain("working");
  });

  // A SESSION IT NEVER IDENTIFIED IS STILL A SESSION.
  //
  // It used to be left out entirely, on the reasoning that `confirmed` is what
  // earns a claim — which is right about the CLAIM and wrong about the row.
  // This extension is built on the multi-session Console, where AWS shows the
  // reader its own list; one that leaves sessions out is read against that
  // list, and the difference reads as the extension having lost track. 実測
  // 2026-08-25: AWS showed three, the popup showed two.
  //
  // So it is reported, and it is reported with the one act that needs no name.
  //
  // "Nothing to act on" was the older answer and it was wrong in one place:
  // signing out ends the session in a slot, and the slot is known. Withholding
  // it made a live session the reader was holding into a row they could only
  // look at — 実測 2026-08-25, the same report.
  //
  // UNIDENTIFIED NOW MEANS NO CANDIDATE. Dropping the confirmation is not
  // enough to reach this state any more — the configuration in force is asked
  // as well, and it names exactly one profile of this account and this role
  // (the case below). So the identity is moved to a role nothing declares,
  // which is what "it never identified this session" actually is.
  it("reports a session it never identified, and offers the act that needs no name", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.matchConfidence = "unknown";
    target.identity = {
      ...target.identity,
      principal: "arn:aws:iam::222222222222:role/DeclaredNowhere",
    };

    const { rows } = await h.coordinator.sessionView(
      "popup",
      fromRegularWindow,
    );
    const row = rows.find((item) => item.rowId === targetKey)!;

    expect(row.profileName).toBeNull();
    expect(row.entryProfileName).toBeNull();
    expect(row.resolution).toBe("none");
    expect(row.attribution).toBe("unconfirmed");
    // Nothing that needs a name is offered: entering again is posting a switch
    // for a profile, and there is none.
    expect(row.route).toBe("detached");
    expect(h.decisionsOf(targetKey)?.declineReason).toBe("identity-unresolved");
    expect(row.commands.map((command) => command.kind)).toEqual([
      "START_SIGN_OUT",
    ]);
    // Named by what AWS calls it, because the configuration cannot.
    expect(row.accountId).toBe("222222222222");
    expect(row.principalLabel).toBeTruthy();
  });

  // AN ISSUED SESSION HAS NO SOURCE, AND NEVER NEEDED ONE.
  //
  // The automatic path settled this on 2026-08-21 (`renewal.ts`): a session
  // issued through Identity Center is the floor of its own chain, so asking
  // which session it came from and refusing when the answer is none refused
  // the one kind that can always be renewed. The hand-pressed path kept
  // asking. These fix the state the source is missing IN — the source session
  // is unmatched — so a test that passes by accident, because the source
  // happened to be open, cannot.
  const issuedHarness = () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.credentialOrigin = "issue";
    // NOTHING TO POST FROM, and saying so takes the IDENTITY away and not just
    // the confirmation. A source whose confirmation was lost is still the
    // session this profile's switch is posted from — the configuration still
    // names it — so blanking the name alone stopped being "there is no source"
    // and started being "the source is unconfirmed", which is a different
    // fixture and not the one these two tests are about.
    const source = h.sessions
      .records()
      .find((item) => item.identitySlotKey === sourceKey)!;
    source.matchedProfileName = null;
    source.identity = {
      ...source.identity,
      principal: "arn:aws:iam::111111111111:role/DeclaredNowhere",
    };
    return h;
  };

  // WHICH WAY THE CONFIRMATION WENT, WHERE IT SURVIVES THE RELOAD.
  //
  // Nobody watches a re-issue happen: there is no page of ours, AWS's list is
  // what says where it landed, and the reader meets the answer as a session
  // that is either labelled or not. When it goes wrong — the wrong session
  // attached, or nothing attached at all — this act was the only thing that
  // could say why, and it was not being written.
  it("says which way it correlated a re-issue, and on which two reads", async () => {
    const h = issuedHarness();
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    // What issuing again actually does: AWS answers with a session, and the
    // slot the dead one had is the one it comes back in (実測 2026-08-04).
    h.browser.reissueHook = () => {
      h.sessions
        .records()
        .find((item) => item.identitySlotKey === targetKey)!.status = "active";
    };
    h.setNow(300);

    expect(await h.coordinator.authorizeRecovery(8)).toEqual({
      ok: true,
      operation: null,
    });

    const act = h.acts.find((item) => item.code === "SESSION_LANDING_DECIDED")!;
    expect(act).toBeTruthy();
    expect(act.detail).toMatchObject({
      branch: "activation",
      decision: "advance",
    });
    // And the moments, because a correlation named without them cannot be
    // checked against anything afterwards.
    expect(typeof act.detail.observedBefore).toBe("number");

    // EVERY KEY SURVIVES THE ALLOWLIST. A detail nothing lets through is a
    // detail nobody will ever read, and the ring drops it in silence.
    const rendered = renderStateReport({
      ...blankLifecycleReport,
      acts: [
        createProviderDiagnosticEvent({
          at: 200,
          providerId: "session-lifecycle",
          area: "session",
          level: "info",
          code: act.code,
          detail: act.detail,
        }),
      ],
    });
    expect(rendered).toContain("branch=activation");
    expect(rendered).toContain("decision=advance");
    expect(rendered).toContain("observedBefore=");
  });

  it("routes an issued session whose source is not open through the issuer", async () => {
    const h = issuedHarness();
    const row = (
      await h.coordinator.sessionView("popup", fromRegularWindow)
    ).rows.find((item) => item.rowId === targetKey)!;

    expect(row.profileName).toBe("working");
    expect(row.route).toBe("reissue");
    expect(h.decisionsOf(targetKey)?.declineReason).toBeNull();
  });

  // WHICH ROUTE A ROW DRAWS IS THE PLAN'S ANSWER, AND THE PLAN IS ASKED WHAT
  // THE ISSUER SAID.
  //
  // 実測 2026-08-24: issuing was off for a while, so sessions of Identity
  // Center profiles were made by switching instead — and each of them was told
  // "sign in to the source first" for the rest of its life, with the source
  // usually gone in the same instant it was (a chain expires at both ends at
  // once). How the session was BORN is an accident; what the issuer can do is
  // the fact.
  //
  // Set up through the coordinator's own port rather than by writing a route
  // anywhere: the issuer's answer travels into the one pure function that
  // decides routes, and this test would pass just as well if it did not.
  const switchBornWithSourceClosed = (h: ReturnType<typeof harness>) => {
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.credentialOrigin = "switch";
    target.credentialSourceSlotKey = sourceKey;
    h.sessions
      .records()
      .find((item) => item.identitySlotKey === sourceKey)!.status = "ended";
  };

  it("routes through the issuer when it would answer, though the session was born from a switch", async () => {
    const h = harness();
    switchBornWithSourceClosed(h);
    h.browser.issuableProfiles.add("working");

    const row = (
      await h.coordinator.sessionView("popup", fromRegularWindow)
    ).rows.find((item) => item.rowId === targetKey)!;

    expect(row.route).toBe("reissue");
    expect(h.decisionsOf(targetKey)?.declineReason).toBeNull();
  });

  // The other direction, and the reason the answer is not simply "always
  // offer": an issuer that says no leaves the source as the only way, and the
  // reader is told the truth about the source.
  it("says the source is the way when the issuer would not answer", async () => {
    const h = harness();
    switchBornWithSourceClosed(h);

    const row = (
      await h.coordinator.sessionView("popup", fromRegularWindow)
    ).rows.find((item) => item.rowId === targetKey)!;

    expect(row.route).toBe("detached");
    expect(h.decisionsOf(targetKey)?.declineReason).toBe("source-not-held");
  });

  // AND "COULD NOT ASK" IS NOT "WAS TOLD NO". A build with no issuer wired
  // knows nothing about the profile, and saying "sign in to the source first"
  // there is stating as fact the very thing that was never established — which
  // is how 実測 2026-08-24 read to the person in front of it.
  it("does not answer for the issuer when nobody could ask it", async () => {
    const h = harness();
    switchBornWithSourceClosed(h);
    h.browser.canReissue = undefined;

    const row = (
      await h.coordinator.sessionView("popup", fromRegularWindow)
    ).rows.find((item) => item.rowId === targetKey)!;

    expect(row.route).toBe("detached");
    expect(h.decisionsOf(targetKey)?.declineReason).toBe("issuer-unknown");
  });

  // WHY THERE IS NO WAY BACK IN HAS TO BE DECIDED WHERE IT IS KNOWN. By the
  // time the popup holds a row, the situation the reader is in has been thrown
  // away unless the row says which one it was — and the three have three
  // different moves: open the source, pick between two of them, or accept that
  // nothing recorded one.
  it("tells the ways a renewal can be blocked apart", async () => {
    const rowFor = async (h: ReturnType<typeof harness>) => {
      const row = (
        await h.coordinator.sessionView("popup", fromRegularWindow)
      ).rows.find((item) => item.rowId === targetKey)!;
      return {
        route: row.route,
        declineReason: h.decisionsOf(targetKey)?.declineReason,
      };
    };

    // Nothing recorded the session this one was posted from.
    expect((await rowFor(harness())).declineReason).toBe("no-source-recorded");

    const open = harness();
    open.sessions
      .records()
      .find(
        (item) => item.identitySlotKey === targetKey,
      )!.credentialSourceSlotKey = sourceKey;
    const openRow = await rowFor(open);
    expect(openRow.route).toBe("from-session");
    expect(openRow.declineReason).toBeNull();

    const closed = harness();
    closed.sessions
      .records()
      .find(
        (item) => item.identitySlotKey === targetKey,
      )!.credentialSourceSlotKey = sourceKey;
    closed.sessions
      .records()
      .find((item) => item.identitySlotKey === sourceKey)!.status = "ended";
    expect((await rowFor(closed)).declineReason).toBe("source-not-held");
  });

  // Whether re-issuing is the right answer for a session that is INACTIVE has
  // not been measured, so the hard path is deliberately untouched by the
  // branch above. This says so, and fails if somebody widens it silently.
  it("leaves hard reactivation on the source path", async () => {
    const h = issuedHarness();
    h.sessions.confirmDeactivate(targetKey, 105);
    h.browser.freshSnapshot = snapshot(100);

    expect(await h.coordinator.startHardReactivation("working")).toEqual({
      ok: false,
      code: "SOURCE_UNAVAILABLE",
    });
    expect(h.browser.reissued).toEqual([]);
  });

  it("hard reactivation is inactive-only and increments generation and epoch once", async () => {
    const h = harness();
    h.browser.freshSnapshot = snapshot(100);
    expect(await h.coordinator.startHardReactivation("working")).toEqual({
      ok: false,
      code: "TARGET_UNSAFE",
    });
    h.sessions.confirmDeactivate(targetKey, 105);
    expect(await h.coordinator.startHardReactivation("working")).toMatchObject({
      ok: true,
      operation: { kind: "hard_renewal" },
    });
    await h.coordinator.prepareManualReentryTab(99);
    h.setNow(130);
    await h.coordinator.recordManualSubmitEvidence(99, {
      transitionId: "operation-1",
      valid: true,
      sourceIdentitySlotKey: sourceKey,
    });
    expect(
      await h.coordinator.confirmReentryResult({
        tabId: 99,
        identitySlotKey: targetKey,
        identity: targetIdentity,
        observedAt: 140,
      }),
    ).toBe(true);
    expect(
      h.sessions.records().find((item) => item.identitySlotKey === targetKey),
    ).toMatchObject({
      status: "active",
      generation: 2,
      activationEpoch: 2,
    });
  });

  // EVERY ACT A ROW OFFERS CAN BE CARRIED OUT WITH THE TOKEN THAT ROW CARRIES.
  //
  // The other two row acts were proved that way and this one was not: the tests
  // that exercised it called the coordinator directly, so the only thing never
  // checked was the half in between — that the row an INACTIVE session is drawn
  // as offers a token the authority will honour. A row that draws a button its
  // own token cannot spend is exactly the fault ④-1 was raised for.
  it("carries a hard reactivation from the row that offers it to the page it opens", async () => {
    const h = harness();
    h.setSettings(true);
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    // The recorded edge, which is what makes the plan `from-session` — the one
    // route a hard reactivation is offered on.
    target.credentialOrigin = "switch";
    target.credentialSourceSlotKey = sourceKey;
    target.credentialSourceProfileName = "credential";
    // AWS stopped listing it: the session is gone and the slot is still the
    // reader's. That is what `inactive` means, and there is no other way into
    // it than the registry's own confirmation.
    expect(h.sessions.confirmDeactivate(targetKey, 105)).not.toBeNull();
    h.browser.freshSnapshot = snapshot(100);

    const router = lifecycleRouter(h);
    const row = rowFor(
      await router.dispatch(viewRequest("list-inactive")),
      "working",
    )!;
    expect(row.status).toBe("inactive");
    expect(row.route).toBe("from-session");
    expect(row.commands.map((command) => command.kind)).toEqual([
      "START_HARD_REACTIVATION",
    ]);

    const pressed = await router.dispatch(
      runRequest(
        "reactivate",
        "START_HARD_REACTIVATION",
        tokenOn(row, "START_HARD_REACTIVATION") as string,
        row.instance,
        row.parent,
      ),
    );

    expect(pressed.ok).toBe(true);
    // AND THE PAGE WAS ACTUALLY OPENED. The act is a switch posted from the
    // source, so the proof that it was carried out is AWS's own control being
    // driven — not a return value.
    expect(h.browser.opened).toEqual([
      "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=WorkingRole",
    ]);
    expect(await h.lifecycle.read(110)).toMatchObject([
      {
        kind: "hard_renewal",
        state: "native_control_opened",
        targetIdentitySlotKey: targetKey,
      },
    ]);
  });

  it("creates guided enablement only after the exact native control is verified", async () => {
    const h = harness();
    h.sessions.observe(
      { ...snapshot(100), multiSessionState: "disabled" },
      [
        {
          id: 7,
          url: "https://source-slot.us-east-1.console.aws.amazon.com/",
        },
      ],
      Object.values(active.graph.profilesByName),
      active.revision,
    );
    expect(await h.coordinator.startMultiSessionEnable()).toMatchObject({
      ok: true,
      operation: {
        kind: "multi_session_enable",
        state: "awaiting_user_action",
      },
    });
    await h.coordinator.observeSnapshot(snapshot(120), 7);
    expect(await h.lifecycle.read(121)).toEqual([]);
  });

  it("rejects old, equal-time, and cross-tab enablement snapshots", async () => {
    for (const [observedAt, tabId] of [
      [99, 7],
      [100, 7],
      [120, 8],
    ] as const) {
      const h = harness();
      h.sessions.observe(
        { ...snapshot(100), multiSessionState: "disabled" },
        [{ id: 7, url: h.browser.urls.get(7)! }],
        Object.values(active.graph.profilesByName),
        active.revision,
      );
      await h.coordinator.startMultiSessionEnable();
      await h.coordinator.observeSnapshot(snapshot(observedAt), tabId);
      expect(await h.lifecycle.read(121)).toHaveLength(1);
    }
  });

  it("does not create an enablement operation when the control never mounts", async () => {
    const h = harness();
    h.sessions.observe(
      { ...snapshot(100), multiSessionState: "disabled" },
      [],
      Object.values(active.graph.profilesByName),
      active.revision,
    );
    h.browser.openMultiSessionEnablement = async () => null;
    expect(await h.coordinator.startMultiSessionEnable()).toEqual({
      ok: false,
      code: "NATIVE_CONTROL_UNAVAILABLE",
    });
    expect(await h.lifecycle.read(101)).toEqual([]);
  });
});

describe("Phase 4 recovery integration", () => {
  // THE OTHER HALF OF LETTING A SESSION LAPSE.
  //
  // An unused session is allowed to end so an unattended browser stops minting
  // one every hour for nobody. That trade is only fair if getting back is one
  // press, and the reader is looking at AWS's own expiry dialog rather than at
  // the popup — so the offer goes to the page.
  it("offers the way back when there is a session to post the switch from", async () => {
    const h = harness();

    const recovery = await h.coordinator.observeExpired(
      8,
      h.browser.urls.get(8)!,
      150,
    );

    expect(recovery?.sourceIdentitySlotKey).not.toBeNull();
    expect(h.browser.resumeOffers).toMatchObject([
      { key: targetKey, profileName: "working" },
    ]);
  });

  // 内部仕様書 §4.4: AWS shows the SIGN-OUT dialog past an expiry, and shows
  // the same one on an explicit sign-out. Only the record's own expiry tells
  // them apart.
  it("treats the sign-out dialog as an expiry once the record's expiry has passed", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.expiresAt = 120;

    const recovery = await h.coordinator.observeExpired(
      8,
      h.browser.urls.get(8)!,
      150,
      "signed-out",
    );

    expect(recovery?.sourceIdentitySlotKey).not.toBeNull();
    expect(h.browser.resumeOffers).toMatchObject([
      { key: targetKey, profileName: "working" },
    ]);
  });

  it("does not treat the sign-out dialog as an expiry before the record's expiry", async () => {
    for (const expiresAt of [null, 151]) {
      const h = harness();
      const target = h.sessions
        .records()
        .find((item) => item.identitySlotKey === targetKey)!;
      target.expiresAt = expiresAt;
      const status = target.status;

      const recovery = await h.coordinator.observeExpired(
        8,
        h.browser.urls.get(8)!,
        150,
        "signed-out",
      );

      expect(recovery).toBeNull();
      expect(h.browser.resumeOffers).toEqual([]);
      expect(target.status).toBe(status);
    }
  });

  // THE OFFER ASKS WHAT THE PRESS WOULD DO. A switch needs AWS's session count
  // under its ceiling, and a press at the ceiling is refused at once. The offer
  // used to ask only whether there was a source, so it drew a button whose press
  // answered CAPACITY_UNAVAILABLE and sent the reader to the popup.
  it("withholds the offer when the switch would be refused for the session ceiling", async () => {
    const h = harness();
    h.sessions.getWorkspace()!.awsReportedSessionCount = 5;

    const recovery = await h.coordinator.observeExpired(
      8,
      h.browser.urls.get(8)!,
      150,
    );

    expect(recovery?.sourceIdentitySlotKey).not.toBeNull();
    expect(h.browser.resumeOffers).toEqual([]);
    expect(await h.coordinator.authorizeRecovery(8)).toMatchObject({
      ok: true,
      operation: {
        state: "manual_fallback",
        failureCode: "CAPACITY_UNAVAILABLE",
      },
    });
  });

  // NO RECOVERY IS OFFERED WHILE THE READER HAS TURNED LIFECYCLE AUTOMATION OFF.
  // The press refuses with ADAPTER_UNSUPPORTED in that state, so a button here
  // would promise what the coordinator will not do.
  it("withholds the offer when lifecycle automation is turned off", async () => {
    const h = harness();
    h.setSettings(false);

    const recovery = await h.coordinator.observeExpired(
      8,
      h.browser.urls.get(8)!,
      150,
    );

    expect(recovery?.state).toBe("detected");
    expect(h.browser.resumeOffers).toEqual([]);
  });

  // AND WHEN THERE IS NOTHING TO POST FROM, BECAUSE IT DOES NOT POST.
  //
  // An issued session has no source and needs none: it is re-issued. The offer
  // was gated on a source anyway, so the reader looking at AWS's timeout
  // screen saw nothing of ours — and took AWS's own way out, which recovered
  // into the base identity and left the role session gone.
  // 実測 2026-08-24.
  const issuedHarness = (repository?: SessionRegistryRepository) => {
    const h = harness(false, repository);
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.credentialOrigin = "issue";
    // See the identical fixture above: "no source" means the configuration
    // resolves NO session to that profile, which the confirmation alone no
    // longer decides.
    const source = h.sessions
      .records()
      .find((item) => item.identitySlotKey === sourceKey)!;
    source.matchedProfileName = null;
    source.identity = {
      ...source.identity,
      principal: "arn:aws:iam::111111111111:role/DeclaredNowhere",
    };
    return h;
  };

  const sourceLapsedHarness = () => {
    const h = harness();
    const source = h.sessions
      .records()
      .find((item) => item.identitySlotKey === sourceKey)!;
    source.matchedProfileName = null;
    source.identity = {
      ...source.identity,
      principal: "arn:aws:iam::111111111111:role/DeclaredNowhere",
    };
    return h;
  };

  it("offers the way back to an issued session with no source at all", async () => {
    const h = issuedHarness();

    const recovery = await h.coordinator.observeExpired(
      8,
      h.browser.urls.get(8)!,
      150,
    );

    expect(recovery?.sourceIdentitySlotKey).toBeNull();
    expect(h.browser.resumeOffers).toMatchObject([
      { key: targetKey, profileName: "working" },
    ]);
  });

  it("keeps that offer by issuing again, never by opening a switch form", async () => {
    const h = issuedHarness();
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);

    expect(await h.coordinator.authorizeRecovery(8)).toEqual({
      ok: true,
      operation: null,
    });
    expect(h.browser.reissued).toEqual(["working"]);
    expect(h.browser.opened).toEqual([]);
  });

  it("falls back to the manual path when the issuer declines", async () => {
    const h = issuedHarness();
    h.browser.reissueAnswer = { ok: false, code: "ISSUE_DECLINED" };
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);

    expect(await h.coordinator.authorizeRecovery(8)).toMatchObject({
      ok: true,
      operation: { state: "manual_fallback", failureCode: "ISSUE_DECLINED" },
    });
  });

  // A LAPSE NOBODY SAW, brought all the way to the page.
  //
  // The sweep (`lapseExpired`) ends a record from AWS's own published expiry and
  // needs no page for it — which is why it stops short of the part that does:
  // which tabs were on the session, where to come back to, and the offer itself.
  // Waking up to an ended session used to produce a correct record and nothing
  // else. 実測 2026-08-24: AWS's timeout screen with nothing of ours on it, and
  // the reader took AWS's own way out into the base identity.
  it("offers the way back for a session that ended while nobody was looking", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(h.browser.resumeOffers).toMatchObject([
      { key: targetKey, profileName: "working" },
    ]);
    // And the page it comes back to, which is the whole reason the tabs are
    // captured rather than the slot alone.
    expect(await h.coordinator.authorizeRecovery(8)).toEqual({
      ok: true,
      operation: null,
    });
    expect(h.browser.reissued).toEqual(["working"]);
  });

  it("issues nothing when a session lapses under the reader, and offers the way back", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(h.browser.reissued).toEqual([]);
    expect(h.browser.resumeOffers).toMatchObject([
      { key: targetKey, profileName: "working" },
    ]);
  });

  // AWS's own number is not replaced by the moment the worker happened to wake.
  // The dialog path stamps `visible-expired` because "by now" is all it knows;
  // here the expiry itself is known and already stored.
  it("leaves the expiry AWS published where it is", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.expiresAt = 120;
    target.expirationSource = "exact";

    await h.coordinator.noteLapsed([target], 150);

    const after = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    expect(after.expiresAt).toBe(120);
    expect(after.expirationSource).toBe("exact");
  });

  // A tab the reader has taken somewhere else is not a page waiting to come
  // back, and offering it one would put our element on a page that has nothing
  // to do with the session that ended.
  it("says nothing when no tab is still on the session", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    for (const tabId of target.tabIds)
      h.browser.urls.set(tabId, "https://example.com/");

    await h.coordinator.noteLapsed([target], 150);

    expect(h.browser.resumeOffers).toEqual([]);
  });

  it("notes why a lapse of an unnamed session got no offer", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.matchConfidence = "unknown";

    await h.coordinator.noteLapsed([target], 150);

    expect(
      h.acts.filter((act) => act.code === "SESSION_LAPSE_UNOFFERED"),
    ).toEqual([
      {
        code: "SESSION_LAPSE_UNOFFERED",
        detail: {
          slot: "target-slot",
          reason: "unnamed",
          confidence: "unknown",
        },
      },
    ]);
    expect(h.acts.some((act) => act.code === "SESSION_LAPSED")).toBe(false);
    expect((await h.recovery.read(151)).recoveries).toEqual([]);
    expect(h.browser.resumeOffers).toEqual([]);
  });

  it("notes the offer when a lapse is offered", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(
      h.acts.filter((act) => act.code === "SESSION_RESUME_OFFERED"),
    ).toEqual([
      {
        code: "SESSION_RESUME_OFFERED",
        detail: { slot: "target-slot", profile: "working" },
      },
    ]);
    expect(h.acts.some((act) => act.code === "SESSION_LAPSE_UNOFFERED")).toBe(
      false,
    );
  });

  it("notes the lapse and the offer once per incarnation of an expired session", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    const offered = () =>
      h.acts.filter((act) => act.code === "SESSION_RESUME_OFFERED");
    const lapsed = () => h.acts.filter((act) => act.code === "SESSION_LAPSED");

    await h.coordinator.noteLapsed([target], 150);
    await h.coordinator.noteLapsed([target], 160);

    expect(offered()).toHaveLength(1);
    expect(lapsed()).toHaveLength(1);

    await h.wake().noteLapsed([target], 162);

    expect(offered()).toHaveLength(1);
    expect(lapsed()).toHaveLength(1);

    await h.recovery.mutate((state) => {
      state.recoveries = [];
      state.tabs = [];
    }, 165);
    target.activationEpoch += 1;
    await h.coordinator.noteLapsed([target], 170);

    expect(offered()).toHaveLength(2);
    expect(lapsed()).toHaveLength(2);
  });

  it("tells the reader which source to reopen when the source has no open session", async () => {
    const h = sourceLapsedHarness();
    h.setSettings(true, "ja");
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    const reopen = () =>
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED");

    await h.coordinator.noteLapsed([target], 150);

    expect(h.browser.sourceLapsedNotices).toEqual([
      { key: targetKey, sourceProfileName: "credential", locale: "ja" },
    ]);
    expect(reopen()).toEqual([
      {
        code: "SESSION_SOURCE_REOPEN_ADVISED",
        detail: {
          slot: "target-slot",
          profile: "working",
          source: "credential",
        },
      },
    ]);
    expect(h.browser.resumeOffers).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_LAPSE_UNOFFERED"),
    ).toEqual([
      {
        code: "SESSION_LAPSE_UNOFFERED",
        detail: {
          slot: "target-slot",
          reason: "refused",
          profile: "working",
          code: "SOURCE_UNAVAILABLE",
        },
      },
    ]);
  });

  it("tells the reader about a lapsed source only once per lapse", async () => {
    const h = sourceLapsedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    const reopen = () =>
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED");

    await h.coordinator.noteLapsed([target], 150);
    await h.coordinator.noteLapsed([target], 160);

    expect(reopen()).toHaveLength(1);

    await h.recovery.mutate((state) => {
      state.recoveries = [];
      state.tabs = [];
    }, 165);
    target.activationEpoch += 1;
    await h.coordinator.noteLapsed([target], 170);

    expect(reopen()).toHaveLength(2);
  });

  it("does not tell the reader to reopen the source when the lapse is offered", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(h.browser.resumeOffers).toHaveLength(1);
    expect(h.browser.sourceLapsedNotices).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED"),
    ).toEqual([]);
  });

  it("does not tell the reader to reopen the source when a postable source is offered", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(h.browser.resumeOffers).toHaveLength(1);
    expect(h.browser.sourceLapsedNotices).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED"),
    ).toEqual([]);
  });

  it("does not tell the reader to reopen the source when the session ceiling refuses the switch", async () => {
    const h = harness();
    h.sessions.getWorkspace()!.awsReportedSessionCount = 5;
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(
      h.acts.filter((act) => act.code === "SESSION_LAPSE_UNOFFERED"),
    ).toEqual([
      {
        code: "SESSION_LAPSE_UNOFFERED",
        detail: {
          slot: "target-slot",
          reason: "refused",
          profile: "working",
          code: "CAPACITY_UNAVAILABLE",
        },
      },
    ]);
    expect(h.browser.sourceLapsedNotices).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED"),
    ).toEqual([]);
  });

  it("does not tell the reader to reopen an ambiguous source", async () => {
    const h = harness();
    h.sessions.observe(
      {
        ...snapshot(140),
        otherSessions: [
          row(targetKey, targetIdentity, false),
          row(oldTargetKey, sourceIdentity, false),
        ],
        awsReportedSessionCount: 3,
      },
      [
        {
          id: 7,
          url: "https://source-slot.us-east-1.console.aws.amazon.com/",
        },
        {
          id: 8,
          url: "https://target-slot.us-east-1.console.aws.amazon.com/service/one",
        },
        {
          id: 9,
          url: "https://target-slot.us-east-1.console.aws.amazon.com/service/two",
        },
      ],
      Object.values(active.graph.profilesByName),
      active.revision,
    );
    const oldSource = h.sessions
      .records()
      .find((item) => item.identitySlotKey === oldTargetKey)!;
    oldSource.matchedProfileName = "credential";
    oldSource.matchConfidence = "confirmed";
    const reobserved = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    reobserved.status = "expired";

    await h.coordinator.noteLapsed([reobserved], 150);

    expect(h.browser.resumeOffers).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_LAPSE_UNOFFERED"),
    ).toEqual([
      {
        code: "SESSION_LAPSE_UNOFFERED",
        detail: {
          slot: "target-slot",
          reason: "refused",
          profile: "working",
          code: "SOURCE_UNAVAILABLE",
        },
      },
    ]);
    expect(h.browser.sourceLapsedNotices).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED"),
    ).toEqual([]);
  });

  it("does not tell the reader to reopen the source when the resume prompt is turned off", async () => {
    const h = sourceLapsedHarness();
    h.setRawSettings({
      schemaVersion: 1,
      lifecycleAutomationEnabled: true,
      locale: "en",
      consoleEnhancements: {
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        resumePrompt: false,
      },
    });
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED"),
    ).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_LAPSE_UNOFFERED"),
    ).toEqual([
      {
        code: "SESSION_LAPSE_UNOFFERED",
        detail: {
          slot: "target-slot",
          reason: "refused",
          profile: "working",
          code: "SOURCE_UNAVAILABLE",
        },
      },
    ]);
  });

  it("does not fail a lapse when the browser cannot tell the reader about the source", async () => {
    const h = sourceLapsedHarness();
    h.browser.announceSourceLapsed = undefined;
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await expect(
      h.coordinator.noteLapsed([target], 150),
    ).resolves.toBeUndefined();

    expect(
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED"),
    ).toEqual([]);
  });

  it("does not tell the reader to reopen the source when lifecycle automation is off", async () => {
    const h = sourceLapsedHarness();
    h.setSettings(false);
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";

    await h.coordinator.noteLapsed([target], 150);

    expect(h.browser.sourceLapsedNotices).toEqual([]);
    expect(
      h.acts.filter((act) => act.code === "SESSION_SOURCE_REOPEN_ADVISED"),
    ).toEqual([]);
  });

  it("notes an ended session nobody lapsed once per incarnation", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "ended";
    target.expirationSource = "unknown";
    target.expiresAt = null;
    const ended = () =>
      h.acts.filter((act) => act.code === "SESSION_ENDED_UNLAPSED");

    await h.coordinator.noteEndedUnlapsed([target], 150);
    await h.coordinator.noteEndedUnlapsed([target], 150);

    expect(ended()).toEqual([
      {
        code: "SESSION_ENDED_UNLAPSED",
        detail: {
          slot: "target-slot",
          profile: "working",
          source: "unknown",
          expiresIn: "none",
        },
      },
    ]);

    await h.wake().noteEndedUnlapsed([target], 150);

    expect(ended()).toHaveLength(1);

    target.activationEpoch += 1;
    await h.wake().noteEndedUnlapsed([target], 150);

    expect(ended()).toHaveLength(2);
  });

  it("forgets the oldest notes once the memory is full", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "ended";
    target.expirationSource = "unknown";
    target.expiresAt = null;
    const ended = () =>
      h.acts.filter((act) => act.code === "SESSION_ENDED_UNLAPSED");
    const small = h.wake(2);

    for (const epoch of [1, 2, 3]) {
      target.activationEpoch = epoch;
      await small.noteEndedUnlapsed([target], 150);
    }
    expect(ended()).toHaveLength(3);
    expect(
      (h.notedOnceArea.value["sessions.notedOnce"] as string[]).length,
    ).toBe(2);

    target.activationEpoch = 3;
    await small.noteEndedUnlapsed([target], 150);
    expect(ended()).toHaveLength(3);

    target.activationEpoch = 1;
    await small.noteEndedUnlapsed([target], 150);
    expect(ended()).toHaveLength(4);
  });

  // THE OFFER IS PRESSED WHERE IT APPEARS. It goes to every tab of the slot, so
  // matching only the tab that noticed made the others answer TARGET_AMBIGUOUS
  // — a button that does nothing, and the more tabs the reader had the likelier
  // they pressed that one.
  it("accepts the press from any tab of the slot the offer names", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8, 9];
    h.browser.urls.set(9, h.browser.urls.get(8)!);

    await h.coordinator.noteLapsed([target], 150);

    expect(await h.coordinator.authorizeRecovery(9, targetKey)).toEqual({
      ok: true,
      operation: null,
    });
    expect(h.browser.reissued).toEqual(["working"]);
  });

  // AND WHO PRESSED ONE, on the page.
  //
  // The press on the Console's own prompt went straight to `authorizeRecovery`
  // and left nothing behind it: no line in the ring, no row in the store the
  // popup reads, and no answer to the page. A reader reported "押しても何も
  // 起こらない" three times and there was nothing on this side to look at —
  // which is how the same defect survived two rounds of fixing the popup.
  // 実測 2026-08-28.
  it("says so when the press came from the page, and answers it", async () => {
    const h = issuedHarness();
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.acts.length = 0;

    const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(answer).toEqual({ state: "resumed" });
    expect(h.acts.map((act) => act.code)).toContain("CONSOLE_RESUME_PRESSED");
    expect(
      h.acts.find((act) => act.code === "CONSOLE_RESUME_PRESSED")!.detail,
    ).toMatchObject({ tabId: 8 });
  });

  it("answers resumed when the slot was refilled before the old tab's press", async () => {
    const h = issuedHarness();
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "active";
    target.activationEpoch += 1;
    h.acts.length = 0;

    const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(answer).toEqual({ state: "resumed" });
    expect(h.browser.reissued).toEqual([]);
    expect(h.acts.map((act) => act.code)).toContain(
      "CONSOLE_RESUME_ALREADY_BACK",
    );
    expect(h.acts.map((act) => act.code)).not.toContain(
      "CONSOLE_RESUME_REFUSED",
    );
    expect((await h.recovery.read(150)).recoveries).toEqual([]);
  });

  it("answers resumed again on a second press after a refill", async () => {
    const h = issuedHarness();
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "active";
    target.activationEpoch += 1;
    await h.coordinator.resumeFromConsolePress(8, targetKey);
    h.acts.length = 0;

    const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(answer).toEqual({ state: "resumed" });
    expect(h.browser.reissued).toEqual([]);
    expect(h.acts.map((act) => act.code)).not.toContain(
      "CONSOLE_RESUME_REFUSED",
    );
  });

  // ONE LEDGER, NOT TWO. The press lands in the same store, under the same
  // kind, against the same activation the popup's own row would have named —
  // so the two surfaces cannot come to disagree about a press that happened
  // once.
  it("writes the press where the popup already reads its own", async () => {
    const h = issuedHarness();
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);

    await h.coordinator.resumeFromConsolePress(8, targetKey);

    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    expect(view.actions).toMatchObject([
      {
        targetRowId: targetKey,
        kind: "RETURN_TO_WORKING_ROLE",
        state: "completed",
        failureCode: null,
      },
    ]);
  });

  // A REFUSAL IS NEVER FOLDED INTO THE SHAPE OF A SUCCESS, and the page is told
  // the one thing about it a reader can act on. Whether another press would be
  // TAKEN is asked of the store — the same question the act asks of a press
  // before carrying one out — never guessed from the failure's word.
  it("tells the page a refusal, and whether pressing again would be taken", async () => {
    const h = issuedHarness();

    // No recovery was ever captured for this slot: a reload destroys them, and
    // coming back to yesterday's tab is the commonest way to meet an expiry.
    const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(answer).toEqual({ state: "failed", retryable: false });
    expect(h.acts.map((act) => act.code)).toEqual([
      "CONSOLE_RESUME_PRESSED",
      "CONSOLE_RESUME_REFUSED",
    ]);
    expect(h.acts[1].detail).toMatchObject({ code: "TARGET_AMBIGUOUS" });
    expect(h.browser.reissued).toEqual([]);
  });

  describe("a press on an expired slot nobody captured a recovery for", () => {
    const expiredHarness = () => {
      const h = issuedHarness();
      const target = h.sessions
        .records()
        .find((item) => item.identitySlotKey === targetKey)!;
      target.status = "expired";
      return { h, target };
    };

    it("issues the session again", async () => {
      const { h } = expiredHarness();

      const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

      expect(answer).toEqual({ state: "resumed" });
      expect(h.browser.reissued).toEqual(["working"]);
      expect(h.acts.map((act) => act.code)).toContain(
        "CONSOLE_RESUME_REISSUED",
      );
    });

    // Nothing was consumed, so a later press is acted on again.
    it("answers a declined issue as worth pressing again", async () => {
      const { h } = expiredHarness();
      h.browser.reissueAnswer = { ok: false, code: "ISSUE_DECLINED" };

      const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

      expect(answer).toEqual({ state: "failed", retryable: true });
      expect(
        h.acts.find((act) => act.code === "CONSOLE_RESUME_REFUSED")?.detail,
      ).toMatchObject({ code: "ISSUE_DECLINED" });
    });

    it("issues a session nothing named when the configuration names one profile for it", async () => {
      const { h, target } = expiredHarness();
      target.matchedProfileName = null;
      target.matchConfidence = "unknown";

      const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

      expect(answer).toEqual({ state: "resumed" });
      expect(h.browser.reissued).toEqual(["working"]);
    });

    it("reloads the pressed tab when a uniquely resolved unnamed session returns in place", async () => {
      const { h, target } = expiredHarness();
      target.matchedProfileName = null;
      target.matchConfidence = "unknown";
      h.browser.reissueHook = () => {
        h.sessions.confirmInPlaceReentry(
          {
            identitySlotKey: targetKey,
            activationEpoch: target.activationEpoch,
          },
          target.generation,
          { requestedAt: 150, observedAt: 151 },
        );
      };

      const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

      expect(answer).toEqual({ state: "resumed" });
      expect(h.browser.reloaded).toEqual([8]);
    });

    it("still refuses when no profile answers to the session", async () => {
      const { h, target } = expiredHarness();
      target.matchedProfileName = null;
      target.matchConfidence = "unknown";
      target.identity = {
        ...target.identity,
        principal: "arn:aws:iam::222222222222:role/DeclaredNowhere",
      };

      const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

      expect(answer).toEqual({ state: "failed", retryable: false });
      expect(h.browser.reissued).toEqual([]);
    });

    it("answers resumed without issuing when the profile is live in another slot", async () => {
      const { h } = expiredHarness();
      h.reconciler.registry.observe({
        key: otherTargetKey,
        identity: targetIdentity,
        observedAt: Date.now(),
        allowConfirmedReactivation: false,
        expiresAt: 200_000,
      });

      const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

      expect(answer).toEqual({ state: "resumed" });
      expect(h.browser.reissued).toEqual([]);
      expect(h.acts.map((act) => act.code)).toContain(
        "CONSOLE_RESUME_ALREADY_BACK",
      );
    });
  });

  // An older session of the profile elsewhere is not the press coming back:
  // the recovery is still there, so the refusal is a real one.
  it("still refuses when the live session elsewhere predates the press", async () => {
    const h = issuedHarness();
    h.reconciler.registry.observe({
      key: otherTargetKey,
      identity: targetIdentity,
      observedAt: 50,
      allowConfirmedReactivation: false,
      expiresAt: 200_000,
    });
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setSettings(false);
    h.setNow(200);
    h.acts.length = 0;

    const answer = await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(answer).toMatchObject({ state: "failed" });
    expect(
      h.acts.find((act) => act.code === "CONSOLE_RESUME_REFUSED")?.detail,
    ).toMatchObject({ code: "ADAPTER_UNSUPPORTED" });
    expect(h.acts.map((act) => act.code)).not.toContain(
      "CONSOLE_RESUME_ALREADY_BACK",
    );
  });

  // "ISSUING AGAIN FILLS THE SAME SLOT" IS NOT ALWAYS TRUE.
  //
  // It held for a browser holding one session (実測 2026-08-04) and failed for
  // one holding several: 実測 2026-08-24, two re-issues, both into slots that
  // had never existed, while the reader's tabs stayed on the dead ones. The
  // session was made and their screen did not change, which is indistinguishable
  // from a button that does nothing.
  it("carries the reader's pages to the slot the session actually landed in", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    // What the list brings back AFTER the issue: the same profile, in a slot
    // that did not exist before. Installed as the issuer's own effect, because
    // a session that was already there is somebody else's — the reader's own
    // sign-in, say — and taking it is the defect this shape guards against.
    h.browser.reissueHook = () => {
      h.reconciler.registry.observe({
        key: otherTargetKey,
        identity: targetIdentity,
        // The harness clock, not the wall clock: the landing has to have been
        // seen between the instruction and the confirmation, and a read dated
        // years after both is not a read of this operation's effect.
        observedAt: 100,
        allowConfirmedReactivation: false,
        expiresAt: 200_000,
      });
    };

    await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(h.browser.reissued).toEqual(["working"]);
    expect(h.browser.carried).toMatchObject([{ tabs: [8] }]);
    // AND THE SESSION IS NAMED. It arrived through the list, which says what a
    // slot holds and not whose doing it was, so it was `unknown` with a switch
    // origin — and the popup offered it "get the role again from source", for a
    // session Identity Center had just minted on request.
    expect(
      h.sessions
        .records()
        .find((item) => item.identitySlotKey === otherTargetKey),
    ).toMatchObject({
      matchedProfileName: "working",
      matchConfidence: "confirmed",
      credentialOrigin: "issue",
    });
  });

  // A SLOT WITH A RECORD IS NOT A SLOT WITH A SESSION.
  //
  // The issue landed in another slot of this identity whose session had ended
  // a quarter of an hour before — the record lingered, expired and confirmed —
  // and ruling it out for having a record found no landing: nothing carried,
  // nothing named, the tabs left on the dead slot's address. 実測 2026-11-10.
  const lingeringSlot = (h: ReturnType<typeof issuedHarness>) => {
    h.reconciler.registry.observe({
      key: otherTargetKey,
      identity: targetIdentity,
      observedAt: 10,
      allowConfirmedReactivation: false,
      expiresAt: 50,
      sessionId: "old-session",
    });
    const lingering = h.sessions
      .records()
      .find((item) => item.identitySlotKey === otherTargetKey)!;
    lingering.status = "expired";
    lingering.matchedProfileName = "working";
    lingering.matchConfidence = "confirmed";
    lingering.credentialOrigin = "issue";
    lingering.transitionId = "earlier-issue";
    return lingering;
  };
  const issuedIntoLingering = (h: ReturnType<typeof issuedHarness>) => {
    h.browser.reissueHook = () => {
      h.reconciler.registry.observe({
        key: otherTargetKey,
        identity: targetIdentity,
        observedAt: 100,
        allowConfirmedReactivation: false,
        expiresAt: 200_000,
        sessionId: "new-session",
      });
    };
  };

  it("takes an expired slot of the same profile as the landing and carries the tabs there", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    lingeringSlot(h);
    issuedIntoLingering(h);

    await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(h.browser.carried).toMatchObject([
      { tabs: [8], differentiator: differentiatorOf(otherTargetKey) },
    ]);
    expect(
      h.sessions
        .records()
        .find((item) => item.identitySlotKey === otherTargetKey),
    ).toMatchObject({
      status: "active",
      matchedProfileName: "working",
      matchConfidence: "confirmed",
      credentialOrigin: "issue",
    });
    expect(
      h.sessions
        .records()
        .find((item) => item.identitySlotKey === otherTargetKey)?.transitionId,
    ).not.toBe("earlier-issue");
    // The tab left the dead address, so it is not reloaded there.
    expect(h.browser.reloaded).toEqual([]);
  });

  // THE RULE OF 2026-08-25 STILL HOLDS for a slot that WAS live before.
  it("does not take a live session the reader made, even when the slot has a record", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    const theirs = h.reconciler.registry.observe({
      key: otherTargetKey,
      identity: targetIdentity,
      observedAt: 10,
      allowConfirmedReactivation: false,
      expiresAt: 200_000,
      sessionId: "theirs",
    }).record;
    const before = { ...theirs };
    h.browser.reissueHook = () => {
      h.reconciler.registry.observe({
        key: otherTargetKey,
        identity: targetIdentity,
        observedAt: 100,
        allowConfirmedReactivation: false,
        expiresAt: 200_000,
        sessionId: "theirs",
      });
    };

    await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(h.browser.carried).toEqual([]);
    expect(
      h.sessions
        .records()
        .find((item) => item.identitySlotKey === otherTargetKey),
    ).toMatchObject({
      matchedProfileName: before.matchedProfileName,
      credentialOrigin: before.credentialOrigin,
    });
  });

  // WITHOUT A BEFORE READ nobody can say which slots were live, so every
  // recorded slot stays ruled out.
  it("stays conservative when the list before the issue was not enumerated", async () => {
    const h = issuedHarness();
    h.sessions.observe({ ...snapshot(5), enumerated: false }, [], []);
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    lingeringSlot(h);
    issuedIntoLingering(h);

    await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(h.browser.reissued).toEqual(["working"]);
    expect(h.browser.carried).toEqual([]);
  });

  // AND MOST OF THE TIME IT DOES FILL THE SAME SLOT.
  //
  // Which the rule above excluded along with everybody else's session, so the
  // commonest outcome found no landing at all and the session came back
  // unnamed and uncarried. 実測 2026-08-25: `CONSOLE_SESSION_ISSUED`, the
  // record's expiry an hour further out in the slot it already had, and the
  // reader still looking at AWS's expired screen.
  it("takes the slot it was resumed from when the issue refills it", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    // Refilled where it already was, with an hour on it — which is what the
    // list brings back, and what the record showed on the day this was found.
    h.browser.reissueHook = () => {
      h.reconciler.registry.observe({
        key: targetKey,
        identity: targetIdentity,
        observedAt: Date.now(),
        allowConfirmedReactivation: false,
        expiresAt: Date.now() + 3_600_000,
      });
    };

    await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(h.browser.reissued).toEqual(["working"]);
    // The landing was found, so the reader's pages were addressed at all. On
    // this route the rewrite is a no-op — same host — and that is the point:
    // finding nothing skipped the naming below with it.
    expect(h.browser.carried).toMatchObject([{ tabs: [8] }]);
    expect(
      h.sessions.records().find((item) => item.identitySlotKey === targetKey),
    ).toMatchObject({
      matchedProfileName: "working",
      matchConfidence: "confirmed",
      credentialOrigin: "issue",
    });
  });

  // AND REFILLING THAT SLOT IS A REPLACEMENT, NOT A LANDING.
  //
  // The resume names its slot before it asks for anything, so it holds the ref
  // of the session it is replacing — and a caller that holds it may not throw
  // it away and confirm as though AWS had chosen the slot. Reported as a
  // landing, the confirmation carried no expectation at all: any record in the
  // slot would have taken it.
  //
  // What says it was treated as a replacement is the incarnation: a landing
  // only ever attaches evidence, and this moves the slot on to a new session.
  it("replaces the incarnation it was armed against when the issue refills the slot", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    const before = target.activationEpoch;
    h.browser.reissueHook = () => {
      h.reconciler.registry.observe({
        key: targetKey,
        identity: targetIdentity,
        observedAt: 100,
        allowConfirmedReactivation: false,
        expiresAt: 3_600_000,
      });
    };

    await h.coordinator.resumeFromConsolePress(8, targetKey);

    expect(
      h.sessions.records().find((item) => item.identitySlotKey === targetKey),
    ).toMatchObject({
      activationEpoch: before + 1,
      matchConfidence: "confirmed",
      credentialOrigin: "issue",
    });
  });

  // AND THE NAME OUTLIVES THE WORKER THAT GAVE IT.
  //
  // The list read the issue triggers is committed on its own — and it is the
  // read that moved the incarnation and dropped the predecessor's claims. The
  // confirmation that names the new session comes after it, and was written to
  // memory only: the next worker started from the committed copy, unnamed, and
  // nothing could resume it any more. 実測 2026-10-30: `decision=attach`, and
  // hours later `profile — (unknown)`, `origin switch`, `gen 2/2`.
  const listedAfterIssue = (observedAt: number): AwsSessionSnapshot => ({
    ...snapshot(observedAt),
    otherSessions: [
      {
        ...row(targetKey, targetIdentity, false),
        sessionId: "session-after",
        expiresAt: 3_600_000,
      },
    ],
  });
  const consoleTabs = [
    {
      id: 8,
      url: "https://target-slot.us-east-1.console.aws.amazon.com/service/one",
    },
  ];
  const profiles = Object.values(active.graph.profilesByName);
  const expiredIssued = async () => {
    const store = new StoredRegistry();
    const h = issuedHarness(store);
    store.seed = () => h.reconciler.records();
    await h.sessions.load();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    target.sessionId = "session-before";
    await h.sessions.serialize(() => undefined);
    return { h, store };
  };
  const nextWorker = async (store: StoredRegistry, observedAt: number) => {
    const sessions = new SessionService(new SessionReconciler(), store);
    await sessions.serialize(() =>
      sessions.observe(
        listedAfterIssue(observedAt),
        consoleTabs,
        profiles,
        active.revision,
      ),
    );
    return sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
  };

  it("keeps the name of a re-issue it confirmed in the next worker", async () => {
    const { h, store } = await expiredIssued();
    // The service worker's own wiring: the issuer, then a committed list read.
    h.browser.reissueHook = () =>
      h.sessions.serialize(() => {
        h.sessions.observe(
          listedAfterIssue(100),
          consoleTabs,
          profiles,
          active.revision,
        );
      });

    await h.coordinator.resumeFromConsolePress(8, targetKey);
    const confirmed = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    expect(
      h.acts.find((act) => act.code === "SESSION_LANDING_DECIDED")?.detail,
    ).toMatchObject({ branch: "activation", decision: "attach" });

    expect(await nextWorker(store, 5_000)).toMatchObject({
      generation: confirmed.generation,
      activationEpoch: confirmed.activationEpoch,
      matchedProfileName: "working",
      matchConfidence: "confirmed",
      credentialOrigin: "issue",
    });
  });

  // AND A SLOT THE READER REFILLED BY HAND INHERITS NOTHING. Same slot, a
  // session id never seen, and no confirmation of this extension's — so what
  // the record knew was about the session that has gone.
  it("drops the claims when the slot is refilled with nothing of its own confirming it", async () => {
    const { store } = await expiredIssued();

    expect(await nextWorker(store, 5_000)).toMatchObject({
      matchedProfileName: null,
      matchConfidence: "unknown",
      credentialOrigin: "switch",
      transitionId: null,
    });
  });

  // A LIVE SESSION OF THIS PROFILE MAY BE THE READER'S OWN.
  //
  // Their sign-in, in another slot, made by hand and older than anything this
  // did. Taking it as the landing meant marking their session as this
  // extension's doing, moving their pages onto it, and leaving the session
  // actually minted unattributed. 実測 2026-08-25: a twelve-hour session made
  // by hand came back `origin issue`, `confirmed`, with two tabs on it, beside
  // a freshly issued one showing `profile —`.
  it("does not take a session that was already there for the one it made", async () => {
    const h = issuedHarness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.status = "expired";
    target.tabIds = [8];
    await h.coordinator.noteLapsed([target], 150);
    // The reader's own, in another slot, present BEFORE anything is asked.
    const theirs = h.reconciler.registry.observe({
      key: otherTargetKey,
      identity: targetIdentity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
      expiresAt: 200_000,
    }).record;

    await h.coordinator.authorizeRecovery(8, targetKey);

    expect(h.browser.reissued).toEqual(["working"]);
    // Not renamed, not claimed, and their pages left where they were.
    expect(
      h.sessions
        .records()
        .find((item) => item.identitySlotKey === otherTargetKey),
    ).toMatchObject({
      matchedProfileName: theirs.matchedProfileName,
      credentialOrigin: theirs.credentialOrigin,
    });
    expect(h.browser.carried).toEqual([]);
  });

  it("persists identity-wide expiry and all URLs before resolving the source", async () => {
    const h = harness();
    const changed = structuredClone(active);
    changed.revision = 5;
    changed.graph.profilesByName.working.sourceProfileName = "missing";
    h.setActive(changed);
    const recovery = await h.coordinator.observeExpired(
      8,
      h.browser.urls.get(8)!,
      150,
    );
    expect(recovery).toMatchObject({
      sourceProfileName: null,
      sourceIdentitySlotKey: null,
    });
    // AND NO BUTTON. The way back needs a live session to post the switch
    // from; with none, pressing it is answered `SOURCE_UNAVAILABLE`, and an
    // offer that cannot be kept is worse than no offer.
    //
    // This is the common case, not a corner: a switched session ends with the
    // sign-in it was made from, so when one expires the source has usually
    // expired in the same instant.
    expect(h.browser.resumeOffers).toEqual([]);
    const stored = await h.recovery.read(151);
    expect(stored.tabs.map((tab) => tab.tabId).sort()).toEqual([8, 9]);
    expect(
      h.sessions.records().find((item) => item.identitySlotKey === targetKey)
        ?.status,
    ).toBe("expired");
    await h.coordinator.observeRecoveredTab(8, 152, h.browser.urls.get(8)!);
    expect(
      (await h.recovery.read(153)).tabs.map((tab) => tab.tabId).sort(),
    ).toEqual([8, 9]);
    expect(await h.coordinator.authorizeRecovery(8)).toMatchObject({
      ok: true,
      operation: { state: "manual_fallback" },
    });
    // NAMED BY THE RECOVERY. The profile it is for is written in the recovery
    // itself, and the session it is about may have lost its name since.
    expect(
      await h.coordinator.manualRecoveryFallback(
        (await h.recovery.read(153)).recoveries[0].operationId,
      ),
    ).toMatchObject({
      ok: true,
      operation: { state: "manual_fallback" },
    });
    // The RECOVERY for this session, which is a section of its own: it has a
    // state and a deadline the session does not, and the act it offers comes
    // from that state rather than from the session's status.
    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    const pending = view.recoveries.find(
      (item) => item.targetRowId === targetKey,
    );
    expect(pending?.state).toBe("manual_fallback");
    expect(pending?.commands.map((command) => command.kind)).toEqual([
      "SHOW_MANUAL_RECOVERY",
    ]);
  });

  it("joins duplicate expired tabs into one recovery operation", async () => {
    const h = harness();
    const first = await h.coordinator.observeExpired(
      8,
      h.browser.urls.get(8)!,
      150,
    );
    const second = await h.coordinator.observeExpired(
      9,
      h.browser.urls.get(9)!,
      151,
    );
    expect(second?.operationId).toBe(first?.operationId);
    const stored = await h.recovery.read(152);
    expect(stored.recoveries).toHaveLength(1);
    expect(stored.tabs.map((tab) => tab.tabId).sort()).toEqual([8, 9]);
  });

  it("serializes consumed evidence before one exact submit and reloads each stale tab once", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    expect(await h.coordinator.authorizeRecovery(8)).toMatchObject({
      ok: true,
      operation: { kind: "expired_recovery" },
    });
    h.browser.submitHook = async () => {
      expect((await h.recovery.read(170)).recoveries[0]).toMatchObject({
        state: "switching",
        consumedAt: 170,
        formVerifiedAt: 170,
      });
    };
    h.setNow(170);
    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(true);
    expect(h.browser.submitted).toHaveLength(1);
    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(false);
    expect(h.browser.submitted).toHaveLength(1);
    h.setNow(180);
    expect(
      await h.coordinator.confirmReentryResult({
        tabId: 99,
        identitySlotKey: targetKey,
        identity: targetIdentity,
        observedAt: 180,
      }),
    ).toBe(true);
    expect(h.browser.reloaded).toEqual([8]);
    expect(await h.coordinator.reloadSiblingOnActivation(9)).toBe(true);
    expect(await h.coordinator.reloadSiblingOnActivation(9)).toBe(false);
    expect(h.browser.reloaded).toEqual([8, 9]);
    expect(
      (await h.recovery.read(181)).tabs.map((tab) => tab.tabId).sort(),
    ).toEqual([8, 9]);
    h.browser.expired.delete(8);
    await h.coordinator.observeRecoveredTab(8, 181, h.browser.urls.get(8)!);
    expect((await h.recovery.read(182)).tabs.map((tab) => tab.tabId)).toEqual([
      9,
    ]);
  });

  it("rejects stale-five capacity evidence and never submits the opened form", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    h.setNow(170);
    h.browser.freshSnapshot = {
      ...snapshot(170),
      awsReportedSessionCount: 5,
      canAddIdentity: false,
    };
    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(false);
    expect(h.browser.submitted).toEqual([]);
    h.setNow(6_000);
    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(false);
  });

  it("re-reads active configuration and refuses a changed revision before submit", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    const changed = structuredClone(active);
    changed.revision = 5;
    h.setActive(changed);
    h.setNow(170);
    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(false);
    expect(h.browser.submitted).toEqual([]);
    expect((await h.recovery.read(171)).recoveries[0].consumedAt).toBeNull();
  });

  it("aborts when configuration changes while final recovery evidence is reacquired", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    const changed = structuredClone(active);
    changed.revision = 5;
    h.browser.freshSnapshotHook = () => h.setActive(changed);
    h.setNow(170);
    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(false);
    expect(h.browser.submitted).toEqual([]);
    expect((await h.recovery.read(171)).recoveries[0].consumedAt).toBeNull();
  });

  it("honors a lifecycle kill-switch change at the final recovery gate", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    h.browser.freshSnapshotHook = () => h.setSettings(false);
    h.setNow(170);
    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(false);
    expect(h.browser.submitted).toEqual([]);
    expect((await h.recovery.read(171)).recoveries[0].consumedAt).toBeNull();
  });

  it("serializes concurrent authorization and result handling without deadlock or lost state", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    h.setNow(170);
    await h.coordinator.submitAuthorizedRecovery(99);
    h.setNow(180);
    const concurrent = Promise.all([
      h.coordinator.authorizeRecovery(8),
      h.coordinator.confirmReentryResult({
        tabId: 99,
        identitySlotKey: targetKey,
        identity: targetIdentity,
        observedAt: 180,
      }),
    ]);
    await expect(concurrent).resolves.toEqual([
      { ok: false, code: "TARGET_AMBIGUOUS" },
      true,
    ]);
    expect(
      h.sessions.records().find((item) => item.identitySlotKey === targetKey),
    ).toMatchObject({ status: "active", generation: 1, activationEpoch: 2 });
    expect((await h.recovery.read(181)).recoveries[0]).toMatchObject({
      state: "target-confirmed",
    });
  });

  // THE OTHER HALF OF A RE-ENTRY THAT MOVES.
  //
  // When AWS answers with a slot nobody named, the destination is a landing and
  // that is all the destination can be. It is NOT all the operation was bound
  // to: it began holding an existing session, and that binding is checked HERE,
  // where the form is dispatched — the expired record must still answer the
  // recovery's own binding exactly, or nothing is submitted and there is no
  // result to confirm. So the confirmation below is allowed to carry the
  // destination alone; this is where the original is answered for.
  it("never dispatches a re-entry whose original target is no longer the session it was armed against", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    // The slot was refilled between the offer and the press — same key,
    // another session. AWS reuses a differentiator, so this is the ordinary
    // way for it to happen rather than a corner.
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.activationEpoch += 1;
    h.setNow(170);

    expect(await h.coordinator.submitAuthorizedRecovery(99)).toBe(false);

    expect(h.browser.submitted).toEqual([]);
    expect((await h.recovery.read(171)).recoveries[0]).toMatchObject({
      consumedAt: null,
      submittedAt: null,
    });
  });

  it("requires user confirmation when AWS produces a different result slot", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    h.setNow(170);
    await h.coordinator.submitAuthorizedRecovery(99);
    const different = extractIdentitySlotKey(
      "https://different-slot.us-east-1.console.aws.amazon.com/",
    )!;
    const differentUrl =
      "https://different-slot.us-east-1.console.aws.amazon.com/";
    h.browser.urls.set(99, differentUrl);
    h.sessions.observe(
      {
        ...snapshot(179, false),
        current: row(different, targetIdentity, true),
        otherSessions: [row(sourceKey, sourceIdentity, false)],
        awsReportedSessionCount: 2,
      },
      [
        { id: 7, url: h.browser.urls.get(7)! },
        { id: 8, url: h.browser.urls.get(8)! },
        { id: 9, url: h.browser.urls.get(9)! },
        { id: 99, url: differentUrl },
      ],
      Object.values(active.graph.profilesByName),
      active.revision,
    );
    expect(
      await h.coordinator.confirmReentryResult({
        tabId: 99,
        identitySlotKey: different,
        identity: targetIdentity,
        observedAt: 180,
      }),
    ).toBe(false);
    expect(h.browser.reloaded).toEqual([]);
    expect((await h.recovery.read(181)).recoveries[0]).toMatchObject({
      state: "manual_fallback",
      failureCode: "RESULT_SLOT_CHANGED",
    });
    expect(h.browser.recoveryPaths).toEqual([]);
    const operationId = (await h.recovery.read(181)).recoveries[0].operationId;
    expect(await h.coordinator.confirmDifferentSlotRecovery(operationId)).toBe(
      true,
    );
    expect(h.browser.recoveryPaths).toHaveLength(1);
    expect(extractIdentitySlotKey(h.browser.recoveryPaths[0])).toBe(different);
    expect(new URL(h.browser.recoveryPaths[0]).pathname).toBe("/service/one");
    expect(await h.coordinator.confirmDifferentSlotRecovery(operationId)).toBe(
      false,
    );
    // AND THE WAY IT WAS CORRELATED IS WRITTEN DOWN. A re-entry that comes back
    // somewhere nothing named is the one outcome here with no predecessor to
    // check against, so the two reads it was decided on are all there is — and
    // the reader meets it as a session that stayed unlabelled.
    expect(
      h.acts.find((item) => item.code === "SESSION_LANDING_DECIDED"),
    ).toMatchObject({ detail: { branch: "landing" } });
  });

  it("cleans changed and closed tabs and never reloads a changed URL", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    await h.recovery.mutate((state) => {
      for (const tab of state.tabs) tab.restorePending = true;
    }, 151);
    h.browser.urls.set(
      9,
      "https://target-slot.us-east-1.console.aws.amazon.com/service/changed",
    );
    await h.coordinator.cleanupTab(9, h.browser.urls.get(9)!);
    expect((await h.recovery.read(152)).tabs.map((tab) => tab.tabId)).toEqual([
      8,
    ]);
    await h.coordinator.cleanupTab(8);
    expect(await h.recovery.read(153)).toMatchObject({
      recoveries: [{ state: "detected" }],
      tabs: [],
    });
  });
});

// THE AUTHORITY FOR A RECOVERY'S ACTS IS THE RECOVERY.
//
// The two of them used to resolve their target through
// `identifiedProfileName(record)`, and `invalidateForNewIdentity` empties that
// the moment AWS puts a different identity in the slot — which is precisely
// what a recovery is there to survive. So a recovery whose session had lost its
// name drew two buttons that answered `TARGET_UNSAFE`: drawn, and unpressable.
//
// The recovery names its own profile and its own target. What the record is
// still asked is the target ref, the status, and whether AWS's identity is the
// profile's — never what the profile is CALLED.
describe("a recovery outlives the name of the session it is for", () => {
  const bindingFor = (
    kind: "SHOW_MANUAL_RECOVERY" | "CONFIRM_DIFFERENT_SLOT_RECOVERY",
    recovery: { operationId: string; state: RecoveryState },
    target: SessionInstanceRef,
  ): SessionViewCapabilityBinding => ({
    senderContext: "popup",
    realm: "regular",
    windowId: 11,
    kind,
    target,
    source: null,
    configurationRevision: active.revision,
    route: "detached",
    entry: null,
    status: "expired",
    generation: 1,
    recovery,
    expiresAt: 100_000,
  });

  // Reaches `manual_fallback` the way the common case does: a switched session
  // ends with the sign-in it was made from, so when one expires the source has
  // usually gone in the same instant and there is nothing to post from.
  const stranded = async () => {
    const h = harness();
    const changed = structuredClone(active);
    changed.graph.profilesByName.working.sourceProfileName = "missing";
    h.setActive(changed);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    await h.coordinator.observeRecoveredTab(8, 152, h.browser.urls.get(8)!);
    await h.coordinator.authorizeRecovery(8);
    const pending = (await h.recovery.read(153)).recoveries[0];
    // AND THE NAME IS GONE, which is the state this whole block is about: AWS
    // put something else in the slot while the reader was away, and the
    // registry drops an attribution it can no longer stand behind.
    const record = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    record.matchedProfileName = null;
    record.matchConfidence = "unknown";
    return { h, pending, target: instanceIn(h, targetKey) };
  };

  it("shows the manual fallback for a session that lost its name", async () => {
    const { h, pending, target } = await stranded();

    expect(
      await h.coordinator.runSessionViewCommand(
        bindingFor(
          "SHOW_MANUAL_RECOVERY",
          { operationId: pending.operationId, state: pending.state },
          target,
        ),
        null,
      ),
    ).toMatchObject({
      ok: true,
      operation: { kind: "expired_recovery", state: "manual_fallback" },
    });
  });

  // EVERY REFUSAL BELOW COSTS NOTHING. The store, the configuration and the
  // registry are all here; none of these asks AWS anything, and none of them
  // writes.
  const refusesWithoutAsking = async (
    arrange: (world: Awaited<ReturnType<typeof stranded>>) => Promise<{
      recovery?: { operationId: string; state: RecoveryState };
      target?: SessionInstanceRef;
    }>,
  ) => {
    const world = await stranded();
    const { h, pending, target } = world;
    const changes = await arrange(world);
    const result = await h.coordinator.runSessionViewCommand(
      bindingFor(
        "SHOW_MANUAL_RECOVERY",
        changes.recovery ?? {
          operationId: pending.operationId,
          state: pending.state,
        },
        changes.target ?? target,
      ),
      null,
    );
    expect(result).toEqual({ ok: false, code: "TARGET_UNSAFE" });
    expect(h.browser.opened).toEqual([]);
    expect(h.browser.submitted).toEqual([]);
    expect(h.browser.recoveryPaths).toEqual([]);
    expect(h.browser.reissued).toEqual([]);
  };

  it("refuses when the recovery names a profile the configuration does not", async () => {
    await refusesWithoutAsking(async ({ h, pending }) => {
      await h.recovery.mutate((state) => {
        const item = state.recoveries.find(
          (candidate) => candidate.operationId === pending.operationId,
        );
        if (item) item.targetProfileName = "somewhere-else";
      }, 153);
      return {};
    });
  });

  it("refuses when the profile it names is no longer usable", async () => {
    await refusesWithoutAsking(async ({ h }) => {
      const gone = structuredClone(active);
      delete gone.graph.profilesByName.working;
      h.setActive(gone);
      return {};
    });
  });

  it("refuses when the slot has been refilled since the token was minted", async () => {
    await refusesWithoutAsking(async ({ target }) => ({
      target: { ...target, activationEpoch: target.activationEpoch + 1 },
    }));
  });

  it("refuses when the recovery has moved on to another step", async () => {
    await refusesWithoutAsking(async ({ pending }) => ({
      recovery: { operationId: pending.operationId, state: "switching" },
    }));
  });
});

// THE SAME, FOR THE ACT ON THE OTHER SIDE OF A LANDING.
//
// A re-entry that comes back in a slot nothing named is exactly when the
// registry has least to say about names, so `CONFIRM_DIFFERENT_SLOT_RECOVERY`
// was the worst placed of the two to be asking for one. What it needs from the
// record is that AWS's identity IS the profile's role, which the identity
// answers for itself.
describe("confirming a landing in another slot", () => {
  it("is confirmed for a session the registry cannot name", async () => {
    const h = harness();
    h.setNow(150);
    await h.coordinator.observeExpired(8, h.browser.urls.get(8)!, 150);
    h.setNow(160);
    await h.coordinator.authorizeRecovery(8);
    h.setNow(170);
    await h.coordinator.submitAuthorizedRecovery(99);
    const different = extractIdentitySlotKey(
      "https://different-slot.us-east-1.console.aws.amazon.com/",
    )!;
    const differentUrl =
      "https://different-slot.us-east-1.console.aws.amazon.com/";
    h.browser.urls.set(99, differentUrl);
    h.sessions.observe(
      {
        ...snapshot(179, false),
        current: row(different, targetIdentity, true),
        otherSessions: [row(sourceKey, sourceIdentity, false)],
        awsReportedSessionCount: 2,
      },
      [
        { id: 7, url: h.browser.urls.get(7)! },
        { id: 8, url: h.browser.urls.get(8)! },
        { id: 9, url: h.browser.urls.get(9)! },
        { id: 99, url: differentUrl },
      ],
      Object.values(active.graph.profilesByName),
      active.revision,
    );
    await h.coordinator.confirmReentryResult({
      tabId: 99,
      identitySlotKey: different,
      identity: targetIdentity,
      observedAt: 180,
    });
    const pending = (await h.recovery.read(181)).recoveries[0];
    const landed = h.sessions
      .records()
      .find((item) => item.identitySlotKey === different)!;
    landed.matchedProfileName = null;
    landed.matchConfidence = "unknown";

    expect(
      await h.coordinator.runSessionViewCommand(
        {
          senderContext: "popup",
          realm: "regular",
          windowId: 11,
          kind: "CONFIRM_DIFFERENT_SLOT_RECOVERY",
          target: {
            identitySlotKey: pending.targetIdentitySlotKey,
            activationEpoch: pending.activationEpochBefore,
          },
          source: null,
          configurationRevision: active.revision,
          route: "detached",
          entry: null,
          status: "expired",
          generation: 1,
          recovery: { operationId: pending.operationId, state: pending.state },
          expiresAt: 100_000,
        },
        null,
      ),
    ).toEqual({ ok: true, operation: null });
    expect(h.browser.recoveryPaths).toHaveLength(1);
    expect(extractIdentitySlotKey(h.browser.recoveryPaths[0])).toBe(different);
  });
});

// WHAT WAS DECIDED, BESIDE WHAT IT WAS DECIDED FROM.
//
// A state report is assembled from storage and can ask nobody anything, so the
// one input that only a live connection can give — whether Identity Center
// would issue this profile — printed `unknown` in every report ever pasted,
// whatever the popup had actually been told. Recomputing the route at report
// time does not fix it: the answer would be a decision nobody took. So the
// output is written down with its inputs, at the moment the decision is taken.
//
// It is an observation and never an authority: nothing reads it back to decide
// anything, and every act re-asks the issuer live.
describe("the route records what it was decided from", () => {
  it("keeps the issuer's own answer, and unknown only where none was had", async () => {
    const answered = async (issuable: string[] | null) => {
      const h = harness();
      if (issuable === null) h.browser.canReissue = undefined;
      else h.browser.issuableProfiles = new Set(issuable);
      await h.coordinator.sessionView("popup", fromRegularWindow);
      return h.decisionsOf(targetKey);
    };

    expect(await answered(["working"])).toMatchObject({
      issuer: "available",
      issuerObservedAt: 100,
      route: "reissue",
    });
    expect(await answered([])).toMatchObject({
      issuer: "unavailable",
      issuerObservedAt: 100,
    });
    // No issuer wired is a third answer, and it has no moment to name.
    expect(await answered(null)).toMatchObject({
      issuer: "unknown",
      issuerObservedAt: null,
    });
  });

  it("says which configuration and which session it was deciding about", async () => {
    const h = harness();
    await h.coordinator.sessionView("popup", fromRegularWindow);

    expect(h.decisionsOf(targetKey)).toMatchObject({
      configurationRevision: active.revision,
      target: instanceIn(h, targetKey),
      route: "detached",
      declineReason: "no-source-recorded",
      source: null,
    });
  });

  // A DECLINE IS A DECISION TOO, and the reason is the half a reader is owed:
  // `route detached` with nothing beside it is the shape of every "why is this
  // session on its own" round trip the report exists to end.
  it("keeps the refusal beside the route when there was one", async () => {
    const h = harness();
    const target = h.sessions
      .records()
      .find((item) => item.identitySlotKey === targetKey)!;
    target.matchConfidence = "unknown";
    // The configuration is asked too, so an unconfirmed session of a DECLARED
    // role is routed rather than refused. The refusal under test is the one
    // where nothing answers at all.
    target.identity = {
      ...target.identity,
      principal: "arn:aws:iam::222222222222:role/DeclaredNowhere",
    };
    await h.coordinator.sessionView("popup", fromRegularWindow);

    expect(h.decisionsOf(targetKey)).toMatchObject({
      route: "detached",
      declineReason: "identity-unresolved",
    });
  });
});

// A WINDOW THIS WORKER CANNOT SEE THE CONSOLE OF.
//
// The manifest declares no `incognito` mode, so Chrome runs one spanning
// worker: its `fetch` carries the regular cookie jar and no other, and every
// record here was observed through it. A private window therefore holds a
// Console this side has never seen — 実測 2026-08-28, reported by a reader who
// signed into several sessions, opened a private window, and was shown the
// other window's list with every act on it failing.
//
// So the realm is established from the WINDOW the request names, and the rows
// and the tokens are withheld together: a list nobody may see is a list nobody
// may act on.
describe("what a private window is shown", () => {
  it("draws no row and offers no act, while an ordinary window is unchanged", async () => {
    const h = harness();
    const router = lifecycleRouter(h);

    const ordinary = await router.dispatch(viewRequest("ordinary", 11));
    expect(rowsOf(ordinary).length).toBeGreaterThan(0);
    expect(
      rowsOf(ordinary).flatMap((row) => row.commands).length,
    ).toBeGreaterThan(0);

    const private_ = await router.dispatch(viewRequest("private", 12));
    // Answered, not refused: the window asked a question it is entitled to ask
    // and the honest answer is that this side is holding nothing of theirs.
    expect(private_.ok).toBe(true);
    expect(localeOf(private_)).toBe("en");
    expect(rowsOf(private_)).toEqual([]);
    expect(
      private_.sections.filter(
        (section) =>
          (section.kind === "recoveries" || section.kind === "actions") &&
          section.rows.length > 0,
      ),
    ).toEqual([]);
  });

  // A WINDOW NUMBER NOBODY HOLDS. `chrome.windows.get` rejects for it, and not
  // knowing which realm asked is answered as nothing rather than as the
  // regular realm — the whole fault above was one realm's sessions shown to
  // the other.
  it("shows nothing for a window that has been closed", async () => {
    const h = harness();
    const closed = await lifecycleRouter(h).dispatch(viewRequest("gone", 99));
    expect(closed.ok).toBe(true);
    expect(rowsOf(closed)).toEqual([]);
  });

  // The realm never travels on the wire, so there is no field to forge: the
  // request names a window and the worker reads that window itself.
  it("has nowhere for the caller to state a realm of its own", async () => {
    const h = harness();
    const forged = await lifecycleRouter(h).dispatch({
      ...viewRequest("forged", 12),
      incognito: false,
    });
    // It never reaches this route: an envelope with a key this protocol never
    // declared was not written by this protocol, and what answers instead has
    // no sections and so no rows of any kind.
    expect(forged).not.toHaveProperty("sections");
  });

  it("refuses a token minted in an ordinary window without asking the browser anything", async () => {
    const h = harness();
    const router = lifecycleRouter(h);
    const listed = await router.dispatch(viewRequest("mint", 11));
    const row = rowFor(listed, "working")!;
    const actionId = tokenOn(row, "START_SIGN_OUT") as string;
    const before = router.browserReads();

    const spent = await router.dispatch(
      runRequest(
        "spend",
        "START_SIGN_OUT",
        actionId,
        row.instance,
        row.parent,
        12,
      ),
    );

    expect(spent.ok).toBe(false);
    expect(refusalOf(spent)).toBe("CAPABILITY_REJECTED");
    // NOTHING WAS DRIVEN AND NOTHING WAS WRITTEN. The listing the act would
    // have started with is a trip to the browser, and the press is recorded
    // before AWS is asked anything — so both are counted.
    expect(router.browserReads()).toBe(before);
    expect(
      (await h.coordinator.sessionView("popup", fromRegularWindow)).actions,
    ).toEqual([]);
  });

  // THE TOKENS GO WITH THE ROWS. The same reader, in the same popup document,
  // asking again from a private window: what they were handed for the list
  // they can no longer see is taken back.
  it("revokes what an ordinary window was already holding", async () => {
    const h = harness();
    const view = await h.coordinator.sessionView(
      "popup:one",
      fromRegularWindow,
    );
    const row = view.rows.find((item) => item.profileName === "working")!;
    const actionId = tokenOn(row, "START_SIGN_OUT") as string;

    expect(
      await h.coordinator.sessionView("popup:one", fromPrivateWindow),
    ).toEqual({ rows: [], recoveries: [], actions: [] });

    expect(
      await h.coordinator.authorizeSessionViewCommand(
        actionId,
        {
          senderContext: "popup:one",
          kind: "START_SIGN_OUT",
          target: row.instance,
          source: row.parent,
        },
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "unknown-token" });
  });
});
