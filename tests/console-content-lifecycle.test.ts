import { afterEach, describe, expect, it, vi } from "vitest";

// THE OTHER END OF THE CONTRACT the router was just pinned to.
//
// The background asks a Console page what it sees; this is the page answering.
// It runs inside AWS's own page, it is the least covered file in the extension
// (37.7%), and the answers it gives decide whether a reader's session is
// written off, reloaded, or left alone.
//
// What is pinned here is who it answers at all, and what the absence of a
// dialog means. Both are read wrongly by default.

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean | undefined;

const workerSender = (): chrome.runtime.MessageSender =>
  ({
    id: "test-extension",
    url: "chrome-extension://test-extension/service-worker.js",
  }) as chrome.runtime.MessageSender;

const start = async (): Promise<Listener> => {
  const listeners: Listener[] = [];
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      getURL: (path: string) => `chrome-extension://test-extension/${path}`,
      onMessage: {
        addListener: (listener: Listener) => listeners.push(listener),
      },
    },
    storage: {
      local: { get: async () => ({}) },
      onChanged: { addListener: () => undefined },
    },
  });
  const { startConsoleContent } = await import(
    "../src/content/console/console-content-script"
  );
  // The least a Console page can be: no session menu, no slot, nothing to
  // observe. Every answer below is about exactly that page.
  const element = () => ({
    tagName: "div",
    style: {},
    setAttribute: () => undefined,
    append: () => undefined,
    appendChild: () => undefined,
    remove: () => undefined,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => undefined,
    textContent: "",
  });
  const document = {
    documentElement: element(),
    head: element(),
    body: element(),
    createElement: () => element(),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => undefined,
    location: { href: "https://ap-northeast-1.console.aws.amazon.com/" },
  } as unknown as Document;
  startConsoleContent(document);
  const listener = listeners[0];
  if (!listener) throw new Error("the content script registered no listener");
  return listener;
};

const ask = async (
  listener: Listener,
  message: unknown,
  sender: chrome.runtime.MessageSender,
): Promise<unknown> => {
  let answer: unknown;
  listener(message, sender, (response) => {
    answer = response;
  });
  await new Promise((done) => setTimeout(done, 0));
  return answer;
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const expiredRequest = () => ({
  protocolVersion: 1,
  requestId: "req-1",
  type: "OBSERVE_EXPIRED_STATE",
  payload: {},
});

describe("what a Console page says about its own expiry", () => {
  // NOT FINDING THE DIALOG IS THE ANSWER, not a failure to look.
  //
  // AWS puts an expiry dialog on the page when the session ends, so its absence
  // is what "still alive" looks like. The script only ever runs on a Console —
  // the manifest sees to that — so it does not have to prove the page is one
  // before answering this particular question.
  //
  // Written down because the opposite reading is the obvious one, and a reader
  // who assumes it will "fix" this into refusing every healthy page.
  it("reads the absence of an expiry dialog as not expired", async () => {
    const listener = await start();

    expect(await ask(listener, expiredRequest(), workerSender())).toEqual({
      protocolVersion: 1,
      requestId: "req-1",
      ok: true,
      result: { kind: "not_expired" },
    });
  });

  // Anything that is not the extension's own worker gets no answer at all —
  // not a refusal, which would itself be information.
  it("does not answer a sender that is not the worker", async () => {
    const listener = await start();

    expect(
      await ask(listener, expiredRequest(), {
        id: "somebody-else",
        url: "https://evil.example/",
      } as chrome.runtime.MessageSender),
    ).toBeUndefined();
  });

  it("ignores a message it does not recognise", async () => {
    const listener = await start();

    expect(
      await ask(
        listener,
        { protocolVersion: 1, requestId: "req-2", type: "NONSENSE" },
        workerSender(),
      ),
    ).toBeUndefined();
  });
});
