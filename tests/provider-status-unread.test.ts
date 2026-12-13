import { describe, expect, it } from "vitest";

import {
  ProviderMessageError,
  RETRYABLE_PROVIDER_MESSAGE_ATTEMPTS,
  sendProviderMessageWithRetry,
} from "../src/application/provider-ui";

const request = {
  protocolVersion: 1 as const,
  requestId: "status-1",
  type: "GET_PROVIDER_STATUS" as const,
  payload: {},
};

// After a browser restart the service worker is cold, and the FIRST message is
// the one that has to wake it. That message is the read every control on the
// popup depends on: when it failed, the provider list stayed unknown, every
// button was disabled, and the only thing on screen was a Connect that could
// not be pressed with no explanation of why.
describe("The read the popup's controls depend on", () => {
  it("waits for a service worker that is still starting", async () => {
    let attempts = 0;
    const response = await sendProviderMessageWithRetry(request, {
      intervalMs: 0,
      send: async () => {
        attempts += 1;
        if (attempts < 4)
          throw new ProviderMessageError("PROVIDER_MESSAGE_NOT_DELIVERED");
        return { protocolVersion: 1, requestId: "status-1", ok: true } as never;
      },
    });

    expect(attempts).toBe(4);
    expect(response).toBeTruthy();
  });

  it("allows enough attempts to cover a browser start, and then gives up", async () => {
    expect(RETRYABLE_PROVIDER_MESSAGE_ATTEMPTS).toBeGreaterThanOrEqual(8);
    let attempts = 0;
    await expect(
      sendProviderMessageWithRetry(request, {
        intervalMs: 0,
        send: async () => {
          attempts += 1;
          throw new ProviderMessageError("PROVIDER_MESSAGE_NOT_DELIVERED");
        },
      }),
    ).rejects.toBeInstanceOf(ProviderMessageError);
    expect(attempts).toBe(RETRYABLE_PROVIDER_MESSAGE_ATTEMPTS);
  });

  // An answer that was not ours will not become ours by being asked again.
  it("does not retry an answer that was delivered and rejected", async () => {
    let attempts = 0;
    await expect(
      sendProviderMessageWithRetry(request, {
        intervalMs: 0,
        send: async () => {
          attempts += 1;
          throw new ProviderMessageError("PROVIDER_RESPONSE_INVALID");
        },
      }),
    ).rejects.toBeInstanceOf(ProviderMessageError);
    expect(attempts).toBe(1);
  });
});
