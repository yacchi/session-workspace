import { describe, expect, it } from "vitest";
import {
  AwsSessionRegistry,
  SINGLE_CONSOLE_SESSION_KEY,
  type AwsSessionSnapshot,
  type IdentitySlotKey,
} from "../src/domain/session";
import { SessionReconciler } from "../src/application/session-reconciler";

const slot = (name: string) =>
  `console.aws.amazon.com|${name}` as IdentitySlotKey;
const identity = {
  accountId: "210987654321",
  accountName: "example-alias",
  principal: "arn:aws:sts::210987654321:assumed-role/R/alice",
};
const enumerating = (keys: IdentitySlotKey[]): AwsSessionSnapshot => ({
  adapterVersion: 1,
  observedAt: 1_000,
  current: null,
  otherSessions: keys.map((slotKey) => ({
    slotKey,
    identity,
    isCurrent: false,
    expiresAt: null,
  })),
  awsReportedSessionCount: keys.length,
  canAddIdentity: true,
  multiSessionState: "enabled",
  enumerated: true,
  diagnostics: [],
});

describe("a session AWS does not hold", () => {
  // Measured 2026-08-02: a `~single` record minted from a plain-host Console
  // URL during the redirect to its slot host stayed `active` for the lifetime
  // of the browser. It had no tab, so no expiry dialog could ever reach it, and
  // `status` had no value meaning "gone, cause unknown" — so nothing could end
  // it. It was counted, labelled and offered as a switch source throughout.
  it("ends, without claiming to know why", () => {
    const reconciler = new SessionReconciler();
    reconciler.registry.observe({
      key: SINGLE_CONSOLE_SESSION_KEY,
      identity: identity,
      observedAt: Date.now(),
    });
    reconciler.reconcile([], enumerating([slot("real")]), []);

    const stuck = reconciler
      .records()
      .find((r) => r.identitySlotKey === SINGLE_CONSOLE_SESSION_KEY);
    expect(stuck?.status).toBe("ended");
    // Not `expired` and not `inactive`: both of those say WHY, and the list
    // does not.
    expect(stuck?.expirationSource).toBe("unknown");
  });

  it("is not ended on a snapshot that did not enumerate", () => {
    const reconciler = new SessionReconciler();
    reconciler.registry.observe({
      key: slot("a"),
      identity: identity,
      observedAt: Date.now(),
    });
    reconciler.reconcile([], { ...enumerating([]), enumerated: false }, []);
    expect(reconciler.records()[0].status).toBe("active");
  });

  it("is not ended when nothing enumerated at all", () => {
    const reconciler = new SessionReconciler();
    reconciler.registry.observe({
      key: slot("a"),
      identity: identity,
      observedAt: Date.now(),
    });
    reconciler.reconcile([], null, []);
    expect(reconciler.records()[0].status).toBe("active");
  });

  // A listing is a moment's answer, and the burst window means a switch can be
  // read against a list taken just before it. `expired` is sticky on purpose —
  // it is evidence-backed. This is not.
  it("comes back when AWS lists it again", () => {
    const reconciler = new SessionReconciler();
    reconciler.registry.observe({
      key: slot("a"),
      identity: identity,
      observedAt: Date.now(),
    });
    reconciler.reconcile([], enumerating([]), []);
    expect(reconciler.records()[0].status).toBe("ended");

    reconciler.reconcile([], enumerating([slot("a")]), []);
    expect(reconciler.records()[0].status).toBe("active");
  });

  it("leaves evidence-backed states alone", () => {
    const registry = new AwsSessionRegistry();
    registry.observe({
      key: slot("expired"),
      identity: identity,
      observedAt: Date.now(),
    });
    registry.markExpired(slot("expired"), 5);
    const reconciler = new SessionReconciler(registry);

    reconciler.reconcile([], enumerating([]), []);

    expect(
      reconciler.records().find((r) => r.identitySlotKey === slot("expired"))
        ?.status,
    ).toBe("expired");
  });

  it("reports the disagreement once, then has nothing left to disagree about", () => {
    const seen: string[] = [];
    const reconciler = new SessionReconciler(undefined, (drift) => {
      for (const item of drift) seen.push(item.kind);
    });
    reconciler.registry.observe({
      key: slot("a"),
      identity: identity,
      observedAt: Date.now(),
    });

    reconciler.reconcile([], enumerating([]), []);
    reconciler.reconcile([], enumerating([]), []);
    reconciler.reconcile([], enumerating([]), []);

    expect(seen).toEqual(["believed-active-but-unlisted"]);
  });
});
