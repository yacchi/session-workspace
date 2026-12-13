import { describe, expect, it } from "vitest";
import {
  findSessionDrift,
  presenceOf,
  SESSION_DRIFT_DIAGNOSTIC_CODE,
  witnessConsoleKind,
  witnessRenewal,
  type SessionDriftKind,
} from "../src/domain/session-drift";
import {
  createProviderDiagnosticEvent,
  validateProviderDiagnosticEvent,
} from "../src/domain/provider-diagnostics";
import type {
  IdentitySlotKey,
  ObservedSessionRow,
  AwsSessionRecord,
  AwsSessionSnapshot,
} from "../src/domain/session";

const slot = (name: string) =>
  `console.aws.amazon.com|${name}` as IdentitySlotKey;
const identity = {
  accountId: "210987654321",
  accountName: null,
  principal: "arn:aws:sts::210987654321:assumed-role/R/alice",
};
const record = (
  key: IdentitySlotKey,
  status: AwsSessionRecord["status"],
): AwsSessionRecord =>
  ({
    identitySlotKey: key,
    identity,
    status,
  }) as AwsSessionRecord;
const snapshot = (
  keys: IdentitySlotKey[],
  enumerated: boolean,
): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 1,
  current: keys[0]
    ? { slotKey: keys[0], identity, isCurrent: true, expiresAt: null }
    : null,
  otherSessions: keys.slice(1).map((key) => ({
    slotKey: key,
    identity,
    isCurrent: false,
    expiresAt: null,
  })),
  awsReportedSessionCount: keys.length,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated,
  diagnostics: [],
});

describe("what AWS holds, against what the extension believes", () => {
  it("says nothing about presence when the snapshot did not enumerate", () => {
    const found = findSessionDrift(
      [record(slot("a"), "active")],
      snapshot([slot("b")], false),
    );
    expect(found).toEqual([]);
    expect(presenceOf(slot("a"), snapshot([slot("b")], false))).toBe("unknown");
  });

  it("finds a session the extension still believes in that AWS does not hold", () => {
    expect(
      findSessionDrift(
        [record(slot("here"), "active"), record(slot("gone"), "active")],
        snapshot([slot("here")], true),
      ),
    ).toEqual([
      {
        kind: "believed-active-but-unlisted",
        identitySlotKey: slot("gone"),
        status: "active",
      },
    ]);
  });

  it("finds a session the extension wrote off that AWS still holds", () => {
    expect(
      findSessionDrift(
        [record(slot("back"), "expired")],
        snapshot([slot("back")], true),
      ),
    ).toEqual([
      {
        kind: "believed-ended-but-listed",
        identitySlotKey: slot("back"),
        status: "expired",
      },
    ]);
    expect(
      findSessionDrift(
        [record(slot("back"), "inactive")],
        snapshot([slot("back")], true),
      )[0].kind,
    ).toBe("believed-ended-but-listed");
  });

  // AWS KEEPS LISTING A SESSION AFTER ITS OWN EXPIRY, and that is the list
  // saying what the slot last held — not a disagreement with it. 実測
  // 2026-08-24: seven records, all past the expiry AWS published, all still
  // enumerated, and this witness fired for every one of them on every reconcile
  // — seventy times in one run, and by the time anybody read the durable ring
  // it was the only thing in it.
  it("says nothing about a session AWS's own expiry accounts for", () => {
    const lapsed = {
      ...record(slot("back"), "expired"),
      expiresAt: 500,
      expirationSource: "exact",
    } as AwsSessionRecord;

    expect(
      findSessionDrift([lapsed], snapshot([slot("back")], true), 600),
    ).toEqual([]);
    // And still says so while the session should still be alive: a slot listed
    // with time left, written off by something nobody saw, is the case this
    // witness was built for.
    expect(
      findSessionDrift([lapsed], snapshot([slot("back")], true), 400)[0].kind,
    ).toBe("believed-ended-but-listed");
  });

  it("finds a session AWS holds that the extension never saw", () => {
    expect(findSessionDrift([], snapshot([slot("unseen")], true))).toEqual([
      {
        kind: "listed-without-record",
        identitySlotKey: slot("unseen"),
        status: null,
      },
    ]);
  });

  it("is silent when belief and AWS agree", () => {
    expect(
      findSessionDrift(
        [record(slot("a"), "active"), record(slot("b"), "active")],
        snapshot([slot("a"), slot("b")], true),
      ),
    ).toEqual([]);
  });

  // A record kept only so an expired session's recovery provenance survives is
  // not a disagreement about what AWS holds — it is bookkeeping, and AWS was
  // never going to list it.
  it("ignores records that are retention rather than belief", () => {
    expect(
      findSessionDrift([record(slot("old"), "stale")], snapshot([], true)),
    ).toEqual([]);
  });

  // Measured in a real browser: the ring refuses a code that is not
  // SCREAMING_SNAKE, the refusal is swallowed by the `catch` that keeps
  // diagnostics from blocking a flow, and the drift was recorded nowhere while
  // every unit test passed.
  it("names each drift in a code the diagnostics ring will accept", () => {
    // Every kind, so a witness added later cannot reach the ring under a name
    // the ring drops — which is silence exactly where a witness is supposed to
    // speak.
    const kinds: SessionDriftKind[] = [
      "believed-active-but-unlisted",
      "believed-ended-but-listed",
      "listed-without-record",
      "outlives-its-basis",
      "renewal-left-session-unchanged",
      "renewal-moved-the-slot",
      "console-kind-disagreement",
    ];
    for (const kind of kinds) {
      const code = SESSION_DRIFT_DIAGNOSTIC_CODE[kind];
      expect(code).toMatch(/^[A-Z][A-Z0-9_]{0,99}$/);
      expect(
        validateProviderDiagnosticEvent(
          createProviderDiagnosticEvent({
            at: 1,
            providerId: "session-registry",
            area: "session",
            level: "info",
            code,
            detail: { status: "active" },
          }),
        ),
      ).toBe(true);
    }
    expect(Object.keys(SESSION_DRIFT_DIAGNOSTIC_CODE).sort()).toEqual(
      [...kinds].sort(),
    );
  });

  it("reads presence straight off an enumerating snapshot", () => {
    const enumerated = snapshot([slot("a")], true);
    expect(presenceOf(slot("a"), enumerated)).toBe("listed");
    expect(presenceOf(slot("b"), enumerated)).toBe("unlisted");
  });
});

// WITNESSES, not deciders.
//
// Each is a second, independent way of seeing something the extension already
// decided from AWS's list, so that a change to that list shows up as a
// disagreement instead of as silence. The rule they all follow is that a witness
// RECORDS and never overrides: letting the weaker source decide would mean a
// broken witness breaking a working decision.
describe("The witnesses that only get to disagree", () => {
  const witnessed =
    "console.aws.amazon.com|210987654321-abcd1234" as IdentitySlotKey;
  const row = (over: Partial<ObservedSessionRow> = {}): ObservedSessionRow => ({
    slotKey: witnessed,
    identity: {
      accountId: null,
      accountName: null,
      principal: "arn:aws:sts::210987654321:assumed-role/R/alice",
    },
    isCurrent: false,
    expiresAt: 4_000_000,
    sessionId: "before",
    authenticatedAt: 4_000_000 - 60 * 60 * 1000,
    ...over,
  });

  // NOTHING OUTLASTS THE SIGN-IN IT WAS MADE FROM.
  //
  // Measured twice, 2026-08-22 and 2026-08-24, to the second: a switched
  // session expired one second before the basis it was switched from.
  //
  // This replaced a witness that checked for exactly one hour. The hour was
  // never the role's — it was the basis's, and an Identity Center basis is one.
  // An IAM-user basis runs twelve, so the hour witness fired on every session
  // of such a browser, on every pass. **A witness that always speaks says
  // nothing**, and one measured ring was 32 of 36 entries of it.
  describe("a session against the one it was made from", () => {
    const basisKey =
      "console.aws.amazon.com|210987654321-basis000" as IdentitySlotKey;
    const switchedRow = (over: Partial<ObservedSessionRow> = {}) => row(over);
    const basisRow = (expiresAt: number | null): ObservedSessionRow => ({
      ...row(),
      slotKey: basisKey,
      expiresAt,
      sessionId: "basis",
    });
    const snapshotOf = (
      switchedOver: Partial<ObservedSessionRow>,
      basisExpiresAt: number | null,
    ) => ({
      adapterVersion: 1 as const,
      observedAt: 1,
      current: switchedRow(switchedOver),
      otherSessions: [basisRow(basisExpiresAt)],
      awsReportedSessionCount: 2,
      canAddIdentity: true,
      multiSessionState: "enabled" as const,
      enumerated: true,
      diagnostics: [],
    });
    // Records for BOTH slots, so an unrecorded listed session — its own, older
    // disagreement — is not what the assertions are reading.
    const switched = {
      ...record(witnessed, "active"),
      credentialSourceSlotKey: basisKey,
    } as AwsSessionRecord;
    const tracked = [switched, record(basisKey, "active")];

    it("says nothing while it ends before its basis does", () => {
      expect(
        findSessionDrift(tracked, snapshotOf({}, 4_000_000 + 1_000)),
      ).toEqual([]);
    });

    // The measured case exactly: one second inside the basis.
    it("says nothing at one second inside", () => {
      expect(
        findSessionDrift(
          tracked,
          snapshotOf({ expiresAt: 4_000_000 - 1_000 }, 4_000_000),
        ),
      ).toEqual([]);
    });

    it("disagrees when it would outlast its basis", () => {
      expect(
        findSessionDrift(
          tracked,
          snapshotOf({ expiresAt: 4_000_000 + 600_000 }, 4_000_000),
        ),
      ).toMatchObject([{ kind: "outlives-its-basis" }]);
    });

    // Both numbers come from the same list, so there is no clock between them.
    // The slack is for rounding, and nothing else.
    it("allows a minute of rounding before it says so", () => {
      expect(
        findSessionDrift(
          tracked,
          snapshotOf({ expiresAt: 4_000_000 + 30_000 }, 4_000_000),
        ),
      ).toEqual([]);
    });

    // Absent is not agreement.
    it("says nothing when AWS did not send the basis's expiry", () => {
      expect(findSessionDrift(tracked, snapshotOf({}, null))).toEqual([]);
    });

    // Written off, and kept only for its provenance. Reporting it again on
    // every pass is the noise this witness was made to stop.
    it("says nothing about a session it has written off", () => {
      expect(
        findSessionDrift(
          [
            { ...switched, status: "ended" } as AwsSessionRecord,
            record(basisKey, "active"),
          ],
          snapshotOf({ expiresAt: 4_000_000 + 600_000 }, 4_000_000),
        ),
      ).toEqual([]);
    });

    // A session the extension did not open has no basis to be measured
    // against. Taking one from the list would compare two independent sign-ins.
    it("says nothing about a session whose origin it does not know", () => {
      expect(
        findSessionDrift(
          [record(witnessed, "active"), record(basisKey, "active")],
          snapshotOf({ expiresAt: 4_000_000 + 600_000 }, 4_000_000),
        ),
      ).toEqual([]);
    });
  });

  describe("a renewal", () => {
    // A 200 says the request was accepted. A different id in the same slot is
    // what says a session was replaced.
    it("is witnessed by the session id changing", () => {
      expect(
        witnessRenewal(witnessed, row(), row({ sessionId: "after" })),
      ).toEqual([]);
    });

    it("disagrees when the same session is still there", () => {
      expect(
        witnessRenewal(witnessed, row(), row({ sessionId: "before" })),
      ).toMatchObject([{ kind: "renewal-left-session-unchanged" }]);
    });

    // Measured: the slot is keyed by the identity, so this should be impossible.
    // If it becomes possible the reader is left on a hostname whose session is
    // gone, and nothing else here would notice.
    it("disagrees when the role is no longer in that slot", () => {
      expect(witnessRenewal(witnessed, row(), null)).toMatchObject([
        { kind: "renewal-moved-the-slot" },
      ]);
    });

    it("says nothing when there is no id to compare", () => {
      expect(
        witnessRenewal(witnessed, row({ sessionId: null }), row()),
      ).toEqual([]);
    });
  });

  describe("which Console this is", () => {
    // The defect this exists for: the list said multi-session and an unprefixed
    // tab was taken as evidence of the opposite, so the switch went out as a
    // legacy form POST. That would announce itself here.
    it("disagrees when the tabs say the other Console", () => {
      expect(witnessConsoleKind("multi", false)).toMatchObject([
        { kind: "console-kind-disagreement", identitySlotKey: null },
      ]);
    });

    // THE OTHER DIRECTION, and the one that now matters most: AWS answers 404
    // — "there is no list because there is one session" — while every Console
    // tab carries a slot label. The extension refuses everything for
    // MULTI_SESSION_DISABLED, and the reader is looking at a multi-session
    // Console. This is exactly what the witness is for, and it was untested.
    it("disagrees when the list says one session and the tabs are slotted", () => {
      expect(witnessConsoleKind("single", true)).toMatchObject([
        { kind: "console-kind-disagreement", identitySlotKey: null },
      ]);
    });

    it("says nothing when it agrees", () => {
      expect(witnessConsoleKind("multi", true)).toEqual([]);
      expect(witnessConsoleKind("single", false)).toEqual([]);
    });

    // No opinion is never a disagreement. A browser with no Console tab open has
    // nothing to say about which Console it is.
    it("says nothing when the witness has no opinion", () => {
      expect(witnessConsoleKind("multi", null)).toEqual([]);
    });

    // Nothing was decided, so there is nothing to disagree with.
    it("says nothing when AWS did not answer at all", () => {
      expect(witnessConsoleKind("unknown", false)).toEqual([]);
    });
  });
});
