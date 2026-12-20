import { afterEach, describe, expect, it, vi } from "vitest";

import { PrismConsoleSessions } from "../src/background/console-protocols";
import type { IdentitySlotKey } from "../src/domain/session";
import type { ConsoleSwitchPayload } from "../src/shared/messages";

const slotKey = "console.aws.amazon.com|slot-a" as IdentitySlotKey;

const payload: ConsoleSwitchPayload = {
  transitionId: "t1",
  targetProfileName: "working",
  accountRef: "210987654321",
  roleName: "example-admin",
  displayName: null,
  color: null,
  region: null,
};

const grant = (pad: number): string =>
  JSON.stringify({
    destination: "https://slot-b.us-east-1.console.aws.amazon.com/console/home",
    pad: "x".repeat(pad),
  });

const streamed = (text: string, status = 200): Response =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        const bytes = new TextEncoder().encode(text);
        for (let i = 0; i < bytes.length; i += 8192)
          controller.enqueue(bytes.slice(i, i + 8192));
        controller.close();
      },
    }),
    { status },
  );

const TAB_ID = 7;
const TAB_URL = "https://console.aws.amazon.com/console/home";

const setup = (answer: Response) => {
  const note = vi.fn();
  const measureSwitch = vi.fn(async () => undefined);
  vi.stubGlobal("fetch", async () => answer);
  vi.stubGlobal("chrome", { tabs: { update: async () => ({}) } });
  return { note, sessions: new PrismConsoleSessions({ note, measureSwitch }) };
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("an oversized switch answer", () => {
  it("is refused and never read as a grant", async () => {
    const { note, sessions } = setup(streamed(grant(70_000)));

    expect(
      await sessions.submit(TAB_ID, slotKey, TAB_URL, payload, TAB_ID),
    ).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_DESTINATION_REFUSED",
    });
    expect(note).toHaveBeenCalledWith(
      "CONSOLE_SWITCH_RESPONSE_TOO_LARGE",
      TAB_ID,
    );
    expect(note).toHaveBeenCalledWith("CONSOLE_SWITCH_REFUSED", TAB_ID);
  });

  it("within the cap is still accepted from a streamed answer", async () => {
    const { note, sessions } = setup(streamed(grant(100)));

    const result = await sessions.submit(
      TAB_ID,
      slotKey,
      TAB_URL,
      payload,
      TAB_ID,
    );

    expect(result.ok).toBe(true);
    expect(note).not.toHaveBeenCalledWith(
      "CONSOLE_SWITCH_RESPONSE_TOO_LARGE",
      expect.anything(),
    );
  });

  it("that cannot be read is refused without a size note", async () => {
    const { note, sessions } = setup(streamed("not json"));

    expect(
      await sessions.submit(TAB_ID, slotKey, TAB_URL, payload, TAB_ID),
    ).toEqual({
      ok: false,
      code: "CONSOLE_SWITCH_DESTINATION_REFUSED",
    });
    expect(note).not.toHaveBeenCalledWith(
      "CONSOLE_SWITCH_RESPONSE_TOO_LARGE",
      expect.anything(),
    );
  });
});
