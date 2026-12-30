// The extension pages are built entirely from document.createElement, so a
// handful of element properties is all a test needs to exercise the real
// rendering code. No DOM environment is installed in this project, and pulling
// one in only to read a textContent would hide the very thing under test:
// that the code is written as text and never as markup.

class FakeClassList {
  private readonly values = new Set<string>();

  add(...names: string[]): void {
    for (const name of names) this.values.add(name);
  }

  remove(...names: string[]): void {
    for (const name of names) this.values.delete(name);
  }

  toggle(name: string, force?: boolean): boolean {
    const next = force ?? !this.values.has(name);
    if (next) this.values.add(name);
    else this.values.delete(name);
    return next;
  }

  contains(name: string): boolean {
    return this.values.has(name);
  }
}

// Inline style properties are how a validated colour reaches the page, so the
// fake records them the same way: as named properties, never as CSS text.
class FakeStyle {
  readonly properties = new Map<string, string>();

  setProperty(name: string, value: string): void {
    this.properties.set(name, value);
  }

  removeProperty(name: string): void {
    this.properties.delete(name);
  }
}

export class FakeElement {
  id = "";
  className = "";
  type = "";
  htmlFor = "";
  value = "";
  rows = 0;
  spellcheck = false;
  placeholder = "";
  textContent: string | null = "";
  hidden = false;
  disabled = false;
  focused = 0;
  maxLength = 0;
  inputMode = "";
  checked = false;
  // <dialog>: open reflects the element's own state, and the modal flag records
  // that showModal (the focus trap and the Escape key) was used rather than the
  // non-modal open.
  open = false;
  modal = false;
  popoverOpen = false;
  popoverTargetElement: FakeElement | null = null;
  readonly dataset: Record<string, string> = {};
  readonly options: FakeElement[] = [];
  readonly classList = new FakeClassList();
  readonly style = new FakeStyle();
  readonly children: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Array<(event?: unknown) => void>>();
  parent: FakeElement | null = null;

  constructor(readonly tagName: string) {}

  append(...nodes: FakeElement[]): void {
    this.children.push(...nodes);
    for (const node of nodes) {
      node.parent = this;
      if (node.tagName === "option") this.options.push(node);
    }
  }

  // The other end of `append`, which the options page uses to put a button
  // before the ones already there.
  prepend(...nodes: FakeElement[]): void {
    this.children.unshift(...nodes);
    for (const node of nodes) {
      node.parent = this;
      if (node.tagName === "option") this.options.unshift(node);
    }
  }

  remove(): void {
    const parent = this.parent;
    if (!parent) return;
    const index = parent.children.indexOf(this);
    if (index >= 0) parent.children.splice(index, 1);
    const option = parent.options.indexOf(this);
    if (option >= 0) parent.options.splice(option, 1);
    this.parent = null;
  }

  replaceChildren(...nodes: FakeElement[]): void {
    this.children.length = 0;
    this.options.length = 0;
    this.append(...nodes);
  }

  // Every descendant with the given tag name, which is all the real code asks
  // for (disabling the buttons of a table body).
  querySelectorAll(selector: string): FakeElement[] {
    const found: FakeElement[] = [];
    for (const child of this.children) {
      if (child.tagName === selector) found.push(child);
      found.push(...child.querySelectorAll(selector));
    }
    return found;
  }

  showModal(): void {
    this.open = true;
    this.modal = true;
  }

  close(): void {
    this.open = false;
    this.modal = false;
    this.dispatch("close");
  }

  showPopover(): void {
    if (this.popoverOpen) return;
    const event = { newState: "open", oldState: "closed" };
    this.dispatch("beforetoggle", event);
    this.popoverOpen = true;
    this.dispatch("toggle", event);
  }

  hidePopover(): void {
    if (!this.popoverOpen) return;
    const event = { newState: "closed", oldState: "open" };
    this.dispatch("beforetoggle", event);
    this.popoverOpen = false;
    this.dispatch("toggle", event);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  addEventListener(type: string, handler: (event?: unknown) => void): void {
    const handlers = this.listeners.get(type) ?? [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }

  // Keyboard handlers read the event, so a dispatch may carry one. Handlers
  // that ignore it (clicks) keep working unchanged.
  dispatch(type: string, event?: unknown): void {
    for (const handler of this.listeners.get(type) ?? []) handler(event);
  }

  // The count is what most surfaces assert on, but focus also MOVES: a list
  // that rebuilds its rows has to put focus back on the row that replaced the
  // one the user was on, and it decides that by comparing against
  // document.activeElement. Recording it here is what makes that observable.
  focus(): void {
    this.focused += 1;
    const doc = (globalThis as { document?: { activeElement?: unknown } })
      .document;
    if (doc) doc.activeElement = this;
  }
}

// <option> is built with the Option constructor rather than createElement, so
// the fake provides one that produces the very same element type.
export class FakeOption extends FakeElement {
  constructor(text: string, value: string) {
    super("option");
    this.textContent = text;
    this.value = value;
  }
}

export const installFakeDocument = (): void => {
  Object.defineProperty(globalThis, "document", {
    configurable: true,
    value: {
      documentElement: new FakeElement("html"),
      activeElement: null as FakeElement | null,
      title: "",
      createElement: (tag: string) => new FakeElement(tag),
      // A row that underlines what the reader typed is text and marks in the
      // same element, so the plain runs between the marks are nodes too.
      createTextNode: (text: string) => {
        const node = new FakeElement("#text");
        node.textContent = text;
        return node;
      },
      querySelector: () => null,
      // The page listens for the reader coming back to it. A double that has
      // no way to register one turns "nobody is listening" into a crash, which
      // is a different fact about a different bug.
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      visibilityState: "visible",
    },
  });
  // `window` is the other half of the same listening: switching applications
  // fires `focus` on it and need not fire anything on the document.
  if (!("window" in globalThis))
    Object.defineProperty(globalThis, "window", {
      configurable: true,
      value: { addEventListener: () => undefined },
    });
  Object.defineProperty(globalThis, "Option", {
    configurable: true,
    value: FakeOption,
  });
};

export const removeFakeDocument = (): void => {
  Reflect.deleteProperty(globalThis, "document");
  Reflect.deleteProperty(globalThis, "window");
  Reflect.deleteProperty(globalThis, "Option");
};
