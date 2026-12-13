import { describe, expect, it } from "vitest";

import {
  providerFetchEvent,
  redactAssistantEvent,
  signInEvents,
  signInFailedEvent,
  type AssistantEvent,
} from "../src/application/assistant-event";
import type { ProviderAuthSummary } from "../src/shared/provider-integration-messages";

describe("Redacting an event for the AI", () => {
  const failed: AssistantEvent = {
    type: "adoption",
    item: "manualIni",
    status: "failed",
    reason: "INI_INVALID: [profile example-bucket] has no region",
    source: "user",
  };

  it("keeps only the leading code of a failure reason when values are off", () => {
    expect(redactAssistantEvent(failed, false)).toEqual({
      ...failed,
      reason: "INI_INVALID",
    });
  });

  it("replaces a reason that has no code with a generic code when values are off", () => {
    expect(
      redactAssistantEvent(
        { ...failed, reason: "could not read example-bucket" },
        false,
      ),
    ).toMatchObject({ reason: "ADOPTION_FAILED" });
  });

  it("does not mistake the first word of a sentence for a code", () => {
    for (const reason of [
      "Configuration was rejected.",
      "Configuration activation failed.",
      "A_b is not a code",
      "CONFIGURATION rejected",
      "INI_INVALID rejected",
    ])
      expect(redactAssistantEvent({ ...failed, reason }, false)).toMatchObject({
        reason: "ADOPTION_FAILED",
      });
  });

  it("keeps a code followed by a colon and the code of a diagnostic list", () => {
    expect(
      redactAssistantEvent(
        { ...failed, reason: "INI_INVALID: a INI_OTHER: b" },
        false,
      ),
    ).toMatchObject({ reason: "INI_INVALID" });
  });

  it("keeps a bare code as it is", () => {
    expect(
      redactAssistantEvent({ ...failed, reason: "PERMISSION_DENIED" }, false),
    ).toMatchObject({ reason: "PERMISSION_DENIED" });
  });

  it("keeps the whole reason when values are on", () => {
    expect(redactAssistantEvent(failed, true)).toEqual(failed);
  });

  it("leaves events that carry only names, ids, codes and counts untouched", () => {
    const events: AssistantEvent[] = [
      { type: "adoption", item: "settings", status: "adopted", source: "ai" },
      { type: "discarded", items: ["providers"] },
      {
        type: "provider-fetch",
        providerId: "provider-1",
        ok: true,
        profileCount: 12,
        source: "user",
      },
      { type: "saved", item: "script" },
      { type: "permission-needed", item: "providers" },
    ];

    for (const event of events)
      expect(redactAssistantEvent(event, false)).toEqual(event);
  });
});

describe("The event for a finished provider fetch", () => {
  it("names the provider, the outcome and the profile count, and the code only on failure", () => {
    expect(
      providerFetchEvent({
        providerId: "provider-1",
        ok: true,
        code: null,
        profileCount: 12,
        source: "user",
      }),
    ).toEqual({
      type: "provider-fetch",
      providerId: "provider-1",
      ok: true,
      profileCount: 12,
      source: "user",
    });
    expect(
      providerFetchEvent({
        providerId: "provider-1",
        ok: false,
        code: "AUTH_FAILED",
        profileCount: undefined,
        source: "ai",
      }),
    ).toEqual({
      type: "provider-fetch",
      providerId: "provider-1",
      ok: false,
      code: "AUTH_FAILED",
      source: "ai",
    });
  });
});

describe("The sign-in event", () => {
  const auth = (
    providerId: string,
    authState: ProviderAuthSummary["authState"],
  ): ProviderAuthSummary => ({
    schemaVersion: 1,
    providerId,
    method: "identity-center",
    phase: null,
    approval: null,
    authState,
    expiresAt: null,
    failureCode: null,
  });

  it("is emitted once when a provider goes from not signed in to signed in", () => {
    expect(
      signInEvents(
        [auth("provider-1", "expired")],
        [auth("provider-1", "connected")],
      ),
    ).toEqual([
      {
        type: "sign-in",
        providerId: "provider-1",
        ok: true,
        source: "user",
      },
    ]);
  });

  it("is not repeated while the provider stays signed in", () => {
    expect(
      signInEvents(
        [auth("provider-1", "connected")],
        [auth("provider-1", "connected")],
      ),
    ).toEqual([]);
  });

  it("is not emitted for a provider that was not in the previous list", () => {
    expect(signInEvents([], [auth("provider-1", "connected")])).toEqual([]);
  });

  it("is not emitted while the provider stays out of sign-in", () => {
    expect(
      signInEvents(
        [auth("provider-1", "not-connected")],
        [auth("provider-1", "not-connected")],
      ),
    ).toEqual([]);
  });

  it("carries the failure code only on a failed sign-in", () => {
    expect(
      signInFailedEvent({ providerId: "provider-1", code: "TIMEOUT" }),
    ).toEqual({
      type: "sign-in",
      providerId: "provider-1",
      ok: false,
      code: "TIMEOUT",
      source: "user",
    });
  });

  it("passes through redaction intact with values withheld", () => {
    const events: AssistantEvent[] = [
      { type: "sign-in", providerId: "provider-1", ok: true, source: "user" },
      signInFailedEvent({ providerId: "provider-1", code: "TIMEOUT" }),
    ];

    for (const event of events)
      expect(redactAssistantEvent(event, false)).toEqual(event);
  });
});
