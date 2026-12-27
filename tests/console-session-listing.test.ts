import { describe, expect, it, vi } from "vitest";
import {
  ConsoleSessionListingSource,
  reportSlowSessionListsTo,
} from "../src/infrastructure/console-session-listing";

const body = {
  sessions: [
    {
      differentiator: "210987654321-kbggs2rx",
      principal_arn:
        "arn:aws:sts::210987654321:assumed-role/AdministratorAccess/alice",
      account_alias: "example-alias",
      expiry: 1_785_581_159,
      auth_time: 1_785_577_559,
      session_id: "e44c3e3f",
    },
  ],
};

const sourceWith = (
  fetcher: (url: string, init: RequestInit) => Promise<Response>,
  now: () => number = () => 0,
) => new ConsoleSessionListingSource(fetcher as typeof fetch, now);

describe("asking AWS which sessions this browser holds", () => {
  it("sends the credentials and the CSRF header the endpoint requires", async () => {
    const seen: Array<[string, RequestInit]> = [];
    const source = sourceWith(async (url, init) => {
      seen.push([url, init]);
      return new Response(JSON.stringify(body), { status: 200 });
    });
    await source.read();
    expect(seen[0][0]).toBe("https://signin.aws.amazon.com/sessions/v1/list");
    expect(seen[0][1].credentials).toBe("include");
    expect(
      (seen[0][1].headers as Record<string, string>)["X-CSRF-PROTECTION"],
    ).toBe("1");
  });

  it("reads the sessions AWS listed", async () => {
    const source = sourceWith(
      async () => new Response(JSON.stringify(body), { status: 200 }),
    );
    const listing = await source.read();
    expect(listing).toEqual({
      kind: "listed",
      sessions: [
        {
          differentiator: "210987654321-kbggs2rx",
          principalArn:
            "arn:aws:sts::210987654321:assumed-role/AdministratorAccess/alice",
          accountAlias: "example-alias",
          expiresAt: 1_785_581_159_000,
          // The fixture has carried both all along, and the hour between them
          // is exact: 1785581159 - 1785577559 = 3600.
          sessionId: "e44c3e3f",
          authenticatedAt: 1_785_577_559_000,
        },
      ],
    });
  });

  it("reads a 404 as a browser that has no list because it has one session", async () => {
    const source = sourceWith(async () => new Response("", { status: 404 }));
    expect(await source.read()).toEqual({ kind: "absent" });
  });

  it("says nothing when the request does not land", async () => {
    const source = sourceWith(async () => {
      throw new Error("offline");
    });
    expect(await source.read()).toEqual({ kind: "unavailable" });
  });

  it("says nothing when AWS answers in a shape it has not answered in before", async () => {
    const source = sourceWith(
      async () =>
        new Response(JSON.stringify({ sessions: "many" }), { status: 200 }),
    );
    expect(await source.read()).toEqual({ kind: "unavailable" });
  });

  it("says nothing when AWS refuses", async () => {
    const source = sourceWith(async () => new Response("", { status: 403 }));
    expect(await source.read()).toEqual({ kind: "unavailable" });
  });

  it("asks once for a burst of readers that could not have got different answers", async () => {
    let calls = 0;
    let clock = 1_000;
    const source = sourceWith(
      async () => {
        calls++;
        return new Response(JSON.stringify(body), { status: 200 });
      },
      () => clock,
    );
    await Promise.all([source.read(), source.read()]);
    await source.read();
    expect(calls).toBe(1);
    clock += 2_001;
    await source.read();
    expect(calls).toBe(2);
  });

  it("does not remember an answer that never came", async () => {
    let calls = 0;
    const source = sourceWith(async () => {
      calls++;
      throw new Error("offline");
    });
    await source.read();
    await source.read();
    expect(calls).toBe(2);
  });

  // The burst window assumes everything that changes the list takes longer
  // than the window to happen, because everything that changes the list
  // navigates. Renewing in place does not: it is one request from the worker,
  // answered in milliseconds, and the reader that follows it is the one that
  // records the new expiry. Handed the remembered list, it recorded the old
  // one — and the next renewal was then scheduled for a time already past.
  it("asks again after the answer is forgotten, inside the burst window", async () => {
    let calls = 0;
    const clock = 1_000;
    const source = sourceWith(
      async () => {
        calls++;
        return new Response(JSON.stringify(body), { status: 200 });
      },
      () => clock,
    );
    await source.read();
    await source.read();
    expect(calls).toBe(1);
    source.forget();
    await source.read();
    expect(calls).toBe(2);
  });

  // A read that was already in flight was asked about the world as it was. Its
  // answer still goes to whoever asked — it is not wrong, only old — but
  // remembering it would hand a list from before the change to everybody after
  // it, which is the whole failure this method exists to prevent.
  it("does not remember an answer that was asked before the change", async () => {
    let calls = 0;
    let release = () => {};
    const answered = new Promise<void>((resolve) => {
      release = resolve;
    });
    const clock = 1_000;
    const source = sourceWith(
      async () => {
        calls++;
        await answered;
        return new Response(JSON.stringify(body), { status: 200 });
      },
      () => clock,
    );

    const inFlight = source.read();
    source.forget();
    release();
    expect(await inFlight).toMatchObject({ kind: "listed" });
    expect(calls).toBe(1);

    await source.read();
    expect(calls).toBe(2);
  });
});

// A REQUEST THAT NEVER COMES BACK.
//
// This one carries no permission to be refused, so it answers or the network
// is in the way. Measured 2026-08-04: a ZTNA client put the sign-in host in
// 100.64/10, Chrome called that the local network, and the request waited on a
// permission nobody asked for. It never failed and never returned — and a
// promise that never settles is held as `pending`, so every later read is
// handed the same one and the extension goes silent about everything.
describe("A session list that does not come back", () => {
  const hanging = (): {
    fetcher: typeof fetch;
    aborted: () => boolean;
  } => {
    let aborted = false;
    return {
      aborted: () => aborted,
      fetcher: ((_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => {
            aborted = true;
            reject(new Error("aborted"));
          });
        })) as unknown as typeof fetch,
    };
  };

  it("says it is slow, gives up, and names how long it waited", async () => {
    vi.useFakeTimers();
    const noted: Array<[string, number]> = [];
    const { fetcher, aborted } = hanging();
    let clock = 1_000;
    const listing = new ConsoleSessionListingSource(fetcher, () => clock);
    reportSlowSessionListsTo((code, elapsedMs) => {
      noted.push([code, elapsedMs]);
    });

    const read = listing.read();
    // The clock moves with the timers: the elapsed time reported has to be the
    // time actually waited, not the constant that scheduled the give-up.
    clock += 4_000;
    await vi.advanceTimersByTimeAsync(4_000);
    // Still waiting, and now saying so — the reader has a line before the
    // request is abandoned, not only after.
    expect(noted.map(([code]) => code)).toEqual(["CONSOLE_SESSION_LIST_SLOW"]);

    clock += 11_000;
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await read).toEqual({ kind: "unavailable" });
    expect(aborted()).toBe(true);
    expect(noted[1]).toEqual(["CONSOLE_SESSION_LIST_UNANSWERED", 15_000]);
    vi.useRealTimers();
  });

  it("asks again after forgetting, even while an older request is open", async () => {
    const answers: ((response: Response) => void)[] = [];
    const listing = new ConsoleSessionListingSource(
      (() =>
        new Promise<Response>((resolve) => {
          answers.push(resolve);
        })) as unknown as typeof fetch,
      () => 1_000,
    );
    const before = listing.read();
    listing.forget();
    const after = listing.read();
    expect(answers).toHaveLength(2);

    answers[0]({ status: 404, ok: false } as Response);
    expect(await before).toEqual({ kind: "absent" });
    expect(listing.read()).toBe(after);

    answers[1](new Response(JSON.stringify({ sessions: [] })));
    expect(await after).toEqual({ kind: "listed", sessions: [] });
    expect(await listing.read()).toEqual({ kind: "listed", sessions: [] });
  });

  it("is not still holding the abandoned request when asked again", async () => {
    vi.useFakeTimers();
    reportSlowSessionListsTo(() => undefined);
    const first = hanging();
    const listing = new ConsoleSessionListingSource(first.fetcher, () => 1_000);
    const read = listing.read();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await read).toEqual({ kind: "unavailable" });

    // The wedge this exists to prevent: `pending` outliving the request it
    // held, so the next caller waits on something already given up on.
    let asked = 0;
    const second = new ConsoleSessionListingSource(
      (async () => {
        asked += 1;
        return { status: 404, ok: false } as Response;
      }) as unknown as typeof fetch,
      () => 1_000,
    );
    Object.assign(listing, { fetcher: second });
    expect(await listing.read()).toEqual({ kind: "unavailable" });
    expect(asked).toBe(0);
    vi.useRealTimers();
  });
});

// EVERY SOURCE REPORTS, NOT ONLY THE SHARED ONE.
//
// The cache is per-instance on purpose. The reporter is not: a stalled network
// is one fact about the machine. Measured 2026-08-04 — with the reporter held
// per-instance, a real stall arrived through one of the short-lived sources
// and produced no line at all, which is the silence this exists to end.
describe("Which source says the network is in the way", () => {
  it("is any of them, including one nobody wired", async () => {
    vi.useFakeTimers();
    const noted: string[] = [];
    reportSlowSessionListsTo((code) => {
      noted.push(code);
    });
    // Constructed the way the short-lived witnesses construct theirs: no
    // arguments, nobody holding a reference, nothing wired to it.
    const listing = new ConsoleSessionListingSource(
      ((_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new Error("abort")),
          );
        })) as unknown as typeof fetch,
    );

    const read = listing.read();
    await vi.advanceTimersByTimeAsync(15_000);
    expect(await read).toEqual({ kind: "unavailable" });
    expect(noted).toEqual([
      "CONSOLE_SESSION_LIST_SLOW",
      "CONSOLE_SESSION_LIST_UNANSWERED",
    ]);
    reportSlowSessionListsTo(() => undefined);
    vi.useRealTimers();
  });
});
