import { describe, expect, it } from "vitest";
import { verifyWindowRealm } from "../src/domain/browsing-realm";
import { parseSessionViewRequest } from "../src/shared/session-view-messages";
import {
  capabilityRefusal,
  type SessionViewCapabilityBinding,
  type SessionViewCapabilityClaim,
  type SessionViewCapabilityWorld,
} from "../src/application/session-view-capability";

// WHICH COOKIE JAR THE READER IS LOOKING AT, and who is allowed to say.
//
// One spanning service worker serves both realms and its `fetch` carries the
// regular jar, so every session this extension has recorded is a regular-realm
// session. Handing them to a private window is showing somebody sessions they
// do not have — 実測 2026-08-28.
//
// The window is the authority. The popup names one; this side reads it.

describe("reading the realm off the window the request names", () => {
  it("reads an ordinary window and a private one apart", async () => {
    expect(
      await verifyWindowRealm(11, async () => ({ incognito: false })),
    ).toEqual({ verified: true, realm: "regular", windowId: 11 });
    expect(
      await verifyWindowRealm(12, async () => ({ incognito: true })),
    ).toEqual({ verified: true, realm: "incognito", windowId: 12 });
  });

  // FAIL CLOSED. `chrome.windows.get` rejects for a window that has been
  // closed, and the answer to "which realm was that" is then not "the regular
  // one" — that reading is the whole of the fault this exists for.
  it("stays unverified for a window that is gone", async () => {
    expect(
      await verifyWindowRealm(99, () => Promise.reject(new Error("no window"))),
    ).toEqual({ verified: false });
  });

  // A browser that answers with something that is not a window, or a window
  // that says nothing about its realm. Neither is a regular window.
  it("stays unverified for an answer that names no realm", async () => {
    expect(await verifyWindowRealm(11, async () => null)).toEqual({
      verified: false,
    });
    expect(
      await verifyWindowRealm(11, async () => ({ incognito: "no" })),
    ).toEqual({ verified: false });
  });
});

describe("what a request may say about where it is", () => {
  const request = {
    protocolVersion: 2 as const,
    requestId: "view-1",
    windowId: 11,
    type: "GET_SESSION_VIEW" as const,
    payload: {},
  };

  it("takes a window id and nothing else", () => {
    expect(parseSessionViewRequest(request)?.kind).toBe("request");
    // THE REALM ITSELF HAS NOWHERE TO TRAVEL. A caller that could state it
    // would be deciding what it is allowed to be shown.
    expect(
      parseSessionViewRequest({ ...request, incognito: false }),
    ).toBeNull();
  });

  it("refuses a request that names no window this side could look up", () => {
    expect(
      parseSessionViewRequest({
        protocolVersion: 2,
        requestId: "view-1",
        type: "GET_SESSION_VIEW",
        payload: {},
      }),
    ).toBeNull();
    for (const windowId of [0, -1, 1.5, "11", null])
      expect(parseSessionViewRequest({ ...request, windowId })).toBeNull();
  });
});

// THE ROW WAS DRAWN SOMEWHERE, AND THE ACT IS PRESSED SOMEWHERE.
//
// Both are compared. The bound realm is the one the worker established when it
// drew the row; the world's is the one it established again at the act, and a
// token is spent only where it was minted.
describe("spending a token somewhere else than it was drawn", () => {
  const target = {
    identitySlotKey: "console.aws.amazon.com|slot" as const,
    activationEpoch: 1,
  };
  const binding: SessionViewCapabilityBinding = {
    senderContext: "popup:document:no-tab",
    realm: "regular",
    windowId: 11,
    kind: "START_SIGN_OUT",
    target,
    source: null,
    configurationRevision: 1,
    route: "from-session",
    entry: null,
    status: "active",
    generation: 1,
    recovery: null,
    expiresAt: 1_000,
  };
  const claim: SessionViewCapabilityClaim = {
    senderContext: binding.senderContext,
    kind: binding.kind,
    target,
    source: null,
  };
  const world = (
    origin: SessionViewCapabilityWorld["origin"],
  ): SessionViewCapabilityWorld => ({
    origin,
    automationEnabled: true,
    session: {
      held: true,
      instance: target,
      generation: 1,
      status: "active",
      route: "from-session",
      entry: null,
      configurationRevision: 1,
    },
    recovery: null,
  });

  it("passes in the window it was drawn in", () => {
    expect(
      capabilityRefusal(
        binding,
        claim,
        world({ verified: true, realm: "regular", windowId: 11 }),
        0,
      ),
    ).toBeNull();
  });

  it("refuses the other realm, another window, and a window it could not read", () => {
    expect(
      capabilityRefusal(
        binding,
        claim,
        world({ verified: true, realm: "incognito", windowId: 12 }),
        0,
      ),
    ).toBe("realm");
    expect(
      capabilityRefusal(
        binding,
        claim,
        world({ verified: true, realm: "regular", windowId: 12 }),
        0,
      ),
    ).toBe("window");
    expect(
      capabilityRefusal(binding, claim, world({ verified: false }), 0),
    ).toBe("origin-unverified");
  });
});
