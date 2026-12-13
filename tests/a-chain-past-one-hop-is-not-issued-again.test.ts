import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";

const rawIni = `[profile base]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sso_account_id = 111111111111
sso_role_name = BaseAccess

[profile target]
source_profile = base
role_arn = arn:aws:iam::222222222222:role/TargetRole

[profile middle]
source_profile = base
aws_account_id = 222222222222
role_name = MiddleRole
role_arn = arn:aws:iam::222222222222:role/MiddleRole

[profile final]
source_profile = middle
role_arn = arn:aws:iam::222222222222:role/FinalRole
`;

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

const believedOpen = (
  sessions: SessionService,
  slot: string,
  identity: ObservedIdentity,
  profileName: string,
): IdentitySlotKey => {
  const url = `https://${slot}.us-east-1.console.aws.amazon.com/`;
  const slotKey = extractIdentitySlotKey(url)!;
  const snapshot: AwsSessionSnapshot = {
    adapterVersion: 1,
    observedAt: 1,
    current: { slotKey, identity, isCurrent: true, expiresAt: null },
    otherSessions: [],
    awsReportedSessionCount: 1,
    canAddIdentity: true,
    multiSessionState: "enabled",
    enumerated: true,
    diagnostics: [],
  };
  sessions.observe(
    snapshot,
    [{ id: 7, url }],
    Object.values(active().graph.profilesByName),
    4,
  );
  const record = sessions
    .records()
    .find((candidate) => candidate.identitySlotKey === slotKey)!;
  record.matchedProfileName = profileName;
  record.matchConfidence = "confirmed";
  return slotKey;
};

const identityOf = (role: string): ObservedIdentity => ({
  accountId: "222222222222",
  accountName: null,
  principal: `arn:aws:sts::222222222222:assumed-role/${role}/reader`,
});

const harness = (sessions: SessionService) => {
  const calls = {
    issued: 0,
    submitted: 0,
  };
  const transitions = new MemoryTransitions();
  const browser: ElevationBrowser = {
    canIssueConsoleSession: async () => true,
    resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
    submitConsoleSwitch: async () => {
      calls.submitted++;
      return { ok: true, submittedAt: 120 };
    },
    issueConsoleSession: async () => {
      calls.issued++;
      return { ok: true, tabId: 42, issuedAt: 110, expiresAt: 9_999 };
    },
  };
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(),
      write: async () => undefined,
    }),
    sessions,
    transitions,
    browser,
    () => 100,
    () => "true-chain",
  );
  return { coordinator, calls, transitions };
};

describe("a chain past one hop is not issued again", () => {
  it("declines reissue of a two-hop row with nothing open, without acting", async () => {
    const sessions = new SessionService();
    const { coordinator, calls, transitions } = harness(sessions);

    expect(await coordinator.reissue("final")).toEqual({
      ok: false,
      code: "TARGET_NOT_CONFIGURED",
    });
    expect(calls.issued).toBe(0);
    expect(calls.submitted).toBe(0);
    expect(transitions.values.size).toBe(0);
  });

  it("declines reissue of a two-hop row even when its declared source is open", async () => {
    const sessions = new SessionService();
    believedOpen(sessions, "middle-slot", identityOf("MiddleRole"), "middle");
    const { coordinator, calls, transitions } = harness(sessions);

    expect(await coordinator.reissue("final")).toEqual({
      ok: false,
      code: "TARGET_NOT_CONFIGURED",
    });
    expect(calls.issued).toBe(0);
    expect(calls.submitted).toBe(0);
    expect(transitions.values.size).toBe(0);
  });

  it("does not offer a resume for a two-hop row", async () => {
    const sessions = new SessionService();
    const { coordinator } = harness(sessions);

    expect(await coordinator.canReissue("final")).toBe(false);
  });

  it("does not offer a resume for a two-hop row whose source is open", async () => {
    const sessions = new SessionService();
    believedOpen(sessions, "middle-slot", identityOf("MiddleRole"), "middle");
    const { coordinator } = harness(sessions);

    expect(await coordinator.canReissue("final")).toBe(false);
  });

  it("still reissues a one-hop row from the assignment", async () => {
    const sessions = new SessionService();
    const { coordinator, calls } = harness(sessions);

    expect(await coordinator.reissue("target")).toEqual({
      ok: true,
      expiresAt: 9_999,
    });
    expect(calls.issued).toBe(1);
    expect(calls.submitted).toBe(0);
    expect(await coordinator.canReissue("target")).toBe(true);
  });
});
