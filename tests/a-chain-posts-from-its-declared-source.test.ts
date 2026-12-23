import { describe, expect, it } from "vitest";

import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  ElevationCoordinator,
  type ElevationBrowser,
} from "../src/application/elevation-coordinator";
import {
  declaredSourceMatcherOf,
  evaluateDirectSwitch,
  namedByUnconfirmedLandings,
} from "../src/application/elevation-service";
import { SessionService } from "../src/application/session-service";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import type {
  ProviderDiagnosticEvent,
  ProviderDiagnosticsSink,
} from "../src/domain/provider-diagnostics";
import {
  extractIdentitySlotKey,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
} from "../src/domain/session";
import {
  advancePendingTransition,
  createPendingTransition,
} from "../src/domain/transition";
import type { PendingTransitionRepository } from "../src/infrastructure/transition-repository";

const rawIni = `[profile root]
aws_account_id = 111111111111
role_name = RootRole

[profile hop-one]
source_profile = root
aws_account_id = 222222222222
role_name = HopOneRole
target_role_name = HopTwoRole

[profile hop-two]
source_profile = hop-one
role_arn = arn:aws:iam::333333333333:role/HopTwoRole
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

const baseRecord: AwsSessionRecord = {
  identitySlotKey: "console.aws.amazon.com|000000000000-base",
  originalProvenance: "unknown",
  generation: 1,
  activationEpoch: 1,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: {
    accountId: "000000000000",
    accountName: null,
    principal: "arn:aws:iam::000000000000:role/Base",
  },
  matchedProfileName: null,
  matchConfidence: "unknown",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "switch",
  transitionId: null,
  tabIds: [1],
  arrivalOrdinal: 1,
  firstObservedAt: 1,
  lastObservedAt: 1,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: null,
  expiresAt: null,
  expirationSource: "unknown",
  status: "active",
};

const reader: AwsSessionRecord = {
  ...baseRecord,
  identitySlotKey: "console.aws.amazon.com|444444444444-reader",
  identity: {
    accountId: "444444444444",
    accountName: null,
    principal: "arn:aws:sts::444444444444:assumed-role/OtherRole/reader",
  },
};

const rootOpen: AwsSessionRecord = {
  ...baseRecord,
  identitySlotKey: "console.aws.amazon.com|111111111111-root",
  identity: {
    accountId: "111111111111",
    accountName: null,
    principal: "arn:aws:sts::111111111111:assumed-role/RootRole/reader",
  },
};

const hopOneOpen: AwsSessionRecord = {
  ...baseRecord,
  identitySlotKey: "console.aws.amazon.com|222222222222-hopone",
  identity: {
    accountId: "222222222222",
    accountName: null,
    principal: "arn:aws:sts::222222222222:assumed-role/HopOneRole/reader",
  },
};

const sibling: AwsSessionRecord = {
  ...baseRecord,
  identitySlotKey: "console.aws.amazon.com|222222222222-sibling",
  identity: {
    accountId: "222222222222",
    accountName: null,
    principal: "arn:aws:sts::222222222222:assumed-role/ReadOnly/reader",
  },
};

const openSet = (...records: AwsSessionRecord[]) =>
  new Set(records.map((record) => record.identitySlotKey));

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
}

describe("declaredSourceMatcherOf", () => {
  it("gives a mid-chain profile its declared source's identity, not its own", () => {
    const { profilesByName } = active().graph;

    expect(declaredSourceMatcherOf(profilesByName, "hop-one")).toEqual({
      accountRef: "111111111111",
      roleName: "RootRole",
    });
  });

  it("gives a leaf profile its declared source's identity", () => {
    const { profilesByName } = active().graph;

    expect(declaredSourceMatcherOf(profilesByName, "hop-two")).toEqual({
      accountRef: "222222222222",
      roleName: "HopOneRole",
    });
  });

  it("gives a profile without a source its own identity", () => {
    const { profilesByName } = active().graph;

    expect(declaredSourceMatcherOf(profilesByName, "root")).toEqual({
      accountRef: "111111111111",
      roleName: "RootRole",
    });
  });

  it("gives nothing for a profile that is not configured", () => {
    const { profilesByName } = active().graph;

    expect(declaredSourceMatcherOf(profilesByName, "missing")).toBeNull();
  });
});

describe("a chain-declared source posts from its declared source's slot", () => {
  it("posts a mid-chain profile from its declared source when that session is open", () => {
    const graph = active();

    expect(
      evaluateDirectSwitch(
        graph,
        "hop-one",
        [reader, rootOpen],
        openSet(reader, rootOpen),
        true,
      ),
    ).toMatchObject({
      sourceChoice: "declared-source",
      preferredSourceSlotKey: rootOpen.identitySlotKey,
      canContinue: true,
      route: { entry: "chain", hops: 1 },
    });
  });

  it("does not post a mid-chain profile when only an unrelated session is open", () => {
    const graph = active();

    expect(
      evaluateDirectSwitch(graph, "hop-one", [reader], openSet(reader), true),
    ).toMatchObject({
      sourceChoice: "none",
      preferredSourceSlotKey: null,
    });
  });

  it("falls back to a session in the same account when the declared source is not open", () => {
    const graph = active();

    expect(
      evaluateDirectSwitch(
        graph,
        "hop-one",
        [reader, sibling],
        openSet(reader, sibling),
        true,
      ),
    ).toMatchObject({
      sourceChoice: "same-account",
      preferredSourceSlotKey: sibling.identitySlotKey,
    });
  });

  it("prefers the declared source over a session in the same account", () => {
    const graph = active();

    expect(
      evaluateDirectSwitch(
        graph,
        "hop-one",
        [rootOpen, sibling],
        openSet(rootOpen, sibling),
        true,
      ),
    ).toMatchObject({
      sourceChoice: "declared-source",
      preferredSourceSlotKey: rootOpen.identitySlotKey,
    });
  });

  it("rejects the declared source's account when that session is confirmed as another profile", () => {
    const graph = active();
    const confirmedOther: AwsSessionRecord = {
      ...rootOpen,
      matchConfidence: "confirmed",
      matchedProfileName: "hop-two",
    };

    expect(
      evaluateDirectSwitch(
        graph,
        "hop-one",
        [reader, confirmedOther],
        openSet(reader, confirmedOther),
        true,
      ),
    ).toMatchObject({
      sourceChoice: "none",
      preferredSourceSlotKey: null,
    });
  });

  it("posts a leaf profile from its own source, never from the chain root", () => {
    const graph = active();

    expect(
      evaluateDirectSwitch(
        graph,
        "hop-two",
        [reader, rootOpen, hopOneOpen],
        openSet(reader, rootOpen, hopOneOpen),
        true,
      ),
    ).toMatchObject({
      sourceChoice: "declared-source",
      preferredSourceSlotKey: hopOneOpen.identitySlotKey,
    });
  });
});

const harness = (
  sessions: SessionService,
  observeSessions?: () => Promise<boolean>,
) => {
  const calls = {
    resolved: [] as Array<{
      source: string | null;
      preferred: string | null;
    }>,
  };
  const transitions = new MemoryTransitions();
  const diagnostics = new MemoryDiagnostics();
  const browser: ElevationBrowser = {
    resolveConsoleTab: async (source, preferred) => {
      calls.resolved.push({
        source: source ?? null,
        preferred: preferred ?? null,
      });
      return { tabId: 42, opened: false };
    },
    submitConsoleSwitch: async () => ({ ok: true, submittedAt: 120 }),
    ...(observeSessions ? { observeSessions } : {}),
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
    () => "id",
    undefined,
    diagnostics,
  );
  return { coordinator, calls, diagnostics };
};

const observeOpen = (
  sessions: SessionService,
  current: { url: string; identity: AwsSessionRecord["identity"] },
  others: Array<{ url: string; identity: AwsSessionRecord["identity"] }>,
  tabs: Array<{ id: number; url: string }>,
) => {
  const toRow = (row: {
    url: string;
    identity: AwsSessionRecord["identity"];
  }) => ({
    slotKey: extractIdentitySlotKey(row.url)!,
    identity: row.identity,
    expiresAt: null,
  });
  const snapshot: AwsSessionSnapshot = {
    adapterVersion: 1,
    observedAt: 1,
    current: { ...toRow(current), isCurrent: true },
    otherSessions: others.map((row) => ({ ...toRow(row), isCurrent: false })),
    awsReportedSessionCount: 1 + others.length,
    canAddIdentity: true,
    multiSessionState: "enabled",
    enumerated: true,
    diagnostics: [],
  };
  sessions.observe(
    snapshot,
    tabs,
    Object.values(active().graph.profilesByName),
    4,
  );
};

const readerUrl = "https://reader-slot.us-east-1.console.aws.amazon.com/";
const rootUrl = "https://root-slot.us-east-1.console.aws.amazon.com/";

const postingDetails = (diagnostics: MemoryDiagnostics) =>
  diagnostics.events
    .filter((event) => event.code === "SWITCH_ROLE_POSTING")
    .map((event) => event.detail);

describe("a chain-declared source posting, end to end", () => {
  it("posts hop-one from the open root session and says so", async () => {
    const sessions = new SessionService();
    observeOpen(
      sessions,
      { url: readerUrl, identity: reader.identity },
      [{ url: rootUrl, identity: rootOpen.identity }],
      [
        { id: 7, url: readerUrl },
        { id: 8, url: rootUrl },
      ],
    );
    const { coordinator, calls, diagnostics } = harness(sessions);

    await coordinator.startDirect("hop-one");

    expect(postingDetails(diagnostics)).toEqual([
      "profile=hop-one route=chain+1 via=declared-source",
    ]);
    expect(calls.resolved).toEqual([
      {
        source: null,
        preferred: extractIdentitySlotKey(rootUrl),
      },
    ]);
  });

  it("posts hop-one with no preferred source when only the reader session is open", async () => {
    const sessions = new SessionService();
    observeOpen(
      sessions,
      { url: readerUrl, identity: reader.identity },
      [],
      [{ id: 7, url: readerUrl }],
    );
    const { coordinator, calls, diagnostics } = harness(sessions);

    await coordinator.startDirect("hop-one");

    expect(postingDetails(diagnostics)).toEqual([
      "profile=hop-one route=chain+1 via=none",
    ]);
    expect(calls.resolved).toEqual([{ source: null, preferred: null }]);
  });

  it("looks at the session list again before posting from anything but the declared source", async () => {
    const sessions = new SessionService();
    observeOpen(
      sessions,
      { url: readerUrl, identity: reader.identity },
      [],
      [{ id: 7, url: readerUrl }],
    );
    const { coordinator, calls, diagnostics } = harness(sessions, async () => {
      observeOpen(
        sessions,
        { url: readerUrl, identity: reader.identity },
        [{ url: rootUrl, identity: rootOpen.identity }],
        [
          { id: 7, url: readerUrl },
          { id: 8, url: rootUrl },
        ],
      );
      return true;
    });

    await coordinator.startDirect("hop-one");

    expect(postingDetails(diagnostics)).toEqual([
      "profile=hop-one route=chain+1 via=declared-source",
    ]);
    expect(calls.resolved).toEqual([
      { source: null, preferred: extractIdentitySlotKey(rootUrl) },
    ]);
  });
});

describe("switching on before the last landing is confirmed", () => {
  const named: AwsSessionRecord = {
    ...hopOneOpen,
    matchedProfileName: "another-way-to-hop-one",
    matchConfidence: "confirmed",
    confirmedAssumedAt: 50,
  };

  const landingOnHopOne = (live: readonly AwsSessionRecord[]) => {
    const created = createPendingTransition({
      transitionId: "landing",
      configurationRevision: 4,
      sourceProfileName: null,
      targetProfileName: "hop-one",
      sourceIdentitySlotKey: null,
      origin: "switch",
      accountRef: "222222222222",
      roleName: "HopOneRole",
      requestedAt: 90,
      occupancyBefore: { observedAt: 90, live },
    });
    return advancePendingTransition(
      advancePendingTransition(created, "console_tab_selected", {
        consoleTabId: 42,
      }),
      "switch_submitted",
    );
  };

  const choiceFrom = (
    record: AwsSessionRecord,
    ...landings: ReturnType<typeof landingOnHopOne>[]
  ) => {
    const configuration = active();
    return evaluateDirectSwitch(
      configuration,
      "hop-two",
      namedByUnconfirmedLandings(
        [record],
        landings,
        configuration.graph.profilesByName,
      ),
      openSet(record),
    )?.sourceChoice;
  };

  it("does not find the source under the name the slot had before", () => {
    expect(choiceFrom(named)).toBe("none");
  });

  it("finds the source in a slot that was empty when the landing was requested", () => {
    expect(choiceFrom(named, landingOnHopOne([]))).toBe("declared-source");
  });

  it("keeps the name of a session that was already open", () => {
    expect(choiceFrom(named, landingOnHopOne([named]))).toBe("none");
  });

  it("keeps a name confirmed after the landing was requested", () => {
    expect(
      choiceFrom({ ...named, confirmedAssumedAt: 95 }, landingOnHopOne([])),
    ).toBe("none");
  });
});
