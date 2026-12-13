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
  type ObservedIdentity,
} from "../src/domain/session";
import {
  advancePendingTransition,
  createPendingTransition,
  validatePendingTransition,
} from "../src/domain/transition";
import {
  ChromeStoragePendingTransitionRepository,
  type PendingTransitionRepository,
} from "../src/infrastructure/transition-repository";
import { awsAnswered } from "./landing-reads";

const rawIni = `[profile base]
sso_start_url = https://example.awsapps.com/start
sso_region = us-east-1
sso_account_id = 111111111111
sso_role_name = BaseAccess

[profile target]
source_profile = base
role_arn = arn:aws:iam::222222222222:role/TargetRole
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

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: this.value[key] } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    this.value = {
      ...this.value,
      ...JSON.parse(JSON.stringify(value)),
    };
  }
}

const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;

const targetIdentity: ObservedIdentity = {
  accountId: "222222222222",
  accountName: null,
  principal: "arn:aws:sts::222222222222:assumed-role/TargetRole/reader",
};

const browserIssuing = (expiresAt?: number): ElevationBrowser => ({
  canIssueConsoleSession: async () => true,
  resolveConsoleTab: async () => ({ tabId: 42, opened: false }),
  submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
  issueConsoleSession: async () => ({
    ok: true,
    tabId: 42,
    issuedAt: 110,
    ...(expiresAt === undefined ? {} : { expiresAt }),
  }),
});

const coordinatorWith = (
  sessions: SessionService,
  transitions: PendingTransitionRepository,
  browser: ElevationBrowser,
  now: number,
  id: string,
): ElevationCoordinator =>
  new ElevationCoordinator(
    new ConfigurationService({
      read: async () => active(),
      write: async () => undefined,
    }),
    sessions,
    transitions,
    browser,
    () => now,
    () => id,
  );

const profiles = () => Object.values(active().graph.profilesByName);

const issueInput = {
  transitionId: "issued",
  configurationRevision: 1,
  sourceProfileName: null,
  targetProfileName: "target",
  accountRef: "222222222222",
  roleName: "TargetRole",
  sourceIdentitySlotKey: null,
  origin: "issue" as const,
  requestedAt: 10,
  ttlMs: 100_000,
};

const switchInput = {
  ...issueInput,
  origin: "switch" as const,
};

describe("An issued expiry outlives the worker", () => {
  it("is still on the record when a new worker confirms the session", async () => {
    const sessions = new SessionService();
    const transitions = new MemoryTransitions();
    sessions.observe(awsAnswered(90), [], profiles(), 4);

    const first = coordinatorWith(
      sessions,
      transitions,
      browserIssuing(3_600_000),
      100,
      "issued-1",
    );
    expect(await first.startDirect("target")).toMatchObject({ ok: true });
    const [stored] = await transitions.readAll();
    expect(stored?.issuedExpiresAt).toBe(3_600_000);

    sessions.observe(
      {
        ...awsAnswered(200),
        current: {
          slotKey: targetKey,
          identity: targetIdentity,
          isCurrent: true,
          expiresAt: null,
        },
        awsReportedSessionCount: 1,
      },
      [
        {
          id: 42,
          url: "https://target-slot.us-east-1.console.aws.amazon.com/",
        },
      ],
      profiles(),
      4,
    );

    const restarted = coordinatorWith(
      sessions,
      transitions,
      browserIssuing(),
      300,
      "issued-2",
    );
    expect(
      await restarted.confirmConsoleObservation({
        tabId: 42,
        identitySlotKey: targetKey,
        identity: targetIdentity,
        observedAt: 200,
      }),
    ).toMatchObject({ state: "confirmed" });

    const record = sessions
      .records()
      .find((candidate) => candidate.identitySlotKey === targetKey);
    expect(record?.expiresAt).toBe(3_600_000);
    expect(record?.expirationSource).toBe("issued");
  });

  it("reissue answers the issuer's expiry, or null when the issuer gave none", async () => {
    const withExpiry = new SessionService();
    withExpiry.observe(awsAnswered(90), [], profiles(), 4);
    const answered = coordinatorWith(
      withExpiry,
      new MemoryTransitions(),
      browserIssuing(3_600_000),
      100,
      "reissue-1",
    );
    expect(await answered.reissue("target")).toEqual({
      ok: true,
      expiresAt: 3_600_000,
    });

    const withoutExpiry = new SessionService();
    withoutExpiry.observe(awsAnswered(90), [], profiles(), 4);
    const silent = coordinatorWith(
      withoutExpiry,
      new MemoryTransitions(),
      browserIssuing(),
      100,
      "reissue-2",
    );
    expect(await silent.reissue("target")).toEqual({
      ok: true,
      expiresAt: null,
    });
  });

  it("an issued transition with its expiry round-trips through storage", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    let pending = createPendingTransition({
      ...issueInput,
      issuedExpiresAt: 3_600_000,
    });
    pending = advancePendingTransition(pending, "console_tab_selected", {
      consoleTabId: null,
    });
    pending = advancePendingTransition(pending, "switch_submitted");

    await expect(repository.save(pending, 20)).resolves.toBeUndefined();
    expect(await repository.readAll(21)).toEqual([pending]);
  });

  it("accepts an optional expiry only on an issue, and rejects anything else", () => {
    const issued = createPendingTransition(issueInput);
    const switched = createPendingTransition(switchInput);

    expect(
      validatePendingTransition({ ...issued, issuedExpiresAt: 3_600_000 }),
    ).toBe(true);
    expect(validatePendingTransition({ ...issued })).toBe(true);
    expect(validatePendingTransition({ ...switched, issuedExpiresAt: 5 })).toBe(
      false,
    );
    expect(validatePendingTransition({ ...issued, issuedExpiresAt: 1.5 })).toBe(
      false,
    );
    expect(
      validatePendingTransition({ ...issued, issuedExpiresAt: null }),
    ).toBe(false);
    expect(validatePendingTransition({ ...issued, issuedExpiresAt: "5" })).toBe(
      false,
    );
  });
});
