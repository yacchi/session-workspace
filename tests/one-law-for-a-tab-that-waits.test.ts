import { describe, expect, it } from "vitest";

import {
  createRecovery,
  retainTabRecovery,
  recoveryParentsOf,
  TAB_RECOVERY_SCHEMA_VERSION,
  type PendingRecovery,
  type TabRecoveryState,
} from "../src/domain/lifecycle";
import { extractIdentitySlotKey } from "../src/domain/session";
import { ChromeStorageRecoveryRepository } from "../src/infrastructure/lifecycle-repository";

// A TAB THAT IS WAITING TO BE PUT BACK IS ASKED ABOUT IN FOUR PLACES, and for
// a while they did not agree. The stored root's invariant and the migration
// said "a tab whose recovery is gone is gone"; the read said "unless it was
// already told to restore". Dropping one recovery row from a build this one
// has never heard of therefore also dropped a tab whose return AWS had
// already confirmed.
//
// The disagreement was the bug, not either answer: a tab runs two stages. It
// is subordinate to its recovery until the landing is confirmed, and from then
// on `restorePending` is the whole of the remaining work.

const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const otherKey = extractIdentitySlotKey(
  "https://other-slot.us-east-1.console.aws.amazon.com/",
)!;

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

const recoveryFor = (
  operationId: string,
  key: typeof targetKey,
): PendingRecovery =>
  createRecovery({
    operationId,
    tabId: 7,
    targetProfileName: "working",
    targetIdentitySlotKey: key,
    generationBefore: 1,
    activationEpochBefore: 1,
    returnUrl: `https://${key.split("|")[1]}.us-east-1.console.aws.amazon.com/`,
    capturedAt: 1_000,
  });

const tabFor = (
  tabId: number,
  key: typeof targetKey,
  restorePending: boolean,
  expiresAt: number,
): TabRecoveryState => ({
  schemaVersion: TAB_RECOVERY_SCHEMA_VERSION,
  tabId,
  identitySlotKey: key,
  capturedUrl: `https://${key.split("|")[1]}.us-east-1.console.aws.amazon.com/`,
  capturedAt: 1_000,
  expiresAt,
  expiredAtActivationEpoch: 1,
  restorePending,
  lastReloadedActivationEpoch: null,
  lastReloadedAt: null,
  lastExpiredObservationAt: 1_000,
});

// Version 1 spelled the flag `reloadPending` and could leave `lastReloadedAt`
// out altogether.
const asVersion1 = (tab: TabRecoveryState) => {
  const { restorePending, lastReloadedAt, schemaVersion, ...rest } = tab;
  void lastReloadedAt;
  void schemaVersion;
  return { ...rest, schemaVersion: 1, reloadPending: restorePending };
};
const asVersion1Recovery = (recovery: PendingRecovery) => {
  const { occupancyBefore, ...rest } = recovery;
  void occupancyBefore;
  return { ...rest, schemaVersion: 1 };
};

const repositoryOver = (root: unknown) => {
  const area = new MemoryArea();
  if (root !== undefined) {
    area.value = { "session.recovery": root };
  }
  return {
    area,
    repository: new ChromeStorageRecoveryRepository(
      area as unknown as chrome.storage.StorageArea,
    ),
  };
};

const parent = recoveryFor("parent", targetKey);
const expiredParent = {
  ...recoveryFor("expired", targetKey),
  expiresAt: 1_200,
};

describe("one law decides whether a waiting tab is kept", () => {
  const cases: ReadonlyArray<{
    name: string;
    recoveries: PendingRecovery[];
    tab: TabRecoveryState;
    kept: boolean;
  }> = [
    {
      name: "a tab whose recovery is still in flight is kept",
      recoveries: [parent],
      tab: tabFor(7, targetKey, false, parent.expiresAt),
      kept: true,
    },
    {
      name: "a tab with no recovery and nothing to restore is dropped",
      recoveries: [],
      tab: tabFor(7, targetKey, false, parent.expiresAt),
      kept: false,
    },
    {
      name: "a tab told to restore is kept after its recovery is consumed",
      recoveries: [],
      tab: tabFor(7, targetKey, true, parent.expiresAt),
      kept: true,
    },
    {
      name: "an expired tab is dropped however ready it was",
      recoveries: [expiredParent],
      tab: tabFor(7, targetKey, true, expiredParent.expiresAt),
      kept: false,
    },
  ];

  for (const scenario of cases) {
    it(`${scenario.name}, on read`, async () => {
      const { repository } = repositoryOver({
        schemaVersion: 1,
        recoveries: scenario.recoveries,
        tabs: [scenario.tab],
      });

      const { tabs } = await repository.read(1_500);

      expect(tabs.map((item) => item.tabId)).toEqual(
        scenario.kept ? [scenario.tab.tabId] : [],
      );
    });

    it(`${scenario.name}, coming out of an older build`, async () => {
      const { area, repository } = repositoryOver({
        schemaVersion: 1,
        recoveries: scenario.recoveries.map(asVersion1Recovery),
        tabs: [asVersion1(scenario.tab)],
      });

      await repository.read(1_500);

      // What the migration itself decided, before the read applied any filter
      // of its own: the salvaged root is written straight back.
      const stored = area.value["session.recovery"] as {
        tabs: TabRecoveryState[];
      };
      expect(stored.tabs.map((item) => item.tabId)).toEqual(
        scenario.kept ? [scenario.tab.tabId] : [],
      );
      for (const item of stored.tabs) {
        expect(item.schemaVersion).toBe(TAB_RECOVERY_SCHEMA_VERSION);
        expect(item.restorePending).toBe(scenario.tab.restorePending);
      }
    });

    it(`${scenario.name}, as the law alone states it`, () => {
      expect(
        retainTabRecovery(
          scenario.tab,
          recoveryParentsOf(scenario.recoveries),
          1_500,
        ),
      ).toBe(scenario.kept);
    });
  }

  // THE REGRESSION. A recovery row from a build this one cannot read costs its
  // own row and nothing else — and "nothing else" has to include the tab whose
  // return was already confirmed, because by then the row it came from has
  // been consumed and the tab is finishing on its own.
  it("keeps a tab that is already restoring when its recovery row is unreadable", async () => {
    const alien = {
      ...recoveryFor("from-the-future", otherKey),
      schemaVersion: 99,
    };
    const readable = recoveryFor("readable", targetKey);
    const { repository } = repositoryOver({
      schemaVersion: 1,
      recoveries: [alien, readable],
      tabs: [
        tabFor(8, otherKey, true, alien.expiresAt),
        tabFor(9, otherKey, false, alien.expiresAt),
        tabFor(7, targetKey, false, readable.expiresAt),
      ],
    });

    const { recoveries, tabs } = await repository.read(1_500);

    expect(recoveries.map((item) => item.operationId)).toEqual(["readable"]);
    expect(tabs.map((item) => item.tabId)).toEqual([8, 7]);
  });

  // The tab a build cannot read is dropped the same way, and dropping it says
  // nothing about the tabs beside it.
  it("drops only the tab whose own shape is from another build", async () => {
    const readable = recoveryFor("readable", targetKey);
    const { repository } = repositoryOver({
      schemaVersion: 1,
      recoveries: [readable],
      tabs: [
        {
          ...tabFor(8, targetKey, true, readable.expiresAt),
          schemaVersion: 99,
        },
        tabFor(7, targetKey, false, readable.expiresAt),
      ],
    });

    const { tabs } = await repository.read(1_500);

    expect(tabs.map((item) => item.tabId)).toEqual([7]);
  });

  // The stored root's own invariant runs the same law, so a tab that outlived
  // its recovery is a well-formed store rather than a corrupt one. It used to
  // be the reason the read and the migration could not simply agree.
  it("accepts a restoring tab with no recovery as a well-formed store", async () => {
    const { area, repository } = repositoryOver(undefined);

    await repository.write(
      { recoveries: [], tabs: [tabFor(7, targetKey, true, parent.expiresAt)] },
      1_400,
    );

    const stored = area.value["session.recovery"] as {
      tabs: TabRecoveryState[];
    };
    expect(stored.tabs.map((item) => item.tabId)).toEqual([7]);
  });
});

describe("what the write path keeps", () => {
  // The read and the write have to agree, or a mutation that consumes the
  // recovery quietly deletes the tab that was told to restore — which is
  // exactly the reload nobody could explain the absence of.
  it("writes back a restoring tab whose recovery has been consumed", async () => {
    const { area, repository } = repositoryOver({
      schemaVersion: 1,
      recoveries: [parent],
      tabs: [tabFor(7, targetKey, false, parent.expiresAt)],
    });

    await repository.mutate((state) => {
      state.recoveries = [];
      for (const tab of state.tabs) {
        tab.restorePending = true;
      }
    }, 1_500);

    const stored = area.value["session.recovery"] as {
      recoveries: PendingRecovery[];
      tabs: TabRecoveryState[];
    };
    expect(stored.recoveries).toEqual([]);
    expect(stored.tabs.map((item) => item.tabId)).toEqual([7]);
    expect(
      (await repository.read(1_500)).tabs.map((item) => item.tabId),
    ).toEqual([7]);
  });
});
