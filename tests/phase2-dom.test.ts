import { describe, expect, it, vi } from "vitest";
import {
  ConsoleDomAdapter,
  type ConsoleDocument,
  type ConsoleElement,
} from "../src/content/console/console-dom-adapter";
import { startConsoleContent } from "../src/content/console/console-content-script";
import {
  SINGLE_CONSOLE_SESSION_KEY,
  type IdentitySlotKey,
} from "../src/domain/session";

class ElementFake implements ConsoleElement {
  id?: string;
  textContent: string | null = "";
  href?: string;
  attrs = new Map<string, string>();
  queries = new Map<string, ConsoleElement | null>();
  lists = new Map<string, ConsoleElement[]>();
  children: ConsoleElement[] = [];
  clicks = 0;
  focuses = 0;
  scrolls = 0;
  removed = false;
  onClick: (() => void) | null = null;
  constructor(init: Partial<ElementFake> = {}) {
    Object.assign(this, init);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  querySelector(selector: string) {
    return this.queries.get(selector) ?? null;
  }
  querySelectorAll(selector: string) {
    return this.lists.get(selector) ?? [];
  }
  append(child: ConsoleElement) {
    this.children.push(child);
  }
  click() {
    this.clicks++;
    this.onClick?.();
  }
  focus() {
    this.focuses++;
  }
  scrollIntoView() {
    this.scrolls++;
  }
  remove() {
    this.removed = true;
  }
  contains(child: ConsoleElement): boolean {
    return (this as ConsoleElement) === child || this.children.includes(child);
  }
}

const url = "https://opaque-a.us-east-1.console.aws.amazon.com/";
const key = "console.aws.amazon.com|opaque-a" as IdentitySlotKey;
const documentFake = (
  singles: Record<string, ConsoleElement | null>,
  lists: Record<string, ConsoleElement[]> = {},
): ConsoleDocument => {
  const root = new ElementFake();
  return {
    documentElement: root,
    location: { href: url } as Location,
    querySelector: (selector) => singles[selector] ?? null,
    querySelectorAll: (selector) => lists[selector] ?? [],
    createElement: () => new ElementFake(),
  };
};

// A Console that says which session it is, the way every Console does: in its
// own session data, which both Consoles publish and no menu is needed to read.
const identifiedDocument = (
  singles: Record<string, ConsoleElement | null> = {},
): ConsoleDocument => {
  const meta = new ElementFake();
  meta.setAttribute(
    "content",
    JSON.stringify({
      accountId: "111111111111",
      accountAlias: "alpha",
      sessionARN: "arn:aws:sts::111111111111:assumed-role/Admin/someone",
      prismModeEnabled: true,
    }),
  );
  return documentFake({
    ...singles,
    'meta[name="awsc-session-data"]': meta,
  });
};

describe("Phase 2 Console adapter", () => {
  // The five tests that stood here read the account menu: how many sessions the
  // browser had, what the others were, whether multi-session was on, and
  // whether another identity could be added. None of that is read from a page
  // any more — AWS answers it at `/sessions/v1/list`, and
  // tests/session-list-snapshot.test.ts covers the answer. What a page can say
  // is WHICH session this tab holds, and that is what is left here.
  it("reports the session this tab holds and claims nothing about the rest", () => {
    const result = new ConsoleDomAdapter(identifiedDocument()).observe();

    expect(result.kind).toBe("supported");
    if (result.kind !== "supported") throw new Error("unreachable");
    expect(result.value.current).toEqual({
      slotKey: key,
      identity: {
        accountId: "111111111111",
        accountName: "alpha",
        principal: "arn:aws:sts::111111111111:assumed-role/Admin/someone",
      },
      isCurrent: true,
      // A Console does not publish when its own session ends.
      expiresAt: null,
    });
    // Unanswered, not guessed. The background answers these from AWS, and a
    // page that invented them would be believed over the browser itself.
    expect(result.value.otherSessions).toEqual([]);
    expect(result.value.awsReportedSessionCount).toBeNull();
    expect(result.value.canAddIdentity).toBeNull();
    expect(result.value.multiSessionState).toBe("unknown");
  });
  it("presses nothing to observe", () => {
    const opener = new ElementFake();
    const document = identifiedDocument({
      "[data-testid='awsc-nav-account-menu-button']": opener,
    });

    new ConsoleDomAdapter(document).observe();

    expect(opener.clicks).toBe(0);
  });
  it("fails closed on a Console host that is not a Console session", () => {
    expect(new ConsoleDomAdapter(documentFake({})).observe()).toEqual({
      kind: "unsupported",
      code: "SESSION_NOT_IDENTIFIED",
    });
  });
  it("never clicks the final enable action", () => {
    const final = new ElementFake();
    const menu = new ElementFake();
    menu.children.push(final);
    const opener = new ElementFake();
    const singles: Record<string, ConsoleElement | null> = {
      "[aria-label='Turn on multi-session']": final,
      "[aria-label='マルチセッションをオン']": null,
      "[aria-label='マルチセッションを有効']": null,
      "[aria-label='Account menu']": opener,
      "[aria-label='アカウントメニュー']": null,
      "[aria-haspopup='menu'][role='button']": null,
    };
    opener.onClick = () => {
      singles["#awsc-account-menu"] = menu;
    };
    const doc = documentFake(singles);
    expect(new ConsoleDomAdapter(doc).openNativeEnablement().kind).toBe(
      "supported",
    );
    expect(final.clicks).toBe(0);
    expect(final.focuses).toBe(1);
    expect(final.scrolls).toBe(1);
  });
  it("clicks only a separate exact account-menu opener", () => {
    const final = new ElementFake();
    const opener = new ElementFake();
    const menu = new ElementFake();
    menu.children.push(final);
    const singles: Record<string, ConsoleElement | null> = {
      "[aria-label='Turn on multi-session']": final,
      "[aria-label='Account menu']": opener,
    };
    opener.onClick = () => {
      singles["#awsc-account-menu"] = menu;
    };
    const doc = documentFake(singles);
    new ConsoleDomAdapter(doc).openNativeEnablement();
    expect(opener.clicks).toBe(1);
    expect(final.clicks).toBe(0);
  });

  it("never treats an unrelated generic menu button as the AWS account opener", () => {
    const unrelated = new ElementFake();
    const doc = documentFake({
      "[aria-haspopup='menu'][role='button']": unrelated,
    });
    expect(new ConsoleDomAdapter(doc).openNativeEnablement()).toEqual({
      kind: "unsupported",
      code: "NATIVE_CONTROL_UNAVAILABLE",
    });
    expect(unrelated.clicks).toBe(0);
  });

  it("fails closed when exact account-menu opener anchors are ambiguous", () => {
    const english = new ElementFake();
    const japanese = new ElementFake();
    const doc = documentFake({
      "[aria-label='Account menu']": english,
      "[aria-label='アカウントメニュー']": japanese,
    });
    expect(new ConsoleDomAdapter(doc).openNativeEnablement()).toMatchObject({
      kind: "unsupported",
    });
    expect(english.clicks + japanese.clicks).toBe(0);
  });
});

describe("Phase 2 Console content entrypoint", () => {
  // This used to assert that the content script did NOTHING on a Console whose
  // host carries no session slot — no listener, no styles, no queries.
  //
  // That is a single-session Console, and it is where the extension's own
  // switch has to be posted. With nothing listening, every switch there
  // answered "Receiving end does not exist": the background read that as a tab
  // whose content script had died, reloaded it, found nothing again, and
  // refused with CONSOLE_TAB_UNAVAILABLE. The switch never happened, and no
  // test saw it because this one required exactly that.
  //
  // So the listener is installed on every Console.
  it("listens on a single-session Console host", () => {
    const root = new ElementFake();
    const head = new ElementFake();
    let listenerCount = 0;
    const document = {
      documentElement: root,
      addEventListener: () => undefined,
      head,
      location: {
        href: "https://us-east-1.console.aws.amazon.com/",
      } as Location,
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: () => new ElementFake(),
    };
    vi.stubGlobal("chrome", {
      runtime: {
        onMessage: {
          addListener: () => {
            listenerCount++;
          },
        },
      },
    });

    startConsoleContent(document as unknown as Document);

    // The switch is posted through this listener and needs no session menu.
    expect(listenerCount).toBe(1);
  });

  // The modelling error this file used to require: a session was defined by the
  // multi-session hostname label, so a single-session Console — which has no
  // label — had no session. Its switches worked and nothing about them was ever
  // confirmed, labelled or expired.
  //
  // A Console tab always holds exactly one session, and every Console publishes
  // which one in its own session data. A single-session browser holds exactly
  // one, full stop, so the absence of a list is not a failure to read one.
  it("observes a single-session Console as the one session it is", () => {
    const meta = new ElementFake();
    meta.setAttribute(
      "content",
      JSON.stringify({
        accountId: "222222222222",
        accountAlias: "alpha",
        sessionARN: "arn:aws:sts::222222222222:assumed-role/Admin/someone",
        prismModeEnabled: false,
      }),
    );
    const document = {
      documentElement: new ElementFake(),
      location: {
        href: "https://us-east-1.console.aws.amazon.com/console/home",
      } as Location,
      querySelector: (selector: string) =>
        selector === 'meta[name="awsc-session-data"]' ? meta : null,
      querySelectorAll: () => [],
      createElement: () => new ElementFake(),
    };

    const adapter = new ConsoleDomAdapter(document as never);
    expect(adapter.supported()).toBe(true);
    // The slot was never a fact about whether a session exists — only about how
    // a multi-session browser addresses one.
    expect(adapter.multiSessionAddressed()).toBe(false);

    const result = adapter.observe();
    expect(result.kind).toBe("supported");
    if (result.kind !== "supported") throw new Error("unreachable");
    expect(result.value.current?.slotKey).toBe(SINGLE_CONSOLE_SESSION_KEY);
    expect(result.value.current?.identity).toEqual({
      accountId: "222222222222",
      accountName: "alpha",
      principal: "arn:aws:sts::222222222222:assumed-role/Admin/someone",
    });
    // Whether this browser holds one session or five is not a question this
    // page can answer, and it no longer pretends to: AWS answers 404 to a
    // single-session browser's session list, and THAT is what says there is
    // one. See tests/console-session-listing.test.ts.
    expect(result.value.otherSessions).toEqual([]);
    expect(result.value.multiSessionState).toBe("unknown");
    expect(result.value.diagnostics).toEqual([]);
  });
});
