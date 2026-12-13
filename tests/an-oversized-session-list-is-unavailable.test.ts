import { afterEach, describe, expect, it } from "vitest";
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

const streamed = (text: string, status: number): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    }),
    { status },
  );

const oversized = " ".repeat(70_000) + JSON.stringify(body);

describe("an oversized session list answer", () => {
  afterEach(() => reportSlowSessionListsTo(() => undefined));

  it("is unavailable and reported, even when it would parse as a valid list", async () => {
    const reported: Array<[string, number]> = [];
    reportSlowSessionListsTo((code, elapsedMs) =>
      reported.push([code, elapsedMs]),
    );
    let t = 1_000;
    const source = sourceWith(
      async () => {
        t = 1_250;
        return streamed(oversized, 200);
      },
      () => t,
    );

    expect(await source.read()).toEqual({ kind: "unavailable" });
    expect(reported).toEqual([["CONSOLE_SESSION_LIST_TOO_LARGE", 250]]);
  });

  it("is unavailable without a report when the body is not a list", async () => {
    const reported: Array<[string, number]> = [];
    reportSlowSessionListsTo((code, elapsedMs) =>
      reported.push([code, elapsedMs]),
    );
    const source = sourceWith(async () => streamed("not json", 200));

    expect(await source.read()).toEqual({ kind: "unavailable" });
    expect(reported).toEqual([]);
  });

  it("is absent without a report when a 404 body is oversized", async () => {
    const reported: Array<[string, number]> = [];
    reportSlowSessionListsTo((code, elapsedMs) =>
      reported.push([code, elapsedMs]),
    );
    const source = sourceWith(async () => streamed(oversized, 404));

    expect(await source.read()).toEqual({ kind: "absent" });
    expect(reported).toEqual([]);
  });
});
