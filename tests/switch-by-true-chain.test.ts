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

// Every way a chain can start at an Identity Center assignment, in one file:
// `target` is one hop from the assignment, `final` is two (through `middle`).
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

// A session the registry believes is open: the extension saw it on a page and
// nothing has said otherwise since. Whether AWS still holds it is exactly what
// this cannot know.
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

const harness = (
  sessions: SessionService,
  options: { canIssue: boolean } = { canIssue: true },
) => {
  const calls = {
    issued: 0,
    submitted: 0,
    postedFrom: [] as (IdentitySlotKey | null)[],
  };
  const browser: ElevationBrowser = {
    canIssueConsoleSession: async () => options.canIssue,
    resolveConsoleTab: async (_source, preferred) => {
      calls.postedFrom.push(preferred ?? null);
      return { tabId: 42, opened: false };
    },
    submitConsoleSwitch: async () => {
      calls.submitted++;
      return { ok: true, submittedAt: 120 };
    },
    // What the real adapter answers when issuing is off or Identity Center is
    // not connected: it declines, rather than being absent.
    issueConsoleSession: async () => {
      if (!options.canIssue) return null;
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
    new MemoryTransitions(),
    browser,
    () => 100,
    () => "true-chain",
  );
  return { coordinator, calls };
};

describe("one hop from an assignment is issued, never posted", () => {
  // The defect itself: the only record was the target's OWN session, believed
  // open and no longer held by AWS. It shares the account, so the same-account
  // fallback chose it, the POST was refused, and issuing was never tried.
  it("issues even when a stale record of the target itself is in the account", async () => {
    const sessions = new SessionService();
    believedOpen(sessions, "stale-self", identityOf("TargetRole"), "target");
    const { coordinator, calls } = harness(sessions);

    expect(await coordinator.startDirect("target")).toMatchObject({
      ok: true,
    });
    expect(calls.issued).toBe(1);
    expect(calls.submitted).toBe(0);
  });

  it("issues rather than posting from another role of the same account", async () => {
    const sessions = new SessionService();
    believedOpen(sessions, "other-role", identityOf("OtherRole"), "other");
    const { coordinator, calls } = harness(sessions);

    expect(await coordinator.startDirect("target")).toMatchObject({
      ok: true,
    });
    expect(calls.issued).toBe(1);
    expect(calls.submitted).toBe(0);
  });

  it("refuses when issuing is unavailable, and does not post instead", async () => {
    const sessions = new SessionService();
    believedOpen(sessions, "other-role", identityOf("OtherRole"), "other");
    const { coordinator, calls } = harness(sessions, { canIssue: false });

    expect(await coordinator.startDirect("target")).toEqual({
      ok: false,
      code: "SOURCE_IDENTITY_UNAVAILABLE",
    });
    expect(calls.submitted).toBe(0);
  });
});

describe("two hops from an assignment are posted from the declared source only", () => {
  it("posts from the declared source's slot and never issues", async () => {
    const sessions = new SessionService();
    const middle = believedOpen(
      sessions,
      "middle-slot",
      identityOf("MiddleRole"),
      "middle",
    );
    const { coordinator, calls } = harness(sessions);

    expect(await coordinator.startDirect("final")).toMatchObject({ ok: true });
    expect(calls.submitted).toBe(1);
    expect(calls.postedFrom).toEqual([middle]);
    expect(calls.issued).toBe(0);
  });

  // Issuing would skip the middle role; another session of the account is not
  // on the chain. Neither is a way in.
  it("refuses when the declared source is not open, whatever else is", async () => {
    const sessions = new SessionService();
    believedOpen(sessions, "other-role", identityOf("OtherRole"), "other");
    const { coordinator, calls } = harness(sessions);

    expect(await coordinator.startDirect("final")).toEqual({
      ok: false,
      code: "CONSOLE_SOURCE_SESSION_UNAVAILABLE",
    });
    expect(calls.issued).toBe(0);
    expect(calls.submitted).toBe(0);
  });
});
