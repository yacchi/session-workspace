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
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import {
  differentiatorOf,
  extractIdentitySlotKey,
  type AwsSessionSnapshot,
  type ObservedIdentity,
} from "../src/domain/session";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";

// A REPLACE THAT AWS REFILLS INTO THE SLOT IT JUST SIGNED OUT.
//
// 実測 2026-10-31: a replace signed the session out, issued quietly, and AWS
// handed the same differentiator straight back. Only a browser AWS lists as
// full signs out before issuing now, so that is the browser here: the slot
// and four sessions of another account. The trace said
// `CONSOLE_SESSION_LANDED`, and the record was unnamed. The same day showed
// the other half: pressing the role the slot already held signed the live
// session out at all. Here the slot holds ReadOnly and the press is for Admin
// of the same account, so a replace is what was asked for; pressing Admin
// again enters the session instead. Everything below runs the real registry
// against a simulated AWS list, because a faked registry is exactly what let
// this pass before.

const rawIni = `[sso-base]
sso_account_id = 111111111111
target_role_name = AdministratorAccess

[org-alpha-admin]
aws_account_id = 222222222222
source_profile = sso-base

[org-alpha-readonly]
aws_account_id = 222222222222
role_name = ReadOnlyAccess
source_profile = sso-base
`;
const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni, "tolerant"));
  return {
    schemaVersion: 1,
    rawIni,
    revision: 7,
    graph,
    diagnostics: graph.diagnostics,
  };
};
const profiles = () => Object.values(active().graph.profilesByName);

const slotUrl =
  "https://222222222222-wrthxrc6.ap-northeast-1.console.aws.amazon.com/ec2/home";
const slot = extractIdentitySlotKey(slotUrl)!;
const admin: ObservedIdentity = {
  accountId: "222222222222",
  accountName: null,
  principal:
    "arn:aws:sts::222222222222:assumed-role/AdministratorAccess/reader",
};
const readOnly: ObservedIdentity = {
  accountId: "222222222222",
  accountName: null,
  principal: "arn:aws:sts::222222222222:assumed-role/ReadOnlyAccess/reader",
};
const principalRole = (identity: ObservedIdentity): string | undefined =>
  identity.principal?.split("/")[1];
// What fills the browser to AWS's ceiling beside the slot being replaced.
const elsewhere: ObservedIdentity = {
  accountId: "333333333333",
  accountName: null,
  principal: "arn:aws:sts::333333333333:assumed-role/ReadOnlyAccess/reader",
};
const fillers = [0, 1, 2, 3].map(
  (index) =>
    extractIdentitySlotKey(
      `https://333333333333-fill000${index}.ap-northeast-1.console.aws.amazon.com/`,
    )!,
);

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

class MemoryDiagnostics implements ProviderDiagnosticsSink {
  events: ProviderDiagnosticEvent[] = [];
  async append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
  }
  codes(): string[] {
    return this.events.map((event) => event.code);
  }
}

const harness = () => {
  // Every reading of the clock is a later moment, as it is in a browser:
  // the list read, the request and the confirmation are never simultaneous.
  let clock = 10_000;
  const now = () => (clock += 10);
  // What AWS holds, by slot. `null` is a slot signed out.
  const aws = new Map<
    typeof slot,
    { sessionId: string; identity: ObservedIdentity } | null
  >([
    [slot, { sessionId: "s-0", identity: readOnly }],
    ...fillers.map(
      (key, index) =>
        [key, { sessionId: `s-fill-${index}`, identity: elsewhere }] as const,
    ),
  ]);
  const signedOut: (typeof slot)[] = [];
  let minted = 0;
  const sessions = new SessionService();
  const diagnostics = new MemoryDiagnostics();
  const listNow = (): void => {
    const observedAt = now();
    const rows = [...aws].flatMap(([key, held]) =>
      held === null
        ? []
        : [
            {
              slotKey: key,
              identity: held.identity,
              isCurrent: false,
              expiresAt: observedAt + 3_600_000,
              sessionId: held.sessionId,
            },
          ],
    );
    const snapshot: AwsSessionSnapshot = {
      adapterVersion: 1,
      observedAt,
      current: null,
      otherSessions: rows,
      awsReportedSessionCount: rows.length,
      canAddIdentity: true,
      multiSessionState: "enabled",
      enumerated: true,
      diagnostics: [],
    };
    sessions.observe(snapshot, [{ id: 7, url: slotUrl }], profiles(), 7);
  };
  const browser: Partial<ElevationBrowser> = {
    resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
    canIssueConsoleSession: async () => true,
    tabsOfSlot: async () => [{ id: 7, url: slotUrl }],
    signOutSlot: async (key) => {
      signedOut.push(key);
      aws.set(key, null);
      return true;
    },
    // AWS hands the freed differentiator straight back.
    issueConsoleSession: async () => {
      aws.set(slot, { sessionId: `s-${++minted}`, identity: admin });
      return { ok: true, tabId: null, issuedAt: now(), expiresAt: null };
    },
    // As the router does it: the list decides, by identity.
    arriveAtConsoleSession: async (payload) => {
      const held = aws.get(slot);
      if (
        !held ||
        held.identity.accountId !== payload.accountRef ||
        principalRole(held.identity) !== payload.roleName
      )
        return null;
      return {
        ok: true,
        tabId: 7,
        arrivedAt: now(),
        openedTab: false,
        differentiator: differentiatorOf(slot) ?? undefined,
      };
    },
    observeSessions: async () => {
      listNow();
      return true;
    },
    carryTabs: async (tabs) => tabs.length,
  };
  let ids = 0;
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(),
      write: async () => undefined,
    }),
    sessions,
    new MemoryTransitions(),
    browser as ElevationBrowser,
    now,
    () => `switch-${++ids}`,
    undefined,
    diagnostics,
  );
  // The session the reader was in, seen by the list and named by nobody.
  listNow();
  return {
    sessions,
    coordinator,
    diagnostics,
    aws,
    signedOut,
    browser,
    listNow,
    record: () => sessions.records().find((r) => r.identitySlotKey === slot)!,
  };
};

describe("a replace that AWS refills into the slot it signed out", () => {
  it("names the session it issued, and the next list read keeps the name", async () => {
    const h = harness();

    expect(
      await h.coordinator.startDirect("org-alpha-admin", slot),
    ).toMatchObject({
      ok: true,
    });
    expect(h.diagnostics.codes()).toContain("CONSOLE_SESSION_LANDED");
    expect(h.record()).toMatchObject({
      sessionId: "s-1",
      matchedProfileName: "org-alpha-admin",
      matchConfidence: "confirmed",
      credentialOrigin: "issue",
    });

    // The same session, listed again a few seconds later.
    h.listNow();

    expect(h.record()).toMatchObject({
      status: "active",
      sessionId: "s-1",
      matchedProfileName: "org-alpha-admin",
      credentialOrigin: "issue",
    });
  });

  // One activation per replace. The second press is for the role the slot
  // now holds, so it is no replace at all: the session is entered, nothing is
  // signed out, and the generation stays where the first replace left it.
  it("names the replace, one generation, and a second press keeps it", async () => {
    const h = harness();
    const before = h.record().generation;

    await h.coordinator.startDirect("org-alpha-admin", slot);
    h.listNow();
    await h.coordinator.startDirect("org-alpha-admin", slot);
    h.listNow();

    expect(h.signedOut).toEqual([slot]);
    expect(h.record()).toMatchObject({
      sessionId: "s-1",
      generation: before + 1,
      matchedProfileName: "org-alpha-admin",
      credentialOrigin: "issue",
    });
  });

  // THE CONFIRMATION IS WHAT EARNS THE NAME, and a refill nobody confirmed
  // earns none. The reader signing the slot out and back in by hand puts a
  // different session there, and what this extension said about its own
  // session is not that one's.
  it("still lets go of the name when the reader refills the slot by hand", async () => {
    const h = harness();
    await h.coordinator.startDirect("org-alpha-admin", slot);
    h.listNow();

    h.aws.set(slot, { sessionId: "s-by-hand", identity: admin });
    h.listNow();

    expect(h.record()).toMatchObject({
      status: "active",
      sessionId: "s-by-hand",
      matchedProfileName: null,
      matchConfidence: "unknown",
      transitionId: null,
      credentialOrigin: "switch",
    });
  });

  // A LANDING THE REGISTRY REFUSED IS NOT REPORTED AS ONE. The trace said
  // LANDED while the record stayed unnamed, which is what hid this. Here the
  // slot became Admin behind the registry's back, the sign-out did not take,
  // the read that would have said so went unanswered, and nothing new is
  // listed, so the only candidate is the session that was there before the
  // request.
  it("does not report a landing the registry refused", async () => {
    const h = harness();
    h.aws.set(slot, { sessionId: "s-0", identity: admin });
    h.browser.arriveAtConsoleSession = async () => null;
    h.browser.signOutSlot = async () => true;
    let reads = 0;
    h.browser.observeSessions = async () => {
      // The look, then the sign-out's confirmation, which goes unanswered.
      if (++reads === 2) return false;
      h.listNow();
      return true;
    };
    h.browser.issueConsoleSession = async () => ({
      ok: true,
      tabId: null,
      issuedAt: 20_000,
      expiresAt: null,
    });

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.diagnostics.codes()).not.toContain("CONSOLE_SESSION_LANDED");
    expect(h.diagnostics.codes()).toContain("CONSOLE_SESSION_LANDING_REFUSED");
    expect(h.record()).toMatchObject({
      sessionId: "s-0",
      matchedProfileName: null,
    });
  });

  // PRESSING THE ROLE THE SLOT ALREADY HOLDS. 実測 2026-10-31: the record was
  // active and unnamed, and the press signed the live session out.
  const inAdmin = () => {
    const h = harness();
    h.aws.set(slot, { sessionId: "s-0", identity: admin });
    h.listNow();
    return h;
  };

  it("enters the session the slot already holds instead of replacing it", async () => {
    const h = inAdmin();
    expect(h.record()).toMatchObject({
      status: "active",
      matchedProfileName: null,
    });

    expect(
      await h.coordinator.startDirect("org-alpha-admin", slot),
    ).toMatchObject({ ok: true });

    expect(h.signedOut).toEqual([]);
    expect(h.diagnostics.codes()).not.toContain("SWITCH_ROLE_REPLACING");
    expect(h.diagnostics.codes()).not.toContain("CONSOLE_SESSION_ISSUED");
    expect(h.diagnostics.events).toContainEqual(
      expect.objectContaining({
        code: "SWITCH_ROLE_REPLACE_SKIPPED_SAME_ROLE",
        detail: "profile=org-alpha-admin slot=222222222222-wrthxrc6",
      }),
    );
    expect(h.diagnostics.codes()).toContain("CONSOLE_SESSION_ARRIVED");
    expect(h.aws.get(slot)?.sessionId).toBe("s-0");
  });

  // The record says expired, so it is no reason to skip the replace — but AWS
  // still lists the slot as the target role, and entering it is the answer.
  // Signing it out afterwards would close where the reader just arrived.
  it("still replaces a slot of the target role whose session has expired, without closing what AWS still holds", async () => {
    const h = inAdmin();
    h.sessions.markExpired(slot, 20_000);

    expect(
      await h.coordinator.startDirect("org-alpha-admin", slot),
    ).toMatchObject({ ok: true });

    expect(h.diagnostics.codes()).not.toContain(
      "SWITCH_ROLE_REPLACE_SKIPPED_SAME_ROLE",
    );
    expect(h.diagnostics.codes()).toContain("CONSOLE_SESSION_ARRIVED");
    expect(h.signedOut).toEqual([]);
    expect(h.aws.get(slot)?.sessionId).toBe("s-0");
  });
});
