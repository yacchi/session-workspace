import { DEFAULT_CONSOLE_ENHANCEMENTS } from "../src/domain/console-enhancements";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { resolveIni } from "../src/domain/configuration";
import type { SessionDisplayLabel } from "../src/application/session-label-service";
import type {
  ConsoleDocument,
  ConsoleElement,
} from "../src/content/console/console-dom-adapter";
import {
  CONSOLE_TINT_MARKER,
  ConsoleHeaderTint,
} from "../src/content/console/console-header-tint";
import { readableForeground } from "../src/domain/color-contrast";
import {
  MENU_FIT_MARKER,
  SessionListDecorator,
} from "../src/content/console/session-list-decorator";
import type { IdentitySlotKey } from "../src/domain/session";

class ElementFake implements ConsoleElement {
  id?: string;
  textContent: string | null = "";
  href?: string;
  attrs = new Map<string, string>();
  properties = new Map<string, string>();
  queries = new Map<string, ConsoleElement | null>();
  lists = new Map<string, ConsoleElement[]>();
  children: ConsoleElement[] = [];
  readonly style = {
    setProperty: (name: string, value: string) => {
      this.properties.set(name, value);
    },
    removeProperty: (name: string) => {
      this.properties.delete(name);
    },
  };
  constructor(init: Partial<ElementFake> = {}) {
    Object.assign(this, init);
  }
  getAttribute(name: string) {
    return this.attrs.get(name) ?? null;
  }
  setAttribute(name: string, value: string) {
    this.attrs.set(name, value);
  }
  removeAttribute(name: string) {
    this.attrs.delete(name);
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
  remove() {
    this.children.length = 0;
  }
  contains(child: ConsoleElement): boolean {
    return (this as ConsoleElement) === child || this.children.includes(child);
  }
}

const url = "https://opaque-a.us-east-1.console.aws.amazon.com/";
const key = "console.aws.amazon.com|opaque-a" as IdentitySlotKey;
const otherKey = "console.aws.amazon.com|opaque-b" as IdentitySlotKey;
const label = (color: string | null): SessionDisplayLabel => ({
  identitySlotKey: key,
  profileName: "prod",
  matchKind: "confirmed",
  color,
  emphasis: "current",
  configurationRevision: 2,
});
// The header is looked up by selector, so the fake decides which selector (if
// any) resolves: that is exactly the AWS markup drift under test.
const documentFake = (
  header: ConsoleElement | null,
  headerSelector = "#awsc-nav-header",
): { document: ConsoleDocument; tinted: ConsoleElement[] } => {
  const tinted: ConsoleElement[] = [];
  const document: ConsoleDocument = {
    documentElement: new ElementFake(),
    location: { href: url } as Location,
    querySelector: (selector) => (selector === headerSelector ? header : null),
    querySelectorAll: (selector) =>
      selector === `[${CONSOLE_TINT_MARKER}]` ? tinted : [],
    createElement: () => new ElementFake(),
  };
  return { document, tinted };
};

describe("console header tint", () => {
  it("tints the header with the colour of the matching current session", () => {
    const header = new ElementFake();
    const { document } = documentFake(header);

    expect(new ConsoleHeaderTint(document).apply(label("#0a3d62"))).toBe(true);

    expect(header.properties.get("background-color")).toBe("#0a3d62");
    expect(header.properties.get("--arw-console-tint")).toBe("#0a3d62");
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBe("#0a3d62");
  });

  it("keeps the header text legible by deriving the foreground from the tint", () => {
    const dark = new ElementFake();
    const light = new ElementFake();
    new ConsoleHeaderTint(documentFake(dark).document).apply(label("#0a3d62"));
    new ConsoleHeaderTint(documentFake(light).document).apply(label("#ffe680"));

    expect(dark.properties.get("color")).toBe("#ffffff");
    expect(dark.properties.get("--arw-console-tint-foreground")).toBe(
      "#ffffff",
    );
    expect(light.properties.get("color")).toBe("#16191f");
    expect(readableForeground("#ffffff")).toBe("#16191f");
    expect(readableForeground("#000000")).toBe("#ffffff");
  });

  it("leaves the page untouched for a profile without a colour and for no match", () => {
    const header = new ElementFake();
    const { document } = documentFake(header);
    const tint = new ConsoleHeaderTint(document);

    expect(tint.apply(label(null))).toBe(false);
    expect(tint.apply(null)).toBe(false);

    expect(header.properties.size).toBe(0);
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBeNull();
  });

  it("never writes a malformed colour, which the configuration already rejects", () => {
    const graph = resolveIni(
      [
        "[profile base]",
        "aws_account_id=222222222222",
        "[profile bad]",
        "role_arn=arn:aws:iam::111111111111:role/Admin",
        "source_profile=base",
        "color=red)#fff;background:url(x)",
      ].join("\n"),
    );
    expect(graph.profilesByName["bad"].color).toBeNull();

    const header = new ElementFake();
    const { document } = documentFake(header);
    expect(
      new ConsoleHeaderTint(document).apply(
        label("red)#fff;background:url(x)"),
      ),
    ).toBe(false);
    expect(header.properties.size).toBe(0);
  });

  it("removes the tint when the session stops matching", () => {
    const header = new ElementFake();
    const { document, tinted } = documentFake(header);
    const tint = new ConsoleHeaderTint(document);

    tint.apply(label("#0a3d62"));
    tinted.push(header);
    tint.apply(null);

    expect(header.properties.size).toBe(0);
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBeNull();
  });

  // A console whose header this cannot find is a console it leaves alone. It
  // used to still paint a badge in the account menu; there is no badge now, so
  // the whole of "what happens" is "nothing, and nothing thrown".
  it("leaves the page alone when the console header cannot be found", () => {
    const current = new ElementFake();
    const document: ConsoleDocument = {
      documentElement: new ElementFake(),
      location: { href: url } as Location,
      querySelector: (selector) =>
        selector.includes("awsc-account-menu-current-session-content")
          ? current
          : null,
      querySelectorAll: () => [],
      createElement: () => new ElementFake(),
    };

    expect(() =>
      new SessionListDecorator(document).decorate(
        new Map([[key, label("#0a3d62")]]),
        2,
      ),
    ).not.toThrow();

    expect(current.children).toHaveLength(0);
  });

  it("drops the tint through the decorator once the current session no longer matches", () => {
    const header = new ElementFake();
    const document: ConsoleDocument = {
      documentElement: new ElementFake(),
      location: { href: url } as Location,
      querySelector: (selector) =>
        selector === "#awsc-nav-header" ? header : null,
      querySelectorAll: (selector) =>
        selector === `[${CONSOLE_TINT_MARKER}]` &&
        header.getAttribute(CONSOLE_TINT_MARKER)
          ? [header]
          : [],
      createElement: () => new ElementFake(),
    };
    const decorator = new SessionListDecorator(document);

    decorator.decorate(new Map([[key, label("#0a3d62")]]), 2);
    expect(header.properties.get("background-color")).toBe("#0a3d62");

    decorator.decorate(new Map([[otherKey, label("#0a3d62")]]), 3);
    expect(header.properties.size).toBe(0);
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBeNull();
  });

  it("injects the colour as a style property, never as stylesheet text", () => {
    const source = readFileSync(
      resolve(
        import.meta.dirname,
        "..",
        "src/content/console/console-header-tint.ts",
      ),
      "utf8",
    );
    expect(source).toContain("style.setProperty");
    expect(source).not.toMatch(/textContent\s*=/);
    expect(source).not.toContain("innerHTML");
  });
});

// A WRITE NOBODY NEEDS IS NOISE EVERYBODY ELSE FILTERS.
//
// Setting an attribute to the value it already has fires every MutationObserver
// on the page — including this class's own, which then schedules another
// decoration. Seen 2026-08-05 while watching the Console's DOM for an unrelated
// question: our mark was rewritten on every pass.
describe("The menu-fit mark", () => {
  const rootOf = () => {
    const root = new ElementFake();
    let writes = 0;
    let removals = 0;
    const original = root.setAttribute.bind(root);
    root.setAttribute = (name: string, value: string) => {
      writes += 1;
      original(name, value);
    };
    const originalRemove = root.removeAttribute?.bind(root);
    root.removeAttribute = (name: string) => {
      removals += 1;
      originalRemove?.(name);
    };
    return { root, counts: () => ({ writes, removals }) };
  };

  const documentWith = (root: ElementFake): ConsoleDocument => ({
    documentElement: root,
    location: { href: url } as Location,
    querySelector: () => null,
    querySelectorAll: () => [],
    createElement: () => new ElementFake(),
  });

  it("is written once, however many times decoration runs", () => {
    const { root, counts } = rootOf();
    const decorator = new SessionListDecorator(
      documentWith(root),
      undefined,
      () => ({
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        japaneseMenuFit: true,
      }),
    );

    for (let pass = 0; pass < 5; pass += 1) decorator.decorate(new Map(), 1);

    expect(root.getAttribute(MENU_FIT_MARKER)).toBe("");
    expect(counts().writes).toBe(1);
  });

  it("is removed once when the switch goes off, and not touched again", () => {
    const { root, counts } = rootOf();
    let enabled = true;
    const decorator = new SessionListDecorator(
      documentWith(root),
      undefined,
      () => ({
        ...DEFAULT_CONSOLE_ENHANCEMENTS,
        japaneseMenuFit: enabled,
      }),
    );

    decorator.decorate(new Map(), 1);
    enabled = false;
    for (let pass = 0; pass < 4; pass += 1) decorator.decorate(new Map(), 1);

    expect(root.getAttribute(MENU_FIT_MARKER)).toBeNull();
    expect(counts()).toEqual({ writes: 1, removals: 1 });
  });
});
