import { describe, expect, it } from "vitest";
import {
  AwsSessionRegistry,
  lapsedByOwnExpiry,
  type AwsSessionRecord,
  type IdentitySlotKey,
} from "../src/domain/session";
import { SessionService } from "../src/application/session-service";

// A SESSION THAT ENDED WITH NOBODY WATCHING.
//
// Until this existed, `expired` could only be reached by observing AWS's own
// dialog on a Console page — one call site, reached only through a tab event
// that had to arrive while the dialog was up. A machine that slept through the
// expiry produced a record that said `active` with an expiry in the past, and
// everything downstream believed it: the popup offered sign-out and renewal on
// a session that was gone, the row showed "0m" left for ever, and the way back
// was never offered because nothing had noticed there was anywhere to come back
// from. 実測 2026-08-24, seven minutes after the fact.
//
// The clock is enough for the two sources that are AWS's own number, and only
// for those. `chained-timer` is this extension's own count from a switch it saw
// confirmed — good enough to schedule against, not good enough to declare a
// session over.

const key = "console.aws.amazon.com|210987654321-kbggs2rx" as IdentitySlotKey;
const other = "console.aws.amazon.com|210987654321-w7ntveq2" as IdentitySlotKey;
const now = 1_785_581_159_000;

const record = (
  overrides: Partial<AwsSessionRecord> = {},
): AwsSessionRecord => ({
  identitySlotKey: key,
  originalProvenance: "unknown",
  generation: 1,
  activationEpoch: 1,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: {
    accountId: "210987654321",
    accountName: "example-alias",
    principal: "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
  },
  matchedProfileName: "example-admin",
  matchConfidence: "confirmed",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "issue",
  transitionId: null,
  tabIds: [7],
  arrivalOrdinal: 1,
  firstObservedAt: now - 3_600_000,
  lastObservedAt: now - 60_000,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: now - 3_600_000,
  expiresAt: now - 1,
  expirationSource: "exact",
  status: "active",
  ...overrides,
});

describe("an expiry that passed while nobody was looking", () => {
  it("is over when AWS's own number says so", () => {
    expect(lapsedByOwnExpiry(record(), now)).toBe(true);
    expect(lapsedByOwnExpiry(record({ expirationSource: "issued" }), now)).toBe(
      true,
    );
  });

  it("is not over at the instant AWS named", () => {
    expect(lapsedByOwnExpiry(record({ expiresAt: now }), now)).toBe(false);
  });

  // The reason this is not simply `expiresAt < now`. A count this extension
  // started is not AWS saying anything, and declaring a session over on it
  // would put the extension's own guess on screen as a fact.
  it("says nothing about an expiry this extension counted itself", () => {
    expect(
      lapsedByOwnExpiry(record({ expirationSource: "chained-timer" }), now),
    ).toBe(false);
    expect(
      lapsedByOwnExpiry(record({ expirationSource: "unknown" }), now),
    ).toBe(false);
  });

  // `ended` MEANS "AWS STOPPED LISTING IT AND NOTHING SAID WHY", and a passed
  // expiry is something saying why. Without this, which status a dead session
  // landed in was a race between the sweep and the reconcile that reads AWS's
  // list — and only one of the two outcomes has a way back. 実測 2026-08-24:
  // two sessions dead seventeen minutes apart, one offered the way back on its
  // page and the other offered nothing, for no reason the reader could see.
  it("also ends one AWS has stopped listing, when its expiry has passed", () => {
    expect(lapsedByOwnExpiry(record({ status: "ended" }), now)).toBe(true);
  });

  // But not one unlisted while its expiry is still in the future: that really
  // has no stated cause — signed out elsewhere, or a slot taken over — and
  // calling it expired would be inventing the reason.
  it("leaves an unlisted session with time left as it found it", () => {
    expect(
      lapsedByOwnExpiry(
        record({ status: "ended", expiresAt: now + 60_000 }),
        now,
      ),
    ).toBe(false);
  });

  it("never revisits a session that already ended for a stated reason", () => {
    for (const status of ["expired", "inactive", "stale"] as const)
      expect(lapsedByOwnExpiry(record({ status }), now)).toBe(false);
  });

  it("keeps the expiry AWS published rather than stamping the moment it noticed", () => {
    const registry = new AwsSessionRegistry();
    registry.replace([record()]);

    const lapsed = registry.lapseExpired(now);

    expect(lapsed.map((item) => item.identitySlotKey)).toEqual([key]);
    // `markExpired` overwrites both, because seeing AWS's dialog IS the
    // observation and the moment of it is all it knows. Here AWS's own number
    // is the better evidence and it is still true.
    expect(lapsed[0].expiresAt).toBe(now - 1);
    expect(lapsed[0].expirationSource).toBe("exact");
    expect(registry.values()[0].status).toBe("expired");
  });

  // RETENTION COUNTS FROM WHEN THE SESSION ENDED, and the sweep must not move
  // that. Stamping the moment the worker woke restarted the one-day clock on
  // every dead session at every wake, so nothing was ever dropped: 実測
  // 2026-08-24, a record 34 hours past its expiry still in the store, and the
  // popup listing it beside two live ones.
  it("does not restart the retention clock every time it looks", () => {
    const registry = new AwsSessionRegistry();
    registry.replace([record()]);

    registry.lapseExpired(now + 60 * 60_000);

    expect(registry.values()[0].lastObservedAt).toBe(now - 1);
  });

  it("leaves alone what has not run out", () => {
    const registry = new AwsSessionRegistry();
    registry.replace([
      record({ identitySlotKey: other, expiresAt: now + 60_000 }),
    ]);

    expect(registry.lapseExpired(now)).toEqual([]);
    expect(registry.values()[0].status).toBe("active");
  });

  // Whoever is told about a lapse is told once. A sweep that answered the same
  // session every time would re-offer the way back on every tab event.
  it("answers each lapse once", () => {
    const registry = new AwsSessionRegistry();
    registry.replace([record()]);

    expect(registry.lapseExpired(now)).toHaveLength(1);
    expect(registry.lapseExpired(now + 1)).toEqual([]);
  });

  // THE OTHER DIRECTION, and it is the same evidence. A slot AWS lists with an
  // expiry that has not passed holds a live session, whatever this decided
  // earlier — and re-issuing fills the SAME slot (実測 2026-08-04), so the
  // record sat at `expired` while the session it described ran for another
  // hour. The reader was told their live session was dead, and the button they
  // were offered minted a third one that was written off just as fast.
  // 実測 2026-08-24, against AWS's own list.
  it("takes a session back when AWS lists it with time left", () => {
    const registry = new AwsSessionRegistry();
    registry.replace([record({ status: "expired" })]);
    const identity = record().identity;

    // Against the real clock, because that is the one `observe` reads: it is
    // told what AWS said, not when the caller thinks it is.
    const seen = registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
      expiresAt: Date.now() + 3_600_000,
    }).record;

    expect(seen.status).toBe("active");
  });

  it("stays written off when the listed expiry has passed too", () => {
    const registry = new AwsSessionRegistry();
    registry.replace([record({ status: "expired" })]);
    const identity = record().identity;

    expect(
      registry.observe({
        key: key,
        identity: identity,
        observedAt: Date.now(),
        allowConfirmedReactivation: false,
        expiresAt: now - 5_000,
      }).record.status,
    ).toBe("expired");
    // And when AWS gives no number at all, which a page never can.
    expect(
      registry.observe({
        key: key,
        identity: identity,
        observedAt: Date.now(),
        allowConfirmedReactivation: false,
        expiresAt: null,
      }).record.status,
    ).toBe("expired");
  });

  // THE SWEEP AS THE WORKER CALLS IT, which is the only way the durable record
  // is written: `serialize` is what saves the registry.
  it("reaches storage through the session service", async () => {
    const stored: AwsSessionRecord[][] = [];
    const service = new SessionService(undefined, {
      read: async () => [record()],
      commit: async (mutate) => {
        const next = mutate([record()]);
        stored.push([...next]);
        return next;
      },
    });

    const lapsed = await service.lapseExpired(now);

    expect(lapsed).toHaveLength(1);
    expect(stored.at(-1)?.[0].status).toBe("expired");
  });
});
