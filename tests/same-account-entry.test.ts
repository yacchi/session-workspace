import { describe, expect, it } from "vitest";

import {
  accountOfSlotHost,
  sameAccountDecisionFor,
  slotMoves,
} from "../src/domain/same-account-entry";
import { withSessionDifferentiator } from "../src/domain/console-switch";
import type { AwsSessionRecord } from "../src/domain/session";

const record = (
  slot: string,
  accountId: string | null,
  status: AwsSessionRecord["status"] = "active",
): AwsSessionRecord => ({
  identitySlotKey: `console.aws.amazon.com|${slot}`,
  originalProvenance: "unknown",
  generation: 1,
  activationEpoch: 1,
  sessionId: null,
  identityObservedAt: 0,
  incarnationAt: 0,
  pendingContinuityBoundary: null,
  identity: {
    accountId,
    accountName: null,
    principal: `arn:aws:sts::${accountId ?? "000000000000"}:assumed-role/Role/who`,
  },
  matchedProfileName: null,
  matchConfidence: "unknown",
  credentialSourceProfileName: null,
  credentialSourceSlotKey: null,
  credentialSourceActivationEpoch: null,
  credentialOrigin: "switch",
  transitionId: null,
  tabIds: [1],
  arrivalOrdinal: 1,
  firstObservedAt: 1,
  lastObservedAt: 1,
  lastRefreshedAt: null,
  lastDeactivatedAt: null,
  confirmedAssumedAt: null,
  expiresAt: null,
  expirationSource: "unknown",
  status,
});

const here = record("111111111111-aaaa", "111111111111");

describe("moving between roles of the account already on screen", () => {
  it("replaces the session the reader is looking at, and only that one", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: here.identitySlotKey,
        currentAccountRef: here.identity.accountId,
        targetAccountRef: "111111111111",
      }),
    ).toEqual({ kind: "replace", slotKey: here.identitySlotKey });
  });

  // The whole point of the option is that it can be turned off, and off has to
  // mean the behaviour that was there before it existed.
  it("adds, as it always did, when the reader chose add", () => {
    expect(
      sameAccountDecisionFor({
        entry: "add",
        currentSlotKey: here.identitySlotKey,
        currentAccountRef: here.identity.accountId,
        targetAccountRef: "111111111111",
      }),
    ).toEqual({ kind: "add" });
  });

  // Another account is another place. Being in one is no licence to close it.
  it("adds when the role is in a different account from the tab in front", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: here.identitySlotKey,
        currentAccountRef: here.identity.accountId,
        targetAccountRef: "222222222222",
      }),
    ).toEqual({ kind: "add" });
  });

  // A tab that is not a Console session — the options page, a blank tab, a
  // Console the extension has not observed — gives nothing to replace.
  it("adds when the tab in front holds no session", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: null,
        currentAccountRef: "111111111111",
        targetAccountRef: "111111111111",
      }),
    ).toEqual({ kind: "add" });
  });

  // NOT KNOWING IS NOT MATCHING. An account the extension never observed is not
  // a different account, but it is not this one either, and signing a session
  // out on a guess is the one mistake this must never make.
  it("adds when the session's account was never observed", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: "console.aws.amazon.com|unknown-cccc",
        currentAccountRef: null,
        targetAccountRef: "111111111111",
      }),
    ).toEqual({ kind: "add" });
  });

  // A TAB ON A SLOT THAT IS ALREADY GONE is still the tab in front of them, and
  // moving is still what they meant.
  //
  // The surface deciding this reads the tab, not the registry: it cannot know
  // whether AWS still holds that session, and it does not need to. Signing out
  // a slot that has already ended does nothing, the switch proceeds as any
  // other, and their dead pages get carried to the live session — which is
  // better than leaving them on a hostname nobody answers.
  it("still moves when the session behind the tab has already ended", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: "console.aws.amazon.com|111111111111-gone",
        currentAccountRef: "111111111111",
        targetAccountRef: "111111111111",
      }),
    ).toEqual({
      kind: "replace",
      slotKey: "console.aws.amazon.com|111111111111-gone",
    });
  });

  // "ask" is a question for the surface, not an answer. The decision function
  // reports what a replacement WOULD be so the dialog can name it; choosing is
  // the reader's.
  it("reports the candidate while the preference is to ask", () => {
    expect(
      sameAccountDecisionFor({
        entry: "ask",
        currentSlotKey: here.identitySlotKey,
        currentAccountRef: here.identity.accountId,
        targetAccountRef: "111111111111",
      }),
    ).toEqual({ kind: "replace", slotKey: here.identitySlotKey });
  });
});

describe("carrying the reader's tabs to the session that replaced theirs", () => {
  const rewrite = withSessionDifferentiator;

  it("keeps the path, the query and the fragment, and changes only the slot", () => {
    expect(
      slotMoves(
        [
          {
            id: 1,
            url: "https://111111111111-aaaa.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:v=3",
          },
        ],
        "111111111111-bbbb",
        rewrite,
      ),
    ).toEqual([
      {
        id: 1,
        url: "https://111111111111-bbbb.ap-northeast-1.console.aws.amazon.com/ec2/home?region=ap-northeast-1#Instances:v=3",
      },
    ]);
  });

  // Every tab of the slot. One moved and the rest left behind would point them
  // at a hostname whose session has just been signed out.
  it("moves every tab it was given", () => {
    const moves = slotMoves(
      [
        {
          id: 1,
          url: "https://111111111111-aaaa.ap-northeast-1.console.aws.amazon.com/ec2/home",
        },
        {
          id: 2,
          url: "https://111111111111-aaaa.us-east-1.console.aws.amazon.com/s3/buckets",
        },
      ],
      "111111111111-bbbb",
      rewrite,
    );
    expect(moves.map((move) => move.id)).toEqual([1, 2]);
    expect(moves[1].url).toContain("us-east-1");
    expect(moves[1].url).toContain("/s3/buckets");
  });

  // A URL with no slot label to replace, or one this does not understand, is
  // left alone. Sending somebody to a guess is worse than leaving them.
  it("leaves alone a tab it cannot rewrite", () => {
    expect(
      slotMoves(
        [
          {
            id: 1,
            url: "https://ap-northeast-1.console.aws.amazon.com/ec2/home",
          },
          { id: 2, url: "https://example.invalid/whatever" },
        ],
        "111111111111-bbbb",
        rewrite,
      ),
    ).toEqual([]);
  });

  // Already there. Navigating a tab to the URL it is on reloads it, which for a
  // reader mid-form is the very cost this feature exists to avoid.
  it("does not move a tab that is already on the destination slot", () => {
    expect(
      slotMoves(
        [
          {
            id: 1,
            url: "https://111111111111-bbbb.ap-northeast-1.console.aws.amazon.com/ec2/home",
          },
        ],
        "111111111111-bbbb",
        rewrite,
      ),
    ).toEqual([]);
  });
});

describe("knowing beforehand that the move cannot be made", () => {
  // Replacing signs the reader's session out FIRST — that is what keeps the
  // count from growing, and it is what they agreed to. So a switch that then
  // fails leaves them on a slot nobody holds. The likeliest cause is the
  // plainest: the session the switch is posted from has expired. That is
  // observable, and discovering it by trying is not good enough.
  it("refuses before anything is destroyed when the posting session is gone", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: here.identitySlotKey,
        currentAccountRef: here.identity.accountId,
        targetAccountRef: "111111111111",
        postingSessionHeld: false,
      }),
    ).toEqual({ kind: "blocked", reason: "posting-session-gone" });
  });

  // An ordinary switch that would fail costs the reader a click and an error.
  // It is theirs to attempt and AWS's to refuse, and nothing of theirs is spent
  // finding out — so a gone posting session must not stop it.
  it("still adds when the posting session is gone but nothing would be replaced", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: here.identitySlotKey,
        currentAccountRef: here.identity.accountId,
        targetAccountRef: "222222222222",
        postingSessionHeld: false,
      }),
    ).toEqual({ kind: "add" });
  });

  // NOT LOOKED IS NOT GONE. A check nobody ran must not block a move that would
  // have worked — the same rule the account match already keeps.
  it("proceeds when nobody has checked whether the posting session is held", () => {
    expect(
      sameAccountDecisionFor({
        entry: "replace",
        currentSlotKey: here.identitySlotKey,
        currentAccountRef: here.identity.accountId,
        targetAccountRef: "111111111111",
        postingSessionHeld: null,
      }),
    ).toEqual({ kind: "replace", slotKey: here.identitySlotKey });
  });
});

describe("reading the account out of the tab in front of the reader", () => {
  it("takes it from the slot label the hostname carries", () => {
    expect(
      accountOfSlotHost(
        "https://111111111111-aaaa.ap-northeast-1.console.aws.amazon.com/ec2/home",
      ),
    ).toBe("111111111111");
  });

  // A Console with no slot label says nothing about which account it is, and a
  // guess is what would close the wrong session.
  it("says nothing for a Console without a slot label", () => {
    expect(
      accountOfSlotHost(
        "https://ap-northeast-1.console.aws.amazon.com/ec2/home",
      ),
    ).toBeNull();
  });

  it("says nothing for a page that is not a Console at all", () => {
    expect(accountOfSlotHost("https://example.invalid/whatever")).toBeNull();
    expect(accountOfSlotHost("chrome-extension://abc/options.html")).toBeNull();
  });

  // The single-session Console keeps one session and no slot label; `~single`
  // is the extension's own name for it, not an account.
  it("says nothing for the single-session Console", () => {
    expect(
      accountOfSlotHost("https://ap-northeast-1.console.aws.amazon.com/"),
    ).toBeNull();
  });
});
