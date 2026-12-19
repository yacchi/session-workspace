import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { afterEach, describe, expect, it, vi } from "vitest";

import { ConfigurationService } from "../src/application/configuration-service";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import type {
  AwsSessionRecord,
  TransitionConfirmation,
} from "../src/domain/session";
import { startDirectSwitch } from "../src/application/direct-switch-controller";
import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import { evaluateDirectSwitch } from "../src/application/elevation-service";
import { SessionService } from "../src/application/session-service";
import {
  IdentityCenterSessionIssuer,
  oidcRoleCredentials,
} from "../src/application/identity-center-session-issuer";
import type { IdentityCenterAccessToken } from "../src/application/identity-center-authorization-provider";
import {
  ChromeElevationBrowser,
  observeSessionListing,
  registerMessageRouter,
} from "../src/background/message-router";
import { ConsoleSessionListingSource } from "../src/infrastructure/console-session-listing";
import type { SessionLifecycleCoordinator } from "../src/application/session-lifecycle-coordinator";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  ASSUMED_CHAINED_SESSION_MS,
  chooseRenewalSchedule,
} from "../src/domain/renewal";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  SINGLE_CONSOLE_SESSION_KEY,
  sessionInstanceRef,
  type AwsSessionSnapshot,
  type ObservedIdentity,
} from "../src/domain/session";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import {
  ELEVATION_PROTOCOL_VERSION,
  validateElevationRequest,
  validateSwitchRoleContentRequest,
  validateSwitchRoleSubmitEvidenceRequest,
  type ConsoleSwitchPayload,
  type ElevationResponse,
} from "../src/shared/messages";
import { FakeElement } from "./fake-dom";
import {
  DEFAULT_RENEW_BEFORE_MINUTES,
  renewBeforeMs,
} from "../src/domain/ui-settings";
import { landingInto } from "./landing-reads";
import {
  fromRegularWindow,
  REGULAR_WINDOW_ID,
  windowsStub,
} from "./verified-windows";
import {
  verifiedRegularWindow,
  type VerifiedRegularWindowRef,
} from "../src/domain/browsing-realm";
// The reader's margin, in the shape the coordinator hands it over: how long
// before an expiry a renewal is armed. A setting now, because the length it is
// subtracted from differs by path.
const RENEW_BEFORE = renewBeforeMs(DEFAULT_RENEW_BEFORE_MINUTES);

const root = resolve(import.meta.dirname, "..");
const read = (path: string): string =>
  readFileSync(resolve(root, path), "utf8");

const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const targetIdentity: ObservedIdentity = {
  accountId: "222222222222",
  accountName: null,
  principal: "arn:aws:iam::222222222222:role/path/WorkingRole",
};
const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/path/WorkingRole
display_name = Working display
color = aabbcc

[broken]
source_profile = ghost
role_arn = arn:aws:iam::333333333333:role/BrokenRole
`;
// One open session, in the shape the registry keeps them. Only the identity and
// the slot key matter to `evaluateDirectSwitch`; everything else is filled so a
// test can say what it is about by overriding two fields.
const baseRecord: AwsSessionRecord = {
  identitySlotKey: "console.aws.amazon.com|000000000000-base",
  originalProvenance: "unknown",
  generation: 1,
  activationEpoch: 1,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: {
    accountId: "000000000000",
    accountName: null,
    principal: "arn:aws:iam::000000000000:role/Base",
  },
  matchedProfileName: null,
  matchConfidence: "unknown",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "switch",
  transitionId: null,
  tabIds: [1],
  arrivalOrdinal: 1,
  firstObservedAt: 1,
  lastObservedAt: 1,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: null,
  expiresAt: null,
  expirationSource: "unknown",
  status: "active",
};

const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision: 4,
    graph,
    diagnostics: graph.diagnostics,
  };
};
const configuration = (): ConfigurationService =>
  new ConfigurationService({
    read: async () => active(),
    write: async () => undefined,
  });
const consoleUrl = "https://target-slot.us-east-1.console.aws.amazon.com/";
// Where AWS says the granted session lives. A multi-session switch does not
// navigate, so this is the tab the extension opens afterwards.
const grantedUrl =
  "https://granted-slot.us-east-1.console.aws.amazon.com/console/home";

class MemoryTransitions implements PendingTransitionRepository {
  values = new Map<
    string,
    Parameters<PendingTransitionRepository["save"]>[0]
  >();
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: Parameters<PendingTransitionRepository["save"]>[0]) {
    if (
      ["confirmed", "manual_fallback", "expired", "cancelled"].includes(
        value.state,
      )
    )
      this.values.delete(value.transitionId);
    else this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

const snapshot = (observedAt = 1): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current: {
    slotKey: targetKey,
    identity: targetIdentity,
    isCurrent: true,
    expiresAt: null,
  },
  otherSessions: [],
  awsReportedSessionCount: 1,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

// WHAT AWS ANSWERED BEFORE THE INSTRUCTION WENT OUT: nothing in the slot the
// switch has yet to be given. A landing is the claim that the slot was empty
// first, and only a read taken beforehand can make it — so a switch confirmed
// without one is refused, whatever the confirmation says.
const observedEmpty = (sessions: SessionService, observedAt: number): void => {
  sessions.observe(
    { ...snapshot(observedAt), current: null, awsReportedSessionCount: 0 },
    [],
    Object.values(active().graph.profilesByName),
    4,
  );
};

type RouterListener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean;

const router = (options: { consoleTabs?: boolean } = {}) => {
  const listeners: RouterListener[] = [];
  const created: string[] = [];
  const submitted: Array<{ tabId: number; payload: unknown }> = [];
  const consoleTabs =
    options.consoleTabs === false
      ? []
      : [{ id: 7, url: consoleUrl, incognito: false }];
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
        // The switch is posted from a Console page, so that is what the tab
        // query has to find. `consoleTabs: false` is the other case: nothing to
        // switch from, which must not end in silence.
        query: async (input: { active?: boolean }) =>
          input.active ? consoleTabs.slice(0, 1) : consoleTabs,
        create: async ({ url }: { url: string }) => {
          created.push(url);
          return { id: 42 };
        },
        update: async () => undefined,
        sendMessage: async (
          tabId: number,
          message: { type?: string; requestId?: string; payload?: unknown },
        ) => {
          if (message.type === "CONSOLE_OBSERVATION_REQUEST")
            // A freshly opened Console tab answers as soon as its content
            // script is live; that is what the switch waits for.
            return {
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              result: { kind: "unsupported", code: "INCOMPATIBLE_STRUCTURE" },
            };
          return undefined;
        },
        get: async (id: number) => ({
          id,
          url: consoleTabs.find((tab) => tab.id === id)?.url ?? consoleUrl,
        }),
        remove: async () => undefined,
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      windows: windowsStub(),
    },
  });
  // AWS as the worker meets it. Without these the session list came back
  // `unavailable` and the switch fell through to the page-side legacy path,
  // which is how these cases came to be written against a protocol the
  // extension no longer has.
  Object.defineProperty(globalThis, "fetch", {
    configurable: true,
    value: async (url: string, init?: { body?: string }) => {
      if (String(url).includes("/sessions/v1/list"))
        return { status: 200, ok: true, json: async () => ({ sessions: [] }) };
      submitted.push({
        tabId: Number(
          /sessions\/([^/]+)\//.exec(String(url))?.[1] === "target-slot"
            ? 7
            : 42,
        ),
        payload: JSON.parse(init?.body ?? "{}"),
      });
      return {
        status: 200,
        ok: true,
        json: async () => ({ destination: grantedUrl }),
      };
    },
  });
  const service = configuration();
  const sessions = new SessionService();
  registerMessageRouter(
    service,
    {},
    {
      sessions,
      elevation: new ElevationCoordinator(
        service,
        sessions,
        new MemoryTransitions(),
        new ChromeElevationBrowser(),
      ),
      // This suite exercises the elevation routes only; the router now demands
      // both coordinators rather than building one against a storage area it
      // would have to guess.
      lifecycle: {} as SessionLifecycleCoordinator,
    },
  );
  const send = (targetProfileName: string): Promise<ElevationResponse> =>
    new Promise((resolve) => {
      if (!listeners[0]) throw new Error("router listener was not registered");
      listeners[0](
        {
          protocolVersion: ELEVATION_PROTOCOL_VERSION,
          requestId: `direct-${targetProfileName}`,
          windowId: REGULAR_WINDOW_ID,
          type: "START_DIRECT_SWITCH",
          payload: { targetProfileName },
        },
        {
          id: "test-extension",
          documentId: "popup-document",
          url: "chrome-extension://test-extension/popup.html",
        },
        (response) => resolve(response as ElevationResponse),
      );
    });
  return { created, submitted, send };
};

const clickable = (
  targetProfileName: string,
  send: (name: string) => Promise<ElevationResponse>,
) => {
  const statuses: Array<{ text: string; alert: boolean }> = [];
  const button = new FakeElement("button");
  const settled: Array<Promise<void>> = [];
  button.addEventListener("click", () => {
    settled.push(
      startDirectSwitch(targetProfileName, {
        locale: "en",
        send,
        setStatus: (text, alert) => statuses.push({ text, alert }),
      }),
    );
  });
  return {
    statuses,
    click: async () => {
      button.dispatch("click");
      await Promise.all(settled);
    },
  };
};
const confirmedRecord = (result: TransitionConfirmation): AwsSessionRecord => {
  if (result.kind === "stale") throw new Error(`stale: ${result.reason}`);
  return result.record;
};

describe("Direct switch from the popup", () => {
  it("posts the switch from the tab of the source identity, not the page in front", async () => {
    const { created, submitted, send } = router();
    const ui = clickable("working", send);

    await ui.click();

    // The switch is ASKED AS the session the profile assumes from — the slot in
    // the request path is that tab's, not whichever page is in front. What is
    // opened afterwards is the session AWS granted, and only that: never an AWS
    // form, and never a copy of the page that asked.
    expect(created).toEqual([
      "https://granted-slot.us-east-1.console.aws.amazon.com/console/home",
    ]);
    expect(submitted).toEqual([
      {
        tabId: 7,
        payload: {
          account: "222222222222",
          roleName: "path/WorkingRole",
          displayName: "Working display",
          color: "#aabbcc",
          redirectUri: "https://us-east-1.console.aws.amazon.com/",
        },
      },
    ]);
    expect(ui.statuses.some((entry) => entry.alert)).toBe(false);
    // The outcome only. A banner saying the switch was starting flashed for
    // the moment before this one replaced it, and told the reader nothing.
    expect(ui.statuses.map((entry) => entry.alert)).toEqual([false]);
    // A tab appeared, so the reader is told one appeared. On a multi-session
    // Console that is always true of a switch that worked — the granted session
    // has nowhere else to be — and announcing it is what keeps a new tab from
    // being unexplained.
    expect(ui.statuses[0].text).toBe(
      "No AWS Console tab was open, so a new one was opened for the switch.",
    );
  });

  // WHAT THIS USED TO CHECK: with no Console page open, the extension opened
  // one and posted the switch there. That was single-session's requirement —
  // the post is made BY a page, so a page had to exist — and it is gone.
  //
  // A multi-session switch is asked AS a session, and a browser with no Console
  // open holds none to ask as. Opening a blank tab would not supply one, so the
  // answer is a refusal that says exactly that, and no tab appears.
  it("refuses when there is no session to switch from, and opens nothing", async () => {
    const { created, submitted, send } = router({ consoleTabs: false });
    const ui = clickable("working", send);

    await ui.click();

    expect(created).toEqual([]);
    expect(submitted).toEqual([]);
    expect(ui.statuses.at(-1)).toMatchObject({ alert: true });
    expect(ui.statuses.at(-1)?.text).toContain(
      "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    );
    expect(ui.statuses.filter((entry) => entry.alert)).toHaveLength(1);
  });

  it("refuses an unusable profile with a visible reason", async () => {
    const { submitted: created, send } = router();
    const ui = clickable("broken", send);

    await ui.click();

    expect(created).toEqual([]);
    // Nothing said before it, and the refusal itself is still said.
    expect(ui.statuses).toEqual([
      {
        text: "Could not switch here. Use Switch Role in the AWS Console (TARGET_PROFILE_UNUSABLE).",
        alert: true,
      },
    ]);
  });

  it("refuses an unknown profile without opening anything", async () => {
    const { submitted: created, send } = router();
    const ui = clickable("absent", send);

    await ui.click();

    expect(created).toEqual([]);
    expect(ui.statuses).toEqual([
      {
        text: "Could not switch here. Use Switch Role in the AWS Console (TARGET_NOT_CONFIGURED).",
        alert: true,
      },
    ]);
  });

  // MOVING BETWEEN ROLES OF ONE ACCOUNT.
  //
  // `working` is declared as reached from `credential`, an identity in
  // 111111111111. The session actually open is a DIFFERENT role of
  // 222222222222 — the account `working` itself lives in. That is the shape
  // every configuration written from a single `default` has, and it is the
  // shape that was refused before AWS was ever asked: nothing matched the
  // declaration, so the switch was posted from wherever the browser happened to
  // be, and AWS answered CONSOLE_SWITCH_UNAUTHORIZED.
  //
  // Reported from real use 2026-08-04.
  it("posts from a session already in the account when the declared source is not open", () => {
    const graph = active();
    const sibling: AwsSessionRecord = {
      ...baseRecord,
      identitySlotKey: "console.aws.amazon.com|222222222222-sibling",
      identity: {
        accountId: "222222222222",
        accountName: null,
        principal: "arn:aws:iam::222222222222:role/ReadOnly",
      },
    };
    const open = new Set([sibling.identitySlotKey]);

    // Off: the declaration is the only way in, and nothing satisfies it.
    expect(
      evaluateDirectSwitch(graph, "working", [sibling], open, false),
    ).toMatchObject({ preferredSourceSlotKey: null });

    // On: the sibling posts it. Same request, same trust policy, different one
    // of the reader's own sessions.
    expect(
      evaluateDirectSwitch(graph, "working", [sibling], open, true),
    ).toMatchObject({
      preferredSourceSlotKey: sibling.identitySlotKey,
      canContinue: true,
    });
  });

  // The fallback is SECOND. A configuration whose declared source is open keeps
  // behaving exactly as it did — otherwise turning the switch on would quietly
  // change where every ordinary switch is posted from.
  it("still prefers the declared source when that session is open", () => {
    const graph = active();
    const declared: AwsSessionRecord = {
      ...baseRecord,
      identitySlotKey: "console.aws.amazon.com|111111111111-declared",
      identity: {
        accountId: "111111111111",
        accountName: null,
        principal: "arn:aws:iam::111111111111:role/MainRole",
      },
      matchConfidence: "confirmed",
      matchedProfileName: "credential",
    };
    const sibling: AwsSessionRecord = {
      ...baseRecord,
      identitySlotKey: "console.aws.amazon.com|222222222222-sibling",
      identity: {
        accountId: "222222222222",
        accountName: null,
        principal: "arn:aws:iam::222222222222:role/ReadOnly",
      },
    };
    const open = new Set([declared.identitySlotKey, sibling.identitySlotKey]);

    expect(
      evaluateDirectSwitch(graph, "working", [declared, sibling], open, true),
    ).toMatchObject({ preferredSourceSlotKey: declared.identitySlotKey });
  });

  it("takes the labelled session as the source when a stale unlabelled tab shows the same identity", () => {
    const graph = active();
    const identity: ObservedIdentity = {
      accountId: "111111111111",
      accountName: null,
      principal: "arn:aws:iam::111111111111:role/MainRole",
    };
    const labelled: AwsSessionRecord = {
      ...baseRecord,
      identitySlotKey: "console.aws.amazon.com|111111111111-declared",
      identity,
    };
    const unlabelled: AwsSessionRecord = {
      ...labelled,
      identitySlotKey: SINGLE_CONSOLE_SESSION_KEY,
    };
    const open = new Set([
      labelled.identitySlotKey,
      unlabelled.identitySlotKey,
    ]);

    expect(
      evaluateDirectSwitch(graph, "working", [unlabelled, labelled], open),
    ).toMatchObject({
      sourceChoice: "declared-source",
      preferredSourceSlotKey: labelled.identitySlotKey,
    });
  });

  // Two candidates is a question this cannot answer. Acting as one of the
  // reader's identities without being able to say which is not ours to guess.
  it("declines to choose when two sessions of the account are open", () => {
    const graph = active();
    const one: AwsSessionRecord = {
      ...baseRecord,
      identitySlotKey: "console.aws.amazon.com|222222222222-one",
      identity: {
        accountId: "222222222222",
        accountName: null,
        principal: "arn:aws:iam::222222222222:role/ReadOnly",
      },
    };
    const two: AwsSessionRecord = {
      ...one,
      identitySlotKey: "console.aws.amazon.com|222222222222-two",
      identity: {
        ...one.identity,
        principal: "arn:aws:iam::222222222222:role/Auditor",
      },
    };
    const open = new Set([one.identitySlotKey, two.identitySlotKey]);

    expect(
      evaluateDirectSwitch(graph, "working", [one, two], open, true),
    ).toMatchObject({ preferredSourceSlotKey: null });
  });

  it("requires only that the profile itself resolves", () => {
    const graph = active();
    expect(evaluateDirectSwitch(graph, "working")).toEqual({
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "path/WorkingRole",
      displayName: "Working display",
      color: "#aabbcc",
      canContinue: true,
      failureCode: null,
      sourceChoice: "none",
      route: { entry: "chain", hops: 1, lengthIsConfigurable: false },
      preferredSourceSlotKey: null,
      identityCenterBase: null,
      roleSessionName: null,
      // Where a session for this profile should open. Only the issue path
      // reads it; a switch inherits the region of the session it is posted
      // from.
      region: null,
    });
    expect(evaluateDirectSwitch(graph, "broken")).toMatchObject({
      canContinue: false,
      failureCode: "TARGET_PROFILE_UNUSABLE",
      preferredSourceSlotKey: null,
    });
    expect(evaluateDirectSwitch(graph, "absent")).toBeNull();
    expect(evaluateDirectSwitch(null, "working")).toBeNull();
  });

  it("keeps the pending transition and the session tracking across a Console submit", async () => {
    const transitions = new MemoryTransitions();
    const sessions = new SessionService();
    const submitted: Array<[number, ConsoleSwitchPayload]> = [];
    let now = 100;
    const coordinator = new ElevationCoordinator(
      configuration(),
      sessions,
      transitions,
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async (tabId, payload) => {
          submitted.push([tabId, payload]);
          return { ok: true, submittedAt: 120 };
        },
      } satisfies ElevationBrowser,
      () => now,
      () => "direct-1",
    );

    observedEmpty(sessions, 50);
    // One call now covers what used to take a tab open, a form fill and a user
    // submit: the record is created, bound to the Console tab, and carries the
    // submit evidence a later observation is matched against.
    expect(await coordinator.startDirect("working")).toMatchObject({
      ok: true,
      openedConsoleTab: false,
      transition: {
        state: "switch_submitted",
        consoleTabId: 42,
        submitVerifiedAt: 120,
        sourceProfileName: null,
        sourceIdentitySlotKey: null,
      },
    });
    expect(submitted).toEqual([
      [
        42,
        {
          transitionId: "direct-1",
          targetProfileName: "working",
          accountRef: "222222222222",
          roleName: "path/WorkingRole",
          displayName: "Working display",
          color: "#aabbcc",
          region: null,
        },
      ],
    ]);

    sessions.observe(
      snapshot(150),
      [{ id: 42, url: consoleUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
    now = 200;
    expect(
      await coordinator.confirmConsoleObservation({
        tabId: 42,
        identitySlotKey: targetKey,
        identity: targetIdentity,
        observedAt: 155,
      }),
    ).toMatchObject({
      state: "confirmed",
      resultingIdentitySlotKey: targetKey,
    });
    expect(
      sessions.records().find((record) => record.identitySlotKey === targetKey),
    ).toMatchObject({
      matchedProfileName: "working",
      matchConfidence: "confirmed",
      transitionId: "direct-1",
      // No source was observed, so no credential chain is claimed.
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      originalProvenance: "unknown",
    });
  });

  // The chain the direct switch used to break, and everything downstream of it.
  //
  // A direct switch names no source, so `credentialSourceSlotKey` stayed null —
  // and that one field is what automatic renewal is gated on
  // (`chooseRenewalSchedule` answers `source-unavailable` without it) and what
  // `managed_role` provenance is gated on, which in turn gates signing a session
  // out. Both were silently unavailable for the commonest way anybody uses this
  // extension.
  //
  // The source was never unknown, only unasked: the protocol posts the switch
  // FROM a session, and AWS resolves the assume-role against that session's
  // identity. So the protocol reports it, and the record keeps it.
  it("keeps the session it was posted from as the credential source", async () => {
    const sessions = new SessionService();
    // A session of the source profile, confirmed — which is what lets the chain
    // be named as well as pointed at.
    const sourceKey = extractIdentitySlotKey(
      "https://source-slot.us-east-1.console.aws.amazon.com/",
    )!;
    sessions.observe(
      {
        ...snapshot(),
        current: {
          slotKey: sourceKey,
          identity: {
            accountId: "111111111111",
            accountName: null,
            principal: "arn:aws:iam::111111111111:role/MainRole",
          },
          isCurrent: true,
          expiresAt: null,
        },
        otherSessions: [],
      },
      [{ id: 7, url: "https://source-slot.us-east-1.console.aws.amazon.com/" }],
      Object.values(active().graph.profilesByName),
      4,
    );
    const source = sessions
      .records()
      .find((record) => record.identitySlotKey === sourceKey)!;
    source.matchedProfileName = "credential";
    source.matchConfidence = "confirmed";

    let now = 100;
    const coordinator = new ElevationCoordinator(
      configuration(),
      sessions,
      new MemoryTransitions(),
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({
          ok: true,
          submittedAt: 120,
          // What the protocol actually did.
          postedFromSlotKey: sourceKey,
        }),
      } satisfies ElevationBrowser,
      () => now,
      () => "direct-3",
    );

    const started = await coordinator.startDirect("working");
    expect(started).toMatchObject({
      ok: true,
      transition: {
        // Still no source of its own — the profile named none, and that has not
        // changed. What is recorded alongside it is where it was posted from.
        sourceIdentitySlotKey: null,
        postedFromIdentitySlotKey: sourceKey,
      },
    });

    sessions.observe(
      snapshot(150),
      [{ id: 42, url: consoleUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
    now = 200;
    await coordinator.confirmConsoleObservation({
      tabId: 42,
      identitySlotKey: targetKey,
      identity: targetIdentity,
      observedAt: 155,
    });

    expect(
      sessions.records().find((record) => record.identitySlotKey === targetKey),
    ).toMatchObject({
      matchedProfileName: "working",
      credentialSourceSlotKey: sourceKey,
      credentialSourceActivationEpoch: null,
      credentialSourceProfileName: "credential",
      // Both halves of the chain are there, so the record may say how it got
      // here — and only now can it be signed out or renewed.
      originalProvenance: "managed_role",
    });
  });

  // The payoff, and the reason any of the above matters: after this, automatic
  // renewal has everything it asks for. It was asking for two things a switched
  // session never had.
  it("leaves a switched session renewable", () => {
    const sessions = new SessionService();
    const sourceKey = extractIdentitySlotKey(
      "https://source-slot.us-east-1.console.aws.amazon.com/",
    )!;
    sessions.observe(
      snapshot(),
      [{ id: 42, url: consoleUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
    const confirmed = confirmedRecord(
      sessions.confirmTransition(
        landingInto(targetKey, 0),
        {
          targetProfileName: "working",
          credentialSourceProfileName: "credential",
          credentialSourceSlotKey: sourceKey,
          credentialSourceActivationEpoch: null,
          transitionId: "direct-5",
          confirmedAssumedAt: 1_000,
        },
        { requestedAt: 0, observedAt: Date.now() },
      ),
    );

    // The source, which `chooseRenewalSchedule` refuses without.
    expect(confirmed.credentialSourceSlotKey).toBe(sourceKey);
    // And WHEN it ends. AWS publishes no expiry for this session, and a Console
    // role switch lasts one hour — a fact about a session this extension
    // assumed, not a guess about an arbitrary one. Before this, the timer was
    // only ever started by a renewal that had already happened, so the first
    // one never came.
    expect(confirmed.expirationSource).toBe("chained-timer");
    expect(confirmed.confirmedAssumedAt).toBe(1_000);

    // `sws_auto_renew` is the reader's opt-in and this configuration does not
    // set it; the point here is what the SESSION now offers, so it is turned on
    // for the question being asked.
    const renewable = active();
    renewable.graph.profilesByName["working"].arwAutoRenew = true;

    expect(
      chooseRenewalSchedule(
        renewable,
        "working",
        confirmed,
        1_100,
        RENEW_BEFORE,
      ),
    ).toEqual({
      kind: "schedule",
      source: "chained-timer",
      // Ten minutes before the hour is up.
      fireAt: 1_000 + ASSUMED_CHAINED_SESSION_MS - RENEW_BEFORE,
      expiresAt: null,
    });
  });

  // An exact expiry is better evidence and keeps winning: the hour is only used
  // where AWS says nothing.
  it("keeps an exact expiry over the assumed hour", () => {
    const sessions = new SessionService();
    sessions.observe(
      {
        ...snapshot(),
        current: {
          slotKey: targetKey,
          identity: targetIdentity,
          isCurrent: true,
          expiresAt: 9_999,
        },
      },
      [{ id: 42, url: consoleUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
    const confirmed = confirmedRecord(
      sessions.confirmTransition(
        landingInto(targetKey, 0),
        {
          targetProfileName: "working",
          credentialSourceProfileName: "credential",
          credentialSourceSlotKey: extractIdentitySlotKey(
            "https://source-slot.us-east-1.console.aws.amazon.com/",
          )!,
          transitionId: "direct-6",
          confirmedAssumedAt: 1_000,
        },
        { requestedAt: 0, observedAt: Date.now() },
      ),
    );

    expect(confirmed.expirationSource).toBe("exact");
    expect(confirmed.expiresAt).toBe(9_999);
  });

  // ISSUING AGAIN IS WHAT RENEWING AN ISSUED SESSION IS, and it lands in the
  // slot the previous one occupied — on a single-session Console that slot is a
  // constant, so it is always the same record. The issuer's expiry was written
  // only when nothing else knew one, so the second issue kept the FIRST one's
  // expiry: hours in the past, and the renewal armed from it was refused
  // `past-expiry` the moment it was armed. 実測 2026-08-22.
  it("takes the issuer's expiry every time it issues, not only the first", () => {
    const sessions = new SessionService();
    sessions.observe(
      snapshot(),
      [{ id: 42, url: consoleUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
    const evidence = {
      targetProfileName: "working",
      credentialSourceProfileName: null,
      credentialSourceSlotKey: null,
      credentialSourceActivationEpoch: null,
      credentialOrigin: "issue" as const,
      transitionId: "issue-1",
      confirmedAssumedAt: 1_000,
    };

    const first = confirmedRecord(
      sessions.confirmTransition(
        landingInto(targetKey, 0),
        {
          ...evidence,
          issuedExpiresAt: 5_000,
        },
        { requestedAt: 0, observedAt: Date.now() },
      ),
    );
    // AND ISSUING AGAIN IS NOT A LANDING. This one knows the slot before it
    // asks — it is the slot the session it is replacing sits in — so it names
    // the incarnation it expects to replace.
    const again = confirmedRecord(
      sessions.confirmTransition(
        { kind: "activation", expected: sessionInstanceRef(first) },
        {
          ...evidence,
          transitionId: "issue-2",
          confirmedAssumedAt: 6_000,
          issuedExpiresAt: 20_000,
        },
        // Armed AFTER the session it replaces began, because that is what
        // being armed against it means.
        { requestedAt: first.incarnationAt, observedAt: Date.now() },
      ),
    );

    expect(again.expirationSource).toBe("issued");
    expect(again.expiresAt).toBe(20_000);
    expect(again.activationEpoch).toBe(first.activationEpoch + 1);
  });

  // Still withheld when the extension cannot say WHOSE session it posted from.
  // A switch made from something unrecognised is not a chain to vouch for.
  it("withholds the claim when the session it posted from is unidentified", async () => {
    const sessions = new SessionService();
    const strangerKey = extractIdentitySlotKey(
      "https://stranger-slot.us-east-1.console.aws.amazon.com/",
    )!;
    let now = 100;
    const coordinator = new ElevationCoordinator(
      configuration(),
      sessions,
      new MemoryTransitions(),
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({
          ok: true,
          submittedAt: 120,
          postedFromSlotKey: strangerKey,
        }),
      } satisfies ElevationBrowser,
      () => now,
      () => "direct-4",
    );
    observedEmpty(sessions, 50);
    await coordinator.startDirect("working");
    sessions.observe(
      snapshot(150),
      [{ id: 42, url: consoleUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
    now = 200;
    await coordinator.confirmConsoleObservation({
      tabId: 42,
      identitySlotKey: targetKey,
      identity: targetIdentity,
      observedAt: 155,
    });

    expect(
      sessions.records().find((record) => record.identitySlotKey === targetKey),
    ).toMatchObject({
      // Pointed at, because that is a fact: renewal needs only this.
      credentialSourceSlotKey: strangerKey,
      credentialSourceActivationEpoch: null,
      // Not named, so not claimed. Signing out stays gated.
      credentialSourceProfileName: null,
      originalProvenance: "unknown",
    });
  });

  // WHICH ROUTE THE SESSION TOOK, in the log that outlives a reload.
  //
  // A permission set entered directly lasts as long as its administrator set
  // it; a role assumed FROM one is role chaining, which AWS caps at an hour
  // whatever anybody configures. Only AWS can tell them apart, and nothing
  // downstream can work it out afterwards — so two measurements of an issued
  // session's life (about six and a half hours, and exactly 3600) sit in the
  // spec unexplained, because no record said which route either took.
  // 実測 2026-08-24, and the wrong answer was reasoned from `role_arn`.
  it("records which route the issue took", async () => {
    const sessions = new SessionService();
    const noted: Array<{ code: string; detail?: unknown }> = [];
    const coordinator = new ElevationCoordinator(
      configuration(),
      sessions,
      new MemoryTransitions(),
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
        issueConsoleSession: async () => ({
          ok: true,
          tabId: 42,
          issuedAt: 110,
          expiresAt: 9_999,
          route: "assumed" as const,
        }),
      } satisfies ElevationBrowser,
      () => 100,
      () => "issue-route",
      undefined,
      {
        append: async (event: { code: string; detail?: unknown }) => {
          noted.push({ code: event.code, detail: event.detail });
        },
      } as never,
    );

    await coordinator.startDirect("working");

    expect(
      String(
        noted.find((event) => event.code === "CONSOLE_SESSION_ISSUED")?.detail,
      ),
    ).toContain("route=assumed");
  });

  // WHICH WINDOW THE PRESS CAME FROM, carried instead of guessed again.
  //
  // The adapter decides where the granted session lands by reading a window's
  // current page, and the window it reads has to be the one `readRequestOrigin`
  // verified — not whichever is focused when the issue runs. Carrying it is the
  // coordinator's job; there is nowhere else the two can be kept the same.
  it("hands the issue the window the request was verified in", async () => {
    const asked: (VerifiedRegularWindowRef | null)[] = [];
    const coordinator = new ElevationCoordinator(
      configuration(),
      new SessionService(),
      new MemoryTransitions(),
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
        issueConsoleSession: async (payload) => {
          asked.push(payload.sourceWindow);
          return { ok: true, tabId: 42, issuedAt: 110, expiresAt: 9_999 };
        },
      } satisfies ElevationBrowser,
      () => 100,
      () => "issue-window",
    );

    await coordinator.startDirect(
      "working",
      null,
      verifiedRegularWindow(fromRegularWindow),
    );

    expect(asked).toEqual([{ windowId: REGULAR_WINDOW_ID }]);
  });

  // A RENEWAL HAS NO WINDOW. Nobody pressed it, no page of anybody's is its
  // landing place, and inventing one would take a page the reader never
  // offered — so it says so, and the adapter falls to the region's home.
  it("hands a renewal no window at all", async () => {
    const asked: (VerifiedRegularWindowRef | null)[] = [];
    const coordinator = new ElevationCoordinator(
      configuration(),
      new SessionService(),
      new MemoryTransitions(),
      {
        canIssueConsoleSession: async () => true,
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
        issueConsoleSession: async (payload) => {
          asked.push(payload.sourceWindow);
          return { ok: true, tabId: null, issuedAt: 110, expiresAt: 9_999 };
        },
      } satisfies ElevationBrowser,
      () => 100,
      () => "reissue-window",
    );

    await coordinator.reissue("working");

    expect(asked).toEqual([null]);
  });

  it("names its own failure when the Console page cannot produce a token", async () => {
    const transitions = new MemoryTransitions();
    const coordinator = new ElevationCoordinator(
      configuration(),
      new SessionService(),
      transitions,
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({
          ok: false,
          code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
        }),
      } satisfies ElevationBrowser,
      () => 100,
      () => "direct-2",
    );

    expect(await coordinator.startDirect("working")).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
    });
    // Abandoned, not left pending: nothing is waiting for a switch that will
    // never arrive.
    expect(await transitions.readAll()).toEqual([]);
  });

  it("keeps an elevation source all-or-nothing on the wire", () => {
    const request = {
      protocolVersion: ELEVATION_PROTOCOL_VERSION,
      requestId: "direct",
      windowId: REGULAR_WINDOW_ID,
      type: "START_DIRECT_SWITCH",
      payload: { targetProfileName: "working" },
    };
    expect(validateElevationRequest(request)).toEqual(request);
    expect(
      validateElevationRequest({
        ...request,
        payload: { targetProfileName: "working", sourceProfileName: "main" },
      }),
    ).toBeNull();

    // The slot the reader agreed to give up rides along, and nothing else does.
    // An optional field must not become a hole: a size test that allowed two
    // keys would have admitted any second one.
    expect(
      validateElevationRequest({
        ...request,
        payload: {
          targetProfileName: "working",
          replaceSlotKey: "console.aws.amazon.com|222222222222-aaaa",
        },
      }),
    ).not.toBeNull();
    expect(
      validateElevationRequest({
        ...request,
        payload: { targetProfileName: "working", replaceSlotKey: "not a slot" },
      }),
    ).toBeNull();
    expect(
      validateElevationRequest({
        ...request,
        payload: { targetProfileName: "working", somethingElse: "x" },
      }),
    ).toBeNull();

    const payload = {
      transitionId: "direct-1",
      sourceProfileName: null,
      sourceIdentitySlotKey: null,
      sourceAccountRef: null,
      sourceRoleName: null,
      accountRef: "222222222222",
      roleName: "path/WorkingRole",
      displayName: null,
      color: null,
      locale: "en",
    };
    const preparation = {
      protocolVersion: 1,
      requestId: "prepare",
      type: "PREPARE_SWITCH_ROLE_FORM",
      payload,
    };
    expect(validateSwitchRoleContentRequest(preparation)).toBeTruthy();
    expect(
      validateSwitchRoleContentRequest({
        ...preparation,
        payload: {
          ...payload,
          sourceIdentitySlotKey: "console.aws.amazon.com|source-slot",
        },
      }),
    ).toBeNull();
    const evidence = {
      protocolVersion: 1,
      requestId: "submit",
      type: "SWITCH_ROLE_SUBMIT_EVIDENCE",
      payload: {
        transitionId: "direct-1",
        valid: true,
        sourceIdentitySlotKey: null,
        failureCode: null,
      },
    };
    expect(validateSwitchRoleSubmitEvidenceRequest(evidence)).toEqual(evidence);
  });

  it("makes the popup profile button start the switch", () => {
    const popup = read("src/popup.ts");

    // That clicking a row starts a switch is checked by clicking one:
    // tests/profile-list-section.test.ts. What is left here is the wiring in
    // the page itself, which has no constructor to drive.
    expect(popup).toContain("onSwitch: (name) => runDirectSwitch(name)");
    // The click goes through the runner, which owns the in-flight latch: the
    // page no longer has a latch of its own to leave stuck.
    expect(popup).toContain("createDirectSwitchRunner({");
    expect(popup).toContain("directSwitch.run(targetProfileName)");
    expect(popup).not.toContain("directSwitchBusy");
    expect(popup).toContain('sendElevation("START_DIRECT_SWITCH"');
  });
});

// WHICH ASSIGNMENT A ROLE IS ISSUED FROM.
//
// An ordinary IAM role cannot be minted directly — it is assumed from a
// permission set — and only the configuration says which one. A browser holding
// no session has nothing to read it out of, so if this is not carried the one
// path that exists to enter WITHOUT a session cannot be taken exactly when
// there is none. Measured on a real browser 2026-08-07.
// ONE PRESS, AS THE WORKER IS WIRED: the coordinator, the real adapter, one
// shared session list, and an observation that forgets it first.
describe("A press that issues", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const issuingIni = [
    "[profile assigned]",
    "sso_account_id = 210987654321",
    "sso_role_name = AdministratorAccess",
    "role_arn = arn:aws:iam::210987654321:role/AdministratorAccess",
    "",
    "[profile chained]",
    "sso_account_id = 210987654321",
    "sso_role_name = AdministratorAccess",
    "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
    "",
    rawIni,
  ].join("\n");

  const press = async (profile: string) => {
    const order: string[] = [];
    const attempts: Array<"assignment" | "assumed"> = [];
    const service = new ConfigurationService({
      read: async () => {
        const graph = resolveConfiguration(parseIni(issuingIni));
        return {
          schemaVersion: 1,
          rawIni: issuingIni,
          revision: 1,
          graph,
          diagnostics: graph.diagnostics,
        };
      },
      write: async () => undefined,
    });
    const sessions = new SessionService();
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: { id: "test-extension" },
        tabs: {
          query: async () => [],
          create: async ({ url }: { url: string }) => ({ id: 42, url }),
        },
      },
    });
    vi.stubGlobal("fetch", async (url: string) => {
      if (url === "https://signin.aws.amazon.com/federation?Action=login&x=1") {
        order.push("login");
        return new Response(null, { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const listing = new ConsoleSessionListingSource(async () => {
      order.push("list");
      return {
        status: 200,
        ok: true,
        json: async () => ({ sessions: [] }),
      } as Response;
    });
    const browser = new ChromeElevationBrowser(
      undefined,
      undefined,
      undefined,
      listing,
    );
    browser.observeSessionsWith(() => {
      listing.forget();
      return observeSessionListing(sessions, service, listing);
    });
    browser.enableSessionIssuing({
      // Remembered, so a route with no declared base still has one to chain
      // from.
      base: {
        read: async () => ({
          accountId: "210987654321",
          roleName: "AdministratorAccess",
          sessionName: "someone@example.com",
        }),
        write: async () => undefined,
      },
      issuer: async () => ({
        kind: "issuer",
        providerId: "p1",
        issuer: {
          issue: async (requested) => {
            const request = await requested;
            if (!request) return { ok: false, aborted: true } as const;
            attempts.push(request.assumeRoleArn ? "assumed" : "assignment");
            return request.assumeRoleArn
              ? {
                  ok: true,
                  loginUrl:
                    "https://signin.aws.amazon.com/federation?Action=login&x=1",
                  expiresAt: 1,
                }
              : { ok: false, code: "SESSION_ISSUE_NOT_ASSIGNED" };
          },
        },
      }),
    });
    const result = await new ElevationCoordinator(
      service,
      sessions,
      new MemoryTransitions(),
      browser,
    ).startDirect(profile);
    return { result, order, attempts };
  };

  it("reads the session list once before issuing and once after the login", async () => {
    const { result, order } = await press("chained");

    expect(result).toMatchObject({ ok: true });
    expect(order).toEqual(["list", "login", "list"]);
  });

  // The route already says which shape AWS will accept. 内部仕様書 §5.1.
  it("issues a chained route without trying the target as an assignment", async () => {
    expect((await press("chained")).attempts).toEqual(["assumed"]);
  });

  it("issues an assignment route without trying the chain", async () => {
    expect((await press("assigned")).attempts).toEqual(["assignment"]);
  });

  it("asks AWS which shape applies when the route does not say", async () => {
    // `working` is assumed from an IAM user, a route issuing does not name.
    expect((await press("working")).attempts).toEqual([
      "assignment",
      "assumed",
    ]);
  });
});

// THE CREDENTIALS BESIDE THE LOOK. The list decides whether a press arrives or
// issues, and in series the two were the whole latency of a press. What has to
// hold: one list read before the press is decided, nothing opened or spent
// until it is, and a press that arrives leaves nothing behind.
describe("A press that issues while the list is read", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });
  const ini = [
    "[profile chained]",
    "sso_account_id = 210987654321",
    "sso_role_name = AdministratorAccess",
    "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
    "",
    "[profile named]",
    "sso_account_id = 210987654321",
    "sso_role_name = AdministratorAccess",
    "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
    "role_session_name = someone@example.com",
  ].join("\n");
  const TARGET_ARN =
    "arn:aws:sts::111111111111:assumed-role/AdministratorAccess/someone@example.com";
  const TARGET_LISTED = {
    differentiator: "111111111111-abcd1234",
    principal_arn: TARGET_ARN,
    expiry: 1_900_000_000,
  };
  const FULL = [1, 2, 3, 4, 5].map((n) => ({
    differentiator: `33333333333${n}-abcd1234`,
    principal_arn: `arn:aws:sts::33333333333${n}:assumed-role/Other/someone`,
    expiry: 1_900_000_000,
  }));
  const TOKEN: IdentityCenterAccessToken = {
    ok: true,
    accessToken: "access-token",
    region: "ap-northeast-1",
    startUrl: "https://example.awsapps.com/start",
  } as IdentityCenterAccessToken;

  const harness = (
    options: {
      sessions?: unknown[];
      token?: () => Promise<IdentityCenterAccessToken>;
      listAnswered?: Promise<void>;
      credentialsAnswered?: () => Promise<void>;
    } = {},
  ) => {
    const events: string[] = [];
    const credentialSignals: Array<AbortSignal | undefined> = [];
    const opened: string[] = [];
    const noted: string[] = [];
    let releaseList = (): void => undefined;
    const listAnswered =
      options.listAnswered ??
      new Promise<void>((resolve) => {
        releaseList = resolve;
      });
    const service = new ConfigurationService({
      read: async () => {
        const graph = resolveConfiguration(parseIni(ini));
        return {
          schemaVersion: 1,
          rawIni: ini,
          revision: 1,
          graph,
          diagnostics: graph.diagnostics,
        };
      },
      write: async () => undefined,
    });
    const sessions = new SessionService();
    Object.defineProperty(globalThis, "chrome", {
      configurable: true,
      value: {
        runtime: { id: "test-extension" },
        tabs: {
          query: async () => [],
          create: async ({ url }: { url: string }) => {
            opened.push(url);
            return { id: 42, url };
          },
        },
      },
    });
    vi.stubGlobal("fetch", async (url: string) => {
      if (
        url.startsWith(
          "https://signin.aws.amazon.com/federation?Action=login&",
        ) &&
        new URL(url).searchParams.get("SigninToken") === "signin-token-value"
      ) {
        events.push("login");
        return new Response(null, { status: 200 });
      }
      throw new Error(`unexpected fetch ${url}`);
    });
    const listing = new ConsoleSessionListingSource(async () => {
      events.push("list");
      await listAnswered;
      events.push("listed");
      return {
        status: 200,
        ok: true,
        json: async () => ({ sessions: options.sessions ?? [] }),
      } as Response;
    });
    const browser = new ChromeElevationBrowser(
      {
        append: async (event: { code: string }) => {
          noted.push(event.code);
        },
      } as never,
      undefined,
      undefined,
      listing,
    );
    browser.observeSessionsWith(() => {
      listing.forget();
      return observeSessionListing(sessions, service, listing);
    });
    const issuer = new IdentityCenterSessionIssuer(
      oidcRoleCredentials(
        {
          accessToken: () => {
            events.push("token");
            return options.token?.() ?? Promise.resolve(TOKEN);
          },
        },
        {
          getRoleCredentials: async (request: { signal?: AbortSignal }) => {
            events.push("credentials");
            credentialSignals.push(request.signal);
            await options.credentialsAnswered?.();
            return {
              ok: true,
              value: {
                roleCredentials: {
                  accessKeyId: "ASIAEXAMPLEEXAMPLE00",
                  secretAccessKey: "sEcReTkEyExAmPlE/0000000000000000000000",
                  sessionToken: "session-token-example-0000000000",
                  expiration: 1_700_000,
                },
              },
            };
          },
        } as never,
      ),
      async () => {
        events.push("signin");
        return { SigninToken: "signin-token-value" };
      },
      {
        callerIdentity: async () => null,
        assume: async () => {
          events.push("assume");
          return {
            ok: true,
            credentials: {
              accessKeyId: "ASIAASSUMED000000000",
              secretAccessKey: "assumed-secret-000000000000000000000000",
              sessionToken: "assumed-session-token-0000",
              expiresAt: 1_800_000,
            },
          };
        },
      },
    );
    browser.enableSessionIssuing({
      base: { read: async () => null, write: async () => undefined },
      issuer: async () => ({ kind: "issuer", providerId: "p1", issuer }),
    });
    const coordinator = new ElevationCoordinator(
      service,
      sessions,
      new MemoryTransitions(),
      browser,
    );
    return {
      press: (profile: string) => coordinator.startDirect(profile),
      releaseList: () => releaseList(),
      sessions,
      events,
      credentialSignals,
      opened,
      noted,
      issueTabs: () =>
        opened.filter(
          (url) => new URL(url).origin === "https://signin.aws.amazon.com",
        ),
      count: (event: string) => events.filter((e) => e === event).length,
    };
  };

  it("asks for the credentials before the list answers, and spends nothing until it has", async () => {
    const h = harness();
    const pressed = h.press("named");

    // The session name is declared, so nothing in the chain needs the list.
    await vi.waitFor(() => expect(h.events).toContain("assume"));
    expect(h.events).not.toContain("listed");
    expect(h.events).not.toContain("signin");
    expect(h.events).not.toContain("login");
    expect(h.opened).toEqual([]);

    h.releaseList();
    expect(await pressed).toMatchObject({ ok: true });
    expect(h.events.indexOf("signin")).toBeGreaterThan(
      h.events.indexOf("listed"),
    );
    expect(h.events.filter((e) => e === "list" || e === "login")).toEqual([
      "list",
      "login",
      "list",
    ]);
    expect(h.events.indexOf("login")).toBeGreaterThan(
      h.events.indexOf("signin"),
    );
    expect(h.issueTabs()).toEqual([]);
    expect(h.opened).toHaveLength(1);
    expect(h.opened[0]).not.toContain("SigninToken");
  });

  it("waits for the list only where the chain needs the name it carries", async () => {
    const h = harness();
    const pressed = h.press("chained");

    await vi.waitFor(() => expect(h.events).toContain("credentials"));
    expect(h.events).not.toContain("assume");

    h.releaseList();
    expect(await pressed).toMatchObject({ ok: true });
    expect(h.events.filter((e) => e === "list" || e === "login")).toEqual([
      "list",
      "login",
      "list",
    ]);
  });

  it("takes as long as the slower of the two, not both", async () => {
    vi.useFakeTimers();
    try {
      const after = (ms: number) =>
        new Promise<void>((resolve) => setTimeout(resolve, ms));
      const h = harness({
        listAnswered: after(200),
        credentialsAnswered: () => after(400),
      });
      let settled = false;
      void h.press("named").then(() => {
        settled = true;
      });

      await vi.advanceTimersByTimeAsync(450);
      expect(settled).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });

  it("withdraws it when the list shows the target already held", async () => {
    const h = harness({ sessions: [TARGET_LISTED] });
    const pressed = h.press("chained");
    await vi.waitFor(() => expect(h.events).toContain("credentials"));
    h.releaseList();

    expect(await pressed).toMatchObject({ ok: true });
    expect(h.credentialSignals[0]?.aborted).toBe(true);
    expect(h.events).not.toContain("assume");
    expect(h.events).not.toContain("signin");
    expect(h.issueTabs()).toEqual([]);
    expect(h.noted).not.toContainEqual(
      expect.stringMatching(/^SESSION_ISSUE_/),
    );
    expect(h.noted).toContain("CONSOLE_SESSION_ARRIVED_IN_NEW_TAB");
  });

  it("withdraws it when the list shows no room", async () => {
    const h = harness({ sessions: FULL });
    const pressed = h.press("chained");
    await vi.waitFor(() => expect(h.events).toContain("credentials"));
    h.releaseList();

    expect(await pressed).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_SESSION_LIMIT_REACHED",
    });
    expect(h.credentialSignals[0]?.aborted).toBe(true);
    expect(h.events).not.toContain("signin");
    expect(h.opened).toEqual([]);
  });

  // A record of the target says arriving is the likely answer; credentials
  // asked for then would be for nobody.
  it("asks for nothing ahead of the list when the target is recorded as held", async () => {
    const h = harness();
    h.sessions.observe(
      {
        ...snapshot(1),
        current: {
          slotKey: extractIdentitySlotKey(
            "https://111111111111-abcd1234.us-east-1.console.aws.amazon.com/",
          )!,
          identity: {
            accountId: "111111111111",
            accountName: null,
            principal: TARGET_ARN,
          },
          isCurrent: true,
          expiresAt: null,
        },
      },
      [],
      Object.values(resolveConfiguration(parseIni(ini)).profilesByName),
      1,
    );
    expect(h.sessions.records().map((record) => record.status)).toEqual([
      "active",
    ]);
    const pressed = h.press("chained");
    await vi.waitFor(() => expect(h.events).toContain("list"));
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(h.events).toEqual(["list"]);

    // AWS no longer holds it, so the press issues — as it did before.
    h.releaseList();
    expect(await pressed).toMatchObject({ ok: true });
    expect(h.events).toEqual([
      "list",
      "listed",
      "token",
      "credentials",
      "assume",
      "signin",
      "login",
      "list",
      "listed",
    ]);
  });

  it("still asks for a sign-in when the token it read had expired", async () => {
    const h = harness({
      token: async () =>
        ({ ok: false, code: "AUTHORIZATION_EXPIRED" }) as never,
    });
    const pressed = h.press("chained");
    h.releaseList();

    expect(await pressed).toEqual({
      ok: false,
      code: "IDENTITY_CENTER_AUTHORIZATION_REQUIRED",
    });
  });

  it("asks for no sign-in when the press arrives instead", async () => {
    const h = harness({
      sessions: [TARGET_LISTED],
      token: async () =>
        ({ ok: false, code: "AUTHORIZATION_EXPIRED" }) as never,
    });
    const pressed = h.press("chained");
    await vi.waitFor(() => expect(h.events).toContain("token"));
    h.releaseList();

    expect(await pressed).toMatchObject({ ok: true });
    expect(h.noted).not.toContainEqual(
      expect.stringMatching(/^SESSION_ISSUE_/),
    );
  });
});

describe("The Identity Center assignment a direct switch is issued from", () => {
  const configurationOf = (ini: string): ActiveConfiguration => {
    const graph = resolveConfiguration(parseIni(ini));
    return {
      schemaVersion: 1,
      rawIni: ini,
      revision: 1,
      graph,
      diagnostics: graph.diagnostics,
    };
  };

  // What the script writes: one profile that both names the role and
  // says which assignment reaches it.
  it("is read from the profile itself", () => {
    const option = evaluateDirectSwitch(
      configurationOf(
        [
          "[profile target]",
          "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
          "sso_account_id = 210987654321",
          "sso_role_name = AdministratorAccess",
        ].join("\n"),
      ),
      "target",
    );

    expect(option?.identityCenterBase).toEqual({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
    });
  });

  // What a hand-written ~/.aws/config looks like: the assignment is on the base
  // the target chains from, which is where `aws` itself keeps it.
  it("is followed through source_profile when the base holds it", () => {
    const option = evaluateDirectSwitch(
      configurationOf(
        [
          "[profile base]",
          "sso_account_id = 210987654321",
          "sso_role_name = AdministratorAccess",
          "",
          "[profile target]",
          "source_profile = base",
          "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
        ].join("\n"),
      ),
      "target",
    );

    expect(option?.identityCenterBase).toEqual({
      accountId: "210987654321",
      roleName: "AdministratorAccess",
    });
  });

  // Nothing declared anywhere is a real answer, not a defect: an AESR profile
  // assumed from an IAM user has no assignment, and issuing simply declines.
  it("is null when no profile in the chain declares one", () => {
    const option = evaluateDirectSwitch(
      configurationOf(
        [
          "[profile target]",
          "role_arn = arn:aws:iam::111111111111:role/AdministratorAccess",
        ].join("\n"),
      ),
      "target",
    );

    expect(option?.identityCenterBase).toBeNull();
  });
});

// TWO NAMES FOR ONE ROLE, which every generated configuration eventually has
// beside a hand-written one.
//
// Confirmation used to require exactly ONE profile in the whole configuration
// to match the observed identity. The reasoning was sound — AWS's answer
// cannot tell two such profiles apart — but the person had already chosen one,
// and this transition IS that choice. Requiring uniqueness on top of it meant
// such a configuration never confirmed a session at all: nothing was labelled,
// nothing said "in use", nothing showed a remaining time, and no renewal was
// ever scheduled. 実測 2026-08-21.
describe("Confirming into a configuration that names the same role twice", () => {
  const twinIni = `${rawIni}
[twin]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/path/WorkingRole
`;
  const twinConfiguration = (): ConfigurationService => {
    const graph = resolveConfiguration(parseIni(twinIni));
    return new ConfigurationService({
      read: async () => ({
        schemaVersion: 1,
        rawIni: twinIni,
        revision: 4,
        graph,
        diagnostics: graph.diagnostics,
      }),
      write: async () => undefined,
    });
  };

  const confirmed = async () => {
    const transitions = new MemoryTransitions();
    const sessions = new SessionService();
    const notes: string[] = [];
    let now = 100;
    const coordinator = new ElevationCoordinator(
      twinConfiguration(),
      sessions,
      transitions,
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
      } satisfies ElevationBrowser,
      () => now,
      () => "direct-1",
      undefined,
      { append: async (event) => void notes.push(event.code) },
    );
    observedEmpty(sessions, 50);
    await coordinator.startDirect("working");
    const config = await twinConfiguration().getActive();
    sessions.observe(
      snapshot(150),
      [{ id: 42, url: consoleUrl }],
      Object.values(config!.graph.profilesByName),
      4,
    );
    now = 200;
    const transition = await coordinator.confirmConsoleObservation({
      tabId: 42,
      identitySlotKey: targetKey,
      identity: targetIdentity,
      observedAt: 155,
    });
    return { transition, sessions, notes };
  };

  it("records the profile the person pressed", async () => {
    const { transition, sessions } = await confirmed();

    expect(transition).toMatchObject({ state: "confirmed" });
    expect(
      sessions.records().find((record) => record.identitySlotKey === targetKey),
    ).toMatchObject({
      matchedProfileName: "working",
      matchConfidence: "confirmed",
    });
  });

  // The ambiguity is not hidden, it is stated. Somebody reading the record
  // later can see why this profile and not its twin.
  it("says the identity matched more than one profile", async () => {
    const { notes } = await confirmed();

    expect(notes).toContain("CONSOLE_IDENTITY_AMBIGUOUS");
  });
});

// WHAT A DEAD WORKER USED TO TAKE WITH IT.
//
// The gap between asking Identity Center for a session and seeing that session
// arrive holds a login redirect, a tab load and a content script reporting back.
// MV3 destroys a worker after 30 seconds of idle, so dying in there is routine —
// and the fact that the session had been ISSUED lived only in a field on the
// coordinator. The one that came back read a stored transition still saying
// `issue`, found nothing in its own empty map, and wrote `switch`.
//
// From then on the record IS a switch: the popup offers "get the role again from
// source", refuses when no source session is open, and no renewal re-issues it.
// 実測 2026-08-24 — two sessions from the same issuer labelled differently, with
// nothing the reader could point at to explain it.
describe("An issued session observed by a worker that was restarted", () => {
  it("is still an issued session", async () => {
    const sessions = new SessionService();
    const transitions = new MemoryTransitions();
    const browser = {
      resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
      submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
      issueConsoleSession: async () => ({
        ok: true,
        tabId: 42,
        issuedAt: 110,
        expiresAt: 9_999,
      }),
    } satisfies ElevationBrowser;
    // A second coordinator over the same repository IS the restart: everything
    // durable survives, everything in memory does not.
    let clock = 100;
    const build = () =>
      new ElevationCoordinator(
        configuration(),
        sessions,
        transitions,
        browser,
        () => clock,
        () => "issue-restarted",
      );

    observedEmpty(sessions, 50);
    await build().startDirect("working");
    sessions.observe(
      snapshot(150),
      [{ id: 42, url: consoleUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
    // The confirmation happens after the arrival it is confirming.
    clock = 200;
    await build().confirmConsoleObservation({
      tabId: 42,
      identitySlotKey: targetKey,
      identity: targetIdentity,
      observedAt: 155,
    });

    expect(
      sessions.records().find((record) => record.identitySlotKey === targetKey),
    ).toMatchObject({ credentialOrigin: "issue" });
  });
});

// A STEP THAT DIES HAS TO SAY WHERE IT STOPPED.
//
// Three renewals died in this stretch on 2026-08-22 and the diagnostic ring
// said nothing at all: the transition stayed at `requested`, the message got no
// answer, and the only way to find the line was to add this. It found it in
// three minutes. The test exists so the next silence is impossible.
describe("An issue that cannot be written down", () => {
  it("says which step it died at, instead of disappearing", async () => {
    const sessions = new SessionService();
    const noted: { code: string; detail: unknown }[] = [];
    // Records the request, then refuses everything after it — the exact shape
    // of the failure that hid: the first save lands, the second throws.
    let saves = 0;
    const transitions = new MemoryTransitions();
    const failing: PendingTransitionRepository = {
      readAll: () => transitions.readAll(),
      remove: (id: string) => transitions.remove(id),
      save: async (value) => {
        saves += 1;
        if (saves > 1) throw new Error("TRANSITION_STORAGE_INVALID");
        return transitions.save(value);
      },
    };
    const coordinator = new ElevationCoordinator(
      configuration(),
      sessions,
      failing,
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
        issueConsoleSession: async () => ({
          ok: true,
          tabId: 7,
          issuedAt: 110,
          expiresAt: 9_999,
        }),
      } satisfies ElevationBrowser,
      () => 100,
      () => "issue-failing",
      undefined,
      {
        append: async (event: { code: string; detail?: unknown }) => {
          noted.push({ code: event.code, detail: event.detail });
        },
      } as never,
    );

    const result = await coordinator.startDirect("working");

    expect(result).toMatchObject({ ok: false });
    const failure = noted.find(
      (event) => event.code === "CONSOLE_SESSION_ISSUE_FAILED",
    );
    expect(String(failure?.detail)).toContain(
      "phase=recording_the_destination",
    );
  });
});

// A SWITCH THAT FAILED, AND A SINK THAT COULD NOT SAY SO.
//
// The rule is older than this test — "a switch must never fail because its own
// failure could not be written down" — and `.catch` only ever held half of it:
// it answers a rejected promise, so an `append` that threw synchronously threw
// out of `note`, from inside the very catch that turns a dead step into a
// returned code. The caller then got the sink's error and the failure that
// actually happened was gone: the most expensive direction this can break in,
// because the one line written to explain a failure erased it.
describe("A failure whose diagnostic cannot be written", () => {
  for (const how of ["throws", "rejects"] as const) {
    it(`is still that failure when the sink ${how}`, async () => {
      const sessions = new SessionService();
      const noted: string[] = [];
      let saves = 0;
      const transitions = new MemoryTransitions();
      const failing: PendingTransitionRepository = {
        readAll: () => transitions.readAll(),
        remove: (id: string) => transitions.remove(id),
        save: async (value) => {
          saves += 1;
          if (saves > 1) throw new Error("TRANSITION_STORAGE_INVALID");
          return transitions.save(value);
        },
      };
      const coordinator = new ElevationCoordinator(
        configuration(),
        sessions,
        failing,
        {
          resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
          submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
          issueConsoleSession: async () => ({
            ok: true,
            tabId: 7,
            issuedAt: 110,
            expiresAt: 9_999,
          }),
        } satisfies ElevationBrowser,
        () => 100,
        () => "issue-failing",
        undefined,
        {
          append: (event: { code: string }) => {
            noted.push(event.code);
            if (how === "throws") throw new Error("RING_UNWRITABLE");
            return Promise.reject(new Error("RING_UNWRITABLE"));
          },
        } as never,
      );

      const result = await coordinator.startDirect("working");

      expect(result).toEqual({
        ok: false,
        code: "CONSOLE_SWITCH_ENDPOINT_UNANSWERED",
      });
      expect(noted).toContain("CONSOLE_SESSION_ISSUE_FAILED");
    });
  }
});

// ONE RULE FOR THE DESTINATION REGION, whichever way a profile is entered.
//
// A profile with no `region` landed in the Identity Center's region when it had
// to be issued and in the page's region when a session already existed.
describe("The region a profile opens in", () => {
  const IDC_REGION = "ap-northeast-1";
  const PROFILE_REGION = "us-west-2";

  const ini = [
    "[profile idc]",
    "role_arn = arn:aws:iam::111111111111:role/Admin",
    "sso_account_id = 210987654321",
    "sso_role_name = Admin",
    "",
    "[profile idc-own]",
    "role_arn = arn:aws:iam::111111111111:role/Admin",
    "sso_account_id = 210987654321",
    "sso_role_name = Admin",
    `region = ${PROFILE_REGION}`,
    "",
    "[sso-base]",
    "sso_account_id = 210987654321",
    "sso_role_name = AdministratorAccess",
    "target_role_name = AdministratorAccess",
    "",
    "[env-base]",
    "aws_account_id = 999999999999",
    "source_profile = sso-base",
    "target_role_name = EnvAdmin",
    "",
    "[leaf]",
    "aws_account_id = 999999999999",
    "source_profile = env-base",
    "target_role_name = LeafRole",
    "",
    rawIni,
  ].join("\n");

  // Every way in is asked and each declines except the POST, so each is seen
  // to be handed its region.
  const regionsSeen = async (profile: string, declaredOpen = false) => {
    const seen: Record<"arrive" | "issue" | "post", (string | null)[]> = {
      arrive: [],
      issue: [],
      post: [],
    };
    const graph = resolveConfiguration(parseIni(ini, "tolerant"));
    const sessions = new SessionService();
    const configurationService = new ConfigurationService({
      read: async () => ({
        schemaVersion: 1,
        rawIni: ini,
        revision: 1,
        graph,
        diagnostics: graph.diagnostics,
      }),
      write: async () => undefined,
    });
    const coordinator = new ElevationCoordinator(
      configurationService,
      sessions,
      new MemoryTransitions(),
      {
        resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
        submitConsoleSwitch: async (_tab, payload) => {
          seen.post.push(payload.region);
          return { ok: true, submittedAt: 120 };
        },
        arriveAtConsoleSession: async (payload) => {
          seen.arrive.push(payload.region);
          return null;
        },
        issueConsoleSession: async (payload) => {
          seen.issue.push(payload.region);
          return null;
        },
        identityCenterRegion: async () => IDC_REGION,
      } satisfies ElevationBrowser,
      () => 100,
      () => "region-1",
    );
    if (declaredOpen) {
      sessions.observe(
        {
          ...snapshot(50),
          current: {
            slotKey: targetKey,
            identity: {
              accountId: "999999999999",
              accountName: null,
              principal: "arn:aws:iam::999999999999:role/EnvAdmin",
            },
            isCurrent: true,
            expiresAt: null,
          },
        },
        [{ id: 42, url: consoleUrl }],
        Object.values(graph.profilesByName),
        1,
      );
      // A base is only a source once the session has been named for it.
      const held = sessions.records();
      vi.spyOn(sessions, "records").mockReturnValue(
        held.map((record) => ({
          ...record,
          matchedProfileName: "env-base",
          matchConfidence: "confirmed",
        })),
      );
    } else observedEmpty(sessions, 50);
    await coordinator.startDirect(profile);
    return seen;
  };

  it("is the Identity Center's for an assignment-rooted profile with none", async () => {
    const seen = await regionsSeen("idc");
    expect(seen.arrive).toEqual([IDC_REGION]);
    expect(seen.issue).toEqual([IDC_REGION]);
  });

  it("is the Identity Center's when posted from the declared source", async () => {
    const seen = await regionsSeen("leaf", true);
    expect(seen.post).toEqual([IDC_REGION]);
  });

  it("is the profile's own when it names one", async () => {
    const seen = await regionsSeen("idc-own");
    expect(seen.arrive).toEqual([PROFILE_REGION]);
    expect(seen.issue).toEqual([PROFILE_REGION]);
  });

  it("is left to the page for a chain that is not rooted in an assignment", async () => {
    const seen = await regionsSeen("working");
    expect(seen.arrive).toEqual([null]);
    expect(seen.post).toEqual([null]);
  });
});
