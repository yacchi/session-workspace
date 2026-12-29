import { afterEach, describe, expect, it, vi } from "vitest";

import {
  chooserSlotOf,
  isSessionChooserUrl,
  CHOOSER_DEAD_END_FAILED_MARKER,
  CHOOSER_DEAD_END_MARKER,
  CHOOSER_DEAD_END_PART,
  CHOOSER_NAME_MARKER,
} from "../src/domain/session-chooser";
import { startSessionChooserContent } from "../src/content/signin/session-chooser-content-script";
import {
  validateSessionChooserDeadEndRequest,
  validateSessionChooserNamesRequest,
  validateSessionChooserOpenPopupRequest,
} from "../src/shared/messages";

// AWS'S OWN CHOOSER PAGE lists every session by account number — grouped in
// fours, which is not even the shape anybody has seen their accounts written in
// — and by role. 報告 2026-08-25: 「これはいつ見てもアカウント ID だと分かり辛い」.
// The name the reader keeps them by is one lookup away, because every card
// carries the session's slot in its `data-testid`.
// 実測 `spec/observations/2026-08-25-session-selector-dom.md`.

describe("which page this is", () => {
  // The chooser is served from the REGIONAL sign-in host, which the extension
  // did not reach at all before this. Both are matched: the same page answers
  // on the bare host too, and which one AWS sends the reader to depends on how
  // they got there.
  it("accepts the sign-in host's session pages, regional or not", () => {
    for (const url of [
      "https://signin.aws.amazon.com/sessions/limit",
      "https://ap-northeast-1.signin.aws.amazon.com/sessions/limit",
      "https://us-east-1.signin.aws.amazon.com/sessions",
    ])
      expect(isSessionChooserUrl(url), url).toBe(true);
  });

  // THE REST OF SIGN-IN IS WHERE CREDENTIALS ARE TYPED. Nothing here has any
  // business being in those pages, and a match that reached them would say
  // otherwise in the install warning.
  it("refuses the rest of sign-in, and anything wearing its name", () => {
    for (const url of [
      "https://signin.aws.amazon.com/",
      "https://signin.aws.amazon.com/switchrole",
      "http://signin.aws.amazon.com/sessions",
      "https://signin.aws.amazon.com.example.test/sessions",
      "https://console.aws.amazon.com/sessions",
      "not a url",
    ])
      expect(isSessionChooserUrl(url), url).toBe(false);
  });
});

describe("which session a card is about", () => {
  it("reads the slot straight out of the test id", () => {
    expect(chooserSlotOf("card-210987654321-gqgzckk4")).toBe(
      "210987654321-gqgzckk4",
    );
  });

  // Anything else is a card this does not understand, and a card it does not
  // understand gets no line. AWS renames things.
  it("answers nothing for a card it does not recognise", () => {
    for (const id of [
      null,
      "card-",
      "card-not-an-account-gqgzckk4",
      "session-list",
      "card-210987654321",
      "session-card-",
      "session-card-210987654321",
      "session-card-not-an-account-gqgzckk4",
      "xsession-card-210987654321-gqgzckk4",
    ])
      expect(chooserSlotOf(id), String(id)).toBeNull();
  });

  it("reads the slot of the newer page's card, and nothing around it", () => {
    expect(chooserSlotOf("session-card-210987654321-abcd1234")).toBe(
      "210987654321-abcd1234",
    );
    for (const id of [
      "session-content-210987654321-abcd1234",
      "session-content-210987654321-abcd1234-badge",
      "session-link-210987654321-abcd1234",
      "signout-btn-210987654321-abcd1234",
    ])
      expect(chooserSlotOf(id), id).toBeNull();
  });
});

// A DOUBLE RATHER THAN A BROWSER. Only what the script touches, and attribute
// selectors because that is the page's one stable handle: its class names are
// content-hashed, so anything resembling one of theirs reads as theirs.
class Node {
  textContent: string | null = null;
  readonly children: Node[] = [];
  readonly attributes = new Map<string, string>();
  readonly style = { cssText: "" };
  readonly listeners: Array<() => void> = [];
  parent: Node | null = null;

  constructor(readonly tag: string) {}

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  prepend(node: Node): void {
    node.parent = this;
    this.children.unshift(node);
  }
  append(node: Node): Node {
    node.parent = this;
    this.children.push(node);
    return this;
  }
  before(node: Node): void {
    node.remove();
    const parent = this.parent;
    if (!parent) return;
    node.parent = parent;
    parent.children.splice(parent.children.indexOf(this), 0, node);
  }
  get previousElementSibling(): Node | null {
    const siblings = this.parent?.children ?? [];
    return siblings[siblings.indexOf(this) - 1] ?? null;
  }
  addEventListener(type: string, listener: () => void): void {
    if (type === "click") this.listeners.push(listener);
  }
  click(): void {
    for (const listener of this.listeners) listener();
  }
  remove(): void {
    const at = this.parent?.children.indexOf(this) ?? -1;
    if (at >= 0) this.parent?.children.splice(at, 1);
    this.parent = null;
  }
  private matches(selector: string): boolean {
    if (selector.includes(","))
      return selector.split(",").some((part) => this.matches(part.trim()));
    if (selector === this.tag) return true;
    const exact = /^\[([\w-]+)="(.+)"\]$/.exec(selector);
    if (exact) return this.getAttribute(exact[1]) === exact[2];
    const prefix = /^\[([\w-]+)\^="(.+)"\]$/.exec(selector);
    if (prefix)
      return (this.getAttribute(prefix[1]) ?? "").startsWith(prefix[2]);
    const present = /^\[([\w-]+)\]$/.exec(selector);
    return present ? this.attributes.has(present[1]) : false;
  }
  querySelectorAll(selector: string): Node[] {
    return this.children.flatMap((child) => [
      ...(child.matches(selector) ? [child] : []),
      ...child.querySelectorAll(selector),
    ]);
  }
  querySelector(selector: string): Node | null {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

const pageWith = (slots: ReadonlyArray<string>) => {
  const root = new Node("html");
  const list = new Node("div");
  list.setAttribute("data-testid", "session-list");
  root.append(list);
  const cards = slots.map((slot) => {
    const card = new Node("div");
    card.setAttribute("data-testid", `card-${slot}`);
    const account = new Node("a");
    account.textContent = slot.slice(0, 12);
    card.append(account);
    list.append(card);
    return card;
  });
  return {
    cards,
    document: {
      documentElement: root,
      createElement: (tag: string) => new Node(tag),
      querySelector: (selector: string) => root.querySelector(selector),
    },
  };
};

const named = (card: Node): string | null =>
  card.querySelector(`[${CHOOSER_NAME_MARKER}]`)?.textContent ?? null;

const answerWith = (names: ReadonlyArray<{ slot: string; name: string }>) => {
  const sendMessage = vi.fn(async (request: unknown) => ({
    asked: request,
    protocolVersion: 1,
    requestId: "r",
    ok: true,
    names,
  }));
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "arw", sendMessage } },
  });
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { randomUUID: () => "request" },
  });
  return sendMessage;
};

afterEach(() => {
  Reflect.deleteProperty(globalThis, "chrome");
});

describe("putting the name on the card", () => {
  it("writes the name the background answered, above what AWS wrote", async () => {
    const page = pageWith(["210987654321-gqgzckk4", "210987654321-f4nf6pct"]);
    const sendMessage = answerWith([
      { slot: "210987654321-gqgzckk4", name: "team-platform-admin" },
    ]);

    startSessionChooserContent(page.document as never);
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalled());
    await vi.waitFor(() =>
      expect(named(page.cards[0])).toBe("team-platform-admin"),
    );

    // AWS's own line is still there, and still first among AWS's own.
    expect(page.cards[0].children[1].textContent).toBe("210987654321");
    // A SLOT WITH NO NAME GETS NO LINE. The account number is already on the
    // card, and an empty line above it would read as a name that failed to
    // arrive rather than as one that does not exist.
    expect(named(page.cards[1])).toBeNull();
  });

  // The page redraws, and a second pass must not stack a second line — nor
  // rewrite the one there, which fires this script's own observer and schedules
  // the pass that would do it again. The Console decorator learned this on
  // 2026-08-05.
  it("puts one line on a card however many times it runs", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    answerWith([
      { slot: "210987654321-gqgzckk4", name: "team-platform-admin" },
    ]);

    startSessionChooserContent(page.document as never);
    await vi.waitFor(() =>
      expect(named(page.cards[0])).toBe("team-platform-admin"),
    );
    startSessionChooserContent(page.document as never);
    await vi.waitFor(() =>
      expect(named(page.cards[0])).toBe("team-platform-admin"),
    );

    expect(
      page.cards[0].querySelectorAll(`[${CHOOSER_NAME_MARKER}]`),
    ).toHaveLength(1);
  });

  // Turning the switch off is answered as "no names", and the line has to come
  // BACK OFF rather than merely stop being added — otherwise the setting only
  // takes effect on a page nobody has open yet.
  it("takes the line off again when there is no name any more", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    answerWith([
      { slot: "210987654321-gqgzckk4", name: "team-platform-admin" },
    ]);
    startSessionChooserContent(page.document as never);
    await vi.waitFor(() =>
      expect(named(page.cards[0])).toBe("team-platform-admin"),
    );

    answerWith([]);
    startSessionChooserContent(page.document as never);

    await vi.waitFor(() => expect(named(page.cards[0])).toBeNull());
  });

  // The slots are asked for ONCE each, whatever the page shows.
  it("asks about each slot the page shows, and nothing else", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    const other = new Node("div");
    other.setAttribute("data-testid", "card-not-a-slot");
    page.document.querySelector('[data-testid="session-list"]')?.append(other);
    const sendMessage = answerWith([]);

    startSessionChooserContent(page.document as never);
    await vi.waitFor(() => expect(sendMessage).toHaveBeenCalled());

    expect((await sendMessage.mock.results[0].value).asked).toMatchObject({
      type: "SESSION_CHOOSER_NAMES",
      payload: { slots: ["210987654321-gqgzckk4"] },
    });
  });
});

// THE SLOTS COME OUT OF A PAGE THIS EXTENSION DOES NOT OWN, so they are checked
// here rather than trusted — the same rule every other content message follows.
describe("what the page is allowed to ask about", () => {
  const ask = (slots: unknown) =>
    validateSessionChooserNamesRequest({
      protocolVersion: 1,
      requestId: "r",
      type: "SESSION_CHOOSER_NAMES",
      payload: { slots },
    });

  it("accepts the shape AWS writes into the card", () => {
    expect(ask(["210987654321-gqgzckk4"])).not.toBeNull();
    // Nothing on the page is not nothing to answer: an empty list is what a
    // chooser with no cards asks, and it gets an empty answer.
    expect(ask([])).not.toBeNull();
  });

  it("refuses anything else", () => {
    for (const slots of [
      "210987654321-gqgzckk4",
      [42],
      ["210987654321"],
      ["not-an-account-gqgzckk4"],
      ["210987654321-GQGZCKK8"],
      // AWS's ceiling is five concurrent sessions (実測 2026-08-01), so a page
      // asking about hundreds is not the page this answers.
      Array.from({ length: 40 }, () => "210987654321-gqgzckk4"),
    ])
      expect(ask(slots), JSON.stringify(slots).slice(0, 40)).toBeNull();
  });
});

const ACCOUNT_SELECTOR = `https://signin.aws.amazon.com/sessions/selector?login_hint=210987654321&redirect_uri=${encodeURIComponent("https://210987654321.us-east-1.console.aws.amazon.com/ec2")}`;
const SLOT_SELECTOR = `https://signin.aws.amazon.com/sessions/selector?login_hint=210987654321-gqgzckk4&redirect_uri=${encodeURIComponent("https://210987654321-gqgzckk4.us-east-1.console.aws.amazon.com/ec2")}`;

const replying = (reply: (request: { type: string }) => unknown) => {
  const sendMessage = vi.fn(async (request: { type: string }) =>
    reply(request),
  );
  Object.defineProperty(globalThis, "chrome", {
    configurable: true,
    value: { runtime: { id: "arw", sendMessage } },
  });
  Object.defineProperty(globalThis, "crypto", {
    configurable: true,
    value: { randomUUID: () => "request" },
  });
  return sendMessage;
};

const deadEndAnswer = (
  overrides: Record<string, unknown> = {},
): ((request: { type: string }) => unknown) => {
  return (request) =>
    request.type === "SESSION_CHOOSER_DEAD_END"
      ? { ok: true, available: true, locale: "ja", ...overrides }
      : { ok: true, names: [] };
};

const bandOf = (page: { document: { documentElement: Node } }) =>
  page.document.documentElement.querySelector(`[${CHOOSER_DEAD_END_MARKER}]`);

const part = (page: { document: { documentElement: Node } }, name: string) =>
  (bandOf(page) as Node).querySelector(`[${CHOOSER_DEAD_END_PART}="${name}"]`);

const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

const callsOf = (sendMessage: { mock: { calls: unknown[][] } }, type: string) =>
  sendMessage.mock.calls.filter(
    (call) => (call[0] as { type: string }).type === type,
  );

describe("the band that opens a role not in the list", () => {
  // THE BAND IS FOR THE ACCOUNT-ONLY SELECTOR. A slot hint is the expired-session
  // resume, which another feature owns; offering a role picker there would be
  // answering a question nobody asked.
  it("is placed before the session list, in the page's language", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    replying(deadEndAnswer());

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());

    const band = bandOf(page) as Node;
    const list = page.document.documentElement.children[1];
    expect(page.document.documentElement.children[0]).toBe(band);
    expect(list.getAttribute("data-testid")).toBe("session-list");
    expect(band.getAttribute("lang")).toBe("ja");
    expect(band.attributes.has("class")).toBe(false);
    expect(part(page, "title")?.textContent).toBe("この一覧にないロールで開く");
    expect(part(page, "detail")?.textContent).toBe(
      "Session Workspace から 2109-8765-4321 のロールを選べます",
    );
    expect(part(page, "icon")?.tag).toBe("img");
    expect(part(page, "icon")?.getAttribute("alt")).toBe("");
    expect(part(page, "button")?.tag).toBe("button");
    expect(part(page, "button")?.getAttribute("type")).toBe("button");
    expect(part(page, "button")?.textContent).toBe("ロールを選ぶ");
  });

  it("answers in English when the worker says so", async () => {
    const page = pageWith([]);
    replying(deadEndAnswer({ locale: "en" }));

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());

    expect(part(page, "title")?.textContent).toBe(
      "Open with a role not in this list",
    );
    expect(part(page, "button")?.textContent).toBe("Choose a role");
  });

  it("is not asked about, nor shown, on a slot-hint selector", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    const sendMessage = replying(deadEndAnswer());

    startSessionChooserContent(page.document as never, () => SLOT_SELECTOR);
    await settle();

    expect(callsOf(sendMessage, "SESSION_CHOOSER_DEAD_END")).toHaveLength(0);
    expect(bandOf(page)).toBeNull();
  });

  it("is not shown when no configured profile has the account", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    replying(deadEndAnswer({ available: false }));

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await settle();

    expect(bandOf(page)).toBeNull();
  });

  // The page redraws. The second pass must find the band it placed and move
  // nothing, or it would stack a second one above the first.
  it("never stacks a second band when the page redraws", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    const sendMessage = replying(deadEndAnswer());

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());
    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() =>
      expect(callsOf(sendMessage, "SESSION_CHOOSER_DEAD_END")).toHaveLength(2),
    );
    await settle();

    expect(
      page.document.documentElement.querySelectorAll(
        `[${CHOOSER_DEAD_END_MARKER}]`,
      ),
    ).toHaveLength(1);
  });

  it("is put back when the page drops it", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    replying(deadEndAnswer());

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());
    (bandOf(page) as Node).remove();
    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);

    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());
    expect(page.document.documentElement.children[0]).toBe(bandOf(page));
  });

  // The popup cannot be opened from here in every case. The band must then say
  // where the way in is, and stop offering the button that did nothing.
  it("says where to look and drops the button when the popup does not open", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    const sendMessage = replying((request) =>
      request.type === "SESSION_CHOOSER_OPEN_POPUP"
        ? { ok: false }
        : deadEndAnswer()(request),
    );

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());
    (part(page, "button") as Node).click();

    await vi.waitFor(() =>
      expect(part(page, "title")?.textContent).toBe(
        "ツールバーの Session Workspace のアイコンからロールを選んでください",
      ),
    );
    expect(part(page, "button")).toBeNull();
    expect(part(page, "detail")).toBeNull();
    expect(part(page, "icon")).not.toBeNull();
    expect(callsOf(sendMessage, "SESSION_CHOOSER_OPEN_POPUP")).toHaveLength(1);
  });

  it("says the same when the worker cannot be reached", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    replying((request) => {
      if (request.type === "SESSION_CHOOSER_OPEN_POPUP")
        throw new Error("no receiver");
      return deadEndAnswer()(request);
    });

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());
    (part(page, "button") as Node).click();

    await vi.waitFor(() =>
      expect(part(page, "title")?.textContent).toBe(
        "ツールバーの Session Workspace のアイコンからロールを選んでください",
      ),
    );
    expect(part(page, "button")).toBeNull();
    expect(part(page, "detail")).toBeNull();
    expect(part(page, "icon")).not.toBeNull();
  });

  // A redraw after the failure must not bring the button back or overwrite the
  // line that says what to do instead.
  it("keeps the failure after a redraw", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    replying((request) =>
      request.type === "SESSION_CHOOSER_OPEN_POPUP"
        ? { ok: false }
        : deadEndAnswer()(request),
    );

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());
    (part(page, "button") as Node).click();
    await vi.waitFor(() =>
      expect(bandOf(page)?.getAttribute(CHOOSER_DEAD_END_FAILED_MARKER)).toBe(
        "",
      ),
    );

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await settle();

    expect(part(page, "button")).toBeNull();
    expect(part(page, "detail")).toBeNull();
    expect(part(page, "icon")).not.toBeNull();
    expect(part(page, "title")?.textContent).toBe(
      "ツールバーの Session Workspace のアイコンからロールを選んでください",
    );
  });
});

// The store build and a local build can both be loaded, and they need not agree:
// one has profiles, the other has none. Each answers only for what it placed.
describe("two installs of the extension on one page", () => {
  const as = (id: string, reply: (request: { type: string }) => unknown) => {
    const sendMessage = replying(reply);
    Object.assign(chrome.runtime, { id });
    return sendMessage;
  };
  const markers = (page: ReturnType<typeof pageWith>, marker: string) =>
    page.document.documentElement
      .querySelectorAll(`[${marker}]`)
      .map((node) => node.getAttribute(marker));

  it("leaves the other's band and name alone when it has none to show", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    as("one", (request) =>
      request.type === "SESSION_CHOOSER_NAMES"
        ? { ok: true, names: [{ slot: "210987654321-gqgzckk4", name: "a" }] }
        : deadEndAnswer()(request),
    );
    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await settle();

    const other = as("two", deadEndAnswer({ available: false }));
    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await settle();

    expect(other).toHaveBeenCalledTimes(2);
    expect(markers(page, CHOOSER_DEAD_END_MARKER)).toEqual(["one"]);
    expect(markers(page, CHOOSER_NAME_MARKER)).toEqual(["one"]);
  });

  it("does not trade places with the other's band on a redraw", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    for (const id of ["one", "two", "one", "two"]) {
      as(id, deadEndAnswer());
      startSessionChooserContent(
        page.document as never,
        () => ACCOUNT_SELECTOR,
      );
      await settle();
      expect(markers(page, CHOOSER_DEAD_END_MARKER)[0]).toBe("one");
    }
    expect(markers(page, CHOOSER_DEAD_END_MARKER)).toEqual(["one", "two"]);
  });
});

describe("what the chooser may ask of the worker about the band", () => {
  const ask = (accountId: unknown) =>
    validateSessionChooserDeadEndRequest({
      protocolVersion: 1,
      requestId: "r",
      type: "SESSION_CHOOSER_DEAD_END",
      payload: { accountId },
    });

  it("accepts an account number, or null for a link without one, and nothing else", () => {
    expect(ask("210987654321")).not.toBeNull();
    expect(ask(null)).not.toBeNull();
    for (const accountId of ["21098765432", "210987654321-gqgzckk4", 42])
      expect(ask(accountId), String(accountId)).toBeNull();
    expect(
      validateSessionChooserDeadEndRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "SESSION_CHOOSER_DEAD_END",
        payload: { accountId: "210987654321", roleName: "x" },
      }),
    ).toBeNull();
  });

  it("takes the popup request only with an empty payload", () => {
    const open = (payload: unknown) =>
      validateSessionChooserOpenPopupRequest({
        protocolVersion: 1,
        requestId: "r",
        type: "SESSION_CHOOSER_OPEN_POPUP",
        payload,
      });
    expect(open({})).not.toBeNull();
    expect(open({ windowId: 1 })).toBeNull();
  });
});

const newPageWith = (slots: ReadonlyArray<string>) => {
  const root = new Node("html");
  const wrapper = new Node("div");
  const grid = new Node("div");
  grid.setAttribute("data-testid", "sign-in-grid");
  wrapper.append(grid);
  root.append(wrapper);
  const cards = slots.map((slot) => {
    const card = new Node("div");
    card.setAttribute("data-testid", `session-card-${slot}`);
    const content = new Node("div");
    content.setAttribute("data-testid", `session-content-${slot}`);
    const inner = new Node("div");
    const heading = new Node("div");
    const title = new Node("h3");
    const link = new Node("a");
    link.setAttribute("data-testid", `session-link-${slot}`);
    link.setAttribute("role", "button");
    link.textContent = "role";
    title.append(link);
    heading.append(title);
    inner.append(heading);
    const badgeWrap = new Node("div");
    const badge = new Node("span");
    badge.setAttribute("data-testid", `session-content-${slot}-badge`);
    badgeWrap.append(badge);
    inner.append(badgeWrap);
    content.append(inner);
    const footer = new Node("div");
    footer.append(new Node("small"));
    const signOut = new Node("button");
    signOut.setAttribute("data-testid", `signout-btn-${slot}`);
    footer.append(signOut);
    card.append(content);
    card.append(footer);
    grid.append(card);
    return card;
  });
  return {
    cards,
    grid,
    wrapper,
    document: {
      documentElement: root,
      createElement: (tag: string) => new Node(tag),
      querySelector: (selector: string) => root.querySelector(selector),
    },
  };
};

const NO_ACCOUNT_SELECTOR = `https://signin.aws.amazon.com/sessions/selector?login_hint=000000000000&redirect_uri=${encodeURIComponent("https://ap-northeast-1.console.aws.amazon.com/cloudwatch/home?region=ap-northeast-1#alarmsV2")}`;
const NO_HINT_SELECTOR = `https://signin.aws.amazon.com/sessions/selector?redirect_uri=${encodeURIComponent("https://ap-northeast-1.console.aws.amazon.com/cloudwatch/home")}`;

describe("the newer chooser page", () => {
  it("puts the name line first in the card's content, away from the link and sign-out", async () => {
    const page = newPageWith(["210987654321-abcd1234"]);
    answerWith([
      { slot: "210987654321-abcd1234", name: "team-platform-admin" },
    ]);

    startSessionChooserContent(page.document as never);
    await vi.waitFor(() =>
      expect(named(page.cards[0])).toBe("team-platform-admin"),
    );

    const content = page.cards[0].children[0];
    expect(content.getAttribute("data-testid")).toBe(
      "session-content-210987654321-abcd1234",
    );
    expect(
      content.children[0].getAttribute(CHOOSER_NAME_MARKER),
    ).not.toBeNull();
    expect(
      page.cards[0].children[1].querySelector(`[${CHOOSER_NAME_MARKER}]`),
    ).toBeNull();
    expect(
      page.cards[0].querySelectorAll(`[${CHOOSER_NAME_MARKER}]`),
    ).toHaveLength(1);
  });

  it("falls back to the card when there is no content element to hold the line", async () => {
    const page = newPageWith(["210987654321-abcd1234"]);
    page.cards[0].children[0].remove();
    answerWith([
      { slot: "210987654321-abcd1234", name: "team-platform-admin" },
    ]);

    startSessionChooserContent(page.document as never);
    await vi.waitFor(() =>
      expect(named(page.cards[0])).toBe("team-platform-admin"),
    );

    expect(
      page.cards[0].children[0].getAttribute(CHOOSER_NAME_MARKER),
    ).not.toBeNull();
  });

  it("asks about the slot of each card, and nothing inside it", async () => {
    const page = newPageWith(["210987654321-abcd1234"]);
    const sendMessage = answerWith([]);

    startSessionChooserContent(page.document as never);
    await vi.waitFor(() =>
      expect(callsOf(sendMessage, "SESSION_CHOOSER_NAMES")).toHaveLength(1),
    );

    expect(
      (
        callsOf(sendMessage, "SESSION_CHOOSER_NAMES")[0][0] as {
          payload: { slots: string[] };
        }
      ).payload.slots,
    ).toEqual(["210987654321-abcd1234"]);
  });

  it("puts one name line on a card however many times the page redraws", async () => {
    const page = newPageWith(["210987654321-abcd1234"]);
    answerWith([
      { slot: "210987654321-abcd1234", name: "team-platform-admin" },
    ]);

    startSessionChooserContent(page.document as never);
    await vi.waitFor(() =>
      expect(named(page.cards[0])).toBe("team-platform-admin"),
    );
    startSessionChooserContent(page.document as never);
    await settle();

    expect(
      page.cards[0].querySelectorAll(`[${CHOOSER_NAME_MARKER}]`),
    ).toHaveLength(1);
  });

  it("places the band before the grid, as its sibling and never inside it", async () => {
    const page = newPageWith(["210987654321-abcd1234"]);
    replying(deadEndAnswer());

    startSessionChooserContent(page.document as never, () => ACCOUNT_SELECTOR);
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());

    expect(page.wrapper.children[0]).toBe(bandOf(page));
    expect(page.wrapper.children[1]).toBe(page.grid);
    expect(page.grid.children).toHaveLength(1);
    expect(page.grid.children[0]).toBe(page.cards[0]);
  });
});

describe("the band for a link with no account", () => {
  it("is shown with the account-less detail, and asks with a null account", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    const sendMessage = replying(deadEndAnswer());

    startSessionChooserContent(
      page.document as never,
      () => NO_ACCOUNT_SELECTOR,
    );
    await vi.waitFor(() => expect(bandOf(page)).not.toBeNull());

    expect(
      callsOf(sendMessage, "SESSION_CHOOSER_DEAD_END").map(
        (call) => (call[0] as { payload: unknown }).payload,
      ),
    ).toEqual([{ accountId: null }]);
    expect(part(page, "detail")?.textContent).toBe(
      "Session Workspace からロールを選んで、このリンクを開けます",
    );
    expect(part(page, "detail")?.textContent).not.toContain("2109");
    expect(part(page, "button")?.textContent).toBe("ロールを選ぶ");
  });

  it("is not shown when no configured profile can open it", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    replying(deadEndAnswer({ available: false }));

    startSessionChooserContent(
      page.document as never,
      () => NO_ACCOUNT_SELECTOR,
    );
    await settle();

    expect(bandOf(page)).toBeNull();
  });

  it("is not shown on a selector that has no dead end at all", async () => {
    const page = pageWith(["210987654321-gqgzckk4"]);
    const sendMessage = replying(deadEndAnswer());

    startSessionChooserContent(page.document as never, () => NO_HINT_SELECTOR);
    await settle();

    expect(callsOf(sendMessage, "SESSION_CHOOSER_DEAD_END")).toHaveLength(0);
    expect(bandOf(page)).toBeNull();
  });
});
