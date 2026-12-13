import { afterEach, describe, expect, it, vi } from "vitest";
import {
  sendIdentityCenterRequest,
  type IdentityCenterFetchGateway,
  type IdentityCenterRequest,
  type IdentityCenterResponseRules,
} from "../src/infrastructure/identity-center-request";

const url = "https://portal.sso.us-east-1.amazonaws.com/x";
const timeoutMs = 15_000;

const baseRequest = (
  overrides: Partial<IdentityCenterRequest> = {},
): IdentityCenterRequest => ({
  url,
  method: "GET",
  headers: { accept: "application/json" },
  body: null,
  credentials: "include",
  maxBytes: 16,
  ...overrides,
});

const rules = (
  overrides: Partial<IdentityCenterResponseRules<unknown>> = {},
): IdentityCenterResponseRules<unknown> => ({
  status: (status) =>
    status === 200 ? null : status === 400 ? "error-body" : "STATUS_REJECTED",
  parse: (value) => value,
  ...overrides,
});

const jsonHeaders = { "content-type": "application/json" };

const streamOf = (text: string): ReadableStream<Uint8Array> =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  });

afterEach(() => {
  vi.useRealTimers();
});

describe("sendIdentityCenterRequest", () => {
  it("passes the request's credentials, headers and body to the gateway with the fixed fetch options", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response('{"a":1}', { status: 200, headers: jsonHeaders }),
    );
    const request = baseRequest({
      method: "POST",
      headers: {
        accept: "application/json",
        "content-type": "application/json",
      },
      body: '{"b":2}',
    });

    const result = await sendIdentityCenterRequest(
      gateway,
      timeoutMs,
      request,
      rules(),
    );

    expect(result).toEqual({ ok: true, value: { a: 1 } });
    expect(gateway).toHaveBeenCalledWith(
      url,
      expect.objectContaining({
        method: "POST",
        headers: request.headers,
        body: '{"b":2}',
        credentials: "include",
        cache: "no-store",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal: expect.any(AbortSignal),
      }),
    );
  });

  it("rejects a declared length above maxBytes without reading the body", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response('{"a":"1234567"}', {
          status: 200,
          headers: { ...jsonHeaders, "content-length": "17" },
        }),
    );

    await expect(
      sendIdentityCenterRequest(gateway, timeoutMs, baseRequest(), rules()),
    ).resolves.toEqual({ ok: false, code: "CONTENT_LENGTH_REJECTED" });
  });

  it("rejects a streamed body above maxBytes when no length is declared", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response(streamOf('{"a":"123456789"}'), {
          status: 200,
          headers: jsonHeaders,
        }),
    );

    await expect(
      sendIdentityCenterRequest(gateway, timeoutMs, baseRequest(), rules()),
    ).resolves.toEqual({ ok: false, code: "CONTENT_LENGTH_REJECTED" });
  });

  it("accepts a body of exactly maxBytes and a larger body when maxBytes is larger", async () => {
    const sixteen = '{"a":"12345678"}';
    const seventeen = '{"a":"123456789"}';
    const exact = vi.fn<IdentityCenterFetchGateway>(
      async () => new Response(sixteen, { status: 200, headers: jsonHeaders }),
    );
    const larger = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response(seventeen, { status: 200, headers: jsonHeaders }),
    );

    await expect(
      sendIdentityCenterRequest(exact, timeoutMs, baseRequest(), rules()),
    ).resolves.toEqual({ ok: true, value: { a: "12345678" } });
    await expect(
      sendIdentityCenterRequest(
        larger,
        timeoutMs,
        baseRequest({ maxBytes: 64 }),
        rules(),
      ),
    ).resolves.toEqual({ ok: true, value: { a: "123456789" } });
  });

  it("returns STATUS_REJECTED for an error body without an errorBody rule and leaves the body unread", async () => {
    const response = new Response('{"error":"expired_token"}', {
      status: 400,
      headers: jsonHeaders,
    });
    const gateway = vi.fn<IdentityCenterFetchGateway>(async () => response);

    await expect(
      sendIdentityCenterRequest(gateway, timeoutMs, baseRequest(), rules()),
    ).resolves.toEqual({ ok: false, code: "STATUS_REJECTED" });
    expect(response.bodyUsed).toBe(false);
  });

  it("maps an error body through errorBody, and a non-JSON error body to STATUS_REJECTED", async () => {
    const errorBody = vi.fn(() => ({
      ok: false as const,
      code: "ACCESS_DENIED" as const,
    }));
    const json = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response('{"error":"x"}', { status: 400, headers: jsonHeaders }),
    );
    const text = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response("denied", {
          status: 400,
          headers: { "content-type": "text/plain" },
        }),
    );

    await expect(
      sendIdentityCenterRequest(
        json,
        timeoutMs,
        baseRequest(),
        rules({ errorBody }),
      ),
    ).resolves.toEqual({ ok: false, code: "ACCESS_DENIED" });
    expect(errorBody).toHaveBeenCalledWith({ error: "x" });
    await expect(
      sendIdentityCenterRequest(
        text,
        timeoutMs,
        baseRequest(),
        rules({ errorBody }),
      ),
    ).resolves.toEqual({ ok: false, code: "STATUS_REJECTED" });
  });

  it("returns CONTENT_TYPE_REJECTED for a success body that is not JSON", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response('{"a":1}', {
          status: 200,
          headers: { "content-type": "text/plain" },
        }),
    );

    await expect(
      sendIdentityCenterRequest(gateway, timeoutMs, baseRequest(), rules()),
    ).resolves.toEqual({ ok: false, code: "CONTENT_TYPE_REJECTED" });
  });

  it("returns RESPONSE_INVALID when parse rejects the value", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      async () =>
        new Response('{"a":1}', { status: 200, headers: jsonHeaders }),
    );

    await expect(
      sendIdentityCenterRequest(
        gateway,
        timeoutMs,
        baseRequest(),
        rules({ parse: () => null }),
      ),
    ).resolves.toEqual({ ok: false, code: "RESPONSE_INVALID" });
  });

  it("returns the code a status rule gives without reading the body", async () => {
    const response = new Response('{"a":1}', {
      status: 200,
      headers: jsonHeaders,
    });
    const gateway = vi.fn<IdentityCenterFetchGateway>(async () => response);

    await expect(
      sendIdentityCenterRequest(
        gateway,
        timeoutMs,
        baseRequest(),
        rules({ status: () => "ACCESS_DENIED" }),
      ),
    ).resolves.toEqual({ ok: false, code: "ACCESS_DENIED" });
    expect(response.bodyUsed).toBe(false);
  });

  it("refuses a timeout outside 1_000..60_000 without sending", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>();

    await expect(
      sendIdentityCenterRequest(gateway, 999, baseRequest(), rules()),
    ).resolves.toEqual({ ok: false, code: "CLIENT_REJECTED" });
    await expect(
      sendIdentityCenterRequest(gateway, 60_001, baseRequest(), rules()),
    ).resolves.toEqual({ ok: false, code: "CLIENT_REJECTED" });
    expect(gateway).not.toHaveBeenCalled();
  });

  it("refuses an already aborted request without sending", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>();
    const controller = new AbortController();
    controller.abort();

    await expect(
      sendIdentityCenterRequest(
        gateway,
        timeoutMs,
        baseRequest({ signal: controller.signal }),
        rules(),
      ),
    ).resolves.toEqual({ ok: false, code: "PROVIDER_UNAVAILABLE" });
    expect(gateway).not.toHaveBeenCalled();
  });

  it("returns TIMEOUT and aborts the gateway's signal when the gateway never answers", async () => {
    vi.useFakeTimers();
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      () => new Promise<Response>(() => undefined),
    );

    const result = sendIdentityCenterRequest(
      gateway,
      timeoutMs,
      baseRequest(),
      rules(),
    );
    await vi.advanceTimersByTimeAsync(timeoutMs);

    await expect(result).resolves.toEqual({ ok: false, code: "TIMEOUT" });
    const init = gateway.mock.calls[0]?.[1];
    expect(init?.signal?.aborted).toBe(true);
  });

  it("returns PROVIDER_UNAVAILABLE and aborts the gateway's signal when the caller aborts mid-request", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(
      () => new Promise<Response>(() => undefined),
    );
    const controller = new AbortController();

    const result = sendIdentityCenterRequest(
      gateway,
      timeoutMs,
      baseRequest({ signal: controller.signal }),
      rules(),
    );
    controller.abort();

    await expect(result).resolves.toEqual({
      ok: false,
      code: "PROVIDER_UNAVAILABLE",
    });
    const init = gateway.mock.calls[0]?.[1];
    expect(init?.signal?.aborted).toBe(true);
  });

  it("returns PROVIDER_UNAVAILABLE when the gateway throws", async () => {
    const gateway = vi.fn<IdentityCenterFetchGateway>(async () => {
      throw new TypeError("network");
    });

    await expect(
      sendIdentityCenterRequest(gateway, timeoutMs, baseRequest(), rules()),
    ).resolves.toEqual({ ok: false, code: "PROVIDER_UNAVAILABLE" });
  });

  describe("timer and abort listener cleanup", () => {
    const cases: Array<{
      name: string;
      gateway: () => Promise<Response>;
      rules: IdentityCenterResponseRules<unknown>;
    }> = [
      {
        name: "success",
        gateway: async () =>
          new Response('{"a":1}', { status: 200, headers: jsonHeaders }),
        rules: rules(),
      },
      {
        name: "rejected status",
        gateway: async () => new Response("", { status: 500 }),
        rules: rules(),
      },
      {
        name: "thrown gateway",
        gateway: async () => {
          throw new TypeError("network");
        },
        rules: rules(),
      },
    ];

    it.each(cases)(
      "clears the timer and removes the listener after $name",
      async ({ gateway, rules: ruleSet }) => {
        vi.useFakeTimers();
        const controller = new AbortController();
        const removeSpy = vi.spyOn(controller.signal, "removeEventListener");
        const fetchGateway = vi.fn<IdentityCenterFetchGateway>(gateway);

        await sendIdentityCenterRequest(
          fetchGateway,
          timeoutMs,
          baseRequest({ signal: controller.signal }),
          ruleSet,
        );

        expect(vi.getTimerCount()).toBe(0);
        expect(removeSpy).toHaveBeenCalledWith("abort", expect.any(Function));
      },
    );
  });
});
