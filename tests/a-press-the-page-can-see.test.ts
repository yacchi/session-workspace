import { afterEach, describe, expect, it, vi } from "vitest";

// PRESSING IT HAS TO BE VISIBLE FROM THE PAGE THAT WAS PRESSED.
//
// The resume prompt used to remove itself the moment it was pressed and send
// the request fire-and-forget: no answer was read, nothing was drawn, and the
// worker wrote nothing down either. Every outcome therefore looked identical
// from the reader's side — the prompt disappears and the page stays expired.
// Reported three times, most recently 実測 2026-08-28:
//
//   "再開がうまく動きません。押しても何も起こらないです。
//    裏側で再開はされているようで、リロードすると復帰します。"
//
// Everything below is that sentence, taken apart: the press says it happened,
// the answer says which of the three it was, and the tab is never reloaded by
// anybody but the reader.

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean | undefined;

const CONSOLE_URL =
  "https://222222222222-old.us-east-1.console.aws.amazon.com/ec2";
const SLOT = "console.aws.amazon.com|222222222222-old";

const workerSender = (): chrome.runtime.MessageSender =>
  ({
    id: "test-extension",
    url: "chrome-extension://test-extension/service-worker.js",
  }) as chrome.runtime.MessageSender;

type Node = Record<string, unknown>;

const harness = async () => {
  const listeners: Listener[] = [];
  const sent: Array<Record<string, unknown>> = [];
  // The answer the worker gives, decided per test. `null` is the worker that
  // never answers at all.
  let answer: ((message: Record<string, unknown>) => Promise<unknown>) | null =
    null;
  let reloads = 0;
  const byId = new Map<string, Node>();
  const make = (): Node => {
    const listenerMap: Record<string, () => void> = {};
    const children: Node[] = [];
    const node: Node = {
      id: "",
      type: "",
      textContent: "",
      style: { cssText: "" },
      children,
      listeners: listenerMap,
      removed: false,
      setAttribute: () => undefined,
      addEventListener: (type: string, listener: () => void) => {
        listenerMap[type] = listener;
      },
      append: (child: unknown) => children.push(child as Node),
      appendChild: (child: unknown) => children.push(child as Node),
      querySelector: () => null,
      querySelectorAll: () => [],
      remove: () => {
        node.removed = true;
        byId.delete(node.id as string);
      },
    };
    return node;
  };
  vi.stubGlobal("chrome", {
    runtime: {
      id: "test-extension",
      getURL: (path: string) => `chrome-extension://test-extension/${path}`,
      onMessage: {
        addListener: (listener: Listener) => listeners.push(listener),
      },
      sendMessage: (message: Record<string, unknown>) => {
        sent.push(message);
        return answer ? answer(message) : new Promise(() => undefined);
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
  const root = make();
  // The attributes and events two scripts share on a real page. Nothing else
  // is shared between them.
  const attributes = new Map<string, string>();
  root.setAttribute = (name: string, value: string) => {
    attributes.set(name, value);
  };
  root.getAttribute = (name: string) => attributes.get(name) ?? null;
  root.removeAttribute = (name: string) => {
    attributes.delete(name);
  };
  const domListeners = new Map<string, Array<(event: unknown) => void>>();
  const document = {
    addEventListener: (type: string, listener: (event: unknown) => void) => {
      domListeners.set(type, [...(domListeners.get(type) ?? []), listener]);
    },
    dispatchEvent: (event: { type: string }) => {
      for (const listener of domListeners.get(event.type) ?? [])
        listener(event);
      return true;
    },
    documentElement: root,
    head: make(),
    body: {
      append: (node: unknown) =>
        byId.set((node as Node).id as string, node as Node),
    },
    createElement: () => make(),
    getElementById: (id: string) => byId.get(id) ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    location: {
      href: CONSOLE_URL,
      reload: () => {
        reloads += 1;
      },
    },
  } as unknown as Document;
  startConsoleContent(document);
  const listener = listeners[0];
  if (!listener) throw new Error("the content script registered no listener");
  const offer = (locale: "en" | "ja" = "ja") =>
    listener(
      {
        protocolVersion: 1,
        requestId: "offer-1",
        type: "SHOW_CONSOLE_RESUME_PROMPT",
        payload: { profileName: "prod-admin", locale },
      },
      workerSender(),
      () => undefined,
    );
  const resumed = () =>
    listener(
      {
        protocolVersion: 1,
        requestId: "resumed-1",
        type: "SHOW_CONSOLE_RESUMED",
        payload: { locale: "ja" },
      },
      workerSender(),
      () => undefined,
    );
  const prompt = () => byId.get("arw-resume-prompt") ?? null;
  const line = () =>
    String(((prompt()?.children as Node[]) ?? [])[0]?.textContent ?? "");
  const button = () =>
    ((prompt()?.children as Node[]) ?? []).find(
      (child) => child.type === "button",
    ) ?? null;
  const press = () =>
    (button()?.listeners as Record<string, () => void>).click();
  // The reader's click on the standing prompt, then the attributes, then the
  // event. The prompt is the orphan's, which this harness stands in for by
  // drawing one the live script did not.
  const orphanPrompt = () => {
    const host = make();
    host.id = "arw-resume-prompt";
    const sentence = make();
    sentence.textContent = "pressed by the old version";
    const orphanButton = make();
    orphanButton.type = "button";
    orphanButton.disabled = true;
    (host.children as Node[]).push(sentence, orphanButton);
    byId.set("arw-resume-prompt", host);
  };
  const click = (isTrusted: unknown, inside: boolean) => {
    const node = make();
    const host = byId.get("arw-resume-prompt");
    (document as unknown as { dispatchEvent(e: unknown): void }).dispatchEvent({
      type: "click",
      isTrusted,
      composedPath: () => (inside && host ? [node, host] : [node]),
    });
  };
  const request = (slot: unknown, locale: unknown) => {
    attributes.clear();
    if (slot !== undefined)
      attributes.set("data-arw-handoff-slot", String(slot));
    if (locale !== undefined)
      attributes.set("data-arw-handoff-locale", String(locale));
    (
      document as unknown as { dispatchEvent(e: { type: string }): void }
    ).dispatchEvent({
      type: "arw-resume-handoff",
    });
    return attributes.get("data-arw-handoff-taken") === "1";
  };
  const handoff = (slot: unknown, locale: unknown) => {
    click(true, true);
    return request(slot, locale);
  };
  return {
    orphanPrompt,
    click,
    request,
    handoff,
    attribute: (name: string) => attributes.get(name) ?? null,
    offer,
    resumed,
    prompt,
    line,
    button,
    press,
    sent,
    reloads: () => reloads,
    answers: (
      reply: (message: Record<string, unknown>) => Promise<unknown>,
    ) => {
      answer = reply;
    },
  };
};

const settled = () => new Promise((done) => setTimeout(done, 0));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe("the press on the page that expired", () => {
  it("stays where it was pressed and says what is running", async () => {
    const h = await harness();
    h.answers(() => new Promise(() => undefined));
    h.offer();

    h.press();

    expect(h.prompt()).not.toBeNull();
    expect(h.line()).toBe("再開しています…");
    // The slot it names is the one this page is showing, read from its own
    // URL — never anything the worker told it.
    expect(h.sent).toMatchObject([
      {
        type: "START_CONSOLE_RESUME",
        payload: { identitySlotKey: SLOT },
      },
    ]);
  });

  // Each press is a real AWS session. The second one is refused by the button
  // being unpressable — which is also the thing the reader can see.
  it("cannot be sent twice", async () => {
    const h = await harness();
    h.answers(() => new Promise(() => undefined));
    h.offer();

    h.press();
    h.press();

    expect(h.sent).toHaveLength(1);
  });

  // "裏側で再開はされているようで、リロードすると復帰します" — the Console renders
  // once from the session it loaded under, so the page stays expired however
  // healthy the session behind it now is.
  it("says the page is behind, and leaves the reload to the reader", async () => {
    const h = await harness();
    h.answers(async (message) => ({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: true,
      state: "resumed",
    }));
    h.offer();

    h.press();
    await settled();

    expect(h.line()).toContain("再開しました");
    expect(h.reloads()).toBe(0);
    (h.button()?.listeners as Record<string, () => void>).click();
    expect(h.reloads()).toBe(1);
  });

  it("says it failed, and offers the press again when another would be taken", async () => {
    const h = await harness();
    h.answers(async (message) => ({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: false,
      retryable: true,
    }));
    h.offer();

    h.press();
    await settled();

    expect(h.line()).toContain("再開できませんでした");
    (h.button()?.listeners as Record<string, () => void>).click();
    expect(h.sent).toHaveLength(2);
  });

  // A refusal a second press cannot change. The popup is where the manual way
  // back lives, so that is what the reader is pointed at.
  it("offers no second press when another would be refused", async () => {
    const h = await harness();
    h.answers(async (message) => ({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: false,
      retryable: false,
    }));
    h.offer();

    h.press();
    await settled();

    expect(h.line()).toContain("ポップアップ");
    expect(h.button()).toBeNull();
  });

  // A worker replaced mid-flight is not slow, it is silent. Without a floor
  // under the silence the reader reads "再開しています…" for the rest of the
  // tab's life — the same defect wearing a different sentence.
  it("does not leave the reader waiting for an answer that never comes", async () => {
    vi.useFakeTimers();
    const h = await harness();
    h.answers(() => new Promise(() => undefined));
    h.offer();

    h.press();
    await vi.advanceTimersByTimeAsync(30_000);

    expect(h.line()).toContain("再開できませんでした");
    expect(h.button()).not.toBeNull();
  });

  // The page holding a script from a version that is gone. `chrome.runtime.id`
  // is undefined in an orphaned script, and every `chrome.*` call from one
  // throws synchronously. A live script on the same page is asked first; with
  // none there, the reader is pointed at the popup — never at a reload, which
  // lands an expired page on the sign-in page. 内部仕様書 §4.4。
  it("points at the popup, not a reload, when no live script takes the press", async () => {
    const h = await harness();
    h.offer();
    Object.defineProperty(chrome.runtime, "id", {
      configurable: true,
      value: undefined,
    });

    h.press();

    expect(h.line()).toBe(
      "拡張機能が更新されました。拡張機能のポップアップから再開してください。",
    );
    expect(h.line()).not.toContain("再読み込み");
    expect(h.button()).toBeNull();
    expect(h.sent).toEqual([]);
    // The request does not outlive the dispatch.
    expect(h.attribute("data-arw-handoff-slot")).toBeNull();
    expect(h.attribute("data-arw-handoff-locale")).toBeNull();
  });

  it("says it in English", async () => {
    const h = await harness();
    h.offer("en");
    Object.defineProperty(chrome.runtime, "id", {
      configurable: true,
      value: undefined,
    });

    h.press();

    expect(h.line()).toBe(
      "The extension was updated. Resume from the extension's popup.",
    );
  });

  describe("a press handed over by an orphaned script", () => {
    it("is sent for that slot, and the prompt shows the state", async () => {
      const h = await harness();
      h.answers(async (message) => ({
        protocolVersion: 1,
        requestId: message.requestId,
        ok: true,
        state: "awaiting-sign-in",
      }));
      h.orphanPrompt();

      expect(h.handoff(SLOT, "ja")).toBe(true);
      expect(h.line()).toBe("再開しています…");
      expect(h.sent).toMatchObject([
        { type: "START_CONSOLE_RESUME", payload: { identitySlotKey: SLOT } },
      ]);
      await settled();

      expect(h.line()).toContain("Identity Center へのサインイン");
      expect(h.button()).toBeNull();
      expect(h.attribute("data-arw-handoff-slot")).toBeNull();
    });

    it("keeps the locale it was pressed in", async () => {
      const h = await harness();
      h.answers(() => new Promise(() => undefined));
      h.orphanPrompt();

      h.handoff(SLOT, "en");

      expect(h.line()).toBe("Resuming…");
    });

    it("is not taken twice", async () => {
      const h = await harness();
      h.answers(() => new Promise(() => undefined));
      h.orphanPrompt();

      expect(h.handoff(SLOT, "ja")).toBe(true);
      expect(h.handoff(SLOT, "ja")).toBe(false);

      expect(h.sent).toHaveLength(1);
    });

    // The page can fire the same event. Anything but the exact shape, for this
    // page's own slot, is nothing to act on and nothing to acknowledge.
    it.each([
      ["another slot", "console.aws.amazon.com|333333333333-other", "ja"],
      ["a locale the extension does not support", SLOT, "it"],
      ["no locale", SLOT, undefined],
      ["no slot", undefined, "ja"],
    ])("is ignored for %s", async (_name, slot, locale) => {
      const h = await harness();
      h.orphanPrompt();

      expect(h.handoff(slot, locale)).toBe(false);

      expect(h.sent).toEqual([]);
      expect(h.line()).toBe("pressed by the old version");
    });

    // The live script's own prompt has its own button; an event is not a press
    // on it.
    it("is ignored when this script's own prompt stands", async () => {
      const h = await harness();
      h.offer();

      expect(h.handoff(SLOT, "ja")).toBe(false);

      expect(h.sent).toEqual([]);
      expect(h.button()?.disabled).not.toBe(true);
    });

    it("is ignored when no prompt stands", async () => {
      const h = await harness();

      expect(h.handoff(SLOT, "ja")).toBe(false);

      expect(h.sent).toEqual([]);
    });

    it("is not acknowledged by a script whose own context is gone", async () => {
      const h = await harness();
      h.orphanPrompt();
      Object.defineProperty(chrome.runtime, "id", {
        configurable: true,
        value: undefined,
      });

      expect(h.handoff(SLOT, "ja")).toBe(false);

      expect(h.sent).toEqual([]);
    });

    it.each([
      ["no click", null],
      ["an untrusted click", false],
      ["a click with no isTrusted", undefined],
      ["a trusted click outside the prompt", "outside"],
    ])("is not taken after %s", async (_name, kind) => {
      const h = await harness();
      h.answers(() => new Promise(() => undefined));
      h.orphanPrompt();
      if (kind === "outside") h.click(true, false);
      else if (kind !== null) h.click(kind, true);

      expect(h.request(SLOT, "ja")).toBe(false);

      expect(h.sent).toEqual([]);
      expect(h.line()).toBe("pressed by the old version");
    });

    it("is not taken once the click's task has ended", async () => {
      const h = await harness();
      h.answers(() => new Promise(() => undefined));
      h.orphanPrompt();
      h.click(true, true);
      await settled();

      expect(h.request(SLOT, "ja")).toBe(false);

      expect(h.sent).toEqual([]);
      expect(h.line()).toBe("pressed by the old version");
    });

    it("is taken when microtasks ran between the click and the handoff", async () => {
      const h = await harness();
      h.answers(() => new Promise(() => undefined));
      h.orphanPrompt();
      h.click(true, true);
      await Promise.resolve();

      expect(h.request(SLOT, "ja")).toBe(true);
      expect(h.sent).toHaveLength(1);
    });

    it("is not taken again without a new click", async () => {
      const h = await harness();
      h.answers(() => new Promise(() => undefined));
      h.orphanPrompt();

      expect(h.handoff(SLOT, "ja")).toBe(true);
      h.orphanPrompt();

      expect(h.request(SLOT, "ja")).toBe(false);
      expect(h.sent).toHaveLength(1);
    });
  });

  // An answer from a build that does not agree about the shape is not read as
  // a success. It reads as a refusal the reader may press again, which is the
  // only reading that leaves them something to do.
  it("does not read an answer it cannot parse as a resume", async () => {
    const h = await harness();
    h.answers(async () => ({ ok: true }));
    h.offer();

    h.press();
    await settled();

    expect(h.line()).toContain("再開できませんでした");
    expect(h.button()).not.toBeNull();
  });

  // The sign-in is awaited: the approval window is open and the resume runs
  // once it is approved. Nothing here can answer it, so no second press.
  it("says a sign-in is awaited, and offers no second press", async () => {
    const h = await harness();
    h.answers(async (message) => ({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: true,
      state: "awaiting-sign-in",
    }));
    h.offer();

    h.press();
    await settled();

    expect(h.line()).toBe(
      "IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると、このロールで再開します。",
    );
    expect(h.button()).toBeNull();
    expect(h.sent).toHaveLength(1);
    expect(h.reloads()).toBe(0);
  });

  it("says a sign-in is awaited in English", async () => {
    const h = await harness();
    h.answers(async (message) => ({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: true,
      state: "awaiting-sign-in",
    }));
    h.offer("en");

    h.press();
    await settled();

    expect(h.line()).toBe(
      "You need to sign in to IAM Identity Center. Approve it in the window that opened to resume this role.",
    );
    expect(h.button()).toBeNull();
  });

  // The sign-in can end before its press's answer arrives. The outcome the
  // page was told first stands, and the late waiting line does not cover it.
  it("leaves the resumed outcome up when the awaiting answer arrives late", async () => {
    const h = await harness();
    let release: () => void = () => undefined;
    h.answers(
      (message) =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              state: "awaiting-sign-in",
            });
        }),
    );
    h.offer();

    h.press();
    h.resumed();
    release();
    await settled();

    expect(h.line()).toContain("再開しました");
    expect(h.button()).not.toBeNull();
  });

  it("leaves a fresh offer up when the awaiting answer arrives late", async () => {
    const h = await harness();
    let release: () => void = () => undefined;
    h.answers(
      (message) =>
        new Promise((resolve) => {
          release = () =>
            resolve({
              protocolVersion: 1,
              requestId: message.requestId,
              ok: true,
              state: "awaiting-sign-in",
            });
        }),
    );
    h.offer();

    h.press();
    h.offer();
    release();
    await settled();

    expect(h.line()).toBe("prod-admin のセッションが期限切れです。");
    expect(h.button()?.textContent).toBe("このロールで再開");
  });

  it("gives way to the resumed run's outcome after the awaiting line", async () => {
    const h = await harness();
    h.answers(async (message) => ({
      protocolVersion: 1,
      requestId: message.requestId,
      ok: true,
      state: "awaiting-sign-in",
    }));
    h.offer();

    h.press();
    await settled();
    h.resumed();

    expect(h.line()).toContain("再開しました");
  });
});
