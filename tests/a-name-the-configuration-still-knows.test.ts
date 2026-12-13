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
import type { EntryDecisionRecord } from "../src/domain/entry-decision-log";
import { createRecovery, type PendingRecovery } from "../src/domain/lifecycle";
import {
  ChromeStorageLifecycleActionRepository,
  ChromeStorageLifecycleRepository,
  ChromeStorageRecoveryRepository,
} from "../src/infrastructure/lifecycle-repository";
import { ChromeStorageUiSettingsRepository } from "../src/infrastructure/ui-settings-repository";
import {
  sessionViewLabelOf,
  type SessionViewRow,
} from "../src/shared/session-view-messages";
import { fromRegularWindow } from "./verified-windows";

// A NAME THE CONFIGURATION STILL KNOWS IS A NAME.
//
// 実測 2026-08-26, on a browser holding eight sessions against 1534 profiles:
// four rows read `profile — (unknown)  route detached (identity-unresolved)`
// with a complete ARN printed on the line below each of them. Every one of
// those identities was declared exactly once in the configuration the reader
// was looking at.
//
// The cause was not the guess being removed from the evidence — that was right,
// and `Attribution` still refuses to move on one. It was that the reading of
// the CURRENT configuration never reached the entry: the row's name, its route
// and its acts were all taken from the confirmed name alone, so a session the
// extension could name lost all three at once.
//
// What is fixed here is the whole path, in one table, because the four answers
// have to agree: the row's label, the route, the acts offered, and what happens
// to a token when the configuration moves underneath it.

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
}

// Every door to AWS, counted. A refused act must reach none of them — a
// coordinator that opened a dialog and then reported a refusal would satisfy
// any assertion made about its return value alone.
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
  // Not counted: asking whether the issuer WOULD answer mints nothing and
  // writes nothing, and no route can be decided without it.
  async canReissue() {
    return false;
  }
}

// TWO PROFILES OF ONE ROLE ARE DECLARED ON PURPOSE (`twin-a` / `twin-b`). That
// is what `ambiguous` is, and it is a configuration people really write — the
// same role reached through two different sources.
const rawIni = `[credential]
aws_account_id = 111111111111
role_name = MainRole

[named]
source_profile = credential
role_arn = arn:aws:iam::222222222222:role/NamedRole

[guessed]
source_profile = credential
role_arn = arn:aws:iam::333333333333:role/GuessedRole

[twin-a]
source_profile = credential
role_arn = arn:aws:iam::444444444444:role/TwinRole

[twin-b]
source_profile = credential
role_arn = arn:aws:iam::444444444444:role/TwinRole

[renamed]
source_profile = credential
role_arn = arn:aws:iam::555555555555:role/RenamedRole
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
const confirmedKey = slot("confirmed-slot");
const inferredKey = slot("inferred-slot");
const ambiguousKey = slot("ambiguous-slot");
const unknownKey = slot("unknown-slot");
const renamedKey = slot("renamed-slot");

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
const identities: Array<[IdentitySlotKey, ObservedIdentity]> = [
  [
    sourceKey,
    identityOf("111111111111", "arn:aws:iam::111111111111:role/MainRole"),
  ],
  [
    confirmedKey,
    identityOf("222222222222", "arn:aws:iam::222222222222:role/NamedRole"),
  ],
  [
    inferredKey,
    identityOf("333333333333", "arn:aws:iam::333333333333:role/GuessedRole"),
  ],
  [
    ambiguousKey,
    identityOf("444444444444", "arn:aws:iam::444444444444:role/TwinRole"),
  ],
  // Declared nowhere at all: the only shape `identity-unresolved` is left for.
  [
    unknownKey,
    identityOf("666666666666", "arn:aws:iam::666666666666:role/StrangerRole"),
  ],
  [
    renamedKey,
    identityOf("555555555555", "arn:aws:iam::555555555555:role/RenamedRole"),
  ],
];

const snapshot = (): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 100,
  current: listRow(sourceKey, identities[0][1]),
  otherSessions: identities
    .slice(1)
    .map(([key, identity]) => listRow(key, identity)),
  awsReportedSessionCount: identities.length,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

const harness = () => {
  let activeValue = configurationAt(4);
  const configuration = new ConfigurationService({
    read: async () => structuredClone(activeValue),
    write: async (value) => {
      activeValue = structuredClone(value);
    },
  });
  const sessions = new SessionService(new SessionReconciler());
  sessions.observe(
    snapshot(),
    identities.map(([key], index) => ({
      id: index + 1,
      url: `https://${key.split("|")[1]}.us-east-1.console.aws.amazon.com/`,
    })),
    Object.values(activeValue.graph.profilesByName),
    activeValue.revision,
  );
  const recordOf = (key: IdentitySlotKey): AwsSessionRecord =>
    sessions.records().find((record) => record.identitySlotKey === key)!;
  const confirm = (key: IdentitySlotKey, profileName: string) => {
    const record = recordOf(key);
    record.matchedProfileName = profileName;
    record.matchConfidence = "confirmed";
  };
  confirm(sourceKey, "credential");
  confirm(confirmedKey, "named");
  // The evidence named this one, and the configuration has since dropped that
  // name while keeping a profile for the same identity under another. The
  // history and the way in are two different answers from here on.
  confirm(renamedKey, "was-called-this");
  // Every session below the source was reached from it, so the route that is
  // being asserted is the one a switch actually takes.
  for (const key of [
    confirmedKey,
    inferredKey,
    ambiguousKey,
    unknownKey,
    renamedKey,
  ]) {
    const record = recordOf(key);
    record.originalProvenance = "managed_role";
    record.credentialOrigin = "switch";
    record.credentialSourceSlotKey = sourceKey;
    record.credentialSourceProfileName = "credential";
  }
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
  const now = 1_000;
  let sequence = 0;
  let decisions: ReadonlyArray<EntryDecisionRecord> = [];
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
    () => null,
    () => undefined,
    (recorded) => {
      decisions = recorded;
    },
  );
  return {
    coordinator,
    sessions,
    browser,
    recordOf,
    // WHY A PLAN DECLINED, read where it is written down for a state report.
    declineReasonOf: (key: IdentitySlotKey) =>
      decisions.find((item) => item.target.identitySlotKey === key)
        ?.declineReason,
    setActive: (value: ActiveConfiguration) => {
      activeValue = value;
    },
    seedRecovery: async (key: IdentitySlotKey, profileName: string) => {
      const record = recordOf(key);
      const recovery: PendingRecovery = createRecovery({
        operationId: "recovery-1",
        tabId: 7,
        targetProfileName: profileName,
        targetIdentitySlotKey: key,
        generationBefore: record.generation,
        activationEpochBefore: record.activationEpoch,
        returnUrl: `https://${key.split("|")[1]}.us-east-1.console.aws.amazon.com/`,
        capturedAt: now,
      });
      await recoveries.write({ recoveries: [recovery], tabs: [] }, now);
      return recovery;
    },
    // Everything a refused act must not have moved.
    world: () =>
      JSON.stringify([sessions.records(), local.value, ephemeral.value]),
  };
};

type Harness = ReturnType<typeof harness>;

const rowsOf = async (
  h: Harness,
): Promise<Map<IdentitySlotKey, SessionViewRow>> =>
  new Map(
    (await h.coordinator.sessionView("popup", fromRegularWindow)).rows.map(
      (row) => [row.rowId, row],
    ),
  );

const claimFor = (
  h: Harness,
  kind: "START_SIGN_OUT" | "START_HARD_REACTIVATION",
  target: IdentitySlotKey,
  source: IdentitySlotKey | null,
): SessionViewCapabilityClaim => ({
  senderContext: "popup",
  kind,
  target: sessionInstanceRef(h.recordOf(target)),
  source: source === null ? null : sessionInstanceRef(h.recordOf(source)),
});

// THE FIVE ANSWERS, IN ONE TABLE.
//
// One table rather than five tests because the point is that the four columns
// AGREE. Splitting them is how the label came to say one thing and the route
// another for as long as it did.
describe("what the configuration in force makes of a session", () => {
  const expected: Array<{
    what: string;
    key: IdentitySlotKey;
    profileName: string | null;
    entryProfileName: string | null;
    resolution: SessionViewRow["resolution"];
    route: SessionViewRow["route"];
    declineReason: EntryDecisionRecord["declineReason"];
    commands: string[];
    label: string;
  }> = [
    {
      what: "confirmed",
      key: confirmedKey,
      profileName: "named",
      entryProfileName: "named",
      resolution: "confirmed-current",
      route: "from-session",
      declineReason: null,
      commands: ["START_SIGN_OUT"],
      label: "named",
    },
    {
      what: "unique inferred",
      key: inferredKey,
      // The evidence never named it, and the row is NOT blank: the name comes
      // from the configuration and the row says so — see `resolution`.
      profileName: null,
      entryProfileName: "guessed",
      resolution: "unique-identity-match",
      route: "from-session",
      declineReason: null,
      commands: ["START_SIGN_OUT"],
      label: "guessed",
    },
    {
      what: "ambiguous",
      key: ambiguousKey,
      profileName: null,
      entryProfileName: null,
      resolution: "ambiguous",
      route: "detached",
      // Not `identity-unresolved`. Two profiles answer; which one the reader
      // meant is the thing nobody here may choose.
      declineReason: "profile-ambiguous",
      commands: ["START_SIGN_OUT"],
      label: "444444444444 / TwinRole",
    },
    {
      what: "none",
      key: unknownKey,
      profileName: null,
      entryProfileName: null,
      resolution: "none",
      route: "detached",
      declineReason: "identity-unresolved",
      commands: ["START_SIGN_OUT"],
      label: "666666666666 / StrangerRole",
    },
    {
      what: "removed confirmed name, unique current route",
      key: renamedKey,
      // BOTH ARE KEPT. The history is what this session was; the entry is what
      // it would be made through now, and they are different strings.
      profileName: "was-called-this",
      entryProfileName: "renamed",
      resolution: "unique-identity-match",
      route: "from-session",
      declineReason: null,
      commands: ["START_SIGN_OUT"],
      label: "was-called-this",
    },
  ];

  it("says the same thing in the label, the route and the acts", async () => {
    const h = harness();
    const rows = await rowsOf(h);
    for (const item of expected) {
      const row = rows.get(item.key)!;
      expect(
        {
          what: item.what,
          profileName: row.profileName,
          entryProfileName: row.entryProfileName,
          resolution: row.resolution,
          route: row.route,
          declineReason: h.declineReasonOf(item.key),
          commands: row.commands.map((command) => command.kind),
          label: sessionViewLabelOf(row),
        },
        item.what,
      ).toEqual({
        what: item.what,
        profileName: item.profileName,
        entryProfileName: item.entryProfileName,
        resolution: item.resolution,
        route: item.route,
        declineReason: item.declineReason,
        commands: item.commands,
        label: item.label,
      });
    }
  });

  // The one sentence the reader is owed, and the reason it was worth a decline
  // reason of its own: "we could not tell which" and "we have never heard of
  // this" send them to two different places.
  it("keeps identity-unresolved for the row with no candidate at all", async () => {
    const h = harness();
    const rows = await rowsOf(h);
    expect(
      [...rows.keys()].filter(
        (key) => h.declineReasonOf(key) === "identity-unresolved",
      ),
    ).toEqual([unknownKey]);
  });
});

describe("a capability over a session the configuration named", () => {
  it("is bound to the resolved profile and re-resolves it at the act", async () => {
    const h = harness();
    h.recordOf(inferredKey).status = "inactive";
    const rows = await rowsOf(h);
    const command = rows
      .get(inferredKey)!
      .commands.find((item) => item.kind === "START_HARD_REACTIVATION")!;

    const authorized = await h.coordinator.authorizeSessionViewCommand(
      command.actionId,
      claimFor(h, "START_HARD_REACTIVATION", inferredKey, sourceKey),
      fromRegularWindow,
    );

    expect(authorized.ok).toBe(true);
    if (!authorized.ok) return;
    expect(authorized.binding.entry).toEqual({
      basis: "unique-identity-match",
      entryProfileName: "guessed",
    });
  });

  // THE CONFIGURATION MOVED BETWEEN THE ROW AND THE PRESS, and it moved in the
  // one way nothing else in the token would catch: the same revision, the same
  // route, the same session — and a different profile answering to the
  // identity. Only re-running the resolver sees it.
  it("refuses, and touches nothing, when the resolution moved under the token", async () => {
    const h = harness();
    h.recordOf(inferredKey).status = "inactive";
    const rows = await rowsOf(h);
    const command = rows
      .get(inferredKey)!
      .commands.find((item) => item.kind === "START_HARD_REACTIVATION")!;
    h.setActive(
      configurationAt(4, rawIni.replace("[guessed]", "[guessed-elsewhere]")),
    );
    const before = h.world();
    const calls = h.browser.calls;

    expect(
      await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claimFor(h, "START_HARD_REACTIVATION", inferredKey, sourceKey),
        fromRegularWindow,
      ),
    ).toEqual({ ok: false, refusal: "entry-profile" });
    expect(h.browser.calls).toBe(calls);
    expect(h.world()).toBe(before);
  });

  // THE ACT ITSELF, and not only the token. Resolving the profile again at the
  // act was one of two places the confirmed name was still being demanded: the
  // other is the lookup that turns a profile back into the session it applies
  // to, and an inferred session failed that one with `TARGET_UNSAFE` after
  // being offered the button. Both read the resolver now.
  it("carries out the act on a session only the configuration names", async () => {
    const h = harness();
    h.recordOf(inferredKey).status = "inactive";
    const rows = await rowsOf(h);
    const command = rows
      .get(inferredKey)!
      .commands.find((item) => item.kind === "START_HARD_REACTIVATION")!;
    const authorized = await h.coordinator.authorizeSessionViewCommand(
      command.actionId,
      claimFor(h, "START_HARD_REACTIVATION", inferredKey, sourceKey),
      fromRegularWindow,
    );
    expect(authorized.ok).toBe(true);
    if (!authorized.ok) return;

    const result = await h.coordinator.runSessionViewCommand(
      authorized.binding,
      null,
    );

    // AN OPERATION AGAINST THE RESOLVED PROFILE. `TARGET_UNSAFE` is the answer
    // this used to give instead — "no session of that profile is held" — about
    // the very session whose row had just offered the button.
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect({
      kind: result.operation?.kind,
      profile: result.operation?.targetProfileName,
      slot: result.operation?.targetIdentitySlotKey,
    }).toEqual({
      kind: "hard_renewal",
      profile: "guessed",
      slot: inferredKey,
    });
  });

  // SIGNING OUT ENDS THE SESSION IN A SLOT, and the slot is known. Putting the
  // profile resolution in front of it is what took the act off every session no
  // profile named — the fault this whole file is about, in its other half.
  it("puts no profile in front of a sign-out", async () => {
    const h = harness();
    const rows = await rowsOf(h);
    for (const key of [unknownKey, ambiguousKey]) {
      const row = rows.get(key)!;
      expect(row.entryProfileName, key).toBeNull();
      const command = row.commands.find(
        (item) => item.kind === "START_SIGN_OUT",
      )!;
      const authorized = await h.coordinator.authorizeSessionViewCommand(
        command.actionId,
        claimFor(h, "START_SIGN_OUT", key, null),
        fromRegularWindow,
      );
      expect(authorized.ok, key).toBe(true);
      if (!authorized.ok) return;
      expect(authorized.binding.entry, key).toBeNull();
    }
  });

  // A RECOVERY'S AUTHORITY IS ITS OWN OPERATION. It names the profile it is for
  // and it outlives whatever the slot's attribution does — which is the
  // situation it exists for, so the session's resolution may not gate it.
  it("gates a recovery on its operation and not on the session's resolution", async () => {
    const h = harness();
    const recovery = await h.seedRecovery(unknownKey, "named");
    const view = await h.coordinator.sessionView("popup", fromRegularWindow);
    const row = view.recoveries.find(
      (item) => item.targetRowId === unknownKey,
    )!;
    // The session in that slot resolves to nothing at all, and the recovery is
    // still offered — under the profile the OPERATION names, which is read back
    // from the store and never from the row.
    expect((await rowsOf(h)).get(unknownKey)!.entryProfileName).toBeNull();
    expect(row.commands.map((item) => item.kind)).toEqual([
      "RETURN_TO_WORKING_ROLE",
    ]);
    expect(recovery.targetProfileName).toBe("named");
  });
});
