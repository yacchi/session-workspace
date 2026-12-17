import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { attachIniPasteGuard } from "../src/application/ini-paste-guard-control";
import { keepLinkedSections } from "../src/domain/ini-paste-guard";
import {
  installFakeDocument,
  removeFakeDocument,
  type FakeElement,
} from "./fake-dom";

type Listener = (event?: unknown) => void;

const BEFORE =
  "[sso-session corp]\nsso_start_url = https://example.awsapps.com/start\nsso_region = us-east-1\n\n[profile dev]\nregion = us-east-1\n";
const SETTINGS = "\n[sws-settings]\nfoo = bar\n";
const isLinked = (s: { type: string | null; name: string }) =>
  s.type === "sso-session" && s.name === "corp";
const isLinkedWithSettings = (s: { type: string | null; name: string }) =>
  isLinked(s) || s.type === "sws-settings";
const text = () => ({ kept: (n: number) => `Kept ${n}.`, undo: "Undo" });

const setup = (value: string) => {
  const listeners = new Map<string, Listener[]>();
  const events: Array<{ type: string; bubbles: boolean }> = [];
  const fake = {
    value,
    selectionStart: 0,
    selectionEnd: 0,
    disabled: false,
    readOnly: false,
    focused: 0,
    setSelectionRange(start: number, end: number) {
      this.selectionStart = start;
      this.selectionEnd = end;
    },
    focus() {
      this.focused += 1;
    },
    addEventListener(type: string, listener: Listener) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    dispatchEvent(event: Event) {
      events.push({ type: event.type, bubbles: event.bubbles });
      for (const listener of listeners.get(event.type) ?? []) listener(event);
      return true;
    },
  };
  const textarea = fake as unknown as HTMLTextAreaElement;
  const paste = (data: string | null, preventDefault = vi.fn()) => {
    const event = {
      clipboardData:
        data === null
          ? null
          : { getData: (type: string) => (type === "text/plain" ? data : "") },
      preventDefault,
    };
    for (const listener of listeners.get("paste") ?? []) listener(event);
    return preventDefault;
  };
  const type = (input: string) => {
    fake.value = input;
    fake.dispatchEvent(new Event("input", { bubbles: true }));
  };
  const selectAll = () => {
    fake.selectionStart = 0;
    fake.selectionEnd = fake.value.length;
  };
  return { fake, textarea, events, paste, type, selectAll };
};

const noticeOf = (element: HTMLElement) => element as unknown as FakeElement;

describe("attachIniPasteGuard", () => {
  beforeEach(() => {
    installFakeDocument();
  });

  afterEach(() => {
    removeFakeDocument();
  });

  it("attaches a hidden empty status paragraph", () => {
    const { textarea } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    const notice = noticeOf(guard.element);
    expect(notice.tagName).toBe("p");
    expect(notice.className).toBe("ini-paste-notice");
    expect(notice.getAttribute("role")).toBe("status");
    expect(notice.getAttribute("aria-live")).toBe("polite");
    expect(notice.hidden).toBe(true);
    expect(notice.children.length).toBe(0);
  });

  it("keeps the linked section a paste removed and offers Undo", () => {
    const { textarea, fake, events, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    const pasted = "[profile other]\nregion = us-east-1\n";
    const preventDefault = paste(pasted);

    expect(preventDefault).toHaveBeenCalledTimes(1);
    const expected = keepLinkedSections(BEFORE, pasted, isLinked).text;
    expect(fake.value).toBe(expected);
    expect(fake.value).toContain("[sso-session corp]");
    expect(fake.selectionStart).toBe(pasted.length);
    expect(fake.selectionEnd).toBe(pasted.length);
    expect(events).toEqual([{ type: "input", bubbles: true }]);

    const notice = noticeOf(guard.element);
    expect(notice.hidden).toBe(false);
    expect(notice.children.length).toBe(3);
    expect(notice.children[0].textContent).toBe("Kept 1.");
    expect(notice.children[1].textContent).toBe(" ");
    const button = notice.children[2];
    expect(button.tagName).toBe("button");
    expect(button.type).toBe("button");
    expect(button.className).toBe("ini-paste-undo");
    expect(button.textContent).toBe("Undo");
  });

  it("leaves the paste to the browser when the result keeps every linked section", () => {
    const { textarea, fake, events, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    const before = fake.value;
    const preventDefault = paste(
      "[sso-session corp]\nsso_region = us-west-2\n",
    );

    expect(preventDefault).not.toHaveBeenCalled();
    expect(fake.value).toBe(before);
    expect(events).toEqual([]);
    expect(noticeOf(guard.element).hidden).toBe(true);
    expect(noticeOf(guard.element).children.length).toBe(0);
  });

  it("leaves the paste to the browser when a caret-end paste removes nothing", () => {
    const { textarea, fake, events, paste } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    fake.selectionStart = BEFORE.length;
    fake.selectionEnd = BEFORE.length;
    const preventDefault = paste("[profile other]\n");

    expect(preventDefault).not.toHaveBeenCalled();
    expect(fake.value).toBe(BEFORE);
    expect(events).toEqual([]);
    expect(noticeOf(guard.element).hidden).toBe(true);
    expect(noticeOf(guard.element).children.length).toBe(0);
  });

  it("normalizes carriage returns in the clipboard text before computing the result", () => {
    const { textarea, fake, paste, selectAll } = setup(BEFORE);
    attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    paste("[profile other]\r\nregion = us-east-1\r");

    const normalized = "[profile other]\nregion = us-east-1\n";
    expect(fake.value).toBe(
      keepLinkedSections(BEFORE, normalized, isLinked).text,
    );
    expect(fake.value).not.toContain("\r");
    expect(fake.selectionStart).toBe(normalized.length);
    expect(fake.selectionEnd).toBe(normalized.length);
  });

  it("replaces only the selected part and places the caret after the pasted text", () => {
    const { textarea, fake, paste } = setup(BEFORE);
    attachIniPasteGuard(textarea, { isLinked, text });
    const end = BEFORE.indexOf("[profile dev]");
    fake.selectionStart = 0;
    fake.selectionEnd = end;
    const pasted = "[profile other]\n";
    paste(pasted);

    const after = pasted + BEFORE.slice(end);
    expect(fake.value).toBe(keepLinkedSections(BEFORE, after, isLinked).text);
    expect(fake.selectionStart).toBe(16);
    expect(fake.selectionEnd).toBe(16);
  });

  it("counts every linked section a paste removes", () => {
    const before = BEFORE + SETTINGS;
    const { textarea, fake, paste, selectAll } = setup(before);
    const guard = attachIniPasteGuard(textarea, {
      isLinked: isLinkedWithSettings,
      text,
    });
    selectAll();
    paste("[profile other]\n");

    expect(noticeOf(guard.element).children[0].textContent).toBe("Kept 2.");
    expect(fake.value).toBe(
      keepLinkedSections(before, "[profile other]\n", isLinkedWithSettings)
        .text,
    );
  });

  it.each([
    [
      "the textarea is disabled",
      (area: { disabled: boolean }) => (area.disabled = true),
    ],
    [
      "the textarea is read-only",
      (area: { readOnly: boolean }) => (area.readOnly = true),
    ],
  ])("leaves the paste to the browser when %s", (_label, configure) => {
    const { textarea, fake, events, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    configure(fake);
    selectAll();
    const preventDefault = paste("[profile other]\n");

    expect(preventDefault).not.toHaveBeenCalled();
    expect(fake.value).toBe(BEFORE);
    expect(fake.selectionStart).toBe(0);
    expect(fake.selectionEnd).toBe(BEFORE.length);
    expect(events).toEqual([]);
    expect(noticeOf(guard.element).hidden).toBe(true);
  });

  it("leaves the paste to the browser when there is no clipboard data", () => {
    const { textarea, fake, events, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    const preventDefault = paste(null);

    expect(preventDefault).not.toHaveBeenCalled();
    expect(fake.value).toBe(BEFORE);
    expect(events).toEqual([]);
    expect(noticeOf(guard.element).hidden).toBe(true);
  });

  it("leaves the paste to the browser when the clipboard text is empty", () => {
    const { textarea, fake, events, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    const preventDefault = paste("");

    expect(preventDefault).not.toHaveBeenCalled();
    expect(fake.value).toBe(BEFORE);
    expect(events).toEqual([]);
    expect(noticeOf(guard.element).hidden).toBe(true);
  });

  it("restores the pasted result and caret when Undo is clicked", () => {
    const { textarea, fake, events, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    const pasted = "[profile other]\nregion = us-east-1\n";
    paste(pasted);
    const button = noticeOf(guard.element).children[2];
    button.dispatch("click");

    expect(fake.value).toBe(pasted);
    expect(fake.selectionStart).toBe(pasted.length);
    expect(fake.selectionEnd).toBe(pasted.length);
    expect(fake.focused).toBe(1);
    expect(events.length).toBe(2);
    expect(events[1]).toEqual({ type: "input", bubbles: true });
    expect(noticeOf(guard.element).hidden).toBe(true);
    expect(noticeOf(guard.element).children.length).toBe(0);
  });

  it("withdraws the offer when the reader types, so Undo no longer changes the text", () => {
    const { textarea, fake, events, paste, selectAll, type } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    paste("[profile other]\n");
    const button = noticeOf(guard.element).children[2];
    const edited = fake.value + "x";
    type(edited);

    expect(noticeOf(guard.element).hidden).toBe(true);
    expect(noticeOf(guard.element).children.length).toBe(0);
    const eventCount = events.length;
    button.dispatch("click");
    expect(fake.value).toBe(edited);
    expect(events.length).toBe(eventCount);
  });

  it("withdraws the offer when withdraw is called", () => {
    const { textarea, fake, events, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    paste("[profile other]\n");
    const button = noticeOf(guard.element).children[2];
    const pastedValue = fake.value;
    guard.withdraw();

    expect(noticeOf(guard.element).hidden).toBe(true);
    expect(noticeOf(guard.element).children.length).toBe(0);
    const eventCount = events.length;
    button.dispatch("click");
    expect(fake.value).toBe(pastedValue);
    expect(events.length).toBe(eventCount);
  });

  it("ignores a stale Undo button after a second kept paste", () => {
    const { textarea, fake, paste, selectAll } = setup(BEFORE);
    const guard = attachIniPasteGuard(textarea, { isLinked, text });
    selectAll();
    paste("[profile other]\n");
    const firstButton = noticeOf(guard.element).children[2];
    const firstResult = fake.value;

    selectAll();
    const second = "[profile third]\n";
    paste(second);
    const secondButton = noticeOf(guard.element).children[2];
    const secondResult = fake.value;

    firstButton.dispatch("click");
    expect(fake.value).toBe(secondResult);
    expect(firstResult).not.toBe(secondResult);

    secondButton.dispatch("click");
    expect(fake.value).toBe(second);
  });

  it("reads the copy when the offer is armed, not when the guard is attached", () => {
    const { textarea, paste, selectAll } = setup(BEFORE);
    let copy = { kept: (n: number) => `Kept ${n}.`, undo: "Undo" };
    const guard = attachIniPasteGuard(textarea, { isLinked, text: () => copy });
    copy = { kept: (n: number) => `Gespeichert ${n}.`, undo: "Zurück" };
    selectAll();
    paste("[profile other]\n");

    const notice = noticeOf(guard.element);
    expect(notice.children[0].textContent).toBe("Gespeichert 1.");
    expect(notice.children[2].textContent).toBe("Zurück");
  });
});
