import { describe, expect, it } from "vitest";
import {
  ConsoleDomAdapter,
  type ConsoleDocument,
  type ConsoleElement,
} from "../src/content/console/console-dom-adapter";
import {
  SwitchRoleDomAdapter,
  type SwitchRoleDocument,
  type SwitchRoleElement,
} from "../src/content/signin/switch-role-dom-adapter";
import type { IdentitySlotKey } from "../src/domain/session";

class ConsoleFake implements ConsoleElement {
  id?: string;
  textContent: string | null = "";
  href?: string;
  hidden?: boolean;
  clicks = 0;
  focuses = 0;
  scrolls = 0;
  attrs = new Map<string, string>();
  queries = new Map<string, ConsoleElement | null>();
  lists = new Map<string, ConsoleElement[]>();
  parent: ConsoleElement | null = null;
  onClick: (() => void) | null = null;
  constructor(input: Partial<ConsoleFake> = {}) {
    Object.assign(this, input);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string): void {
    this.attrs.set(name, value);
  }
  querySelector(selector: string): ConsoleElement | null {
    return this.queries.get(selector) ?? null;
  }
  querySelectorAll(selector: string): ArrayLike<ConsoleElement> {
    return this.lists.get(selector) ?? [];
  }
  append(): void {}
  click(): void {
    this.clicks++;
    this.onClick?.();
  }
  focus(): void {
    this.focuses++;
  }
  scrollIntoView(): void {
    this.scrolls++;
  }
  contains(child: ConsoleElement): boolean {
    let current: ConsoleElement | null = child;
    while (current) {
      if (current === this) return true;
      current = current instanceof ConsoleFake ? current.parent : null;
    }
    return false;
  }
  closest(): ConsoleElement | null {
    return this.parent;
  }
}

const consoleDocument = (
  single: Map<string, ConsoleElement | null>,
  lists = new Map<string, ConsoleElement[]>(),
): ConsoleDocument => ({
  location: {
    href: "https://current-slot.us-east-1.console.aws.amazon.com/",
  } as Location,
  documentElement: new ConsoleFake(),
  querySelector: (selector) => single.get(selector) ?? null,
  querySelectorAll: (selector) => lists.get(selector) ?? [],
  createElement: () => new ConsoleFake(),
});

describe("Phase 4 Console lifecycle adapter", () => {
  it("clicks only an explicit adjacent Sign out control and verifies one target dialog", async () => {
    const link = new ConsoleFake({
      href: "https://target-slot.us-east-1.console.aws.amazon.com/",
      textContent: "222222222222 role: WorkingRole",
    });
    link.attrs.set("data-account-id", "222222222222");
    link.attrs.set(
      "data-principal",
      "arn:aws:iam::222222222222:role/WorkingRole",
    );
    const explicit = new ConsoleFake({ textContent: "Sign out" });
    const arbitrary = new ConsoleFake({ textContent: "Continue" });
    const row = new ConsoleFake();
    row.lists.set("button", [arbitrary, explicit]);
    link.parent = row;
    explicit.parent = row;
    arbitrary.parent = row;
    const container = new ConsoleFake();
    container.lists.set("a[href]", [link]);
    row.parent = container;
    const dialog = new ConsoleFake({
      textContent:
        "Sign out 222222222222 WorkingRole? Other sessions remain signed in.",
    });
    const final = new ConsoleFake({ textContent: "Sign out" });
    dialog.lists.set("button", [final]);
    const single = new Map<string, ConsoleElement | null>();
    single.set(
      "#awsc-account-menu-other-session-content",
      new ConsoleFake({ hidden: true }),
    );
    const opener = new ConsoleFake();
    opener.onClick = () =>
      single.set("#awsc-account-menu-other-session-content", container);
    single.set("[aria-label='Account menu']", opener);
    const adapter = new ConsoleDomAdapter(
      consoleDocument(single, new Map([["[role='dialog']", [dialog]]])),
    );
    expect(
      await adapter.openSignOutDialog({
        identitySlotKey: "console.aws.amazon.com|target-slot",
        accountId: "222222222222",
        roleName: "WorkingRole",
      }),
    ).toMatchObject({
      kind: "supported",
      value: {
        identitySlotKey: "console.aws.amazon.com|target-slot",
      },
    });
    expect(explicit.clicks).toBe(1);
    expect(arbitrary.clicks).toBe(0);
    expect(final.clicks).toBe(0);
  });

  it("never treats a sole arbitrary adjacent button as Sign out", async () => {
    const link = new ConsoleFake({
      href: "https://target-slot.us-east-1.console.aws.amazon.com/",
      textContent: "222222222222 role: WorkingRole",
    });
    link.attrs.set("data-account-id", "222222222222");
    link.attrs.set(
      "data-principal",
      "arn:aws:iam::222222222222:role/WorkingRole",
    );
    const arbitrary = new ConsoleFake({ textContent: "Continue" });
    const row = new ConsoleFake();
    row.lists.set("button", [arbitrary]);
    link.parent = row;
    const container = new ConsoleFake();
    container.lists.set("a[href]", [link]);
    expect(
      await new ConsoleDomAdapter(
        consoleDocument(
          new Map([["#awsc-account-menu-other-session-content", container]]),
        ),
      ).openSignOutDialog({
        identitySlotKey: "console.aws.amazon.com|target-slot",
        accountId: "222222222222",
        roleName: "WorkingRole",
      }),
    ).toMatchObject({
      kind: "unsupported",
      code: "NATIVE_CONTROL_UNAVAILABLE",
    });
    expect(arbitrary.clicks).toBe(0);
  });

  it("detects one visible EN or JA expired dialog and fails closed on ambiguity", () => {
    const en = new ConsoleFake({
      textContent: "Your session has expired. Return to active sessions.",
    });
    const ja = new ConsoleFake({
      textContent:
        "セッションの有効期限が切れました。アクティブなセッションに戻ります。",
    });
    const one = new ConsoleDomAdapter(
      consoleDocument(new Map(), new Map([["[role='dialog']", [en]]])),
    ).observeExpired();
    expect(one).toMatchObject({
      kind: "supported",
      value: {
        identitySlotKey: "console.aws.amazon.com|current-slot",
        cause: "expired",
      },
    });
    expect(
      new ConsoleDomAdapter(
        consoleDocument(new Map(), new Map([["[role='dialog']", [en, ja]]])),
      ).observeExpired(),
    ).toEqual({ kind: "unsupported", code: "AMBIGUOUS_SESSION" });
  });

  // 内部仕様書 §4.4: past its expiry AWS shows the sign-out dialog, with none of
  // the words the expired patterns look for.
  it("recognises the sign-out dialog in both languages and reports it as such", () => {
    const ja = new ConsoleFake({
      textContent:
        "サインアウトされました この AWS セッションからサインアウトされました。他のセッションは、他のタブでもまだアクティブになっている可能性があります。 もう一度サインインする",
    });
    const en = new ConsoleFake({
      textContent:
        "You've signed out of the session. Other sessions may still be active in other tabs. Sign in again",
    });
    for (const dialog of [ja, en])
      expect(
        new ConsoleDomAdapter(
          consoleDocument(new Map(), new Map([["[role='dialog']", [dialog]]])),
        ).observeExpired(),
      ).toMatchObject({
        kind: "supported",
        value: {
          identitySlotKey: "console.aws.amazon.com|current-slot",
          cause: "signed-out",
        },
      });
    expect(
      new ConsoleDomAdapter(
        consoleDocument(new Map(), new Map([["[role='dialog']", [en, ja]]])),
      ).observeExpired(),
    ).toEqual({ kind: "unsupported", code: "AMBIGUOUS_SESSION" });
  });

  it("waits for the exact enable control to mount, focuses it, and never enables", async () => {
    const controls: ConsoleElement[] = [];
    const enable = new ConsoleFake({ textContent: "Enable multi-session" });
    const opener = new ConsoleFake();
    const menu = new ConsoleFake();
    enable.parent = menu;
    const single = new Map<string, ConsoleElement | null>([
      ["[aria-label='Account menu']", opener],
      ["#awsc-account-menu", new ConsoleFake({ hidden: true })],
    ]);
    opener.onClick = () => {
      controls.push(enable);
      single.set("#awsc-account-menu", menu);
    };
    const document = consoleDocument(
      single,
      new Map([["button,[role='button'],[role='menuitem']", controls]]),
    );
    expect(
      await new ConsoleDomAdapter(document).openNativeEnablementAsync(),
    ).toEqual({ kind: "supported", value: true });
    expect(opener.clicks).toBe(1);
    expect(enable.focuses).toBe(1);
    expect(enable.clicks).toBe(0);
  });

  it("rejects a newly mounted but hidden exact control", async () => {
    const link = new ConsoleFake({
      href: "https://target-slot.us-east-1.console.aws.amazon.com/",
      textContent: "222222222222 role: WorkingRole",
    });
    link.attrs.set("data-account-id", "222222222222");
    link.attrs.set(
      "data-principal",
      "arn:aws:iam::222222222222:role/WorkingRole",
    );
    const hidden = new ConsoleFake({ textContent: "Sign out" });
    hidden.attrs.set("aria-hidden", "true");
    const row = new ConsoleFake();
    row.lists.set("button", [hidden]);
    link.parent = row;
    hidden.parent = row;
    const container = new ConsoleFake();
    container.lists.set("a[href]", [link]);
    row.parent = container;
    const single = new Map<string, ConsoleElement | null>();
    const opener = new ConsoleFake();
    opener.onClick = () =>
      single.set("#awsc-account-menu-other-session-content", container);
    single.set("[aria-label='Account menu']", opener);
    expect(
      await new ConsoleDomAdapter(consoleDocument(single)).openSignOutDialog({
        identitySlotKey: "console.aws.amazon.com|target-slot",
        accountId: "222222222222",
        roleName: "WorkingRole",
      }),
    ).toEqual({ kind: "unsupported", code: "NATIVE_CONTROL_UNAVAILABLE" });
    expect(hidden.clicks).toBe(0);
  });
});

class SwitchFake implements SwitchRoleElement {
  id?: string;
  value?: string;
  checked?: boolean;
  disabled?: boolean;
  textContent: string | null = "";
  clicks = 0;
  attrs = new Map<string, string>();
  queries = new Map<string, SwitchRoleElement | null>();
  lists = new Map<string, SwitchRoleElement[]>();
  form: SwitchRoleElement | null = null;
  constructor(input: Partial<SwitchFake> = {}) {
    Object.assign(this, input);
  }
  getAttribute(name: string): string | null {
    return this.attrs.get(name) ?? null;
  }
  querySelector(selector: string): SwitchRoleElement | null {
    return this.queries.get(selector) ?? null;
  }
  querySelectorAll(selector: string): ArrayLike<SwitchRoleElement> {
    return this.lists.get(selector) ?? [];
  }
  closest(): SwitchRoleElement | null {
    return this.form;
  }
  click(): void {
    this.clicks++;
    this.checked = true;
  }
}

const sourceKey = "console.aws.amazon.com|source-slot" as IdentitySlotKey;
const recoveryDocument = (finals: SwitchRoleElement[]) => {
  const radio = new SwitchFake({ value: "source-slot", checked: true });
  radio.attrs.set("value", "source-slot");
  const card = new SwitchFake({
    id: "card-source-slot",
    textContent: "111111111111 MainRole Logged in 2 minutes ago",
  });
  card.queries.set("input[type='radio']", radio);
  const selector = new SwitchFake();
  selector.lists.set("[id^='card-']", [card]);
  const form = new SwitchFake();
  form.lists.set("button[type='submit'],input[type='submit']", finals);
  const account = new SwitchFake({ value: "222222222222", form });
  const role = new SwitchFake({ value: "WorkingRole", form });
  const document: SwitchRoleDocument = {
    location: {
      href: "https://signin.aws.amazon.com/switchrole?account=222222222222&roleName=WorkingRole",
    } as Location,
    querySelector: (query) =>
      query === "#session-selector"
        ? selector
        : query === "input[name='account']"
          ? account
          : query === "input[name='roleName']"
            ? role
            : null,
    querySelectorAll: () => [],
  };
  return { document, radio };
};

describe("Phase 4 exact recovery submit adapter", () => {
  it("clicks exactly one explicit Switch Role submit after fresh exact verification", () => {
    const final = new SwitchFake({ textContent: "Switch Role" });
    const arbitrary = new SwitchFake({ textContent: "Continue" });
    const { document } = recoveryDocument([arbitrary, final]);
    const result = new SwitchRoleDomAdapter(document).submitExactRecovery(
      {
        transitionId: "recovery",
        sourceIdentitySlotKey: sourceKey,
        sourceAccountRef: "111111111111",
        sourceRoleName: "MainRole",
        accountRef: "222222222222",
        roleName: "WorkingRole",
        displayName: null,
        color: null,
      },
      100,
      120,
    );
    expect(result).toMatchObject({ kind: "submitted" });
    expect(final.clicks).toBe(1);
    expect(arbitrary.clicks).toBe(0);
  });

  it("rejects stale form evidence and source-card ambiguity without any submit", () => {
    const final = new SwitchFake({ textContent: "Switch Role" });
    const { document } = recoveryDocument([final]);
    const adapter = new SwitchRoleDomAdapter(document);
    expect(
      adapter.submitExactRecovery(
        {
          transitionId: "recovery",
          sourceIdentitySlotKey: sourceKey,
          sourceAccountRef: "111111111111",
          sourceRoleName: "MainRole",
          accountRef: "222222222222",
          roleName: "WorkingRole",
          displayName: null,
          color: null,
        },
        100,
        30_101,
      ),
    ).toEqual({ kind: "manual_fallback", code: "FORM_STALE" });
    expect(final.clicks).toBe(0);
  });
});
