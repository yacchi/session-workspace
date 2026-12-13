import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  ElevationCoordinator,
  type ConsoleSessionIssueRequest,
  type ElevationBrowser,
  type ProjectEntryOpenRequest,
} from "../src/application/elevation-coordinator";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type { ProjectEntryLookup } from "../src/domain/project-entry";
import {
  extractIdentitySlotKey,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";
import {
  ELEVATION_PROTOCOL_VERSION,
  validateElevationResponse,
} from "../src/shared/messages";

const INI = `[profile project]
aws_account_id = 210987654321
role_name = AccountFullAccessRole
sws_source = projects

[profile inside]
source_profile = project
role_arn = arn:aws:iam::210987654321:role/WorkRole

[profile lone]
aws_account_id = 222222222222
role_name = LoneRole

[profile base]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sso_account_id = 111111111111
sso_role_name = BaseAccess

[profile target]
source_profile = base
role_arn = arn:aws:iam::222222222222:role/TargetRole
`;

const MATERIAL = {
  iamRoleArn: "arn:aws:iam::210987654321:role/managed/AccountFullAccessRole",
  idcInstanceArn: "arn:aws:sso:::instance/ssoins-example000000000",
};

const active = (rawIni: string): ActiveConfiguration => {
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
  rawIni: string = INI,
  count = 1,
): IdentitySlotKey => {
  const url = `https://${slot}.us-east-1.console.aws.amazon.com/`;
  const slotKey = extractIdentitySlotKey(url)!;
  const snapshot: AwsSessionSnapshot = {
    adapterVersion: 1,
    observedAt: 1,
    current: { slotKey, identity, isCurrent: true, expiresAt: null },
    otherSessions: [],
    awsReportedSessionCount: count,
    canAddIdentity: true,
    multiSessionState: "enabled",
    enumerated: true,
    diagnostics: [],
  };
  sessions.observe(
    snapshot,
    [{ id: 7, url }],
    Object.values(active(rawIni).graph.profilesByName),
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

interface Case {
  lookup?: ProjectEntryLookup | "omitted";
  open?: "answers" | "omitted" | "null";
  canIssue?: boolean;
  arrives?: boolean;
}

const harness = (sessions: SessionService, options: Case = {}) => {
  const order: string[] = [];
  const calls = {
    lookups: [] as { accountRef: string; roleName: string }[],
    opened: [] as ProjectEntryOpenRequest[],
    issued: [] as ConsoleSessionIssueRequest[],
    canIssueAsked: [] as string[],
    missingAsked: [] as string[],
  };
  const notes: { code: string; level: string; detail?: string }[] = [];
  const transitions = new MemoryTransitions();
  const lookup = options.lookup ?? { kind: "listed", material: MATERIAL };
  const open = options.open ?? "answers";
  const browser: ElevationBrowser = {
    ...(lookup === "omitted"
      ? {}
      : {
          lookUpProjectEntry: async (target: {
            accountRef: string;
            roleName: string;
          }) => {
            calls.lookups.push(target);
            order.push("lookup");
            return lookup;
          },
        }),
    ...(open === "omitted"
      ? {}
      : {
          openProjectEntry: async (payload: ProjectEntryOpenRequest) => {
            calls.opened.push(payload);
            order.push("open");
            return open === "null"
              ? null
              : {
                  ok: true as const,
                  tabId: 42,
                  issuedAt: 110,
                  expiresAt: 9_999,
                  route: "project" as const,
                  opener: "project-entry" as const,
                };
          },
        }),
    issueConsoleSession: async (payload) => {
      calls.issued.push(payload);
      return { ok: true, tabId: 42, issuedAt: 110, expiresAt: 9_999 };
    },
    canIssueConsoleSession: async (name) => {
      calls.canIssueAsked.push(name);
      return options.canIssue ?? false;
    },
    connectionMissing: async (name) => {
      calls.missingAsked.push(name);
      return true;
    },
    signOutSlot: async () => {
      order.push("sign-out");
      return true;
    },
    resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
    submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
    ...(options.arrives
      ? {
          arriveAtConsoleSession: async () => ({
            ok: true as const,
            tabId: 9,
            arrivedAt: 110,
            openedTab: false,
          }),
        }
      : {}),
  };
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(INI),
      write: async () => undefined,
    }),
    sessions,
    transitions,
    browser,
    () => 100,
    () => "fixed",
    undefined,
    {
      append: async ({ code, level, detail }) => {
        notes.push({ code, level, detail });
      },
    },
  );
  return { coordinator, calls, notes, order, transitions };
};

const fullSlot = (sessions: SessionService): IdentitySlotKey =>
  believedOpen(
    sessions,
    "other-role",
    identityOf("OtherRole"),
    "other",
    INI,
    5,
  );

describe("a project root opens through the sign-in entry", () => {
  it("opens the entry with the looked-up material and records the project route", async () => {
    const { coordinator, calls, notes } = harness(new SessionService());

    const result = await coordinator.startDirect("project");

    expect(calls.lookups).toEqual([
      { accountRef: "210987654321", roleName: "AccountFullAccessRole" },
    ]);
    expect(calls.opened).toHaveLength(1);
    expect(calls.opened[0]).toMatchObject({
      targetProfileName: "project",
      accountRef: "210987654321",
      roleName: "AccountFullAccessRole",
      sourceWindow: null,
      projectEntry: MATERIAL,
    });
    expect(calls.opened[0]).not.toHaveProperty("quietly");
    expect(calls.issued).toEqual([]);
    expect(result).toMatchObject({ ok: true, openedConsoleTab: true });
    expect(
      notes.find((note) => note.code === "CONSOLE_SESSION_ISSUED")?.detail,
    ).toBe("profile=project route=project tabId=42 via=project-entry");
    expect(notes.map((note) => note.code)).not.toContain("SWITCH_ROLE_POSTING");
  });

  it("refuses a role that is not listed as a project as TARGET_PROFILE_UNUSABLE", async () => {
    const { coordinator, calls, notes, transitions } = harness(
      new SessionService(),
      { lookup: { kind: "not-listed" } },
    );

    const result = await coordinator.startDirect("project");

    expect(result).toEqual({ ok: false, code: "TARGET_PROFILE_UNUSABLE" });
    expect(notes.slice(-2)).toEqual([
      {
        code: "PROJECT_ENTRY_NOT_LISTED",
        level: "info",
        detail: "profile=project",
      },
      {
        code: "SWITCH_ROLE_START_REFUSED",
        level: "error",
        detail: "code=TARGET_PROFILE_UNUSABLE profile=project",
      },
    ]);
    expect(transitions.values.size).toBe(0);
    expect(calls.opened).toEqual([]);
    expect(calls.issued).toEqual([]);
  });

  it("refuses an unanswered lookup as PROJECT_ENTRY_UNAVAILABLE, a code the popup accepts", async () => {
    const { coordinator, notes, transitions } = harness(new SessionService(), {
      lookup: { kind: "unavailable", status: "404" },
    });

    const result = await coordinator.startDirect("project");

    expect(result).toEqual({ ok: false, code: "PROJECT_ENTRY_UNAVAILABLE" });
    expect(notes.slice(-2)).toEqual([
      {
        code: "PROJECT_ENTRY_UNAVAILABLE",
        level: "error",
        detail: "profile=project status=404",
      },
      {
        code: "SWITCH_ROLE_START_REFUSED",
        level: "error",
        detail: "code=PROJECT_ENTRY_UNAVAILABLE profile=project",
      },
    ]);
    expect(transitions.values.size).toBe(0);
    expect(
      validateElevationResponse({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r1",
        ok: false,
        code: result.ok ? null : result.code,
        transition: null,
      }),
    ).not.toBeNull();
  });

  it("refuses a project root when the adapter cannot look up the entry", async () => {
    const { coordinator, calls, transitions } = harness(new SessionService(), {
      lookup: "omitted",
    });

    const result = await coordinator.startDirect("project");

    expect(result).toEqual({ ok: false, code: "TARGET_PROFILE_UNUSABLE" });
    expect(calls.issued).toEqual([]);
    expect(transitions.values.size).toBe(0);
  });

  it("does not look up a project root that is already open", async () => {
    const { coordinator, calls, notes } = harness(new SessionService(), {
      arrives: true,
    });

    const result = await coordinator.startDirect("project");

    expect(result.ok).toBe(true);
    expect(calls.lookups).toEqual([]);
    expect(calls.opened).toEqual([]);
    expect(notes.map((note) => note.code)).not.toContain("SWITCH_ROLE_POSTING");
  });

  it("replaces a slot by looking up, signing out, then opening, without asking for a connection", async () => {
    const sessions = new SessionService();
    const slot = fullSlot(sessions);
    const { coordinator, calls, order } = harness(sessions);

    const result = await coordinator.startDirect("project", slot);

    expect(order).toEqual(["lookup", "sign-out", "open"]);
    expect(calls.opened[0]?.replacing).toEqual({ intoTab: null });
    expect(calls.canIssueAsked).toEqual([]);
    expect(calls.missingAsked).toEqual([]);
    expect(result.ok).toBe(true);
  });

  it.each([
    [{ kind: "not-listed" } as const, "TARGET_PROFILE_UNUSABLE"],
    [
      { kind: "unavailable", status: "404" } as const,
      "PROJECT_ENTRY_UNAVAILABLE",
    ],
  ])(
    "keeps the replaced slot when the lookup refuses (%o)",
    async (lookup, code) => {
      const sessions = new SessionService();
      const slot = fullSlot(sessions);
      const { coordinator, notes, order } = harness(sessions, { lookup });

      const result = await coordinator.startDirect("project", slot);

      expect(order).toEqual(["lookup"]);
      expect(notes.map((note) => note.code)).not.toContain(
        "SWITCH_ROLE_REPLACING",
      );
      expect(result).toEqual({ ok: false, code });
    },
  );

  it.each(["omitted", "null"] as const)(
    "refuses as TARGET_PROFILE_UNUSABLE when the entry is not opened (%s)",
    async (open) => {
      const { coordinator, calls } = harness(new SessionService(), { open });

      const result = await coordinator.startDirect("project");

      expect(result).toEqual({ ok: false, code: "TARGET_PROFILE_UNUSABLE" });
      expect(calls.missingAsked).toEqual([]);
    },
  );

  it("reopens quietly with the material on reissue", async () => {
    const { coordinator, calls } = harness(new SessionService());

    const result = await coordinator.reissue("project");

    expect(calls.opened[0]).toMatchObject({
      quietly: true,
      projectEntry: MATERIAL,
    });
    expect(result).toEqual({ ok: true, expiresAt: 9_999 });
  });

  it("refuses a reissue whose lookup is unavailable without opening", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      lookup: { kind: "unavailable", status: "404" },
    });

    const result = await coordinator.reissue("project");

    expect(result).toEqual({ ok: false, code: "PROJECT_ENTRY_UNAVAILABLE" });
    expect(calls.opened).toEqual([]);
  });

  it("does not look up when asked whether a project root can be reissued", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      canIssue: true,
    });

    await coordinator.canReissue("project");

    expect(calls.lookups).toEqual([]);
  });

  it.each(["base", "target", "inside", "lone"])(
    "issues %s as before without a lookup",
    async (profile) => {
      const { coordinator, calls, notes } = harness(new SessionService());

      await coordinator.startDirect(profile);

      expect(calls.lookups).toEqual([]);
      expect(calls.opened).toEqual([]);
      expect(calls.issued.map((payload) => payload.targetProfileName)).toEqual([
        profile,
      ]);
      expect(notes.map((note) => note.code)).not.toContain(
        "SWITCH_ROLE_POSTING",
      );
    },
  );
});
