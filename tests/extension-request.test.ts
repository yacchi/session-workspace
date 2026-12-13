import { describe, expect, it } from "vitest";

import { requestFromBackground } from "../src/application/extension-request";

// The three mistakes four hand-written copies of this each had to avoid.

const deps = (options: {
  answer?: unknown;
  answerTo?: (id: string) => unknown;
  lastError?: unknown;
  id?: string;
}) => ({
  requestId: () => options.id ?? "request-1",
  lastError: () => options.lastError,
  sendMessage: (message: unknown, callback: (response: unknown) => void) =>
    callback(
      options.answerTo
        ? options.answerTo((message as { requestId: string }).requestId)
        : options.answer,
    ),
});

const echo = {
  message: (requestId: string) => ({ requestId }),
  validate: (response: unknown, requestId: string) =>
    (response as { requestId?: string })?.requestId === requestId
      ? response
      : null,
  failure: "it failed",
};

describe("Asking the background something", () => {
  it("resolves with the answer to the question it asked", async () => {
    await expect(
      requestFromBackground(
        echo,
        deps({ answerTo: (id) => ({ requestId: id }) }),
      ),
    ).resolves.toEqual({ requestId: "request-1" });
  });

  // A dead service worker answers with undefined and sets lastError. Missing
  // that turns a failure into a promise nobody ever settles.
  it("rejects when the message was not delivered", async () => {
    await expect(
      requestFromBackground(
        echo,
        deps({ answer: undefined, lastError: { message: "no receiver" } }),
      ),
    ).rejects.toThrow("it failed");
  });

  // Two overlapping asks must never resolve each other. A popup that polls
  // while the user clicks does exactly that.
  it("rejects an answer to a different question", async () => {
    await expect(
      requestFromBackground(
        echo,
        deps({ answer: { requestId: "someone-else" } }),
      ),
    ).rejects.toThrow("it failed");
  });

  it("rejects an answer the validator refused", async () => {
    await expect(
      requestFromBackground(
        { ...echo, validate: () => null },
        deps({ answer: { requestId: "request-1" } }),
      ),
    ).rejects.toThrow("it failed");
  });

  // lastError has to be READ on every path, including the successful one:
  // leaving it untouched makes Chrome log an unchecked error of its own.
  it("reads the delivery error whatever the answer was", async () => {
    let reads = 0;
    await requestFromBackground(echo, {
      requestId: () => "request-1",
      lastError: () => {
        reads += 1;
        return undefined;
      },
      sendMessage: (_message, callback) => callback({ requestId: "request-1" }),
    });

    expect(reads).toBe(1);
  });
});
