import { describe, expect, it } from "vitest";

import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  type AwsSessionSnapshot,
} from "../src/domain/session";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";

// THIS EXTENSION REQUIRES MULTI-SESSION, AND SAYS SO INSTEAD OF SWITCHING.
//
// The single-session path is being folded (`spec/single-session-の畳み方.md`).
// Until then, and after, the product must not START work it has decided not to
// carry: a switch made on a single-session Console REPLACES the session the
// reader is in, which is the behaviour the fold exists to stop shipping.
//
// The gate fires on evidence, never on the absence of it. `sessions/v1/list`
// answers 404 both for a single-session browser AND for a browser that has
// never signed in — same status, same content type, same page (measured
// 2026-08-23). A first-time reader is always in the second state, so
// "no list" cannot mean "refuse": it means "nothing is known yet".
//
// `multiSessionState` already draws that line, because the 404 only becomes a
// snapshot when a Console page named the session it belongs to:
//
//   "disabled"  404, and a Console page said which session it is  -> refuse
//   "unknown"   nothing observed yet                              -> proceed
//   "enabled"   AWS answered with a list                          -> proceed

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/WorkingRole
`;

const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return { schemaVersion: 1, rawIni, revision: 4, graph, diagnostics: [] };
};

class MemoryTransitions implements PendingTransitionRepository {
  values = new Map<
    string,
    Parameters<PendingTransitionRepository["save"]>[0]
  >();
  async readAll() {
    return [...this.values.values()];
  }
  async save(value: Parameters<PendingTransitionRepository["save"]>[0]) {
    this.values.set(value.transitionId, structuredClone(value));
  }
  async remove(id: string) {
    this.values.delete(id);
  }
}

const SINGLE_TAB_ID = 11;
const singleSessionUrl = "https://console.aws.amazon.com/console/home";
const prismUrl =
  "https://slot-abcd.us-east-1.console.aws.amazon.com/console/home";

const snapshotOf = (
  state: AwsSessionSnapshot["multiSessionState"],
  url: string,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 1,
  current: {
    slotKey: extractIdentitySlotKey(url)!,
    identity: {
      accountId: "111111111111",
      accountName: null,
      principal: "arn:aws:iam::111111111111:role/MainRole",
    },
    isCurrent: true,
    expiresAt: null,
  },
  otherSessions: [],
  awsReportedSessionCount: 1,
  canAddIdentity: state === "enabled",
  multiSessionState: state,
  enumerated: true,
  diagnostics: [],
});

// Nothing here stubs the gate's own input: the coordinator reads the workspace
// the session service last built, so the test observes a Console exactly as the
// worker does and lets the service decide what that means.
const startWith = async (
  observed: AwsSessionSnapshot | null,
  reread?: (sessions: SessionService) => Promise<boolean>,
) => {
  const posted: number[] = [];
  const sessions = new SessionService();
  const browser: ElevationBrowser = {
    resolveConsoleTab: async () => ({ tabId: SINGLE_TAB_ID, opened: false }),
    submitConsoleSwitch: async (tabId) => {
      posted.push(tabId);
      return {
        ok: true as const,
        submittedAt: 1_700_000_000_000,
        tokenSource: "prism" as const,
        landedTabId: 21,
      };
    },
    ...(reread ? { observeSessions: () => reread(sessions) } : {}),
  };
  if (observed)
    sessions.observe(
      observed,
      [{ id: SINGLE_TAB_ID, url: prismUrl }],
      Object.values(active().graph.profilesByName),
      4,
    );
  const result = await new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(),
      write: async () => undefined,
    }),
    sessions,
    new MemoryTransitions(),
    browser,
  ).startDirect("working");
  return { result, posted };
};

describe("Starting a switch when the Console has no multi-session", () => {
  it("refuses, and asks nothing of AWS", async () => {
    const { result, posted } = await startWith(
      snapshotOf("disabled", singleSessionUrl),
      async () => false,
    );

    expect(result).toEqual({ ok: false, code: "MULTI_SESSION_DISABLED" });
    // The refusal has to come BEFORE the post. A switch that is refused after
    // AWS answered has already replaced the reader's session, which is the
    // whole thing being prevented.
    expect(posted).toEqual([]);
  });

  it("proceeds when nothing has been observed, because that is where everyone starts", async () => {
    const { result, posted } = await startWith(null);

    expect(result.ok).toBe(true);
    expect(posted).toEqual([SINGLE_TAB_ID]);
  });

  it("proceeds when AWS answered with a list", async () => {
    const { result, posted } = await startWith(snapshotOf("enabled", prismUrl));

    expect(result.ok).toBe(true);
    expect(posted).toEqual([SINGLE_TAB_ID]);
  });

  it("re-reads the session list before refusing, and proceeds when multi-session is now enabled", async () => {
    const { result, posted } = await startWith(
      snapshotOf("disabled", singleSessionUrl),
      async (sessions) => {
        sessions.observe(
          snapshotOf("enabled", prismUrl),
          [{ id: SINGLE_TAB_ID, url: prismUrl }],
          Object.values(active().graph.profilesByName),
          4,
        );
        return true;
      },
    );

    expect(result.ok).toBe(true);
    expect(posted).toEqual([SINGLE_TAB_ID]);
  });
});
