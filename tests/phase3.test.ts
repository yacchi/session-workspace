import { describe, expect, it, vi } from "vitest";
import {
  advancePendingTransition,
  createPendingTransition,
  expirePendingTransition,
  isTerminalTransitionState,
  recordSubmitVerification,
  validatePendingTransition,
} from "../src/domain/transition";
import {
  buildOfficialSwitchRoleUrl,
  identityMatchesProfile,
} from "../src/application/elevation-service";
import { isSupportedSwitchRoleUrl } from "../src/domain/aws-url";
import { parseIni } from "../src/domain/ini";
import { resolveConfiguration } from "../src/domain/configuration";
import type { ActiveConfiguration } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";
import {
  extractIdentitySlotKey,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import { ChromeStoragePendingTransitionRepository } from "../src/infrastructure/transition-repository";
import {
  ELEVATION_PROTOCOL_VERSION,
  validateElevationRequest,
  validateElevationResponse,
  validateSessionSender,
  validateSwitchRoleContentRequest,
  validateSwitchRoleContentResponse,
  validateSwitchRoleSubmitEvidenceRequest,
} from "../src/shared/messages";

const sourceKey = extractIdentitySlotKey(
  "https://source-slot.us-east-1.console.aws.amazon.com/",
)!;
const targetKey = extractIdentitySlotKey(
  "https://target-slot.us-east-1.console.aws.amazon.com/",
)!;
const otherTargetKey = extractIdentitySlotKey(
  "https://other-target.us-east-1.console.aws.amazon.com/",
)!;
const sourceIdentity: ObservedIdentity = {
  accountId: "111111111111",
  accountName: "Main",
  principal: "arn:aws:iam::111111111111:role/MainRole",
};
const targetIdentity: ObservedIdentity = {
  accountId: "222222222222",
  accountName: null,
  principal: "arn:aws:iam::222222222222:role/path/WorkingRole",
};
const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[main]
source_profile = credential
role_arn = arn:aws:iam::333333333333:role/EntryRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/path/WorkingRole
display_name = Working display
color = #aabbcc
`;
const aliasRawIni = `[credential]
aws_account_alias = main-account
role_name = MainRole

[main]
source_profile = credential
role_arn = arn:aws:iam::333333333333:role/EntryRole

[working]
source_profile = credential
aws_account_id = working-account
role_name = path/WorkingRole
`;
const active = (): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(rawIni));
  return {
    schemaVersion: 1,
    rawIni,
    revision: 3,
    graph,
    diagnostics: graph.diagnostics,
  };
};
const row = (
  slotKey: IdentitySlotKey,
  identity: ObservedIdentity,
  current: boolean,
) => ({
  slotKey,
  identity,
  isCurrent: current,
  expiresAt: null,
});
const snapshot = (
  current = row(sourceKey, sourceIdentity, true),
  otherSessions: ReturnType<typeof row>[] = [],
  count = 1 + otherSessions.length,
  multiSessionState: AwsSessionSnapshot["multiSessionState"] = "enabled",
  observedAt = 1,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt,
  current,
  otherSessions,
  awsReportedSessionCount: count,
  canAddIdentity: count < 5,
  multiSessionState,
  enumerated: true,
  diagnostics: [],
});
const observedSessions = (): SessionService => {
  const sessions = new SessionService();
  sessions.observe(
    snapshot(),
    [
      {
        id: 7,
        url: "https://source-slot.us-east-1.console.aws.amazon.com/",
      },
    ],
    Object.values(active().graph.profilesByName),
    3,
  );
  return sessions;
};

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

class BlockingReadArea extends MemoryArea {
  private blocked = false;
  private releaseRead: () => void = () => undefined;
  private enterRead: () => void = () => undefined;
  readBlocked: Promise<void> = Promise.resolve();
  readEntered: Promise<void> = Promise.resolve();

  blockNextRead(): void {
    this.blocked = true;
    this.readEntered = new Promise<void>((resolve) => {
      this.enterRead = resolve;
    });
    this.readBlocked = new Promise<void>((resolve) => {
      this.releaseRead = resolve;
    });
  }

  release(): void {
    this.releaseRead();
  }

  override async get(key: string): Promise<Record<string, unknown>> {
    const result = await super.get(key);
    if (this.blocked) {
      this.blocked = false;
      this.enterRead();
      await this.readBlocked;
    }
    return result;
  }
}

describe("Phase 3 documented URL and transition state", () => {
  it("constructs only the documented public account and roleName query", () => {
    const url = new URL(
      buildOfficialSwitchRoleUrl("account-alias", "division/team/Working Role"),
    );
    expect(url.origin + url.pathname).toBe(
      "https://signin.aws.amazon.com/switchrole",
    );
    expect([...url.searchParams.entries()]).toEqual([
      ["account", "account-alias"],
      ["roleName", "division/team/Working Role"],
    ]);
    expect(url.searchParams.has("displayName")).toBe(false);
    expect(url.pathname).not.toContain("/sessions/");
  });

  it("accepts only the exact commercial public Switch Role page", () => {
    expect(
      isSupportedSwitchRoleUrl(
        "https://signin.aws.amazon.com/switchrole?account=1",
      ),
    ).toBe(true);
    expect(
      isSupportedSwitchRoleUrl(
        "https://signin.aws.amazon.com/switchrole/extra",
      ),
    ).toBe(false);
    expect(
      isSupportedSwitchRoleUrl("https://signin.aws.amazon.com.evil/switchrole"),
    ).toBe(false);
    expect(
      isSupportedSwitchRoleUrl("https://user@signin.aws.amazon.com/switchrole"),
    ).toBe(false);
    expect(
      isSupportedSwitchRoleUrl("https://signin.aws.amazon.com:443/switchrole"),
    ).toBe(false);
  });

  it("enforces the ordered state machine and confirmation evidence", () => {
    let pending = createPendingTransition({
      transitionId: "t",
      configurationRevision: 1,
      sourceProfileName: "main",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 100,
    });
    expect(() => advancePendingTransition(pending, "switch_submitted")).toThrow(
      "TRANSITION_STATE_INVALID",
    );
    pending = advancePendingTransition(pending, "console_tab_selected", {
      consoleTabId: 42,
    });
    pending = advancePendingTransition(pending, "switch_submitted");
    expect(isTerminalTransitionState(pending.state)).toBe(false);
    pending = recordSubmitVerification(pending, sourceKey, 40);
    pending = advancePendingTransition(pending, "console_observed", {
      resultingIdentitySlotKey: targetKey,
    });
    expect(() => advancePendingTransition(pending, "confirmed")).toThrow(
      "TRANSITION_CONFIRMATION_EVIDENCE_REQUIRED",
    );
    pending = advancePendingTransition(pending, "confirmed", {
      resultingIdentitySlotKey: targetKey,
      confirmedAssumedAt: 50,
    });
    expect(isTerminalTransitionState(pending.state)).toBe(true);
    expect(() => advancePendingTransition(pending, "cancelled")).toThrow(
      "TRANSITION_TERMINAL",
    );
  });

  it("expires non-final transitions without treating awaiting action as success", () => {
    const pending = createPendingTransition({
      transitionId: "t",
      configurationRevision: 1,
      sourceProfileName: "main",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 100,
    });
    expect(expirePendingTransition(pending, 109).state).toBe("requested");
    expect(expirePendingTransition(pending, 110)).toMatchObject({
      state: "expired",
      failureCode: "TRANSITION_EXPIRED",
    });
  });
});

describe("Phase 3 source evidence", () => {
  it("ends a local record absent from the latest AWS snapshot", () => {
    const sessions = observedSessions();
    sessions.observe(
      snapshot(row(targetKey, targetIdentity, true), [], 1),
      [
        {
          id: 42,
          url: "https://target-slot.us-east-1.console.aws.amazon.com/",
        },
      ],
      Object.values(active().graph.profilesByName),
      3,
    );
    // It used to stay `active` here, and elevation had to refuse it on
    // visibility alone. A snapshot that enumerated the browser and did not name
    // this session is AWS saying the session is gone, so the record says so.
    expect(
      sessions.records().find((record) => record.identitySlotKey === sourceKey)
        ?.status,
    ).toBe("ended");
  });

  it("supports aliases only through unique visible role evidence", () => {
    const graph = resolveConfiguration(parseIni(aliasRawIni));
    const sessions = new SessionService();
    sessions.observe(
      snapshot(),
      [
        {
          id: 7,
          url: "https://source-slot.us-east-1.console.aws.amazon.com/",
        },
      ],
      Object.values(graph.profilesByName),
      4,
    );
    expect(
      identityMatchesProfile(graph.profilesByName.working, targetIdentity),
    ).toBe(true);

    // What the page itself publishes, in both Consoles, is the full ARN — and
    // an assumed-role ARN ends in the SESSION name, not the role. Matching on
    // the last segment compared the profile's role against a user's name.
    expect(
      identityMatchesProfile(graph.profilesByName.working, {
        ...targetIdentity,
        principal:
          "arn:aws:sts::222222222222:assumed-role/WorkingRole/someone@example.com",
      }),
    ).toBe(true);
    // And it still has to say no when the role really is a different one.
    expect(
      identityMatchesProfile(graph.profilesByName.working, {
        ...targetIdentity,
        principal:
          "arn:aws:sts::222222222222:assumed-role/SomethingElse/someone@example.com",
      }),
    ).toBe(false);
    const duplicate = sessions.reconcile(
      [
        {
          id: 7,
          url: "https://source-slot.us-east-1.console.aws.amazon.com/",
        },
      ],
      snapshot(
        row(sourceKey, sourceIdentity, true),
        [row(otherTargetKey, sourceIdentity, false)],
        2,
      ),
      Object.values(graph.profilesByName),
      4,
    );
    expect(duplicate.awsReportedSessionCount).toBe(2);
  });
});

describe("Phase 3 transition persistence and coordinator", () => {
  it("retains distinct concurrent pending-transition saves", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const first = createPendingTransition({
      transitionId: "first-concurrent",
      configurationRevision: 1,
      sourceProfileName: "main",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 1000,
    });
    const second = createPendingTransition({
      transitionId: "second-concurrent",
      configurationRevision: 1,
      sourceProfileName: "main",
      targetProfileName: "other",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 1000,
    });
    await Promise.all([
      repository.save(first, 11),
      repository.save(second, 11),
    ]);
    expect(
      (await repository.readAll(12)).map((item) => item.transitionId).sort(),
    ).toEqual(["first-concurrent", "second-concurrent"]);
  });

  it("serializes cleanup reads with a concurrent save", async () => {
    const area = new BlockingReadArea();
    const repository = new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const expired = createPendingTransition({
      transitionId: "expired-before-save",
      configurationRevision: 1,
      sourceProfileName: "main",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 1,
    });
    const fresh = createPendingTransition({
      transitionId: "fresh-during-cleanup",
      configurationRevision: 1,
      sourceProfileName: "main",
      targetProfileName: "other",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 20,
      ttlMs: 1000,
    });
    area.value = {
      "transitions.pending": { schemaVersion: 1, items: [expired] },
    };
    area.blockNextRead();
    const cleanup = repository.readAll(12);
    await area.readEntered;
    const save = repository.save(fresh, 12);
    area.release();
    await Promise.all([cleanup, save]);

    expect(await repository.readAll(13)).toEqual([fresh]);
    expect(
      (area.value["transitions.pending"] as { items: unknown[] }).items,
    ).toHaveLength(1);
  });

  it("round-trips canonical pending state and rejects malformed storage", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    const pending = createPendingTransition({
      transitionId: "persist",
      configurationRevision: 1,
      sourceProfileName: "main",
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: sourceKey,
      origin: "switch",
      requestedAt: 10,
      ttlMs: 1000,
    });
    await repository.save(pending, 10);
    expect(await repository.readAll(11)).toEqual([pending]);
    const stored = structuredClone(area.value);
    const opened = advancePendingTransition(pending, "console_tab_selected", {
      consoleTabId: 42,
    });
    area.value["transitions.pending"] = {
      schemaVersion: 1,
      items: [
        {
          ...opened,
          submitVerifiedAt: 12,
          verifiedSourceIdentitySlotKey: sourceKey,
        },
      ],
    };
    expect(await repository.readAll(13)).toEqual([]);
    area.value = structuredClone(stored);
    (
      area.value["transitions.pending"] as {
        items: Array<Record<string, unknown>>;
      }
    ).items[0].extra = "rejected";
    expect(await repository.readAll(11)).toEqual([]);
    area.value = stored;
    await repository.save(
      advancePendingTransition(pending, "manual_fallback", {
        failureCode: "SWITCH_ROLE_FORM_UNSUPPORTED",
      }),
      11,
    );
    expect(await repository.readAll(11)).toEqual([]);
  });
});

describe("Phase 3 message boundaries", () => {
  it("validates exact popup and worker preparation envelopes", () => {
    const elevation = {
      protocolVersion: ELEVATION_PROTOCOL_VERSION,
      requestId: "r",
      windowId: 11,
      type: "START_DIRECT_SWITCH",
      payload: { targetProfileName: "working" },
    };
    expect(validateElevationRequest(elevation)).toEqual(elevation);
    expect(
      validateElevationRequest({
        ...elevation,
        payload: { ...elevation.payload, extra: true },
      }),
    ).toBeNull();
    const preparation = {
      protocolVersion: 1,
      requestId: "r",
      type: "PREPARE_SWITCH_ROLE_FORM",
      payload: {
        transitionId: "t",
        sourceProfileName: "credential",
        sourceIdentitySlotKey: sourceKey,
        sourceAccountRef: "111111111111",
        sourceRoleName: "MainRole",
        accountRef: "222222222222",
        roleName: "path/WorkingRole",
        displayName: "Working",
        color: "#aabbcc",
        locale: "en",
      },
    };
    expect(validateSwitchRoleContentRequest(preparation)).toEqual(preparation);
    expect(
      validateSwitchRoleContentRequest({
        ...preparation,
        payload: { ...preparation.payload, credentials: "never" },
      }),
    ).toBeNull();
    const evidence = {
      protocolVersion: 1,
      requestId: "submit",
      type: "SWITCH_ROLE_SUBMIT_EVIDENCE",
      payload: {
        transitionId: "t",
        valid: true,
        sourceIdentitySlotKey: sourceKey,
        failureCode: null,
      },
    };
    expect(validateSwitchRoleSubmitEvidenceRequest(evidence)).toEqual(evidence);
    expect(
      validateSwitchRoleSubmitEvidenceRequest({
        ...evidence,
        payload: { ...evidence.payload, sourceIdentitySlotKey: targetKey },
      }),
    ).toBeTruthy();
    expect(
      validateSwitchRoleSubmitEvidenceRequest({
        ...evidence,
        payload: { ...evidence.payload, credentials: "never" },
      }),
    ).toBeNull();
  });

  it("validates exact typed responses and sign-in senders", () => {
    const response = {
      protocolVersion: 1,
      requestId: "r",
      ok: true,
      result: {
        kind: "prepared",
        sourceIdentitySlotKey: sourceKey,
        displayFilled: true,
        colorFilled: false,
      },
    };
    expect(validateSwitchRoleContentResponse(response, "r")).toEqual(response);
    expect(
      validateSwitchRoleContentResponse({ ...response, extra: true }, "r"),
    ).toBeNull();
    vi.stubGlobal("chrome", { runtime: { id: "ext" } });
    const url = "https://signin.aws.amazon.com/switchrole";
    expect(
      validateSessionSender({
        id: "ext",
        url,
        tab: { url, incognito: false } as chrome.tabs.Tab,
      }),
    ).toBe("signin");
    expect(
      validateSessionSender({
        id: "ext",
        url: `${url}/lookalike`,
        tab: { url: `${url}/lookalike` } as chrome.tabs.Tab,
      }),
    ).toBeNull();
  });

  it("recognizes elevation terminal result shapes", () => {
    expect(
      validateElevationResponse({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: true,
        transition: null,
      }),
    ).toBeTruthy();
    expect(
      validateElevationResponse({
        protocolVersion: ELEVATION_PROTOCOL_VERSION,
        requestId: "r",
        ok: false,
        code: "SESSION_CAPACITY_UNKNOWN",
        transition: null,
      }),
    ).toBeTruthy();
  });
});

// A TRANSITION THAT DRIVES NO PAGE, which is what a renewal by re-issue is.
//
// The states still mean the same thing in order — the login was built, then
// fetched — but there is no tab, because the login is a request the worker
// makes. It was given the tab id `-1` to fit a field that only accepts a real
// one, so the record was refused on the way to storage and the renewal threw
// with nothing written down. 実測 2026-08-22: two attempts, two transitions
// stuck at `requested`, and not one diagnostic between them.
describe("An issued transition", () => {
  it("carries no tab, and is still storable in every state", async () => {
    const area = new MemoryArea();
    const repository = new ChromeStoragePendingTransitionRepository(
      area as unknown as chrome.storage.StorageArea,
    );
    let pending = createPendingTransition({
      transitionId: "issued",
      configurationRevision: 1,
      sourceProfileName: null,
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: null,
      origin: "issue",
      requestedAt: 10,
      ttlMs: 100_000,
    });
    pending = advancePendingTransition(pending, "console_tab_selected", {
      consoleTabId: null,
    });
    pending = advancePendingTransition(pending, "switch_submitted");

    expect(validatePendingTransition(pending)).toBe(true);
    await expect(repository.save(pending, 20)).resolves.toBeUndefined();
    expect(await repository.readAll(21)).toEqual([pending]);
  });

  // The rule that is NOT here: "an issue never names a tab". Pressing a profile
  // opens one, because a person is waiting to arrive; only a renewal opens
  // nothing. This test asserted the stronger rule for half an hour, and a real
  // issue measured otherwise — TRANSITION_STORAGE_INVALID on a tab that had
  // just been opened. 実測 2026-08-22.
  it("may name a tab, because a person may be waiting at one", () => {
    const opened = advancePendingTransition(
      createPendingTransition({
        transitionId: "issued-3",
        configurationRevision: 1,
        sourceProfileName: null,
        targetProfileName: "working",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        sourceIdentitySlotKey: null,
        origin: "issue",
        requestedAt: 10,
      }),
      "console_tab_selected",
      { consoleTabId: 42 },
    );

    expect(validatePendingTransition(opened)).toBe(true);
  });

  it("is refused if it claims a tab that is not one", () => {
    const pending = createPendingTransition({
      transitionId: "issued-2",
      configurationRevision: 1,
      sourceProfileName: null,
      targetProfileName: "working",
      accountRef: "222222222222",
      roleName: "WorkingRole",
      sourceIdentitySlotKey: null,
      origin: "issue",
      requestedAt: 10,
    });

    // -1 is not a tab id, whatever made the transition. It was passed as one
    // to mean "no tab", which is what started all of this.
    expect(validatePendingTransition({ ...pending, consoleTabId: -1 })).toBe(
      false,
    );
  });
});
