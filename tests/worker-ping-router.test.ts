import { afterEach, describe, expect, it } from "vitest";
import { registerMessageRouter } from "../src/background/message-router";
import { ConfigurationService } from "../src/application/configuration-service";
import { SessionService } from "../src/application/session-service";

const EXTENSION_ID = "test-extension";

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean | undefined;

const listeners: Listener[] = [];

const stubChrome = (): void => {
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        onMessage: {
          addListener: (listener: Listener) => listeners.push(listener),
        },
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
      },
      storage: {
        local: { get: async () => ({}), set: async () => undefined },
        session: { get: async () => ({}), set: async () => undefined },
      },
      tabs: { query: async () => [] },
      windows: {},
    },
  });
};

const register = (): void => {
  const service = new ConfigurationService({
    read: async () => null,
    write: async () => undefined,
  } as never);
  registerMessageRouter(service, {}, {
    sessions: new SessionService(),
    elevation: {} as never,
    lifecycle: {} as never,
  } as never);
};

const ping = (requestId = "ping-1") => ({
  protocolVersion: 1,
  requestId,
  type: "WORKER_PING",
  payload: {},
});

const answerSynchronously = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
): { answered: unknown[]; handled: boolean | undefined } => {
  const answered: unknown[] = [];
  const listener = listeners[0];
  if (!listener) throw new Error("the router registered no listener");
  const handled = listener(message, sender, (response) =>
    answered.push(response),
  );
  return { answered, handled };
};

afterEach(() => {
  listeners.length = 0;
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("the worker answers liveness pings", () => {
  it("answers an extension page at once, before anything else is awaited", () => {
    stubChrome();
    register();
    const { answered, handled } = answerSynchronously(ping(), {
      id: EXTENSION_ID,
      url: `chrome-extension://${EXTENSION_ID}/popup.html`,
    } as chrome.runtime.MessageSender);
    expect(answered).toEqual([
      { protocolVersion: 1, requestId: "ping-1", ok: true },
    ]);
    expect(handled).toBe(false);
  });

  it("refuses a ping from outside the extension's own pages", () => {
    stubChrome();
    register();
    const { answered } = answerSynchronously(ping(), {
      id: EXTENSION_ID,
      url: "https://example.com/",
    } as chrome.runtime.MessageSender);
    expect(answered).toEqual([
      {
        protocolVersion: 1,
        requestId: "ping-1",
        ok: false,
        code: "UNSUPPORTED_SENDER",
      },
    ]);
  });
});
