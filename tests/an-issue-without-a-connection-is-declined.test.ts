import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  ElevationCoordinator,
  type ConsoleSessionIssueRequest,
  type ConsoleSessionIssueSpeculationRequest,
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

const IDC_INI = `[profile base]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sso_account_id = 111111111111
sso_role_name = BaseAccess

[profile target]
source_profile = base
role_arn = arn:aws:iam::222222222222:role/TargetRole

[profile placed]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sso_account_id = 333333333333
sso_role_name = PlacedAccess
region = ap-northeast-1
`;

const CHAIN_INI = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/path/WorkingRole
display_name = Working display
color = aabbcc
`;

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
  rawIni: string = IDC_INI,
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

interface HarnessOptions {
  issueAnswers: boolean;
  canIssue: boolean;
  missing?: boolean | "rejects";
  region?: string | null;
  rawIni?: string;
}

const harness = (
  sessions: SessionService,
  options: HarnessOptions = { issueAnswers: false, canIssue: false },
) => {
  const calls = {
    issued: [] as ConsoleSessionIssueRequest[],
    submitted: 0,
    signOuts: 0,
    missingAsked: [] as string[],
    canIssueAsked: [] as string[],
    regionAsked: [] as string[],
    speculated: [] as ConsoleSessionIssueSpeculationRequest[],
  };
  const missing = options.missing;
  const browser: ElevationBrowser = {
    canIssueConsoleSession: async (name) => {
      calls.canIssueAsked.push(name);
      return options.canIssue;
    },
    ...(missing === undefined
      ? {}
      : {
          connectionMissing: async (name: string) => {
            calls.missingAsked.push(name);
            if (missing === "rejects") {
              throw new Error("runtime gone");
            }
            return missing;
          },
        }),
    identityCenterRegion: async (name) => {
      calls.regionAsked.push(name);
      return options.region ?? null;
    },
    resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
    submitConsoleSwitch: async () => {
      calls.submitted++;
      return { ok: true, submittedAt: 120 };
    },
    issueConsoleSession: async (payload) => {
      if (!options.issueAnswers) return null;
      calls.issued.push(payload);
      return { ok: true, tabId: 42, issuedAt: 110, expiresAt: 9_999 };
    },
    speculateConsoleSessionIssue: (request) => {
      calls.speculated.push(request);
      return { abort() {} };
    },
    signOutSlot: async () => {
      calls.signOuts++;
      return true;
    },
  };
  const coordinator = new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(options.rawIni ?? IDC_INI),
      write: async () => undefined,
    }),
    sessions,
    new MemoryTransitions(),
    browser,
    () => 100,
    () => "disabled",
  );
  return { coordinator, calls };
};

describe("an issue without a connection is declined with SESSION_ISSUE_NO_CONNECTION", () => {
  it("names the missing connection for an assignment profile when the issue is declined", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: false,
      canIssue: true,
      missing: true,
    });

    expect(await coordinator.startDirect("base")).toEqual({
      ok: false,
      code: "SESSION_ISSUE_NO_CONNECTION",
    });
    expect(calls.missingAsked).toEqual(["base"]);
    expect(calls.submitted).toBe(0);
  });

  it("names the missing connection for a +1 profile", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: false,
      canIssue: false,
      missing: true,
    });

    expect(await coordinator.startDirect("target")).toEqual({
      ok: false,
      code: "SESSION_ISSUE_NO_CONNECTION",
    });
    expect(calls.submitted).toBe(0);
  });

  it("replace path: names the missing connection before signing the slot out", async () => {
    const sessions = new SessionService();
    const slot = believedOpen(
      sessions,
      "other-role",
      identityOf("OtherRole"),
      "other",
    );
    const { coordinator, calls } = harness(sessions, {
      issueAnswers: false,
      canIssue: false,
      missing: true,
    });

    expect(await coordinator.startDirect("target", slot)).toEqual({
      ok: false,
      code: "SESSION_ISSUE_NO_CONNECTION",
    });
    expect(calls.signOuts).toBe(0);
    expect(calls.submitted).toBe(0);
    expect(calls.issued).toEqual([]);
    expect(calls.canIssueAsked).toEqual(["target"]);
  });

  it("keeps SOURCE_IDENTITY_UNAVAILABLE when a connection is present", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: false,
      canIssue: false,
      missing: false,
    });

    expect(await coordinator.startDirect("target")).toEqual({
      ok: false,
      code: "SOURCE_IDENTITY_UNAVAILABLE",
    });
    expect(calls.missingAsked).toEqual(["target"]);
  });

  it("replace path: keeps SOURCE_IDENTITY_UNAVAILABLE when a connection is present", async () => {
    const sessions = new SessionService();
    const slot = believedOpen(
      sessions,
      "other-role",
      identityOf("OtherRole"),
      "other",
    );
    const { coordinator, calls } = harness(sessions, {
      issueAnswers: false,
      canIssue: false,
      missing: false,
    });

    expect(await coordinator.startDirect("target", slot)).toEqual({
      ok: false,
      code: "SOURCE_IDENTITY_UNAVAILABLE",
    });
    expect(calls.missingAsked).toEqual(["target"]);
    expect(calls.signOuts).toBe(0);
    expect(calls.submitted).toBe(0);
  });

  it("treats a rejecting connection check as no missing connection", async () => {
    const { coordinator } = harness(new SessionService(), {
      issueAnswers: false,
      canIssue: false,
      missing: "rejects",
    });

    await expect(coordinator.startDirect("target")).resolves.toEqual({
      ok: false,
      code: "SOURCE_IDENTITY_UNAVAILABLE",
    });
  });

  it("still posts an as-configured issue that answers null, without asking about the connection", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: false,
      canIssue: false,
      missing: true,
      rawIni: CHAIN_INI,
    });

    const result = await coordinator.startDirect("working");

    expect(calls.submitted).toBe(1);
    expect(result).not.toEqual({
      ok: false,
      code: "SESSION_ISSUE_NO_CONNECTION",
    });
    expect(calls.missingAsked).toEqual([]);
    expect(calls.regionAsked).toEqual([]);
  });

  it("awaits the Identity Center region of the pressed profile", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: true,
      canIssue: true,
      region: "eu-west-1",
    });

    await coordinator.startDirect("base");

    expect(calls.issued[0]?.region).toBe("eu-west-1");
    expect(calls.regionAsked).toEqual(["base"]);
  });

  it("uses the profile's own region without asking the Identity Center region", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: true,
      canIssue: true,
      region: "eu-west-1",
    });

    await coordinator.startDirect("placed");

    expect(calls.issued[0]?.region).toBe("ap-northeast-1");
    expect(calls.regionAsked).toEqual([]);
  });

  it("reissue uses the awaited Identity Center region of the pressed profile", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: true,
      canIssue: true,
      region: "eu-west-1",
    });

    await coordinator.reissue("base");

    expect(calls.issued[0]?.region).toBe("eu-west-1");
    expect(calls.regionAsked).toEqual(["base"]);
  });

  it("canReissue asks about the pressed profile", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: true,
      canIssue: true,
    });

    await coordinator.canReissue("target");

    expect(calls.canIssueAsked).toEqual(["target"]);
  });

  it("speculates the issue for the pressed profile", async () => {
    const { coordinator, calls } = harness(new SessionService(), {
      issueAnswers: true,
      canIssue: true,
    });

    await coordinator.startDirect("target");

    expect(calls.speculated[0]).toMatchObject({
      targetProfileName: "target",
      accountRef: "222222222222",
      shape: "assumed",
    });
  });
});
