import { afterEach, describe, expect, it, vi } from "vitest";

// The seam this file exists for.
//
// `renewInPlace` changes which sessions AWS lists, and it does so WITHOUT a
// navigation — one request from the worker, answered in milliseconds. Every
// other act that changes the list navigates, which is why the shared listing
// source is allowed to remember an answer for two seconds without an
// invalidation hook.
//
// So the renewal is the one caller that has to forget. When it did not, the
// observation that followed it read the list from before the renewal, recorded
// the OLD expiry, and the successor was then scheduled for a time already past
// — measured live on 2026-08-04, twice, before the cause was found.
//
// The unit below is deliberately narrow: it asserts the call, because the call
// is the whole fix and it lives at a seam no other test crosses.
const renew = vi.fn();
vi.mock("../src/background/console-protocols", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../src/background/console-protocols")
    >();
  return {
    ...actual,
    PrismConsoleSessions: class {
      renew = renew;
    },
  };
});

const { ChromeRenewalBrowser } = await import(
  "../src/background/message-router"
);

const listed = {
  kind: "listed" as const,
  sessions: [
    {
      differentiator: "210987654321-kbggs2rx",
      principalArn:
        "arn:aws:sts::210987654321:assumed-role/ReadOnlyAccess/alice",
      accountAlias: "example-alias",
      expiresAt: 2_000_000,
      sessionId: "e44c3e3f",
      authenticatedAt: 1_000_000,
    },
  ],
};

const input = {
  sourceIdentitySlotKey: "console.aws.amazon.com|210987654321-3bkvcrl5",
  targetIdentitySlotKey: "console.aws.amazon.com|210987654321-kbggs2rx",
  accountRef: "210987654321",
  roleName: "ReadOnlyAccess",
  displayName: null,
  color: null,
} as const;

const listingStub = () => {
  const forgotten: number[] = [];
  return {
    forgotten,
    read: async () => listed,
    forget: () => {
      forgotten.push(1);
    },
  };
};

afterEach(() => {
  renew.mockReset();
});

// This adapter cannot be built without an issuer: renewing an issued session
// IS issuing it again. Nothing here exercises that path, so it answers plainly.
const issuesAgain = async () => ({ ok: true });

describe("renewing in place and the remembered session list", () => {
  it("forgets the remembered list once the renewal is accepted", async () => {
    renew.mockResolvedValue({ ok: true, renewedAt: 1_500_000 });
    const listing = listingStub();
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      issuesAgain,
    );

    await browser.renewInPlace({ ...input });

    expect(listing.forgotten).toHaveLength(1);
  });

  // Nothing changed, so nothing is stale. Forgetting anyway would spend a round
  // trip to AWS for every refusal, which is the cost the burst window exists to
  // avoid in the first place.
  it("keeps the remembered list when the renewal was refused", async () => {
    renew.mockResolvedValue({ ok: false, code: "CONSOLE_SWITCH_REFUSED" });
    const listing = listingStub();
    const browser = new ChromeRenewalBrowser(
      async () => null,
      listing,
      issuesAgain,
    );

    await browser.renewInPlace({ ...input });

    expect(listing.forgotten).toEqual([]);
  });

  // A single-session Console has no such request at all, and `renewInPlace`
  // declines before asking. There is no list to forget either.
  it("declines, and forgets nothing, when there is no list", async () => {
    const forgotten: number[] = [];
    const browser = new ChromeRenewalBrowser(
      async () => null,
      {
        read: async () => ({ kind: "absent" as const }),
        forget: () => {
          forgotten.push(1);
        },
      },
      issuesAgain,
    );

    expect(await browser.renewInPlace({ ...input })).toBeNull();
    expect(renew).not.toHaveBeenCalled();
    expect(forgotten).toEqual([]);
  });
});
