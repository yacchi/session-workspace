import { describe, expect, it, vi } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  ElevationCoordinator,
  SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
} from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import {
  SwitchRoleDomAdapter,
  type SwitchRoleDocument,
  type SwitchRoleElement,
} from "../src/content/signin/switch-role-dom-adapter";
import { startSwitchRoleContent } from "../src/content/signin/switch-role-content-script";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import {
  renderStateReport,
  type StateReport,
} from "../src/domain/state-report";
import { blankStoreSection } from "./session-snapshot-surfaces";
import { verifiedRegularWindow } from "../src/domain/browsing-realm";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import { awsAnswered } from "./landing-reads";

const rawIni = `[sso-base]
sso_account_id = 111111111111
target_role_name = AdministratorAccess

[org-alpha-admin]
aws_account_id = 222222222222
source_profile = sso-base
color = 112233
`;

// EVERYTHING THE REPORT HAS NOTHING TO SAY ABOUT. Only `acts` is under test
// here: what is being asked is whether the landing's two readings survive as
// far as the text somebody pastes.
const blankReport: StateReport = {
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

const alphaUrl =
  "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=AdministratorAccess";

const activeAt = (revision: number): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni, "tolerant"));
  return {
    schemaVersion: 1,
    rawIni,
    revision,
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

class MemoryDiagnostics implements ProviderDiagnosticsSink {
  events: ProviderDiagnosticEvent[] = [];
  async append(event: ProviderDiagnosticEvent): Promise<void> {
    this.events.push(event);
  }
  codes(): string[] {
    return this.events.map((event) => event.code);
  }
  find(code: string): ProviderDiagnosticEvent | undefined {
    return this.events.find((event) => event.code === code);
  }
}

const coordinatorWith = (
  sessions: SessionService,
  browser?: Partial<ConstructorParameters<typeof ElevationCoordinator>[3]>,
) => {
  const transitions = new MemoryTransitions();
  const diagnostics = new MemoryDiagnostics();
  const instance = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => activeAt(7),
      write: async () => undefined,
    }),
    sessions,
    transitions,
    {
      resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
      submitConsoleSwitch: async () => ({
        ok: true,
        submittedAt: 1000,
        tokenSource: "prism" as const,
      }),
      ...browser,
    },
    () => 1000,
    () => "switch-1",
    undefined,
    diagnostics,
  );
  return { coordinator: instance, transitions, diagnostics };
};

const coordinator = (
  browser?: Partial<ConstructorParameters<typeof ElevationCoordinator>[3]>,
) => coordinatorWith(new SessionService(), browser);

// A Console tab that could not be found, a message that may never have arrived,
// a page that would not give up its token: every one of these used to be (or
// could be) a silent null. The path is only debuggable if each step says it was
// reached and what it decided.
// MOVING BETWEEN ROLES OF ONE ACCOUNT.
//
// The reader agreed to give up the session they were in — that is what keeps
// the session count from growing, which is the whole request. A posted move
// closes it BEFORE the switch; an issued one closes it once AWS lists the new
// session. Everything about the order matters and none of it is visible from
// outside, so it is pinned here.
describe("Replacing the session the reader was in", () => {
  const slot = "console.aws.amazon.com|222222222222-old" as const;

  // The declared source, open. A move is posted from it and nowhere else — the
  // same-account fallback would cheerfully choose the slot about to be closed.
  const sourceSlot = "console.aws.amazon.com|111111111111-base" as const;
  const openSource = {
    records: () => [
      {
        identitySlotKey: sourceSlot,
        status: "active",
        matchConfidence: "confirmed",
        matchedProfileName: "sso-base",
        identity: {
          accountId: "111111111111",
          accountName: null,
          principal:
            "arn:aws:sts::111111111111:assumed-role/AdministratorAccess/who",
        },
        tabIds: [1],
      },
    ],
    visibleSlotKeys: () => new Set([sourceSlot]),
    latestSnapshot: () => null,
    // Nothing observed, which is what lets the multi-session gate stand aside.
    // These cases are about the ORDER of a move, not about which Console it is.
    getWorkspace: () => null,
  } as unknown as SessionService;

  const movingCoordinator = (
    extra?: Partial<ConstructorParameters<typeof ElevationCoordinator>[3]>,
  ) => {
    const order: string[] = [];
    const carried: {
      tabs: readonly { id: number; url: string }[];
      to: string;
    }[] = [];
    const h = coordinatorWith(openSource, {
      tabsOfSlot: async () => {
        order.push("read-tabs");
        return [
          {
            id: 7,
            url: "https://222222222222-old.ap-northeast-1.console.aws.amazon.com/ec2/home#Instances:",
          },
        ];
      },
      signOutSlot: async () => {
        order.push("sign-out");
        return true;
      },
      carryTabs: async (tabs, to) => {
        order.push("carry");
        carried.push({ tabs, to });
        return tabs.length;
      },
      submitConsoleSwitch: async () => {
        order.push("submit");
        return {
          ok: true,
          submittedAt: 1000,
          tokenSource: "prism" as const,
        };
      },
      ...extra,
    });
    return { ...h, order, carried };
  };

  // Read the tabs, THEN sign out, THEN switch. The read has to come first
  // because after the sign-out there is no slot left to ask about.
  it("reads the reader's tabs before closing the session they are on", async () => {
    const h = movingCoordinator();

    expect(
      await h.coordinator.startDirect("org-alpha-admin", slot),
    ).toMatchObject({ ok: true });

    expect(h.order).toEqual(["read-tabs", "sign-out", "submit"]);
  });

  // Not yet. AWS has not answered, so there is no slot to carry anybody to —
  // and carrying them to a guess is how a reader ends up on a dead hostname.
  it("does not carry the tabs until the switch has landed", async () => {
    const h = movingCoordinator();

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.carried).toEqual([]);
    expect(h.order).not.toContain("carry");
  });

  // The tabs ride on the transition, because the moment they can be carried is
  // the moment AWS's answer is observed — which is a different call, later.
  it("remembers the tabs on the transition so the confirmation can carry them", async () => {
    const h = movingCoordinator();

    await h.coordinator.startDirect("org-alpha-admin", slot);

    const [pending] = await h.transitions.readAll();
    expect(pending.carryTabs).toEqual([
      {
        id: 7,
        url: "https://222222222222-old.ap-northeast-1.console.aws.amazon.com/ec2/home#Instances:",
      },
    ]);
  });

  // NO DECLARED SOURCE ANYWHERE, which is not an edge case: an Identity Center
  // configuration writes `source_profile` at an assignment, and an assignment
  // never becomes a Console session. The only thing open is a session of the
  // target's own account — the very slot the move is about to close.
  const sameAccountOnly = {
    records: () => [
      {
        identitySlotKey: slot,
        status: "active",
        matchConfidence: "confirmed",
        matchedProfileName: "org-alpha-readonly",
        identity: {
          accountId: "222222222222",
          accountName: null,
          principal:
            "arn:aws:sts::222222222222:assumed-role/ReadOnlyAccess/who",
        },
        tabIds: [7],
      },
    ],
    visibleSlotKeys: () => new Set([slot]),
    latestSnapshot: () => null,
    getWorkspace: () => null,
  } as unknown as SessionService;

  // Issuing walks Identity Center and AssumeRole in credentials, so it posts
  // from no session at all — which is the thing this guard is about. Refusing
  // it made the move impossible for every profile of an Identity Center setup.
  //
  // Issued FIRST, and here nothing can show where it landed, so the old
  // session is kept: closing it unseen could leave every page on a slot nobody
  // holds.
  it("moves when the grant will be issued rather than posted", async () => {
    const order: string[] = [];
    const h = coordinatorWith(sameAccountOnly, {
      canIssueConsoleSession: async () => true,
      tabsOfSlot: async () => {
        order.push("read-tabs");
        return [];
      },
      signOutSlot: async () => {
        order.push("sign-out");
        return true;
      },
      issueConsoleSession: async () => {
        order.push("issue");
        return { ok: true, tabId: 9, issuedAt: 1000, expiresAt: null };
      },
    });

    expect(
      await h.coordinator.startDirect("org-alpha-admin", slot),
    ).toMatchObject({ ok: true });

    expect(order).toEqual(["read-tabs", "issue"]);
    expect(h.diagnostics.codes()).not.toContain(
      "SWITCH_ROLE_REPLACE_SOURCE_UNDECLARED",
    );
    expect(h.diagnostics.codes()).toContain("SWITCH_ROLE_REPLACE_KEPT");
  });

  // A MOVE HAS SOMEWHERE TO LAND ALREADY — the reader's own pages — so the
  // issue takes no tab. 実測 2026-08-25: a tab opened, took the focus, became
  // the role, and then the tab the reader was on reloaded into it as well.
  //
  // And the arrival is then ASKED FOR, because a quiet issue is reported by
  // nobody. Without that the reader is left on a slot AWS no longer holds.
  const landingHarness = (
    browser?: Record<string, unknown>,
    // How many sessions AWS says the browser holds.
    held: number | null = null,
  ) => {
    const landedSlot = "console.aws.amazon.com|222222222222-new" as const;
    const records: Record<string, unknown>[] = [
      {
        identitySlotKey: slot,
        status: "active",
        matchConfidence: "confirmed",
        matchedProfileName: "org-alpha-readonly",
        identity: {
          accountId: "222222222222",
          accountName: null,
          principal:
            "arn:aws:sts::222222222222:assumed-role/ReadOnlyAccess/who",
        },
        tabIds: [7],
      },
    ];
    const confirmed: { key: string; evidence: Record<string, unknown> }[] = [];
    const deactivated: string[] = [];
    // WHEN AWS LAST ANSWERED, moved by every reading. The before and the after
    // of a landing are two answers and not one clock: an occupancy is dated by
    // the read it came out of, so a fake that never moves this cannot tell the
    // two apart either.
    let answeredAt = 500;
    const sessions = {
      records: () => records,
      visibleSlotKeys: () => new Set([slot]),
      latestSnapshot: () => ({
        ...awsAnswered(answeredAt),
        awsReportedSessionCount: held,
      }),
      getWorkspace: () => null,
      confirmDeactivate: (key: string) => {
        deactivated.push(key);
        return null;
      },
      confirmTransition: (
        target: { identitySlotKey: string },
        evidence: Record<string, unknown>,
      ) => {
        confirmed.push({ key: target.identitySlotKey, evidence });
        return { kind: "attach", record: {} };
      },
    } as unknown as SessionService;
    const asked: { quietly?: boolean; replacing?: unknown }[] = [];
    const carried: { tabs: readonly { id: number }[]; to: string }[] = [];
    const h = coordinatorWith(sessions, {
      canIssueConsoleSession: async () => true,
      tabsOfSlot: async () => [
        {
          id: 7,
          url: "https://222222222222-old.ap-northeast-1.console.aws.amazon.com/ec2/home#Instances:",
        },
      ],
      signOutSlot: async () => true,
      carryTabs: async (tabs, to) => {
        carried.push({ tabs, to });
        return tabs.length;
      },
      issueConsoleSession: async (payload) => {
        asked.push(payload);
        return { ok: true, tabId: null, issuedAt: 1000, expiresAt: null };
      },
      // What AWS answers WHEN IT IS ASKED — which is now twice, once before the
      // request and once after. Asked before, it answers what was already
      // there; only the second answer holds the session this made, in a slot
      // that did not exist before.
      observeSessions: async () => {
        answeredAt += 100;
        if (
          asked.length > 0 &&
          !records.some((record) => record.identitySlotKey === landedSlot)
        )
          records.push({
            identitySlotKey: landedSlot,
            status: "active",
            matchConfidence: "unknown",
            matchedProfileName: null,
            activationEpoch: 1,
            incarnationAt: answeredAt,
            identity: {
              accountId: "222222222222",
              accountName: null,
              principal:
                "arn:aws:sts::222222222222:assumed-role/AdministratorAccess/who",
            },
            tabIds: [],
          });
        return true;
      },
      ...browser,
    });
    return {
      ...h,
      asked,
      carried,
      confirmed,
      deactivated,
      landedSlot,
      records,
    };
  };

  it("issues without a tab when the reader's pages are the arrival", async () => {
    const h = landingHarness();

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.asked).toMatchObject([{ quietly: true }]);
  });

  // THE PAGE THE PRESS CAME FROM goes with the login itself, and so is not
  // carried afterwards as well.
  it("opens the login in the reader's page, and carries only the others", async () => {
    const reader = {
      id: 7,
      url: "https://222222222222-old.ap-northeast-1.console.aws.amazon.com/ec2/home#Instances:",
    };
    const other = {
      id: 8,
      url: "https://222222222222-old.ap-northeast-1.console.aws.amazon.com/s3/home",
    };
    const h = landingHarness({
      tabsOfSlot: async () => [reader, other],
      activeTabIn: async () => reader,
    });

    await h.coordinator.startDirect(
      "org-alpha-admin",
      slot,
      verifiedRegularWindow({ verified: true, realm: "regular", windowId: 3 }),
    );

    expect(h.asked).toHaveLength(1);
    expect(h.asked[0]).toMatchObject({ replacing: { intoTab: 7 } });
    expect(h.asked[0].quietly).toBeUndefined();
    expect(h.carried).toMatchObject([
      { tabs: [{ id: 8 }], to: "222222222222-new" },
    ]);
  });

  // A page in front that is not the session's is not the reader's to move.
  it("does not take a page of another session along", async () => {
    const h = landingHarness({
      activeTabIn: async () => ({
        id: 99,
        url: "https://999999999999-far.us-east-1.console.aws.amazon.com/",
      }),
    });

    await h.coordinator.startDirect(
      "org-alpha-admin",
      slot,
      verifiedRegularWindow({ verified: true, realm: "regular", windowId: 3 }),
    );

    expect(h.asked).toMatchObject([{ quietly: true }]);
    expect(h.carried).toMatchObject([{ tabs: [{ id: 7 }] }]);
  });

  // ROOM FOR ONE MORE: the new session first, the old one only once AWS
  // lists the new one.
  it("signs the old session out only after the issue has landed", async () => {
    const order: string[] = [];
    const h = landingHarness({
      signOutSlot: async () => {
        order.push("sign-out");
        return true;
      },
      carryTabs: async () => {
        order.push("carry");
        return 1;
      },
      issueConsoleSession: async (payload: { quietly?: boolean }) => {
        order.push("issue");
        h.asked.push(payload);
        return { ok: true, tabId: null, issuedAt: 1000, expiresAt: null };
      },
    });

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(order).toEqual(["issue", "carry", "sign-out"]);
    expect(h.deactivated).toEqual([slot]);
  });

  // NO ROOM: AWS answers an issue at the ceiling with its session-limit page,
  // so the old session goes first.
  it("signs the old session out first when AWS lists the browser as full", async () => {
    const order: string[] = [];
    const h = landingHarness(
      {
        signOutSlot: async () => {
          order.push("sign-out");
          return true;
        },
        issueConsoleSession: async (payload: { quietly?: boolean }) => {
          order.push("issue");
          h.asked.push(payload);
          return { ok: true, tabId: null, issuedAt: 1000, expiresAt: null };
        },
      },
      5,
    );

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(order).toEqual(["sign-out", "issue"]);
    expect(h.diagnostics.find("SWITCH_ROLE_REPLACING")?.detail).toBe(
      "count=1 order=sign-out-first profile=org-alpha-admin",
    );
  });

  // Issued first, so a refusal destroyed nothing.
  it("keeps the old session when an issue made while there was room is refused", async () => {
    const order: string[] = [];
    const h = landingHarness({
      signOutSlot: async () => {
        order.push("sign-out");
        return true;
      },
      issueConsoleSession: async () => ({
        ok: false,
        code: "TARGET_IDENTITY_MISMATCH",
      }),
    });

    expect(
      await h.coordinator.startDirect("org-alpha-admin", slot),
    ).toMatchObject({ ok: false, code: "TARGET_IDENTITY_MISMATCH" });

    expect(order).toEqual([]);
    expect(h.carried).toEqual([]);
    expect(h.deactivated).toEqual([]);
  });

  it("asks AWS where the quiet issue landed, and carries the pages there", async () => {
    const h = landingHarness();

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.carried).toMatchObject([
      { tabs: [{ id: 7 }], to: "222222222222-new" },
    ]);
    expect(h.confirmed).toMatchObject([
      {
        key: h.landedSlot,
        evidence: {
          targetProfileName: "org-alpha-admin",
          credentialOrigin: "issue",
        },
      },
    ]);
  });

  // AWS REUSES A DIFFERENTIATOR. The move frees a slot and the session it is
  // granted comes back in that same slot — 実測 2026-08-25, freed and refilled
  // within seconds. A landing rule that only accepts a slot never seen before
  // therefore rules out the likeliest answer of all.
  //
  // Only a full browser frees the slot before asking, so this is that browser.
  it("takes the freed slot when AWS hands it straight back", async () => {
    let refilled = false;
    const h = landingHarness(
      {
        observeSessions: async () => {
          // Freed by the sign-out and handed straight back: the slot is empty
          // when this is asked before the request, and holds the granted session
          // when it is asked after.
          const [record] = h.records;
          if (!refilled && h.asked.length === 0) {
            record.status = "inactive";
            return true;
          }
          refilled = true;
          record.status = "active";
          record.activationEpoch = 1;
          record.incarnationAt = 900;
          record.identity = {
            accountId: "222222222222",
            accountName: null,
            principal:
              "arn:aws:sts::222222222222:assumed-role/AdministratorAccess/who",
          };
          return true;
        },
      },
      5,
    );

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.carried).toMatchObject([{ to: "222222222222-old" }]);
    expect(h.confirmed).toMatchObject([{ key: slot }]);
  });

  // Unreadable is not empty. The session was made either way, so the switch is
  // not unsaid — but the reader is told nothing was seen rather than having a
  // session of somebody else's claimed for them.
  //
  // The list has to have been readable BEFORE for it to have gone quiet at
  // all: a landing is the claim that a slot was empty first, and there is no
  // way to make that claim from an answer nobody got. So the case is the one
  // where AWS answers the first time and not the second.
  //
  // And the old session stays: nothing has shown the new one exists.
  it("claims nothing when the list cannot be read afterwards", async () => {
    let answers = 0;
    const signedOut: string[] = [];
    const h = landingHarness({
      observeSessions: async () => ++answers === 1,
      signOutSlot: async (key: string) => {
        signedOut.push(key);
        return true;
      },
    });

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.carried).toEqual([]);
    expect(h.confirmed).toEqual([]);
    expect(signedOut).toEqual([]);
    expect(h.diagnostics.codes()).toContain("CONSOLE_SESSION_LANDING_UNKNOWN");
    expect(h.diagnostics.codes()).toContain("SWITCH_ROLE_REPLACE_KEPT");
  });

  // AND NOTHING IS ISSUED QUIETLY WITHOUT ONE. Going quiet is what makes the
  // arrival unreportable, so a browser that cannot be told what AWS holds must
  // not take that trade: it issues with a tab, and the tab reports itself.
  it("issues with a tab when the list cannot be read beforehand", async () => {
    const h = landingHarness({ observeSessions: async () => false });

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.asked).toHaveLength(1);
    expect(h.asked[0].quietly).toBeUndefined();
    expect(h.asked[0]).toMatchObject({ replacing: { intoTab: null } });
  });

  // AND THE TWO READS IT WAS DERIVED FROM ARE IN THE PASTE.
  //
  // A landing is the claim that a slot was empty at one moment and held a
  // session at another. Named without the moments, the claim cannot be checked
  // against anything — which was the reader's position for as long as the
  // evidence was `absentBefore: true`. The act survives a reload, so the
  // report still carries it after the first thing anybody does.
  it("says which two reads the landing was derived from, where the reader can paste them", async () => {
    const h = landingHarness();

    await h.coordinator.startDirect("org-alpha-admin", slot);

    const act = h.diagnostics.find("CONSOLE_SESSION_LANDED")!;
    expect(act.detail).toMatch(/observedBefore=\d+/);
    expect(act.detail).toMatch(/observedAfter=\d+/);
    expect(
      renderStateReport({ ...blankReport, acts: [act] }, "included"),
    ).toContain(act.detail);
  });

  // No way to see a quiet arrival at all, so the tab is what reports it. The
  // extra tab is the cost of not being able to ask.
  it("issues with a tab when no arrival could be observed", async () => {
    const h = landingHarness({ observeSessions: undefined });

    await h.coordinator.startDirect("org-alpha-admin", slot);

    expect(h.asked).toHaveLength(1);
    expect(h.asked[0].quietly).toBeUndefined();
  });

  // And still refused when it would not be. Nothing else could grant the
  // target, so the switch would be posted from the slot just closed — which
  // nobody answers, leaving the reader on a slot that no longer exists.
  it("refuses the move when only the doomed slot could post it", async () => {
    const order: string[] = [];
    const h = coordinatorWith(sameAccountOnly, {
      canIssueConsoleSession: async () => false,
      signOutSlot: async () => {
        order.push("sign-out");
        return true;
      },
    });

    expect(
      await h.coordinator.startDirect("org-alpha-admin", slot),
    ).toMatchObject({ ok: false, code: "CONSOLE_SOURCE_SESSION_UNAVAILABLE" });

    expect(order).toEqual([]);
    expect(h.diagnostics.codes()).toContain(
      "SWITCH_ROLE_REPLACE_SOURCE_UNDECLARED",
    );
  });

  // An ordinary switch carries nothing and closes nothing. The move is the
  // exception and has to stay one.
  it("closes nothing and remembers nothing for an ordinary switch", async () => {
    const h = movingCoordinator();

    await h.coordinator.startDirect("org-alpha-admin");

    expect(h.order).toEqual(["submit"]);
    const [pending] = await h.transitions.readAll();
    expect(pending.carryTabs).toBeUndefined();
  });
});

describe("Every step of the Console switch leaves a trace", () => {
  it("records the tab the switch was posted from", async () => {
    const h = coordinator();

    expect(await h.coordinator.startDirect("org-alpha-admin")).toMatchObject({
      ok: true,
      openedConsoleTab: false,
    });

    expect(h.diagnostics.events).toEqual([
      {
        at: 1000,
        providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
        area: "switch",
        level: "info",
        // Which of the reader's own sessions this is about to act as, and why
        // that one. Written before the attempt, so a refusal still carries it.
        code: "SWITCH_ROLE_POSTING",
        detail: "profile=org-alpha-admin route=chain+1 via=none",
      },
      {
        at: 1000,
        providerId: SWITCH_ROLE_DIAGNOSTIC_PROVIDER_ID,
        area: "switch",
        level: "info",
        code: "CONSOLE_SWITCH_SUBMITTED",
        // Which way of reading the token answered, so the day AWS moves it the
        // record already says what had been working. The token itself is not
        // here, and never was: nothing outside the Console page ever sees it.
        detail: "profile=org-alpha-admin tabId=42 tokenSource=prism",
      },
    ]);
  });

  it("records a Console tab it had to open, so the new tab is never unexplained", async () => {
    const h = coordinator({
      resolveConsoleTab: async () => ({ tabId: 77, opened: true }),
    });

    expect(await h.coordinator.startDirect("org-alpha-admin")).toMatchObject({
      ok: true,
      openedConsoleTab: true,
    });

    expect(h.diagnostics.codes()).toEqual([
      "SWITCH_ROLE_POSTING",
      "CONSOLE_SWITCH_TAB_OPENED",
      "CONSOLE_SWITCH_SUBMITTED",
    ]);
    expect(h.diagnostics.find("CONSOLE_SWITCH_TAB_OPENED")).toMatchObject({
      level: "info",
      detail: "profile=org-alpha-admin tabId=77",
    });
    expect(h.diagnostics.find("CONSOLE_SWITCH_SUBMITTED")).toMatchObject({
      detail: "profile=org-alpha-admin tabId=77 tokenSource=prism",
    });
  });

  it("records a token the Console page would not give up, naming that one code", async () => {
    const h = coordinator({
      submitConsoleSwitch: async () => ({
        ok: false,
        code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
      }),
    });

    expect(await h.coordinator.startDirect("org-alpha-admin")).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_TOKEN_UNAVAILABLE",
    });

    expect(h.diagnostics.find("CONSOLE_SWITCH_NOT_SUBMITTED")).toMatchObject({
      level: "error",
      detail: "code=CONSOLE_SWITCH_TOKEN_UNAVAILABLE profile=org-alpha-admin",
    });
  });

  it("records what a sign-in page reported about a form it was asked to prepare", async () => {
    const h = coordinator();

    await h.coordinator.recordFormDiagnostic(42, {
      transitionId: "switch-1",
      code: "SWITCH_ROLE_CONTENT_REFUSED",
      failureCode: "SWITCH_ROLE_FORM_UNSUPPORTED",
      field: "account",
      formFound: false,
    });

    expect(h.diagnostics.events.at(-1)).toMatchObject({
      level: "error",
      code: "SWITCH_ROLE_CONTENT_REFUSED",
      detail:
        "code=SWITCH_ROLE_FORM_UNSUPPORTED field=account status=form-missing tabId=42",
    });
  });
});

// chrome.tabs.sendMessage to a tab with no content script REJECTS. Swallowed,
// it is indistinguishable from a form the adapter refused — and it is the one
// failure only the background can see.
// WHAT USED TO BE HERE: two cases about a message that never reached a Console
// page's content script, and one about an answer that came back in somebody
// else's protocol. Both were about the single-session switch, which was made BY
// the page — a multi-session switch is a request from the worker and has no
// content script to miss. Gone with the rest
// (`spec/single-session-の畳み方.md`); the refusal that replaced them is in
// `tests/console-switch-delivery.test.ts`.

class ElementFake implements SwitchRoleElement {
  id?: string;
  value?: string;
  checked?: boolean;
  textContent: string | null = "";
  clicks = 0;
  events: string[] = [];
  form: SwitchRoleElement | null = null;
  attrs = new Map<string, string>();

  constructor(input: Partial<ElementFake> = {}) {
    Object.assign(this, input);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  querySelector(): SwitchRoleElement | null {
    return null;
  }
  querySelectorAll(): ArrayLike<SwitchRoleElement> {
    return [];
  }
  closest(selector: string): SwitchRoleElement | null {
    return selector === "form" ? this.form : null;
  }
  click(): void {
    this.clicks++;
    this.checked = true;
  }
  dispatchEvent(event: Event): boolean {
    this.events.push(event.type);
    return true;
  }
}

// The AWS form as the author actually meets it: opened from the official link
// and rendered with EMPTY account and role boxes, waiting to be typed into.
const emptyForm = (
  fields: Record<string, SwitchRoleElement | null>,
  colors: SwitchRoleElement[] = [],
  inputs: SwitchRoleElement[] = [],
): SwitchRoleDocument => ({
  location: { href: alphaUrl } as Location,
  querySelector: (query) => fields[query] ?? null,
  querySelectorAll: (query) =>
    query === "input[name='color']" ? colors : query === "input" ? inputs : [],
});

describe("The form is filled, not merely inspected", () => {
  const preparation = {
    transitionId: "switch-1",
    sourceIdentitySlotKey: null,
    accountRef: "222222222222",
    roleName: "AdministratorAccess",
    displayName: "Alpha admin",
    color: "#112233",
  };

  it("fills account, role, display name and colour into an empty form", () => {
    const account = new ElementFake({ value: "" });
    const role = new ElementFake({ value: "" });
    const display = new ElementFake({ value: "" });
    const color = new ElementFake({ value: "#112233", checked: false });

    const result = new SwitchRoleDomAdapter(
      emptyForm(
        {
          "input[name='account']": account,
          "input[name='roleName']": role,
          "input[name='displayName']": display,
        },
        [color],
      ),
    ).prepare(preparation);

    expect(result).toEqual({
      kind: "prepared",
      sourceIdentitySlotKey: null,
      displayFilled: true,
      colorFilled: true,
    });
    expect(account.value).toBe("222222222222");
    expect(role.value).toBe("AdministratorAccess");
    expect(display.value).toBe("Alpha admin");
    expect(color.clicks).toBe(1);
    // Filled the way a person fills it, so a framework that listens for input
    // sees the value it would otherwise miss.
    expect(account.events).toEqual(["input", "change"]);
    expect(role.events).toEqual(["input", "change"]);
  });

  it("still refuses to overwrite a value the page already disagrees with", () => {
    const account = new ElementFake({ value: "999999999999" });
    const role = new ElementFake({ value: "" });

    expect(
      new SwitchRoleDomAdapter(
        emptyForm({
          "input[name='account']": account,
          "input[name='roleName']": role,
        }),
      ).prepare({ ...preparation, displayName: null, color: null }),
    ).toEqual({
      kind: "manual_fallback",
      code: "TARGET_FIELDS_MISMATCH",
      field: "account",
    });
    expect(account.value).toBe("999999999999");
    expect(role.value).toBe("");
  });

  it("names the lookup that failed rather than reporting an unexplained refusal", () => {
    const adapter = new SwitchRoleDomAdapter(
      emptyForm({ "input[name='roleName']": new ElementFake({ value: "" }) }),
    );

    expect(adapter.prepare({ ...preparation, color: null })).toEqual({
      kind: "manual_fallback",
      code: "SWITCH_ROLE_FORM_UNSUPPORTED",
      field: "account",
    });
  });

  it("finds renamed fields instead of failing on one brittle selector chain", () => {
    const account = new ElementFake({ value: "" });
    account.attrs.set("name", "account_id");
    const role = new ElementFake({ value: "" });
    role.attrs.set("name", "role_name");
    const display = new ElementFake({ value: "" });
    display.attrs.set("name", "display_name");
    // Neither a text field nor a candidate: it must not be filled with an
    // account number just because it sits in the same form.
    const radio = new ElementFake({ value: "" });
    radio.attrs.set("type", "radio");
    radio.attrs.set("name", "account-card");

    const result = new SwitchRoleDomAdapter(
      emptyForm({}, [], [account, role, display, radio]),
    ).prepare({ ...preparation, color: null });

    expect(result).toMatchObject({ kind: "prepared", displayFilled: true });
    expect(account.value).toBe("222222222222");
    expect(role.value).toBe("AdministratorAccess");
    expect(display.value).toBe("Alpha admin");
    expect(radio.value).toBe("");
  });

  it("reports the surrounding form separately, because a filled form still has to be watched", () => {
    const form = new ElementFake();
    const account = new ElementFake({ value: "", form });
    const role = new ElementFake({ value: "", form });
    const fields = {
      "input[name='account']": account,
      "input[name='roleName']": role,
    };

    expect(new SwitchRoleDomAdapter(emptyForm(fields)).formElement()).toBe(
      form,
    );
    expect(
      new SwitchRoleDomAdapter(
        emptyForm({
          "input[name='account']": new ElementFake({ value: "" }),
          "input[name='roleName']": new ElementFake({ value: "" }),
        }),
      ).formElement(),
    ).toBeNull();
  });
});

describe("The sign-in page reports its own outcome to the background", () => {
  const runContent = (
    fields: Record<string, SwitchRoleElement | null>,
  ): unknown[] => {
    const sent: unknown[] = [];
    const listeners: Array<
      (
        message: unknown,
        sender: chrome.runtime.MessageSender,
        sendResponse: (response?: unknown) => void,
      ) => boolean
    > = [];
    class Node {
      children: Node[] = [];
      dataset: Record<string, string> = {};
      className = "";
      id = "";
      textContent = "";
      attrs = new Map<string, string>();
      setAttribute(name: string, value: string): void {
        this.attrs.set(name, value);
      }
      prepend(child: Node): void {
        this.children.push(child);
      }
      append(child: Node): void {
        this.children.push(child);
      }
      appendChild(child: Node): Node {
        this.children.push(child);
        return child;
      }
      querySelector(): Node | null {
        return null;
      }
    }
    const document = {
      location: { href: alphaUrl },
      body: new Node(),
      documentElement: new Node(),
      head: new Node(),
      addEventListener: () => undefined,
      querySelector: (query: string) => fields[query] ?? null,
      querySelectorAll: () => [],
      createElement: () => new Node(),
    } as unknown as Document;
    vi.stubGlobal("HTMLElement", class {});
    vi.stubGlobal("chrome", {
      runtime: {
        id: "test-extension",
        onMessage: {
          addListener: (listener: (typeof listeners)[number]) =>
            listeners.push(listener),
        },
        sendMessage: (message: unknown) => {
          sent.push(message);
          return Promise.resolve(undefined);
        },
      },
    });
    startSwitchRoleContent(document);
    listeners[0]?.(
      {
        protocolVersion: 1,
        requestId: "prepare",
        type: "PREPARE_SWITCH_ROLE_FORM",
        payload: {
          transitionId: "switch-1",
          sourceProfileName: null,
          sourceIdentitySlotKey: null,
          sourceAccountRef: null,
          sourceRoleName: null,
          accountRef: "222222222222",
          roleName: "AdministratorAccess",
          displayName: null,
          color: null,
          locale: "en",
        },
      },
      {
        id: "test-extension",
        url: "chrome-extension://test-extension/service-worker.js",
      },
      () => undefined,
    );
    return sent;
  };

  it("names the missing field when it could not fill the form", async () => {
    const sent = runContent({});
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(sent).toEqual([
      expect.objectContaining({
        type: "SWITCH_ROLE_CONTENT_DIAGNOSTIC",
        payload: {
          transitionId: "switch-1",
          code: "SWITCH_ROLE_CONTENT_REFUSED",
          failureCode: "SWITCH_ROLE_FORM_UNSUPPORTED",
          field: "account",
          formFound: false,
        },
      }),
    ]);
  });

  it("reports the filled form and whether it sits inside a form element", async () => {
    const form = new ElementFake();
    const sent = runContent({
      "input[name='account']": new ElementFake({ value: "", form }),
      "input[name='roleName']": new ElementFake({ value: "", form }),
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(sent).toEqual([
      expect.objectContaining({
        payload: {
          transitionId: "switch-1",
          code: "SWITCH_ROLE_CONTENT_PREPARED",
          failureCode: null,
          field: null,
          formFound: true,
        },
      }),
    ]);
  });
});

// THE WAY IN IS THE READER'S, NOT THIS EXTENSION'S.
//
// Pressing a role while sitting in a session that could post the switch says
// "from here". Issuing enters the same role from Identity Center instead —
// another session name, another trust path, no relation to what they were in —
// and doing it silently is what this refuses.
//
// Issuing was tried first because it needs nothing from the browser. That is
// about when it CAN be used, and it had been read as a preference.
describe("Which way in a switch takes", () => {
  const slot = "console.aws.amazon.com|222222222222-open" as const;
  const openInAccount = {
    records: () => [
      {
        identitySlotKey: slot,
        status: "active",
        matchConfidence: "confirmed",
        matchedProfileName: "org-alpha-readonly",
        identity: {
          accountId: "222222222222",
          accountName: null,
          principal:
            "arn:aws:sts::222222222222:assumed-role/ReadOnlyAccess/who",
        },
        tabIds: [7],
      },
    ],
    visibleSlotKeys: () => new Set([slot]),
    latestSnapshot: () => null,
    getWorkspace: () => null,
  } as unknown as SessionService;

  it("posts from the session the reader is in rather than issuing", async () => {
    const order: string[] = [];
    const h = coordinatorWith(openInAccount, {
      canIssueConsoleSession: async () => true,
      issueConsoleSession: async () => {
        order.push("issue");
        return { ok: true, tabId: 9, issuedAt: 1000, expiresAt: null };
      },
      submitConsoleSwitch: async () => {
        order.push("submit");
        return { ok: true, submittedAt: 1000, tokenSource: "prism" as const };
      },
    });

    expect(await h.coordinator.startDirect("org-alpha-admin")).toMatchObject({
      ok: true,
    });

    expect(order).toEqual(["submit"]);
  });

  // And issuing is still the way in when there is no other. Nothing open
  // answers to this profile, so there is no route to honour.
  it("issues when no open session could post it", async () => {
    const order: string[] = [];
    const h = coordinatorWith(new SessionService(), {
      canIssueConsoleSession: async () => true,
      issueConsoleSession: async () => {
        order.push("issue");
        return { ok: true, tabId: 9, issuedAt: 1000, expiresAt: null };
      },
      submitConsoleSwitch: async () => {
        order.push("submit");
        return { ok: true, submittedAt: 1000, tokenSource: "prism" as const };
      },
    });

    await h.coordinator.startDirect("org-alpha-admin");

    expect(order).toEqual(["issue"]);
  });
});
