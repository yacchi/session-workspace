import { describe, expect, it } from "vitest";

import {
  CONSOLE_ENHANCEMENTS,
  DEFAULT_CONSOLE_ENHANCEMENTS,
  buildSessionSignOutUrl,
  parseConsoleEnhancements,
  validateConsoleEnhancements,
  type ConsoleEnhancement,
  type ConsoleEnhancements,
} from "../src/domain/console-enhancements";
import { SessionListDecorator } from "../src/content/console/session-list-decorator";
import type { IdentitySlotKey } from "../src/domain/session";

// What the extension does TO the AWS Console is the part a person is most
// likely to disagree with: it changes a page the extension does not own. So
// every one of these is a switch, and a switch that is off has to mean OFF —
// including undoing what is already on the page, or turning it off would need
// a reload to be believed.

const slotKey = "console.aws.amazon.com|acct-slot" as IdentitySlotKey;

class FakeNode {
  readonly children: FakeNode[] = [];
  readonly attributes = new Map<string, string>();
  textContent = "";
  className = "";
  id = "";
  href = "";
  style: Record<string, string> = {};
  constructor(readonly tagName: string) {}
  append(...nodes: FakeNode[]): void {
    this.children.push(...nodes);
  }
  remove(): void {}
  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }
  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }
  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }
  querySelector(): FakeNode | null {
    return null;
  }
  querySelectorAll(): FakeNode[] {
    return [];
  }
  closest(): FakeNode | null {
    return null;
  }
  contains(): boolean {
    return true;
  }
}

// Only what the decorator reaches for. The point is which calls happen, not
// what a Console page looks like.
const decoratorFor = (
  allowed: ConsoleEnhancements,
): { tinted: Array<unknown>; decorate: () => void } => {
  const tinted: unknown[] = [];
  const current = new FakeNode("div");
  const document = {
    documentElement: new FakeNode("html"),
    location: {
      href: "https://acct-slot.us-east-1.console.aws.amazon.com/console/home",
    },
    createElement: (tag: string) => new FakeNode(tag),
    querySelector: (selector: string) =>
      selector === "#awsc-account-menu-current-session-content"
        ? current
        : null,
    querySelectorAll: () => [] as FakeNode[],
  };
  const decorator = new SessionListDecorator(
    document as never,
    { apply: (label: unknown) => tinted.push(label) } as never,
    () => allowed,
  );
  return {
    tinted,
    decorate: () =>
      decorator.decorate(
        new Map([
          [
            slotKey,
            {
              identitySlotKey: slotKey,
              profileName: "staging-admin",
              color: "#ff9900",
              matchKind: "confirmed",
              emphasis: "current",
              configurationRevision: 1,
            } as never,
          ],
        ]),
        1,
      ),
  };
};

describe("What the extension may change about the AWS Console", () => {
  // Every switch that changes something THIS EXTENSION put on the page is on by
  // default — each exists because it was asked for. The two exceptions are the
  // point, and they are exceptions for the same reason at different distances:
  // `japaneseMenuFit` reaches into AWS's own markup, and `tabGrouping` reaches
  // past the page entirely, into the reader's tab strip. Doing either to
  // everybody without asking is how the header tint came to erase the reader's
  // own account name off their screen.
  const OFF_BY_DEFAULT = new Set<ConsoleEnhancement>([
    "japaneseMenuFit",
    "tabGrouping",
  ]);

  it("is on by default, except where it reaches past what this extension put there", () => {
    for (const name of CONSOLE_ENHANCEMENTS)
      expect(DEFAULT_CONSOLE_ENHANCEMENTS[name]).toBe(
        !OFF_BY_DEFAULT.has(name),
      );
  });

  it("gives the sign-in guard and the resume prompt their own switches, on by default", () => {
    expect(CONSOLE_ENHANCEMENTS).toContain("signedOutDialogGuard");
    expect(CONSOLE_ENHANCEMENTS).toContain("resumePrompt");
    expect(DEFAULT_CONSOLE_ENHANCEMENTS.signedOutDialogGuard).toBe(true);
    expect(DEFAULT_CONSOLE_ENHANCEMENTS.resumePrompt).toBe(true);
  });

  it("accepts a record with every switch and refuses one that lacks either new switch", () => {
    expect(
      validateConsoleEnhancements({ ...DEFAULT_CONSOLE_ENHANCEMENTS }),
    ).toBe(true);
    for (const name of ["signedOutDialogGuard", "resumePrompt"])
      expect(
        validateConsoleEnhancements(
          Object.fromEntries(
            Object.entries(DEFAULT_CONSOLE_ENHANCEMENTS).filter(
              ([key]) => key !== name,
            ),
          ),
        ),
        name,
      ).toBe(false);
    expect(
      validateConsoleEnhancements({
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        resumePrompt: "yes",
      }),
    ).toBe(false);
  });

  it("tints the header when allowed, and takes the tint back off when not", () => {
    const on = decoratorFor(DEFAULT_CONSOLE_ENHANCEMENTS);
    on.decorate();
    expect(on.tinted).toHaveLength(1);
    expect(on.tinted[0]).toMatchObject({ profileName: "staging-admin" });

    // Not "stop tinting from now on" — the tint already applied is removed, so
    // the switch is believed without reloading the page.
    const off = decoratorFor({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      headerTint: false,
    });
    off.decorate();
    expect(off.tinted).toEqual([null]);
  });

  it("reads a record written before a switch existed as the default, not as damage", () => {
    // A person who had turned the header tint off keeps it off; a switch that
    // did not exist yet arrives on.
    expect(parseConsoleEnhancements({ headerTint: false })).toEqual({
      ...DEFAULT_CONSOLE_ENHANCEMENTS,
      headerTint: false,
    });
    // A key that is present and wrong, or one nobody has heard of, is damage.
    expect(parseConsoleEnhancements({ headerTint: "no" })).toBeNull();
    expect(parseConsoleEnhancements({ notASwitch: true })).toBeNull();
    expect(parseConsoleEnhancements(null)).toBeNull();
  });

  // The URL a slot is signed out at. Measured against a real multi-session
  // Console: the GLOBAL sign-in host answers it, so nothing has to know which
  // region the session happens to be in.
  it("signs a slot out at a URL built from the slot alone", () => {
    expect(buildSessionSignOutUrl("210987654321-e4fkiicv")).toBe(
      "https://signin.aws.amazon.com/sessions/210987654321-e4fkiicv/v1/logout",
    );
    // The value goes into a URL path, so anything that is not a plain label is
    // refused rather than pasted in.
    for (const hostile of ["../../evil", "a/b", "", "a".repeat(64), "a b"])
      expect(buildSessionSignOutUrl(hostile), hostile).toBeNull();
  });
});
