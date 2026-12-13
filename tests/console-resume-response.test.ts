import { describe, expect, it } from "vitest";

import {
  validateConsoleResumeResponse,
  validateConsoleSourceLapsedRequest,
  validProfileName,
} from "../src/shared/messages";

const REQUEST_ID = "r-1";

const okAnswer = (state: unknown) => ({
  protocolVersion: 1,
  requestId: REQUEST_ID,
  ok: true,
  state,
});

const refusal = (retryable: unknown) => ({
  protocolVersion: 1,
  requestId: REQUEST_ID,
  ok: false,
  retryable,
});

describe("validateConsoleResumeResponse", () => {
  it.each(["resumed", "under-way", "awaiting-sign-in"])(
    "accepts an ok answer whose state is %s",
    (state) => {
      const answer = okAnswer(state);

      expect(validateConsoleResumeResponse(answer, REQUEST_ID)).toEqual(answer);
    },
  );

  it.each(["signing-in", ""])(
    "rejects an ok answer whose state is the unknown word %j",
    (state) => {
      expect(
        validateConsoleResumeResponse(okAnswer(state), REQUEST_ID),
      ).toBeNull();
    },
  );

  it("rejects an ok answer without a state", () => {
    const withoutState = {
      protocolVersion: 1,
      requestId: REQUEST_ID,
      ok: true,
    };

    expect(validateConsoleResumeResponse(withoutState, REQUEST_ID)).toBeNull();
  });

  it("rejects an awaiting-sign-in answer that carries an extra key", () => {
    expect(
      validateConsoleResumeResponse(
        { ...okAnswer("awaiting-sign-in"), retryable: false },
        REQUEST_ID,
      ),
    ).toBeNull();
  });

  it("rejects an awaiting-sign-in answer addressed to another request", () => {
    expect(
      validateConsoleResumeResponse(
        { ...okAnswer("awaiting-sign-in"), requestId: "r-2" },
        REQUEST_ID,
      ),
    ).toBeNull();
  });

  it.each([true, false])(
    "accepts a refusal whose retryable is %s",
    (retryable) => {
      const answer = refusal(retryable);

      expect(validateConsoleResumeResponse(answer, REQUEST_ID)).toEqual(answer);
    },
  );

  it("rejects a refusal that carries a state", () => {
    expect(
      validateConsoleResumeResponse(
        { ...refusal(true), state: "awaiting-sign-in" },
        REQUEST_ID,
      ),
    ).toBeNull();
  });
});

describe("validateConsoleSourceLapsedRequest", () => {
  const request = (overrides: Record<string, unknown> = {}) => ({
    protocolVersion: 1,
    requestId: "r-1",
    type: "SHOW_CONSOLE_SOURCE_LAPSED",
    payload: { sourceProfileName: "root", locale: "ja" },
    ...overrides,
  });

  it("accepts a source profile name", () => {
    const message = request({
      payload: { sourceProfileName: "root", locale: "en" },
    });

    expect(validateConsoleSourceLapsedRequest(message)).toEqual(message);
  });

  it("accepts a null source profile name", () => {
    const message = request({
      payload: { sourceProfileName: null, locale: "ja" },
    });

    expect(validateConsoleSourceLapsedRequest(message)).toEqual(message);
  });

  it("accepts a source profile name of exactly 120 characters", () => {
    const message = request({
      payload: { sourceProfileName: "a".repeat(120), locale: "en" },
    });

    expect(validateConsoleSourceLapsedRequest(message)).toEqual(message);
  });

  it("rejects an empty source profile name", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({ payload: { sourceProfileName: "", locale: "en" } }),
      ),
    ).toBeNull();
  });

  it("rejects a source profile name longer than 120 characters", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({
          payload: { sourceProfileName: "a".repeat(121), locale: "en" },
        }),
      ),
    ).toBeNull();
  });

  it("rejects a source profile name that is not a string", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({ payload: { sourceProfileName: 5, locale: "en" } }),
      ),
    ).toBeNull();
  });

  it("rejects a payload without a source profile name", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({ payload: { locale: "en" } }),
      ),
    ).toBeNull();
  });

  it("rejects a payload without a locale", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({ payload: { sourceProfileName: "root" } }),
      ),
    ).toBeNull();
  });

  it("rejects a payload with an extra key", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({
          payload: { sourceProfileName: "root", locale: "en", extra: 1 },
        }),
      ),
    ).toBeNull();
  });

  it("rejects a locale the extension does not support", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({ payload: { sourceProfileName: "root", locale: "it" } }),
      ),
    ).toBeNull();
  });

  it("rejects another message type with the same payload", () => {
    expect(
      validateConsoleSourceLapsedRequest(
        request({ type: "SHOW_CONSOLE_RESUME_PROMPT" }),
      ),
    ).toBeNull();
  });

  it("rejects null", () => {
    expect(validateConsoleSourceLapsedRequest(null)).toBeNull();
  });
});

describe("validProfileName", () => {
  it("accepts a non-empty string", () => {
    expect(validProfileName("root")).toBe(true);
  });

  it("rejects an empty string and a non-string", () => {
    expect(validProfileName("")).toBe(false);
    expect(validProfileName(null)).toBe(false);
  });
});
