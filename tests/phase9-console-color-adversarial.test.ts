import { describe, expect, it } from "vitest";

import type { SessionDisplayLabel } from "../src/application/session-label-service";
import {
  PROFILE_COLOR_CLASS,
  applyProfileRowColor,
} from "../src/application/profile-row-color";
import type {
  ConsoleDocument,
  ConsoleElement,
} from "../src/content/console/console-dom-adapter";
import {
  CONSOLE_TINT_MARKER,
  ConsoleHeaderTint,
} from "../src/content/console/console-header-tint";
import { SessionListDecorator } from "../src/content/console/session-list-decorator";
import type { IdentitySlotKey } from "../src/domain/session";
import { FakeElement } from "./fake-dom";

// A self-contained stand-in for the AWS console markup, mirroring the fake
// used by tests/console-header-tint.test.ts: attributes and inline style are
// recorded as data, never rendered through any HTML/CSS string.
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
const label = (color: string | null): SessionDisplayLabel => ({
  identitySlotKey: key,
  profileName: "prod",
  matchKind: "confirmed",
  color,
  emphasis: "current",
  configurationRevision: 2,
});

// A document with a live tint marker registry, so repeated apply() calls and
// clear-on-mismatch behaviour can be observed the way the real DOM would
// report them through querySelectorAll rather than through a hand-fed array.
const liveDocument = (
  header: ElementFake | null,
  current: ElementFake | null = null,
  headerSelector = "#awsc-nav-header",
): ConsoleDocument => ({
  documentElement: new ElementFake(),
  location: { href: url } as Location,
  querySelector: (selector) => {
    if (selector === headerSelector) return header;
    // Substring, not equality: the real lookup names this container both ways
    // (AWS moved it from `id` to `data-testid`), and a stub that insists on one
    // exact string passes while the product finds nothing on a live console.
    if (selector.includes("awsc-account-menu-current-session-content"))
      return current;
    return null;
  },
  querySelectorAll: (selector) => {
    if (selector === `[${CONSOLE_TINT_MARKER}]`)
      return header?.getAttribute(CONSOLE_TINT_MARKER) ? [header] : [];
    if (
      selector ===
      "#awsc-account-menu-other-session-content a[href], #session-selector [id^='card-'], #session-list [id^='card-']"
    )
      return [];
    return [];
  },
  createElement: () => new ElementFake(),
});

describe("console header/profile colour adversarial", () => {
  // The tint is now the only thing the decorator paints, so a console whose
  // header it cannot find is a console it leaves alone — quietly, and without
  // taking the page down on the way.
  it("does nothing, and throws nothing, when no header selector matches", () => {
    const current = new ElementFake();
    const document = liveDocument(null, current, "#does-not-exist");

    expect(() =>
      new SessionListDecorator(document).decorate(
        new Map([[key, label("#0a3d62")]]),
        1,
      ),
    ).not.toThrow();

    expect(current.children).toHaveLength(0);
  });

  it("cannot smuggle a quote or semicolon into the header style through the colour", () => {
    const header = new ElementFake();
    const document = liveDocument(header);
    const tint = new ConsoleHeaderTint(document);

    const malicious = '#0a3d62"; } body { display:none } a[x="';
    expect(tint.apply(label(malicious))).toBe(false);
    expect(header.properties.size).toBe(0);
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBeNull();

    const semicolon = "#0a3d62;background:url(evil)";
    expect(tint.apply(label(semicolon))).toBe(false);
    expect(header.properties.size).toBe(0);
  });

  it("clears the header tint when the profile stops carrying a colour", () => {
    const header = new ElementFake();
    const document = liveDocument(header);
    const decorator = new SessionListDecorator(document);

    decorator.decorate(new Map([[key, label("#0a3d62")]]), 1);
    expect(header.properties.get("background-color")).toBe("#0a3d62");
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBe("#0a3d62");

    decorator.decorate(new Map([[key, label(null)]]), 2);
    expect(header.properties.size).toBe(0);
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBeNull();
  });

  it("does not stack duplicate tint state across repeated label deliveries", () => {
    const header = new ElementFake();
    const document = liveDocument(header);
    const decorator = new SessionListDecorator(document);

    decorator.decorate(new Map([[key, label("#0a3d62")]]), 1);
    decorator.decorate(new Map([[key, label("#0a3d62")]]), 1);
    decorator.decorate(new Map([[key, label("#0a3d62")]]), 1);

    // Only the tinted properties this feature owns are present, exactly once
    // each: repeated delivery re-applies the same declarations in place
    // rather than layering more of them on top.
    expect(header.properties.get("background-color")).toBe("#0a3d62");
    expect(header.properties.get("--arw-console-tint")).toBe("#0a3d62");
    expect(header.properties.size).toBe(5);
    expect(header.getAttribute(CONSOLE_TINT_MARKER)).toBe("#0a3d62");
  });

  it("renders a mixed list of coloured and uncoloured profiles correctly, each on its own row", () => {
    const profiles = [
      { name: "prod", color: "#b4341f" },
      { name: "sandbox", color: null },
      { name: "staging", color: "#0a3d62" },
    ];
    const rows = profiles.map((p) => {
      const button = new FakeElement("button");
      const applied = applyProfileRowColor(button, p.color);
      return { name: p.name, button, applied };
    });

    expect(rows[0].applied).toBe("#b4341f");
    expect(rows[0].button.classList.contains(PROFILE_COLOR_CLASS)).toBe(true);

    expect(rows[1].applied).toBeNull();
    expect(rows[1].button.classList.contains(PROFILE_COLOR_CLASS)).toBe(false);
    expect(rows[1].button.style.properties.size).toBe(0);

    expect(rows[2].applied).toBe("#0a3d62");
    expect(rows[2].button.classList.contains(PROFILE_COLOR_CLASS)).toBe(true);
    expect(rows[2].button.style.properties.get("--arw-profile-color")).toBe(
      "#0a3d62",
    );
    // Rows keep independent state: colouring one never bleeds into another.
    expect(rows[0].button.style.properties.get("--arw-profile-color")).toBe(
      "#b4341f",
    );
  });

  it("keeps a selected row distinguishable from an unselected row sharing the same colour", () => {
    const selected = new FakeElement("button");
    const unselected = new FakeElement("button");
    applyProfileRowColor(selected, "#0a3d62");
    applyProfileRowColor(unselected, "#0a3d62");
    selected.classList.add("selected");

    // Both rows carry the identical colour custom property...
    expect(selected.style.properties.get("--arw-profile-color")).toBe(
      unselected.style.properties.get("--arw-profile-color"),
    );
    // ...but only the selected row also carries the selection class the
    // stylesheet keys its stronger tint and outline off of.
    expect(selected.classList.contains("selected")).toBe(true);
    expect(unselected.classList.contains("selected")).toBe(false);
    expect(selected.classList.contains(PROFILE_COLOR_CLASS)).toBe(true);
    expect(unselected.classList.contains(PROFILE_COLOR_CLASS)).toBe(true);
  });
});
