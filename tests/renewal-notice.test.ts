import { describe, expect, it, vi } from "vitest";

import { showRenewalNotice } from "../src/content/console/renewal-notice";

type FakeNode = {
  tag: string;
  id: string;
  textContent: string | null;
  style: { cssText: string };
  attributes: Record<string, string>;
  children: FakeNode[];
  removed: boolean;
  listeners: Record<string, () => void>;
  setAttribute(name: string, value: string): void;
  addEventListener(type: string, listener: () => void): void;
  append(child: FakeNode): void;
  remove(): void;
};

const fakeDocument = () => {
  const nodes: FakeNode[] = [];
  const byId = new Map<string, FakeNode>();
  const make = (tag: string): FakeNode => {
    const node: FakeNode = {
      tag,
      id: "",
      textContent: null,
      style: { cssText: "" },
      attributes: {},
      children: [],
      removed: false,
      listeners: {},
      setAttribute(name, value) {
        node.attributes[name] = value;
      },
      addEventListener(type, listener) {
        node.listeners[type] = listener;
      },
      append(child) {
        node.children.push(child);
      },
      remove() {
        node.removed = true;
        byId.delete(node.id);
      },
    };
    return node;
  };
  return {
    nodes,
    byId,
    document: {
      getElementById: (id: string) => byId.get(id) ?? null,
      createElement: (tag: string) => {
        const node = make(tag);
        nodes.push(node);
        return node as never;
      },
      body: {
        append: (node: unknown) => {
          const element = node as FakeNode;
          byId.set(element.id, element);
        },
      },
      documentElement: { append: () => {} },
    } as never,
  };
};

const noticesOf = (nodes: FakeNode[]) =>
  nodes.filter((node) => node.tag === "div");

const buttonOf = (nodes: FakeNode[]): FakeNode => {
  const button = nodes.find((node) => node.tag === "button");
  if (!button) throw new Error("no dismiss button was created");
  return button;
};

describe("The renewal notice", () => {
  it("says which profile was renewed, once, in a live region that does not interrupt", () => {
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, true);

    const [notice] = noticesOf(fake.nodes);
    expect(notice.textContent).toContain("staging-admin");
    expect(notice.textContent).toContain("Session Workspace");
    expect(notice.attributes.role).toBe("status");
    expect(notice.attributes["aria-live"]).toBe("polite");
    expect(notice.style.cssText).toContain("position:fixed");
  });

  it("lets clicks through the box and does not dismiss it on a box click", () => {
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, true);

    const [notice] = noticesOf(fake.nodes);
    expect(notice.style.cssText).toContain("pointer-events:none");
    expect(notice.style.cssText).not.toContain("cursor:pointer");
    expect(notice.listeners.click).toBeUndefined();
  });

  it("offers one dismiss control inside the notice that takes clicks", () => {
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, true);

    const [notice] = noticesOf(fake.nodes);
    const button = buttonOf(fake.nodes);
    expect(notice.children).toContain(button);
    expect(button.attributes.type).toBe("button");
    expect(button.attributes["aria-label"]).toBe("Dismiss");
    expect(button.textContent).toBe("×");
    expect(button.style.cssText).toContain("pointer-events:auto");
  });

  it("never takes focus: the control gets no autofocus or tabindex", () => {
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, true);

    const button = buttonOf(fake.nodes);
    expect(button.attributes).not.toHaveProperty("autofocus");
    expect(button.attributes).not.toHaveProperty("tabindex");
  });

  it("removes the whole notice when the dismiss control is clicked", () => {
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, true);

    const [notice] = noticesOf(fake.nodes);
    buttonOf(fake.nodes).listeners.click();
    expect(notice.removed).toBe(true);
  });

  it("puts nothing on the page when it is turned off", () => {
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, false);

    expect(fake.nodes).toEqual([]);
  });

  it("takes itself away after the seconds it was given", () => {
    vi.useFakeTimers();
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, true);
    const [notice] = noticesOf(fake.nodes);
    expect(notice.removed).toBe(false);
    vi.advanceTimersByTime(8_000);

    expect(notice.removed).toBe(true);
    vi.useRealTimers();
  });

  it("stays when it was given no seconds, and goes when the dismiss control is clicked", () => {
    vi.useFakeTimers();
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 0, true);
    const [notice] = noticesOf(fake.nodes);
    vi.advanceTimersByTime(600_000);
    expect(notice.removed).toBe(false);

    buttonOf(fake.nodes).listeners.click();
    expect(notice.removed).toBe(true);
    vi.useRealTimers();
  });

  it("replaces itself rather than stacking", () => {
    const fake = fakeDocument();

    showRenewalNotice(fake.document, "staging-admin", 8, true);
    showRenewalNotice(fake.document, "staging-admin", 8, true);

    const [first, second] = noticesOf(fake.nodes);
    expect(first.removed).toBe(true);
    expect(second.removed).toBe(false);
    expect(fake.byId.size).toBe(1);
  });
});
