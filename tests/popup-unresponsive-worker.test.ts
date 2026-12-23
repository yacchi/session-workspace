import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";
import { popupCopyEn } from "../src/locales/en/popup";
import { workerLivenessCopyEn } from "../src/locales/en/worker-liveness";

const EXTENSION_ID = "test-extension";
const UNRESPONSIVE_TEXT = workerLivenessCopyEn.unresponsive;

const LOADING_TEXT = popupCopyEn.configurationLoading;

class MemoryArea {
  value: Record<string, unknown> = {};
  async get(key: string): Promise<Record<string, unknown>> {
    return key in this.value ? { [key]: structuredClone(this.value[key]) } : {};
  }
  async set(value: Record<string, unknown>): Promise<void> {
    Object.assign(this.value, structuredClone(value));
  }
  async remove(key: string): Promise<void> {
    delete this.value[key];
  }
}

type Message = { type?: string; requestId?: string };

const created: FakeElement[] = [];

const boot = async (
  sessionAnswerDelayMs: number | null,
  configurationDelivered = true,
) => {
  installFakeDocument();
  const createElement = document.createElement.bind(document);
  (
    document as unknown as { createElement: (tag: string) => FakeElement }
  ).createElement = (tag: string) => {
    const element = createElement(tag) as unknown as FakeElement;
    created.push(element);
    return element;
  };
  const main = new FakeElement("main");
  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => main;
  surface.body = new FakeElement("body");
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
        sendMessage: (
          message: Message,
          respond?: (response: unknown) => void,
        ) => {
          if (!respond) return;
          if (message.type === "GET_ACTIVE_CONFIGURATION")
            setTimeout(
              () =>
                respond(
                  configurationDelivered
                    ? {
                        protocolVersion: 1,
                        requestId: message.requestId,
                        ok: true,
                        active: null,
                      }
                    : undefined,
                ),
              0,
            );
          if (
            message.type === "GET_SESSION_VIEW" &&
            sessionAnswerDelayMs !== null
          )
            setTimeout(
              () =>
                respond({
                  protocolVersion: 2,
                  requestId: message.requestId,
                  ok: true,
                  sections: [],
                }),
              sessionAnswerDelayMs,
            );
        },
        onMessage: { addListener: () => undefined },
      },
      storage: {
        local: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
        },
        sync: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
        },
        session: new MemoryArea(),
        onChanged: { addListener: () => undefined },
      },
      tabs: {
        query: async () => [],
        create: async () => ({ id: 1 }),
      },
      windows: {
        getCurrent: async () => ({ id: 1, incognito: false }),
      },
      permissions: { contains: async () => true },
      i18n: { getUILanguage: () => "en" },
    },
  });
  await import("../src/popup");
  const status = created.find((element) => element.id === "status");
  if (!status) throw new Error("the popup status line was not created");
  return status;
};

const restartButton = () =>
  created.find(
    (element) => element.className === "restart-extension",
  )! as unknown as FakeElement & { hidden: boolean };

const troubleshootingLink = () =>
  created.find((element) => element.className === "guide-link")! as unknown as {
    hidden: boolean;
    href: string;
  };

beforeEach(() => {
  created.length = 0;
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  removeFakeDocument();
  vi.resetModules();
});

describe("the popup when the worker never answers", () => {
  it("shows the unresponsive message as an alert instead of the loading text", async () => {
    const status = await boot(null);
    await vi.advanceTimersByTimeAsync(4_900);
    expect(status.textContent).not.toBe(UNRESPONSIVE_TEXT);
    await vi.advanceTimersByTimeAsync(200);
    expect(status.textContent).toBe(UNRESPONSIVE_TEXT);
    expect(status.getAttribute("role")).toBe("alert");
    expect(troubleshootingLink().hidden).toBe(false);
    expect(troubleshootingLink().href).toContain("/help.html#stays-on-loading");
    expect(
      created.filter((element) => element.textContent === LOADING_TEXT),
    ).toEqual([]);
  });

  it("restarts the extension only when the button is pressed", async () => {
    await boot(null);
    const reload = vi.fn();
    Object.assign(chrome.runtime, { reload });
    expect(restartButton().hidden).toBe(true);
    await vi.advanceTimersByTimeAsync(5_100);
    expect(restartButton().hidden).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    restartButton().dispatch("click");
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it("clears the message when a real answer arrives late", async () => {
    const status = await boot(7_000);
    await vi.advanceTimersByTimeAsync(5_100);
    expect(status.textContent).toBe(UNRESPONSIVE_TEXT);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(status.textContent).toBe("");
    expect(status.getAttribute("role")).toBe("status");
    expect(troubleshootingLink().hidden).toBe(true);
  });
});
