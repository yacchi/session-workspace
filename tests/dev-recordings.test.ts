import { afterEach, describe, expect, it, vi } from "vitest";

import {
  installDevRecordings,
  readDevRecordings,
  recordingFor,
  responseFor,
  type DevRecording,
} from "../src/background/dev-recordings";

// ANSWERING WITH BYTES SOMEBODY RECORDED.
//
// What is checked here is the SEAM, and only the seam: does a script reach the
// request it was written for, does an unscripted run still talk to the real
// service, and is a script that was typed wrong refused rather than half
// replayed.
//
// What AWS actually answers is NOT checked here, and cannot be. This
// repository has no way to measure AWS, so a shape written into it would be a
// claim nothing could keep true — passing forever, including on the day it
// stopped being so. The recordings live with the measurements that produced
// them.

const recording = (over: Partial<DevRecording> = {}): DevRecording => ({
  urlIncludes: "/example",
  status: 200,
  contentType: "application/json",
  body: `{"ok":true}`,
  ...over,
});

const stubStorage = (stored: unknown) => {
  vi.stubGlobal("chrome", {
    storage: {
      session: {
        get: async () =>
          stored === undefined ? {} : { "dev.recordings": stored },
      },
    },
  });
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Reading a script a harness wrote", () => {
  it("takes a list of recordings", async () => {
    stubStorage([recording()]);

    await expect(readDevRecordings()).resolves.toEqual([recording()]);
  });

  // Refused WHOLE, not filtered. Half a script is a state nobody recorded, and
  // a harness reading the result would be looking at a browser that exists
  // nowhere.
  it("refuses the whole script when any recording is malformed", async () => {
    stubStorage([recording(), { urlIncludes: "/other", status: 200 }]);

    await expect(readDevRecordings()).resolves.toBeNull();
  });

  it("refuses what is not a script at all", async () => {
    for (const bad of [
      undefined,
      null,
      "recordings",
      {},
      [],
      [recording({ urlIncludes: "" })],
      [recording({ status: 99 })],
      [recording({ status: 1.5 })],
      [recording({ body: 1 as never })],
    ]) {
      stubStorage(bad);
      await expect(readDevRecordings()).resolves.toBeNull();
    }
  });
});

describe("Choosing which recording answers", () => {
  // Order is the only precedence. Nothing scores a match, so a script can put
  // a specific recording ahead of a general one and know which wins.
  it("takes the first whose substring is in the url", () => {
    const specific = recording({ urlIncludes: "/v1/list?scope=all" });
    const general = recording({ urlIncludes: "/v1/list" });

    expect(
      recordingFor([specific, general], "https://x/v1/list?scope=all"),
    ).toBe(specific);
    expect(recordingFor([specific, general], "https://x/v1/list")).toBe(
      general,
    );
  });

  it("answers with nothing when no recording is for this request", () => {
    expect(recordingFor([recording()], "https://x/elsewhere")).toBeNull();
  });
});

describe("The response a recording becomes", () => {
  it("carries the status, the content type and the bytes verbatim", async () => {
    const answer = responseFor(
      recording({
        status: 404,
        contentType: "text/html;charset=UTF-8",
        body: "<!DOCTYPE html><title>Bad Request</title>",
      }),
    );

    expect(answer.status).toBe(404);
    expect(answer.headers.get("content-type")).toBe("text/html;charset=UTF-8");
    await expect(answer.text()).resolves.toBe(
      "<!DOCTYPE html><title>Bad Request</title>",
    );
    // A body that is not JSON has to STAY not-JSON. An error page replayed as
    // an empty object would be a shape no service ever sent.
    await expect(
      responseFor(recording({ body: "not json" })).json(),
    ).rejects.toThrow();
  });
});

describe("What the wrapper does to requests", () => {
  const install = (stored: unknown) => {
    const passed: string[] = [];
    stubStorage(stored);
    vi.stubGlobal("fetch", async (input: unknown) => {
      passed.push(String(input));
      return new Response("real", { status: 299 });
    });
    installDevRecordings();
    return { passed };
  };

  it("answers a recorded request from the script", async () => {
    const { passed } = install([recording({ urlIncludes: "/scripted" })]);

    const answer = await fetch("https://aws.example/scripted");

    expect(answer.status).toBe(200);
    expect(passed).toEqual([]);
  });

  // Everything else is the service's business, and a harness that silenced the
  // rest would be testing a browser that cannot talk to anybody.
  it("leaves every other request alone", async () => {
    const { passed } = install([recording({ urlIncludes: "/scripted" })]);

    const answer = await fetch("https://aws.example/something-else");

    expect(answer.status).toBe(299);
    expect(passed).toEqual(["https://aws.example/something-else"]);
  });

  it("passes everything through when nothing was scripted", async () => {
    const { passed } = install(undefined);

    const answer = await fetch("https://aws.example/scripted");

    expect(answer.status).toBe(299);
    expect(passed).toEqual(["https://aws.example/scripted"]);
  });
});
