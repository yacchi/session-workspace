import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import {
  coordinateSessionWorkspace,
  distributeLabels,
} from "../src/background/message-router";
import type { AwsSessionSnapshot } from "../src/domain/session";

const url = "https://opaque-a.us-east-1.console.aws.amazon.com/";
const key = "console.aws.amazon.com|opaque-a" as const;
const identity = {
  accountId: "123456789012",
  accountName: "Sanitized",
  principal: "role: ReadOnly",
};
const snapshot: AwsSessionSnapshot = {
  adapterVersion: 1,
  observedAt: 1,
  current: {
    slotKey: key,
    identity,
    isCurrent: true,
    expiresAt: null,
  },
  otherSessions: [],
  awsReportedSessionCount: 1,
  canAddIdentity: true,
  multiSessionState: "enabled",
  // What a CONTENT SCRIPT sends. A page may not claim to have seen every
  // session the browser holds, and the boundary refuses a snapshot that does.
  enumerated: false,
  diagnostics: [],
};
const service = {
  getActive: vi.fn<() => Promise<ActiveConfiguration | null>>(async () => null),
};

describe("Phase 2 worker coordination", () => {
  const query = vi.fn();
  const sendMessage = vi.fn();
  beforeEach(() => {
    query.mockReset();
    sendMessage.mockReset();
    service.getActive.mockClear();
    vi.stubGlobal("chrome", {
      tabs: { query, sendMessage },
      runtime: { id: "extension-id" },
    });
  });
  it("awaits and validates one direct observation before returning workspace", async () => {
    query.mockResolvedValue([{ id: 7, url, incognito: false }]);
    sendMessage.mockImplementation(async (_id, request) =>
      request.type === "CONSOLE_OBSERVATION_REQUEST"
        ? {
            protocolVersion: 1,
            requestId: request.requestId,
            ok: true,
            result: { kind: "supported", value: snapshot },
          }
        : {
            protocolVersion: 1,
            requestId: request.requestId,
            ok: true,
            appliedRevision: 1,
          },
    );
    const result = await coordinateSessionWorkspace(
      new SessionService(),
      service as never,
      true,
    );
    expect(result.availability).toBe("supported");
    expect(result.freshCurrent).toEqual({
      tabId: 7,
      identitySlotKey: key,
      identity,
      observedAt: 1,
    });
    expect(result.workspace.awsReportedSessionCount).toBe(1);
    expect(result.workspace.observedTabCount).toBe(1);
    expect(sendMessage.mock.calls[0][1].type).toBe(
      "CONSOLE_OBSERVATION_REQUEST",
    );
    expect(sendMessage.mock.calls[1][1].type).toBe("APPLY_SESSION_LABELS");
  });
  it("reconciles last-tab closure without deactivation or count loss", async () => {
    const sessions = new SessionService();
    sessions.observe(snapshot, [{ id: 7, url }], [], 1);
    query.mockResolvedValue([]);
    const result = await coordinateSessionWorkspace(
      sessions,
      service as never,
      false,
    );
    expect(result.workspace.observedTabCount).toBe(0);
    expect(result.workspace.awsReportedSessionCount).toBe(1);
    expect(result.workspace.sessions[0].tabCount).toBe(0);
  });
  it("reports temporary availability without overwriting AWS-owned state", async () => {
    const sessions = new SessionService();
    sessions.observe(snapshot, [{ id: 7, url }], [], 1);
    query.mockResolvedValue([{ id: 7, url, incognito: false }]);
    sendMessage.mockImplementation(async (_id, request) => ({
      protocolVersion: 1,
      requestId: request.requestId,
      ok: true,
      ...(request.type === "CONSOLE_OBSERVATION_REQUEST"
        ? { result: { kind: "temporarilyUnavailable" } }
        : { appliedRevision: 1 }),
    }));
    const before = sessions.getWorkspace()?.sessions.length;
    const result = await coordinateSessionWorkspace(
      sessions,
      service as never,
      true,
    );
    expect(result.availability).toBe("temporarilyUnavailable");
    expect(result.freshCurrent).toBeNull();
    expect(result.workspace.awsReportedSessionCount).toBe(1);
    expect(result.workspace.sessions.length).toBe(before);
  });
  it("clears labels after explicit incompatibility without overwriting AWS state", async () => {
    const reconciler = new SessionReconciler();
    const sessions = new SessionService(reconciler);
    service.getActive.mockResolvedValueOnce({
      schemaVersion: 1,
      rawIni: "",
      revision: 1,
      graph: {
        profilesByName: {
          read: {
            profileName: "read",
            accountRef: identity.accountId,
            roleName: identity.principal,
            displayName: null,
            accountName: null,
            sourceProfileName: null,
            sourceIdentityMatcher: null,
            identityCenter: false,
            identityCenterBase: null,
            roleSessionName: null,
            targetRoleName: null,
            region: null,
            color: null,
            image: null,
            arwSource: null,
            arwPriority: null,
            colorTag: null,
            priorityTag: null,
            tags: [],
            usable: true,
            diagnostics: [],
          },
        },
        entryProfileNames: ["read"],
        dependencyGraph: {
          nodeNames: ["read"],
          edges: [],
          chainsByProfile: {
            read: {
              profileName: "read",
              chain: ["read"],
              hopCount: 0,
              rootProfileName: "read",
              reachable: true,
              brokenLinkProfileName: null,
              brokenLinkReason: null,
              cyclic: false,
            },
          },
          descendantsByProfile: { read: [] },
          cyclicProfileNames: [],
        },
        diagnostics: [],
      },
      diagnostics: [],
    });
    query.mockResolvedValue([{ id: 7, url, incognito: false }]);
    sendMessage.mockImplementation(async (_id, request) => ({
      protocolVersion: 1,
      requestId: request.requestId,
      ok: true,
      ...(request.type === "CONSOLE_OBSERVATION_REQUEST"
        ? {
            result: { kind: "supported", value: snapshot },
          }
        : { appliedRevision: 1 }),
    }));

    const supported = await coordinateSessionWorkspace(
      sessions,
      service as never,
      true,
    );
    expect(supported.availability).toBe("supported");
    expect(sendMessage.mock.calls[1][1].payload.labels).toHaveLength(1);
    const before = sessions.getWorkspace();
    const generation = reconciler.records()[0].generation;
    const active = await service.getActive.mock.results[0].value;
    sendMessage.mockClear();
    service.getActive.mockResolvedValueOnce(active);
    sendMessage.mockImplementation(async (_id, request) => ({
      protocolVersion: 1,
      requestId: request.requestId,
      ok: true,
      ...(request.type === "CONSOLE_OBSERVATION_REQUEST"
        ? {
            result: {
              kind: "unsupported",
              code: "INCOMPATIBLE_STRUCTURE",
            },
          }
        : { appliedRevision: 1 }),
    }));

    const result = await coordinateSessionWorkspace(
      sessions,
      service as never,
      true,
    );

    expect(result.availability).toBe("unsupported");
    expect(result.freshCurrent).toBeNull();
    expect(result.workspace.awsReportedSessionCount).toBe(
      before?.awsReportedSessionCount,
    );
    expect(result.workspace.sessions).toEqual(before?.sessions);
    expect(reconciler.records()[0].generation).toBe(generation);
    const apply = sendMessage.mock.calls.find(
      ([, request]) => request.type === "APPLY_SESSION_LABELS",
    );
    expect(apply?.[1].payload.labels).toEqual([]);
  });
  it("sends the full minimal label projection to every compatible tab", async () => {
    sendMessage.mockImplementation(async (_id, request) => ({
      protocolVersion: 1,
      requestId: request.requestId,
      ok: true,
      appliedRevision: 3,
    }));
    const label = {
      identitySlotKey: key,
      profileName: "read",
      color: null,
      matchKind: "confirmed" as const,
      emphasis: "none" as const,
      configurationRevision: 3,
    };
    await distributeLabels(
      {
        canReturnToBasis: false,
        awsReportedSessionCount: 2,
        observedTabCount: 2,
        trackedSessionCount: 2,
        multiSessionState: "enabled",
        canAddIdentity: true,
        capacity: "available",
        sessions: [
          {
            identitySlotKey: key,
            label,
            accountId: null,
            principal: null,
            tabCount: 1,
            // Nothing was said about which tab is in front, so nothing is
            // claimed about where the reader is.
            here: false,
            presence: "listed",
          },
          {
            identitySlotKey: "console.aws.amazon.com|opaque-b",
            label: {
              ...label,
              identitySlotKey: "console.aws.amazon.com|opaque-b",
            },
            accountId: null,
            principal: null,
            tabCount: 1,
            // Nothing was said about which tab is in front, so nothing is
            // claimed about where the reader is.
            here: false,
            presence: "listed",
          },
        ],
      },
      3,
      [
        { id: 1, url },
        { id: 2, url: "https://opaque-b.eu-west-1.console.aws.amazon.com/" },
      ],
    );
    expect(sendMessage).toHaveBeenCalledTimes(2);
    for (const call of sendMessage.mock.calls)
      expect(call[1].payload.labels).toHaveLength(2);
    expect(JSON.stringify(sendMessage.mock.calls[0][1])).not.toMatch(
      /profilesByName|accountId|principal|tabIds/,
    );
  });
  it("sends labels to a frozen tab without waiting for it", async () => {
    sendMessage.mockImplementation(() => new Promise(() => undefined));

    await distributeLabels(
      {
        canReturnToBasis: false,
        awsReportedSessionCount: 0,
        observedTabCount: 1,
        trackedSessionCount: 0,
        multiSessionState: "enabled",
        canAddIdentity: true,
        capacity: "available",
        sessions: [],
      },
      3,
      [{ id: 1, url, frozen: true }],
    );

    expect(sendMessage).toHaveBeenCalledTimes(1);
  });
});

// A CONSOLE TAB THAT NEVER ANSWERS.
//
// Not one that is gone — that rejects — and not one that is slow. One whose
// content script is loaded and wedged: it does not answer and does not fail.
// Measured 2026-08-23 on a real browser, after a multi-session opt-in left one
// of sixteen Console tabs in that state. The observation loop is serial, so a
// single such tab meant the session workspace could never be built again:
// forever, silently, on a promise nobody would settle.
describe("A Console tab that answers neither yes nor no", () => {
  const query = vi.fn();
  const sendMessage = vi.fn();
  beforeEach(() => {
    query.mockReset();
    sendMessage.mockReset();
    service.getActive.mockClear();
    vi.stubGlobal("chrome", {
      tabs: { query, sendMessage },
      runtime: { id: "extension-id" },
    });
  });

  it("is given up on, so everything after it still runs", async () => {
    const silent = "https://opaque-z.us-east-1.console.aws.amazon.com/";
    query.mockResolvedValue([
      { id: 9, url: silent, incognito: false },
      { id: 7, url, incognito: false },
    ]);
    const asked: Array<[number, string]> = [];
    sendMessage.mockImplementation(async (id: number, request) => {
      asked.push([id, request.type]);
      // The wedged tab. Never settles — which is the whole point: a rejection
      // would already have been handled.
      if (id === 9) return new Promise(() => {});
      return request.type === "CONSOLE_OBSERVATION_REQUEST"
        ? {
            protocolVersion: 1,
            requestId: request.requestId,
            ok: true,
            result: { kind: "supported", value: snapshot },
          }
        : {
            protocolVersion: 1,
            requestId: request.requestId,
            ok: true,
            appliedRevision: 1,
          };
    });

    const result = await coordinateSessionWorkspace(
      new SessionService(new SessionReconciler()),
      service as never,
      true,
    );

    // The observation is lost for this round — only the freshest tab is asked,
    // and it was the silent one. What matters is that there IS a round: before
    // the deadline this call never returned, and neither did any after it.
    expect(result.availability).toBe("temporarilyUnavailable");
    // And the labels still reached the tab that answers, which is the part a
    // hang took down along with everything else.
    expect(asked).toContainEqual([7, "APPLY_SESSION_LABELS"]);
    // Real time, deliberately: the deadline is what this is about, and a fake
    // clock would pass whether or not one existed.
  }, 20_000);
});
