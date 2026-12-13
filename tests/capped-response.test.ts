import { describe, expect, it, vi } from "vitest";
import {
  readCappedBytes,
  readCappedJson,
  readCappedText,
} from "../src/infrastructure/capped-response";

const bytes = (n: number): Uint8Array => new Uint8Array(n).fill(0x61);

const streamOf = (
  chunks: Uint8Array[],
  onCancel?: () => void,
): ReadableStream<Uint8Array> => {
  let index = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      const chunk = chunks[index];
      index += 1;
      if (chunk) controller.enqueue(chunk);
      else controller.close();
    },
    cancel() {
      onCancel?.();
    },
  });
};

const responseOf = (
  body: ReadableStream<Uint8Array> | null,
  headers: Record<string, string> = {},
): Response => new Response(body, { headers });

describe("readCappedBytes", () => {
  it("accepts a stream whose total equals the cap", async () => {
    const response = responseOf(streamOf([bytes(4), bytes(4)]));
    const result = await readCappedBytes(response, 8);
    expect(result.ok && result.value.byteLength).toBe(8);
  });

  it("rejects a stream whose total exceeds the cap by one byte", async () => {
    const response = responseOf(streamOf([bytes(4), bytes(5)]));
    expect(await readCappedBytes(response, 8)).toEqual({
      ok: false,
      code: "RESPONSE_TOO_LARGE",
    });
  });

  it("stops an infinite stream with a lying content-length and cancels it", async () => {
    let cancelled = false;
    const infinite = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(bytes(4));
      },
      cancel() {
        cancelled = true;
      },
    });
    const response = responseOf(infinite, { "content-length": "4" });
    expect(await readCappedBytes(response, 8)).toEqual({
      ok: false,
      code: "RESPONSE_TOO_LARGE",
    });
    expect(cancelled).toBe(true);
  });

  it("refuses a declared oversize length without reading the stream", async () => {
    let cancelled = false;
    const response = responseOf(
      streamOf([bytes(3)], () => {
        cancelled = true;
      }),
      { "content-length": "9" },
    );
    const getReader = vi.spyOn(response.body!, "getReader");
    expect(await readCappedBytes(response, 8)).toEqual({
      ok: false,
      code: "RESPONSE_TOO_LARGE",
    });
    expect(getReader).not.toHaveBeenCalled();
    expect(cancelled).toBe(true);
  });

  it("ignores a content-length that is not digits only", async () => {
    const response = responseOf(streamOf([bytes(3)]), {
      "content-length": "1e9",
    });
    const result = await readCappedBytes(response, 8);
    expect(result.ok && result.value.byteLength).toBe(3);
  });

  it("answers an empty value for a response without a body", async () => {
    expect(await readCappedBytes(new Response(null), 8)).toEqual({
      ok: true,
      value: new Uint8Array(0),
    });
  });

  it("answers unreadable when the stream errors", async () => {
    const failing = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.error(new Error("boom"));
      },
    });
    expect(await readCappedBytes(responseOf(failing), 8)).toEqual({
      ok: false,
      code: "RESPONSE_UNREADABLE",
    });
  });

  it("answers unreadable when the body was already consumed", async () => {
    const response = responseOf(streamOf([bytes(3)]));
    await response.arrayBuffer();
    expect(await readCappedBytes(response, 8)).toEqual({
      ok: false,
      code: "RESPONSE_UNREADABLE",
    });
  });

  it("releases the reader lock after a too-large answer", async () => {
    const response = responseOf(streamOf([bytes(4), bytes(5)]));
    await readCappedBytes(response, 8);
    expect(response.body!.locked).toBe(false);
  });
});

describe("readCappedText", () => {
  it("decodes a multi-byte character split across chunks", async () => {
    const response = responseOf(
      streamOf([new Uint8Array([0xc3]), new Uint8Array([0xa9])]),
    );
    expect(await readCappedText(response)).toEqual({ ok: true, value: "é" });
  });

  it("reads a fake response without a body through text() without touching headers", async () => {
    const fake = {
      status: 200,
      ok: true,
      text: async () => "hi",
      get headers(): Headers {
        throw new Error("headers read");
      },
    } as unknown as Response;
    expect(await readCappedText(fake)).toEqual({ ok: true, value: "hi" });
  });
});

describe("readCappedJson", () => {
  it("parses a JSON body", async () => {
    const response = responseOf(
      streamOf([new TextEncoder().encode('{"a":1}')]),
    );
    expect(await readCappedJson(response)).toEqual({
      ok: true,
      value: { a: 1 },
    });
  });

  it("answers unreadable for an empty body", async () => {
    expect(await readCappedJson(responseOf(streamOf([])))).toEqual({
      ok: false,
      code: "RESPONSE_UNREADABLE",
    });
  });

  it("answers unreadable for a body that is not JSON", async () => {
    const response = responseOf(
      streamOf([new TextEncoder().encode("not json")]),
    );
    expect(await readCappedJson(response)).toEqual({
      ok: false,
      code: "RESPONSE_UNREADABLE",
    });
  });

  it("answers too large when the JSON body exceeds the cap", async () => {
    const response = responseOf(
      streamOf([new TextEncoder().encode('{"a":1}')]),
    );
    expect(await readCappedJson(response, 4)).toEqual({
      ok: false,
      code: "RESPONSE_TOO_LARGE",
    });
  });

  it("reads a fake response without a body through json() without touching headers", async () => {
    const fake = {
      status: 200,
      ok: true,
      json: async () => ({ a: 1 }),
      get headers(): Headers {
        throw new Error("headers read");
      },
    } as unknown as Response;
    expect(await readCappedJson(fake)).toEqual({ ok: true, value: { a: 1 } });
  });

  it("answers unreadable when json() rejects on a fake response", async () => {
    const fake = {
      status: 200,
      ok: true,
      json: async () => {
        throw new SyntaxError("x");
      },
    } as unknown as Response;
    expect(await readCappedJson(fake)).toEqual({
      ok: false,
      code: "RESPONSE_UNREADABLE",
    });
  });
});
