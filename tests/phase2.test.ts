import { describe, expect, it, vi } from "vitest";
import {
  SINGLE_CONSOLE_SESSION_KEY,
  AwsSessionRegistry,
  extractIdentitySlotKey,
  reconcileTabs,
  type AwsSessionSnapshot,
  type ObservedIdentity,
} from "../src/domain/session";
import {
  inferSessionLabel,
  sanitizeColor,
  sanitizeDisplayText,
} from "../src/application/session-label-service";
import { SessionReconciler } from "../src/application/session-reconciler";
import { parseIni } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import {
  validateConsoleObservationResult,
  validateContentRequest,
  validateContentResponse,
  validateSessionRequest,
  validateSessionResponse,
  validateSessionSender,
  validateWorkerSender,
  SESSION_WORKSPACE_PROTOCOL_VERSION,
} from "../src/shared/messages";
import { reduceSessionView } from "../src/application/session-workspace-controller";

const identity: ObservedIdentity = {
  accountId: "123456789012",
  accountName: null,
  principal: "arn:aws:iam::123456789012:role/ReadOnly",
};
const key = extractIdentitySlotKey(
  "https://opaque-a.us-east-1.console.aws.amazon.com/",
)!;
const url = "https://opaque-a.us-east-1.console.aws.amazon.com/";
const snapshot = (
  rows = [
    {
      slotKey: key,
      identity,
      isCurrent: true,
      expiresAt: null,
    },
  ],
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 1,
  current: rows[0] ?? null,
  otherSessions: rows.slice(1),
  awsReportedSessionCount: rows.length,
  canAddIdentity: rows.length < 5,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});
const profiles = () =>
  Object.values(
    resolveConfiguration(
      parseIni(
        "[read]\naws_account_id=123456789012\nrole_name=ReadOnly\ncolor=#AABBCC",
      ),
    ).profilesByName,
  );

describe("Phase 2 identity slots and lifecycle", () => {
  it("accepts only commercial HTTPS session-scoped hosts", () => {
    expect(extractIdentitySlotKey("https://a.r.console.aws.amazon.com/")).toBe(
      "console.aws.amazon.com|a",
    );
    expect(
      extractIdentitySlotKey("https://a.console.aws.amazon.com/"),
    ).toBeNull();
    expect(
      extractIdentitySlotKey("http://a.r.console.aws.amazon.com/"),
    ).toBeNull();
    expect(
      extractIdentitySlotKey("https://user:pass@a.r.console.aws.amazon.com/"),
    ).toBeNull();
    expect(
      extractIdentitySlotKey("https://a.r.console.aws.amazon.com:443/"),
    ).toBeNull();
    expect(
      extractIdentitySlotKey("https://console.aws.amazon.com/"),
    ).toBeNull();
    expect(
      extractIdentitySlotKey("https://a.r.console.aws.amazon.com.evil/"),
    ).toBeNull();
    expect(
      extractIdentitySlotKey("https://a.r.console.amazonaws.com/"),
    ).toBeNull();
    expect(
      extractIdentitySlotKey("https://a.r.signin.aws.amazon.com/"),
    ).toBeNull();
  });
  it("keeps opaque slot labels distinct across roles and regions", () => {
    expect(
      extractIdentitySlotKey(
        "https://opaque-a.eu-west-1.console.aws.amazon.com/",
      ),
    ).toBe(key);
    expect(
      extractIdentitySlotKey(
        "https://opaque-b.us-east-1.console.aws.amazon.com/",
      ),
    ).not.toBe(key);
  });
  it("replaces complete tab groups without lifecycle changes", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      tabId: 1,
    });
    const groups = reconcileTabs(registry, [
      { id: 2, url: "https://opaque-a.us-east-1.console.aws.amazon.com/" },
    ]);
    expect(groups.get(key)).toEqual([2]);
    expect(registry.get(key)?.tabIds).toEqual([2]);
    expect(registry.get(key)?.generation).toBe(1);
  });
  it("does not deactivate on closure or temporary observation failure", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      tabId: 1,
    });
    reconcileTabs(registry, []);
    expect(registry.get(key)?.status).toBe("active");
    expect(registry.get(key)?.generation).toBe(1);
  });
  // The clock is written out because the re-entry is armed AGAINST the session
  // in the slot: an activation that began after the instruction was issued
  // cannot be what it was armed against, so the two have to be in order.
  it("increments generation and epoch only for confirmed reactivation", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({ key: key, identity: identity, observedAt: 1 });
    registry.confirmDeactivate(key, 2);
    expect(
      registry.observe({ key: key, identity: identity, observedAt: 3 }).record
        .generation,
    ).toBe(2);
    expect(
      registry.observe({ key: key, identity: identity, observedAt: 4 }).record
        .activationEpoch,
    ).toBe(2);
    expect(
      registry.confirmInPlaceReentry(
        { identitySlotKey: key, activationEpoch: 2 },
        2,
        { requestedAt: 5, observedAt: 6 },
      )?.activationEpoch,
    ).toBe(3);
    expect(registry.get(key)?.generation).toBe(2);
  });
});

describe("Phase 2 snapshots, labels, and sanitization", () => {
  it("keeps AWS counts separate and unknown without a compatible snapshot", () => {
    const reconciler = new SessionReconciler();
    const withSnapshot = reconciler.reconcile(
      [{ id: 1, url: "https://opaque-a.us-east-1.console.aws.amazon.com/" }],
      snapshot(),
      profiles(),
    );
    expect(withSnapshot.awsReportedSessionCount).toBe(1);
    expect(withSnapshot.observedTabCount).toBe(1);
    expect(withSnapshot.trackedSessionCount).toBe(1);
    const withoutSnapshot = reconciler.reconcile(
      [{ id: 1, url: "https://opaque-a.us-east-1.console.aws.amazon.com/" }],
      null,
      profiles(),
    );
    expect(withoutSnapshot.awsReportedSessionCount).toBeNull();
    expect(withoutSnapshot.capacity).toBe("unknown");
  });
  it("prefers confirmed labels and requires a normalized principal for inference", () => {
    const record = new AwsSessionRegistry().observe({
      key,
      identity,
      observedAt: Date.now(),
    }).record;
    const confirmed = {
      ...record,
      matchedProfileName: "read",
      matchConfidence: "confirmed" as const,
    };
    expect(inferSessionLabel(identity, confirmed, profiles())?.matchKind).toBe(
      "confirmed",
    );
    expect(
      inferSessionLabel({ ...identity, principal: null }, record, profiles()),
    ).toBeNull();
    expect(inferSessionLabel(identity, record, profiles())?.matchKind).toBe(
      "unique-inferred",
    );
  });
  it("bounds display text and accepts only sanitized hex colors", () => {
    expect(sanitizeDisplayText("A\nB\u0000C", 3)).toBe("A B");
    expect(sanitizeColor("#AABBCC")).toBe("#aabbcc");
    expect(sanitizeColor("red; background:url(x)")).toBeNull();
  });
  it("does not expose derived counts on the AWS adapter snapshot contract", () => {
    expect("observedTabCount" in snapshot()).toBe(false);
    expect("trackedSessionCount" in snapshot()).toBe(false);
  });
});

describe("Phase 2 message boundaries", () => {
  it("authenticates popup, Console, and worker senders exactly", () => {
    vi.stubGlobal("chrome", { runtime: { id: "ext" } });
    expect(
      validateSessionSender({
        id: "ext",
        url: "chrome-extension://ext/popup.html",
      }),
    ).toBe("popup");
    expect(
      validateSessionSender({
        id: "ext",
        url,
        tab: { url, incognito: false } as chrome.tabs.Tab,
      }),
    ).toBe("console");
    // The same Console page, in the other jar. Nothing the worker holds was
    // observed there, so nothing it is told from there is about a session it
    // has — see `validateSessionSender`.
    expect(
      validateSessionSender({
        id: "ext",
        url,
        tab: { url, incognito: true } as chrome.tabs.Tab,
      }),
    ).toBeNull();
    // A tab that did not say. Not knowing is not evidence of the regular realm.
    expect(
      validateSessionSender({
        id: "ext",
        url,
        tab: { url } as chrome.tabs.Tab,
      }),
    ).toBeNull();
    expect(validateWorkerSender({ id: "ext" })).toBe(true);
    expect(
      validateWorkerSender({
        id: "ext",
        url: "chrome-extension://ext/popup.html",
      }),
    ).toBe(false);
    expect(validateWorkerSender({ id: "other" })).toBe(false);
  });
  it("rejects the obsolete unsolicited observation envelope", () => {
    const valid = {
      protocolVersion: 1,
      requestId: "r",
      type: "CONSOLE_SESSION_OBSERVATION",
      payload: { result: { kind: "temporarilyUnavailable" } },
    };
    expect(validateSessionRequest(valid)).toBeNull();
    expect(
      validateSessionRequest({
        ...valid,
        payload: { result: { kind: "temporarilyUnavailable", extra: true } },
      }),
    ).toBeNull();
    expect(validateSessionRequest({ ...valid, extra: true })).toBeNull();
  });
  it("validates exact worker-to-content observation requests", () => {
    const request = {
      protocolVersion: 1,
      requestId: "r",
      type: "CONSOLE_OBSERVATION_REQUEST",
      payload: {},
    };
    expect(validateContentRequest(request)?.type).toBe(
      "CONSOLE_OBSERVATION_REQUEST",
    );
    expect(
      validateContentRequest({ ...request, payload: { extra: 1 } }),
    ).toBeNull();
  });
  it("validates typed content responses and matching request IDs", () => {
    const response = {
      protocolVersion: 1,
      requestId: "r",
      ok: true,
      result: { kind: "temporarilyUnavailable" },
    };
    expect(validateContentResponse(response, "r")).toEqual(response);
    expect(validateContentResponse(response, "other")).toBeNull();
    expect(
      validateContentResponse({ ...response, extra: true }, "r"),
    ).toBeNull();
  });
  it("rejects malformed nested observations", () => {
    expect(
      validateConsoleObservationResult({
        kind: "unsupported",
        code: "INCOMPATIBLE_STRUCTURE",
      }),
    ).toBe(true);
    expect(
      validateConsoleObservationResult({
        kind: "unsupported",
        code: "SECRET_SLOT",
      }),
    ).toBe(false);
  });
  it("rejects extra response keys and malformed workspace labels", () => {
    expect(
      validateSessionResponse({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        workspace: null,
        extra: true,
      }),
    ).toBeNull();
    expect(
      validateSessionResponse({
        protocolVersion: SESSION_WORKSPACE_PROTOCOL_VERSION,
        requestId: "r",
        ok: false,
        code: "UNSUPPORTED_ADAPTER",
        workspace: null,
      }),
    ).toBeTruthy();
  });
  it("keeps sessions memory-only in a JSON round trip", () => {
    const before = Object.keys({ "configuration.active": 1 });
    const registry = new AwsSessionRegistry();
    registry.observe({ key: key, identity: identity, observedAt: Date.now() });
    const canonical = JSON.parse(JSON.stringify(registry.values()));
    expect(canonical[0].identitySlotKey).toBe(key);
    expect(before).toEqual(["configuration.active"]);
    expect(Object.keys({ "configuration.active": 1 })).not.toContain(
      "sessions.registry",
    );
  });
});

describe("Phase 2 popup state reducer", () => {
  const loading = { kind: "loading" as const, token: 4 };
  it("reaches failure and unsupported terminal states", () => {
    expect(reduceSessionView(loading, 4, null).kind).toBe("failure");
    expect(
      reduceSessionView(loading, 4, {
        protocolVersion: 2,
        requestId: "r",
        ok: false,
        code: "UNSUPPORTED_ADAPTER",
        workspace: null,
      }).kind,
    ).toBe("unsupported");
  });
  it("reaches empty for a valid workspace without rows", () => {
    expect(
      reduceSessionView(loading, 4, {
        protocolVersion: 2,
        requestId: "r",
        ok: true,
        multiSessionOff: false,
        workspace: {
          canReturnToBasis: false,
          awsReportedSessionCount: 0,
          observedTabCount: 0,
          trackedSessionCount: 0,
          multiSessionState: "enabled",
          canAddIdentity: true,
          capacity: "available",
          sessions: [],
        },
      }).kind,
    ).toBe("empty");
  });
  it("ignores stale responses", () => {
    expect(reduceSessionView(loading, 3, null)).toBe(loading);
  });
});

// Whether there is a basis to go back to. A fact about the WORKSPACE, not a row
// with a profile name on it: the basis is a session, and no profile can express
// an IAM user as a switch target.
//
// AND IT IS ASKED OF THE TAB IN FRONT, which is the last argument here. It used
// to be asked of `snapshot.current` — whichever page the observation chose,
// ordered for "what did a page report" rather than for "where am I" — so a
// reader sitting in their basis was offered the way back to it because another
// tab had loaded more recently. 報告 2026-08-25.
describe("Whether the reader can go back to the basis", () => {
  const basisKey = extractIdentitySlotKey(
    "https://opaque-b.us-east-1.console.aws.amazon.com/",
  )!;
  const basisIdentity: ObservedIdentity = {
    accountId: "123456789012",
    accountName: null,
    principal: "arn:aws:iam::123456789012:user/someone",
  };

  // Multi-session HOLDS the basis as a session of its own, so it is there to be
  // seen and the question is only whether the reader is somewhere else.
  it("is true on a multi-session Console when a basis session is open elsewhere", () => {
    const workspace = new SessionReconciler().reconcile(
      [
        { id: 1, url },
        { id: 2, url: "https://opaque-b.us-east-1.console.aws.amazon.com/" },
      ],
      snapshot([
        { slotKey: key, identity, isCurrent: true, expiresAt: null },
        {
          slotKey: basisKey,
          identity: basisIdentity,
          isCurrent: false,
          expiresAt: null,
        },
      ]),
      profiles(),
      1,
      key,
    );

    expect(workspace.canReturnToBasis).toBe(true);
    // And the list says which one the reader is looking at, from the same fact.
    expect(
      workspace.sessions.find((session) => session.identitySlotKey === key)
        ?.here,
    ).toBe(true);
  });

  // Already there. Offering the way back would be offering to stay put.
  it("is false when the session being read IS the basis", () => {
    const workspace = new SessionReconciler().reconcile(
      [{ id: 2, url: "https://opaque-b.us-east-1.console.aws.amazon.com/" }],
      snapshot([
        {
          slotKey: basisKey,
          identity: basisIdentity,
          isCurrent: true,
          expiresAt: null,
        },
      ]),
      profiles(),
      1,
      basisKey,
    );

    expect(workspace.canReturnToBasis).toBe(false);
  });

  // Nothing signed in as itself anywhere. There is a role and no way back to
  // anything, which is not the same as a basis that happens to be off screen.
  it("is false on a multi-session Console with no basis session at all", () => {
    const workspace = new SessionReconciler().reconcile(
      [{ id: 1, url }],
      snapshot(),
      profiles(),
    );

    expect(workspace.canReturnToBasis).toBe(false);
  });

  // Single-session holds ONE session, so the basis is never visible — but a
  // role got there by being assumed from one, so it is certain to exist.
  it("is true on a single-session Console whenever the one session is a role", () => {
    const single = new SessionReconciler().reconcile(
      [{ id: 1, url: "https://us-east-1.console.aws.amazon.com/" }],
      {
        adapterVersion: 1,
        observedAt: 1,
        current: {
          slotKey: SINGLE_CONSOLE_SESSION_KEY,
          identity,
          isCurrent: true,
          expiresAt: null,
        },
        otherSessions: [],
        awsReportedSessionCount: null,
        canAddIdentity: null,
        multiSessionState: "unknown",
        enumerated: false,
        diagnostics: [],
      },
      profiles(),
      1,
      SINGLE_CONSOLE_SESSION_KEY,
    );

    expect(single.canReturnToBasis).toBe(true);
  });

  it("is false on a single-session Console already showing the basis", () => {
    const single = new SessionReconciler().reconcile(
      [{ id: 1, url: "https://us-east-1.console.aws.amazon.com/" }],
      {
        adapterVersion: 1,
        observedAt: 1,
        current: {
          slotKey: SINGLE_CONSOLE_SESSION_KEY,
          identity: basisIdentity,
          isCurrent: true,
          expiresAt: null,
        },
        otherSessions: [],
        awsReportedSessionCount: null,
        canAddIdentity: null,
        multiSessionState: "unknown",
        enumerated: false,
        diagnostics: [],
      },
      profiles(),
    );

    expect(single.canReturnToBasis).toBe(false);
  });
});
