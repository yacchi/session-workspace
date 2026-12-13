import { describe, expect, it } from "vitest";
import { hasExactKeys, keysOf } from "../src/domain/exact-keys";
import { validateProviderAuthSummary } from "../src/shared/provider-integration-messages";

interface Sample {
  required: string;
  maybe?: number;
}

const SAMPLE_KEYS = keysOf<Sample>({
  required: "required",
  maybe: "optional",
});

describe("keys derived from the type", () => {
  it("separates the optional keys from the required ones", () => {
    expect(SAMPLE_KEYS).toEqual({
      required: ["required"],
      optional: ["maybe"],
    });
  });

  it("accepts a record with or without the optional key", () => {
    expect(hasExactKeys({ required: "a" }, SAMPLE_KEYS)).toBe(true);
    expect(hasExactKeys({ required: "a", maybe: 1 }, SAMPLE_KEYS)).toBe(true);
  });

  it("rejects a missing required key and an unnamed one", () => {
    expect(hasExactKeys({ maybe: 1 }, SAMPLE_KEYS)).toBe(false);
    expect(hasExactKeys({ required: "a", extra: true }, SAMPLE_KEYS)).toBe(
      false,
    );
  });
});

// The answer a page and a service worker exchange while running different
// builds. 実測 2026-08-21: the worker outlives a reload, so a field one side
// has learned about must not invalidate everything the other side says.
describe("an older answer still validates", () => {
  const summary = {
    schemaVersion: 1,
    providerId: "identity-center",
    method: "identity-center",
    phase: null,
    approval: null,
    authState: "connected",
    expiresAt: null,
    failureCode: null,
  };

  it("accepts the summary with and without originsGranted", () => {
    expect(validateProviderAuthSummary(summary)).toBe(true);
    expect(
      validateProviderAuthSummary({ ...summary, originsGranted: true }),
    ).toBe(true);
  });

  it("still rejects a key no version ever had", () => {
    expect(validateProviderAuthSummary({ ...summary, invented: 1 })).toBe(
      false,
    );
  });
});
