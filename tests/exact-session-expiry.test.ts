import { describe, expect, it } from "vitest";
import {
  AwsSessionRegistry,
  type IdentitySlotKey,
} from "../src/domain/session";
import { snapshotFromSessionListing } from "../src/domain/session-list-snapshot";
import type { ListedSession } from "../src/domain/console-federation";
import { SessionReconciler } from "../src/application/session-reconciler";

const key = "console.aws.amazon.com|210987654321-kbggs2rx" as IdentitySlotKey;
const identity = {
  accountId: "210987654321",
  accountName: "example-alias",
  principal: "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
};
const listed: ListedSession = {
  differentiator: "210987654321-kbggs2rx",
  principalArn: identity.principal,
  accountAlias: "example-alias",
  expiresAt: 1_785_581_159_000,
  sessionId: null,
  authenticatedAt: null,
};

describe("when a session ends, as AWS states it", () => {
  it("carries the listed expiry onto the row", () => {
    const snapshot = snapshotFromSessionListing(
      { kind: "listed", sessions: [listed] },
      null,
      1,
    );
    expect(snapshot?.otherSessions[0].expiresAt).toBe(1_785_581_159_000);
  });

  // The list says when EVERY session it holds ends, including the one the tab
  // is on. The page does not publish that, so the row the page produced is
  // completed from the list rather than left without it.
  it("completes the tab's own row from the entry AWS listed for it", () => {
    const snapshot = snapshotFromSessionListing(
      { kind: "listed", sessions: [listed] },
      { slotKey: key, identity, isCurrent: true, expiresAt: null },
      1,
    );
    expect(snapshot?.current?.expiresAt).toBe(1_785_581_159_000);
    expect(snapshot?.otherSessions).toEqual([]);
  });

  it("leaves the expiry unknown where AWS keeps no list", () => {
    const snapshot = snapshotFromSessionListing(
      { kind: "absent" },
      { slotKey: key, identity, isCurrent: true, expiresAt: null },
      1,
    );
    expect(snapshot?.current?.expiresAt).toBeNull();
  });

  it("records a listed expiry as exact, not as something inferred", () => {
    const registry = new AwsSessionRegistry();
    const record = registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
      expiresAt: 1_785_581_159_000,
    }).record;
    expect(record.expiresAt).toBe(1_785_581_159_000);
    expect(record.expirationSource).toBe("exact");
  });

  it("keeps what it knew when a later observation cannot say", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
      expiresAt: 1_785_581_159_000,
    });
    const again = registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
      expiresAt: null,
    }).record;
    expect(again.expiresAt).toBe(1_785_581_159_000);
    expect(again.expirationSource).toBe("exact");
  });

  it("takes a renewed session's later expiry", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
      expiresAt: 1_785_581_159_000,
    });
    const renewed = registry.observe({
      key: key,
      identity: identity,
      observedAt: Date.now(),
      allowConfirmedReactivation: false,
      expiresAt: 1_785_584_759_000,
    }).record;
    expect(renewed.expiresAt).toBe(1_785_584_759_000);
  });

  // The payoff. `chooseRenewalSchedule` has always preferred
  // `expirationSource === "exact" && expiresAt !== null` and fallen back to a
  // fifty-minute timer started when the switch was confirmed — but NOTHING
  // produced "exact", so the preferred branch was unreachable outside its own
  // unit test (tests/phase5-renewal.test.ts hand-writes the record). AWS states
  // the expiry per session; this is where it reaches a record.
  it("reaches the record through an ordinary reconciliation", () => {
    const reconciler = new SessionReconciler();
    reconciler.reconcile(
      [],
      snapshotFromSessionListing(
        { kind: "listed", sessions: [listed] },
        null,
        1,
      ),
      [],
    );
    const record = reconciler.records()[0];
    expect(record.expiresAt).toBe(1_785_581_159_000);
    expect(record.expirationSource).toBe("exact");
  });
});
