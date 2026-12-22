import { afterEach, describe, expect, it, vi } from "vitest";
import {
  FakeElement,
  installFakeDocument,
  removeFakeDocument,
} from "./fake-dom";

const EXTENSION_ID = "test-extension";
const DIAGNOSTICS_KEY = "configuration.provider.diagnostics";

type Diagnostic = {
  providerId: string;
  area: string;
  level: string;
  code: string;
  detail?: string;
  count?: number;
};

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
type Reply = (message: Message, respond: (response: unknown) => void) => void;

const boot = async (reply: Reply, localReads = async () => ({})) => {
  installFakeDocument();
  const main = new FakeElement("main");
  const surface = document as unknown as {
    querySelector: () => FakeElement;
    body: FakeElement;
  };
  surface.querySelector = () => main;
  surface.body = new FakeElement("body");
  const session = new MemoryArea();
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: {
      runtime: {
        id: EXTENSION_ID,
        getURL: (path: string) => `chrome-extension://${EXTENSION_ID}/${path}`,
        sendMessage: (
          message: Message,
          respond?: (response: unknown) => void,
        ) => reply(message, respond ?? (() => undefined)),
        onMessage: { addListener: () => undefined },
      },
      storage: {
        local: {
          get: localReads,
          set: async () => undefined,
          remove: async () => undefined,
        },
        sync: {
          get: async () => ({}),
          set: async () => undefined,
          remove: async () => undefined,
        },
        session,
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
  return { main, session };
};

const waitFor = async (done: () => boolean, ticks = 300): Promise<void> => {
  for (let tick = 0; tick < ticks && !done(); tick++)
    await new Promise((resolve) => setTimeout(resolve, 10));
};

const diagnosticsOf = (session: MemoryArea): Diagnostic[] =>
  (session.value[DIAGNOSTICS_KEY] ?? []) as Diagnostic[];
const paintsOf = (session: MemoryArea): Diagnostic[] =>
  diagnosticsOf(session).filter((event) => event.code === "POPUP_PAINTED");
const paintCount = (session: MemoryArea): number =>
  paintsOf(session).reduce((total, event) => total + (event.count ?? 1), 0);

const answerSessionViewAtOnce: Reply = (message, respond) => {
  if (message.type !== "GET_SESSION_VIEW") return;
  setTimeout(
    () =>
      respond({
        protocolVersion: 2,
        requestId: message.requestId,
        ok: true,
        sections: [],
      }),
    0,
  );
};

afterEach(() => {
  removeFakeDocument();
  vi.resetModules();
});

describe("the popup paints without waiting for the worker", () => {
  it("shows the popup at the deadline when the browser's own reads hang", async () => {
    const { main, session } = await boot(
      () => undefined,
      () => new Promise<never>(() => undefined),
    );
    expect(main.hidden).toBe(true);

    await waitFor(() => !main.hidden, 400);
    expect(main.hidden).toBe(false);

    await waitFor(() => paintCount(session) > 0, 200);
    const [paint] = paintsOf(session);
    expect(paint).toMatchObject({
      providerId: "popup",
      area: "popup",
      level: "info",
      code: "POPUP_PAINTED",
    });
    expect(paint.detail).toMatch(/(^| )decision=late( |$)/);
    const elapsed = Number(/elapsedMs=(\d+)/.exec(paint.detail ?? "")?.[1]);
    expect(elapsed).toBeGreaterThanOrEqual(1500);
  }, 15_000);

  it("paints once, without a late decision, when the worker answers at once", async () => {
    const { main, session } = await boot(answerSessionViewAtOnce);

    await waitFor(() => !main.hidden, 400);
    expect(main.hidden).toBe(false);

    await new Promise((done) => setTimeout(done, 1700));
    expect(paintCount(session)).toBe(1);
    expect(paintsOf(session)[0].detail ?? "").not.toMatch(/decision=late/);
    expect(paintsOf(session)[0].detail ?? "").toMatch(
      /(^| )startedMs=\d+( |$)/,
    );
    expect(
      diagnosticsOf(session).some(
        (event) => event.code === "POPUP_VIEW_FAILED",
      ),
    ).toBe(false);
    expect(main.hidden).toBe(false);
  }, 15_000);
});
