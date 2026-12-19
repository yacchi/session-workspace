import { createHmac } from "node:crypto";

import { describe, expect, it, vi } from "vitest";

import {
  AGENT_CHALLENGE_HEADER,
  AGENT_JOB_HEADER,
  AGENT_PROOF_HEADER,
  AGENT_SECRET_HEADER,
} from "../src/application/script-agent-bridge";
import { MAX_MANUAL_INI_CHARS } from "../src/domain/configuration";
import { MAX_SCRIPT_SOURCE_BYTES } from "../src/domain/script";
import {
  createAgentSessionController,
  startAgentSession,
  type AgentHandlers,
  type AgentSessionState,
} from "../src/application/script-agent-session";

const SECRET = "page-secret-for-session-tests-0123456789";
const PROOF = "page-proof-for-session-tests-0123456789ab";

const proofOf = (key: string, message: string): string =>
  createHmac("sha256", key).update(message).digest("base64url");

const helloOk = (call: Call): Response =>
  new Response(null, {
    status: 204,
    headers: {
      [AGENT_PROOF_HEADER]: proofOf(
        PROOF,
        call.headers[AGENT_CHALLENGE_HEADER],
      ),
    },
  });

const withoutHello = (calls: Call[]): Call[] =>
  calls.filter((call) => !call.url.endsWith("/hello"));

interface Call {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | null;
  cache: RequestCache | undefined;
}

interface Timer {
  at: number;
  id: number;
  run: () => void;
}

const flush = (): Promise<void> =>
  new Promise((resolve) => setImmediate(resolve));

const harness = () => {
  let now = 0;
  let nextId = 1;
  let timers: Timer[] = [];
  const calls: Call[] = [];
  let respond: (call: Call) => Promise<Response> = async () =>
    new Response("", { status: 404 });
  let answerHello: (call: Call) => Promise<Response> = async (call) =>
    helloOk(call);

  const setTimer = ((run: () => void, ms: number) => {
    const id = nextId;
    nextId += 1;
    timers.push({ at: now + ms, id, run });
    return id;
  }) as unknown as typeof setTimeout;
  const clearTimer = ((id: number) => {
    timers = timers.filter((timer) => timer.id !== id);
  }) as unknown as typeof clearTimeout;
  const fakeFetch = (async (url: string, init?: RequestInit) => {
    const headers = (init?.headers ?? {}) as Record<string, string>;
    const call: Call = {
      url: String(url),
      method: init?.method ?? "GET",
      headers,
      body: typeof init?.body === "string" ? init.body : null,
      cache: init?.cache,
    };
    calls.push(call);
    if (call.url.endsWith("/hello")) return answerHello(call);
    return respond(call);
  }) as unknown as typeof fetch;

  const advance = async (ms: number): Promise<void> => {
    const target = now + ms;
    for (;;) {
      await flush();
      const due = timers
        .filter((timer) => timer.at <= target)
        .sort((left, right) => left.at - right.at || left.id - right.id)[0];
      if (!due) break;
      timers = timers.filter((timer) => timer !== due);
      now = due.at;
      due.run();
    }
    now = target;
    await flush();
  };

  return {
    calls,
    advance,
    setRespond: (next: (call: Call) => Promise<Response>) => {
      respond = next;
    },
    setHello: (next: (call: Call) => Promise<Response>) => {
      answerHello = next;
    },
    common: {
      fetch: fakeFetch,
      sign: async (key: string, message: string) => proofOf(key, message),
      setTimeout: setTimer,
      clearTimeout: clearTimer,
      now: () => now,
      intervalMs: 500,
      ttlMs: 60 * 60 * 1000,
    },
  };
};

const job = (
  kind: string,
  payload: string,
  id = "job-id-0123456789ab",
): Response =>
  new Response(JSON.stringify({ id, kind, payload }), { status: 200 });

const handlersThat = (
  overrides: Partial<AgentHandlers> = {},
): AgentHandlers => ({
  context: async () => ({ kind: "context", ok: true }),
  inspect: async () => ({ kind: "inspect", ok: true }),
  preview: async () => ({ kind: "preview", ok: true }),
  apply: async () => ({ kind: "apply", ok: true }),
  refresh: async () => ({ kind: "refresh", ok: true }),
  ...overrides,
});

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((done, fail) => {
    resolve = done;
    reject = fail;
  });
  return { promise, resolve, reject };
};

describe("The page's polling session", () => {
  it("says so when the bridge refuses the page, and keeps polling", async () => {
    const h = harness();
    h.setRespond(async () => new Response("", { status: 403 }));
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(0);
    await h.advance(500);
    expect(withoutHello(h.calls)).toHaveLength(2);
    expect(states).toContainEqual({ phase: "refused" });

    session.stop();
  });

  it("polls /next with the secret every interval and stays quiet while nothing listens", async () => {
    const h = harness();
    h.setRespond(async () => {
      throw new TypeError("fetch failed");
    });
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(0);
    expect(h.calls[0].url).toBe("http://127.0.0.1:50123/hello");
    expect(withoutHello(h.calls)).toHaveLength(1);
    expect(withoutHello(h.calls)[0].url).toBe("http://127.0.0.1:50123/next");
    expect(withoutHello(h.calls)[0].headers[AGENT_SECRET_HEADER]).toBe(SECRET);

    await h.advance(499);
    expect(withoutHello(h.calls)).toHaveLength(1);
    await h.advance(1);
    expect(withoutHello(h.calls)).toHaveLength(2);
    expect(states).toEqual([{ phase: "waiting" }]);

    session.stop();
  });

  it("runs one job at a time and polls again at once after the result is posted", async () => {
    const h = harness();
    const pending = deferred<unknown>();
    let served = false;
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && !served) {
        served = true;
        return job("context", "");
      }
      return new Response("", { status: 404 });
    });
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        context: () => pending.promise as Promise<unknown>,
      }),
      onState: () => undefined,
      ...h.common,
    });

    await h.advance(5_000);
    expect(h.calls.filter((call) => call.url.endsWith("/next"))).toHaveLength(
      1,
    );

    pending.resolve({ kind: "context", ok: true });
    await h.advance(0);
    expect(withoutHello(h.calls)[1].url).toBe("http://127.0.0.1:50123/result");
    expect(h.calls.filter((call) => call.url.endsWith("/next"))).toHaveLength(
      2,
    );

    session.stop();
  });

  it("posts the handler's reply as JSON with the secret", async () => {
    const h = harness();
    let served = false;
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && !served) {
        served = true;
        return job(
          "preview",
          JSON.stringify({ script: "const pipeline = [];" }),
        );
      }
      return new Response("", { status: 200 });
    });
    const received: unknown[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        preview: async (proposal) => {
          received.push(proposal);
          return { kind: "preview", ok: true, profileCount: 0 };
        },
      }),
      onState: () => undefined,
      ...h.common,
    });

    await h.advance(0);
    const post = withoutHello(h.calls)[1];
    expect(received).toEqual([{ script: "const pipeline = [];" }]);
    expect(post.method).toBe("POST");
    expect(post.url).toBe("http://127.0.0.1:50123/result");
    expect(post.headers[AGENT_SECRET_HEADER]).toBe(SECRET);
    expect(post.headers["content-type"]).toBe("application/json");
    expect(JSON.parse(post.body ?? "null")).toEqual({
      kind: "preview",
      ok: true,
      profileCount: 0,
    });

    session.stop();
  });

  it("reports a throwing handler without its message", async () => {
    const h = harness();
    let served = false;
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && !served) {
        served = true;
        return job("apply", JSON.stringify({ script: "const pipeline = [];" }));
      }
      return new Response("", { status: 200 });
    });
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        apply: async () => {
          throw new Error("account 111122223333 leaked here");
        },
      }),
      onState: () => undefined,
      ...h.common,
    });

    await h.advance(0);
    expect(withoutHello(h.calls)[1].body).toBe(
      '{"kind":"apply","ok":false,"error":"handler-failed"}',
    );

    session.stop();
  });

  it("stop ends polling and drops the result of a job still running", async () => {
    const h = harness();
    const pending = deferred<unknown>();
    let served = false;
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && !served) {
        served = true;
        return job("context", "");
      }
      return new Response("", { status: 200 });
    });
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        context: () => pending.promise as Promise<unknown>,
      }),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(0);
    session.stop();
    pending.resolve({ kind: "context", ok: true });
    await h.advance(5_000);

    expect(withoutHello(h.calls).map((call) => call.url)).toEqual([
      "http://127.0.0.1:50123/next",
    ]);
    expect(states).toEqual([
      { phase: "waiting" },
      { phase: "connected", lastKind: "context" },
      { phase: "ended", reason: "stopped", lastKind: "context" },
    ]);
  });

  it("ends an earlier session as replaced when a new one starts, and the old one never posts again", async () => {
    const h = harness();
    const oldReply = deferred<unknown>();
    let calls = 0;
    h.setRespond(async (call) => {
      if (
        call.url.endsWith("/next") &&
        call.headers[AGENT_SECRET_HEADER] === "first"
      ) {
        return job("context", "");
      }
      if (call.url.endsWith("/next")) return new Response("", { status: 404 });
      return new Response("", { status: 200 });
    });
    const states: AgentSessionState[] = [];
    const controller = createAgentSessionController({
      handlers: handlersThat({
        context: () => {
          calls += 1;
          return calls === 1
            ? (oldReply.promise as Promise<unknown>)
            : Promise.resolve({ kind: "context", ok: true });
        },
      }),
      onState: (state) => states.push(state),
      ...h.common,
    });

    controller.start({ port: 50001, secret: "first", proof: PROOF });
    await h.advance(0);
    controller.start({ port: 50002, secret: "second", proof: PROOF });
    oldReply.resolve({ kind: "context", ok: true });
    await h.advance(5_000);

    expect(
      h.calls.some((call) =>
        call.url.startsWith("http://127.0.0.1:50001/result"),
      ),
    ).toBe(false);
    expect(
      withoutHello(h.calls).filter((call) =>
        call.url.startsWith("http://127.0.0.1:50001"),
      ).length,
    ).toBe(1);
    expect(states).toEqual([
      { phase: "waiting" },
      { phase: "connected", lastKind: "context" },
      { phase: "ended", reason: "replaced", lastKind: "context" },
      { phase: "waiting" },
    ]);
  });

  it("ends as expired after the time limit and stops polling", async () => {
    const h = harness();
    h.setRespond(async () => new Response("", { status: 404 }));
    const states: AgentSessionState[] = [];
    startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
      ttlMs: 1_000,
    });

    await h.advance(1_000);
    const atExpiry = h.calls.length;
    await h.advance(5_000);

    expect(states.at(-1)).toEqual({
      phase: "ended",
      reason: "expired",
      lastKind: null,
    });
    expect(h.calls.length).toBe(atExpiry);
  });

  it("ignores a job with an unknown kind or a payload that is not text", async () => {
    const h = harness();
    const bodies = [
      JSON.stringify({ kind: "bogus", payload: "" }),
      JSON.stringify({ kind: "context", payload: 5 }),
      "not json",
    ];
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && bodies.length > 0)
        return new Response(bodies.shift(), { status: 200 });
      return new Response("", { status: 404 });
    });
    const handled: string[] = [];
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        context: async () => {
          handled.push("context");
          return {};
        },
      }),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(1_500);

    expect(handled).toEqual([]);
    expect(h.calls.some((call) => call.url.endsWith("/result"))).toBe(false);
    expect(states).toEqual([{ phase: "waiting" }]);

    session.stop();
  });

  it("ignores a propose job from an older bridge", async () => {
    const h = harness();
    let served = false;
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && !served) {
        served = true;
        return job(
          "propose",
          JSON.stringify({ script: "const pipeline = [];" }),
        );
      }
      return new Response("", { status: 200 });
    });
    const handled: string[] = [];
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        preview: async () => {
          handled.push("preview");
          return {};
        },
        apply: async () => {
          handled.push("apply");
          return {};
        },
      }),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(0);

    expect(handled).toEqual([]);
    expect(h.calls.some((call) => call.url.endsWith("/result"))).toBe(false);
    expect(states).toEqual([{ phase: "waiting" }]);

    session.stop();
  });

  const replyTo = async (
    kind: "preview" | "apply" | "inspect",
    payload: string,
  ): Promise<{ reply: unknown; handled: number; received: unknown }> => {
    const h = harness();
    let served = false;
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && !served) {
        served = true;
        return job(kind, payload);
      }
      return new Response("", { status: 200 });
    });
    let handled = 0;
    let received: unknown = undefined;
    const count = async (argument: unknown) => {
      handled += 1;
      received = argument;
      return { kind, ok: true };
    };
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        preview: count,
        apply: count,
        inspect: count,
      }),
      onState: () => undefined,
      ...h.common,
    });
    await h.advance(0);
    session.stop();
    const post = h.calls.find((call) => call.url.endsWith("/result"));
    return {
      reply: JSON.parse(post?.body ?? "null"),
      handled,
      received,
    };
  };

  it("answers a payload that is not a proposal with PROPOSAL_INVALID and never calls the handler", async () => {
    for (const [kind, payload] of [
      ["preview", "const pipeline = [];"],
      ["apply", "{}"],
      ["preview", JSON.stringify({ other: "x" })],
      ["apply", JSON.stringify({ script: 5 })],
      ["preview", JSON.stringify({ manualIni: null })],
      ["apply", JSON.stringify(["x"])],
      ["preview", "null"],
    ] as const) {
      const { reply, handled } = await replyTo(kind, payload);
      expect(reply).toEqual({ kind, ok: false, code: "PROPOSAL_INVALID" });
      expect(handled).toBe(0);
    }
  });

  it("hands inspect the script from its payload, and answers any other payload with PROPOSAL_INVALID", async () => {
    const script = "function inspect(input) { return 1; }";
    const run = await replyTo("inspect", JSON.stringify({ script }));
    expect(run.reply).toEqual({ kind: "inspect", ok: true });
    expect(run.received).toBe(script);
    expect(run.handled).toBe(1);

    for (const payload of [
      "function inspect() {}",
      JSON.stringify({ script: 5 }),
      JSON.stringify({ script: "x", manualIni: "x" }),
      JSON.stringify({ manualIni: "x" }),
      "null",
    ]) {
      const bad = await replyTo("inspect", payload);
      expect(bad.reply).toEqual({
        kind: "inspect",
        ok: false,
        code: "PROPOSAL_INVALID",
      });
      expect(bad.handled).toBe(0);
    }
  });

  it("passes either item alone, or both, and keeps an empty manual configuration", async () => {
    for (const proposal of [
      { manualIni: "" },
      { script: "const pipeline = [];" },
      { manualIni: "[profile a]\n", script: "const pipeline = [];" },
    ]) {
      const { handled } = await replyTo("preview", JSON.stringify(proposal));
      expect(handled).toBe(1);
    }
  });

  it("refuses an oversized or empty item by name before the handler runs", async () => {
    const oversizedIni = await replyTo(
      "preview",
      JSON.stringify({
        manualIni: "a".repeat(MAX_MANUAL_INI_CHARS + 1),
        script: "const pipeline = [];",
      }),
    );
    expect(oversizedIni).toEqual({
      reply: {
        kind: "preview",
        ok: false,
        manualIni: { ok: false, code: "MANUAL_INI_OVERSIZED" },
      },
      handled: 0,
    });

    const oversizedScript = await replyTo(
      "apply",
      JSON.stringify({
        script: "é".repeat(MAX_SCRIPT_SOURCE_BYTES / 2 + 1),
      }),
    );
    expect(oversizedScript.reply).toEqual({
      kind: "apply",
      ok: false,
      script: { ok: false, code: "SCRIPT_INPUT_OVERSIZED" },
    });

    const empty = await replyTo("apply", JSON.stringify({ script: "  \n" }));
    expect(empty.reply).toEqual({
      kind: "apply",
      ok: false,
      script: { ok: false, code: "SCRIPT_SYNTAX_INVALID" },
    });
  });
});

describe("The page's polling session: time limit, resume, backoff and idle", () => {
  it("counts the time limit from the last job, not from the start", async () => {
    const h = harness();
    let served = false;
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && !served && h.common.now() >= 800) {
        served = true;
        return job("context", "");
      }
      return new Response("", { status: 404 });
    });
    const states: AgentSessionState[] = [];
    startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
      intervalMs: 100,
      ttlMs: 1_000,
    });

    await h.advance(1_799);
    expect(states.some((state) => state.phase === "ended")).toBe(false);
    await h.advance(1);
    expect(states.at(-1)).toEqual({
      phase: "ended",
      reason: "expired",
      lastKind: "context",
    });
  });

  it("resumes on the same port and secret after expiry, with no new credentials", async () => {
    const h = harness();
    h.setRespond(async () => new Response("", { status: 404 }));
    const states: AgentSessionState[] = [];
    const controller = createAgentSessionController({
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
      ttlMs: 1_000,
    });

    controller.start({ port: 50001, secret: SECRET, proof: PROOF });
    await h.advance(1_000);
    expect(states.at(-1)).toEqual({
      phase: "ended",
      reason: "expired",
      lastKind: null,
    });

    const before = h.calls.length;
    controller.resume();
    await h.advance(0);
    expect(states.at(-1)).toEqual({ phase: "waiting", resumed: true });
    const polled = withoutHello(h.calls.slice(before));
    expect(polled).toHaveLength(1);
    expect(polled[0].url).toBe("http://127.0.0.1:50001/next");
    expect(polled[0].headers[AGENT_SECRET_HEADER]).toBe(SECRET);

    controller.stop();
  });

  it("resumes after a stop, is a no-op while running or before any start, and start uses new credentials", async () => {
    const h = harness();
    h.setRespond(async () => new Response("", { status: 404 }));
    const states: AgentSessionState[] = [];
    const controller = createAgentSessionController({
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    controller.resume();
    await h.advance(0);
    expect(states).toEqual([]);
    expect(h.calls).toEqual([]);

    controller.start({ port: 50001, secret: SECRET, proof: PROOF });
    await h.advance(0);
    controller.resume();
    await h.advance(0);
    expect(states).toEqual([{ phase: "waiting" }]);

    controller.stop();
    expect(states.at(-1)).toEqual({
      phase: "ended",
      reason: "stopped",
      lastKind: null,
    });
    controller.resume();
    await h.advance(0);
    expect(states.at(-1)).toEqual({ phase: "waiting", resumed: true });
    expect(h.calls.at(-1)?.url).toBe("http://127.0.0.1:50001/next");
    expect(h.calls.at(-1)?.headers[AGENT_SECRET_HEADER]).toBe(SECRET);

    controller.start({ port: 50002, secret: "second", proof: PROOF });
    await h.advance(0);
    expect(h.calls.at(-1)?.url).toBe("http://127.0.0.1:50002/next");
    expect(h.calls.at(-1)?.headers[AGENT_SECRET_HEADER]).toBe("second");

    controller.stop();
  });

  it("backs off on failed polls, doubling up to the cap", async () => {
    const h = harness();
    const times: number[] = [];
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next")) times.push(h.common.now());
      throw new TypeError("fetch failed");
    });
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: () => undefined,
      ...h.common,
    });

    await h.advance(17_500);
    expect(times).toEqual([0, 500, 1500, 3500, 7500, 12500, 17500]);

    session.stop();
  });

  it("uses maxIntervalMs as the cap when it is given", async () => {
    const h = harness();
    const times: number[] = [];
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next")) times.push(h.common.now());
      throw new TypeError("fetch failed");
    });
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: () => undefined,
      ...h.common,
      maxIntervalMs: 1_000,
    });

    await h.advance(2_500);
    expect(times).toEqual([0, 500, 1500, 2500]);

    session.stop();
  });

  it.each([
    ["a 403", () => new Response("", { status: 403 }), 1000],
    ["a 404", () => new Response("", { status: 404 }), 1000],
    ["a handled job", () => job("context", ""), 500],
    ["a 204", () => new Response(null, { status: 204 }), 500],
  ])("returns to the base interval after %s", async (_, reply, third) => {
    const h = harness();
    const times: number[] = [];
    let polls = 0;
    h.setRespond(async (call) => {
      if (!call.url.endsWith("/next")) return new Response("", { status: 200 });
      times.push(h.common.now());
      polls += 1;
      if (polls === 1) throw new TypeError("fetch failed");
      if (polls === 2) return reply();
      return new Response("", { status: 404 });
    });
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: () => undefined,
      ...h.common,
    });

    await h.advance(1_000);
    expect(times.slice(0, 3)).toEqual([0, 500, third]);

    session.stop();
  });

  it("polls again at once after a 204 and never waits the interval while the bridge holds the request", async () => {
    const h = harness();
    const times: number[] = [];
    let polls = 0;
    h.setRespond(async (call) => {
      if (!call.url.endsWith("/next")) return new Response("", { status: 200 });
      times.push(h.common.now());
      polls += 1;
      return polls <= 3
        ? new Response(null, { status: 204 })
        : new Response("", { status: 404 });
    });
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(0);
    expect(times).toEqual([0, 0, 0, 0]);
    expect(states).toEqual([{ phase: "waiting" }]);

    session.stop();
  });

  it("gives a /next request 30 s, longer than the bridge holds it, and then treats it as a failed poll", async () => {
    const h = harness();
    const nextStarted: number[] = [];
    const hanging = (async (url: string, init?: RequestInit) => {
      if (String(url).endsWith("/hello")) return h.common.fetch(url, init);
      if (String(url).endsWith("/next")) nextStarted.push(h.common.now());
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener("abort", () =>
          reject(new DOMException("aborted", "AbortError")),
        );
      });
    }) as unknown as typeof fetch;
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: () => undefined,
      ...h.common,
      fetch: hanging,
    });

    await h.advance(29_999);
    expect(nextStarted).toEqual([0]);
    await h.advance(1);
    await h.advance(500);
    expect(nextStarted).toEqual([0, 30_500]);

    session.stop();
  });

  it("asks the browser not to cache any bridge reply, so a stop does not answer a later resume", async () => {
    const h = harness();
    let served = false;
    let stopped = false;
    h.setRespond(async (call) => {
      if (stopped) return new Response("stopped", { status: 410 });
      if (call.url.endsWith("/next") && !served) {
        served = true;
        return job("context", "");
      }
      return new Response("", { status: 404 });
    });
    const states: AgentSessionState[] = [];
    const controller = createAgentSessionController({
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    controller.start({ port: 50001, secret: SECRET, proof: PROOF });
    await h.advance(0);
    await controller.notify({ type: "saved", item: "settings" });
    stopped = true;
    await h.advance(1_000);
    controller.resume();
    await h.advance(0);

    const paths = new Set(h.calls.map((call) => new URL(call.url).pathname));
    expect(paths).toEqual(new Set(["/hello", "/next", "/result", "/event"]));
    expect(h.calls.every((call) => call.cache === "no-store")).toBe(true);
  });

  it("ends as stopped when the bridge says it has stopped, and polls no more", async () => {
    const h = harness();
    h.setRespond(async () => new Response("stopped", { status: 410 }));
    const states: AgentSessionState[] = [];
    startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(5_000);
    expect(withoutHello(h.calls)).toHaveLength(1);
    expect(states.at(-1)).toEqual({
      phase: "ended",
      reason: "stopped",
      lastKind: null,
    });
  });

  it("shows idle once when polls fail after a job, and connected again on the next job", async () => {
    const h = harness();
    let polls = 0;
    h.setRespond(async (call) => {
      if (!call.url.endsWith("/next")) return new Response("", { status: 200 });
      polls += 1;
      if (polls === 1) return job("context", "");
      if (polls <= 3) throw new TypeError("fetch failed");
      if (polls === 4) return job("context", "");
      return new Response("", { status: 404 });
    });
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(0);
    await h.advance(500);
    await h.advance(500);
    expect(states).toEqual([
      { phase: "waiting" },
      { phase: "connected", lastKind: "context" },
      { phase: "idle", lastKind: "context" },
    ]);

    await h.advance(1_000);
    expect(states.at(-1)).toEqual({ phase: "connected", lastKind: "context" });
    expect(states.filter((state) => state.phase === "idle")).toHaveLength(1);

    session.stop();
  });

  describe("The page's polling session: events and the new commands", () => {
    const event = { type: "saved", item: "settings" } as const;

    it("hands a refresh job's provider id to the handler, and none when it is empty", async () => {
      const h = harness();
      const jobs = [job("refresh", "provider-1"), job("refresh", "")];
      h.setRespond(async (call) =>
        call.url.endsWith("/next") && jobs.length > 0
          ? jobs.shift()!
          : new Response("", { status: 200 }),
      );
      const asked: Array<string | null> = [];
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat({
          refresh: async (providerId) => {
            asked.push(providerId);
            return { kind: "refresh", ok: true };
          },
        }),
        onState: () => undefined,
        ...h.common,
      });

      await h.advance(0);

      expect(asked).toEqual(["provider-1", null]);
      session.stop();
    });

    it("passes an apply job's proposal to the apply handler and not to preview", async () => {
      const h = harness();
      let served = false;
      h.setRespond(async (call) => {
        if (call.url.endsWith("/next") && !served) {
          served = true;
          return job("apply", JSON.stringify({ script: "const a = 1;" }));
        }
        return new Response("", { status: 200 });
      });
      const applied: unknown[] = [];
      const previewed: unknown[] = [];
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat({
          apply: async (proposal) => {
            applied.push(proposal);
            return { kind: "apply", ok: true };
          },
          preview: async (proposal) => {
            previewed.push(proposal);
            return {};
          },
        }),
        onState: () => undefined,
        ...h.common,
      });

      await h.advance(0);

      expect(applied).toEqual([{ script: "const a = 1;" }]);
      expect(previewed).toEqual([]);
      const result = h.calls.find((call) => call.url.endsWith("/result"));
      expect(JSON.parse(result?.body ?? "null")).toEqual({
        kind: "apply",
        ok: true,
      });
      session.stop();
    });

    it("posts an event to /event with the secret while the bridge is reachable", async () => {
      const h = harness();
      h.setRespond(async (call) =>
        call.url.endsWith("/next")
          ? new Response("", { status: 404 })
          : new Response("ok", { status: 200 }),
      );
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState: () => undefined,
        ...h.common,
      });
      await h.advance(0);

      await session.notify(event);

      const posted = h.calls.filter((call) => call.url.endsWith("/event"));
      expect(posted).toHaveLength(1);
      expect(posted[0].method).toBe("POST");
      expect(posted[0].url).toBe("http://127.0.0.1:50123/event");
      expect(posted[0].headers[AGENT_SECRET_HEADER]).toBe(SECRET);
      expect(JSON.parse(posted[0].body ?? "null")).toEqual(event);
      session.stop();
    });

    it("sends nothing and keeps nothing while the bridge cannot be reached", async () => {
      const h = harness();
      let reachable = false;
      h.setRespond(async (call) => {
        if (call.url.endsWith("/event")) return new Response("ok");
        if (!reachable) throw new TypeError("refused");
        return new Response("", { status: 404 });
      });
      h.setHello(async (call) => {
        if (!reachable) throw new TypeError("refused");
        return helloOk(call);
      });
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState: () => undefined,
        ...h.common,
      });
      await h.advance(0);

      await session.notify(event);
      expect(
        h.calls.filter((call) => call.url.endsWith("/event")),
      ).toHaveLength(0);

      reachable = true;
      await h.advance(10_000);
      expect(
        h.calls.filter((call) => call.url.endsWith("/event")),
      ).toHaveLength(0);
      session.stop();
    });

    it("sends nothing after the session ended, and the controller is quiet with no session", async () => {
      const h = harness();
      h.setRespond(async (call) =>
        call.url.endsWith("/next")
          ? new Response("", { status: 404 })
          : new Response("ok"),
      );
      const controller = createAgentSessionController({
        handlers: handlersThat(),
        onState: () => undefined,
        ...h.common,
      });
      await controller.notify(event);
      expect(h.calls).toHaveLength(0);

      controller.start({ port: 50123, secret: SECRET, proof: PROOF });
      await h.advance(0);
      await controller.notify(event);
      expect(
        h.calls.filter((call) => call.url.endsWith("/event")),
      ).toHaveLength(1);

      controller.stop();
      await controller.notify(event);
      expect(
        h.calls.filter((call) => call.url.endsWith("/event")),
      ).toHaveLength(1);
    });

    it("does not let a failing event post break polling", async () => {
      const h = harness();
      h.setRespond(async (call) => {
        if (call.url.endsWith("/event")) throw new TypeError("refused");
        return new Response("", { status: 404 });
      });
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState: () => undefined,
        ...h.common,
      });
      await h.advance(0);

      await expect(session.notify(event)).resolves.toBeUndefined();
      const before = h.calls.length;
      await h.advance(1_000);
      expect(h.calls.length).toBeGreaterThan(before);
      session.stop();
    });
  });

  describe("The page's polling session: time limit and connection loss", () => {
    const reachable = () => new Response("", { status: 404 });
    const states = () => {
      const seen: AgentSessionState[] = [];
      return { seen, onState: (state: AgentSessionState) => seen.push(state) };
    };

    it("resets its time limit each time the bridge says the AI is waiting", async () => {
      const h = harness();
      h.setRespond(
        async () =>
          new Response("", {
            status: 404,
            headers: { "x-arw-ai-waiting": "1" },
          }),
      );
      const { seen, onState } = states();
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState,
        ...h.common,
        ttlMs: 2_000,
      });

      await h.advance(20_000);

      expect(seen.some((state) => state.phase === "ended")).toBe(false);
      session.stop();
    });

    it("expires at the limit when the bridge does not say the AI is waiting", async () => {
      const h = harness();
      h.setRespond(async () => reachable());
      const { seen, onState } = states();
      startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState,
        ...h.common,
        ttlMs: 2_000,
      });

      await h.advance(3_000);

      expect(seen.at(-1)).toMatchObject({ phase: "ended", reason: "expired" });
    });

    it("treats posting an event as activity", async () => {
      const h = harness();
      h.setRespond(async () => reachable());
      const { seen, onState } = states();
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState,
        ...h.common,
        ttlMs: 2_000,
      });
      await h.advance(1_500);

      await session.notify({ type: "saved", item: "settings" });
      await h.advance(1_500);

      expect(seen.some((state) => state.phase === "ended")).toBe(false);
      session.stop();
    });

    it("tells the page once when the bridge becomes unreachable after being reachable, and never if it was never reached", async () => {
      const h = harness();
      let up = true;
      h.setRespond(async () => {
        if (!up) throw new TypeError("refused");
        return reachable();
      });
      h.setHello(async (call) => {
        if (!up) throw new TypeError("refused");
        return helloOk(call);
      });
      let lost = 0;
      const session = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState: () => undefined,
        onConnectionLost: () => {
          lost += 1;
        },
        ...h.common,
      });
      await h.advance(1_000);
      expect(lost).toBe(0);

      up = false;
      await h.advance(10_000);
      expect(lost).toBe(1);
      session.stop();

      const never = harness();
      never.setRespond(async () => {
        throw new TypeError("refused");
      });
      never.setHello(async () => {
        throw new TypeError("refused");
      });
      let neverLost = 0;
      const second = startAgentSession({
        port: 50123,
        secret: SECRET,
        proof: PROOF,
        handlers: handlersThat(),
        onState: () => undefined,
        onConnectionLost: () => {
          neverLost += 1;
        },
        ...never.common,
      });
      await never.advance(10_000);
      expect(neverLost).toBe(0);
      second.stop();
    });
  });
});

describe("The page's polling session: handshake, job ids, attachment and restore", () => {
  it("sends no secret until the bridge proves the page proof, and posts no event meanwhile", async () => {
    const h = harness();
    h.setHello(async () => {
      return new Response(null, {
        status: 204,
        headers: { [AGENT_PROOF_HEADER]: "wrong" },
      });
    });
    const states: AgentSessionState[] = [];
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      ...h.common,
    });

    await h.advance(0);
    await h.advance(500);
    await session.notify({ type: "saved", item: "settings" });

    expect(h.calls.map((call) => new URL(call.url).pathname)).toEqual([
      "/hello",
      "/hello",
    ]);
    expect(
      h.calls.some((call) => call.headers[AGENT_SECRET_HEADER] !== undefined),
    ).toBe(false);
    expect(states).toEqual([
      { phase: "waiting" },
      { phase: "refused" },
      { phase: "refused" },
    ]);
    session.stop();
  });

  it("verifies the bridge with the default HMAC signer before it polls for jobs", async () => {
    const h = harness();
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: () => undefined,
      ...h.common,
      sign: undefined,
    });

    await vi.waitFor(() =>
      expect(h.calls.map((call) => new URL(call.url).pathname)).toContain(
        "/next",
      ),
    );
    expect(h.calls[0].url).toBe("http://127.0.0.1:50123/hello");
    expect(h.calls[0].headers[AGENT_SECRET_HEADER]).toBeUndefined();
    expect(h.calls[1].url).toBe("http://127.0.0.1:50123/next");
    session.stop();
  });

  it("verifies again after a failed request, before it sends the secret", async () => {
    const h = harness();
    let polls = 0;
    h.setRespond(async (call) => {
      if (!call.url.endsWith("/next")) return new Response("", { status: 404 });
      polls += 1;
      if (polls === 1) throw new TypeError("fetch failed");
      return new Response("", { status: 404 });
    });
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat(),
      onState: () => undefined,
      ...h.common,
    });

    await h.advance(500);

    expect(h.calls.map((call) => new URL(call.url).pathname)).toEqual([
      "/hello",
      "/next",
      "/hello",
      "/next",
    ]);
    session.stop();
  });

  it("runs only a job whose id is 16 to 64 base64url characters, and posts its result with that id", async () => {
    const h = harness();
    const ids = [
      "short",
      "a".repeat(15),
      "b".repeat(65),
      "a+b/c=0123456789ab",
      "a".repeat(16),
      "b".repeat(64),
    ];
    const handled: string[] = [];
    h.setRespond(async (call) => {
      if (call.url.endsWith("/next") && ids.length > 0)
        return new Response(
          JSON.stringify({ id: ids.shift(), kind: "context", payload: "" }),
          { status: 200 },
        );
      return new Response("", { status: 404 });
    });
    const session = startAgentSession({
      port: 50123,
      secret: SECRET,
      proof: PROOF,
      handlers: handlersThat({
        context: async () => {
          handled.push("context");
          return { kind: "context", ok: true };
        },
      }),
      onState: () => undefined,
      ...h.common,
    });

    await h.advance(5_000);

    expect(handled).toHaveLength(2);
    expect(
      withoutHello(h.calls)
        .filter((call) => call.url.endsWith("/result"))
        .map((call) => call.headers[AGENT_JOB_HEADER]),
    ).toEqual(["a".repeat(16), "b".repeat(64)]);
    session.stop();
  });

  it("reports the running session's credentials and deadline on start and on resume", async () => {
    const h = harness();
    h.setRespond(async () => new Response("", { status: 404 }));
    const attached: unknown[] = [];
    const controller = createAgentSessionController({
      handlers: handlersThat(),
      onState: () => undefined,
      onAttachment: (attachment) => {
        attached.push(attachment);
      },
      ...h.common,
      ttlMs: 1_000,
    });

    controller.start({ port: 50001, secret: SECRET, proof: PROOF });
    await h.advance(1_000);
    controller.resume();
    await h.advance(0);

    expect(attached).toEqual([
      { port: 50001, secret: SECRET, proof: PROOF, expiresAt: 1_000 },
      { port: 50001, secret: SECRET, proof: PROOF, expiresAt: 2_000 },
    ]);
    controller.stop();
  });

  it("restores credentials without polling, and resumes them on demand", async () => {
    const h = harness();
    h.setRespond(async () => new Response("", { status: 404 }));
    const states: AgentSessionState[] = [];
    const attached: unknown[] = [];
    const controller = createAgentSessionController({
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      onAttachment: (attachment) => {
        attached.push(attachment);
      },
      ...h.common,
    });

    controller.restore({ port: 50002, secret: "restored", proof: PROOF });
    controller.restore({ port: 50003, secret: "second", proof: PROOF });

    expect(states).toEqual([
      { phase: "ended", reason: "reloaded", lastKind: null },
    ]);
    expect(h.calls).toEqual([]);
    expect(attached).toEqual([]);

    controller.resume();
    await h.advance(0);

    expect(states.at(-1)).toEqual({ phase: "waiting", resumed: true });
    expect(h.calls[0].url).toBe("http://127.0.0.1:50002/hello");
    expect(attached).toEqual([
      { port: 50002, secret: "restored", proof: PROOF, expiresAt: 3_600_000 },
    ]);
    controller.stop();
  });

  it("ignores a restore after start, so attachments keep the started session's credentials", async () => {
    const h = harness();
    h.setRespond(async () => new Response("", { status: 404 }));
    const states: AgentSessionState[] = [];
    const attached: unknown[] = [];
    const controller = createAgentSessionController({
      handlers: handlersThat(),
      onState: (state) => states.push(state),
      onAttachment: (attachment) => {
        attached.push(attachment);
      },
      ...h.common,
    });

    controller.start({ port: 50001, secret: SECRET, proof: PROOF });
    controller.restore({ port: 50002, secret: "restored", proof: PROOF });
    controller.stop();
    controller.resume();
    await h.advance(0);

    expect(
      states.some(
        (state) => state.phase === "ended" && state.reason === "reloaded",
      ),
    ).toBe(false);
    expect(attached.at(-1)).toEqual({
      port: 50001,
      secret: SECRET,
      proof: PROOF,
      expiresAt: 3_600_000,
    });
    expect(h.calls.at(-1)?.url).toBe("http://127.0.0.1:50001/next");
    controller.stop();
  });
});
