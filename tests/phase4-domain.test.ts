import { resolveUiLocale } from "../src/domain/ui-settings";
import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import { EFFECTIVE_COLUMNS } from "../src/domain/effective-configuration";
import { describe, expect, it } from "vitest";
import {
  advanceLifecycleOperation,
  createLifecycleOperation,
  createRecovery,
  validateLifecycleOperation,
  validateRecovery,
  validateTabRecoveryState,
  TAB_RECOVERY_SCHEMA_VERSION,
  type TabRecoveryState,
} from "../src/domain/lifecycle";
import {
  AwsSessionRegistry,
  extractIdentitySlotKey,
  type AwsSessionRecord,
} from "../src/domain/session";
import { ChromeStorageSessionRegistryRepository } from "../src/infrastructure/session-registry-repository";
import { SnapshotCommitOwner } from "../src/infrastructure/snapshot-commit-owner";
import {
  INACTIVE_RETENTION_MS,
  OVER_RETENTION_MS,
  STALE_RETENTION_MS,
} from "../src/infrastructure/session-registry-repository";
import {
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import {
  DEFAULT_UI_SETTINGS,
  parseUiSettings,
  validateUiSettings,
} from "../src/domain/ui-settings";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import { committedRecords } from "./session-snapshot-surfaces";

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const identity = {
  accountId: "222222222222",
  accountName: null,
  principal: "arn:aws:iam::222222222222:role/WorkingRole",
};

const record = (status: AwsSessionRecord["status"]): AwsSessionRecord => {
  const registry = new AwsSessionRegistry();
  const value = registry.observe({
    key: targetKey,
    identity: identity,
    observedAt: Date.now(),
    tabId: 7,
  }).record;
  value.matchedProfileName = "working";
  value.matchConfidence = "confirmed";
  value.status = status;
  value.firstObservedAt = 10;
  value.lastObservedAt = 20;
  if (status === "inactive") value.lastDeactivatedAt = 30;
  return value;
};

describe("Phase 4 lifecycle evidence model", () => {
  it("rejects generation or epoch drift before changing any registry byte", () => {
    const registry = new AwsSessionRegistry();
    const current = registry.observe({
      key: targetKey,
      identity: identity,
      observedAt: Date.now(),
      tabId: 7,
    }).record;
    current.status = "expired";
    const before = JSON.stringify(registry.values());
    expect(
      registry.confirmInPlaceReentry(
        { identitySlotKey: targetKey, activationEpoch: 1 },
        2,
        { requestedAt: 0, observedAt: 40 },
      ),
    ).toBeNull();
    expect(JSON.stringify(registry.values())).toBe(before);
    expect(
      registry.confirmInPlaceReentry(
        { identitySlotKey: targetKey, activationEpoch: 2 },
        1,
        { requestedAt: 0, observedAt: 40 },
      ),
    ).toBeNull();
    expect(JSON.stringify(registry.values())).toBe(before);
  });

  it("requires explicit target disappearance and a reduced AWS count", () => {
    let operation = createLifecycleOperation({
      operationId: "signout",
      kind: "sign_out",
      configurationRevision: 3,
      targetProfileName: "working",
      targetIdentitySlotKey: targetKey,
      generationBefore: 1,
      activationEpochBefore: 1,
      requestedAt: 10,
    });
    operation = {
      ...operation,
      evidence: {
        ...operation.evidence,
        awsReportedCountBefore: 3,
        targetPresentBefore: true,
      },
    };
    operation = advanceLifecycleOperation(operation, "native_control_opened");
    expect(() =>
      advanceLifecycleOperation(operation, "awaiting_user_action"),
    ).toThrow("LIFECYCLE_DIALOG_EVIDENCE_REQUIRED");
    operation = advanceLifecycleOperation(operation, "awaiting_user_action", {
      evidence: {
        ...operation.evidence,
        dialogTargetVerifiedAt: 20,
      },
    });
    operation = advanceLifecycleOperation(operation, "aws_state_observed", {
      evidence: {
        ...operation.evidence,
        snapshotObservedAt: 30,
        awsReportedCountAfter: 2,
        targetPresentAfter: false,
      },
    });
    expect(advanceLifecycleOperation(operation, "confirmed").state).toBe(
      "confirmed",
    );
  });

  it("rejects state skips, missing failures, unknown fields, and malformed slots", () => {
    const operation = createLifecycleOperation({
      operationId: "op",
      kind: "hard_renewal",
      configurationRevision: 1,
      targetProfileName: "working",
      targetIdentitySlotKey: targetKey,
      generationBefore: 1,
      activationEpochBefore: 1,
      requestedAt: 10,
    });
    expect(() =>
      advanceLifecycleOperation(operation, "awaiting_user_action"),
    ).toThrow("LIFECYCLE_STATE_INVALID");
    expect(() =>
      advanceLifecycleOperation(operation, "manual_fallback"),
    ).toThrow("LIFECYCLE_FAILURE_CODE_REQUIRED");
    expect(validateLifecycleOperation(operation)).toBe(true);
    expect(validateLifecycleOperation({ ...operation, unexpected: true })).toBe(
      false,
    );
    expect(
      validateLifecycleOperation({
        ...operation,
        targetIdentitySlotKey: "console.aws.amazon.com|slot|injected",
      }),
    ).toBe(false);
  });

  it("round-trips strict recovery and per-tab state", () => {
    const recovery = createRecovery({
      operationId: "recovery",
      tabId: 7,
      targetProfileName: "working",
      targetIdentitySlotKey: targetKey,
      generationBefore: 2,
      activationEpochBefore: 4,
      returnUrl:
        "https://target-slot.us-east-1.console.aws.amazon.com/service/page",
      capturedAt: 100,
    });
    const tab: TabRecoveryState = {
      schemaVersion: TAB_RECOVERY_SCHEMA_VERSION,
      tabId: 7,
      identitySlotKey: targetKey,
      capturedUrl: recovery.returnUrl,
      capturedAt: 100,
      expiresAt: recovery.expiresAt,
      expiredAtActivationEpoch: 4,
      restorePending: false,
      lastReloadedActivationEpoch: null,
      lastReloadedAt: null,
      lastExpiredObservationAt: 100,
    };
    expect(validateRecovery(JSON.parse(JSON.stringify(recovery)))).toBe(true);
    expect(validateTabRecoveryState(JSON.parse(JSON.stringify(tab)))).toBe(
      true,
    );
    expect(validateRecovery({ ...recovery, returnUrl: "x".repeat(8193) })).toBe(
      false,
    );
  });
});

describe("Phase 4 repositories", () => {
  it("migrates a v0 registry and canonically rereads the JSON result", async () => {
    const area = new MemoryArea();
    const legacy = { ...record("active") } as Partial<AwsSessionRecord>;
    delete legacy.activationEpoch;
    area.value["sessions.registry"] = {
      schemaVersion: 0,
      items: [legacy],
    };
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    expect(await repository.read(100)).toMatchObject([
      { activationEpoch: 1, status: "active" },
    ]);
    expect(await repository.read(100)).toEqual(
      JSON.parse(JSON.stringify(await repository.read(100))),
    );
  });

  it("retains inactive records longer than ordinary stale records", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    const inactive = record("inactive");
    inactive.lastDeactivatedAt = 100;
    const stale = record("stale");
    stale.identitySlotKey = extractIdentitySlotKey(
      "https://stale-slot.us-east-1.console.aws.amazon.com/",
    )!;
    stale.lastObservedAt = 100;
    await repository.commit(() => [inactive, stale]);
    const afterTwoDays = await repository.read(100 + 2 * 24 * 60 * 60 * 1000);
    expect(afterTwoDays.map((item) => item.status)).toEqual(["inactive"]);
  });

  // WAS "INDEFINITELY", AND THAT WAS TOO LONG.
  //
  // The provenance of an expired session is kept so the reader can still act
  // on it — press renew on the session they left last night, and have it come
  // back rather than be told it never existed. Nothing set a bound on that,
  // and nothing needed to until somebody looked: 実測 2026-08-24, a reader's
  // own registry held 24 records, the oldest twenty days old, two of them
  // alive. The pile is not only storage — `findMovedSessions` refuses to carry
  // a claim when more than one departed record could be the one that moved, so
  // old records for one identity turn that guard into a permanent silent no.
  //
  // A day, the same one the stale rule uses. Far past everything that can
  // still act on the record and far short of a fortnight of them.
  it("keeps an expired session long enough to act on, and no longer", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    const expired = record("expired");
    expired.expirationSource = "visible-expired";
    expired.expiresAt = 20;
    expired.lastObservedAt = 20;
    await repository.commit(() => [expired]);

    // Still there the next morning, with the provenance the renewal needs.
    expect(await repository.read(20 + OVER_RETENTION_MS - 1)).toMatchObject([
      {
        status: "expired",
        matchedProfileName: "working",
        expirationSource: "visible-expired",
      },
    ]);
    expect(await repository.read(20 + OVER_RETENTION_MS)).toEqual([]);
  });

  // AWS KEEPS LISTING A SESSION AFTER ITS EXPIRY, so "last seen" never stops
  // moving and a record measured by it never grows old. 実測 2026-08-24: a
  // record 35 hours past the expiry AWS itself published, still enumerated,
  // still being re-observed on every reconcile — nothing was ever dropped, and
  // both the popup and the report filled with the dead.
  //
  // An expired session is counted from WHEN IT ENDED, which AWS published.
  it("lets go of one AWS is still listing, counting from the expiry it gave", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    const expired = record("expired");
    expired.expiresAt = 20;
    expired.expirationSource = "exact";
    // Seen a moment ago, because the list still holds the slot.
    expired.lastObservedAt = 20 + OVER_RETENTION_MS;
    await repository.commit(() => [expired]);

    expect(await repository.read(20 + OVER_RETENTION_MS)).toEqual([]);
  });

  // `ended` means AWS itself stopped listing the session. There is even less
  // to come back to, and it was kept forever too.
  it("lets go of a session AWS enumerated away", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    const ended = record("ended");
    ended.lastObservedAt = 20;
    await repository.commit(() => [ended]);

    expect(await repository.read(20 + OVER_RETENTION_MS - 1)).toHaveLength(1);
    expect(await repository.read(20 + OVER_RETENTION_MS)).toEqual([]);
  });

  // AND NEVER A LIVE ONE. The pile had two alive in it; a rule that swept by
  // age alone would have taken the reader's working session with it.
  it("never lets go of a session that is still running", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    const active = record("active");
    active.lastObservedAt = 20;
    await repository.commit(() => [active]);

    expect(await repository.read(20 + 100 * OVER_RETENTION_MS)).toHaveLength(1);
  });

  it("persists inactive as stale at the exact boundary, then removes it only after stale retention", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    const inactive = record("inactive");
    inactive.lastDeactivatedAt = 100;
    await repository.commit(() => [inactive]);
    expect(
      await repository.read(100 + INACTIVE_RETENTION_MS - 1),
    ).toMatchObject([{ status: "inactive" }]);
    expect(await repository.read(100 + INACTIVE_RETENTION_MS)).toMatchObject([
      { status: "stale", lastObservedAt: 100 + INACTIVE_RETENTION_MS },
    ]);
    // The sweep is durable, and after the cutover that means the committed
    // surface: `sessions.registry` is the frozen pre-cutover root and still
    // says `inactive`, which is what it said when the head was written.
    expect(committedRecords(area.value)?.[0]?.status).toBe("stale");
    expect(
      (area.value["sessions.registry"] as { records: AwsSessionRecord[] })
        .records[0].status,
    ).toBe("inactive");
    expect(
      await repository.read(100 + INACTIVE_RETENTION_MS + STALE_RETENTION_MS),
    ).toEqual([]);
  });

  it("rejects impossible recovery URLs, timestamps, and duplicate non-final slots", async () => {
    const first = createRecovery({
      operationId: "one",
      tabId: 7,
      targetProfileName: "working",
      targetIdentitySlotKey: targetKey,
      generationBefore: 1,
      activationEpochBefore: 1,
      returnUrl: "https://target-slot.us-east-1.console.aws.amazon.com/service",
      capturedAt: 100,
    });
    expect(
      validateRecovery({
        ...first,
        returnUrl:
          "https://other-slot.us-east-1.console.aws.amazon.com/service",
      }),
    ).toBe(false);
    expect(
      validateRecovery({
        ...first,
        authorizedAt: first.expiresAt,
        state: "authorized",
        sourceProfileName: "source",
        sourceIdentitySlotKey: targetKey,
        configurationRevision: 1,
      }),
    ).toBe(false);
    const second = { ...first, operationId: "two", initiatingTabId: 8 };
    const area = new MemoryArea();
    const repository = new ChromeStorageRecoveryRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    await expect(
      repository.write({ recoveries: [first, second], tabs: [] }, 101),
    ).rejects.toThrow("RECOVERY_STORAGE_INVALID");
  });

  // TWO DIFFERENT ANSWERS THAT USED TO BE ONE.
  //
  // "Every record in a shape I understand was refused" is an empty registry —
  // the rows are gone, they were named as they went, and `[]` is the truth. "I
  // do not understand the shape" is not: answering `[]` there is the answer a
  // browser that never held a session gives, and the next commit writes it back
  // over whatever the store actually held.
  it("empties a known registry whose records were all refused", async () => {
    const area = new MemoryArea();
    area.value["sessions.registry"] = {
      schemaVersion: 1,
      records: [{ secret: "not-a-record" }],
    };
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    expect(await repository.read()).toEqual([]);
  });

  it("fails closed, rather than empty, on a registry shape it cannot read", async () => {
    const area = new MemoryArea();
    area.value["sessions.registry"] = {
      schemaVersion: 4242,
      records: [{ secret: "not-a-record" }],
    };
    const repository = new ChromeStorageSessionRegistryRepository(
      new SnapshotCommitOwner(),
      area as unknown as chrome.storage.StorageArea,
    );
    await expect(repository.read()).rejects.toMatchObject({
      code: "SESSION_REGISTRY_UNREADABLE",
      reason: "unknown-legacy",
    });
  });

  it("serializes concurrent lifecycle saves without dropping an operation", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageLifecycleRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const first = createLifecycleOperation({
      operationId: "first",
      kind: "hard_renewal",
      configurationRevision: 1,
      targetProfileName: "working",
      targetIdentitySlotKey: targetKey,
      generationBefore: 1,
      activationEpochBefore: 1,
      requestedAt: 100,
    });
    const second = createLifecycleOperation({
      operationId: "second",
      kind: "automatic_reentry",
      configurationRevision: 1,
      requestedAt: 100,
    });
    await Promise.all([
      repository.save(first, 101),
      repository.save(second, 101),
    ]);
    expect(
      (await repository.read(101)).map((item) => item.operationId).sort(),
    ).toEqual(["first", "second"]);
  });

  it("keeps a valid operation readable beside a stored row of a retired kind", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageLifecycleRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const valid = createLifecycleOperation({
      operationId: "valid",
      kind: "automatic_reentry",
      configurationRevision: 1,
      requestedAt: 100,
    });
    await repository.save(valid, 101);
    const retired = {
      ...createLifecycleOperation({
        operationId: "retired",
        kind: "automatic_reentry",
        configurationRevision: 1,
        requestedAt: 100,
      }),
      kind: "multi_session_enable",
    };
    (area.value["lifecycle.pending"] as { items: unknown[] }).items.push(
      retired,
    );
    expect(
      (await repository.read(101)).map((item) => item.operationId),
    ).toEqual(["valid"]);
  });

  it("keeps one recovery mutation per slot under deterministic concurrency", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageRecoveryRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const recovery = createRecovery({
      operationId: "only",
      tabId: 7,
      targetProfileName: "working",
      targetIdentitySlotKey: targetKey,
      generationBefore: 1,
      activationEpochBefore: 1,
      returnUrl: "https://target-slot.us-east-1.console.aws.amazon.com/service",
      capturedAt: 100,
    });
    await Promise.all([
      repository.mutate((state) => state.recoveries.push(recovery), 101),
      repository.mutate((state) => {
        const existing = state.recoveries.find(
          (item) => item.targetIdentitySlotKey === targetKey,
        );
        if (existing) existing.sourceProfileName = "source";
      }, 101),
    ]);
    expect(await repository.read(101)).toMatchObject({
      recoveries: [{ operationId: "only", sourceProfileName: "source" }],
    });
  });

  it("uses the documented absent settings default and disables malformed-present settings", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStorageUiSettingsRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    expect(await repository.read()).toEqual({
      settings: {
        schemaVersion: 1,
        lifecycleAutomationEnabled: true,
        // Not a language: naming one for a reader whose browser already states
        // theirs is picking for them. Resolved where it is used, and English
        // for a language this extension has no words for.
        locale: "system",
        theme: "system",
        profileOrder: "name",
        sameAccountSwitching: true,
        sameAccountEntry: "ask",
        effectiveColumns: EFFECTIVE_COLUMNS,
        consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
        tagRules: [],
        preferTagColor: false,
        detectOpenPortals: true,
        providerCacheMaxAgeMinutes: 60,
      },
      malformed: false,
    });
    area.value["settings.ui"] = {
      schemaVersion: 1,
      lifecycleAutomationEnabled: "yes",
      locale: "en",
    };
    expect(await repository.read()).toMatchObject({
      settings: { lifecycleAutomationEnabled: false },
      malformed: true,
    });
  });

  it("retains a safely resolved locale and theme when malformed settings disable lifecycle actions", async () => {
    const area = new MemoryArea();
    area.value["settings.ui"] = {
      schemaVersion: 1,
      lifecycleAutomationEnabled: false,
      locale: "ja",
      theme: "dark",
      unexpected: true,
    };
    const repository = new ChromeStorageUiSettingsRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    expect(await repository.read()).toEqual({
      settings: {
        schemaVersion: 1,
        lifecycleAutomationEnabled: false,
        locale: "ja",
        // A damaged record still says what the surfaces are painted in, and a
        // broken record is no reason to repaint them.
        theme: "dark",
        profileOrder: "name",
        sameAccountSwitching: true,
        sameAccountEntry: "ask",
        effectiveColumns: EFFECTIVE_COLUMNS,
        consoleEnhancements: DEFAULT_CONSOLE_ENHANCEMENTS,
        tagRules: [],
        preferTagColor: false,
        detectOpenPortals: true,
        providerCacheMaxAgeMinutes: 60,
      },
      malformed: true,
    });
  });

  // Older builds and other synced machines still write these keys.
  it("reads a record that still carries the retired renewal settings, and the next write drops them", async () => {
    const area = new MemoryArea();
    const stored = {
      ...DEFAULT_UI_SETTINGS,
      locale: "ja",
      identityCenterRefreshEnabled: "yes",
      identityCenterReauthorizeHours: -1,
    };
    expect(parseUiSettings(stored)).toEqual({
      ...DEFAULT_UI_SETTINGS,
      locale: "ja",
    });
    expect(validateUiSettings(stored)).toBe(false);
    area.value["settings.ui"] = stored;
    const repository = new ChromeStorageUiSettingsRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const first = await repository.read();
    expect(first.malformed).toBe(false);
    expect(first.settings.lifecycleAutomationEnabled).toBe(true);
    expect(first.settings).not.toHaveProperty("identityCenterRefreshEnabled");
    expect(first.settings).not.toHaveProperty("identityCenterReauthorizeHours");
    await repository.write(first.settings);
    expect(area.value["settings.ui"]).not.toHaveProperty(
      "identityCenterRefreshEnabled",
    );
    expect(area.value["settings.ui"]).not.toHaveProperty(
      "identityCenterReauthorizeHours",
    );
    expect((await repository.read()).malformed).toBe(false);
  });

  it.each([0, 60, "x"])(
    "reads a record that still carries the retired automatic fetch interval %s, without the key",
    async (value) => {
      const area = new MemoryArea();
      const stored = {
        ...DEFAULT_UI_SETTINGS,
        locale: "ja",
        autoRefreshIntervalMinutes: value,
        renewalNoticeSeconds: 8,
        consoleEnhancements: {
          ...DEFAULT_UI_SETTINGS.consoleEnhancements,
          renewalNotice: false,
        },
      };
      expect(parseUiSettings(stored)).toEqual({
        ...DEFAULT_UI_SETTINGS,
        locale: "ja",
      });
      area.value["settings.ui"] = stored;
      const repository = new ChromeStorageUiSettingsRepository(
        area as unknown as chrome.storage.StorageArea,
      );
      const read = await repository.read();
      expect(read.malformed).toBe(false);
      expect(read.settings).not.toHaveProperty("autoRefreshIntervalMinutes");
      expect(read.settings).not.toHaveProperty("renewalNoticeSeconds");
      expect(read.settings.consoleEnhancements).not.toHaveProperty(
        "renewalNotice",
      );
    },
  );

  it("reads a record that still carries the retired renewal margin and column, without them", async () => {
    const area = new MemoryArea();
    const stored = {
      ...DEFAULT_UI_SETTINGS,
      locale: "ja",
      renewBeforeMinutes: 25,
      effectiveColumns: ["profile", "renew", "uses"],
    };
    expect(validateUiSettings(stored)).toBe(false);
    expect(parseUiSettings(stored)).toEqual({
      ...DEFAULT_UI_SETTINGS,
      locale: "ja",
      effectiveColumns: ["profile", "uses"],
    });
    area.value["settings.ui"] = stored;
    const repository = new ChromeStorageUiSettingsRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const read = await repository.read();
    expect(read.malformed).toBe(false);
    expect(read.settings).not.toHaveProperty("renewBeforeMinutes");
    expect(read.settings.effectiveColumns).toEqual(["profile", "uses"]);
  });

  it.each(["issue", "switch"])(
    "reads a record that still carries the retired session entry setting, without the key",
    async (value) => {
      const area = new MemoryArea();
      const stored = {
        ...DEFAULT_UI_SETTINGS,
        locale: "ja",
        sessionEntry: value,
      };
      expect(parseUiSettings(stored)).toEqual({
        ...DEFAULT_UI_SETTINGS,
        locale: "ja",
      });
      expect(parseUiSettings(stored)).not.toHaveProperty("sessionEntry");
      expect(validateUiSettings(stored)).toBe(false);
      area.value["settings.ui"] = stored;
      const repository = new ChromeStorageUiSettingsRepository(
        area as unknown as chrome.storage.StorageArea,
      );
      const read = await repository.read();
      expect(read.malformed).toBe(false);
      expect(read.settings.locale).toBe("ja");
    },
  );
});

// "MATCH THE BROWSER", RESOLVED.
//
// The stored preference and the language a surface is drawn in are different
// values: one may say "system", the other never can. This is the one place
// that turns the first into the second.
describe("Which language the extension speaks", () => {
  it("follows the browser, by language subtag alone", () => {
    // `ja-JP`, `ja`, and a browser shouting it are the same answer.
    expect(resolveUiLocale("system", "ja")).toBe("ja");
    expect(resolveUiLocale("system", "ja-JP")).toBe("ja");
    expect(resolveUiLocale("system", "JA-jp")).toBe("ja");
  });

  it("falls back to English rather than to a half-translated page", () => {
    for (const language of ["en", "en-GB", "it", "kl", "", null])
      expect(resolveUiLocale("system", language), String(language)).toBe("en");
  });

  it("matches the browser to the closest supported language", () => {
    expect(resolveUiLocale("system", "de-AT")).toBe("de");
    expect(resolveUiLocale("system", "zh-HK")).toBe("zh-TW");
    expect(resolveUiLocale("system", "pt-PT")).toBe("pt-BR");
  });

  it("stores a supported tag only in its BCP-47 spelling", () => {
    expect(
      validateUiSettings({ ...DEFAULT_UI_SETTINGS, locale: "pt-BR" }),
    ).toBe(true);
    expect(
      validateUiSettings({ ...DEFAULT_UI_SETTINGS, locale: "pt_BR" }),
    ).toBe(false);
  });

  it("leaves an explicit choice alone, whatever the browser says", () => {
    // The reader whose browser is in one language and whose work is in another
    // is the reason the explicit values still exist.
    expect(resolveUiLocale("en", "ja-JP")).toBe("en");
    expect(resolveUiLocale("ja", "en-US")).toBe("ja");
  });
});
