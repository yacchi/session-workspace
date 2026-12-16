import { afterEach, describe, expect, it, vi } from "vitest";

import {
  removeResumePrompt,
  showResumeFailed,
  showResumePrompt,
  showResumeReloading,
  showResumeResumed,
  showResumeStale,
  showResumeUnderWay,
  showSourceLapsedNotice,
  standingResumePrompt,
} from "../src/content/console/resume-prompt";

// OFFERING THE WAY BACK where the reader is looking.
//
// A session nobody came back to is allowed to lapse now, so that an unattended
// browser stops minting an AWS session every hour for nobody. The trade only
// holds if getting back is cheap — and "open the popup, open a disclosure, find
// the row" is not cheap when the reader is staring at AWS's own expiry dialog.
//
// Everything below is about the two ways this could go wrong: doing something
// to AWS's page that it did not ask for, and being pressable twice.

const fakeDocument = () => {
  const created: Array<Record<string, unknown>> = [];
  const byId = new Map<string, Record<string, unknown>>();
  const make = () => {
    const listeners: Record<string, () => void> = {};
    const children: Array<Record<string, unknown>> = [];
    const node: Record<string, unknown> = {
      id: "",
      type: "",
      textContent: null,
      style: { cssText: "" },
      attributes: {} as Record<string, string>,
      removed: false,
      listeners,
      children,
      setAttribute(name: string, value: string) {
        (node.attributes as Record<string, string>)[name] = value;
      },
      addEventListener(type: string, listener: () => void) {
        listeners[type] = listener;
      },
      append(child: unknown) {
        children.push(child as Record<string, unknown>);
      },
      remove() {
        node.removed = true;
        byId.delete(node.id as string);
      },
    };
    return node;
  };
  return {
    created,
    byId,
    document: {
      getElementById: (id: string) =>
        (byId.get(id) ?? null) as unknown as { remove(): void } | null,
      createElement: () => {
        const node = make();
        created.push(node);
        return node as never;
      },
      body: {
        append: (node: unknown) => {
          const element = node as Record<string, unknown>;
          byId.set(element.id as string, element);
        },
      },
      documentElement: {
        append: (node: unknown) => {
          const element = node as Record<string, unknown>;
          byId.set(element.id as string, element);
        },
      },
    },
  };
};

const buttonOf = (host: Record<string, unknown>) =>
  (host.children as Array<Record<string, unknown>>).find(
    (child) => child.type === "button",
  )!;

const spinnerOf = (host: Record<string, unknown>) =>
  (host.children as Array<Record<string, unknown>>).find(
    (child) =>
      (child.attributes as Record<string, string>).class ===
      "arw-resume-spinner",
  )!;

const shown = (node: Record<string, unknown>) =>
  !String((node.style as { cssText: string }).cssText).includes("display:none");

// THE PAGE MAY BE HOLDING A SCRIPT FROM A VERSION THAT IS GONE.
//
// A content script keeps running after the extension is reloaded or updated,
// and every `chrome.*` call from it throws `Extension context invalidated` —
// synchronously, so the `.catch` that looks like it covers the send never runs.
// Inside a click handler that is an uncaught error, and to the reader it is a
// button that does nothing. 実測 2026-08-25.
describe("When the page's script has been orphaned", () => {
  it("says what to do, instead of leaving a button that does nothing", () => {
    const fake = fakeDocument();
    showResumePrompt(fake.document, "sandbox-admin", "ja", () => undefined);

    showResumeStale(fake.document, "ja");

    const host = fake.byId.get("arw-resume-prompt")!;
    const children = host.children as Array<Record<string, unknown>>;
    // The button is gone with everything else: nothing this script can call
    // will answer, so offering a press would be the same lie again.
    expect(children.some((child) => child.type === "button")).toBe(false);
    // And no reload is advised: an expired page reloads onto the sign-in page.
    const text = String(children[0]?.textContent);
    expect(text).toContain("ポップアップ");
    expect(text).not.toContain("再読み込み");
  });

  it("says nothing when there is no prompt to replace", () => {
    const fake = fakeDocument();

    showResumeStale(fake.document, "en");

    expect(fake.created).toEqual([]);
  });
});

describe("The prompt that offers the way back", () => {
  it("names the profile and the act, in the reader's language", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "ja", () => {});

    const host = fake.byId.get("arw-resume-prompt")!;
    const line = (host.children as Array<Record<string, unknown>>)[0];
    expect(line.textContent).toBe("prod-admin のセッションが期限切れです。");
    expect(buttonOf(host).textContent).toBe("このロールで再開");

    const english = fakeDocument();
    showResumePrompt(english.document, "prod-admin", "en", () => {});
    const other = english.byId.get("arw-resume-prompt")!;
    expect(
      (other.children as Array<Record<string, unknown>>)[0].textContent,
    ).toBe("The prod-admin session has expired.");
  });

  // Worth interrupting for, unlike the renewal notice: nothing the reader does
  // on this page will work until it is answered.
  it("announces itself, because the page is not usable until it is answered", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "en", () => {});

    expect(
      (fake.byId.get("arw-resume-prompt")!.attributes as Record<string, string>)
        .role,
    ).toBe("alert");
  });

  // It must not move the Console's own layout under somebody mid-form.
  it("floats rather than taking part in the page's layout", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "en", () => {});

    const css = (
      fake.byId.get("arw-resume-prompt")!.style as { cssText: string }
    ).cssText;
    expect(css).toContain("position:fixed");
  });

  it("asks for the resume when pressed", () => {
    const fake = fakeDocument();
    let asked = 0;

    showResumePrompt(fake.document, "prod-admin", "en", () => {
      asked += 1;
    });
    const host = fake.byId.get("arw-resume-prompt")!;
    (buttonOf(host).listeners as Record<string, () => void>).click();

    expect(asked).toBe(1);
  });

  // WHAT THE PRESS LEAVES ON SCREEN, and the correction of 2026-08-28.
  //
  // It used to remove itself the moment it was pressed — to stop a second press
  // for a resume already under way, on the grounds that "the reader cannot see
  // that it is". Taking the prompt away does not make a resume visible; it
  // makes the press invisible too. Three reports of the same symptom, each one
  // "押しても何も起こらない。リロードすると復帰する".
  it("says that the resume is running, where the button was", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "ja", () => {});
    const host = fake.byId.get("arw-resume-prompt")!;
    (buttonOf(host).listeners as Record<string, () => void>).click();

    expect(host.removed).toBe(false);
    expect(fake.byId.get("arw-resume-prompt")).toBe(host);
    expect(
      (host.children as Array<Record<string, unknown>>)[0].textContent,
    ).toBe("再開しています…");
  });

  // Each press is a real AWS session, so the second one is refused — by the
  // button being unpressable, which the reader can also SEE.
  it("cannot be pressed twice", () => {
    const fake = fakeDocument();
    let asked = 0;

    showResumePrompt(fake.document, "prod-admin", "en", () => {
      asked += 1;
    });
    const host = fake.byId.get("arw-resume-prompt")!;
    const button = buttonOf(host);
    const click = (button.listeners as Record<string, () => void>).click;
    click();
    click();

    expect(asked).toBe(1);
    expect(button.disabled).toBe(true);
  });

  // The Console renders once from the session it loaded under, so the page
  // stays expired however healthy the session behind it now is. That gap is
  // the whole of the reader's report.
  it("offers the reload rather than taking the tab", () => {
    const fake = fakeDocument();
    let reloaded = 0;

    showResumePrompt(fake.document, "prod-admin", "ja", () => {});
    showResumeResumed(fake.document, "ja", () => {
      reloaded += 1;
    });

    const host = fake.byId.get("arw-resume-prompt")!;
    expect(
      String((host.children as Array<Record<string, unknown>>)[0].textContent),
    ).toContain("再開しました");
    // Nothing reloads until the reader says so: it is their tab and they may be
    // mid-form on it.
    expect(reloaded).toBe(0);
    (buttonOf(host).listeners as Record<string, () => void>).click();
    expect(reloaded).toBe(1);
  });

  it("says the act is still going when it was handed to another page", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    showResumeUnderWay(fake.document, "en");

    const host = fake.byId.get("arw-resume-prompt")!;
    const children = host.children as Array<Record<string, unknown>>;
    expect(String(children[0].textContent)).toContain("Still resuming");
    expect(children.some((child) => child.type === "button")).toBe(false);
  });

  // A failure is never folded into the shape of a success: a reader told the
  // session came back, over one that was not made, has no way left to find out
  // otherwise.
  it("says it failed, and whether pressing again would do anything", () => {
    const retryable = fakeDocument();
    let tried = 0;
    showResumePrompt(retryable.document, "prod-admin", "ja", () => {});
    showResumeFailed(retryable.document, "ja", () => {
      tried += 1;
    });
    const host = retryable.byId.get("arw-resume-prompt")!;
    expect(
      String((host.children as Array<Record<string, unknown>>)[0].textContent),
    ).toContain("再開できませんでした");
    (buttonOf(host).listeners as Record<string, () => void>).click();
    expect(tried).toBe(1);

    // And when it would not: no button, and the one place that still has a way
    // back is named.
    const spent = fakeDocument();
    showResumePrompt(spent.document, "prod-admin", "ja", () => {});
    showResumeFailed(spent.document, "ja", null);
    const other = spent.byId.get("arw-resume-prompt")!;
    const children = other.children as Array<Record<string, unknown>>;
    expect(children.some((child) => child.type === "button")).toBe(false);
    expect(String(children[0].textContent)).toContain("ポップアップ");
  });

  // Every outcome above answers a press, and a press can only have come from a
  // prompt that was up. Announcing one to somebody who was never offered
  // anything is noise on their page.
  it("says nothing about an outcome when no prompt is up", () => {
    const fake = fakeDocument();

    showResumeResumed(fake.document, "en", () => {});
    showResumeUnderWay(fake.document, "en");
    showResumeFailed(fake.document, "en", null);

    expect(fake.created).toEqual([]);
  });

  // One expiry is one fact, however many times the page reports it.
  it("replaces itself rather than stacking", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    const first = fake.byId.get("arw-resume-prompt")!;
    showResumePrompt(fake.document, "prod-admin", "en", () => {});

    expect(first.removed).toBe(true);
    expect(fake.byId.get("arw-resume-prompt")).not.toBe(first);
  });

  it("can be taken away without being pressed", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    const host = fake.byId.get("arw-resume-prompt")!;
    removeResumePrompt(fake.document);

    expect(host.removed).toBe(true);
  });

  // A page that will not take the node is not a reason to fail anything: the
  // popup still offers the same way back.
  it("says nothing when the page refuses the node", () => {
    const hostile = {
      getElementById: () => null,
      createElement: () => {
        throw new Error("no");
      },
      body: null,
      documentElement: { append: () => {} },
    };

    expect(() =>
      showResumePrompt(hostile as never, "prod-admin", "en", () => {}),
    ).not.toThrow();
    expect(() => removeResumePrompt(hostile as never)).not.toThrow();
  });
});

describe("The prompt while a press is in progress", () => {
  it("marks itself busy and shows the indicator, where the button was", () => {
    const fake = fakeDocument();
    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    const host = fake.byId.get("arw-resume-prompt")!;

    (buttonOf(host).listeners as Record<string, () => void>).click();

    expect((host.attributes as Record<string, string>)["aria-busy"]).toBe(
      "true",
    );
    expect(shown(spinnerOf(host))).toBe(true);
  });

  it("leaves no busy marker on the outcome that replaces the press", () => {
    const fake = fakeDocument();
    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    (
      buttonOf(fake.byId.get("arw-resume-prompt")!).listeners as Record<
        string,
        () => void
      >
    ).click();

    showResumeFailed(fake.document, "en", null);

    const outcome = fake.byId.get("arw-resume-prompt")!;
    expect(
      (outcome.attributes as Record<string, string>)["aria-busy"],
    ).not.toBe("true");
    expect(shown(spinnerOf(outcome))).toBe(false);
  });

  it("animates the indicator only where motion is not reduced", () => {
    const fake = fakeDocument();
    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    (
      buttonOf(fake.byId.get("arw-resume-prompt")!).listeners as Record<
        string,
        () => void
      >
    ).click();

    const css = String(fake.byId.get("arw-resume-prompt-style")!.textContent);
    expect(css).toMatch(
      /#arw-resume-prompt \.arw-resume-spinner\{animation:arw-resume-spin [^}]*infinite\}/,
    );
    expect(css).toMatch(
      /@media \(prefers-reduced-motion:reduce\)\{[^}]*animation:none\}/,
    );
  });

  it("injects its stylesheet once, however often the prompt is drawn", () => {
    const fake = fakeDocument();
    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    (
      buttonOf(fake.byId.get("arw-resume-prompt")!).listeners as Record<
        string,
        () => void
      >
    ).click();

    showResumeReloading(
      fake.document,
      "en",
      standingResumePrompt(fake.document),
    );
    showResumeReloading(
      fake.document,
      "en",
      standingResumePrompt(fake.document),
    );

    const styles = fake.created.filter(
      (node) => node.id === "arw-resume-prompt-style",
    );
    expect(styles).toHaveLength(1);
  });

  it("says it is reloading over the press, keeping the indicator", () => {
    const fake = fakeDocument();
    showResumePrompt(fake.document, "prod-admin", "ja", () => {});
    const pressed = standingResumePrompt(fake.document);
    (
      buttonOf(fake.byId.get("arw-resume-prompt")!).listeners as Record<
        string,
        () => void
      >
    ).click();

    showResumeReloading(fake.document, "ja", pressed);

    const host = fake.byId.get("arw-resume-prompt")!;
    expect(
      String((host.children as Array<Record<string, unknown>>)[0].textContent),
    ).toBe("再読み込みしています…");
    expect((host.attributes as Record<string, string>)["aria-busy"]).toBe(
      "true",
    );
    expect(shown(spinnerOf(host))).toBe(true);
  });

  it("is not drawn over a prompt that was drawn again after the press", () => {
    const fake = fakeDocument();
    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    const pressed = standingResumePrompt(fake.document);
    (
      buttonOf(fake.byId.get("arw-resume-prompt")!).listeners as Record<
        string,
        () => void
      >
    ).click();
    showResumePrompt(fake.document, "prod-admin", "en", () => {});

    showResumeReloading(fake.document, "en", pressed);

    const host = fake.byId.get("arw-resume-prompt")!;
    expect(
      String((host.children as Array<Record<string, unknown>>)[0].textContent),
    ).toBe("The prod-admin session has expired.");
    expect(
      (host.attributes as Record<string, string>)["aria-busy"],
    ).toBeUndefined();
  });

  it("draws nothing when no press is standing, or its prompt has gone", () => {
    const fake = fakeDocument();
    showResumeReloading(fake.document, "en", null);
    expect(fake.created).toEqual([]);

    showResumePrompt(fake.document, "prod-admin", "en", () => {});
    const pressed = standingResumePrompt(fake.document);
    (
      buttonOf(fake.byId.get("arw-resume-prompt")!).listeners as Record<
        string,
        () => void
      >
    ).click();
    removeResumePrompt(fake.document);
    fake.created.length = 0;

    showResumeReloading(fake.document, "en", pressed);
    expect(fake.created).toEqual([]);
  });
});

describe("The notice that the session before it has also expired", () => {
  it("names the session before it, in the reader's language", () => {
    const japanese = fakeDocument();
    showSourceLapsedNotice(japanese.document, "hop-one", "ja");
    expect(
      (
        japanese.byId.get("arw-resume-prompt")!.children as Array<
          Record<string, unknown>
        >
      )[0].textContent,
    ).toBe(
      "切り替え元の hop-one も期限切れです。拡張機能のポップアップから hop-one を開き直してください。",
    );

    const english = fakeDocument();
    showSourceLapsedNotice(english.document, "hop-one", "en");
    expect(
      (
        english.byId.get("arw-resume-prompt")!.children as Array<
          Record<string, unknown>
        >
      )[0].textContent,
    ).toBe(
      "The session you switched from, hop-one, has also expired. Reopen hop-one from the extension's popup.",
    );
  });

  it("says the unnamed sentence when the name is not known", () => {
    const japanese = fakeDocument();
    showSourceLapsedNotice(japanese.document, null, "ja");
    expect(
      (
        japanese.byId.get("arw-resume-prompt")!.children as Array<
          Record<string, unknown>
        >
      )[0].textContent,
    ).toBe(
      "切り替え元のセッションも期限切れです。拡張機能のポップアップから開き直してください。",
    );

    const english = fakeDocument();
    showSourceLapsedNotice(english.document, null, "en");
    expect(
      (
        english.byId.get("arw-resume-prompt")!.children as Array<
          Record<string, unknown>
        >
      )[0].textContent,
    ).toBe(
      "The session you switched from has also expired. Reopen it from the extension's popup.",
    );
  });

  it("offers no button, so there is nothing to press", () => {
    const fake = fakeDocument();

    showSourceLapsedNotice(fake.document, "hop-one", "en");

    const host = fake.byId.get("arw-resume-prompt")!;
    expect(
      (host.children as Array<Record<string, unknown>>).some(
        (child) => child.type === "button",
      ),
    ).toBe(false);
  });

  it("replaces a standing offer rather than stacking over it, with no button", () => {
    const fake = fakeDocument();

    showResumePrompt(fake.document, "prod-admin", "ja", () => {});
    const offer = fake.byId.get("arw-resume-prompt")!;
    showSourceLapsedNotice(fake.document, "hop-one", "ja");

    expect(offer.removed).toBe(true);
    const notice = fake.byId.get("arw-resume-prompt")!;
    expect(notice).not.toBe(offer);
    expect(
      (notice.children as Array<Record<string, unknown>>).some(
        (child) => child.type === "button",
      ),
    ).toBe(false);
  });

  it("is drawn even when no prompt stands", () => {
    const fake = fakeDocument();

    showSourceLapsedNotice(fake.document, "hop-one", "en");

    expect(fake.byId.get("arw-resume-prompt")).toBeDefined();
  });
});

const CONSOLE_URL =
  "https://222222222222-old.us-east-1.console.aws.amazon.com/ec2";

const workerSender = (): chrome.runtime.MessageSender =>
  ({
    id: "test-extension",
    url: "chrome-extension://test-extension/service-worker.js",
  }) as chrome.runtime.MessageSender;

type Listener = (
  message: unknown,
  sender: chrome.runtime.MessageSender,
  sendResponse: (response?: unknown) => void,
) => boolean | undefined;
type Node = Record<string, unknown>;

const consoleHarness = async () => {
  const listeners: Listener[] = [];
  const sent: Array<Record<string, unknown>> = [];
  let answer: ((message: Record<string, unknown>) => Promise<unknown>) | null =
    null;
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
      setAttribute: () => undefined,
      addEventListener: (type: string, listener: () => void) => {
        listenerMap[type] = listener;
      },
      append: (child: unknown) => children.push(child as Node),
      appendChild: (child: unknown) => children.push(child as Node),
      querySelector: () => null,
      querySelectorAll: () => [],
      remove: () => {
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
  const document = {
    documentElement: make(),
    head: make(),
    body: {
      append: (node: unknown) =>
        byId.set((node as Node).id as string, node as Node),
    },
    createElement: () => make(),
    getElementById: (id: string) => byId.get(id) ?? null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => undefined,
    location: { href: CONSOLE_URL, reload: () => undefined },
  } as unknown as Document;
  startConsoleContent(document);
  const listener = listeners[0];
  if (!listener) throw new Error("the content script registered no listener");
  const send = (message: unknown, sender = workerSender()) => {
    const sendResponse = vi.fn();
    listener(message, sender, sendResponse);
    return sendResponse;
  };
  const offer = () =>
    send({
      protocolVersion: 1,
      requestId: "offer-1",
      type: "SHOW_CONSOLE_RESUME_PROMPT",
      payload: { profileName: "prod-admin", locale: "ja" },
    });
  const prompt = () => byId.get("arw-resume-prompt") ?? null;
  const line = () =>
    String(((prompt()?.children as Node[]) ?? [])[0]?.textContent ?? "");
  const button = () =>
    ((prompt()?.children as Node[]) ?? []).find(
      (child) => child.type === "button",
    ) ?? null;
  const press = () =>
    (button()?.listeners as Record<string, () => void>).click();
  const reloading = (sender?: chrome.runtime.MessageSender) =>
    send(
      {
        protocolVersion: 1,
        requestId: "reloading-1",
        type: "SHOW_CONSOLE_RELOADING",
        payload: { locale: "ja" },
      },
      sender,
    );
  const lapsed = (
    sourceProfileName: string | null,
    sender?: chrome.runtime.MessageSender,
  ) =>
    send(
      {
        protocolVersion: 1,
        requestId: "lapsed-1",
        type: "SHOW_CONSOLE_SOURCE_LAPSED",
        payload: { sourceProfileName, locale: "ja" },
      },
      sender,
    );
  return {
    offer,
    reloading,
    lapsed,
    prompt,
    line,
    button,
    press,
    sent,
    answers: (
      reply: (message: Record<string, unknown>) => Promise<unknown>,
    ) => {
      answer = reply;
    },
  };
};

const settled = () => new Promise((done) => setTimeout(done, 0));

const AWAITING_SIGN_IN_JA =
  "IAM Identity Center へのサインインが必要です。開いたウィンドウで承認すると、このロールで再開します。";

// The worker answers the request it was sent, by its id.
const awaitingSignIn = async (message: Record<string, unknown>) => ({
  protocolVersion: 1,
  requestId: message.requestId,
  ok: true,
  state: "awaiting-sign-in",
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetModules();
});

const RELOADING_JA = "再読み込みしています…";

describe("The Console page while the worker reloads the tab", () => {
  it("says it is reloading where the press was", async () => {
    const harness = await consoleHarness();
    harness.offer();
    harness.press();
    await settled();

    const response = harness.reloading();

    expect(harness.line()).toBe(RELOADING_JA);
    expect(harness.button()).toBeNull();
    expect(response).toHaveBeenCalledWith({
      protocolVersion: 1,
      requestId: "reloading-1",
      ok: true,
    });
  });

  it("is not drawn over an offer that replaced the pressed prompt", async () => {
    const harness = await consoleHarness();
    harness.offer();
    harness.press();
    harness.offer();

    harness.reloading();

    expect(harness.line()).toBe("prod-admin のセッションが期限切れです。");
    expect(harness.button()).not.toBeNull();
  });

  it("draws nothing when the reader has not pressed anything", async () => {
    const harness = await consoleHarness();
    harness.offer();

    harness.reloading();

    expect(harness.line()).toBe("prod-admin のセッションが期限切れです。");
  });
});

describe("The Console page when the press is answered with a sign-in", () => {
  it("says the sign-in is needed, where the press was, with no button", async () => {
    const harness = await consoleHarness();
    harness.answers(awaitingSignIn);
    harness.offer();

    harness.press();
    await settled();

    expect(harness.line()).toBe(AWAITING_SIGN_IN_JA);
    expect(harness.button()).toBeNull();
    expect(harness.sent).toHaveLength(1);
  });
});

describe("The Console page when the press is answered after a fresh offer", () => {
  it("keeps a fresh offer drawn after the press", async () => {
    const harness = await consoleHarness();
    let release: (value: unknown) => void = () => undefined;
    let pendingRequestId: unknown = null;
    harness.answers(
      (message) =>
        new Promise((resolve) => {
          release = (value) => resolve(value);
          pendingRequestId = message.requestId;
        }),
    );
    harness.offer();
    harness.press();
    harness.offer();

    release(await awaitingSignIn({ requestId: pendingRequestId }));
    await settled();

    expect(harness.line()).toBe("prod-admin のセッションが期限切れです。");
    expect(harness.button()).not.toBeNull();
  });
});

describe("The Console page when the session before it has also expired", () => {
  it("draws the named sentence, with no button, and answers the worker", async () => {
    const harness = await consoleHarness();

    const response = harness.lapsed("hop-one");

    expect(harness.line()).toBe(
      "切り替え元の hop-one も期限切れです。拡張機能のポップアップから hop-one を開き直してください。",
    );
    expect(harness.button()).toBeNull();
    expect(response).toHaveBeenCalledWith({
      protocolVersion: 1,
      requestId: "lapsed-1",
      ok: true,
    });
  });

  it("draws the unnamed sentence when the name is not known", async () => {
    const harness = await consoleHarness();

    harness.lapsed(null);

    expect(harness.line()).toBe(
      "切り替え元のセッションも期限切れです。拡張機能のポップアップから開き直してください。",
    );
  });

  it("replaces a standing offer with the notice, and no button", async () => {
    const harness = await consoleHarness();
    harness.offer();

    harness.lapsed("hop-one");

    expect(harness.line()).toBe(
      "切り替え元の hop-one も期限切れです。拡張機能のポップアップから hop-one を開き直してください。",
    );
    expect(harness.button()).toBeNull();
  });

  it("ignores a notice that does not come from the worker", async () => {
    const harness = await consoleHarness();

    const response = harness.lapsed("hop-one", {
      id: "test-extension",
      tab: { id: 7 },
      url: CONSOLE_URL,
    } as unknown as chrome.runtime.MessageSender);

    expect(harness.prompt()).toBeNull();
    expect(response).not.toHaveBeenCalled();
  });

  it("leaves an offer as it was when a notice from another sender arrives", async () => {
    const harness = await consoleHarness();
    harness.offer();
    const before = harness.line();

    harness.lapsed("hop-one", {
      id: "test-extension",
      tab: { id: 7 },
      url: CONSOLE_URL,
    } as unknown as chrome.runtime.MessageSender);

    expect(harness.line()).toBe(before);
  });
});
