import { describe, expect, it } from "vitest";
import {
  ConfigurationService,
  type ActiveConfiguration,
} from "../src/application/configuration-service";
import {
  SessionLifecycleCoordinator,
  type LifecycleBrowser,
} from "../src/application/session-lifecycle-coordinator";
import { SessionReconciler } from "../src/application/session-reconciler";
import { SessionService } from "../src/application/session-service";
import type { SessionViewCapabilityClaim } from "../src/application/session-view-capability";
import { resolveConfiguration } from "../src/domain/configuration";
import { parseIni } from "../src/domain/ini";
import {
  extractIdentitySlotKey,
  sessionInstanceRef,
  type AwsSessionRecord,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
  type ObservedIdentity,
} from "../src/domain/session";
import { sessionTreeOf } from "../src/domain/session-projection";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import { DEFAULT_UI_SETTINGS } from "../src/domain/ui-settings";
import { createRecovery, type PendingRecovery } from "../src/domain/lifecycle";
import { parseSessionViewRequest } from "../src/shared/session-view-messages";
import { fromRegularWindow } from "./verified-windows";

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

// EVERY DOOR TO AWS AND TO THE READER'S WINDOW, counted and answering nothing.
//
// A refused token must reach none of these. Counting the calls is the only way
// to state that: a coordinator that opened a sign-out dialog and then reported
// a refusal would satisfy any assertion made about its return value alone.
class SilentBrowser implements LifecycleBrowser {
  calls = 0;
  private touched<T>(answer: T): T {
    this.calls += 1;
    return answer;
  }
  async openSignOutDialog() {
    return this.touched(null);
  }
  async openOfficialRoleLink() {
    return this.touched(null);
  }
  async prepareManualReentry() {
    return this.touched(false);
  }
  async submitExactRecovery() {
    return this.touched(null);
  }
  async observeFreshSessionSnapshot() {
    return this.touched(null);
  }
  async tabUrl() {
    return this.touched(null);
  }
  async captureTabUrls() {
    return this.touched(new Map<number, string>());
  }
  async observeExpired() {
    return this.touched(null);
  }
  async reloadTab() {
    return this.touched(false);
  }
  async focusTab() {
    this.touched(null);
  }
  async openConfirmedRecoveryPath() {
    return this.touched(null);
  }
  async openMultiSessionEnablement() {
    return this.touched(null);
  }
  async reissue() {
    return this.touched({
      ok: false as const,
      code: "ISSUE_DECLINED" as const,
    });
  }
  // NOT COUNTED, and it is the one door here that is not one. Asking whether
  // the issuer WOULD answer mints nothing, drives no page and writes no record
  // — and the route a token is checked against cannot be computed without it.
  // Counting it would turn "a refused token drives nothing" into "a refused
  // token is not even routed", which is a different claim and a false one.
  async canReissue() {
    return false;
  }
}

const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[working]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/WorkingRole
`;
const configurationAt = (
  revision: number,
  ini = rawIni,
): ActiveConfiguration => {
  const graph = resolveConfiguration(parseIni(ini));
  return {
    schemaVersion: 1,
    rawIni: ini,
    revision,
    graph,
    diagnostics: graph.diagnostics,
  };
};
const slot = (name: string): IdentitySlotKey =>
  extractIdentitySlotKey(`https://${name}.us-east-1.console.aws.amazon.com/`)!;
const sourceKey = slot("source-slot");
const targetKey = slot("target-slot");
const basisKey = slot("basis-slot");
const guestKey = slot("guest-slot");
const strayKey = slot("stray-slot");
const identityOf = (
  accountId: string,
  principal: string,
): ObservedIdentity => ({ accountId, accountName: null, principal });
const listRow = (key: IdentitySlotKey, identity: ObservedIdentity) => ({
  slotKey: key,
  identity,
  isCurrent: key === sourceKey,
  expiresAt: null,
});
const snapshot = (): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 100,
  current: listRow(
    sourceKey,
    identityOf("111111111111", "arn:aws:iam::111111111111:role/MainRole"),
  ),
  otherSessions: [
    listRow(
      targetKey,
      identityOf("222222222222", "arn:aws:iam::222222222222:role/WorkingRole"),
    ),
    // The session a role was assumed FROM: an IAM user, which no profile names.
    listRow(
      basisKey,
      identityOf("111111111111", "arn:aws:iam::111111111111:user/reader"),
    ),
    // Linked to the basis by AWS's naming convention alone — the role session
    // name is the user's name — and by nothing this extension recorded.
    listRow(
      guestKey,
      identityOf(
        "333333333333",
        "arn:aws:sts::333333333333:assumed-role/GuestRole/reader",
      ),
    ),
    // Named by a profile the configuration in force no longer declares.
    listRow(
      strayKey,
      identityOf("333333333333", "arn:aws:iam::333333333333:role/StrayRole"),
    ),
  ],
  awsReportedSessionCount: 5,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

const harness = () => {
  let activeValue: ActiveConfiguration = configurationAt(4);
  const configuration = new ConfigurationService({
    read: async () => structuredClone(activeValue),
    write: async (value) => {
      activeValue = structuredClone(value);
    },
  });
  const sessions = new SessionService(new SessionReconciler());
  sessions.observe(
    snapshot(),
    [sourceKey, targetKey, basisKey, guestKey, strayKey].map((key, index) => ({
      id: index + 1,
      url: `https://${key.split("|")[1]}.us-east-1.console.aws.amazon.com/`,
    })),
    Object.values(activeValue.graph.profilesByName),
    activeValue.revision,
  );
  const recordOf = (key: IdentitySlotKey): AwsSessionRecord =>
    sessions.records().find((record) => record.identitySlotKey === key)!;
  const name = (key: IdentitySlotKey, profileName: string) => {
    const record = recordOf(key);
    record.matchedProfileName = profileName;
    record.matchConfidence = "confirmed";
  };
  name(sourceKey, "credential");
  name(targetKey, "working");
  name(strayKey, "gone");
  const target = recordOf(targetKey);
  target.originalProvenance = "managed_role";
  target.credentialOrigin = "switch";
  target.credentialSourceSlotKey = sourceKey;
  target.credentialSourceProfileName = "credential";
  const local = new MemoryArea();
  const ephemeral = new MemoryArea();
  const recoveries = new ChromeStorageRecoveryRepository(
    ephemeral as unknown as chrome.storage.StorageArea,
  );
  const actions = new ChromeStorageLifecycleActionRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const settings = new ChromeStorageUiSettingsRepository(
    local as unknown as chrome.storage.StorageArea,
  );
  const browser = new SilentBrowser();
  let now = 1_000;
  let sequence = 0;
  const coordinator = new SessionLifecycleCoordinator(
    configuration,
    sessions,
    new ChromeStorageLifecycleRepository(
      local as unknown as chrome.storage.StorageArea,
    ),
    recoveries,
    actions,
    settings,
    browser,
    () => now,
    () => `token-${++sequence}`,
  );
  return {
    coordinator,
    sessions,
    browser,
    recordOf,
    settings,
    seedRecovery: async (
      over: Partial<PendingRecovery> = {},
      host = "target-slot",
    ) => {
      const key = over.targetIdentitySlotKey ?? targetKey;
      const record = sessions
        .records()
        .find((item) => item.identitySlotKey === key);
      const recovery: PendingRecovery = {
        ...createRecovery({
          operationId: "recovery-1",
          tabId: 7,
          targetProfileName: "working",
          targetIdentitySlotKey: key,
          generationBefore: record?.generation ?? 1,
          activationEpochBefore: record?.activationEpoch ?? 1,
          returnUrl: `https://${host}.us-east-1.console.aws.amazon.com/`,
          capturedAt: now,
        }),
        ...over,
      };
      await recoveries.write({ recoveries: [recovery], tabs: [] }, now);
      return recovery;
    },
    setNow: (value: number) => {
      now = value;
    },
    setActive: (value: ActiveConfiguration) => {
      activeValue = value;
    },
    // Everything a refused act must not have moved.
    world: () =>
      JSON.stringify([sessions.records(), local.value, ephemeral.value]),
  };
};

const rowOf = async (h: ReturnType<typeof harness>, key: IdentitySlotKey) => {
  const view = await h.coordinator.sessionView("popup", fromRegularWindow);
  return view.rows.find((row) => row.rowId === key)!;
};
const commandOf = async (
  h: ReturnType<typeof harness>,
  key: IdentitySlotKey,
  kind: "START_SIGN_OUT" | "START_HARD_REACTIVATION",
) => (await rowOf(h, key)).commands.find((command) => command.kind === kind)!;

const claimFor = (
  h: ReturnType<typeof harness>,
  kind: "START_SIGN_OUT" | "START_HARD_REACTIVATION",
  target: IdentitySlotKey,
  source: IdentitySlotKey | null,
): SessionViewCapabilityClaim => ({
  senderContext: "popup",
  kind,
  target: sessionInstanceRef(h.recordOf(target)),
  source: source === null ? null : sessionInstanceRef(h.recordOf(source)),
});

// THE ROW-BOUND ACT THAT NEEDS A NAME AND A SOURCE: bringing back a session
// AWS reports as inactive, which is posted from the session it came from.
const reactivatable = () => {
  const h = harness();
  h.recordOf(targetKey).status = "inactive";
  return h;
};

describe("the rows a session view is made of", () => {
  it("puts a declined plan at the top", async () => {
    const h = harness();
    const stray = await rowOf(h, strayKey);
    expect(stray.route).toBe("detached");
    expect(stray.parent).toBeNull();
    const basis = await rowOf(h, basisKey);
    expect(basis.route).toBe("detached");
    expect(basis.parent).toBeNull();
  });

  it("draws them in the order the tree decided", async () => {
    const h = harness();
    const { rows } = await h.coordinator.sessionView(
      "popup",
      fromRegularWindow,
    );
    expect(rows.map((row) => row.rowId)).toEqual([
      ...sessionTreeOf(h.sessions.records()).keys(),
    ]);
  });

  it("indents nobody on a reading of AWS's naming, and offers nothing on one", async () => {
    const h = harness();
    // The tree draws this edge — the role session name is the user's name —
    // and the plan refuses it. Only the plan reaches a row.
    expect(
      sessionTreeOf(h.sessions.records()).get(guestKey)?.parentSlotKey,
    ).toBe(basisKey);
    const guest = await rowOf(h, guestKey);
    expect(guest.parent).toBeNull();
    expect(guest.commands.map((command) => command.kind)).toEqual([
      "START_SIGN_OUT",
    ]);
    // The recorded edge is a different matter: that one the plan accepts.
    expect((await rowOf(h, targetKey)).parent?.identitySlotKey).toBe(sourceKey);
  });
});

describe("a capability over a session", () => {
  it("signs out a role session no profile names", async () => {
    const h = harness();
    const guest = await rowOf(h, guestKey);
    expect(guest.profileName).toBeNull();
    const command = guest.commands.find(
      (item) => item.kind === "START_SIGN_OUT",
    )!;
    const authorized = await h.coordinator.authorizeSessionViewCommand(
      command.actionId,
      claimFor(h, "START_SIGN_OUT", guestKey, null),
      fromRegularWindow,
    );
    expect(authorized.ok).toBe(true);
    if (!authorized.ok) return;
    expect(authorized.binding.target).toEqual(
      sessionInstanceRef(h.recordOf(guestKey)),
    );
    // Nothing in the token is a profile. That is what makes the row above
    // possible at all — see the 実測 in `session-view-capability`.
    expect(Object.keys(authorized.binding)).not.toContain("profileName");
  });

  // THE BASIS IS DRAWN AND CANNOT BE LEFT.
  //
  // Not naming a profile is not what withholds the act — the row above proves
  // that. What withholds it is the identity: an IAM user is the sign-in this
  // browser rests on, and "sign out" of it is signing out of AWS, which this
  // extension has no business doing on a button press beside a role.
  it("draws the basis and offers no act on it", async () => {
    const h = harness();
    const basis = await rowOf(h, basisKey);
    expect(basis.profileName).toBeNull();
    expect(basis.commands).toEqual([]);
  });

  it("refuses when any one bound thing has moved, and touches nothing", async () => {
    const cases: Array<{
      changing: string;
      refusal: string;
      arrange: (h: ReturnType<typeof harness>) => void | Promise<void>;
      claim?: (h: ReturnType<typeof harness>) => SessionViewCapabilityClaim;
    }> = [
      {
        changing: "sender",
        refusal: "sender",
        arrange: () => undefined,
        claim: (h) => ({
          ...claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
          senderContext: "options",
        }),
      },
      {
        changing: "kind",
        refusal: "kind",
        arrange: () => undefined,
        claim: (h) => ({
          ...claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
          kind: "START_SIGN_OUT",
        }),
      },
      {
        changing: "target ref",
        refusal: "target",
        arrange: () => undefined,
        claim: (h) => ({
          ...claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
          target: { identitySlotKey: targetKey, activationEpoch: 99 },
        }),
      },
      {
        changing: "source ref",
        refusal: "source",
        arrange: () => undefined,
        claim: (h) => ({
          ...claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
          source: null,
        }),
      },
      {
        changing: "activation",
        refusal: "activation",
        arrange: (h) => {
          h.recordOf(targetKey).activationEpoch += 1;
        },
      },
      {
        changing: "generation",
        refusal: "generation",
        arrange: (h) => {
          h.recordOf(targetKey).generation += 1;
        },
      },
      {
        changing: "status",
        refusal: "status",
        arrange: (h) => {
          h.recordOf(targetKey).status = "expired";
        },
      },
      {
        changing: "route",
        refusal: "route",
        arrange: (h) => {
          // The session it would be posted from is gone, so the plan declines.
          h.recordOf(sourceKey).status = "ended";
        },
      },
      {
        changing: "configuration",
        refusal: "configuration",
        arrange: (h) => {
          h.setActive(configurationAt(5));
        },
      },
      {
        changing: "expiry",
        refusal: "token-expired",
        arrange: (h) => {
          h.setNow(1_000 + 6 * 60 * 1000);
        },
      },
      {
        changing: "used",
        refusal: "unknown-token",
        arrange: async (h) => {
          const command = await commandOf(
            h,
            targetKey,
            "START_HARD_REACTIVATION",
          );
          await h.coordinator.authorizeSessionViewCommand(
            command.actionId,
            claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
            fromRegularWindow,
          );
        },
      },
    ];
    for (const item of cases) {
      const h = reactivatable();
      const command = await commandOf(h, targetKey, "START_HARD_REACTIVATION");
      const claim =
        item.claim?.(h) ??
        claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey);
      await item.arrange(h);
      const before = h.world();
      const calls = h.browser.calls;
      const authorized = await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claim,
        fromRegularWindow,
      );
      expect(authorized, item.changing).toEqual({
        ok: false,
        refusal: item.refusal,
      });
      expect(h.browser.calls, item.changing).toBe(calls);
      expect(h.world(), item.changing).toBe(before);
    }
  });

  it("asks the plan again at the moment of the act", async () => {
    const h = reactivatable();
    const command = await commandOf(h, targetKey, "START_HARD_REACTIVATION");
    // The profile the row was drawn for is no longer one an entry can be made
    // from. The token was minted before that was true.
    h.setActive(
      configurationAt(
        6,
        `[credential]
aws_account_id = 111111111111
role_name = MainRole
`,
      ),
    );
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "route" });
  });

  it("lets at most one of two simultaneous redemptions through", async () => {
    const h = reactivatable();
    const command = await commandOf(h, targetKey, "START_HARD_REACTIVATION");
    const claim = claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey);
    const answers = await Promise.all([
      h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claim,
        fromRegularWindow,
      ),
      h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claim,
        fromRegularWindow,
      ),
    ]);
    expect(answers.filter((answer) => answer.ok)).toHaveLength(1);
  });

  it("does not hand the same token back after the act failed", async () => {
    const h = reactivatable();
    const command = await commandOf(h, targetKey, "START_HARD_REACTIVATION");
    h.recordOf(targetKey).status = "expired";
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "status" });
    h.recordOf(targetKey).status = "inactive";
    // Whatever went wrong, the way on is a fresh list — by then the answer may
    // be a different one.
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "unknown-token" });
  });
});

// A RECOVERY IS NOT AN INCARNATION OF A SESSION.
//
// It has an id, a state that moves and a deadline of its own, so it is a
// section of its own — and a token over one binds the operation as well as the
// session, because "finish this by hand" and "it has already been finished" are
// the same slot at two different moments.
describe("a recovery beside the row it names", () => {
  it("is a section of its own, and never an edge in the tree", async () => {
    const h = harness();
    await h.seedRecovery({
      state: "manual_fallback",
      failureCode: "AWS_STATE_UNCONFIRMED",
    });
    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    const recovery = view.recoveries.find(
      (item) => item.targetRowId === targetKey,
    )!;
    expect(recovery.commands.map((command) => command.kind)).toEqual([
      "SHOW_MANUAL_RECOVERY",
    ]);
    // The row it is drawn beside still says the plan's parent, and only that.
    const row = view.rows.find((item) => item.rowId === targetKey)!;
    expect(row.parent?.identitySlotKey).toBe(sourceKey);
    expect(row.commands.map((command) => command.kind)).not.toContain(
      "SHOW_MANUAL_RECOVERY",
    );
    // And no row anywhere gained a parent because a recovery names it.
    expect(
      view.rows.filter(
        (item) => item.parent?.identitySlotKey === recovery.targetRowId,
      ),
    ).toEqual([]);
  });

  it("is refused once the operation has moved on", async () => {
    const h = harness();
    const seeded = await h.seedRecovery();
    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    const command = view.recoveries
      .find((item) => item.targetRowId === targetKey)!
      .commands.find((item) => item.kind === "RETURN_TO_WORKING_ROLE")!;
    // The same recovery, one step further along. Everything about the SESSION
    // is unchanged, which is exactly why binding the session alone was not
    // enough.
    await h.seedRecovery({
      ...seeded,
      state: "manual_fallback",
      failureCode: "AWS_STATE_UNCONFIRMED",
    });
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        {
          senderContext: "popup",
          kind: "RETURN_TO_WORKING_ROLE",
          target: sessionInstanceRef(h.recordOf(targetKey)),
          source: null,
        },
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "recovery-moved" });
  });

  it("does not take the sessions with it when it cannot be drawn", async () => {
    const h = harness();
    // A recovery for a slot that holds nothing this list draws.
    await h.seedRecovery(
      {
        targetIdentitySlotKey: slot("nowhere"),
        state: "manual_fallback",
        failureCode: "AWS_STATE_UNCONFIRMED",
      },
      "nowhere",
    );
    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    expect(view.recoveries).toEqual([]);
    expect(view.rows.length).toBeGreaterThan(0);
  });
});

// THE SETTING IS A SETTING ABOUT ACTING, so it is read where acts are minted
// and again where they are spent. Between the two the reader may have turned it
// off, and a token already in their hands is what it has to stop.
describe("when the reader has turned the automation off", () => {
  const disabled = {
    ...DEFAULT_UI_SETTINGS,
    lifecycleAutomationEnabled: false,
  };

  it("still says what is running, and offers nothing on it", async () => {
    const h = harness();
    await h.settings.write(disabled);
    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    expect(view.rows.length).toBeGreaterThan(0);
    expect(view.rows.flatMap((row) => row.commands)).toEqual([]);
  });

  it("refuses a token minted while it was still on", async () => {
    const h = reactivatable();
    const command = await commandOf(h, targetKey, "START_HARD_REACTIVATION");
    await h.settings.write(disabled);
    const before = h.world();
    expect(
      await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claimFor(h, "START_HARD_REACTIVATION", targetKey, sourceKey),
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "automation-disabled" });
    expect(h.browser.calls).toBe(0);
    expect(h.world()).toBe(before);
  });
});

// THE OLD WIRE IS GONE, and the way it is gone is that nothing answers it.
describe("what is left of the window this replaced", () => {
  it("has no handler to reach", () => {
    expect(
      parseSessionViewRequest({
        protocolVersion: 1,
        requestId: "view-1",
        type: "GET_LIFECYCLE_ACTIONS",
        payload: {},
      }),
    ).toBeNull();
  });

  it("says so rather than serving a request of the wrong version", () => {
    expect(
      parseSessionViewRequest({
        protocolVersion: 1,
        requestId: "view-1",
        windowId: 11,
        type: "GET_SESSION_VIEW",
        payload: {},
      }),
    ).toEqual({ kind: "unsupported-version", requestId: "view-1" });
  });
});
